import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { TargetAgentRepo, type TargetAgentInput } from './target-agent-repo';

describe('TargetAgentRepo', () => {
  let db: Db, repo: TargetAgentRepo;
  beforeEach(() => { db = openDb(':memory:'); repo = new TargetAgentRepo(db); });

  const sample: TargetAgentInput = {
    name: 'My Agent',
    httpConfig: {
      url: 'https://x/agent', method: 'POST', headers: {}, sessionMode: 'full_history',
      bodyTemplate: '{"messages": {{messages}}}', responseTextPath: '$.text',
      timeoutMs: 30000, retries: 1, retryOnStatuses: [429],
    },
    authConfig: { type: 'bearer', token_secret_ref: 'tok' },
  };

  it('round-trips http + auth config', () => {
    const a = repo.insert(sample);
    const f = repo.findById(a.id)!;
    expect(f.name).toBe('My Agent');
    expect(f.httpConfig.url).toBe('https://x/agent');
    expect(f.authConfig.type).toBe('bearer');
  });

  it('lists newest first', () => {
    repo.insert({ ...sample, name: 'A' });
    repo.insert({ ...sample, name: 'B' });
    expect(repo.list().map(a => a.name)).toEqual(['B', 'A']);
  });

  it('updates fields', () => {
    const a = repo.insert(sample);
    repo.update(a.id, { name: 'Renamed', versionTag: 'v2' });
    const f = repo.findById(a.id)!;
    expect(f.name).toBe('Renamed');
    expect(f.versionTag).toBe('v2');
  });

  it('optional fields absent when not provided', () => {
    const a = repo.insert(sample);
    const f = repo.findById(a.id)!;
    expect('versionTag' in f).toBe(false);
    expect('notes' in f).toBe(false);
  });

  it('deletes', () => {
    const a = repo.insert(sample);
    repo.delete(a.id);
    expect(repo.findById(a.id)).toBeNull();
  });
});
