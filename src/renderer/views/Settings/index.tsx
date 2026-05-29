import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';

export function SettingsView() {
  const [secrets, setSecrets] = useState<string[]>([]);
  const [label, setLabel] = useState(''); const [value, setValue] = useState('');
  const [language, setLanguage] = useState<'pt' | 'en'>('pt');

  async function refresh() { setSecrets(await ipc.secrets.list()); }
  useEffect(() => { void refresh(); }, []);
  useEffect(() => { void ipc.settings.get('language').then(v => { if (v === 'en' || v === 'pt') setLanguage(v); }); }, []);

  async function changeLanguage(v: 'pt' | 'en') {
    setLanguage(v);
    await ipc.settings.set('language', v);
  }

  async function add() {
    await ipc.secrets.write(label, value);
    setLabel(''); setValue(''); void refresh();
  }
  return (
    <div>
      <h1>Settings</h1>
      <section style={{ marginBottom: 24 }}>
        <h3>Idioma padrão dos agentes</h3>
        <select value={language} onChange={e => changeLanguage(e.target.value as 'pt' | 'en')}>
          <option value="pt">Português</option>
          <option value="en">English</option>
        </select>
        <p style={{ color: 'var(--fg-2)', fontSize: 12 }}>Aplica-se à extração de casos e é o default dos runs (pode ser sobrescrito ao criar um run).</p>
      </section>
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
