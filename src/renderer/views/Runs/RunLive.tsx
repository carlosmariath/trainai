import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { ipc } from '../../ipc/client';
import type { Run, CaseRun, RunEvent } from '../../../shared/types';
import { useRunEvents } from '../../hooks/useRunEvents';

export function RunLive() {
  const { id } = useParams<{ id: string }>();
  const [run, setRun] = useState<Run | null>(null);
  const [caseRuns, setCaseRuns] = useState<CaseRun[]>([]);
  const [active, setActive] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!id) return;
    setRun(await ipc.runs.get(id));
    setCaseRuns(await ipc.runs.caseRuns(id));
  }, [id]);
  useEffect(() => { void refresh(); }, [refresh]);

  useRunEvents(useCallback((e: RunEvent) => {
    if (e.kind === 'turn') {
      setCaseRuns(prev => prev.map(c => c.id === e.caseRunId ? { ...c, transcript: [...c.transcript, e.turn] } : c));
    } else if (e.kind === 'case_done' || e.kind === 'case_start' || e.kind === 'run_done') {
      void refresh();
    }
  }, [refresh]), id);

  const activeCr = caseRuns.find(c => c.id === active) ?? caseRuns.find(c => c.status === 'running') ?? caseRuns[0];

  if (!run) return <div>Loading…</div>;
  return (
    <div>
      <header style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
        <h1>{run.name}</h1>
        <span>
          <strong>Status:</strong> {run.status} ·
          <button onClick={() => id && ipc.runs.cancel(id)} disabled={run.status !== 'running'}>Cancel</button>
        </span>
      </header>
      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 12, height: 'calc(100vh - 160px)' }}>
        <div style={{ overflow: 'auto', border: '1px solid var(--border)', borderRadius: 6, padding: 4 }}>
          {caseRuns.map(c => {
            const mark = c.status === 'completed' ? (c.overallPass ? '✓' : '✗') :
                          c.status === 'running' ? '↻' : c.status === 'error' ? '!' : '⏸';
            return (
              <div key={c.id} onClick={() => setActive(c.id)}
                style={{ padding: 6, cursor: 'pointer', background: active === c.id ? 'var(--bg-3)' : 'transparent', borderRadius: 4 }}>
                <span style={{ color: c.overallPass ? 'var(--good)' : c.status === 'error' ? 'var(--bad)' : 'var(--fg-2)' }}>{mark}</span> {c.caseId.slice(0, 8)} <small>{c.status}</small>
                {c.score != null && <small style={{ float: 'right' }}>{(c.score * 100).toFixed(0)}%</small>}
              </div>
            );
          })}
        </div>
        <div style={{ overflow: 'auto', border: '1px solid var(--border)', borderRadius: 6, padding: 12 }}>
          {activeCr ? (
            <>
              <h3>{activeCr.caseId} — {activeCr.status}</h3>
              {activeCr.transcript.map((t, i) => (
                <div key={i} style={{ marginBottom: 6, padding: 8, background: 'var(--bg-3)', borderRadius: 4 }}>
                  <small style={{ color: 'var(--fg-2)' }}>{t.role}</small>
                  <div>{t.text}</div>
                </div>
              ))}
              {activeCr.judgeResult && (
                <div style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                  <strong>Judge:</strong> {activeCr.overallPass ? '✓ PASS' : '✗ FAIL'} · score {(activeCr.score! * 100).toFixed(0)}%
                  {activeCr.judgeResult.criteria.map(c => (
                    <div key={c.id}>{c.passed ? '✓' : '✗'} {c.id}: <em>{c.evidence}</em></div>
                  ))}
                  <p style={{ color: 'var(--fg-2)' }}>{activeCr.judgeResult.reasoning}</p>
                </div>
              )}
            </>
          ) : <em>No case selected</em>}
        </div>
      </div>
    </div>
  );
}
