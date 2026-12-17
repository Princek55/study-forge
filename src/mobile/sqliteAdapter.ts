import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import migration001 from '../../electron/db/migrations/001_initial_schema.sql?raw';
import migration002 from '../../electron/db/migrations/002_ai_and_reports.sql?raw';
import migration003 from '../../electron/db/migrations/003_sync_metadata.sql?raw';

const IDB_NAME = 'studyforge-sqlite-store';
const IDB_STORE = 'databases';
export const LEGACY_IDB_KEY = 'studyforge.db';

export function getUserDbKey(userId: string | null): string {
  if (!userId) return LEGACY_IDB_KEY;
  const safe = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `studyforge-user-${safe}.db`;
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function readDbBytes(dbKey: string = LEGACY_IDB_KEY): Promise<Uint8Array | null> {
  try {
    const idb = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(dbKey);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Uint8Array) resolve(val);
        else if (val instanceof ArrayBuffer) resolve(new Uint8Array(val));
        else resolve(null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function writeDbBytes(bytes: Uint8Array, dbKey: string = LEGACY_IDB_KEY): Promise<void> {
  const idb = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(bytes, dbKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to persist SQLite DB'));
  });
}

function normalizeParams(params: unknown[]): SqlValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'bigint') return Number(p);
    if (typeof p === 'number' || typeof p === 'string' || p instanceof Uint8Array) return p;
    return String(p);
  });
}

/**
 * Synchronous DatabaseSync-compatible wrapper around sql.js (WebAssembly SQLite)
 * with debounced + lifecycle-triggered persistence to IndexedDB.
 */
export class WebSqliteDatabase {
  private flushTimer: number | null = null;
  private isFlushing = false;
  private dirty = false;

  constructor(
    private readonly raw: SqlJsDatabase,
    private readonly dbKey: string = LEGACY_IDB_KEY
  ) {
    this.raw.exec('PRAGMA foreign_keys = ON;');
  }

  static async open(dbKey: string = LEGACY_IDB_KEY): Promise<WebSqliteDatabase> {
    const SQL = await initSqlJs({
      locateFile: () => sqlWasmUrl,
    });
    const existing = await readDbBytes(dbKey);
    const raw = existing ? new SQL.Database(existing) : new SQL.Database();
    return new WebSqliteDatabase(raw, dbKey);
  }

  private schedulePersist(immediate = false): void {
    this.dirty = true;
    if (immediate) {
      if (this.flushTimer !== null) {
        window.clearTimeout(this.flushTimer);
        this.flushTimer = null;
      }
      void this.flush();
      return;
    }
    if (this.flushTimer !== null) return;
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, 60);
  }

  async flush(): Promise<void> {
    if (!this.dirty || this.isFlushing) return;
    this.isFlushing = true;
    this.dirty = false;
    try {
      const bytes = this.raw.export();
      await writeDbBytes(bytes, this.dbKey);
    } catch {
      this.dirty = true;
    } finally {
      this.isFlushing = false;
      if (this.dirty) {
        this.schedulePersist(false);
      }
    }
  }

  exec(sql: string): void {
    this.raw.exec(sql);
    const trimmed = sql.trim().toUpperCase();
    if (trimmed === 'COMMIT;' || trimmed === 'COMMIT') {
      this.schedulePersist(false);
    } else if (
      !trimmed.startsWith('BEGIN') &&
      !trimmed.startsWith('ROLLBACK') &&
      !trimmed.startsWith('PRAGMA') &&
      !trimmed.startsWith('SELECT')
    ) {
      this.schedulePersist(false);
    }
  }

  prepare(sql: string) {
    const raw = this.raw;
    const schedulePersist = (immediate = false) => this.schedulePersist(immediate);

    return {
      run(...params: unknown[]): { lastInsertRowid: number; changes: number } {
        const normalized = normalizeParams(params);
        raw.run(sql, normalized);
        const res = raw.exec('SELECT last_insert_rowid() AS id');
        const lastInsertRowid = Number(res[0]?.values?.[0]?.[0] ?? 0);
        const changes = raw.getRowsModified();
        schedulePersist(false);
        return { lastInsertRowid, changes };
      },

      get(...params: unknown[]): Record<string, unknown> | undefined {
        const stmt = raw.prepare(sql);
        try {
          if (params.length > 0) {
            stmt.bind(normalizeParams(params));
          }
          if (!stmt.step()) return undefined;
          return stmt.getAsObject() as Record<string, unknown>;
        } finally {
          stmt.free();
        }
      },

      all(...params: unknown[]): Array<Record<string, unknown>> {
        const stmt = raw.prepare(sql);
        try {
          if (params.length > 0) {
            stmt.bind(normalizeParams(params));
          }
          const rows: Array<Record<string, unknown>> = [];
          while (stmt.step()) {
            rows.push(stmt.getAsObject() as Record<string, unknown>);
          }
          return rows;
        } finally {
          stmt.free();
        }
      },
    };
  }

  close(): void {
    void this.flush();
    this.raw.close();
  }
}

const MIGRATIONS: Array<{ name: string; sql: string }> = [
  { name: '001_initial_schema.sql', sql: migration001 },
  { name: '002_ai_and_reports.sql', sql: migration002 },
  { name: '003_sync_metadata.sql', sql: migration003 },
];

export function runBrowserMigrations(db: WebSqliteDatabase): string[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db.prepare('SELECT name FROM migrations ORDER BY id ASC').all() as Array<{ name: string }>;
  const applied = new Set(appliedRows.map((r) => r.name));
  const newlyApplied: string[] = [];

  for (const mig of MIGRATIONS) {
    if (applied.has(mig.name)) continue;
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(mig.sql);
      db.prepare('INSERT INTO migrations (name, applied_at) VALUES (?, ?)').run(
        mig.name,
        new Date().toISOString()
      );
      db.exec('COMMIT;');
      newlyApplied.push(mig.name);
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore rollback failure
      }
      throw err;
    }
  }

  return newlyApplied;
}
