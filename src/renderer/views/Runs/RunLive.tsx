import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Square, CheckCircle2, XCircle, Loader2, ArrowLeft } from 'lucide-react';
import { cn } from '@renderer/lib/utils';
import { ipc } from '../../ipc/client';
import type { Run, RunStatus, CaseRun, CaseRunStatus, RunEvent } from '../../../shared/types';
import { useRunEvents } from '../../hooks/useRunEvents';
import { MessageContent } from '../../components/MessageContent';
import {
  Button, Badge, StatusDot, ScrollArea, Separator,
  type BadgeProps, type RunStatus as DotStatus,
} from '@renderer/components/ui';

function runDotStatus(status: RunStatus): DotStatus {
  switch (status) {
    case 'running': return 'running';
    case 'completed':
    case 'partial': return 'completed';
    case 'failed': return 'error';
    case 'cancelled': return 'cancelled';
    default: return 'queued';
  }
}

function runBadgeVariant(status: RunStatus): BadgeProps['variant'] {
  switch (status) {
    case 'completed': return 'pass';
    case 'failed': return 'fail';
    case 'running': return 'accent';
    case 'partial': return 'warn';
    default: return 'default';
  }
}

function caseDotStatus(cr: CaseRun): DotStatus {
  switch (cr.status) {
    case 'running': return 'running';
    case 'completed': return 'completed';
    case 'error': return 'error';
    case 'cancelled': return 'cancelled';
    default: return 'queued';
  }
}

const caseStatusLabel: Record<CaseRunStatus, string> = {
  queued: 'queued',
  running: 'running',
  completed: 'completed',
  error: 'error',
  cancelled: 'cancelled',
};

function TypingIndicator({ actor }: { actor: 'persona' | 'target' }) {
  const isPersona = actor === 'persona';
  return (
    <div
      className={cn(
        'flex max-w-[88%] flex-col gap-1 animate-in fade-in duration-200',
        isPersona ? 'items-start self-start' : 'items-start self-end',
      )}
    >
      <span className="text-[11px] uppercase tracking-wide text-fg-faint">
        {isPersona ? 'persona' : 'target'}
      </span>
      <div
        className={cn(
          'rounded-lg px-3 py-2 text-fg-muted',
          isPersona ? 'bg-accent-muted' : 'border border-border bg-elevated',
        )}
      >
        <span className="flex items-center gap-1">
          <span className="typing-dot inline-block h-1.5 w-1.5 rounded-full bg-current" style={{ animationDelay: '0ms' }} />
          <span className="typing-dot inline-block h-1.5 w-1.5 rounded-full bg-current" style={{ animationDelay: '150ms' }} />
          <span className="typing-dot inline-block h-1.5 w-1.5 rounded-full bg-current" style={{ animationDelay: '300ms' }} />
        </span>
      </div>
    </div>
  );
}

