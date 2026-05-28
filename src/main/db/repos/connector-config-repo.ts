import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type ConnectorConfigInput = {
  type: string;
  name: string;
  settings: Record<string, unknown>;
  secretRefs: Record<string, string>;
};

export type ConnectorConfig = ConnectorConfigInput & { id: string; createdAt: string };

type Row = { id: string; type: string; name: string; settings: string; secret_refs: string; created_at: string };

const fromRow = (r: Row): ConnectorConfig => ({
  id: r.id, type: r.type, name: r.name,
  settings: JSON.parse(r.settings), secretRefs: JSON.parse(r.secret_refs),
  createdAt: r.created_at,
});

export class ConnectorConfigRepo {
  constructor(private db: Db) {}

  insert(input: ConnectorConfigInput): ConnectorConfig {
    const id = newId();
    this.db.prepare(`INSERT INTO connector_config (id, type, name, settings, secret_refs)
      VALUES (?, ?, ?, ?, ?)`).run(id, input.type, input.name,
      JSON.stringify(input.settings), JSON.stringify(input.secretRefs));
    return this.findById(id)!;
  }

  findById(id: string): ConnectorConfig | null {
    const r = this.db.prepare('SELECT * FROM connector_config WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  list(): ConnectorConfig[] {
    return (this.db.prepare('SELECT * FROM connector_config ORDER BY created_at DESC, ROWID DESC').all() as Row[]).map(fromRow);
  }

  delete(id: string): void { this.db.prepare('DELETE FROM connector_config WHERE id = ?').run(id); }
}
