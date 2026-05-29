import { describe, it, expect } from 'vitest';
import { llmAssistedParse } from './llm-assisted';
import type { LLMConnector } from '../connectors/types';
import { ok } from '../result';

const fakeConn: LLMConnector = {
  chat: async () => ok({
    text: '',
    parsed: {
      turns: [
        { speaker: 'customer', text: 'oi', confidence: 0.95 },
        { speaker: 'agent', text: 'olá', confidence: 0.9 },
      ],
      detected_format: 'free-form transcript in Portuguese',
      warnings: ['line 3 ambiguous'],
    },
    latencyMs: 1,
  }),
};

describe('llmAssistedParse', () => {
  it('uses connector to extract canonical turns', async () => {
    const r = await llmAssistedParse('alguma conversa qualquer', fakeConn, 'claude-sonnet-4-6');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.turns).toHaveLength(2);
      expect(r.value.strategy).toBe('llm-assisted');
      expect(r.value.parsedByModel).toBe('claude-sonnet-4-6');
      expect(r.value.warnings).toContain('line 3 ambiguous');
    }
  });
});
