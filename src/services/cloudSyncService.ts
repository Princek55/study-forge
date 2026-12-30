import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { SyncOutboxPayload, SyncTableName } from '@shared/types';
import { useAppStore } from '@/stores/useAppStore';
import { isOfflineLocalUser } from './offlineCache';
import { getSupabaseClient } from './supabaseClient';

const REMOTE_TABLE_MAP: Record<SyncTableName, string> = {
  subjects: 'subjects',
  topics: 'topics',
  study_plans: 'study_plans',
  study_sessions: 'study_sessions',
  revisions: 'revisions',
  exams: 'exams',
  topic_notes: 'topic_notes',
  ai_conversations: 'ai_conversations',
  ai_messages: 'ai_messages',
  quiz_sessions: 'quiz_sessions',
  quiz_questions: 'quiz_questions',
  weekly_reports: 'weekly_reports',
  app_settings: 'user_settings',
};

const SYNC_TABLE_ORDER: SyncTableName[] = [
  'subjects',
  'topics',
  'study_plans',
  'study_sessions',
  'revisions',
  'exams',
  'topic_notes',
  'ai_conversations',
  'ai_messages',
  'quiz_sessions',
  'quiz_questions',
  'weekly_reports',
  'app_settings',
];

function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

class CloudSyncEngine {
  private userId: string | null = null;
  private realtimeChannel: RealtimeChannel | null = null;
  private syncInFlight: Promise<void> | null = null;
  private debounceTimer: number | null = null;
  private outboxPollTimer: number | null = null;
  private periodicPullTimer: number | null = null;
  private onlineHandler: (() => void) | null = null;
  private offlineHandler: (() => void) | null = null;
  private focusHandler: (() => void) | null = null;

  start(userId: string): void {
    // Anonymous local-only offline workspace does not sync until the user signs in
    if (isOfflineLocalUser(userId)) {
      this.stop();
      useAppStore.getState().setSyncStatus({
        status: 'offline',
        pendingCount: 0,
        errorMessage: null,
      });
      return;
    }
    if (this.userId === userId) return;
    this.stop();
    this.userId = userId;

    const store = useAppStore.getState();
    store.setSyncStatus({
      status: isOnline() ? 'idle' : 'offline',
      errorMessage: null,
    });

    this.onlineHandler = () => {
      useAppStore.getState().setSyncStatus({ status: 'idle', errorMessage: null });
      void this.syncNow();
    };
    this.offlineHandler = () => {
      useAppStore.getState().setSyncStatus({ status: 'offline' });
    };
    this.focusHandler = () => {
      if (document.visibilityState === 'visible' && isOnline()) {
        this.scheduleSync(400);
      }
    };

    window.addEventListener('online', this.onlineHandler);
    window.addEventListener('offline', this.offlineHandler);
    document.addEventListener('visibilitychange', this.focusHandler);

    // Watch local SQLite outbox for offline/online edits every 4s
    this.outboxPollTimer = window.setInterval(() => {
      void this.checkAndFlushOutbox();
    }, 4000);

    // Periodic safety pull every 45s in case Realtime missed an event
    this.periodicPullTimer = window.setInterval(() => {
      if (isOnline()) {
        void this.syncNow();
      }
    }, 45000);

    this.subscribeRealtime(userId);
    void this.syncNow();
  }

