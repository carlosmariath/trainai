import { useState } from 'react';
import { MessagesSquare, FlaskConical, Wand2, Pencil, Trash2 } from 'lucide-react';
import type { Conversation, TestCase } from '../../../shared/types';
import { ipc } from '../../ipc/client';
import { Card, CardHeader, CardTitle, CardRow, Badge, Button, toast } from '@renderer/components/ui';
import { EmptyState } from '@renderer/components/EmptyState';

export function CaseList({ cases, conversations, onEdit, onRefresh, onImport }: {
  cases: TestCase[]; conversations: Conversation[];
  onEdit: (c: TestCase) => void; onRefresh: () => void; onImport: () => void;
}) {
  const [extractingId, setExtractingId] = useState<string | null>(null);

  async function extract(convId: string) {
    const conns = await ipc.connectors.list();
    if (conns.length === 0) { toast.error('Configure a connector first'); return; }
    const conn = conns[0]!;
    setExtractingId(convId);
    try {
      await ipc.cases.extract(convId, { connectorId: conn.id, model: 'claude-sonnet-4-6' });
      toast.success('Case extracted');
      onRefresh();
    } catch (e) {
      toast.error('Extraction failed: ' + String(e));
    } finally {
      setExtractingId(null);
    }
  }

  async function remove(id: string) {
    try {
      await ipc.cases.delete(id);
      toast.success('Case deleted');
      onRefresh();
    } catch (e) {
      toast.error('Delete failed: ' + String(e));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section>
        <div className="mb-2 flex items-center gap-2">
          <h2 className="text-sm font-medium text-fg">Conversations</h2>
          <span className="text-xs text-fg-faint">{conversations.length}</span>
        </div>
        {conversations.length === 0 ? (
          <EmptyState
            icon={MessagesSquare}
            title="Nenhuma conversa importada"
            description="Importe um transcript para começar a extrair casos de teste."
            action={
              <Button size="sm" variant="secondary" onClick={onImport}>
                Import
              </Button>
            }
          />
        ) : (
          <Card>
            {conversations.map(c => (
              <CardRow key={c.id}>
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="truncate text-sm font-medium text-fg">{c.title}</span>
                  <Badge className="font-mono">{c.parseStrategy}</Badge>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={extractingId === c.id}
                  disabled={extractingId !== null && extractingId !== c.id}
                  onClick={() => extract(c.id)}
                >
                  {extractingId !== c.id && <Wand2 size={14} />}
                  Extract case
                </Button>
              </CardRow>
            ))}
          </Card>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center gap-2">
          <h2 className="text-sm font-medium text-fg">Test Cases</h2>
          <span className="text-xs text-fg-faint">{cases.length}</span>
        </div>
        {cases.length === 0 ? (
          <EmptyState
            icon={FlaskConical}
            title="Nenhum caso extraído"
            description="Extraia um caso a partir de uma conversa importada."
          />
        ) : (
          <Card>
            {cases.map(c => (
              <CardRow key={c.id}>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-sm font-medium text-fg">{c.title}</span>
                  <span className="truncate text-xs text-fg-muted">{c.intent}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button size="sm" variant="ghost" onClick={() => onEdit(c)}>
                    <Pencil size={14} />
                    Edit
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => remove(c.id)}>
                    <Trash2 size={14} />
                  </Button>
                </div>
              </CardRow>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
