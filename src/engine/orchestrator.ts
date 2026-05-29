import type { LLMConnector } from './connectors/types';
import type { Result } from './result';
import type { EngineError } from './errors';
import { ok, err } from './result';
import { simulate, type EndReason, type TargetSend } from './pipeline/simulate';
import { judge } from './pipeline/judge';
import type { JudgeResult, TranscriptTurn } from '../main/db/repos/case-run-repo';
import type { SuccessCriterion } from '../main/db/repos/test-case-repo';
import type { Language } from './pipeline/prompts/language';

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
  language?: Language;
  onEvent?: (e: { kind: 'turn'; turn: TranscriptTurn } | { kind: 'end'; reason: EndReason } | { kind: 'judged'; judgeResult: JudgeResult } | { kind: 'thinking'; actor: 'persona' | 'target' }) => void;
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
    ...(input.language ? { language: input.language } : {}),
    ...(input.onEvent ? { onEvent: (e: { kind: 'turn'; turn: TranscriptTurn } | { kind: 'end'; reason: EndReason } | { kind: 'thinking'; actor: 'persona' | 'target' }) => input.onEvent!(e) } : {}),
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
    ...(input.language ? { language: input.language } : {}),
  };

  const j = await judge(judgeInput);
  if (!j.ok) return ok({ transcript: sim.value.transcript, endReason: sim.value.endReason });

  input.onEvent?.({ kind: 'judged', judgeResult: j.value });
  return ok({ transcript: sim.value.transcript, endReason: sim.value.endReason, judgeResult: j.value });
}

export type BatchInput = {
  cases: ({ id: string } & RunCaseInput['testCase'])[];
  personaConnector: LLMConnector;
  personaModel: string;
  judgeConnector: LLMConnector;
  judgeModel: string;
  targetSendFor: (caseId: string) => TargetSend;
  concurrency?: number;
  signal?: AbortSignal;
  language?: Language;
  onEvent?: (e:
    | { kind: 'case_start'; caseId: string }
    | { kind: 'case_event'; caseId: string; inner: Parameters<NonNullable<RunCaseInput['onEvent']>>[0] }
    | { kind: 'case_done'; caseId: string; result: Result<RunCaseResult, EngineError> }
  ) => void;
};

export type BatchItem = { caseId: string; result: Result<RunCaseResult, EngineError> };

export async function runBatch(input: BatchInput): Promise<Result<BatchItem[], EngineError>> {
  const concurrency = Math.max(1, input.concurrency ?? 3);
  const results: BatchItem[] = [];
  const queue = [...input.cases];

  const workers = Array.from({ length: concurrency }, async () => {
    while (queue.length > 0) {
      const tc = queue.shift()!;
      if (input.signal?.aborted) {
        results.push({ caseId: tc.id, result: err({ category: 'cancelled' }) });
        continue;
      }
      input.onEvent?.({ kind: 'case_start', caseId: tc.id });
      const { id, ...testCase } = tc;
      const rcInput = {
        testCase,
        personaConnector: input.personaConnector,
        personaModel: input.personaModel,
        judgeConnector: input.judgeConnector,
        judgeModel: input.judgeModel,
        targetSend: input.targetSendFor(id),
        onEvent: (e: Parameters<NonNullable<RunCaseInput['onEvent']>>[0]) =>
          input.onEvent?.({ kind: 'case_event', caseId: id, inner: e }),
        ...(input.signal ? { signal: input.signal } : {}),
        ...(input.language ? { language: input.language } : {}),
      };
      const r = await runCase(rcInput);
      results.push({ caseId: id, result: r });
      input.onEvent?.({ kind: 'case_done', caseId: id, result: r });
    }
  });

  await Promise.all(workers);
  return ok(results);
}
