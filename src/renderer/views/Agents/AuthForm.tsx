import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import type { AuthConfig } from '../../../engine/auth/types';

const TYPES: AuthConfig['type'][] = ['none','bearer','basic','api_key','oauth2_client_credentials','oauth2_password','custom_header'];

export function AuthForm({ value, onChange }: { value: AuthConfig; onChange: (v: AuthConfig) => void }) {
  const [secrets, setSecrets] = useState<string[]>([]);
  useEffect(() => { void ipc.secrets.list().then(setSecrets); }, []);

  function setType(t: AuthConfig['type']) {
    const defaults: Record<typeof t, AuthConfig> = {
      none: { type: 'none' },
      bearer: { type: 'bearer', token_secret_ref: '' },
      basic: { type: 'basic', username: '', password_secret_ref: '' },
      api_key: { type: 'api_key', placement: 'header', name: '', value_secret_ref: '' },
      oauth2_client_credentials: { type: 'oauth2_client_credentials', token_url: '', client_id: '', client_secret_secret_ref: '', send_as: 'basic_header' },
      oauth2_password: { type: 'oauth2_password', token_url: '', client_id: '', username: '', password_secret_ref: '' },
      custom_header: { type: 'custom_header', header_name: '', value_template: '' },
    } as any;
    onChange(defaults[t]);
  }

  const update = <K extends keyof AuthConfig>(patch: Partial<AuthConfig>) => onChange({ ...value, ...patch } as AuthConfig);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <label>Type
        <select value={value.type} onChange={e => setType(e.target.value as any)}>
          {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </label>
      {value.type === 'bearer' && (
        <label>Token secret
          <select value={value.token_secret_ref} onChange={e => update({ token_secret_ref: e.target.value } as any)}>
            <option value="">— select —</option>{secrets.map(s => <option key={s}>{s}</option>)}
          </select>
        </label>
      )}
      {value.type === 'basic' && (
        <>
          <label>Username<input value={value.username} onChange={e => update({ username: e.target.value } as any)} /></label>
          <label>Password secret<select value={value.password_secret_ref} onChange={e => update({ password_secret_ref: e.target.value } as any)}>
            <option value="">— select —</option>{secrets.map(s => <option key={s}>{s}</option>)}
          </select></label>
        </>
      )}
      {value.type === 'api_key' && (
        <>
          <label>Placement<select value={value.placement} onChange={e => update({ placement: e.target.value as any } as any)}>
            <option value="header">header</option><option value="query">query</option>
          </select></label>
          <label>Name<input value={value.name} onChange={e => update({ name: e.target.value } as any)} /></label>
          <label>Value secret<select value={value.value_secret_ref} onChange={e => update({ value_secret_ref: e.target.value } as any)}>
            <option value="">— select —</option>{secrets.map(s => <option key={s}>{s}</option>)}
          </select></label>
        </>
      )}
      {value.type === 'oauth2_client_credentials' && (
        <>
          <label>Token URL<input value={value.token_url} onChange={e => update({ token_url: e.target.value } as any)} /></label>
          <label>Client ID<input value={value.client_id} onChange={e => update({ client_id: e.target.value } as any)} /></label>
          <label>Client secret<select value={value.client_secret_secret_ref} onChange={e => update({ client_secret_secret_ref: e.target.value } as any)}>
            <option value="">— select —</option>{secrets.map(s => <option key={s}>{s}</option>)}
          </select></label>
          <label>Scope<input value={value.scope ?? ''} onChange={e => update({ scope: e.target.value } as any)} /></label>
          <label>Send as<select value={value.send_as} onChange={e => update({ send_as: e.target.value as any } as any)}>
            <option value="basic_header">basic header</option><option value="body_form">body form</option>
          </select></label>
        </>
      )}
      {value.type === 'oauth2_password' && (
        <>
          <label>Token URL<input value={value.token_url} onChange={e => update({ token_url: e.target.value } as any)} /></label>
          <label>Client ID<input value={value.client_id} onChange={e => update({ client_id: e.target.value } as any)} /></label>
          <label>Username<input value={value.username} onChange={e => update({ username: e.target.value } as any)} /></label>
          <label>Password secret<select value={value.password_secret_ref} onChange={e => update({ password_secret_ref: e.target.value } as any)}>
            <option value="">— select —</option>{secrets.map(s => <option key={s}>{s}</option>)}
          </select></label>
          <label>Client secret (optional)<select value={value.client_secret_secret_ref ?? ''} onChange={e => update({ client_secret_secret_ref: e.target.value || undefined } as any)}>
            <option value="">— none —</option>{secrets.map(s => <option key={s}>{s}</option>)}
          </select></label>
          <label>Scope (optional)<input value={value.scope ?? ''} onChange={e => update({ scope: e.target.value || undefined } as any)} /></label>
        </>
      )}
      {value.type === 'custom_header' && (
        <>
          <label>Header name<input value={value.header_name} onChange={e => update({ header_name: e.target.value } as any)} /></label>
          <label>Value template (supports {'{{secret:label}}'})<input value={value.value_template} onChange={e => update({ value_template: e.target.value } as any)} /></label>
        </>
      )}
    </div>
  );
}
