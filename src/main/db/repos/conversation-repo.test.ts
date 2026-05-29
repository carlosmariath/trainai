import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { ConversationRepo, type ConversationInput } from './conversation-repo';

describe('ConversationRepo', () => {
  let db: Db; let repo: ConversationRepo;
  beforeEach(() => { db = openDb(':memory:'); repo = new ConversationRepo(db); });

  const sample: ConversationInput = {
    title: 'Refund chat',
    sourceFormat: 'csv',
    rawPath: '/tmp/x.csv',
    parsedTurns: [{ speaker: 'customer', text: 'hi' }],
    parseStrategy: 'structured-csv',
    parseWarnings: [],
  };

  it('inserts and finds by id', () => {
    const c = repo.insert(sample);
    expect(c.id).toMatch(/^[A-Za-z0-9_-]{21}$/);
    const found = repo.findById(c.id);
    expect(found?.title).toBe('Refund chat');
    expect(found?.parsedTurns[0]?.text).toBe('hi');
  });

  it('lists in reverse chrono order', () => {
    repo.insert({ ...sample, title: 'A' });
    repo.insert({ ...sample, title: 'B' });
    const list = repo.list();
    expect(list.map(c => c.title)).toEqual(['B', 'A']);
  });

  it('optional fields absent when not provided', () => {
    const c = repo.insert({
      title: 't',
      sourceFormat: 'json',
      parsedTurns: [],
      parseStrategy: 'structured-json',
      parseWarnings: [],
    });
    const found = repo.findById(c.id)!;
    expect('rawPath' in found).toBe(false);
    expect('parsedByModel' in found).toBe(false);
  });
});
