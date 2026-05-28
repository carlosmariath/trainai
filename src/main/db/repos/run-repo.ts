import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type RunStatus = 'queued' | 'running' | 'completed' | 'partial' | 'failed' | 'cancelled';

export type RunInput = {
  name: string;
  configSnapshot: Record<string, unknown>;
  targetAgentSnapshot: Record<string, unknown>;
  caseIds: string[];
};

export type Run = RunInput & {
  id: string;
  status: RunStatus;
  startedAt?: string;
  finishedAt?: string;
  stats: Record<string, unknown>;
};

type Row = {
  id: string;
  name: string;
  config_snapshot: string;
  target_agent_snapshot: string;
  case_ids: string;
  status: RunStatus;
  started_at: string | null;
  finished_at: string | null;
  stats: string;
};

const fromRow = (r: Row): Run => ({
  id: r.id,
  name: r.name,
  configSnapshot: JSON.parse(r.config_snapshot) as Record<string, unknown>,
  targetAgentSnapshot: JSON.parse(r.target_agent_snapshot) as Record<string, unknown>,
  caseIds: JSON.parse(r.case_ids) as string[],
  status: r.status,
  ...(r.started_at != null ? { startedAt: r.started_at } : {}),
  ...(r.finished_at != null ? { finishedAt: r.finished_at } : {}),
  stats: JSON.parse(r.stats) as Record<string, unknown>,
});

export class RunRepo {
  constructor(private db: Db) {}

  insert(i: RunInput): Run {
    const id = newId();
    this.db.prepare(`INSERT INTO run
      (id, name, config_snapshot, target_agent_snapshot, case_ids, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(
      id, i.name,
      JSON.stringify(i.configSnapshot),
      JSON.stringify(i.targetAgentSnapshot),
      JSON.stringify(i.caseIds),
      'queued',
    );
    return this.findById(id)!;
  }

  findById(id: string): Run | null {
    const r = this.db.prepare('SELECT * FROM run WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  list(): Run[] {
    return (this.db.prepare('SELECT * FROM run ORDER BY ROWID DESC').all() as Row[]).map(fromRow);
  }

  markStarted(id: string): void {
    this.db.prepare(`UPDATE run SET status='running', started_at=datetime('now') WHERE id=?`).run(id);
  }

  finish(id: string, status: RunStatus, stats: Record<string, unknown>): void {
    this.db.prepare(`UPDATE run SET status=?, stats=?, finished_at=datetime('now') WHERE id=?`).run(
      status, JSON.stringify(stats), id,
    );
  }
}
