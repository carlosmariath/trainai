import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import type { AuthConfig } from '../../../engine/auth/types';
import {
  Field, Input,
  Select, SelectTrigger, SelectContent, SelectItem, SelectValue,
} from '@renderer/components/ui';

const TYPES: AuthConfig['type'][] = ['none', 'bearer', 'basic', 'api_key', 'oauth2_client_credentials', 'oauth2_password', 'custom_header'];

function SecretSelect({ value, onValueChange, placeholder, secrets }: {
  value: string; onValueChange: (v: string) => void; placeholder: string; secrets: string[];
}) {
  return (
    <Select {...(value ? { value } : {})} onValueChange={onValueChange}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {secrets.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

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
    <div className="flex flex-col gap-3">
      <Field label="Type">
        <Select value={value.type} onValueChange={t => setType(t as AuthConfig['type'])}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
      </Field>

      {value.type === 'bearer' && (
        <Field label="Token secret">
          <SecretSelect value={value.token_secret_ref} onValueChange={v => update({ token_secret_ref: v } as any)} placeholder="— select —" secrets={secrets} />
        </Field>
      )}

      {value.type === 'basic' && (
        <>
          <Field label="Username">
            <Input value={value.username} onChange={e => update({ username: e.target.value } as any)} />
          </Field>
          <Field label="Password secret">
            <SecretSelect value={value.password_secret_ref} onValueChange={v => update({ password_secret_ref: v } as any)} placeholder="— select —" secrets={secrets} />
          </Field>
        </>
      )}

      {value.type === 'api_key' && (
        <>
          <Field label="Placement">
            <Select value={value.placement} onValueChange={v => update({ placement: v as any } as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="header">header</SelectItem>
                <SelectItem value="query">query</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Name">
            <Input value={value.name} onChange={e => update({ name: e.target.value } as any)} />
          </Field>
          <Field label="Value secret">
            <SecretSelect value={value.value_secret_ref} onValueChange={v => update({ value_secret_ref: v } as any)} placeholder="— select —" secrets={secrets} />
          </Field>
        </>
      )}

      {value.type === 'oauth2_client_credentials' && (
        <>
          <Field label="Token URL">
            <Input value={value.token_url} onChange={e => update({ token_url: e.target.value } as any)} />
          </Field>
          <Field label="Client ID">
            <Input value={value.client_id} onChange={e => update({ client_id: e.target.value } as any)} />
          </Field>
          <Field label="Client secret">
            <SecretSelect value={value.client_secret_secret_ref} onValueChange={v => update({ client_secret_secret_ref: v } as any)} placeholder="— select —" secrets={secrets} />
          </Field>
          <Field label="Scope">
            <Input value={value.scope ?? ''} onChange={e => update({ scope: e.target.value } as any)} />
          </Field>
          <Field label="Send as">
            <Select value={value.send_as} onValueChange={v => update({ send_as: v as any } as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="basic_header">basic header</SelectItem>
                <SelectItem value="body_form">body form</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </>
      )}

      {value.type === 'oauth2_password' && (
        <>
          <Field label="Token URL">
            <Input value={value.token_url} onChange={e => update({ token_url: e.target.value } as any)} />
          </Field>
          <Field label="Client ID">
            <Input value={value.client_id} onChange={e => update({ client_id: e.target.value } as any)} />
          </Field>
          <Field label="Username">
            <Input value={value.username} onChange={e => update({ username: e.target.value } as any)} />
          </Field>
          <Field label="Password secret">
            <SecretSelect value={value.password_secret_ref} onValueChange={v => update({ password_secret_ref: v } as any)} placeholder="— select —" secrets={secrets} />
          </Field>
          <Field label="Client secret (optional)">
            <SecretSelect value={value.client_secret_secret_ref ?? ''} onValueChange={v => update({ client_secret_secret_ref: v || undefined } as any)} placeholder="— none —" secrets={secrets} />
          </Field>
          <Field label="Scope (optional)">
            <Input value={value.scope ?? ''} onChange={e => update({ scope: e.target.value || undefined } as any)} />
          </Field>
        </>
      )}

      {value.type === 'custom_header' && (
        <>
          <Field label="Header name">
            <Input value={value.header_name} onChange={e => update({ header_name: e.target.value } as any)} />
          </Field>
          <Field label="Value template (supports {{secret:label}})">
            <Input value={value.value_template} onChange={e => update({ value_template: e.target.value } as any)} />
          </Field>
        </>
      )}
    </div>
  );
}
