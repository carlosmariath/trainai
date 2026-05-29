import { describe, it, expect } from 'vitest';
import { extractTestCase } from './extract';
import type { LLMConnector } from '../connectors/types';
import { ok } from '../result';

const fake: LLMConnector = {
  chat: async () => ok({
    text: '',
    parsed: {
      intent: 'cancelar conta',
      persona_profile: { tone: 'firme', knowledge_level: 'medium', emotional_state: 'frustrated', domain_context: 'streaming' },
      persona_system_prompt: 'You are a customer wanting to cancel.',
      success_criteria: [
        { id: 'c1', description: 'agente confirmou cancelamento', required: true },
        { id: 'c2', description: 'agente foi cordial', required: false },
      ],
      suggested_max_turns: 10,
    },
    latencyMs: 1,
  }),
};

describe('extractTestCase', () => {
  it('returns a TestCase draft from a conversation', async () => {
    const r = await extractTestCase({
      conversation: [
        { speaker: 'customer', text: 'quero cancelar' },
        { speaker: 'agent', text: 'tudo bem, vou processar' },
      ],
      connector: fake,
      model: 'claude-sonnet-4-6',
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.intent).toBe('cancelar conta');
      expect(r.value.successCriteria).toHaveLength(2);
      expect(r.value.maxTurns).toBe(10);
    }
  });
});
