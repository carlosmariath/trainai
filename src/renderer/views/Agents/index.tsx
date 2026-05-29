import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import type { TargetAgent } from '../../../shared/types';
import { AgentList } from './AgentList';
import { AgentWizard } from './AgentWizard';

export function AgentsView() {
  const [agents, setAgents] = useState<TargetAgent[]>([]);
  const [editing, setEditing] = useState<Partial<TargetAgent> | null>(null);
  async function refresh() { setAgents(await ipc.agents.list()); }
  useEffect(() => { void refresh(); }, []);

  return (
    <div>
      <header style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h1>Target Agents</h1>
        <button onClick={() => setEditing({})}>+ New agent</button>
      </header>
      <AgentList agents={agents} onEdit={setEditing} onRefresh={refresh} />
      {editing && <AgentWizard initial={editing} onClose={() => { setEditing(null); void refresh(); }} />}
    </div>
  );
}
