export type { Conversation, ParsedTurn } from '../main/db/repos/conversation-repo';
export type { TestCase, TestCaseInput, SuccessCriterion } from '../main/db/repos/test-case-repo';
export type { TargetAgent, TargetAgentInput } from '../main/db/repos/target-agent-repo';
export type { ConnectorConfig, ConnectorConfigInput } from '../main/db/repos/connector-config-repo';
export type { RunConfig, RunConfigInput } from '../main/db/repos/run-config-repo';
export type { Run, RunStatus } from '../main/db/repos/run-repo';
export type { CaseRun, TranscriptTurn, JudgeResult, CaseRunStatus } from '../main/db/repos/case-run-repo';
export type { Language } from '../engine/pipeline/prompts/language';

export type RunEvent =
  | { runId: string; kind: 'run_started' }
  | { runId: string; kind: 'case_start'; caseId: string; caseRunId: string }
  | { runId: string; kind: 'turn'; caseRunId: string; turn: import('../main/db/repos/case-run-repo').TranscriptTurn }
  | { runId: string; kind: 'case_done'; caseRunId: string; status: 'completed'|'error'|'cancelled'; score?: number; pass?: boolean }
  | { runId: string; kind: 'thinking'; caseRunId: string; actor: 'persona' | 'target' }
  | { runId: string; kind: 'run_done'; stats: Record<string, unknown> };
