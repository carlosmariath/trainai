import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type CaseRunStatus = 'queued' | 'running' | 'completed' | 'error' | 'cancelled';

export type TranscriptTurn = {
  role: 'persona' | 'target';
  text: string;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  latencyMs?: number;
};

export type JudgeResult = {
  criteria: { id: string; passed: boolean; evidence: string }[];
  overallPass: boolean;
  score: number;
  reasoning: string;
  flags?: string[];
};

export type CaseRun = {
  id: string;
  runId: string;
  caseId: string;
  status: CaseRunStatus;
  startedAt?: string;
  finishedAt?: string;
  transcript: TranscriptTurn[];
  endReason?: string;
  judgeResult?: JudgeResult;
  overallPass?: boolean;
  score?: number;
  error?: Record<string, unknown>;
};

type Row = {
  id: string;
  run_id: string;
  case_id: string;
  status: CaseRunStatus;
  started_at: string | null;
  finished_at: string | null;
  transcript: string;
  end_reason: string | null;
  judge_result: string | null;
  overall_pass: number | null;
  score: number | null;
  error: string | null;
};

export type FinishArgs = {
  status: CaseRunStatus;
  endReason?: string;
  judgeResult?: JudgeResult;
  overallPass?: boolean;
  score?: number;
  error?: Record<string, unknown>;
};

const fromRow = (r: Row): CaseRun => ({
  id: r.id,
  runId: r.run_id,
  caseId: r.case_id,
  status: r.status,
  ...(r.started_at != null ? { startedAt: r.started_at } : {}),
  ...(r.finished_at != null ? { finishedAt: r.finished_at } : {}),
  transcript: JSON.parse(r.transcript) as TranscriptTurn[],
  ...(r.end_reason != null ? { endReason: r.end_reason } : {}),
  ...(r.judge_result != null ? { judgeResult: JSON.parse(r.judge_result) as JudgeResult } : {}),
  ...(r.overall_pass != null ? { overallPass: Boolean(r.overall_pass) } : {}),
  ...(r.score != null ? { score: r.score } : {}),
  ...(r.error != null ? { error: JSON.parse(r.error) as Record<string, unknown> } : {}),
});

export class CaseRunRepo {
  constructor(private db: Db) {}

  create(runId: string, caseId: string): CaseRun {
    const id = newId();
    this.db.prepare(`INSERT INTO case_run (id, run_id, case_id, status)
      VALUES (?, ?, ?, ?)`).run(id, runId, caseId, 'queued');
    return this.findById(id)!;
  }

  findById(id: string): CaseRun | null {
    const r = this.db.prepare('SELECT * FROM case_run WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  listByRun(runId: string): CaseRun[] {
    return (this.db.prepare('SELECT * FROM case_run WHERE run_id = ? ORDER BY ROWID').all(runId) as Row[]).map(fromRow);
  }

  markStarted(id: string): void {
    this.db.prepare(`UPDATE case_run SET status='running', started_at=datetime('now') WHERE id=?`).run(id);
  }

  appendTurn(id: string, turn: TranscriptTurn): void {
    const current = this.findById(id);
    if (!current) throw new Error(`case_run ${id} not found`);
    const updated = [...current.transcript, turn];
    this.db.prepare(`UPDATE case_run SET transcript=? WHERE id=?`).run(JSON.stringify(updated), id);
  }

  finish(id: string, args: FinishArgs): void {
    this.db.prepare(`UPDATE case_run SET
      status=?, finished_at=datetime('now'),
      end_reason=?, judge_result=?, overall_pass=?, score=?, error=?
      WHERE id=?`).run(
      args.status,
      args.endReason ?? null,
      args.judgeResult ? JSON.stringify(args.judgeResult) : null,
      args.overallPass == null ? null : (args.overallPass ? 1 : 0),
      args.score ?? null,
      args.error ? JSON.stringify(args.error) : null,
      id,
    );
  }
}
