import Anthropic from '@anthropic-ai/sdk';
import type { MessageCreateParamsNonStreaming, TextBlock } from '@anthropic-ai/sdk/resources/messages/messages';
import type { ConnectorPlugin, LLMConnector } from './types';
import { ok, err } from '../result';

type Settings = { apiKey_secret_ref: string; baseURL?: string };

const plugin: ConnectorPlugin = {
  manifest: {
    id: 'anthropic',
    displayName: 'Anthropic (Claude)',
    settingsSchema: {
      type: 'object',
      properties: {
        apiKey_secret_ref: { type: 'string', title: 'API key (secret label)' },
        baseURL: { type: 'string', title: 'Base URL (optional)' },
      },
      required: ['apiKey_secret_ref'],
    },
    capabilities: { jsonSchema: true, streaming: false },
  },
  create(settings, secrets): LLMConnector {
    const s = settings as Settings;
    return {
      async chat(messages, opts) {
        const start = Date.now();
        let apiKey: string;
        try { apiKey = await secrets.read(s.apiKey_secret_ref); }
        catch (e) { return err({ category: 'connector_auth', provider: 'anthropic', detail: String(e) }); }

        const clientOpts: { apiKey: string; baseURL?: string } = { apiKey };
        if (s.baseURL != null) clientOpts.baseURL = s.baseURL;

        const client = new Anthropic(clientOpts);

        const system = messages.find(m => m.role === 'system')?.content;
        const nonSystem = messages.filter(m => m.role !== 'system')
          .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));

        const wantsSchema = opts.responseFormat != null &&
          typeof opts.responseFormat === 'object' &&
          opts.responseFormat.type === 'json_schema';

        const tools = wantsSchema ? [{
          name: '__structured',
          description: 'Return the structured output requested by the user.',
          input_schema: (opts.responseFormat as any).schema as any,
        }] : undefined;
        const toolChoice = wantsSchema ? { type: 'tool' as const, name: '__structured' } : undefined;

        const params: MessageCreateParamsNonStreaming = {
          model: opts.model,
          max_tokens: opts.maxTokens ?? 1024,
          messages: nonSystem,
          stream: false,
          ...(opts.temperature != null ? { temperature: opts.temperature } : {}),
          ...(system != null ? { system } : {}),
          ...(tools && toolChoice ? { tools, tool_choice: toolChoice } : {}),
        };

        const reqOpts: Anthropic.RequestOptions = {
          ...(opts.signal != null ? { signal: opts.signal } : {}),
        };

        try {
          const resp = await client.messages.create(params, reqOpts);

          let parsed: unknown;
          const toolBlock = resp.content.find((b: any) => b.type === 'tool_use' && b.name === '__structured');
          if (toolBlock) parsed = (toolBlock as any).input;

          const text = toolBlock
            ? JSON.stringify(parsed)
            : resp.content
                .filter((b): b is TextBlock => b.type === 'text')
                .map(b => b.text).join('');

          return ok({
            text,
            ...(parsed !== undefined ? { parsed } : {}),
            usage: { inputTokens: resp.usage.input_tokens, outputTokens: resp.usage.output_tokens },
            latencyMs: Date.now() - start,
            raw: resp,
          });
        } catch (e: any) {
          if (e?.status === 429) return err({ category: 'connector_rate_limit', provider: 'anthropic', retryAfterMs: 1000 });
          if (e?.name === 'AbortError') return err({ category: 'cancelled' });
          return err({ category: 'connector_response', provider: 'anthropic', raw: { message: String(e) } });
        }
      },
    };
  },
};

export default plugin;
