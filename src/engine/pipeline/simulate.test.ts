import { describe, it, expect, vi } from 'vitest';
import { simulate, type SimulateInput } from './simulate';
import type { LLMConnector } from '../connectors/types';
import { ok, err } from '../result';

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
    let tc = 0;
    const varyingTarget = vi.fn(async () => ok({ text: `reply ${tc++}`, status: 200, latencyMs: 5 }));
    const r = await simulate({
      personaSystemPrompt: 'You are a customer.',
      intent: 'i', personaConnector: persona, personaModel: 'm',
      targetSend: varyingTarget, maxTurns: 4,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.endReason).toBe('max_turns_reached');
  });

  it('detects target loop and ends with target_looping', async () => {
    const persona = scriptedPersona(Array(10).fill({ message: 'ainda preciso de ajuda', state: 'continue' }));
    const repeatTarget = vi.fn(async () => ok({ text: 'desculpe, pode repetir?', status: 200, latencyMs: 1 }));
    const r = await simulate({
      personaSystemPrompt: 'p', intent: 'i', personaConnector: persona,
      personaModel: 'm', targetSend: repeatTarget, maxTurns: 10,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.endReason).toBe('target_looping');
  });

  it('emits thinking events before persona and target calls', async () => {
    const persona = scriptedPersona([
      { message: 'quero cancelar', state: 'continue' },
      { message: 'obrigado!', state: 'satisfied' },
    ]);
    const seq: string[] = [];
    const r = await simulate({
      personaSystemPrompt: 'You are a customer.',
      intent: 'cancelar conta',
      personaConnector: persona,
      personaModel: 'm',
      targetSend: fakeTarget,
      maxTurns: 10,
      onEvent: e => seq.push(e.kind === 'thinking' ? `thinking:${e.actor}` : e.kind),
    });
    expect(r.ok).toBe(true);
    // persona thinking → persona turn → target thinking → target turn → ...
    expect(seq.slice(0, 4)).toEqual(['thinking:persona', 'turn', 'thinking:target', 'turn']);
  });

  it('ends with target_error and still fires end event when target fails', async () => {
    const persona = scriptedPersona(Array(5).fill({ message: 'help', state: 'continue' }));
    const failTarget = vi.fn(async () => err({ category: 'target_http' as const, status: 500 }));
    const events: string[] = [];
    const r = await simulate({
      personaSystemPrompt: 'p', intent: 'i', personaConnector: persona,
      personaModel: 'm', targetSend: failTarget, maxTurns: 5,
      onEvent: e => events.push(e.kind),
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.endReason).toBe('target_error');
      expect(r.value.transcript.some(t => t.text.includes('[ERROR'))).toBe(true);
    }
    expect(events).toContain('end'); // fix 1: end event fires even on target_error
  });
});
