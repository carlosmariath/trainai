import { describe, it, expect } from 'vitest';
import { parseStructuredCsv } from './structured-csv';

describe('parseStructuredCsv', () => {
  it('parses speaker/text columns', () => {
    const raw = 'speaker,text\ncustomer,hi there\nagent,"hello, how can I help?"';
    const r = parseStructuredCsv(raw);
    expect(r.turns).toEqual([
      { speaker: 'customer', text: 'hi there' },
      { speaker: 'agent', text: 'hello, how can I help?' },
    ]);
  });
});
