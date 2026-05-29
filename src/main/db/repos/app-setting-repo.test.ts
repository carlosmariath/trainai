import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { AppSettingRepo } from './app-setting-repo';

describe('AppSettingRepo', () => {
  let db: Db, repo: AppSettingRepo;
  beforeEach(() => { db = openDb(':memory:'); repo = new AppSettingRepo(db); });

  it('set and get a value', () => {
    repo.set('language', 'en');
    expect(repo.get('language')).toBe('en');
  });

  it('returns null for unknown key', () => {
    expect(repo.get('nonexistent')).toBeNull();
  });

  it('upserts (overwrites) existing value', () => {
    repo.set('language', 'en');
    repo.set('language', 'pt');
    expect(repo.get('language')).toBe('pt');
  });
});
