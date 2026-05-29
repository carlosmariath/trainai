import { Bot, Pencil, Trash2 } from 'lucide-react';
import type { TargetAgent } from '../../../shared/types';
import { ipc } from '../../ipc/client';
import { Card, CardRow, Badge, Button, toast } from '@renderer/components/ui';
import { EmptyState } from '@renderer/components/EmptyState';

export function AgentList({ agents, onEdit, onRefresh, onNew }: {
  agents: TargetAgent[];
  onEdit: (a: TargetAgent) => void;
  onRefresh: () => void;
  onNew: () => void;
}) {
  async function remove(id: string) {
    try {
      await ipc.agents.delete(id);
      toast.success('Agent deleted');
      onRefresh();
    } catch (e) {
      toast.error('Delete failed: ' + String(e));
    }
  }

  if (agents.length === 0) {
    return (
      <EmptyState
        icon={Bot}
        title="Nenhum agente configurado"
        description="Configure um agente alvo acessível via HTTP para começar."
        action={
          <Button size="sm" variant="secondary" onClick={onNew}>
            New agent
          </Button>
        }
      />
    );
  }

  return (
    <Card>
      {agents.map(a => (
        <CardRow key={a.id}>
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-medium text-fg">{a.name}</span>
              {a.versionTag && <Badge className="font-mono">v{a.versionTag}</Badge>}
            </div>
            <span className="truncate font-mono text-xs text-fg-muted">{a.httpConfig.url}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => onEdit(a)}>
              <Pencil size={14} />
              Edit
            </Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => remove(a.id)}>
              <Trash2 size={14} />
            </Button>
          </div>
        </CardRow>
      ))}
    </Card>
  );
}
