import type { Db } from '../index';
import { newId } from '../../../shared/id';
import type { TargetHttpConfig } from '../../../engine/target/types';
import type { AuthConfig } from '../../../engine/auth/types';

export type TargetAgentInput = {
  name: string;
  versionTag?: string;
  httpConfig: TargetHttpConfig;
  authConfig: AuthConfig;
  notes?: string;
};

export type TargetAgent = TargetAgentInput & { id: string; createdAt: string };

type Row = {
  id: string; name: string; version_tag: string | null;
  http_config: string; auth_config: string; notes: string | null;
  created_at: string;
};

const fromRow = (r: Row): TargetAgent => ({
  id: r.id, name: r.name,
  ...(r.version_tag != null ? { versionTag: r.version_tag } : {}),
  httpConfig: JSON.parse(r.http_config),
  authConfig: JSON.parse(r.auth_config),
  ...(r.notes != null ? { notes: r.notes } : {}),
  createdAt: r.created_at,
});

export class TargetAgentRepo {
  constructor(private db: Db) {}

  insert(input: TargetAgentInput): TargetAgent {
    const id = newId();
    this.db.prepare(`INSERT INTO target_agent
      (id, name, version_tag, http_config, auth_config, notes)
      VALUES (?, ?, ?, ?, ?, ?)`).run(
      id, input.name, input.versionTag ?? null,
      JSON.stringify(input.httpConfig), JSON.stringify(input.authConfig),
      input.notes ?? null,
    );
    return this.findById(id)!;
  }

  findById(id: string): TargetAgent | null {
    const r = this.db.prepare('SELECT * FROM target_agent WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  list(): TargetAgent[] {
    return (this.db.prepare('SELECT * FROM target_agent ORDER BY created_at DESC, ROWID DESC').all() as Row[]).map(fromRow);
  }

  update(id: string, patch: Partial<TargetAgentInput>): void {
    const cur = this.findById(id);
    if (!cur) throw new Error(`target_agent ${id} not found`);
    const next = { ...cur, ...patch };
    this.db.prepare(`UPDATE target_agent SET name=?, version_tag=?, http_config=?, auth_config=?, notes=? WHERE id=?`).run(
      next.name, next.versionTag ?? null,
      JSON.stringify(next.httpConfig), JSON.stringify(next.authConfig),
      next.notes ?? null, id,
    );
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM target_agent WHERE id = ?').run(id);
  }
}
