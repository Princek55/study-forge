import { DatabaseSync } from 'node:sqlite';
import { AppSettings } from '../../../shared/types';

export const DEFAULT_SETTINGS: AppSettings = {
  dailyGoalMinutes: 180,
  dailyGoalTopics: 3,
  pomodoroFocusMinutes: 25,
  pomodoroShortBreakMinutes: 5,
  pomodoroLongBreakMinutes: 15,
  desktopNotifications: true,
  revisionReminderEnabled: true,
  aiProvider: 'gemini',
  aiModel: 'gemini-3.5-flash-lite',
  aiBaseUrl: '',
  shareStudyContextWithAi: true,
  defaultLanguage: 'english',
};

export class SettingsRepository {
  constructor(private readonly db: DatabaseSync) {}

  getAll(): AppSettings {
    const rows = this.db.prepare('SELECT key, value_json FROM app_settings').all() as Array<{
      key: string;
      value_json: string;
    }>;

    const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      if (row.key in DEFAULT_SETTINGS) {
        try {
          merged[row.key] = JSON.parse(row.value_json);
        } catch {
          // ignore malformed setting and retain default
        }
      }
    }
    return merged as unknown as AppSettings;
  }

  update(patch: Partial<AppSettings>): AppSettings {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO app_settings (key, value_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = excluded.updated_at
    `);

    for (const [key, val] of Object.entries(patch)) {
      if (val !== undefined && key in DEFAULT_SETTINGS) {
        stmt.run(key, JSON.stringify(val), now);
      }
    }
    return this.getAll();
  }

  hasNotificationBeenSent(dedupKey: string): boolean {
    const row = this.db
      .prepare('SELECT dedup_key FROM notification_log WHERE dedup_key = ?')
      .get(dedupKey) as { dedup_key: string } | undefined;
    return Boolean(row);
  }

  markNotificationSent(dedupKey: string): void {
    this.db
      .prepare(
        `INSERT INTO notification_log (dedup_key, sent_at) VALUES (?, ?)
         ON CONFLICT(dedup_key) DO UPDATE SET sent_at = excluded.sent_at`
      )
      .run(dedupKey, new Date().toISOString());
  }
}
