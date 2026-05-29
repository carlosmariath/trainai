import { useEffect, useState } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { ipc } from '../../ipc/client';
import type { Run } from '../../../shared/types';
import { NewRunDialog } from './NewRunDialog';
import { RunLive } from './RunLive';

export function RunsView() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [creating, setCreating] = useState(false);
  const nav = useNavigate();
  async function refresh() { setRuns(await ipc.runs.list()); }
  useEffect(() => { void refresh(); }, []);

  return (
    <Routes>
      <Route index element={
        <div>
          <header style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <h1>Runs</h1>
            <button onClick={() => setCreating(true)}>+ New run</button>
          </header>
          <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {runs.map(r => (
              <li key={r.id} style={{ padding: 8, background: 'var(--bg-2)', borderRadius: 6, display: 'flex', justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => nav(`/runs/${r.id}`)}>
                <span><strong>{r.name}</strong> <small style={{ color: 'var(--fg-2)' }}>{r.status}</small></span>
                <span>{r.caseIds.length} cases</span>
              </li>
            ))}
          </ul>
          {creating && <NewRunDialog onClose={() => { setCreating(false); void refresh(); }} onStarted={id => { setCreating(false); nav(`/runs/${id}`); }} />}
        </div>
      } />
      <Route path=":id" element={<RunLive />} />
    </Routes>
  );
}
