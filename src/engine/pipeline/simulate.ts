import type { LLMConnector, Message } from '../connectors/types';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import { PERSONA_TURN_SCHEMA, PERSONA_INSTRUCTIONS_SUFFIX } from './prompts/persona';
import { type Language, languageDirective } from './prompts/language';
import type { TranscriptTurn } from '../../main/db/repos/case-run-repo';

export type EndReason =
  | 'resolved_satisfied' | 'gave_up' | 'max_turns_reached'
  | 'target_error' | 'target_looping' | 'cancelled';

export type TargetSend = (history: Message[]) => Promise<Result<{ text: string; status: number; latencyMs: number }, EngineError>>;

export type SimulateInput = {
  personaSystemPrompt: string;
  intent: string;
  personaConnector: LLMConnector;
  personaModel: string;
  targetSend: TargetSend;
  maxTurns: number;
  signal?: AbortSignal;
  onEvent?: (e: { kind: 'turn'; turn: TranscriptTurn } | { kind: 'end'; reason: EndReason } | { kind: 'thinking'; actor: 'persona' | 'target' }) => void;
  language?: Language;
};

export type SimulateResult = {
  transcript: TranscriptTurn[];
  endReason: EndReason;
};

const PERSONA_SYSTEM = (sysPrompt: string) => `${sysPrompt}${PERSONA_INSTRUCTIONS_SUFFIX}`;

function normalized(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
}

function jaccard(a: string, b: string): number {
  const toks = (s: string) => new Set(normalized(s).split(' ').filter(Boolean));
  const A = toks(a), B = toks(b);
  if (A.size === 0 && B.size === 0) return 0; // two empty replies are NOT a loop
  const inter = [...A].filter(x => B.has(x)).length;
  const union = new Set([...A, ...B]).size || 1;
  return inter / union;
}

export async function simulate(input: SimulateInput): Promise<Result<SimulateResult, EngineError>> {
  const { personaConnector, personaModel, targetSend, maxTurns, signal, onEvent, intent } = input;
  const transcript: TranscriptTurn[] = [];
  let endReason: EndReason = 'max_turns_reached';
  let lastTargetText: string | undefined;

  const lang = input.language ?? 'pt';
  const personaMessages: Message[] = [
    { role: 'system', content: `${PERSONA_SYSTEM(input.personaSystemPrompt)}\n${languageDirective(lang)}` },
    { role: 'user', content: `Your goal: ${intent}\nOpen the conversation. Respond as JSON.` },
  ];

  for (let turn = 0; turn < maxTurns; turn++) {
    if (signal?.aborted) { endReason = 'cancelled'; break; }

    // Persona turn
    const personaOpts = {
      model: personaModel, temperature: 0.7, maxTokens: 600,
      responseFormat: { type: 'json_schema' as const, schema: PERSONA_TURN_SCHEMA as any },
      ...(signal ? { signal } : {}),
    };

    onEvent?.({ kind: 'thinking', actor: 'persona' });
    const personaResp = await personaConnector.chat(personaMessages, personaOpts);
    if (!personaResp.ok) return err(personaResp.error);

    const parsed = personaResp.value.parsed as
      | { message: string; state: 'continue' | 'satisfied' | 'gave_up'; state_reason?: string }
      | undefined;

    if (!parsed) return err({ category: 'connector_response', provider: 'persona', raw: personaResp.value });

    const usage = personaResp.value.usage;
    const personaTurn: TranscriptTurn = {
      role: 'persona',
      text: parsed.message,
      model: personaModel,
      latencyMs: personaResp.value.latencyMs,
      ...(usage ? { tokensIn: usage.inputTokens, tokensOut: usage.outputTokens } : {}),
    };
    transcript.push(personaTurn);
    onEvent?.({ kind: 'turn', turn: personaTurn });

    personaMessages.push({ role: 'assistant', content: JSON.stringify(parsed) });

    if (parsed.state === 'satisfied') { endReason = 'resolved_satisfied'; break; }
    if (parsed.state === 'gave_up') { endReason = 'gave_up'; break; }

    // Target turn
    if (signal?.aborted) { endReason = 'cancelled'; break; }

    const visibleHistory: Message[] = transcript.map(t => ({
      role: t.role === 'persona' ? ('user' as const) : ('assistant' as const),
      content: t.text,
    }));
    onEvent?.({ kind: 'thinking', actor: 'target' });
    const targetResp = await targetSend(visibleHistory);
    if (!targetResp.ok) {
      transcript.push({ role: 'target', text: `[ERROR: ${targetResp.error.category}]`, latencyMs: 0 });
      endReason = 'target_error';
      break;
    }
    const targetTurn: TranscriptTurn = {
      role: 'target',
      text: targetResp.value.text,
      latencyMs: targetResp.value.latencyMs,
    };
    transcript.push(targetTurn);
    onEvent?.({ kind: 'turn', turn: targetTurn });

    if (lastTargetText !== undefined && jaccard(targetResp.value.text, lastTargetText) > 0.85) {
      endReason = 'target_looping';
      break;
    }
    lastTargetText = targetResp.value.text;

    personaMessages.push({ role: 'user', content: targetResp.value.text });
  }

  onEvent?.({ kind: 'end', reason: endReason });
  return ok({ transcript, endReason });
}
