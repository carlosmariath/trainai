import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type ParsedTurn = { speaker: string; text: string; ts?: string; confidence?: number };

export type ConversationInput = {
  title: string;
  sourceFormat: string;
  rawPath?: string;
  parsedTurns: ParsedTurn[];
  parseStrategy: string;
  parseWarnings: string[];
  parsedByModel?: string;
};

export type Conversation = ConversationInput & { id: string; createdAt: string };

type Row = {
  id: string; title: string; source_format: string; raw_path: string | null;
  parsed_turns: string; parse_strategy: string; parse_warnings: string;
  parsed_by_model: string | null; created_at: string;
};

const fromRow = (r: Row): Conversation => ({
  id: r.id, title: r.title, sourceFormat: r.source_format,
  ...(r.raw_path != null ? { rawPath: r.raw_path } : {}),
  parsedTurns: JSON.parse(r.parsed_turns),
  parseStrategy: r.parse_strategy,
  parseWarnings: JSON.parse(r.parse_warnings),
  ...(r.parsed_by_model != null ? { parsedByModel: r.parsed_by_model } : {}),
  createdAt: r.created_at,
});

export class ConversationRepo {
  constructor(private db: Db) {}

  insert(input: ConversationInput): Conversation {
    const id = newId();
    this.db.prepare(`INSERT INTO conversation
      (id, title, source_format, raw_path, parsed_turns, parse_strategy, parse_warnings, parsed_by_model)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, input.title, input.sourceFormat, input.rawPath ?? null,
      JSON.stringify(input.parsedTurns), input.parseStrategy,
      JSON.stringify(input.parseWarnings), input.parsedByModel ?? null,
    );
    return this.findById(id)!;
  }

  findById(id: string): Conversation | null {
    const r = this.db.prepare('SELECT * FROM conversation WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  list(): Conversation[] {
    const rows = this.db.prepare('SELECT * FROM conversation ORDER BY created_at DESC, ROWID DESC').all() as Row[];
    return rows.map(fromRow);
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM conversation WHERE id = ?').run(id);
  }
}
