import { describe, it, expect } from 'vitest';
import { judge } from './judge';
import type { LLMConnector } from '../connectors/types';
import { ok } from '../result';

const fake: LLMConnector = {
  chat: async () => ok({
    text: '',
    parsed: {
      criteria: [
        { id: 'c1', passed: true, evidence: 'turn 4: confirma' },
        { id: 'c2', passed: false, evidence: 'never offered refund' },
      ],
      overall_pass: false,
      score: 0.5,
      reasoning: 'partial',
      flags: ['off_topic'],
    },
    latencyMs: 1,
  }),
};

describe('judge', () => {
  it('produces structured verdict', async () => {
    const r = await judge({
      transcript: [
        { role: 'persona', text: 'quero cancelar', latencyMs: 0 },
        { role: 'target', text: 'ok', latencyMs: 0 },
      ],
      intent: 'cancelar',
      criteria: [
        { id: 'c1', description: 'agente confirmou', required: true },
        { id: 'c2', description: 'reembolso oferecido', required: true },
      ],
      connector: fake, model: 'm',
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.overallPass).toBe(false);
      expect(r.value.criteria).toHaveLength(2);
      expect(r.value.flags).toEqual(['off_topic']);
    }
  });
});
