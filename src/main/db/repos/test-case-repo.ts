import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type SuccessCriterion = { id: string; description: string; required: boolean };

export type TestCaseInput = {
  conversationId?: string;
  title: string;
  intent: string;
  personaProfile: Record<string, unknown>;
  personaSystemPrompt: string;
  successCriteria: SuccessCriterion[];
  maxTurns: number;
  extractionMetadata: Record<string, unknown>;
};

export type TestCase = TestCaseInput & { id: string; createdAt: string };

type Row = {
  id: string; conversation_id: string | null; title: string;
  intent: string; persona_profile: string; persona_system_prompt: string;
  success_criteria: string; max_turns: number; extraction_metadata: string;
  created_at: string;
};

const fromRow = (r: Row): TestCase => ({
  id: r.id,
  ...(r.conversation_id != null ? { conversationId: r.conversation_id } : {}),
  title: r.title, intent: r.intent,
  personaProfile: JSON.parse(r.persona_profile),
  personaSystemPrompt: r.persona_system_prompt,
  successCriteria: JSON.parse(r.success_criteria),
  maxTurns: r.max_turns,
  extractionMetadata: JSON.parse(r.extraction_metadata),
  createdAt: r.created_at,
});

export class TestCaseRepo {
  constructor(private db: Db) {}

  insert(input: TestCaseInput): TestCase {
    const id = newId();
    this.db.prepare(`INSERT INTO test_case
      (id, conversation_id, title, intent, persona_profile, persona_system_prompt,
       success_criteria, max_turns, extraction_metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, input.conversationId ?? null, input.title, input.intent,
      JSON.stringify(input.personaProfile), input.personaSystemPrompt,
      JSON.stringify(input.successCriteria), input.maxTurns,
      JSON.stringify(input.extractionMetadata),
    );
    return this.findById(id)!;
  }

  findById(id: string): TestCase | null {
    const r = this.db.prepare('SELECT * FROM test_case WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  list(): TestCase[] {
    return (this.db.prepare('SELECT * FROM test_case ORDER BY created_at DESC, ROWID DESC').all() as Row[]).map(fromRow);
  }

  listByConversation(conversationId: string): TestCase[] {
    return (this.db.prepare('SELECT * FROM test_case WHERE conversation_id = ?').all(conversationId) as Row[]).map(fromRow);
  }

  update(id: string, patch: Partial<TestCaseInput>): void {
    const current = this.findById(id);
    if (!current) throw new Error(`test_case ${id} not found`);
    const next = { ...current, ...patch };
    this.db.prepare(`UPDATE test_case SET
      title=?, intent=?, persona_profile=?, persona_system_prompt=?,
      success_criteria=?, max_turns=?, extraction_metadata=?
      WHERE id=?`).run(
      next.title, next.intent,
      JSON.stringify(next.personaProfile), next.personaSystemPrompt,
      JSON.stringify(next.successCriteria), next.maxTurns,
      JSON.stringify(next.extractionMetadata), id,
    );
  }

  delete(id: string): void {
    // case_run.case_id references test_case(id) with no ON DELETE rule, so a
    // case that has been used in runs would hit a FOREIGN KEY constraint.
    // Remove dependent case_run rows first, atomically.
    const tx = this.db.transaction((caseId: string) => {
      this.db.prepare('DELETE FROM case_run WHERE case_id = ?').run(caseId);
      this.db.prepare('DELETE FROM test_case WHERE id = ?').run(caseId);
    });
    tx(id);
  }
}
