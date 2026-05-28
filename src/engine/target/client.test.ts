import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { sendToTarget } from './client';
import type { TargetCallInput } from './types';
import { InMemorySecretStore } from '../secrets';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

describe('sendToTarget (full_history)', () => {
  it('sends entire history and extracts response via JSONPath', async () => {
    let captured: any;
    server.use(http.post('https://x.example/agent', async ({ request }) => {
      captured = await request.json();
      return HttpResponse.json({ choices: [{ message: { content: 'hello back' } }] });
    }));

    const input: TargetCallInput = {
      config: {
        url: 'https://x.example/agent', method: 'POST', headers: {},
        sessionMode: 'full_history',
        bodyTemplate: '{"messages": {{messages}}}',
        responseTextPath: '$.choices[0].message.content',
        timeoutMs: 5000, retries: 0, retryOnStatuses: [],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hey' }],
    };

    const result = await sendToTarget(input, new InMemorySecretStore());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.text).toBe('hello back');
    expect(captured.messages).toHaveLength(2);
  });

  it('returns target_response_path error when JSONPath does not match', async () => {
    server.use(http.post('https://x.example/agent', () =>
      HttpResponse.json({ different: 'shape' }),
    ));

    const result = await sendToTarget({
      config: {
        url: 'https://x.example/agent', method: 'POST', headers: {},
        sessionMode: 'stateless',
        bodyTemplate: '{"text": "{{user_message}}"}',
        responseTextPath: '$.choices[0].message.content',
        timeoutMs: 5000, retries: 0, retryOnStatuses: [],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }],
    }, new InMemorySecretStore());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.category).toBe('target_response_path');
  });
});
