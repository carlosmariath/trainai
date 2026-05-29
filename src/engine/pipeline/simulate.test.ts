import { describe, it, expect, vi } from 'vitest';
import { simulate, type SimulateInput } from './simulate';
import type { LLMConnector } from '../connectors/types';
import { ok } from '../result';

function scriptedPersona(scripts: { message: string; state: 'continue' | 'satisfied' | 'gave_up' }[]): LLMConnector {
  let i = 0;
  return {
    chat: async () => {
      const turn = scripts[i++]!;
      return ok({ text: '', parsed: turn, latencyMs: 1 });
    },
  };
}

const fakeTarget = vi.fn(async () => ok({ text: 'ok, processing', status: 200, latencyMs: 5 }));

describe('simulate', () => {
  it('runs persona ↔ target until satisfied', async () => {
    const persona = scriptedPersona([
      { message: 'quero cancelar', state: 'continue' },
      { message: 'obrigado!', state: 'satisfied' },
    ]);
    const input: SimulateInput = {
      personaSystemPrompt: 'You are a customer.',
      intent: 'cancelar conta',
      personaConnector: persona,
      personaModel: 'm',
      targetSend: fakeTarget,
      maxTurns: 10,
    };
    const r = await simulate(input);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.endReason).toBe('resolved_satisfied');
      expect(r.value.transcript).toHaveLength(3); // persona, target, persona
    }
  });

  it('ends with max_turns_reached when neither side gives up', async () => {
    const persona = scriptedPersona(Array(20).fill({ message: 'x', state: 'continue' }));
    const r = await simulate({
      personaSystemPrompt: 'You are a customer.',
      intent: 'i', personaConnector: persona, personaModel: 'm',
      targetSend: fakeTarget, maxTurns: 4,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.endReason).toBe('max_turns_reached');
  });
});
