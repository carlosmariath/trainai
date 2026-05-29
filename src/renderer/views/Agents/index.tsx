import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { ipc } from '../../ipc/client';
import type { TargetAgent } from '../../../shared/types';
import { Button } from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/PageHeader';
import { AgentList } from './AgentList';
import { AgentWizard } from './AgentWizard';

export function AgentsView() {
  const [agents, setAgents] = useState<TargetAgent[]>([]);
  const [editing, setEditing] = useState<Partial<TargetAgent> | null>(null);
  async function refresh() { setAgents(await ipc.agents.list()); }
  useEffect(() => { void refresh(); }, []);

  return (
    <div>
      <PageHeader
        title="Target Agents"
        description="Agentes sob teste, acessados via HTTP"
        actions={
          <Button onClick={() => setEditing({})}>
            <Plus size={16} />
            New agent
          </Button>
        }
      />
      <AgentList agents={agents} onEdit={setEditing} onRefresh={refresh} onNew={() => setEditing({})} />
      {editing && (
        <AgentWizard initial={editing} onClose={() => { setEditing(null); void refresh(); }} />
      )}
    </div>
  );
}
