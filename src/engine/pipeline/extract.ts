import type { LLMConnector } from '../connectors/types';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import { EXTRACTOR_SYSTEM, EXTRACTOR_SCHEMA } from './prompts/extractor';
import { type Language, languageDirective } from './prompts/language';
import type { CanonicalTurn } from '../parsers/types';
import type { SuccessCriterion } from '../../main/db/repos/test-case-repo';

export type ExtractInput = {
  conversation: CanonicalTurn[];
  connector: LLMConnector;
  model: string;
  hint?: string;
  signal?: AbortSignal;
  language?: Language;
};

export type ExtractedCase = {
  intent: string;
  personaProfile: Record<string, unknown>;
  personaSystemPrompt: string;
  successCriteria: SuccessCriterion[];
  maxTurns: number;
  rawExtractor: unknown;
};

function formatTranscript(turns: CanonicalTurn[]): string {
  return turns.map((t, i) => `[${i}] ${t.speaker}: ${t.text}`).join('\n');
}

export async function extractTestCase(input: ExtractInput): Promise<Result<ExtractedCase, EngineError>> {
  const transcript = formatTranscript(input.conversation);
  const user = input.hint
    ? `Hint: ${input.hint}\n\n--- TRANSCRIPT ---\n${transcript}`
    : transcript;

  const lang = input.language ?? 'pt';
  const system = `${EXTRACTOR_SYSTEM}\n\n${languageDirective(lang)}`;

  const opts = {
    model: input.model,
    maxTokens: 3000,
    temperature: 0.2,
    responseFormat: { type: 'json_schema' as const, schema: EXTRACTOR_SCHEMA as any },
    ...(input.signal ? { signal: input.signal } : {}),
  };

  const r = await input.connector.chat(
    [{ role: 'system', content: system }, { role: 'user', content: user }],
    opts,
  );
  if (!r.ok) return err(r.error);

  const p = r.value.parsed as {
    intent: string;
    persona_profile: Record<string, unknown>;
    persona_system_prompt: string;
    success_criteria: SuccessCriterion[];
    suggested_max_turns: number;
  } | undefined;

  if (!p) return err({ category: 'connector_response', provider: 'extractor', raw: r.value });

  return ok({
    intent: p.intent,
    personaProfile: p.persona_profile,
    personaSystemPrompt: p.persona_system_prompt,
    successCriteria: p.success_criteria,
    maxTurns: p.suggested_max_turns,
    rawExtractor: p,
  });
}
