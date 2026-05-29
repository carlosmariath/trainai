import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { ConversationRepo } from './conversation-repo';
import { TestCaseRepo } from './test-case-repo';
import { RunRepo } from './run-repo';
import { CaseRunRepo } from './case-run-repo';

describe('CaseRunRepo', () => {
  let db: Db;
  let repo: CaseRunRepo;
  let runId: string;
  let caseId: string;

  beforeEach(() => {
    db = openDb(':memory:');

    // Create conversation + test_case (FK chain: case_run -> test_case -> conversation)
    const convRepo = new ConversationRepo(db);
    const conv = convRepo.insert({
      title: 'Test Conv',
      sourceFormat: 'csv',
      parsedTurns: [],
      parseStrategy: 'manual',
      parseWarnings: [],
    });

    const tcRepo = new TestCaseRepo(db);
    const tc = tcRepo.insert({
      conversationId: conv.id,
      title: 'Test Case',
      intent: 'verify behavior',
      personaProfile: { tone: 'neutral' },
      personaSystemPrompt: 'Act like a user',
      successCriteria: [{ id: 'c1', description: 'succeeds', required: true }],
      maxTurns: 5,
      extractionMetadata: {},
    });
    caseId = tc.id;

    // Create run (FK: case_run -> run)
    const runRepo = new RunRepo(db);
    const run = runRepo.insert({
      name: 'test-run',
      configSnapshot: {},
      targetAgentSnapshot: {},
      caseIds: [caseId],
    });
    runId = run.id;

    repo = new CaseRunRepo(db);
  });

  it('create returns queued case_run with empty transcript', () => {
    const cr = repo.create(runId, caseId);
    expect(cr.runId).toBe(runId);
    expect(cr.caseId).toBe(caseId);
    expect(cr.status).toBe('queued');
    expect(cr.transcript).toEqual([]);
  });

  it('optional fields absent on fresh create', () => {
    const cr = repo.create(runId, caseId);
    expect('startedAt' in cr).toBe(false);
    expect('finishedAt' in cr).toBe(false);
    expect('endReason' in cr).toBe(false);
    expect('judgeResult' in cr).toBe(false);
    expect('overallPass' in cr).toBe(false);
    expect('score' in cr).toBe(false);
    expect('error' in cr).toBe(false);
  });

  it('markStarted sets status=running', () => {
    const cr = repo.create(runId, caseId);
    repo.markStarted(cr.id);
    const found = repo.findById(cr.id)!;
    expect(found.status).toBe('running');
    expect(found.startedAt).toBeTruthy();
  });

  it('appendTurn twice produces transcript of length 2 in order', () => {
    const cr = repo.create(runId, caseId);
    repo.appendTurn(cr.id, { role: 'persona', text: 'Hello' });
    repo.appendTurn(cr.id, { role: 'target', text: 'Hi there' });
    const found = repo.findById(cr.id)!;
    expect(found.transcript).toHaveLength(2);
    expect(found.transcript[0]!.role).toBe('persona');
    expect(found.transcript[0]!.text).toBe('Hello');
    expect(found.transcript[1]!.role).toBe('target');
    expect(found.transcript[1]!.text).toBe('Hi there');
  });

  it('finish with judgeResult round-trips, overallPass is boolean true, score is number', () => {
    const cr = repo.create(runId, caseId);
    repo.markStarted(cr.id);
    repo.finish(cr.id, {
      status: 'completed',
      endReason: 'max_turns',
      judgeResult: {
        criteria: [{ id: 'c1', passed: true, evidence: 'met' }],
        overallPass: true,
        score: 0.8,
        reasoning: 'looks good',
      },
      overallPass: true,
      score: 0.8,
    });

    const found = repo.findById(cr.id)!;
    expect(found.status).toBe('completed');
    expect(found.endReason).toBe('max_turns');
    expect(found.finishedAt).toBeTruthy();
    expect(found.judgeResult).toBeDefined();
    expect(found.judgeResult!.score).toBe(0.8);
    expect(found.judgeResult!.criteria[0]!.passed).toBe(true);
    expect(found.overallPass).toBe(true);
    expect(typeof found.overallPass).toBe('boolean');
    expect(found.score).toBe(0.8);
  });

  it('finish with overallPass:false stores false (not truthy 0)', () => {
    const cr = repo.create(runId, caseId);
    repo.finish(cr.id, { status: 'completed', overallPass: false });
    const found = repo.findById(cr.id)!;
    expect(found.overallPass).toBe(false);
    expect(typeof found.overallPass).toBe('boolean');
  });

  it('finish with error stores error object', () => {
    const cr = repo.create(runId, caseId);
    repo.finish(cr.id, { status: 'error', error: { message: 'timeout', code: 504 } });
    const found = repo.findById(cr.id)!;
    expect(found.status).toBe('error');
    expect(found.error).toEqual({ message: 'timeout', code: 504 });
  });

  it('listByRun returns in insertion order (ROWID ASC)', () => {
    const c1 = repo.create(runId, caseId);
    const c2 = repo.create(runId, caseId);
    const list = repo.listByRun(runId);
    expect(list[0]!.id).toBe(c1.id);
    expect(list[1]!.id).toBe(c2.id);
  });

  it('listByRun insertion order is stable across 5 runs', () => {
    for (let i = 0; i < 5; i++) {
      const testDb = openDb(':memory:');

      // Recreate FK rows in each isolated db
      const convRepo = new ConversationRepo(testDb);
      const conv = convRepo.insert({ title: 'c', sourceFormat: 'csv', parsedTurns: [], parseStrategy: 'p', parseWarnings: [] });
      const tcRepo = new TestCaseRepo(testDb);
      const tc = tcRepo.insert({
        conversationId: conv.id, title: 'tc', intent: 'x', personaProfile: {},
        personaSystemPrompt: 'p', successCriteria: [], maxTurns: 1, extractionMetadata: {},
      });
      const runRepo = new RunRepo(testDb);
      const run = runRepo.insert({ name: 'r', configSnapshot: {}, targetAgentSnapshot: {}, caseIds: [] });
      const crRepo = new CaseRunRepo(testDb);
      const x1 = crRepo.create(run.id, tc.id);
      const x2 = crRepo.create(run.id, tc.id);
      const list = crRepo.listByRun(run.id);
      expect(list[0]!.id).toBe(x1.id);
      expect(list[1]!.id).toBe(x2.id);
    }
  });

  it('appendTurn throws on unknown id', () => {
    expect(() => repo.appendTurn('bad-id', { role: 'persona', text: 'hi' })).toThrow();
  });

  it('returns null for unknown findById', () => {
    expect(repo.findById('nope')).toBeNull();
  });
});
