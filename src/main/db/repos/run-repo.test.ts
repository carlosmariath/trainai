import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { RunRepo } from './run-repo';

describe('RunRepo', () => {
  let db: Db;
  let repo: RunRepo;

  beforeEach(() => {
    db = openDb(':memory:');
    repo = new RunRepo(db);
  });

  const sampleInput = {
    name: 'run-1',
    configSnapshot: { model: 'claude-sonnet-4-6', maxTurns: 10 },
    targetAgentSnapshot: { url: 'http://localhost:3000', auth: 'none' },
    caseIds: ['case-a', 'case-b'],
  };

  it('round-trips configSnapshot, targetAgentSnapshot, caseIds; defaults status=queued', () => {
    const r = repo.insert(sampleInput);
    const found = repo.findById(r.id)!;
    expect(found.name).toBe('run-1');
    expect(found.configSnapshot).toEqual({ model: 'claude-sonnet-4-6', maxTurns: 10 });
    expect(found.targetAgentSnapshot).toEqual({ url: 'http://localhost:3000', auth: 'none' });
    expect(found.caseIds).toEqual(['case-a', 'case-b']);
    expect(found.status).toBe('queued');
  });

  it('startedAt absent on fresh insert', () => {
    const r = repo.insert(sampleInput);
    expect('startedAt' in r).toBe(false);
  });

  it('markStarted sets status=running and startedAt', () => {
    const r = repo.insert(sampleInput);
    repo.markStarted(r.id);
    const found = repo.findById(r.id)!;
    expect(found.status).toBe('running');
    expect(found.startedAt).toBeTruthy();
  });

  it('finish sets status, stats, finishedAt', () => {
    const r = repo.insert(sampleInput);
    repo.markStarted(r.id);
    repo.finish(r.id, 'completed', { passRate: 1 });
    const found = repo.findById(r.id)!;
    expect(found.status).toBe('completed');
    expect(found.stats).toEqual({ passRate: 1 });
    expect(found.finishedAt).toBeTruthy();
  });

  it('list is newest-first (ROWID DESC)', () => {
    repo.insert({ ...sampleInput, name: 'A' });
    repo.insert({ ...sampleInput, name: 'B' });
    expect(repo.list()[0]!.name).toBe('B');
  });

  it('list newest-first is stable across 5 runs', () => {
    for (let i = 0; i < 5; i++) {
      const testDb = openDb(':memory:');
      const testRepo = new RunRepo(testDb);
      testRepo.insert({ ...sampleInput, name: 'A' });
      testRepo.insert({ ...sampleInput, name: 'B' });
      expect(testRepo.list()[0]!.name).toBe('B');
    }
  });

  it('returns null for unknown id', () => {
    expect(repo.findById('nope')).toBeNull();
  });
});
