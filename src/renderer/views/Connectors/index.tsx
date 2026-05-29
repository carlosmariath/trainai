import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import { SchemaForm } from './SchemaForm';
import type { ConnectorConfig } from '../../../shared/types';

export function ConnectorsView() {
  const [plugins, setPlugins] = useState<{ id: string; displayName: string; settingsSchema: any }[]>([]);
  const [configs, setConfigs] = useState<ConnectorConfig[]>([]);
  const [creating, setCreating] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [settings, setSettings] = useState<any>({});
  const [validation, setValidation] = useState<any>(null);

  async function refresh() {
    setPlugins(await ipc.connectors.plugins());
    setConfigs(await ipc.connectors.list());
  }
  useEffect(() => { void refresh(); }, []);

  async function save() {
    if (!creating) return;
    await ipc.connectors.create({ type: creating, name, settings, secretRefs: {} });
    setCreating(null); setName(''); setSettings({}); setValidation(null); void refresh();
  }
  async function validate() { setValidation(await ipc.connectors.validate(creating!, settings)); }

  return (
    <div>
      <h1>Connectors</h1>
      <h3>Configured</h3>
      <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {configs.map(c => (
          <li key={c.id} style={{ padding: 8, background: 'var(--bg-2)', borderRadius: 6, display: 'flex', justifyContent: 'space-between' }}>
            <span>{c.name} <small style={{ color: 'var(--fg-2)' }}>({c.type})</small></span>
            <button onClick={async () => { await ipc.connectors.delete(c.id); void refresh(); }}>Delete</button>
          </li>
        ))}
      </ul>
      <h3>+ New</h3>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {plugins.map(p => (
          <button key={p.id} onClick={() => setCreating(p.id)} style={{ background: creating === p.id ? 'var(--accent)' : 'var(--bg-3)', color: creating === p.id ? '#000' : 'var(--fg)' }}>{p.displayName}</button>
        ))}
      </div>
      {creating && (
        <div style={{ marginTop: 12, padding: 12, border: '1px solid var(--border)', borderRadius: 6 }}>
          <label>Name<input value={name} onChange={e => setName(e.target.value)} /></label>
          <SchemaForm schema={plugins.find(p => p.id === creating)!.settingsSchema} value={settings} onChange={setSettings} />
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <button onClick={validate}>Validate</button>
            <button onClick={save} disabled={!name}>Save</button>
            <button onClick={() => setCreating(null)}>Cancel</button>
          </div>
          {validation && <pre style={{ background: 'var(--bg-3)', padding: 8, fontSize: 12, marginTop: 8, maxHeight: 200, overflow: 'auto' }}>{JSON.stringify(validation, null, 2)}</pre>}
        </div>
      )}
    </div>
  );
}
