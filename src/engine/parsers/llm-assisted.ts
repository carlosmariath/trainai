import type { LLMConnector } from '../connectors/types';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import type { CanonicalTurn, ParseResult } from './types';

const SCHEMA = {
  type: 'object',
  required: ['turns', 'detected_format', 'warnings'],
  properties: {
    turns: {
      type: 'array',
      items: {
        type: 'object',
        required: ['speaker', 'text'],
        properties: {
          speaker: { type: 'string', enum: ['customer', 'agent', 'system', 'unknown'] },
          text: { type: 'string' },
          ts: { type: 'string' },
          confidence: { type: 'number' },
        },
      },
    },
    detected_format: { type: 'string' },
    warnings: { type: 'array', items: { type: 'string' } },
  },
} as const;

const SYSTEM_PROMPT = `You are a conversation parser. Given a raw transcript in any format, identify each turn of the dialogue, classify each as customer/agent/system/unknown, and preserve text verbatim (only normalize whitespace). Output structured JSON matching the schema. Mark uncertain classifications with confidence < 0.7.`;

export async function llmAssistedParse(
  raw: string,
  connector: LLMConnector,
  model: string,
  hint?: string,
): Promise<Result<ParseResult, EngineError>> {
  const userText = hint
    ? `Hint from user: ${hint}\n\n---\n${raw}`
    : raw;

  const r = await connector.chat(
    [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userText },
    ],
    {
      model,
      maxTokens: 4000,
      temperature: 0.1,
      responseFormat: { type: 'json_schema', schema: SCHEMA as any },
    },
  );
  if (!r.ok) return err(r.error);
  const parsed = r.value.parsed as {
    turns: CanonicalTurn[]; detected_format: string; warnings: string[];
  } | undefined;
  if (!parsed) return err({ category: 'connector_response', provider: 'parser', raw: r.value });
  return ok({
    turns: parsed.turns,
    strategy: 'llm-assisted',
    warnings: parsed.warnings,
    detectedFormat: parsed.detected_format,
    parsedByModel: model,
  });
}
