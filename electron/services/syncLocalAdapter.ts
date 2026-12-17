import type { DatabaseSync } from 'node:sqlite';
import type {
  LegacyMigrationSummary,
  SyncApplyResult,
  SyncOutboxPayload,
  SyncTableName,
} from '../../shared/types';
import { withTransaction } from '../db/connection';

export const SYNC_TABLE_ORDER: SyncTableName[] = [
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

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return (raw as T) ?? fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function str(v: unknown, fallback = ''): string {
  return v === null || v === undefined ? fallback : String(v);
}

function optStr(v: unknown): string | null {
  return v === null || v === undefined ? null : String(v);
}

function optNum(v: unknown): number | null {
  return v === null || v === undefined ? null : Number(v);
}

export class SyncLocalAdapter {
  constructor(private readonly db: DatabaseSync) {}

  private setSuppressTriggers(suppress: boolean): void {
    this.db
      .prepare(
        `INSERT INTO sync_state (key, value) VALUES ('suppress_triggers', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(suppress ? '1' : '0');
  }

  private getSyncIdByLocalId(tableName: SyncTableName, localId: unknown): string | null {
    if (localId === null || localId === undefined) return null;
    const row = this.db
      .prepare(`SELECT sync_id FROM ${tableName} WHERE id = ?`)
      .get(Number(localId)) as { sync_id: string | null } | undefined;
    return row?.sync_id ?? null;
  }

  private getLocalIdBySyncId(tableName: SyncTableName, syncId: unknown): number | null {
    if (typeof syncId !== 'string' || !syncId) return null;
    const row = this.db
      .prepare(`SELECT id FROM ${tableName} WHERE sync_id = ?`)
      .get(syncId) as { id: number } | undefined;
    return row ? Number(row.id) : null;
  }

  getCursor(): string | null {
    const row = this.db
      .prepare("SELECT value FROM sync_state WHERE key = 'last_pulled_at'")
      .get() as { value: string } | undefined;
    return row?.value ?? null;
  }

  setCursor(cursor: string): void {
    this.db
      .prepare(
        `INSERT INTO sync_state (key, value) VALUES ('last_pulled_at', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(cursor);
  }

  getStateValue(key: string): string | null {
    const row = this.db
      .prepare('SELECT value FROM sync_state WHERE key = ?')
      .get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  setStateValue(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO sync_state (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(key, value);
  }

  queueAllLocalForUpload(): number {
    const now = new Date().toISOString();
    let count = 0;

    withTransaction(this.db, () => {
      const stmt = this.db.prepare(
        `INSERT OR REPLACE INTO sync_outbox (table_name, sync_id, operation, queued_at)
         VALUES (?, ?, 'upsert', ?)`
      );

      for (const tableName of SYNC_TABLE_ORDER) {
        if (tableName === 'app_settings') {
          const rows = this.db.prepare('SELECT key FROM app_settings').all() as Array<{ key: string }>;
          for (const row of rows) {
            stmt.run('app_settings', row.key, now);
            count += 1;
          }
          continue;
        }

        const rows = this.db
          .prepare(`SELECT id, sync_id FROM ${tableName}`)
          .all() as Array<{ id: number; sync_id: string | null }>;

        for (const row of rows) {
          let syncId = row.sync_id;
          if (!syncId) {
            syncId = generateUuidV4();
            this.setSuppressTriggers(true);
            try {
              this.db
                .prepare(`UPDATE ${tableName} SET sync_id = ? WHERE id = ?`)
                .run(syncId, row.id);
            } finally {
              this.setSuppressTriggers(false);
            }
          }
          stmt.run(tableName, syncId, now);
          count += 1;
        }
      }
    });

    return count;
  }

  getOutboxPayloads(): SyncOutboxPayload[] {
    const rows = this.db
      .prepare('SELECT table_name, sync_id, operation, queued_at FROM sync_outbox ORDER BY queued_at ASC')
      .all() as Array<{
      table_name: SyncTableName;
      sync_id: string;
      operation: 'upsert' | 'delete';
      queued_at: string;
    }>;

    const orderIdx = new Map<SyncTableName, number>(SYNC_TABLE_ORDER.map((t, i) => [t, i]));
    rows.sort((a, b) => {
      if (a.operation !== b.operation) return a.operation === 'upsert' ? -1 : 1;
      const idxA = orderIdx.get(a.table_name) ?? 99;
      const idxB = orderIdx.get(b.table_name) ?? 99;
      return a.operation === 'upsert' ? idxA - idxB : idxB - idxA;
    });

    const payloads: SyncOutboxPayload[] = [];
    for (const item of rows) {
      if (item.operation === 'delete') {
        payloads.push({
          tableName: item.table_name,
          syncId: item.sync_id,
          operation: 'delete',
          queuedAt: item.queued_at,
          updatedAt: item.queued_at,
          deletedAt: item.queued_at,
          data: null,
        });
        continue;
      }

      const serialized = this.serializeLocalRow(item.table_name, item.sync_id, item.queued_at);
      if (!serialized) {
        // Row was deleted before flush; emit delete tombstone
        payloads.push({
          tableName: item.table_name,
          syncId: item.sync_id,
          operation: 'delete',
          queuedAt: item.queued_at,
          updatedAt: item.queued_at,
          deletedAt: item.queued_at,
          data: null,
        });
      } else {
        payloads.push(serialized);
      }
    }

    return payloads;
  }

  ackOutbox(items: Array<{ tableName: SyncTableName; syncId: string; queuedAt: string }>): void {
    if (items.length === 0) return;
    withTransaction(this.db, () => {
      this.setSuppressTriggers(true);
      try {
        const delStmt = this.db.prepare(
          'DELETE FROM sync_outbox WHERE table_name = ? AND sync_id = ? AND queued_at = ?'
        );
        for (const item of items) {
          const res = delStmt.run(item.tableName, item.syncId, item.queuedAt);
          if (res.changes > 0 && item.tableName !== 'app_settings') {
            this.db
              .prepare(`UPDATE ${item.tableName} SET updated_at = COALESCE(updated_at, ?) WHERE sync_id = ?`)
              .run(item.queuedAt, item.syncId);
          }
        }
      } finally {
        this.setSuppressTriggers(false);
      }
    });
  }

  private serializeLocalRow(
    tableName: SyncTableName,
    syncId: string,
    queuedAt: string
  ): SyncOutboxPayload | null {
    if (tableName === 'app_settings') {
      const row = this.db
        .prepare('SELECT key, value_json, updated_at FROM app_settings WHERE key = ?')
        .get(syncId) as { key: string; value_json: string; updated_at: string } | undefined;
      if (!row) return null;
      const updatedAt = toTimestampMs(row.updated_at) >= toTimestampMs(queuedAt) ? row.updated_at : queuedAt;
      return {
        tableName: 'app_settings',
        syncId: row.key,
        operation: 'upsert',
        queuedAt,
        updatedAt,
        deletedAt: null,
        data: {
          setting_key: row.key,
          value_json: parseJsonSafe(row.value_json, row.value_json),
          updated_at: updatedAt,
        },
      };
    }

    const row = this.db
      .prepare(`SELECT * FROM ${tableName} WHERE sync_id = ?`)
      .get(syncId) as Record<string, unknown> | undefined;
    if (!row) return null;

    const rawUpdated = typeof row.updated_at === 'string' ? row.updated_at : null;
    const updatedAt = toTimestampMs(rawUpdated) >= toTimestampMs(queuedAt) ? (rawUpdated as string) : queuedAt;

    switch (tableName) {
      case 'subjects':
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            name: row.name,
            color: row.color,
            icon: row.icon,
            description: row.description,
            target_weekly_minutes: Number(row.target_weekly_minutes),
            created_at: row.created_at,
            updated_at: updatedAt,
          },
        };

      case 'topics': {
        const subjectSyncId = this.getSyncIdByLocalId('subjects', row.subject_id);
        if (!subjectSyncId) return null;
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            subject_id: subjectSyncId,
            title: row.title,
            description: row.description,
            priority: row.priority,
            status: row.status,
            estimated_minutes: Number(row.estimated_minutes),
            actual_minutes: Number(row.actual_minutes),
            deadline_date: row.deadline_date ?? null,
            planned_date: row.planned_date ?? null,
            completed_at: row.completed_at ?? null,
            sort_order: Number(row.sort_order ?? 0),
            created_at: row.created_at,
            updated_at: updatedAt,
          },
        };
      }

      case 'study_plans': {
        const topicSyncId = this.getSyncIdByLocalId('topics', row.topic_id);
        if (!topicSyncId) return null;
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            topic_id: topicSyncId,
            scheduled_date: row.scheduled_date,
            planned_minutes: Number(row.planned_minutes),
            status: row.status,
            notes: row.notes ?? '',
            created_at: row.created_at,
            updated_at: updatedAt,
          },
        };
      }

      case 'study_sessions': {
        const topicSyncId = this.getSyncIdByLocalId('topics', row.topic_id);
        const subjectSyncId = this.getSyncIdByLocalId('subjects', row.subject_id);
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            topic_id: topicSyncId,
            subject_id: subjectSyncId,
            session_type: row.session_type,
            started_at: row.started_at,
            ended_at: row.ended_at,
            duration_seconds: Number(row.duration_seconds),
            completed_topic: Boolean(row.completed_topic),
            study_date: row.study_date,
            updated_at: updatedAt,
          },
        };
      }

      case 'revisions': {
        const topicSyncId = this.getSyncIdByLocalId('topics', row.topic_id);
        const subjectSyncId = this.getSyncIdByLocalId('subjects', row.subject_id);
        if (!topicSyncId || !subjectSyncId) return null;
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            topic_id: topicSyncId,
            subject_id: subjectSyncId,
            revision_number: Number(row.revision_number),
            scheduled_date: row.scheduled_date,
            original_scheduled_date: row.original_scheduled_date,
            status: row.status,
            completed_at: row.completed_at ?? null,
            rescheduled_count: Number(row.rescheduled_count ?? 0),
            confidence_rating: row.confidence_rating !== null ? Number(row.confidence_rating) : null,
            source: row.source,
            updated_at: updatedAt,
          },
        };
      }

      case 'exams': {
        const subjectSyncId = this.getSyncIdByLocalId('subjects', row.subject_id);
        if (!subjectSyncId) return null;
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            subject_id: subjectSyncId,
            exam_name: row.exam_name,
            exam_date: row.exam_date,
            notes: row.notes ?? '',
            created_at: row.created_at,
            updated_at: updatedAt,
          },
        };
      }

      case 'topic_notes': {
        const topicSyncId = this.getSyncIdByLocalId('topics', row.topic_id);
        const subjectSyncId = this.getSyncIdByLocalId('subjects', row.subject_id);
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            topic_id: topicSyncId,
            subject_id: subjectSyncId,
            note_type: row.note_type,
            language: row.language,
            title: row.title,
            content: row.content,
            created_at: row.created_at,
            updated_at: updatedAt,
          },
        };
      }

      case 'ai_conversations':
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            title: row.title,
            language: row.language,
            created_at: row.created_at,
            updated_at: updatedAt,
          },
        };

      case 'ai_messages': {
        const convSyncId = this.getSyncIdByLocalId('ai_conversations', row.conversation_id);
        if (!convSyncId) return null;
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            conversation_id: convSyncId,
            role: row.role,
            content: row.content,
            language: row.language,
            created_at: row.created_at,
            updated_at: updatedAt,
          },
        };
      }

      case 'quiz_sessions': {
        const subjectSyncId = this.getSyncIdByLocalId('subjects', row.subject_id);
        const localTopicIds = parseJsonSafe<number[]>(row.topic_ids_json, []);
        const localRecIds = parseJsonSafe<number[]>(row.recommended_topic_ids_json, []);
        const topicSyncIds = localTopicIds
          .map((id) => this.getSyncIdByLocalId('topics', id))
          .filter((v): v is string => Boolean(v));
        const recSyncIds = localRecIds
          .map((id) => this.getSyncIdByLocalId('topics', id))
          .filter((v): v is string => Boolean(v));
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            subject_id: subjectSyncId,
            title: row.title,
            topic_sync_ids_json: topicSyncIds,
            total_questions: Number(row.total_questions),
            answered_count: Number(row.answered_count),
            correct_count: Number(row.correct_count),
            accuracy_percent: Number(row.accuracy_percent),
            weak_concepts_json: parseJsonSafe<string[]>(row.weak_concepts_json, []),
            recommended_topic_sync_ids_json: recSyncIds,
            created_at: row.created_at,
            completed_at: row.completed_at ?? null,
            updated_at: updatedAt,
          },
        };
      }

      case 'quiz_questions': {
        const sessionSyncId = this.getSyncIdByLocalId('quiz_sessions', row.quiz_session_id);
        if (!sessionSyncId) return null;
        const topicSyncId = this.getSyncIdByLocalId('topics', row.topic_id);
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            quiz_session_id: sessionSyncId,
            topic_id: topicSyncId,
            question_type: row.question_type,
            prompt: row.prompt,
            options_json: parseJsonSafe<string[]>(row.options_json, []),
            correct_answer: row.correct_answer,
            explanation: row.explanation,
            concept_tag: row.concept_tag,
            user_answer: row.user_answer ?? null,
            is_correct: row.is_correct === null ? null : Boolean(row.is_correct),
            score_percent: row.score_percent !== null ? Number(row.score_percent) : null,
            ai_feedback: row.ai_feedback ?? null,
            answered_at: row.answered_at ?? null,
            updated_at: updatedAt,
          },
        };
      }

      case 'weekly_reports':
        return {
          tableName,
          syncId,
          operation: 'upsert',
          queuedAt,
          updatedAt,
          deletedAt: null,
          data: {
            id: syncId,
            week_start_date: row.week_start_date,
            week_end_date: row.week_end_date,
            metrics_json: parseJsonSafe<Record<string, unknown>>(row.metrics_json, {}),
            ai_summary_markdown: row.ai_summary_markdown,
            next_week_targets_json: parseJsonSafe<string[]>(row.next_week_targets_json, []),
            created_at: row.created_at,
            updated_at: updatedAt,
          },
        };
    }
  }

  applyRemoteBatch(records: SyncOutboxPayload[]): SyncApplyResult {
    if (records.length === 0) return { applied: 0, skipped: 0 };

    const orderIdx = new Map<SyncTableName, number>(SYNC_TABLE_ORDER.map((t, i) => [t, i]));
    const sorted = [...records].sort((a, b) => {
      if (a.operation !== b.operation) return a.operation === 'upsert' ? -1 : 1;
      const idxA = orderIdx.get(a.tableName) ?? 99;
      const idxB = orderIdx.get(b.tableName) ?? 99;
      return a.operation === 'upsert' ? idxA - idxB : idxB - idxA;
    });

    let applied = 0;
    let skipped = 0;

    withTransaction(this.db, () => {
      this.setSuppressTriggers(true);
      try {
        for (const rec of sorted) {
          const ok = this.applySingleRemoteRecord(rec);
          if (ok) applied += 1;
          else skipped += 1;
        }
      } finally {
        this.setSuppressTriggers(false);
      }
    });

    return { applied, skipped };
  }

  private hasNewerPendingLocalChange(tableName: SyncTableName, syncId: string, remoteUpdatedAt: string): boolean {
    const pending = this.db
      .prepare('SELECT queued_at FROM sync_outbox WHERE table_name = ? AND sync_id = ?')
      .get(tableName, syncId) as { queued_at: string } | undefined;
    if (!pending) return false;
    return toTimestampMs(pending.queued_at) >= toTimestampMs(remoteUpdatedAt);
  }

  private applySingleRemoteRecord(rec: SyncOutboxPayload): boolean {
    if (this.hasNewerPendingLocalChange(rec.tableName, rec.syncId, rec.updatedAt)) {
      return false;
    }

    if (rec.operation === 'delete' || rec.deletedAt) {
      if (rec.tableName === 'app_settings') {
        this.db.prepare('DELETE FROM app_settings WHERE key = ?').run(rec.syncId);
      } else {
        this.db.prepare(`DELETE FROM ${rec.tableName} WHERE sync_id = ?`).run(rec.syncId);
      }
      this.db
        .prepare('DELETE FROM sync_outbox WHERE table_name = ? AND sync_id = ?')
        .run(rec.tableName, rec.syncId);
      return true;
    }

    const d = rec.data;
    if (!d) return false;

    if (rec.tableName === 'app_settings') {
      const existing = this.db
        .prepare('SELECT updated_at FROM app_settings WHERE key = ?')
        .get(rec.syncId) as { updated_at: string } | undefined;
      if (existing && toTimestampMs(existing.updated_at) > toTimestampMs(rec.updatedAt)) {
        return false;
      }
      this.db
        .prepare(
          `INSERT INTO app_settings (key, value_json, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
        )
        .run(rec.syncId, JSON.stringify(d.value_json), rec.updatedAt);
      return true;
    }

    const existing = this.db
      .prepare(`SELECT id, updated_at FROM ${rec.tableName} WHERE sync_id = ?`)
      .get(rec.syncId) as { id: number; updated_at: string | null } | undefined;

    if (existing && toTimestampMs(existing.updated_at) > toTimestampMs(rec.updatedAt)) {
      return false;
    }

    switch (rec.tableName) {
      case 'subjects': {
        // Handle natural unique key collision on subjects.name across devices
        if (!existing) {
          const sameName = this.db
            .prepare('SELECT id, updated_at FROM subjects WHERE lower(name) = lower(?)')
            .get(String(d.name)) as { id: number; updated_at: string } | undefined;
          if (sameName) {
            this.db
              .prepare(
                `UPDATE subjects
                 SET sync_id = ?, name = ?, color = ?, icon = ?, description = ?, target_weekly_minutes = ?, updated_at = ?
                 WHERE id = ?`
              )
              .run(
                rec.syncId,
                str(d.name),
                str(d.color, '#7C5CFC'),
                str(d.icon, 'BookOpen'),
                str(d.description, ''),
                Number(d.target_weekly_minutes ?? 300),
                rec.updatedAt,
                sameName.id
              );
            return true;
          }
          this.db
            .prepare(
              `INSERT INTO subjects (sync_id, name, color, icon, description, target_weekly_minutes, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              str(d.name),
              str(d.color, '#7C5CFC'),
              str(d.icon, 'BookOpen'),
              str(d.description, ''),
              Number(d.target_weekly_minutes ?? 300),
              str(d.created_at, rec.updatedAt),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE subjects
             SET name = ?, color = ?, icon = ?, description = ?, target_weekly_minutes = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            str(d.name),
            str(d.color, '#7C5CFC'),
            str(d.icon, 'BookOpen'),
            str(d.description, ''),
            Number(d.target_weekly_minutes ?? 300),
            rec.updatedAt,
            existing.id
          );
        return true;
      }

      case 'topics': {
        const subjectId = this.getLocalIdBySyncId('subjects', d.subject_id);
        if (!subjectId) return false;
        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO topics (
                 sync_id, subject_id, title, description, priority, status,
                 estimated_minutes, actual_minutes, deadline_date, planned_date, completed_at,
                 sort_order, created_at, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              subjectId,
              str(d.title),
              str(d.description, ''),
              str(d.priority, 'medium'),
              str(d.status, 'pending'),
              Number(d.estimated_minutes ?? 45),
              Number(d.actual_minutes ?? 0),
              optStr(d.deadline_date),
              optStr(d.planned_date),
              optStr(d.completed_at),
              Number(d.sort_order ?? 0),
              str(d.created_at, rec.updatedAt),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE topics
             SET subject_id = ?, title = ?, description = ?, priority = ?, status = ?,
                 estimated_minutes = ?, actual_minutes = ?, deadline_date = ?, planned_date = ?,
                 completed_at = ?, sort_order = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            subjectId,
            str(d.title),
            str(d.description, ''),
            str(d.priority, 'medium'),
            str(d.status, 'pending'),
            Number(d.estimated_minutes ?? 45),
            Number(d.actual_minutes ?? 0),
            optStr(d.deadline_date),
            optStr(d.planned_date),
            optStr(d.completed_at),
            Number(d.sort_order ?? 0),
            rec.updatedAt,
            existing.id
          );
        return true;
      }

      case 'study_plans': {
        const topicId = this.getLocalIdBySyncId('topics', d.topic_id);
        if (!topicId) return false;
        if (!existing) {
          const sameKey = this.db
            .prepare('SELECT id FROM study_plans WHERE topic_id = ? AND scheduled_date = ?')
            .get(topicId, String(d.scheduled_date)) as { id: number } | undefined;
          if (sameKey) {
            this.db
              .prepare(
                `UPDATE study_plans
                 SET sync_id = ?, planned_minutes = ?, status = ?, notes = ?, updated_at = ?
                 WHERE id = ?`
              )
              .run(
                rec.syncId,
                Number(d.planned_minutes ?? 45),
                str(d.status, 'planned'),
                str(d.notes, ''),
                rec.updatedAt,
                sameKey.id
              );
            return true;
          }
          this.db
            .prepare(
              `INSERT INTO study_plans (sync_id, topic_id, scheduled_date, planned_minutes, status, notes, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              topicId,
              str(d.scheduled_date),
              Number(d.planned_minutes ?? 45),
              str(d.status, 'planned'),
              str(d.notes, ''),
              str(d.created_at, rec.updatedAt),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE study_plans
             SET topic_id = ?, scheduled_date = ?, planned_minutes = ?, status = ?, notes = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            topicId,
            str(d.scheduled_date),
            Number(d.planned_minutes ?? 45),
            str(d.status, 'planned'),
            str(d.notes, ''),
            rec.updatedAt,
            existing.id
          );
        return true;
      }

      case 'study_sessions': {
        const topicId = this.getLocalIdBySyncId('topics', d.topic_id);
        const subjectId = this.getLocalIdBySyncId('subjects', d.subject_id);
        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO study_sessions (
                 sync_id, topic_id, subject_id, session_type, started_at, ended_at,
                 duration_seconds, completed_topic, study_date, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              topicId,
              subjectId,
              str(d.session_type, 'topic_timer'),
              str(d.started_at),
              str(d.ended_at),
              Number(d.duration_seconds ?? 0),
              d.completed_topic ? 1 : 0,
              str(d.study_date),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE study_sessions
             SET topic_id = ?, subject_id = ?, session_type = ?, started_at = ?, ended_at = ?,
                 duration_seconds = ?, completed_topic = ?, study_date = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            topicId,
            subjectId,
            str(d.session_type, 'topic_timer'),
            str(d.started_at),
            str(d.ended_at),
            Number(d.duration_seconds ?? 0),
            d.completed_topic ? 1 : 0,
            str(d.study_date),
            rec.updatedAt,
            existing.id
          );
        return true;
      }

      case 'revisions': {
        const topicId = this.getLocalIdBySyncId('topics', d.topic_id);
        const subjectId = this.getLocalIdBySyncId('subjects', d.subject_id);
        if (!topicId || !subjectId) return false;
        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO revisions (
                 sync_id, topic_id, subject_id, revision_number, scheduled_date, original_scheduled_date,
                 status, completed_at, rescheduled_count, confidence_rating, source, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              topicId,
              subjectId,
              Number(d.revision_number ?? 1),
              str(d.scheduled_date),
              str(d.original_scheduled_date),
              str(d.status, 'pending'),
              optStr(d.completed_at),
              Number(d.rescheduled_count ?? 0),
              optNum(d.confidence_rating),
              str(d.source, 'spaced_repetition'),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE revisions
             SET topic_id = ?, subject_id = ?, revision_number = ?, scheduled_date = ?,
                 original_scheduled_date = ?, status = ?, completed_at = ?,
                 rescheduled_count = ?, confidence_rating = ?, source = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            topicId,
            subjectId,
            Number(d.revision_number ?? 1),
            str(d.scheduled_date),
            str(d.original_scheduled_date),
            str(d.status, 'pending'),
            optStr(d.completed_at),
            Number(d.rescheduled_count ?? 0),
            optNum(d.confidence_rating),
            str(d.source, 'spaced_repetition'),
            rec.updatedAt,
            existing.id
          );
        return true;
      }

      case 'exams': {
        const subjectId = this.getLocalIdBySyncId('subjects', d.subject_id);
        if (!subjectId) return false;
        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO exams (sync_id, subject_id, exam_name, exam_date, notes, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              subjectId,
              str(d.exam_name),
              str(d.exam_date),
              str(d.notes, ''),
              str(d.created_at, rec.updatedAt),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE exams SET subject_id = ?, exam_name = ?, exam_date = ?, notes = ?, updated_at = ? WHERE id = ?`
          )
          .run(subjectId, str(d.exam_name), str(d.exam_date), str(d.notes, ''), rec.updatedAt, existing.id);
        return true;
      }

      case 'topic_notes': {
        const topicId = this.getLocalIdBySyncId('topics', d.topic_id);
        const subjectId = this.getLocalIdBySyncId('subjects', d.subject_id);
        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO topic_notes (sync_id, topic_id, subject_id, note_type, language, title, content, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              topicId,
              subjectId,
              str(d.note_type, 'short_notes'),
              str(d.language, 'english'),
              str(d.title),
              str(d.content),
              str(d.created_at, rec.updatedAt),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE topic_notes
             SET topic_id = ?, subject_id = ?, note_type = ?, language = ?, title = ?, content = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            topicId,
            subjectId,
            str(d.note_type, 'short_notes'),
            str(d.language, 'english'),
            str(d.title),
            str(d.content),
            rec.updatedAt,
            existing.id
          );
        return true;
      }

      case 'ai_conversations': {
        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO ai_conversations (sync_id, title, language, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              str(d.title),
              str(d.language, 'english'),
              str(d.created_at, rec.updatedAt),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare('UPDATE ai_conversations SET title = ?, language = ?, updated_at = ? WHERE id = ?')
          .run(str(d.title), str(d.language, 'english'), rec.updatedAt, existing.id);
        return true;
      }

      case 'ai_messages': {
        const convId = this.getLocalIdBySyncId('ai_conversations', d.conversation_id);
        if (!convId) return false;
        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO ai_messages (sync_id, conversation_id, role, content, language, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              convId,
              str(d.role),
              str(d.content),
              str(d.language, 'english'),
              str(d.created_at, rec.updatedAt),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE ai_messages SET conversation_id = ?, role = ?, content = ?, language = ?, updated_at = ? WHERE id = ?`
          )
          .run(convId, str(d.role), str(d.content), str(d.language, 'english'), rec.updatedAt, existing.id);
        return true;
      }

      case 'quiz_sessions': {
        const subjectId = this.getLocalIdBySyncId('subjects', d.subject_id);
        const topicSyncIds = Array.isArray(d.topic_sync_ids_json) ? (d.topic_sync_ids_json as string[]) : [];
        const recSyncIds = Array.isArray(d.recommended_topic_sync_ids_json)
          ? (d.recommended_topic_sync_ids_json as string[])
          : [];
        const topicIds = topicSyncIds
          .map((sid) => this.getLocalIdBySyncId('topics', sid))
          .filter((id): id is number => id !== null);
        const recIds = recSyncIds
          .map((sid) => this.getLocalIdBySyncId('topics', sid))
          .filter((id): id is number => id !== null);

        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO quiz_sessions (
                 sync_id, subject_id, title, topic_ids_json, total_questions, answered_count,
                 correct_count, accuracy_percent, weak_concepts_json, recommended_topic_ids_json,
                 created_at, completed_at, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              subjectId,
              str(d.title),
              JSON.stringify(topicIds),
              Number(d.total_questions ?? 0),
              Number(d.answered_count ?? 0),
              Number(d.correct_count ?? 0),
              Number(d.accuracy_percent ?? 0),
              JSON.stringify(d.weak_concepts_json ?? []),
              JSON.stringify(recIds),
              str(d.created_at, rec.updatedAt),
              optStr(d.completed_at),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE quiz_sessions
             SET subject_id = ?, title = ?, topic_ids_json = ?, total_questions = ?,
                 answered_count = ?, correct_count = ?, accuracy_percent = ?,
                 weak_concepts_json = ?, recommended_topic_ids_json = ?, completed_at = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            subjectId,
            str(d.title),
            JSON.stringify(topicIds),
            Number(d.total_questions ?? 0),
            Number(d.answered_count ?? 0),
            Number(d.correct_count ?? 0),
            Number(d.accuracy_percent ?? 0),
            JSON.stringify(d.weak_concepts_json ?? []),
            JSON.stringify(recIds),
            optStr(d.completed_at),
            rec.updatedAt,
            existing.id
          );
        return true;
      }

      case 'quiz_questions': {
        const quizSessionId = this.getLocalIdBySyncId('quiz_sessions', d.quiz_session_id);
        if (!quizSessionId) return false;
        const topicId = this.getLocalIdBySyncId('topics', d.topic_id);
        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO quiz_questions (
                 sync_id, quiz_session_id, topic_id, question_type, prompt, options_json,
                 correct_answer, explanation, concept_tag, user_answer, is_correct,
                 score_percent, ai_feedback, answered_at, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              quizSessionId,
              topicId,
              str(d.question_type),
              str(d.prompt),
              JSON.stringify(d.options_json ?? []),
              str(d.correct_answer),
              str(d.explanation),
              str(d.concept_tag, 'General'),
              optStr(d.user_answer),
              d.is_correct === null || d.is_correct === undefined ? null : d.is_correct ? 1 : 0,
              optNum(d.score_percent),
              optStr(d.ai_feedback),
              optStr(d.answered_at),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE quiz_questions
             SET quiz_session_id = ?, topic_id = ?, question_type = ?, prompt = ?, options_json = ?,
                 correct_answer = ?, explanation = ?, concept_tag = ?, user_answer = ?, is_correct = ?,
                 score_percent = ?, ai_feedback = ?, answered_at = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            quizSessionId,
            topicId,
            str(d.question_type),
            str(d.prompt),
            JSON.stringify(d.options_json ?? []),
            str(d.correct_answer),
            str(d.explanation),
            str(d.concept_tag, 'General'),
            optStr(d.user_answer),
            d.is_correct === null || d.is_correct === undefined ? null : d.is_correct ? 1 : 0,
            optNum(d.score_percent),
            optStr(d.ai_feedback),
            optStr(d.answered_at),
            rec.updatedAt,
            existing.id
          );
        return true;
      }

      case 'weekly_reports': {
        if (!existing) {
          this.db
            .prepare(
              `INSERT INTO weekly_reports (
                 sync_id, week_start_date, week_end_date, metrics_json,
                 ai_summary_markdown, next_week_targets_json, created_at, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              rec.syncId,
              str(d.week_start_date),
              str(d.week_end_date),
              JSON.stringify(d.metrics_json ?? {}),
              str(d.ai_summary_markdown),
              JSON.stringify(d.next_week_targets_json ?? []),
              str(d.created_at, rec.updatedAt),
              rec.updatedAt
            );
          return true;
        }
        this.db
          .prepare(
            `UPDATE weekly_reports
             SET week_start_date = ?, week_end_date = ?, metrics_json = ?,
                 ai_summary_markdown = ?, next_week_targets_json = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            str(d.week_start_date),
            str(d.week_end_date),
            JSON.stringify(d.metrics_json ?? {}),
            str(d.ai_summary_markdown),
            JSON.stringify(d.next_week_targets_json ?? []),
            rec.updatedAt,
            existing.id
          );
        return true;
      }
    }
  }
}

export function inspectDatabaseData(db: DatabaseSync): LegacyMigrationSummary {
  const count = (table: string): number => {
    try {
      const row = db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get() as { cnt: number };
      return Number(row?.cnt ?? 0);
    } catch {
      return 0;
    }
  };

  let alreadyMigrated = false;
  try {
    const row = db
      .prepare("SELECT value FROM sync_state WHERE key = 'legacy_migrated'")
      .get() as { value: string } | undefined;
    alreadyMigrated = row?.value === '1';
  } catch {
    alreadyMigrated = false;
  }

  const subjectsCount = count('subjects');
  const topicsCount = count('topics');
  const sessionsCount = count('study_sessions');
  const revisionsCount = count('revisions');
  const examsCount = count('exams');
  const notesCount = count('topic_notes');
  const hasLegacyData =
    !alreadyMigrated &&
    subjectsCount + topicsCount + sessionsCount + revisionsCount + examsCount + notesCount > 0;

  return {
    hasLegacyData,
    alreadyMigrated,
    subjectsCount,
    topicsCount,
    sessionsCount,
    revisionsCount,
    examsCount,
    notesCount,
  };
}

/**
 * Copies all study data from a legacy single-user SQLite database into a user-isolated SQLite database,
 * remapping integer IDs safely and queuing every imported row for cloud synchronization.
 */
export function migrateLegacyDatabaseIntoUserDb(
  sourceDb: DatabaseSync,
  targetDb: DatabaseSync
): LegacyMigrationSummary {
  const summary = inspectDatabaseData(sourceDb);
  if (!summary.hasLegacyData) {
    return summary;
  }

  const subjectIdMap = new Map<number, number>();
  const topicIdMap = new Map<number, number>();
  const convIdMap = new Map<number, number>();
  const quizIdMap = new Map<number, number>();

  const targetAdapter = new SyncLocalAdapter(targetDb);

  withTransaction(targetDb, () => {
    // 1. Subjects
    const subjects = sourceDb.prepare('SELECT * FROM subjects ORDER BY id ASC').all() as Array<Record<string, unknown>>;
    for (const s of subjects) {
      const existingByName = targetDb
        .prepare('SELECT id FROM subjects WHERE lower(name) = lower(?)')
        .get(String(s.name)) as { id: number } | undefined;
      if (existingByName) {
        subjectIdMap.set(Number(s.id), Number(existingByName.id));
        continue;
      }
      const syncId = typeof s.sync_id === 'string' && s.sync_id ? s.sync_id : generateUuidV4();
      const res = targetDb
        .prepare(
          `INSERT INTO subjects (sync_id, name, color, icon, description, target_weekly_minutes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          str(s.name),
          str(s.color, '#7C5CFC'),
          str(s.icon, 'BookOpen'),
          str(s.description, ''),
          Number(s.target_weekly_minutes ?? 300),
          str(s.created_at),
          str(s.updated_at)
        );
      subjectIdMap.set(Number(s.id), Number(res.lastInsertRowid));
    }

    // 2. Topics
    const topics = sourceDb.prepare('SELECT * FROM topics ORDER BY id ASC').all() as Array<Record<string, unknown>>;
    for (const t of topics) {
      const newSubId = subjectIdMap.get(Number(t.subject_id));
      if (!newSubId) continue;
      const syncId = typeof t.sync_id === 'string' && t.sync_id ? t.sync_id : generateUuidV4();
      const existing = targetDb
        .prepare('SELECT id FROM topics WHERE sync_id = ?')
        .get(syncId) as { id: number } | undefined;
      if (existing) {
        topicIdMap.set(Number(t.id), Number(existing.id));
        continue;
      }
      const res = targetDb
        .prepare(
          `INSERT INTO topics (
             sync_id, subject_id, title, description, priority, status,
             estimated_minutes, actual_minutes, deadline_date, planned_date, completed_at,
             sort_order, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          newSubId,
          str(t.title),
          str(t.description, ''),
          str(t.priority, 'medium'),
          str(t.status, 'pending'),
          Number(t.estimated_minutes ?? 45),
          Number(t.actual_minutes ?? 0),
          optStr(t.deadline_date),
          optStr(t.planned_date),
          optStr(t.completed_at),
          Number(t.sort_order ?? 0),
          str(t.created_at),
          str(t.updated_at)
        );
      topicIdMap.set(Number(t.id), Number(res.lastInsertRowid));
    }

    // 3. Study plans
    const plans = sourceDb.prepare('SELECT * FROM study_plans ORDER BY id ASC').all() as Array<Record<string, unknown>>;
    for (const p of plans) {
      const newTopicId = topicIdMap.get(Number(p.topic_id));
      if (!newTopicId) continue;
      const syncId = typeof p.sync_id === 'string' && p.sync_id ? p.sync_id : generateUuidV4();
      targetDb
        .prepare(
          `INSERT OR IGNORE INTO study_plans (
             sync_id, topic_id, scheduled_date, planned_minutes, status, notes, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          newTopicId,
          str(p.scheduled_date),
          Number(p.planned_minutes ?? 45),
          str(p.status, 'planned'),
          str(p.notes, ''),
          str(p.created_at),
          str(p.updated_at ?? p.created_at)
        );
    }

    // 4. Study sessions
    const sessions = sourceDb
      .prepare('SELECT * FROM study_sessions ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    for (const ss of sessions) {
      const syncId = typeof ss.sync_id === 'string' && ss.sync_id ? ss.sync_id : generateUuidV4();
      const newTopicId = ss.topic_id !== null ? topicIdMap.get(Number(ss.topic_id)) ?? null : null;
      const newSubId = ss.subject_id !== null ? subjectIdMap.get(Number(ss.subject_id)) ?? null : null;
      targetDb
        .prepare(
          `INSERT OR IGNORE INTO study_sessions (
             sync_id, topic_id, subject_id, session_type, started_at, ended_at,
             duration_seconds, completed_topic, study_date, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          newTopicId,
          newSubId,
          str(ss.session_type, 'topic_timer'),
          str(ss.started_at),
          str(ss.ended_at),
          Number(ss.duration_seconds ?? 0),
          Number(ss.completed_topic ?? 0),
          str(ss.study_date),
          str(ss.updated_at ?? ss.ended_at)
        );
    }

    // 5. Revisions
    const revisions = sourceDb
      .prepare('SELECT * FROM revisions ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    for (const r of revisions) {
      const newTopicId = topicIdMap.get(Number(r.topic_id));
      const newSubId = subjectIdMap.get(Number(r.subject_id));
      if (!newTopicId || !newSubId) continue;
      const syncId = typeof r.sync_id === 'string' && r.sync_id ? r.sync_id : generateUuidV4();
      targetDb
        .prepare(
          `INSERT OR IGNORE INTO revisions (
             sync_id, topic_id, subject_id, revision_number, scheduled_date, original_scheduled_date,
             status, completed_at, rescheduled_count, confidence_rating, source, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          newTopicId,
          newSubId,
          Number(r.revision_number ?? 1),
          str(r.scheduled_date),
          str(r.original_scheduled_date),
          str(r.status, 'pending'),
          optStr(r.completed_at),
          Number(r.rescheduled_count ?? 0),
          optNum(r.confidence_rating),
          str(r.source, 'spaced_repetition'),
          str(r.updated_at ?? r.completed_at, new Date().toISOString())
        );
    }

    // 6. Exams
    const exams = sourceDb.prepare('SELECT * FROM exams ORDER BY id ASC').all() as Array<Record<string, unknown>>;
    for (const e of exams) {
      const newSubId = subjectIdMap.get(Number(e.subject_id));
      if (!newSubId) continue;
      const syncId = typeof e.sync_id === 'string' && e.sync_id ? e.sync_id : generateUuidV4();
      targetDb
        .prepare(
          `INSERT OR IGNORE INTO exams (sync_id, subject_id, exam_name, exam_date, notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          newSubId,
          str(e.exam_name),
          str(e.exam_date),
          str(e.notes, ''),
          str(e.created_at),
          str(e.updated_at ?? e.created_at)
        );
    }

    // 7. Topic notes
    const notes = sourceDb
      .prepare('SELECT * FROM topic_notes ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    for (const n of notes) {
      const syncId = typeof n.sync_id === 'string' && n.sync_id ? n.sync_id : generateUuidV4();
      const newTopicId = n.topic_id !== null ? topicIdMap.get(Number(n.topic_id)) ?? null : null;
      const newSubId = n.subject_id !== null ? subjectIdMap.get(Number(n.subject_id)) ?? null : null;
      targetDb
        .prepare(
          `INSERT OR IGNORE INTO topic_notes (
             sync_id, topic_id, subject_id, note_type, language, title, content, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          newTopicId,
          newSubId,
          str(n.note_type, 'short_notes'),
          str(n.language, 'english'),
          str(n.title),
          str(n.content),
          str(n.created_at),
          str(n.updated_at ?? n.created_at)
        );
    }

    // 8. AI conversations & messages
    const convs = sourceDb
      .prepare('SELECT * FROM ai_conversations ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    for (const c of convs) {
      const syncId = typeof c.sync_id === 'string' && c.sync_id ? c.sync_id : generateUuidV4();
      const existing = targetDb
        .prepare('SELECT id FROM ai_conversations WHERE sync_id = ?')
        .get(syncId) as { id: number } | undefined;
      if (existing) {
        convIdMap.set(Number(c.id), Number(existing.id));
        continue;
      }
      const res = targetDb
        .prepare(
          `INSERT INTO ai_conversations (sync_id, title, language, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(syncId, str(c.title), str(c.language, 'english'), str(c.created_at), str(c.updated_at));
      convIdMap.set(Number(c.id), Number(res.lastInsertRowid));
    }

    const msgs = sourceDb
      .prepare('SELECT * FROM ai_messages ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    for (const m of msgs) {
      const newConvId = convIdMap.get(Number(m.conversation_id));
      if (!newConvId) continue;
      const syncId = typeof m.sync_id === 'string' && m.sync_id ? m.sync_id : generateUuidV4();
      targetDb
        .prepare(
          `INSERT OR IGNORE INTO ai_messages (sync_id, conversation_id, role, content, language, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          newConvId,
          str(m.role),
          str(m.content),
          str(m.language, 'english'),
          str(m.created_at),
          str(m.updated_at ?? m.created_at)
        );
    }

    // 9. Quiz sessions & questions
    const quizzes = sourceDb
      .prepare('SELECT * FROM quiz_sessions ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    for (const q of quizzes) {
      const syncId = typeof q.sync_id === 'string' && q.sync_id ? q.sync_id : generateUuidV4();
      const existing = targetDb
        .prepare('SELECT id FROM quiz_sessions WHERE sync_id = ?')
        .get(syncId) as { id: number } | undefined;
      if (existing) {
        quizIdMap.set(Number(q.id), Number(existing.id));
        continue;
      }
      const newSubId = q.subject_id !== null ? subjectIdMap.get(Number(q.subject_id)) ?? null : null;
      const oldTopicIds = parseJsonSafe<number[]>(q.topic_ids_json, []);
      const oldRecIds = parseJsonSafe<number[]>(q.recommended_topic_ids_json, []);
      const mappedTopicIds = oldTopicIds
        .map((id) => topicIdMap.get(id))
        .filter((id): id is number => id !== undefined);
      const mappedRecIds = oldRecIds
        .map((id) => topicIdMap.get(id))
        .filter((id): id is number => id !== undefined);

      const res = targetDb
        .prepare(
          `INSERT INTO quiz_sessions (
             sync_id, subject_id, title, topic_ids_json, total_questions, answered_count,
             correct_count, accuracy_percent, weak_concepts_json, recommended_topic_ids_json,
             created_at, completed_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          newSubId,
          str(q.title),
          JSON.stringify(mappedTopicIds),
          Number(q.total_questions ?? 0),
          Number(q.answered_count ?? 0),
          Number(q.correct_count ?? 0),
          Number(q.accuracy_percent ?? 0),
          str(q.weak_concepts_json, '[]'),
          JSON.stringify(mappedRecIds),
          str(q.created_at),
          optStr(q.completed_at),
          str(q.updated_at ?? q.completed_at ?? q.created_at)
        );
      quizIdMap.set(Number(q.id), Number(res.lastInsertRowid));
    }

    const questions = sourceDb
      .prepare('SELECT * FROM quiz_questions ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    for (const qq of questions) {
      const newQuizId = quizIdMap.get(Number(qq.quiz_session_id));
      if (!newQuizId) continue;
      const newTopicId = qq.topic_id !== null ? topicIdMap.get(Number(qq.topic_id)) ?? null : null;
      const syncId = typeof qq.sync_id === 'string' && qq.sync_id ? qq.sync_id : generateUuidV4();
      targetDb
        .prepare(
          `INSERT OR IGNORE INTO quiz_questions (
             sync_id, quiz_session_id, topic_id, question_type, prompt, options_json,
             correct_answer, explanation, concept_tag, user_answer, is_correct,
             score_percent, ai_feedback, answered_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          newQuizId,
          newTopicId,
          str(qq.question_type),
          str(qq.prompt),
          str(qq.options_json, '[]'),
          str(qq.correct_answer),
          str(qq.explanation),
          str(qq.concept_tag, 'General'),
          optStr(qq.user_answer),
          optNum(qq.is_correct),
          optNum(qq.score_percent),
          optStr(qq.ai_feedback),
          optStr(qq.answered_at),
          str(qq.updated_at ?? qq.answered_at, new Date().toISOString())
        );
    }

    // 10. Weekly reports & settings
    const reports = sourceDb
      .prepare('SELECT * FROM weekly_reports ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    for (const wr of reports) {
      const syncId = typeof wr.sync_id === 'string' && wr.sync_id ? wr.sync_id : generateUuidV4();
      targetDb
        .prepare(
          `INSERT OR IGNORE INTO weekly_reports (
             sync_id, week_start_date, week_end_date, metrics_json,
             ai_summary_markdown, next_week_targets_json, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          syncId,
          str(wr.week_start_date),
          str(wr.week_end_date),
          str(wr.metrics_json, '{}'),
          str(wr.ai_summary_markdown),
          str(wr.next_week_targets_json, '[]'),
          str(wr.created_at),
          str(wr.updated_at ?? wr.created_at)
        );
    }

    const settings = sourceDb
      .prepare('SELECT key, value_json, updated_at FROM app_settings')
      .all() as Array<{ key: string; value_json: string; updated_at: string }>;
    for (const st of settings) {
      targetDb
        .prepare(
          `INSERT OR IGNORE INTO app_settings (key, value_json, updated_at)
           VALUES (?, ?, ?)`
        )
        .run(st.key, st.value_json, st.updated_at);
    }
  });

  // Mark legacy database as migrated so subsequent logins don't re-import it
  try {
    sourceDb
      .prepare(
        `CREATE TABLE IF NOT EXISTS sync_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);`
      )
      .run();
    sourceDb
      .prepare(
        `INSERT INTO sync_state (key, value) VALUES ('legacy_migrated', '1')
         ON CONFLICT(key) DO UPDATE SET value = '1'`
      )
      .run();
  } catch {
    // ignore if sourceDb cannot write sync_state
  }

  targetAdapter.queueAllLocalForUpload();
  return { ...summary, alreadyMigrated: true };
}
