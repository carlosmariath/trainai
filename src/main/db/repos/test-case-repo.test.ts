import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { ConversationRepo } from './conversation-repo';
import { TestCaseRepo, type TestCaseInput } from './test-case-repo';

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
});
