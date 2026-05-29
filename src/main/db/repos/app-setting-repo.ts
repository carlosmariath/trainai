import type { Db } from '../index';

export class AppSettingRepo {
  constructor(private db: Db) {}
  get(key: string): string | null {
    const r = this.db.prepare('SELECT value FROM app_setting WHERE key = ?').get(key) as { value: string } | undefined;
    return r ? r.value : null;
  }
  set(key: string, value: string): void {
    this.db.prepare('INSERT INTO app_setting (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }
}
