import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from './runner';

const migrations = [
  { id: '001_a', sql: 'CREATE TABLE foo (id INTEGER PRIMARY KEY);' },
  { id: '002_b', sql: 'CREATE TABLE bar (id INTEGER PRIMARY KEY);' },
];

describe('runMigrations', () => {
  let db: Database.Database;
  beforeEach(() => { db = new Database(':memory:'); });

  it('runs all on empty db', () => {
    runMigrations(db, migrations);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[];
    expect(tables.map(t => t.name).sort()).toEqual(['_migrations', 'bar', 'foo']);
  });

  it('is idempotent', () => {
    runMigrations(db, migrations);
    runMigrations(db, migrations);
    const applied = db.prepare('SELECT id FROM _migrations').all() as { id: string }[];
    expect(applied).toHaveLength(2);
  });

  it('runs only new migrations', () => {
    runMigrations(db, [migrations[0]!]);
    runMigrations(db, migrations);
    const applied = db.prepare('SELECT id FROM _migrations ORDER BY id').all() as { id: string }[];
    expect(applied.map(a => a.id)).toEqual(['001_a', '002_b']);
  });
});
