import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import type { TestCase, TargetAgent, ConnectorConfig } from '../../../shared/types';

export function NewRunDialog({ onClose, onStarted }: { onClose: () => void; onStarted: (id: string) => void }) {
  const [agents, setAgents] = useState<TargetAgent[]>([]);
  const [cases, setCases] = useState<TestCase[]>([]);
  const [conns, setConns] = useState<ConnectorConfig[]>([]);
  const [name, setName] = useState('Run ' + new Date().toISOString().slice(0, 16));
  const [targetId, setTargetId] = useState('');
  const [pId, setPid] = useState(''); const [pModel, setPModel] = useState('claude-sonnet-4-6');
  const [jId, setJid] = useState(''); const [jModel, setJModel] = useState('claude-sonnet-4-6');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [language, setLanguage] = useState<'pt' | 'en'>('pt');

  useEffect(() => {
    Promise.all([ipc.agents.list(), ipc.cases.list(), ipc.connectors.list()]).then(([a, c, cn]) => {
      setAgents(a); setCases(c); setConns(cn);
    });
    ipc.settings.get('language').then(v => { if (v === 'en' || v === 'pt') setLanguage(v); });
  }, []);

  async function start() {
    const { id } = await ipc.runs.create({
      name, targetAgentId: targetId, caseIds: [...picked],
      personaConnectorId: pId, personaModel: pModel,
      judgeConnectorId: jId, judgeModel: jModel,
      concurrency: 3, language,
    });
    await ipc.runs.start(id);
    onStarted(id);
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
      <div style={{ background: 'var(--bg-2)', padding: 24, borderRadius: 8, width: 720, maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--border)' }}>
        <h2>New run</h2>
        <label>Name<input value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Target agent<select value={targetId} onChange={e => setTargetId(e.target.value)}>
          <option value="">—</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select></label>
        <fieldset style={{ marginTop: 8 }}>
          <legend>Persona</legend>
          <select value={pId} onChange={e => setPid(e.target.value)}><option value="">—</option>{conns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <input placeholder="model" value={pModel} onChange={e => setPModel(e.target.value)} />
        </fieldset>
        <fieldset style={{ marginTop: 8 }}>
          <legend>Judge</legend>
          <select value={jId} onChange={e => setJid(e.target.value)}><option value="">—</option>{conns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <input placeholder="model" value={jModel} onChange={e => setJModel(e.target.value)} />
        </fieldset>
        <label>Idioma<select value={language} onChange={e => setLanguage(e.target.value as 'pt' | 'en')}>
          <option value="pt">Português</option>
          <option value="en">English</option>
        </select></label>
        <h3>Cases</h3>
        <div style={{ maxHeight: 200, overflow: 'auto', border: '1px solid var(--border)', padding: 8, borderRadius: 4 }}>
          {cases.map(c => (
            <label key={c.id} style={{ display: 'block' }}>
              <input type="checkbox" checked={picked.has(c.id)} onChange={e => {
                const next = new Set(picked);
                if (e.target.checked) { next.add(c.id); } else { next.delete(c.id); }
                setPicked(next);
              }} /> {c.title}
            </label>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button onClick={start} disabled={!targetId || !pId || !jId || picked.size === 0}>Start</button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
