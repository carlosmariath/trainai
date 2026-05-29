import type { Conversation, TestCase } from '../../../shared/types';
import { ipc } from '../../ipc/client';

export function CaseList({ cases, conversations, onEdit, onRefresh }: {
  cases: TestCase[]; conversations: Conversation[];
  onEdit: (c: TestCase) => void; onRefresh: () => void;
}) {
  async function extract(convId: string) {
    const conns = await ipc.connectors.list();
    if (conns.length === 0) { alert('Configure a connector first'); return; }
    const conn = conns[0]!;
    try {
      await ipc.cases.extract(convId, { connectorId: conn.id, model: 'claude-sonnet-4-6' });
      onRefresh();
    } catch (e) {
      alert('Extraction failed: ' + String(e));
    }
  }

  return (
    <div>
      <section>
        <h3 style={{ marginTop: 0 }}>Conversations ({conversations.length})</h3>
        <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {conversations.map(c => (
            <li key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: 'var(--bg-2)', borderRadius: 6 }}>
              <span>{c.title} <small style={{ color: 'var(--fg-2)' }}>({c.parseStrategy})</small></span>
              <button onClick={() => extract(c.id)}>Extract case</button>
            </li>
          ))}
        </ul>
      </section>
      <section style={{ marginTop: 24 }}>
        <h3>Test Cases ({cases.length})</h3>
        <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {cases.map(c => (
            <li key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: 'var(--bg-2)', borderRadius: 6 }}>
              <span>{c.title} — <em style={{ color: 'var(--fg-2)' }}>{c.intent}</em></span>
              <button onClick={() => onEdit(c)}>Edit</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
