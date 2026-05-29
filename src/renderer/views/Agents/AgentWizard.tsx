import { useState } from 'react';
import { ipc } from '../../ipc/client';
import { AuthForm } from './AuthForm';
import { JsonPathPicker } from './JsonPathPicker';
import type { TargetAgent } from '../../../shared/types';

const DEFAULT_HTTP = {
  url: '', method: 'POST' as const, headers: {} as Record<string, string>,
  sessionMode: 'full_history' as const,
  bodyTemplate: '{"messages": {{messages}}}',
  responseTextPath: '$.choices[0].message.content',
  timeoutMs: 30000, retries: 1, retryOnStatuses: [429, 502, 503, 504],
};

export function AgentWizard({ initial, onClose }: { initial: Partial<TargetAgent>; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initial.name ?? '');
  const [http, setHttp] = useState(initial.httpConfig ?? DEFAULT_HTTP);
  const [auth, setAuth] = useState(initial.authConfig ?? { type: 'none' as const });
  const [smokeResult, setSmokeResult] = useState<any>(null);
  const [tokenOk, setTokenOk] = useState<boolean | null>(null);

  async function testToken() {
    const r = await ipc.agents.testToken(auth);
    setTokenOk(r.ok);
    if (!r.ok) alert('Token fetch failed: ' + r.error);
  }
  async function smokeTest() {
    const r = await ipc.agents.smokeTest(http, auth);
    setSmokeResult(r);
  }
  async function save() {
    if (initial.id) await ipc.agents.update(initial.id, { name, httpConfig: http, authConfig: auth });
    else await ipc.agents.create({ name, httpConfig: http, authConfig: auth });
    onClose();
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
      <div style={{ background: 'var(--bg-2)', padding: 24, borderRadius: 8, width: 780, maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--border)' }}>
        <h2>{initial.id ? 'Edit' : 'New'} agent</h2>
        <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
          {['HTTP','Auth','Smoke','Map'].map((label, i) => (
            <button key={label} onClick={() => setStep(i)} style={{ background: step === i ? 'var(--accent)' : 'var(--bg-3)', color: step === i ? '#000' : 'var(--fg)' }}>{i + 1}. {label}</button>
          ))}
        </div>

        {step === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label>Name<input value={name} onChange={e => setName(e.target.value)} /></label>
            <label>URL<input value={http.url} onChange={e => setHttp({ ...http, url: e.target.value })} /></label>
            <label>Method<select value={http.method} onChange={e => setHttp({ ...http, method: e.target.value as any })}>
              <option>POST</option><option>GET</option></select></label>
            <label>Session mode<select value={http.sessionMode} onChange={e => setHttp({ ...http, sessionMode: e.target.value as any })}>
              <option value="full_history">full_history</option><option value="session_id">session_id</option><option value="stateless">stateless</option></select></label>
            <label>Body template<textarea value={http.bodyTemplate} onChange={e => setHttp({ ...http, bodyTemplate: e.target.value })} rows={6} style={{ fontFamily: 'monospace' }} /></label>
            <label>Headers (JSON)
              <textarea value={JSON.stringify(http.headers, null, 2)}
                onChange={e => { try { setHttp({ ...http, headers: JSON.parse(e.target.value) }); } catch {} }}
                rows={4} style={{ fontFamily: 'monospace' }} />
            </label>
            <label>Response text path (JSONPath)<input value={http.responseTextPath} onChange={e => setHttp({ ...http, responseTextPath: e.target.value })} placeholder="$.content[0].text" /></label>
          </div>
        )}

        {step === 1 && (
          <div>
            <AuthForm value={auth} onChange={setAuth} />
            {auth.type.startsWith('oauth2') && (
              <button onClick={testToken} style={{ marginTop: 8 }}>Test fetch token</button>
            )}
            {tokenOk === true && <div style={{ color: 'var(--good)', marginTop: 6 }}>✓ Token fetched</div>}
          </div>
        )}

        {step === 2 && (
          <div>
            <button onClick={smokeTest}>Send "hello, this is a smoke test"</button>
            {smokeResult && (
              <pre style={{ background: 'var(--bg-3)', padding: 8, borderRadius: 4, fontSize: 12, marginTop: 8, maxHeight: 280, overflow: 'auto' }}>
                {JSON.stringify(smokeResult, null, 2)}
              </pre>
            )}
          </div>
        )}

        {step === 3 && smokeResult?.ok && (
          <div>
            <p>Click a value in the response to set its JSONPath:</p>
            <JsonPathPicker json={smokeResult.value.response} onPick={p => setHttp({ ...http, responseTextPath: p })} />
            <div style={{ marginTop: 8 }}>Response path: <code>{http.responseTextPath}</code></div>
            {smokeResult.value.extracted != null && <div style={{ color: 'var(--good)', marginTop: 6 }}>Extracted with current path: "{String(smokeResult.value.extracted).slice(0, 120)}"</div>}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button onClick={save} disabled={!name || !http.url}>Save</button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
