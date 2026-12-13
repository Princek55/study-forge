import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { withTransaction } from './connection';

/**
 * Resolves the migrations folder in development, Vitest, and packaged ASAR builds.
 */
export function resolveMigrationsDir(): string {
  const candidates = [
    path.join(__dirname, 'migrations'),
    path.resolve(process.cwd(), 'electron', 'db', 'migrations'),
    path.join(process.resourcesPath ?? '', 'app.asar', 'electron', 'db', 'migrations'),
    path.join(process.resourcesPath ?? '', 'migrations'),
  ];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(`Unable to locate SQLite migrations directory. Checked: ${candidates.join(', ')}`);
}

/**
 * Applies any pending numbered .sql migrations inside transactions and records them in `migrations`.
 */
export function runMigrations(db: DatabaseSync, migrationsDir: string = resolveMigrationsDir()): string[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db.prepare('SELECT name FROM migrations ORDER BY id ASC').all() as Array<{ name: string }>;
  const applied = new Set(appliedRows.map((r) => r.name));

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  const newlyApplied: string[] = [];

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    withTransaction(db, () => {
      db.exec(sql);
      db.prepare('INSERT INTO migrations (name, applied_at) VALUES (?, ?)').run(file, new Date().toISOString());
    });
    newlyApplied.push(file);
  }

  return newlyApplied;
}
