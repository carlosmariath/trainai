import type { TargetAgent } from '../../../shared/types';
import { ipc } from '../../ipc/client';
export function AgentList({ agents, onEdit, onRefresh }: { agents: TargetAgent[]; onEdit: (a: TargetAgent) => void; onRefresh: () => void }) {
  return (
    <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {agents.map(a => (
        <li key={a.id} style={{ padding: 10, background: 'var(--bg-2)', borderRadius: 6, display: 'flex', justifyContent: 'space-between' }}>
          <span><strong>{a.name}</strong> {a.versionTag && <small style={{ color: 'var(--fg-2)' }}>v{a.versionTag}</small>} <small style={{ color: 'var(--fg-2)' }}>{a.httpConfig.url}</small></span>
          <span>
            <button onClick={() => onEdit(a)}>Edit</button>
            <button style={{ marginLeft: 6 }} onClick={async () => { await ipc.agents.delete(a.id); onRefresh(); }}>Delete</button>
          </span>
        </li>
      ))}
    </ul>
  );
}
