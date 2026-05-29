import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { ipc } from '../../ipc/client';
import type { Run, CaseRun } from '../../../shared/types';

export function CompareView() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [a, setA] = useState(''); const [b, setB] = useState('');
  const [aRuns, setARuns] = useState<CaseRun[]>([]); const [bRuns, setBRuns] = useState<CaseRun[]>([]);
  useEffect(() => { void ipc.runs.list().then(setRuns); }, []);
  useEffect(() => { if (a) void ipc.runs.caseRuns(a).then(setARuns); }, [a]);
  useEffect(() => { if (b) void ipc.runs.caseRuns(b).then(setBRuns); }, [b]);

  const aMap = new Map(aRuns.map(c => [c.caseId, c]));
  const bMap = new Map(bRuns.map(c => [c.caseId, c]));
  const common = [...aMap.keys()].filter(k => bMap.has(k));

  return (
    <div>
      <h1>Compare</h1>
      <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
        <select value={a} onChange={e => setA(e.target.value)}>
          <option value="">Run A —</option>{runs.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <select value={b} onChange={e => setB(e.target.value)}>
          <option value="">Run B —</option>{runs.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr style={{ background: 'var(--bg-3)' }}>
          <th style={th}>case</th><th style={th}>A pass</th><th style={th}>B pass</th><th style={th}>A score</th><th style={th}>B score</th><th style={th}>Δ</th>
        </tr></thead>
        <tbody>{common.map(cid => {
          const ar = aMap.get(cid)!; const br = bMap.get(cid)!;
          const d = (br.score ?? 0) - (ar.score ?? 0);
          return (
            <tr key={cid} style={{ borderBottom: '1px solid var(--border)' }}>
              <td style={td}>{cid.slice(0, 8)}</td>
              <td style={td}>{ar.overallPass ? '✓' : '✗'}</td>
              <td style={td}>{br.overallPass ? '✓' : '✗'}</td>
              <td style={td}>{((ar.score ?? 0) * 100).toFixed(0)}%</td>
              <td style={td}>{((br.score ?? 0) * 100).toFixed(0)}%</td>
              <td style={{ ...td, color: d > 0 ? 'var(--good)' : d < 0 ? 'var(--bad)' : 'var(--fg-2)' }}>{d > 0 ? '▲' : d < 0 ? '▼' : '='} {(d * 100).toFixed(0)}%</td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}
const th: CSSProperties = { textAlign: 'left', padding: 6 };
const td: CSSProperties = { padding: 6 };
