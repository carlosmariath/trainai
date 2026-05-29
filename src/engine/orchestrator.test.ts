import { describe, it, expect, vi } from 'vitest';
import { runCase, runBatch } from './orchestrator';
import type { LLMConnector } from './connectors/types';
import { ok, err } from './result';

const persona: LLMConnector = {
  chat: async () => ok({ text: '', parsed: { message: 'oi', state: 'satisfied' }, latencyMs: 1 }),
};
const judgeConn: LLMConnector = {
  chat: async () => ok({
    text: '',
    parsed: {
      criteria: [{ id: 'c1', passed: true, evidence: 'turn 0' }],
      overall_pass: true, score: 1, reasoning: 'ok',
    },
    latencyMs: 1,
  }),
};

describe('runBatch orchestrator', () => {
  it('runBatch processes cases with limited concurrency', async () => {
    const targetSend = vi.fn(async () => ok({ text: 'ok', status: 200, latencyMs: 1 }));
    const testCases = Array.from({ length: 5 }, (_, i) => ({
      id: `case-${i}`,
      intent: 'x', personaSystemPrompt: 'p',
      successCriteria: [{ id: 'c1', description: 'd', required: true }],
      maxTurns: 1,
    }));
    const events: string[] = [];
    const r = await runBatch({
      cases: testCases,
      personaConnector: persona, personaModel: 'm',
      judgeConnector: judgeConn, judgeModel: 'm',
      targetSendFor: () => targetSend,
      concurrency: 2,
      onEvent: e => events.push(`${e.kind}:${'caseId' in e ? e.caseId : ''}`),
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toHaveLength(5);
      expect(r.value.every(x => x.result.ok)).toBe(true);
    }
  });
});

describe('runCase orchestrator', () => {
  it('runs simulate then judge and returns combined result', async () => {
    const targetSend = vi.fn(async () => ok({ text: 'ok', status: 200, latencyMs: 1 }));
    const r = await runCase({
      testCase: {
        intent: 'cancelar',
        personaSystemPrompt: 'You are a customer.',
        successCriteria: [{ id: 'c1', description: 'agente respondeu', required: true }],
        maxTurns: 5,
      },
      personaConnector: persona,
      personaModel: 'm',
      judgeConnector: judgeConn,
      judgeModel: 'm',
      targetSend,
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.endReason).toBe('resolved_satisfied');
      expect(r.value.judgeResult?.overallPass).toBe(true);
      expect(r.value.transcript).toHaveLength(1);
    }
  });

  it('runCase propagates a simulate (persona connector) error', async () => {
    const failPersona = { chat: async () => err({ category: 'connector_timeout' as const, provider: 'anthropic' }) };
    const targetSend = vi.fn(async () => ok({ text: 'ok', status: 200, latencyMs: 1 }));
    const r = await runCase({
      testCase: { intent: 'i', personaSystemPrompt: 'p', successCriteria: [{ id: 'c1', description: 'd', required: true }], maxTurns: 3 },
      personaConnector: failPersona, personaModel: 'm',
      judgeConnector: judgeConn, judgeModel: 'm',
      targetSend,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.category).toBe('connector_timeout');
  });

  it('runCase returns transcript without judgeResult when judge fails', async () => {
    const failJudge = { chat: async () => err({ category: 'connector_response' as const, provider: 'anthropic' }) };
    const targetSend = vi.fn(async () => ok({ text: 'ok', status: 200, latencyMs: 1 }));
    const r = await runCase({
      testCase: { intent: 'i', personaSystemPrompt: 'p', successCriteria: [{ id: 'c1', description: 'd', required: true }], maxTurns: 3 },
      personaConnector: persona, personaModel: 'm',   // persona says satisfied immediately
      judgeConnector: failJudge, judgeModel: 'm',
      targetSend,
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.endReason).toBe('resolved_satisfied');
      expect(r.value.judgeResult).toBeUndefined();
      expect(r.value.transcript.length).toBeGreaterThan(0);
    }
  });
});

describe('runBatch edge cases', () => {
  it('runBatch isolates a failing case without aborting others', async () => {
    let callCount = 0;
    const flakyPersona = {
      chat: async () => {
        callCount++;
        // first case (first persona call) errors; rest succeed (satisfied)
        if (callCount === 1) return err({ category: 'connector_timeout' as const, provider: 'x' });
        return ok({ text: '', parsed: { message: 'oi', state: 'satisfied' as const }, latencyMs: 1 });
      },
    };
    const targetSend = vi.fn(async () => ok({ text: 'ok', status: 200, latencyMs: 1 }));
    const cases = Array.from({ length: 3 }, (_, i) => ({
      id: `c${i}`, intent: 'x', personaSystemPrompt: 'p',
      successCriteria: [{ id: 'c1', description: 'd', required: true }], maxTurns: 1,
    }));
    const r = await runBatch({
      cases, personaConnector: flakyPersona, personaModel: 'm',
      judgeConnector: judgeConn, judgeModel: 'm',
      targetSendFor: () => targetSend, concurrency: 1,   // concurrency 1 makes callCount deterministic
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toHaveLength(3);
      const failures = r.value.filter(x => !x.result.ok);
      const successes = r.value.filter(x => x.result.ok);
      expect(failures).toHaveLength(1);
      expect(successes).toHaveLength(2);
    }
  });

  it('runBatch marks remaining cases cancelled when signal aborted', async () => {
    const ac = new AbortController();
    ac.abort(); // abort before running
    const targetSend = vi.fn(async () => ok({ text: 'ok', status: 200, latencyMs: 1 }));
    const cases = Array.from({ length: 3 }, (_, i) => ({
      id: `c${i}`, intent: 'x', personaSystemPrompt: 'p',
      successCriteria: [{ id: 'c1', description: 'd', required: true }], maxTurns: 1,
    }));
    const r = await runBatch({
      cases, personaConnector: persona, personaModel: 'm',
      judgeConnector: judgeConn, judgeModel: 'm',
      targetSendFor: () => targetSend, concurrency: 2, signal: ac.signal,
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toHaveLength(3);
      expect(r.value.every(x => !x.result.ok && x.result.error.category === 'cancelled')).toBe(true);
    }
  });
});
