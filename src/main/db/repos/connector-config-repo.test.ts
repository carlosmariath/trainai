import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { ConnectorConfigRepo, type ConnectorConfigInput } from './connector-config-repo';

describe('ConnectorConfigRepo', () => {
  let db: Db, repo: ConnectorConfigRepo;
  beforeEach(() => { db = openDb(':memory:'); repo = new ConnectorConfigRepo(db); });

  const sample: ConnectorConfigInput = {
    type: 'anthropic', name: 'Claude',
    settings: { model: 'claude-sonnet-4-6' },
    secretRefs: { apiKey_secret_ref: 'anthropic_key' },
  };

  it('round-trips settings + secretRefs', () => {
    const c = repo.insert(sample);
    const f = repo.findById(c.id)!;
    expect(f.type).toBe('anthropic');
    expect(f.settings.model).toBe('claude-sonnet-4-6');
    expect(f.secretRefs.apiKey_secret_ref).toBe('anthropic_key');
  });

  it('lists newest first', () => {
    repo.insert({ ...sample, name: 'A' });
    repo.insert({ ...sample, name: 'B' });
    expect(repo.list().map(c => c.name)).toEqual(['B', 'A']);
  });

  it('deletes', () => {
    const c = repo.insert(sample);
    repo.delete(c.id);
    expect(repo.findById(c.id)).toBeNull();
  });
});
