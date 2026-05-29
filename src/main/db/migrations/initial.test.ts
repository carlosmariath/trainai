import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from './runner';
import { migrations } from './index';

describe('initial migration', () => {
  it('creates all tables and indices', () => {
    const db = new Database(':memory:');
    runMigrations(db, migrations);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as { name: string }[];
    expect(tables.map(t => t.name)).toEqual(
      ['_migrations','app_setting','case_run','connector_config','conversation','run','run_config','target_agent','test_case']
    );
  });
});
