import type { LLMConnector } from './connectors/types';
import type { Result } from './result';
import type { EngineError } from './errors';
import { ok, err } from './result';
import { simulate, type EndReason, type TargetSend } from './pipeline/simulate';
import { judge } from './pipeline/judge';
import type { JudgeResult, TranscriptTurn } from '../main/db/repos/case-run-repo';
import type { SuccessCriterion } from '../main/db/repos/test-case-repo';

export type RunCaseInput = {
  testCase: {
    intent: string;
    personaSystemPrompt: string;
    successCriteria: SuccessCriterion[];
    maxTurns: number;
  };
  personaConnector: LLMConnector;
  personaModel: string;
  judgeConnector: LLMConnector;
  judgeModel: string;
  targetSend: TargetSend;
  signal?: AbortSignal;
  onEvent?: (e: { kind: 'turn'; turn: TranscriptTurn } | { kind: 'end'; reason: EndReason } | { kind: 'judged'; judgeResult: JudgeResult }) => void;
};

export type RunCaseResult = {
  transcript: TranscriptTurn[];
  endReason: EndReason;
  judgeResult?: JudgeResult;
};

export async function runCase(input: RunCaseInput): Promise<Result<RunCaseResult, EngineError>> {
  const simInput = {
    personaSystemPrompt: input.testCase.personaSystemPrompt,
    intent: input.testCase.intent,
    personaConnector: input.personaConnector,
    personaModel: input.personaModel,
    targetSend: input.targetSend,
    maxTurns: input.testCase.maxTurns,
    ...(input.signal ? { signal: input.signal } : {}),
    ...(input.onEvent ? { onEvent: (e: { kind: 'turn'; turn: TranscriptTurn } | { kind: 'end'; reason: EndReason }) => input.onEvent!(e) } : {}),
  };

  const sim = await simulate(simInput);
  if (!sim.ok) return err(sim.error);

  const judgeInput = {
    transcript: sim.value.transcript,
    intent: input.testCase.intent,
    criteria: input.testCase.successCriteria,
    connector: input.judgeConnector,
    model: input.judgeModel,
    ...(input.signal ? { signal: input.signal } : {}),
  };

  const j = await judge(judgeInput);
  if (!j.ok) return ok({ transcript: sim.value.transcript, endReason: sim.value.endReason });

  input.onEvent?.({ kind: 'judged', judgeResult: j.value });
  return ok({ transcript: sim.value.transcript, endReason: sim.value.endReason, judgeResult: j.value });
}
