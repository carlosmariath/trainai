import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { ConversationRepo } from './conversation-repo';
import { TestCaseRepo, type TestCaseInput } from './test-case-repo';
import { RunRepo } from './run-repo';
import { CaseRunRepo } from './case-run-repo';

describe('TestCaseRepo', () => {
  let db: Db, repo: TestCaseRepo, convId: string;
  beforeEach(() => {
    db = openDb(':memory:');
    const cr = new ConversationRepo(db);
    convId = cr.insert({ title: 't', sourceFormat: 'csv', parsedTurns: [], parseStrategy: 'p', parseWarnings: [] }).id;
    repo = new TestCaseRepo(db);
  });

  const sample: TestCaseInput = {
    conversationId: '', title: 'case',
    intent: 'refund', personaProfile: { tone: 'calm' },
    personaSystemPrompt: 'You are a customer',
    successCriteria: [{ id: 'c1', description: 'X', required: true }],
    maxTurns: 10, extractionMetadata: {},
  };

  it('round-trips', () => {
    const c = repo.insert({ ...sample, conversationId: convId });
    const f = repo.findById(c.id)!;
    expect(f.intent).toBe('refund');
    expect(f.successCriteria[0]?.id).toBe('c1');
  });

  it('lists by conversation', () => {
    repo.insert({ ...sample, conversationId: convId, title: 'a' });
    repo.insert({ ...sample, conversationId: convId, title: 'b' });
    expect(repo.listByConversation(convId)).toHaveLength(2);
  });

  it('update merges patch and re-serializes JSON', () => {
    const c = repo.insert({ ...sample, conversationId: convId });
    repo.update(c.id, {
      intent: 'changed',
      maxTurns: 3,
      successCriteria: [{ id: 'c2', description: 'Y', required: false }],
    });
    const found = repo.findById(c.id)!;
    expect(found.intent).toBe('changed');
    expect(found.maxTurns).toBe(3);
    expect(found.successCriteria[0]?.id).toBe('c2');
    expect(found.title).toBe('case');
  });

  it('update throws on missing id', () => {
    expect(() => repo.update('nonexistent', { title: 'x' })).toThrow();
  });

  it('deletes a case that has been used in runs (cascades case_runs, no FK error)', () => {
    const c = repo.insert({ ...sample, conversationId: convId });
    const runs = new RunRepo(db);
    const caseRuns = new CaseRunRepo(db);
    const run = runs.insert({ name: 'r', configSnapshot: {}, targetAgentSnapshot: {}, caseIds: [c.id] });
    caseRuns.create(run.id, c.id);
    expect(caseRuns.listByRun(run.id)).toHaveLength(1);

    expect(() => repo.delete(c.id)).not.toThrow();
    expect(repo.findById(c.id)).toBeNull();
    expect(caseRuns.listByRun(run.id)).toHaveLength(0);
  });
});
