import type { LLMConnector } from '../connectors/types';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import { JUDGE_SYSTEM, JUDGE_SCHEMA } from './prompts/judge';
import { type Language, languageDirective } from './prompts/language';
import type { JudgeResult, TranscriptTurn } from '../../main/db/repos/case-run-repo';
import type { SuccessCriterion } from '../../main/db/repos/test-case-repo';

export type JudgeInput = {
  transcript: TranscriptTurn[];
  intent: string;
  criteria: SuccessCriterion[];
  connector: LLMConnector;
  model: string;
  signal?: AbortSignal;
  language?: Language;
};

function formatTranscript(t: TranscriptTurn[]): string {
  return t.map((x, i) => `[${i}] ${x.role}: ${x.text}`).join('\n');
}

export async function judge(input: JudgeInput): Promise<Result<JudgeResult, EngineError>> {
  const user = [
    `INTENT: ${input.intent}`,
    `CRITERIA:\n${input.criteria.map(c => `- ${c.id} (${c.required ? 'required' : 'optional'}): ${c.description}`).join('\n')}`,
    `TRANSCRIPT:\n${formatTranscript(input.transcript)}`,
  ].join('\n\n');

  const lang = input.language ?? 'pt';
  const system = `${JUDGE_SYSTEM}\n\n${languageDirective(lang)}`;

  const opts = {
    model: input.model,
    maxTokens: 2000,
    temperature: 0,
    responseFormat: { type: 'json_schema' as const, schema: JUDGE_SCHEMA as any },
    ...(input.signal ? { signal: input.signal } : {}),
  };

  const r = await input.connector.chat(
    [{ role: 'system', content: system }, { role: 'user', content: user }],
    opts,
  );
  if (!r.ok) return err(r.error);

  const p = r.value.parsed as {
    criteria: { id: string; passed: boolean; evidence: string }[];
    overall_pass: boolean;
    score: number;
    reasoning: string;
    flags?: string[];
  } | undefined;

  if (!p) return err({ category: 'connector_response', provider: 'judge', raw: r.value });

  return ok({
    criteria: p.criteria,
    overallPass: p.overall_pass,
    score: p.score,
    reasoning: p.reasoning,
    ...(p.flags ? { flags: p.flags } : {}),
  });
}
