import { describe, it, expect } from 'vitest';
import { parseStructuredJson } from './structured-json';

describe('parseStructuredJson', () => {
  it('maps role to canonical speaker', () => {
    const raw = JSON.stringify([
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: 'hello' },
    ]);
    const r = parseStructuredJson(raw);
    expect(r.turns).toEqual([
      { speaker: 'customer', text: 'hi' },
      { speaker: 'agent', text: 'hello' },
    ]);
    expect(r.strategy).toBe('structured-json');
  });
  it('supports speaker/text and sender/message variants', () => {
    const raw = JSON.stringify([
      { speaker: 'customer', text: 'a' },
      { sender: 'bot', message: 'b' },
    ]);
    const r = parseStructuredJson(raw);
    expect(r.turns[0]?.speaker).toBe('customer');
    expect(r.turns[1]?.speaker).toBe('agent');
  });
});