export function RunLive() {
  const { id } = useParams<{ id: string }>();
  const [run, setRun] = useState<Run | null>(null);
  const [caseRuns, setCaseRuns] = useState<CaseRun[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [thinking, setThinking] = useState<Record<string, 'persona' | 'target' | null>>({});

  const refresh = useCallback(async () => {
    if (!id) return;
    setRun(await ipc.runs.get(id));
    setCaseRuns(await ipc.runs.caseRuns(id));
  }, [id]);
  useEffect(() => { void refresh(); }, [refresh]);

  useRunEvents(useCallback((e: RunEvent) => {
    if (e.kind === 'turn') {
      setCaseRuns(prev => prev.map(c => c.id === e.caseRunId ? { ...c, transcript: [...c.transcript, e.turn] } : c));
      setThinking(prev => ({ ...prev, [e.caseRunId]: null }));
    } else if (e.kind === 'thinking') {
      setThinking(prev => ({ ...prev, [e.caseRunId]: e.actor }));
    } else if (e.kind === 'case_done') {
      setThinking(prev => ({ ...prev, [e.caseRunId]: null }));
      void refresh();
    } else if (e.kind === 'case_start' || e.kind === 'run_done') {
      void refresh();
    }
  }, [refresh]), id);

  const activeCr = caseRuns.find(c => c.id === active) ?? caseRuns.find(c => c.status === 'running') ?? caseRuns[0];

  if (!run) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-fg-muted">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span className="text-sm">Loading run…</span>
      </div>
    );
  }

  const total = caseRuns.length;
  const done = caseRuns.filter(c => c.status === 'completed' || c.status === 'error').length;
  const inFlight = caseRuns.filter(c => c.status === 'running').length;
  const passed = caseRuns.filter(c => c.overallPass === true).length;
  const completed = caseRuns.filter(c => c.status === 'completed').length;
  const passRate = completed > 0 ? passed / completed : null;

  return (
    <div className="flex h-[calc(100vh-96px)] flex-col">
      {/* Run header */}
      <div className="mb-4 flex shrink-0 items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2">
            <Link
              to="/runs"
              className="flex h-6 w-6 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
            >
              <ArrowLeft size={15} />
            </Link>
            <StatusDot status={runDotStatus(run.status)} pass={run.status === 'completed'} />
            <h1 className="truncate text-lg font-semibold tracking-tight text-fg">{run.name}</h1>
            <Badge variant={runBadgeVariant(run.status)}>{run.status}</Badge>
          </div>
          <div className="ml-8 flex items-center gap-4 text-xs text-fg-muted">
            <span>
              pass rate{' '}
              <span className={cn('font-mono', passRate != null && (passRate >= 0.5 ? 'text-pass' : 'text-fail'))}>
                {passRate != null ? `${(passRate * 100).toFixed(0)}%` : '—'}
              </span>
            </span>
            <Separator orientation="vertical" className="h-3" />
            <span><span className="font-mono text-fg">{done}</span>/<span className="font-mono">{total}</span> done</span>
            {inFlight > 0 && (
              <>
                <Separator orientation="vertical" className="h-3" />
                <span className="text-accent"><span className="font-mono">{inFlight}</span> in flight</span>
              </>
            )}
          </div>
        </div>
        {run.status === 'running' && (
          <Button variant="destructive" size="sm" onClick={() => id && ipc.runs.cancel(id)}>
            <Square size={14} />
            Cancel
          </Button>
        )}
      </div>

      {/* Two-pane instrument layout */}
      <div className="grid min-h-0 flex-1 grid-cols-[300px_1fr] gap-4">
        {/* Left rail: channel list */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-surface">
          <div className="shrink-0 border-b border-border px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-fg-faint">
            Cases · {total}
          </div>
          <ScrollArea className="min-h-0 flex-1">
            <div className="flex flex-col py-1">
              {caseRuns.map(cr => {
                const selected = activeCr?.id === cr.id;
                return (
                  <button
                    key={cr.id}
                    type="button"
                    onClick={() => setActive(cr.id)}
                    className={cn(
                      'flex items-center gap-2.5 px-3 py-2 text-left transition-colors duration-150',
                      selected ? 'bg-surface-2' : 'hover:bg-surface-2/60',
                    )}
                  >
                    <StatusDot status={caseDotStatus(cr)} pass={cr.overallPass ?? false} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-mono text-xs text-fg">{cr.caseId.slice(0, 8)}</span>
                      <span className="truncate text-[11px] text-fg-faint">{caseStatusLabel[cr.status]}</span>
                    </div>
                    {cr.score != null && (
                      <span className={cn('font-mono text-xs', cr.overallPass ? 'text-pass' : 'text-fail')}>
                        {(cr.score * 100).toFixed(0)}%
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        </div>

        {/* Right pane: active case detail */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-surface">
          {activeCr ? (
            <>
              <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2.5">
                <StatusDot status={caseDotStatus(activeCr)} pass={activeCr.overallPass ?? false} />
                <span className="font-mono text-xs text-fg">{activeCr.caseId}</span>
                <span className="text-[11px] uppercase tracking-wide text-fg-faint">{caseStatusLabel[activeCr.status]}</span>
              </div>
              <ScrollArea className="min-h-0 flex-1">
                <div className="flex flex-col gap-3 px-4 py-4">
                  {activeCr.transcript.length === 0 && (
                    <p className="text-sm text-fg-faint">Aguardando primeiros turnos…</p>
                  )}
                  {activeCr.transcript.map((t, i) => {
                    const isPersona = t.role === 'persona';
                    const isError = /^\[ERROR:/.test(t.text);
                    const isLast = i === activeCr.transcript.length - 1;
                    return (
                      <div
                        key={i}
                        className={cn(
                          'flex max-w-[88%] flex-col gap-1',
                          isPersona ? 'items-start self-start' : 'items-start self-end',
                          isLast && 'animate-in fade-in slide-in-from-bottom-1 duration-200',
                        )}
                      >
                        <span className="text-[11px] uppercase tracking-wide text-fg-faint">
                          {isPersona ? 'persona' : 'target'}
                        </span>
                        {isError ? (
                          <div className="rounded-lg border border-fail/30 bg-fail/8 px-3 py-2 font-mono text-xs text-fail">
                            {t.text}
                          </div>
                        ) : (
                          <div
                            className={cn(
                              'rounded-lg px-3 py-2',
                              isPersona
                                ? 'bg-accent-muted text-fg'
                                : 'border border-border bg-elevated text-fg',
                            )}
                          >
                            <MessageContent text={t.text} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {(() => {
                    const t = thinking[activeCr.id];
                    return t && activeCr.status === 'running'
                      ? <TypingIndicator actor={t} />
                      : null;
                  })()}
                </div>

                {/* Judge verdict panel */}
                {activeCr.judgeResult && (
                  <div className="border-t border-border bg-surface/60 px-4 py-4">
                    <div className="mb-3 flex items-center gap-3">
                      <span className="text-[11px] font-medium uppercase tracking-wide text-fg-faint">Judge verdict</span>
                      <Badge variant={activeCr.overallPass ? 'pass' : 'fail'}>
                        {activeCr.overallPass ? 'PASS' : 'FAIL'}
                      </Badge>
                      {activeCr.score != null && (
                        <span className={cn('ml-auto font-mono text-sm', activeCr.overallPass ? 'text-pass' : 'text-fail')}>
                          {(activeCr.score * 100).toFixed(0)}%
                        </span>
                      )}
                    </div>
                    {activeCr.score != null && (
                      <div className="mb-4 h-1 w-full overflow-hidden rounded-full bg-surface-2">
                        <div
                          className={cn('h-full rounded-full transition-all duration-300', activeCr.overallPass ? 'bg-pass' : 'bg-fail')}
                          style={{ width: `${Math.max(0, Math.min(1, activeCr.score)) * 100}%` }}
                        />
                      </div>
                    )}
                    <div className="flex flex-col gap-2">
                      {activeCr.judgeResult.criteria.map(crit => (
                        <div key={crit.id} className="flex items-start gap-2">
                          {crit.passed
                            ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-pass" />
                            : <XCircle size={15} className="mt-0.5 shrink-0 text-fail" />}
                          <div className="min-w-0 flex-1">
                            <span className="font-mono text-xs text-fg">{crit.id}</span>
                            {crit.evidence && (
                              <p className="text-sm text-fg-muted">{crit.evidence}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    {activeCr.judgeResult.reasoning && (
                      <div className="mt-3 border-t border-border pt-3 text-fg-muted">
                        <MessageContent text={activeCr.judgeResult.reasoning} />
                      </div>
                    )}
                  </div>
                )}
              </ScrollArea>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm text-fg-faint">
              Nenhum caso selecionado
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
