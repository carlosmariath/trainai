import Database from 'better-sqlite3';
import { runMigrations } from './migrations/runner';
import { migrations } from './migrations';

export type Db = Database.Database;

export function openDb(filename: string): Db {
  const db = new Database(filename);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  runMigrations(db, migrations);
  return db;
}
