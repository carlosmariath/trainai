import { useEffect, useState } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { Plus, Play } from 'lucide-react';
import { ipc } from '../../ipc/client';
import type { Run, RunStatus } from '../../../shared/types';
import {
  Button, Card, CardRow, Badge, StatusDot,
  type BadgeProps, type RunStatus as DotStatus,
} from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/PageHeader';
import { EmptyState } from '@renderer/components/EmptyState';
import { NewRunDialog } from './NewRunDialog';
import { RunLive } from './RunLive';

function dotStatus(status: RunStatus): DotStatus {
  switch (status) {
    case 'running': return 'running';
    case 'completed': return 'completed';
    case 'failed': return 'error';
    case 'cancelled': return 'cancelled';
    case 'partial': return 'completed';
    default: return 'queued';
  }
}

function badgeVariant(status: RunStatus): BadgeProps['variant'] {
  switch (status) {
    case 'completed': return 'pass';
    case 'failed': return 'fail';
    case 'running': return 'accent';
    case 'partial': return 'warn';
    case 'cancelled':
    case 'queued':
    default: return 'default';
  }
}

function passRate(run: Run): number | null {
  const s = run.stats as Record<string, unknown>;
  const passed = typeof s.passed === 'number' ? s.passed : null;
  const total = typeof s.total === 'number' ? s.total : (typeof s.completed === 'number' ? s.completed : null);
  if (passed == null || total == null || total === 0) return null;
  return passed / total;
}

function RunsList({ onNew }: { onNew: () => void }) {
  const [runs, setRuns] = useState<Run[]>([]);
  const nav = useNavigate();
  useEffect(() => { void ipc.runs.list().then(setRuns); }, []);

  return (
    <div>
      <PageHeader
        title="Runs"
        description="Execuções de validação"
        actions={
          <Button onClick={onNew}>
            <Plus size={16} />
            New run
          </Button>
        }
      />
      {runs.length === 0 ? (
        <EmptyState
          icon={Play}
          title="Nenhuma execução"
          description="Crie uma run para validar seus casos contra um agente."
          action={
            <Button size="sm" variant="secondary" onClick={onNew}>
              New run
            </Button>
          }
        />
      ) : (
        <Card>
          {runs.map(r => {
            const rate = passRate(r);
            return (
              <CardRow
                key={r.id}
                className="cursor-pointer transition-colors duration-150 hover:bg-surface-2"
                onClick={() => nav(`/runs/${r.id}`)}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <StatusDot status={dotStatus(r.status)} pass={r.status === 'completed'} />
                  <span className="truncate text-sm font-medium text-fg">{r.name}</span>
                  <Badge variant={badgeVariant(r.status)}>{r.status}</Badge>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-xs text-fg-muted">
                  {rate != null && (
                    <span className="font-mono text-fg">{(rate * 100).toFixed(0)}%</span>
                  )}
                  <span className="font-mono">{r.caseIds.length} cases</span>
                </div>
              </CardRow>
            );
          })}
        </Card>
      )}
    </div>
  );
}

export function RunsView() {
  const [creating, setCreating] = useState(false);
  const nav = useNavigate();

  return (
    <Routes>
      <Route index element={
        <>
          <RunsList onNew={() => setCreating(true)} />
          {creating && (
            <NewRunDialog
              onClose={() => setCreating(false)}
              onStarted={id => { setCreating(false); nav(`/runs/${id}`); }}
            />
          )}
        </>
      } />
      <Route path=":id" element={<RunLive />} />
    </Routes>
  );
}