  stop(): void {
    this.userId = null;
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.outboxPollTimer !== null) {
      window.clearInterval(this.outboxPollTimer);
      this.outboxPollTimer = null;
    }
    if (this.periodicPullTimer !== null) {
      window.clearInterval(this.periodicPullTimer);
      this.periodicPullTimer = null;
    }
    if (this.onlineHandler) {
      window.removeEventListener('online', this.onlineHandler);
      this.onlineHandler = null;
    }
    if (this.offlineHandler) {
      window.removeEventListener('offline', this.offlineHandler);
      this.offlineHandler = null;
    }
    if (this.focusHandler) {
      document.removeEventListener('visibilitychange', this.focusHandler);
      this.focusHandler = null;
    }
    if (this.realtimeChannel) {
      const client = getSupabaseClient();
      if (client) {
        void client.removeChannel(this.realtimeChannel);
      }
      this.realtimeChannel = null;
    }
  }

  scheduleSync(delayMs = 500): void {
    if (!this.userId) return;
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = window.setTimeout(() => {
      this.debounceTimer = null;
      void this.syncNow();
    }, delayMs);
  }

  private subscribeRealtime(userId: string): void {
    const client = getSupabaseClient();
    if (!client) return;

    this.realtimeChannel = client
      .channel(`studyforge-sync-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', filter: `user_id=eq.${userId}` },
        () => {
          this.scheduleSync(600);
        }
      )
      .subscribe();
  }

  private async checkAndFlushOutbox(): Promise<void> {
    if (!this.userId || this.syncInFlight) return;
    try {
      const outbox = await window.studyforge.syncGetOutbox();
      useAppStore.getState().setSyncStatus({ pendingCount: outbox.length });
      if (outbox.length > 0 && isOnline()) {
        await this.syncNow();
      }
    } catch {
      // ignore transient check errors
    }
  }

  async syncNow(): Promise<void> {
    if (!this.userId || isOfflineLocalUser(this.userId)) return;
    if (this.syncInFlight) {
      return this.syncInFlight;
    }

    const client = getSupabaseClient();
    if (!client) return;

    if (!isOnline()) {
      const outbox = await window.studyforge.syncGetOutbox().catch(() => []);
      useAppStore.getState().setSyncStatus({
        status: 'offline',
        pendingCount: outbox.length,
      });
      return;
    }

    const activeUserId = this.userId;
    this.syncInFlight = (async () => {
      useAppStore.getState().setSyncStatus({ status: 'syncing', errorMessage: null });
      try {
        // Verify we have a usable cloud session token before pushing/pulling;
        // if offline refresh failed, keep local changes safely queued without logging out.
        const { data: sessionData } = await client.auth.getSession();
        if (!sessionData.session?.access_token) {
          const outbox = await window.studyforge.syncGetOutbox().catch(() => []);
          useAppStore.getState().setSyncStatus({
            status: 'offline',
            pendingCount: outbox.length,
            errorMessage: 'Changes saved locally — sign in online to sync.',
          });
          return;
        }

        const pendingBefore = await window.studyforge.syncGetOutbox();
        await this.pushLocalChanges(client, activeUserId);
        const applied = await this.pullRemoteChanges(client, activeUserId);
        const remaining = await window.studyforge.syncGetOutbox();

        useAppStore.getState().setSyncStatus({
          status: 'synced',
          lastSyncedAt: new Date().toISOString(),
          pendingCount: remaining.length,
          errorMessage: null,
        });

        if (pendingBefore.length > 0 && remaining.length === 0) {
          useAppStore
            .getState()
            .pushToast(
              'success',
              `Uploaded ${pendingBefore.length} offline change${pendingBefore.length === 1 ? '' : 's'} to cloud.`
            );
        }

        if (applied > 0) {
          const settings = await window.studyforge.getSettings();
          useAppStore.getState().setSettings(settings);
          const summary = await window.studyforge.getDashboardSummary();
          useAppStore
            .getState()
            .setRevisionBadges(summary.overdueRevisionsCount, summary.dueTodayRevisionsCount);
          useAppStore.getState().bumpDataVersion();
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cloud sync failed';
        const outbox = await window.studyforge.syncGetOutbox().catch(() => []);
        useAppStore.getState().setSyncStatus({
          status: isOnline() ? 'error' : 'offline',
          pendingCount: outbox.length,
          errorMessage: msg,
        });
      } finally {
        this.syncInFlight = null;
      }
    })();

    return this.syncInFlight;
  }

  private async pushLocalChanges(client: SupabaseClient, userId: string): Promise<void> {
    const outbox = await window.studyforge.syncGetOutbox();
    if (outbox.length === 0) return;

    const acked: Array<{ tableName: SyncTableName; syncId: string; queuedAt: string }> = [];

    // Push upserts sequentially by table dependency order, deletes in reverse order
    const upserts = outbox.filter((item) => item.operation === 'upsert' && item.data);
    const deletes = outbox.filter((item) => item.operation === 'delete');

    // Batch upserts per table
    const groupedUpserts = new Map<SyncTableName, SyncOutboxPayload[]>();
    for (const item of upserts) {
      const list = groupedUpserts.get(item.tableName) ?? [];
      list.push(item);
      groupedUpserts.set(item.tableName, list);
    }

    for (const tableName of SYNC_TABLE_ORDER) {
      const items = groupedUpserts.get(tableName);
      if (!items || items.length === 0) continue;

      const remoteTable = REMOTE_TABLE_MAP[tableName];
      const rows = items.map((item) => ({
        ...item.data,
        user_id: userId,
        deleted_at: null,
      }));

      const conflictTarget = tableName === 'app_settings' ? 'user_id,setting_key' : 'id';
      const { error } = await client
        .from(remoteTable)
        .upsert(rows, { onConflict: conflictTarget });

      if (!error) {
        for (const item of items) {
          acked.push({ tableName: item.tableName, syncId: item.syncId, queuedAt: item.queuedAt });
        }
        continue;
      }

      // Fallback row-by-row so one natural-key collision doesn't block valid rows
      for (const item of items) {
        const singleRow = { ...item.data, user_id: userId, deleted_at: null };
        const { error: singleErr } = await client
          .from(remoteTable)
          .upsert(singleRow, { onConflict: conflictTarget });

        if (!singleErr) {
          acked.push({ tableName: item.tableName, syncId: item.syncId, queuedAt: item.queuedAt });
        } else if (singleErr.code === '23505' && tableName === 'subjects' && item.data?.name) {
          // Existing active subject with same name on cloud: update it instead of failing
          const { error: mergeErr } = await client
            .from('subjects')
            .update({
              color: item.data.color,
              icon: item.data.icon,
              description: item.data.description,
              target_weekly_minutes: item.data.target_weekly_minutes,
              updated_at: item.updatedAt,
            })
            .eq('user_id', userId)
            .ilike('name', String(item.data.name))
            .is('deleted_at', null);
          if (!mergeErr) {
            acked.push({ tableName: item.tableName, syncId: item.syncId, queuedAt: item.queuedAt });
          }
        } else {
          throw new Error(`Push failed on ${remoteTable}: ${singleErr.message}`);
        }
      }
    }

    // Soft-delete tombstones in reverse dependency order
    for (const item of deletes) {
      const remoteTable = REMOTE_TABLE_MAP[item.tableName];
      const now = item.deletedAt ?? new Date().toISOString();

      if (item.tableName === 'app_settings') {
        const { error } = await client
          .from('user_settings')
          .update({ deleted_at: now, updated_at: now })
          .eq('user_id', userId)
          .eq('setting_key', item.syncId);
        if (error) throw new Error(`Delete sync failed on user_settings: ${error.message}`);
      } else {
        const { error } = await client
          .from(remoteTable)
          .update({ deleted_at: now, updated_at: now })
          .eq('user_id', userId)
          .eq('id', item.syncId);
        if (error) throw new Error(`Delete sync failed on ${remoteTable}: ${error.message}`);

        // Cascade soft-deletes in cloud for parent deletions
        if (item.tableName === 'subjects') {
          await Promise.all([
            client.from('topics').update({ deleted_at: now, updated_at: now }).eq('user_id', userId).eq('subject_id', item.syncId),
            client.from('revisions').update({ deleted_at: now, updated_at: now }).eq('user_id', userId).eq('subject_id', item.syncId),
            client.from('exams').update({ deleted_at: now, updated_at: now }).eq('user_id', userId).eq('subject_id', item.syncId),
          ]);
        } else if (item.tableName === 'topics') {
          await Promise.all([
            client.from('study_plans').update({ deleted_at: now, updated_at: now }).eq('user_id', userId).eq('topic_id', item.syncId),
            client.from('revisions').update({ deleted_at: now, updated_at: now }).eq('user_id', userId).eq('topic_id', item.syncId),
          ]);
        }
      }

      acked.push({ tableName: item.tableName, syncId: item.syncId, queuedAt: item.queuedAt });
    }

    if (acked.length > 0) {
      await window.studyforge.syncAckOutbox(acked);
    }
  }

  private async pullRemoteChanges(client: SupabaseClient, userId: string): Promise<number> {
    const cursor = await window.studyforge.syncGetCursor();
    // 2-second overlap buffer prevents missing concurrent writes due to timestamp rounding
    const sinceIso = cursor
      ? new Date(Math.max(0, Date.parse(cursor) - 2000)).toISOString()
      : null;

    const remotePayloads: SyncOutboxPayload[] = [];
    let maxUpdatedAt = cursor ?? '';

    for (const tableName of SYNC_TABLE_ORDER) {
      const remoteTable = REMOTE_TABLE_MAP[tableName];
      let query = client
        .from(remoteTable)
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: true });

      if (sinceIso) {
        query = query.gte('updated_at', sinceIso);
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(`Pull failed on ${remoteTable}: ${error.message}`);
      }

      for (const row of (data ?? []) as Array<Record<string, unknown>>) {
        const updatedAt = String(row.updated_at ?? new Date().toISOString());
        if (updatedAt > maxUpdatedAt) {
          maxUpdatedAt = updatedAt;
        }
        const deletedAt = row.deleted_at ? String(row.deleted_at) : null;
        const syncId =
          tableName === 'app_settings' ? String(row.setting_key) : String(row.id);

        remotePayloads.push({
          tableName,
          syncId,
          operation: deletedAt ? 'delete' : 'upsert',
          queuedAt: updatedAt,
          updatedAt,
          deletedAt,
          data: deletedAt ? null : row,
        });
      }
    }

    let applied = 0;
    if (remotePayloads.length > 0) {
      const res = await window.studyforge.syncApplyRemoteBatch(remotePayloads);
      applied = res.applied;
    }

    const nextCursor = maxUpdatedAt || new Date().toISOString();
    await window.studyforge.syncSetCursor(nextCursor);
    return applied;
  }
}

export const cloudSync = new CloudSyncEngine();
