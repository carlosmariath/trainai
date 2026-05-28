import { JSONPath } from 'jsonpath-plus';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import type { TargetCallInput } from './types';
import type { SecretStore } from '../secrets';
import { renderTemplate } from './templating';

function anySignal(...signals: (AbortSignal | undefined)[]): AbortSignal {
  const ac = new AbortController();
  for (const s of signals) {
    if (!s) continue;
    if (s.aborted) ac.abort(s.reason);
    else s.addEventListener('abort', () => ac.abort(s.reason), { once: true });
  }
  return ac.signal;
}

export async function sendToTarget(input: TargetCallInput, _secrets: SecretStore): Promise<Result<{ text: string; status: number; latencyMs: number }, EngineError>> {
  const { config, history, sessionId } = input;
  const userMessage = history.at(-1)?.content ?? '';

  const ctx: Record<string, unknown> = {
    user_message: userMessage,
    messages: history,
    session_id: sessionId ?? '',
  };

  let body: string;
  try { body = renderTemplate(config.bodyTemplate, ctx); }
  catch (e) {
    return err({ category: 'config_invalid', field: 'bodyTemplate', reason: String(e) });
  }

  const start = Date.now();
  const maxAttempts = (config.retries ?? 0) + 1;
  let lastErr: EngineError | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (attempt > 0) {
      const delay = Math.min(4000, 250 * Math.pow(2, attempt - 1)) + Math.random() * 100;
      await new Promise(r => setTimeout(r, delay));
    }

    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort('timeout'), config.timeoutMs);
    let resp: Response;
    try {
      const fetchInit: RequestInit = {
        method: config.method,
        headers: { 'content-type': 'application/json', ...config.headers },
        body: config.method === 'POST' ? body : null,
        signal: anySignal(input.signal, controller.signal),
      };
      resp = await fetch(config.url, fetchInit);
    } catch (e: unknown) {
      clearTimeout(tid);
      if (input.signal?.aborted) return err({ category: 'cancelled' });
      lastErr = { category: 'target_timeout' };
      continue;
    } finally {
      clearTimeout(tid);
    }

    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      const isRetryable = config.retryOnStatuses.includes(resp.status);
      lastErr = { category: 'target_http', status: resp.status, body: text };
      if (!isRetryable) return err(lastErr);
      continue;
    }

    const latencyMs = Date.now() - start;
    const json = await resp.json().catch(() => null);
    const extracted = JSONPath({ path: config.responseTextPath, json, wrap: false });
    if (typeof extracted !== 'string') {
      return err({ category: 'target_response_path', path: config.responseTextPath, payload: json });
    }
    return ok({ text: extracted, status: resp.status, latencyMs });
  }

  return err(lastErr ?? { category: 'internal' });
}
