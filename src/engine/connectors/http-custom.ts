import { JSONPath } from 'jsonpath-plus';
import type { ConnectorPlugin, LLMConnector } from './types';
import { ok, err } from '../result';
import { renderTemplate } from '../target/templating';

type Settings = {
  url: string;
  method: 'POST' | 'GET';
  headers: Record<string, string>;       // values may include {{secret:label}}
  bodyTemplate: string;                  // {{messages}}, {{system}}, {{model}}
  responseTextPath: string;
  inputTokensPath?: string;
  outputTokensPath?: string;
  jsonSchemaStrategy?: 'prompt' | 'openai_response_format' | 'none';
  timeoutMs?: number;
};

const SECRET_TPL = /\{\{\s*secret:([a-zA-Z0-9_\-.]+)\s*\}\}/g;

const plugin: ConnectorPlugin = {
  manifest: {
    id: 'http-custom',
    displayName: 'HTTP Custom (OpenAI-compat or proxy)',
    settingsSchema: {
      type: 'object',
      properties: {
        url: { type: 'string' },
        method: { type: 'string', enum: ['POST', 'GET'], default: 'POST' },
        headers: { type: 'object', additionalProperties: { type: 'string' } },
        bodyTemplate: { type: 'string' },
        responseTextPath: { type: 'string', default: '$.choices[0].message.content' },
        inputTokensPath: { type: 'string' },
        outputTokensPath: { type: 'string' },
        jsonSchemaStrategy: { type: 'string', enum: ['prompt', 'openai_response_format', 'none'], default: 'prompt' },
        timeoutMs: { type: 'integer', default: 60000 },
      },
      required: ['url', 'method', 'headers', 'bodyTemplate', 'responseTextPath'],
    },
    capabilities: { jsonSchema: true, streaming: false },
  },
  create(settings, secrets): LLMConnector {
    const s = settings as Settings;
    return {
      async chat(messages, opts) {
        const start = Date.now();

        const system = messages.find(m => m.role === 'system')?.content ?? '';
        const nonSystem = messages.filter(m => m.role !== 'system');
        let effectiveMessages = nonSystem;
        const strategy = s.jsonSchemaStrategy ?? 'prompt';

        if (
          opts.responseFormat &&
          typeof opts.responseFormat === 'object' &&
          opts.responseFormat.type === 'json_schema' &&
          strategy === 'prompt'
        ) {
          const schemaText = JSON.stringify(opts.responseFormat.schema);
          effectiveMessages = [
            ...nonSystem,
            { role: 'user' as const, content: `Respond with ONLY valid JSON matching this schema:\n${schemaText}` },
          ];
        }

        let body: string;
        try {
          body = renderTemplate(s.bodyTemplate, {
            model: opts.model,
            messages: effectiveMessages,
            system,
          });
        } catch (e) {
          return err({ category: 'config_invalid', field: 'bodyTemplate', reason: String(e) });
        }

        // expand secret placeholders in headers
        const expandedHeaders: Record<string, string> = {};
        for (const [k, v] of Object.entries(s.headers)) {
          let value = v;
          for (const m of value.matchAll(SECRET_TPL)) {
            const label = m[1]!;
            try {
              const sv = await secrets.read(label);
              value = value.split(m[0]).join(sv);
            } catch (e) {
              return err({ category: 'connector_auth', provider: 'http-custom', detail: String(e) });
            }
          }
          expandedHeaders[k] = value;
        }

        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort('timeout'), s.timeoutMs ?? 60000);

        let resp: Response;
        try {
          const fetchInit: RequestInit = {
            method: s.method,
            headers: { 'content-type': 'application/json', ...expandedHeaders },
            body: s.method === 'POST' ? body : null,
            signal: opts.signal ?? controller.signal,
          };
          resp = await fetch(s.url, fetchInit);
        } catch (e: unknown) {
          clearTimeout(tid);
          if (opts.signal?.aborted) return err({ category: 'cancelled' });
          return err({ category: 'connector_timeout', provider: 'http-custom' });
        } finally {
          clearTimeout(tid);
        }

        if (!resp.ok) {
          const text = await resp.text().catch(() => '');
          if (resp.status === 429) return err({ category: 'connector_rate_limit', provider: 'http-custom' });
          return err({ category: 'connector_response', provider: 'http-custom', raw: { status: resp.status, body: text } });
        }

        const json = await resp.json().catch(() => null);
        const text = JSONPath({ path: s.responseTextPath, json, wrap: false });
        if (typeof text !== 'string') {
          return err({ category: 'connector_response', provider: 'http-custom', raw: json });
        }

        const inTok = s.inputTokensPath
          ? Number(JSONPath({ path: s.inputTokensPath, json, wrap: false })) || undefined
          : undefined;
        const outTok = s.outputTokensPath
          ? Number(JSONPath({ path: s.outputTokensPath, json, wrap: false })) || undefined
          : undefined;

        let parsed: unknown;
        if (
          opts.responseFormat &&
          typeof opts.responseFormat === 'object' &&
          opts.responseFormat.type === 'json_schema'
        ) {
          try { parsed = JSON.parse(text); }
          catch { /* leave unparsed */ }
        }

        const usageObj = (inTok || outTok)
          ? { inputTokens: inTok ?? 0, outputTokens: outTok ?? 0 }
          : undefined;

        return ok({
          text,
          ...(parsed !== undefined ? { parsed } : {}),
          ...(usageObj !== undefined ? { usage: usageObj } : {}),
          latencyMs: Date.now() - start,
          raw: json,
        });
      },
    };
  },
};

export default plugin;
