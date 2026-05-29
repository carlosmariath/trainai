import { describe, it, expect, vi } from 'vitest';
import { runCase, runBatch } from './orchestrator';
import type { LLMConnector } from './connectors/types';
import { ok } from './result';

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
});
