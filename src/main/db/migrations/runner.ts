import type Database from 'better-sqlite3';

export type Migration = { id: string; sql: string };

export function runMigrations(db: Database.Database, migrations: Migration[]): void {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')));`);
  const stmt = db.prepare('SELECT id FROM _migrations WHERE id = ?');
  const insert = db.prepare('INSERT INTO _migrations (id) VALUES (?)');
  const apply = db.transaction((m: Migration) => {
    db.exec(m.sql);
    insert.run(m.id);
  });
  for (const m of migrations) {
    if (!stmt.get(m.id)) apply(m);
  }
}
