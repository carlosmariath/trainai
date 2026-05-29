import { JSONPath } from 'jsonpath-plus';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import type { TargetCallInput } from './types';
import type { SecretStore } from '../secrets';
import { renderTemplate } from './templating';

function anySignal(...signals: (AbortSignal | undefined)[]): { signal: AbortSignal; cleanup: () => void } {
  const ac = new AbortController();
  const handlers: Array<{ s: AbortSignal; fn: () => void }> = [];
  for (const s of signals) {
    if (!s) continue;
    if (s.aborted) { ac.abort(s.reason); break; }
    const fn = () => ac.abort(s.reason);
    s.addEventListener('abort', fn, { once: true });
    handlers.push({ s, fn });
  }
  const cleanup = () => {
    for (const { s, fn } of handlers) s.removeEventListener('abort', fn);
  };
  return { signal: ac.signal, cleanup };
}

export async function probeTarget(input: TargetCallInput, _secrets: SecretStore): Promise<Result<{ status: number; latencyMs: number; json: unknown }, EngineError>> {
  const { config, history, sessionId } = input;
  const userMessage = history.at(-1)?.content ?? '';

  let url = config.url;
  if (input.queryParams && Object.keys(input.queryParams).length > 0) {
    const u = new URL(config.url);
    for (const [k, v] of Object.entries(input.queryParams)) u.searchParams.set(k, v);
    url = u.toString();
  }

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
    const { signal: combinedSignal, cleanup } = anySignal(input.signal, controller.signal);
    let resp: Response;
    try {
      const fetchInit: RequestInit = {
        method: config.method,
        headers: { 'content-type': 'application/json', ...config.headers },
        body: config.method === 'POST' ? body : null,
        signal: combinedSignal,
      };
      resp = await fetch(url, fetchInit);
    } catch (e: unknown) {
      if (input.signal?.aborted) return err({ category: 'cancelled' });
      lastErr = { category: 'target_timeout' };
      continue;
    } finally {
      clearTimeout(tid);
      cleanup();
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
    return ok({ status: resp.status, latencyMs, json });
  }

  return err(lastErr ?? { category: 'internal' });
}

export async function sendToTarget(input: TargetCallInput, secrets: SecretStore): Promise<Result<{ text: string; status: number; latencyMs: number }, EngineError>> {
  const probe = await probeTarget(input, secrets);
  if (!probe.ok) return probe;
  const extracted = JSONPath({ path: input.config.responseTextPath, json: probe.value.json as object, wrap: false });
  if (typeof extracted !== 'string') {
    return err({ category: 'target_response_path', path: input.config.responseTextPath, payload: probe.value.json });
  }
  return ok({ text: extracted, status: probe.value.status, latencyMs: probe.value.latencyMs });
}
