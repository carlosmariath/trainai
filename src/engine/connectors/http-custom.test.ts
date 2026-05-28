import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import httpCustom from './http-custom';
import { InMemorySecretStore } from '../secrets';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

describe('http-custom connector', () => {
  it('makes OpenAI-style request and extracts content', async () => {
    let captured: any;
    server.use(http.post('https://llm.example/v1/chat/completions', async ({ request }) => {
      captured = await request.json();
      return HttpResponse.json({ choices: [{ message: { content: 'hi from llm' } }],
        usage: { prompt_tokens: 7, completion_tokens: 3 } });
    }));

    const s = new InMemorySecretStore(); await s.write('llm_key', 'sk');
    const conn = httpCustom.create({
      url: 'https://llm.example/v1/chat/completions',
      method: 'POST',
      headers: { Authorization: 'Bearer {{secret:llm_key}}' },
      bodyTemplate: '{"model":"{{model}}","messages":{{messages}}}',
      responseTextPath: '$.choices[0].message.content',
      inputTokensPath: '$.usage.prompt_tokens',
      outputTokensPath: '$.usage.completion_tokens',
    }, s);
    const r = await conn.chat(
      [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }],
      { model: 'gpt-4o' },
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.text).toBe('hi from llm');
      expect(r.value.usage).toEqual({ inputTokens: 7, outputTokens: 3 });
    }
    expect(captured.model).toBe('gpt-4o');
  });
});
