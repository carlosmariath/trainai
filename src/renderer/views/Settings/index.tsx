import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';

export function SettingsView() {
  const [secrets, setSecrets] = useState<string[]>([]);
  const [label, setLabel] = useState(''); const [value, setValue] = useState('');
  async function refresh() { setSecrets(await ipc.secrets.list()); }
  useEffect(() => { void refresh(); }, []);
  async function add() {
    await ipc.secrets.write(label, value);
    setLabel(''); setValue(''); void refresh();
  }
  return (
    <div>
      <h1>Settings</h1>
      <section>
        <h3>Secrets (keychain)</h3>
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {secrets.map(s => (
            <li key={s} style={{ display: 'flex', justifyContent: 'space-between', padding: 6, background: 'var(--bg-2)', borderRadius: 4, marginBottom: 4 }}>
              {s}
              <button onClick={async () => { await ipc.secrets.delete(s); refresh(); }}>Delete</button>
            </li>
          ))}
        </ul>
        <div style={{ display: 'flex', gap: 8 }}>
          <input placeholder="label" value={label} onChange={e => setLabel(e.target.value)} />
          <input placeholder="value" type="password" value={value} onChange={e => setValue(e.target.value)} />
          <button onClick={add} disabled={!label || !value}>Add</button>
        </div>
      </section>
    </div>
  );
}
