import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { sendToTarget, probeTarget } from './client';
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

describe('sendToTarget session_id', () => {
  it('sends only last user message + session_id when sessionMode=session_id', async () => {
    let body: any;
    server.use(http.post('https://x.example/s', async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({ reply: 'ok' });
    }));
    const r = await sendToTarget({
      config: {
        url: 'https://x.example/s', method: 'POST', headers: {},
        sessionMode: 'session_id',
        bodyTemplate: '{"sid":"{{session_id}}","msg":"{{user_message}}"}',
        responseTextPath: '$.reply',
        timeoutMs: 5000, retries: 0, retryOnStatuses: [],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'first' }, { role: 'assistant', content: 'a' }, { role: 'user', content: 'second' }],
      sessionId: 'sess-1',
    }, new InMemorySecretStore());
    expect(r.ok).toBe(true);
    expect(body).toEqual({ sid: 'sess-1', msg: 'second' });
  });
});

describe('sendToTarget retry', () => {
  it('retries on 503 then succeeds', async () => {
    let n = 0;
    server.use(http.post('https://x.example/r', () => {
      n++;
      if (n < 2) return new HttpResponse(null, { status: 503 });
      return HttpResponse.json({ out: 'ok' });
    }));
    const r = await sendToTarget({
      config: {
        url: 'https://x.example/r', method: 'POST', headers: {},
        sessionMode: 'stateless', bodyTemplate: '{"x":"{{user_message}}"}',
        responseTextPath: '$.out',
        timeoutMs: 5000, retries: 2, retryOnStatuses: [503],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }],
    }, new InMemorySecretStore());
    expect(r.ok).toBe(true); expect(n).toBe(2);
  });

  it('gives up after max retries on 4xx (not retryable)', async () => {
    server.use(http.post('https://x.example/r2', () => new HttpResponse(null, { status: 400 })));
    const r = await sendToTarget({
      config: {
        url: 'https://x.example/r2', method: 'POST', headers: {},
        sessionMode: 'stateless', bodyTemplate: '{}',
        responseTextPath: '$.out',
        timeoutMs: 5000, retries: 3, retryOnStatuses: [503],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }],
    }, new InMemorySecretStore());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.category).toBe('target_http');
  });
});

describe('sendToTarget queryParams', () => {
  it('appends queryParams to the URL', async () => {
    let receivedUrl = '';
    server.use(http.post('https://q.example/agent', ({ request }) => {
      receivedUrl = request.url;
      return HttpResponse.json({ out: 'ok' });
    }));
    const r = await sendToTarget({
      config: {
        url: 'https://q.example/agent', method: 'POST', headers: {},
        sessionMode: 'stateless', bodyTemplate: '{"x":"{{user_message}}"}',
        responseTextPath: '$.out', timeoutMs: 5000, retries: 0, retryOnStatuses: [],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }],
      queryParams: { api_key: 'KEY123' },
    }, new InMemorySecretStore());
    expect(r.ok).toBe(true);
    expect(receivedUrl).toContain('api_key=KEY123');
  });
});

describe('probeTarget', () => {
  it('returns raw json on 200 without JSONPath extraction', async () => {
    const responseBody = { content: [{ type: 'text', text: 'hello from anthropic' }] };
    server.use(http.post('https://probe.example/api', () =>
      HttpResponse.json(responseBody),
    ));

    const r = await probeTarget({
      config: {
        url: 'https://probe.example/api', method: 'POST', headers: {},
        sessionMode: 'stateless',
        bodyTemplate: '{"x":"{{user_message}}"}',
        responseTextPath: '$.choices[0].message.content',  // wrong path — but probeTarget must not care
        timeoutMs: 5000, retries: 0, retryOnStatuses: [],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }],
    }, new InMemorySecretStore());

    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.json).toEqual(responseBody);
      expect(r.value.status).toBe(200);
      expect(typeof r.value.latencyMs).toBe('number');
    }
  });

  it('returns target_http error on non-ok response', async () => {
    server.use(http.post('https://probe.example/err', () =>
      new HttpResponse('Unauthorized', { status: 401 }),
    ));

    const r = await probeTarget({
      config: {
        url: 'https://probe.example/err', method: 'POST', headers: {},
        sessionMode: 'stateless',
        bodyTemplate: '{"x":"{{user_message}}"}',
        responseTextPath: '$.text',
        timeoutMs: 5000, retries: 0, retryOnStatuses: [],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }],
    }, new InMemorySecretStore());

    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.category).toBe('target_http');
  });
});

describe('sendToTarget no-listener-leak on success', () => {
  // Regression test: each successful call must remove its abort listener from the
  // shared run signal (input.signal) so that a long-lived AbortController used
  // across hundreds of batch calls does not accumulate ghost listeners and trigger
  // Node's MaxListenersExceededWarning.
  //
  // AbortSignal does not expose a public listener-count API, so we verify the
  // absence of the leak indirectly: 12 sequential successful calls against a shared
  // AbortController must all return ok and must not emit an 'uncaughtException' or
  // MaxListeners warning.  If the cleanup() were missing, Node would log a warning
  // to stderr at the 11th listener; if the test process treats that as a hard error
  // the test would fail.  As a belt-and-suspenders guard we also confirm no
  // MaxListeners warning fires by monitoring the process 'warning' event.
  it('12 sequential successful calls on a shared signal emit no MaxListeners warning', async () => {
    server.use(http.post('https://x.example/leak', () =>
      HttpResponse.json({ msg: 'ok' }),
    ));

    const sharedAc = new AbortController();
    // Default Node MaxListeners threshold is 10; set it to default to make the
    // test sensitive to any accidental accumulation.
    sharedAc.signal.addEventListener; // ensure the signal is set up

    let maxListenersWarningFired = false;
    const onWarning = (w: Error) => {
      if (w.name === 'MaxListenersExceededWarning') maxListenersWarningFired = true;
    };
    process.on('warning', onWarning);

    try {
      for (let i = 0; i < 12; i++) {
        const r = await sendToTarget({
          config: {
            url: 'https://x.example/leak', method: 'POST', headers: {},
            sessionMode: 'stateless',
            bodyTemplate: '{"x":"{{user_message}}"}',
            responseTextPath: '$.msg',
            timeoutMs: 5000, retries: 0, retryOnStatuses: [],
          },
          auth: { type: 'none' },
          history: [{ role: 'user', content: `msg ${i}` }],
          signal: sharedAc.signal,
        }, new InMemorySecretStore());
        expect(r.ok).toBe(true);
      }
    } finally {
      process.off('warning', onWarning);
    }

    expect(maxListenersWarningFired).toBe(false);
  });
});
