import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { runCase } from '../../src/engine/orchestrator';
import { sendToTarget } from '../../src/engine/target/client';
import { AuthResolver } from '../../src/engine/auth/resolver';
import { InMemorySecretStore } from '../../src/engine/secrets';
import type { LLMConnector } from '../../src/engine/connectors/types';
import { ok } from '../../src/engine/result';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

function scriptedConnector(scripts: unknown[]): LLMConnector {
  let i = 0;
  return { chat: async () => ok({ text: '', parsed: scripts[i++], latencyMs: 1 }) };
}

describe('end-to-end pipeline', () => {
  it('runs persona ↔ target ↔ judge against a stubbed target', async () => {
    server.use(http.post('https://target.example/agent', async () =>
      HttpResponse.json({ choices: [{ message: { content: 'Tudo bem, posso processar.' } }] })));

    const persona = scriptedConnector([
      { message: 'Olá, quero cancelar minha assinatura', state: 'continue' },
      { message: 'Obrigado!', state: 'satisfied' },
    ]);
    const judge = scriptedConnector([{
      criteria: [
        { id: 'c1', passed: true, evidence: 'turn 1: posso processar' },
        { id: 'c2', passed: true, evidence: 'tone polite' },
      ],
      overall_pass: true, score: 1.0, reasoning: 'all good',
    }]);

    const auth = await new AuthResolver(new InMemorySecretStore()).resolve({ type: 'none' });
    const secrets = new InMemorySecretStore();

    const r = await runCase({
      testCase: {
        intent: 'cancelar assinatura',
        personaSystemPrompt: 'You are a customer who wants to cancel.',
        successCriteria: [
          { id: 'c1', description: 'agente confirmou cancelamento', required: true },
          { id: 'c2', description: 'agente foi cordial', required: false },
        ],
        maxTurns: 6,
      },
      personaConnector: persona, personaModel: 'mock',
      judgeConnector: judge, judgeModel: 'mock',
      targetSend: history => sendToTarget({
        config: {
          url: 'https://target.example/agent', method: 'POST',
          headers: { ...auth.headers },
          sessionMode: 'full_history',
          bodyTemplate: '{"messages": {{messages}}}',
          responseTextPath: '$.choices[0].message.content',
          timeoutMs: 5000, retries: 0, retryOnStatuses: [],
        },
        auth: { type: 'none' }, history,
      }, secrets),
    });

    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.endReason).toBe('resolved_satisfied');
      expect(r.value.judgeResult?.overallPass).toBe(true);
      expect(r.value.transcript.length).toBeGreaterThan(0);
    }
  });

  it('runs a multi-turn conversation with bearer auth and a real JSONPath extraction', async () => {
    let receivedAuth: string | null = null;
    let turnCount = 0;
    server.use(http.post('https://target2.example/chat', async ({ request }) => {
      receivedAuth = request.headers.get('authorization');
      turnCount++;
      // respond differently each turn so loop detection does NOT trigger
      return HttpResponse.json({ data: { reply: `resposta do agente número ${turnCount}` } });
    }));

    const persona = scriptedConnector([
      { message: 'oi, tenho um problema', state: 'continue' },
      { message: 'ainda não resolveu', state: 'continue' },
      { message: 'agora sim, valeu', state: 'satisfied' },
    ]);
    const judge = scriptedConnector([{
      criteria: [{ id: 'c1', passed: true, evidence: 'resolveu' }],
      overall_pass: true, score: 1.0, reasoning: 'resolved over multiple turns',
    }]);

    const secrets = new InMemorySecretStore();
    await secrets.write('bearer_tok', 'SECRET_TOKEN_123');
    const resolver = new AuthResolver(secrets);

    const r = await runCase({
      testCase: {
        intent: 'resolver problema',
        personaSystemPrompt: 'You are a customer with a problem.',
        successCriteria: [{ id: 'c1', description: 'problema resolvido', required: true }],
        maxTurns: 8,
      },
      personaConnector: persona, personaModel: 'mock',
      judgeConnector: judge, judgeModel: 'mock',
      targetSend: async history => {
        const auth = await resolver.resolve({ type: 'bearer', token_secret_ref: 'bearer_tok' });
        return sendToTarget({
          config: {
            url: 'https://target2.example/chat', method: 'POST',
            headers: { ...auth.headers },
            sessionMode: 'full_history',
            bodyTemplate: '{"messages": {{messages}}}',
            responseTextPath: '$.data.reply',
            timeoutMs: 5000, retries: 0, retryOnStatuses: [],
          },
          auth: { type: 'bearer', token_secret_ref: 'bearer_tok' }, history,
        }, secrets);
      },
    });

    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.endReason).toBe('resolved_satisfied');
      // Simulate loop:
      //   turn 0: persona "continue" → target called (reply 1)
      //   turn 1: persona "continue" → target called (reply 2)
      //   turn 2: persona "satisfied" → break before target call
      // Result: 3 persona turns + 2 target turns = 5 transcript entries
      const personaTurns = r.value.transcript.filter(t => t.role === 'persona');
      const targetTurns = r.value.transcript.filter(t => t.role === 'target');
      expect(personaTurns).toHaveLength(3);
      expect(targetTurns).toHaveLength(2);
      expect(r.value.judgeResult?.overallPass).toBe(true);
    }
    // bearer auth header reached the target
    expect(receivedAuth).toBe('Bearer SECRET_TOKEN_123');
  });
});
