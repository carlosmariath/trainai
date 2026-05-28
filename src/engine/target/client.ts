import { JSONPath } from 'jsonpath-plus';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import type { TargetCallInput } from './types';
import type { SecretStore } from '../secrets';
import { renderTemplate } from './templating';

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
  let resp: Response;
  try {
    const fetchInit: RequestInit = {
      method: config.method,
      headers: { 'content-type': 'application/json', ...config.headers },
      body: config.method === 'POST' ? body : null,
    };
    if (input.signal != null) fetchInit.signal = input.signal;
    resp = await fetch(config.url, fetchInit);
  } catch (e: unknown) {
    if ((e as { name?: string })?.name === 'AbortError') return err({ category: 'cancelled' });
    return err({ category: 'target_timeout' });
  }
  const latencyMs = Date.now() - start;

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    return err({ category: 'target_http', status: resp.status, body: text });
  }

  const json = await resp.json().catch(() => null);
  const extracted = JSONPath({ path: config.responseTextPath, json, wrap: false });
  if (typeof extracted !== 'string') {
    return err({ category: 'target_response_path', path: config.responseTextPath, payload: json });
  }
  return ok({ text: extracted, status: resp.status, latencyMs });
}
