import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type RunConfigInput = {
  name: string;
  targetAgentId: string;
  personaConnectorId: string;
  personaModelOverride?: string;
  judgeConnectorId: string;
  judgeModelOverride?: string;
  extractConnectorId: string;
  extractModelOverride?: string;
};

export type RunConfig = RunConfigInput & { id: string };

type Row = {
  id: string;
  name: string;
  target_agent_id: string;
  persona_connector_id: string;
  persona_model_override: string | null;
  judge_connector_id: string;
  judge_model_override: string | null;
  extract_connector_id: string;
  extract_model_override: string | null;
};

const fromRow = (r: Row): RunConfig => ({
  id: r.id,
  name: r.name,
  targetAgentId: r.target_agent_id,
  personaConnectorId: r.persona_connector_id,
  ...(r.persona_model_override != null ? { personaModelOverride: r.persona_model_override } : {}),
  judgeConnectorId: r.judge_connector_id,
  ...(r.judge_model_override != null ? { judgeModelOverride: r.judge_model_override } : {}),
  extractConnectorId: r.extract_connector_id,
  ...(r.extract_model_override != null ? { extractModelOverride: r.extract_model_override } : {}),
});

export class RunConfigRepo {
  constructor(private db: Db) {}

  insert(i: RunConfigInput): RunConfig {
    const id = newId();
    this.db.prepare(`INSERT INTO run_config
      (id, name, target_agent_id, persona_connector_id, persona_model_override,
       judge_connector_id, judge_model_override, extract_connector_id, extract_model_override)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, i.name, i.targetAgentId,
      i.personaConnectorId, i.personaModelOverride ?? null,
      i.judgeConnectorId, i.judgeModelOverride ?? null,
      i.extractConnectorId, i.extractModelOverride ?? null,
    );
    return this.findById(id)!;
  }

  findById(id: string): RunConfig | null {
    const r = this.db.prepare('SELECT * FROM run_config WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  list(): RunConfig[] {
    return (this.db.prepare('SELECT * FROM run_config').all() as Row[]).map(fromRow);
  }
}
