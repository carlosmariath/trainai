import { useState } from 'react';
import { ipc } from '../../ipc/client';
import { AuthForm } from './AuthForm';
import { JsonPathPicker } from './JsonPathPicker';
import type { TargetAgent } from '../../../shared/types';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Field, Input, Textarea, Button, Badge, ScrollArea,
  Select, SelectTrigger, SelectContent, SelectItem, SelectValue,
  toast,
} from '@renderer/components/ui';

const DEFAULT_HTTP = {
  url: '', method: 'POST' as const, headers: {} as Record<string, string>,
  sessionMode: 'full_history' as const,
  bodyTemplate: '{"messages": {{messages}}}',
  responseTextPath: '$.choices[0].message.content',
  timeoutMs: 30000, retries: 1, retryOnStatuses: [429, 502, 503, 504],
};

export function AgentWizard({ initial, onClose }: { initial: Partial<TargetAgent>; onClose: () => void }) {
  const [step, setStep] = useState('http');
  const [name, setName] = useState(initial.name ?? '');
  const [http, setHttp] = useState(initial.httpConfig ?? DEFAULT_HTTP);
  const [auth, setAuth] = useState(initial.authConfig ?? { type: 'none' as const });
  const [smokeResult, setSmokeResult] = useState<any>(null);
  const [tokenOk, setTokenOk] = useState<boolean | null>(null);
  const [testingToken, setTestingToken] = useState(false);
  const [smoking, setSmoking] = useState(false);
  const [saving, setSaving] = useState(false);

  async function testToken() {
    setTestingToken(true);
    try {
      const r = await ipc.agents.testToken(auth);
      setTokenOk(r.ok);
      if (!r.ok) toast.error('Token fetch failed: ' + r.error);
      else toast.success('Token fetched');
    } finally {
      setTestingToken(false);
    }
  }
  async function smokeTest() {
    setSmoking(true);
    try {
      const r = await ipc.agents.smokeTest(http, auth);
      setSmokeResult(r);
      if (r?.ok) toast.success('Smoke test passed');
      else toast.error('Smoke test failed');
    } finally {
      setSmoking(false);
    }
  }
  async function save() {
    setSaving(true);
    try {
      if (initial.id) await ipc.agents.update(initial.id, { name, httpConfig: http, authConfig: auth });
      else await ipc.agents.create({ name, httpConfig: http, authConfig: auth });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-[780px]">
        <DialogHeader>
          <DialogTitle>{initial.id ? 'Edit' : 'New'} agent</DialogTitle>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Tabs value={step} onValueChange={setStep}>
            <TabsList>
              <TabsTrigger value="http">1 HTTP</TabsTrigger>
              <TabsTrigger value="auth">2 Auth</TabsTrigger>
              <TabsTrigger value="smoke">3 Smoke</TabsTrigger>
              <TabsTrigger value="map">4 Map</TabsTrigger>
            </TabsList>

            <TabsContent value="http" className="mt-4 flex flex-col gap-3">
              <Field label="Name">
                <Input value={name} onChange={e => setName(e.target.value)} />
              </Field>
              <Field label="URL">
                <Input value={http.url} onChange={e => setHttp({ ...http, url: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Method">
                  <Select value={http.method} onValueChange={v => setHttp({ ...http, method: v as any })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="POST">POST</SelectItem>
                      <SelectItem value="GET">GET</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Session mode">
                  <Select value={http.sessionMode} onValueChange={v => setHttp({ ...http, sessionMode: v as any })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="full_history">full_history</SelectItem>
                      <SelectItem value="session_id">session_id</SelectItem>
                      <SelectItem value="stateless">stateless</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field label="Body template">
                <Textarea mono rows={6} value={http.bodyTemplate} onChange={e => setHttp({ ...http, bodyTemplate: e.target.value })} />
              </Field>
              <Field label="Headers (JSON)">
                <Textarea
                  mono rows={4}
                  value={JSON.stringify(http.headers, null, 2)}
                  onChange={e => { try { setHttp({ ...http, headers: JSON.parse(e.target.value) }); } catch {} }}
                />
              </Field>
              <Field label="Response text path (JSONPath)">
                <Input value={http.responseTextPath} onChange={e => setHttp({ ...http, responseTextPath: e.target.value })} placeholder="$.content[0].text" />
              </Field>
            </TabsContent>

            <TabsContent value="auth" className="mt-4 flex flex-col gap-3">
              <AuthForm value={auth} onChange={setAuth} />
              {auth.type.startsWith('oauth2') && (
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" loading={testingToken} onClick={testToken}>Test fetch token</Button>
                  {tokenOk === true && <Badge variant="pass">Token fetched</Badge>}
                </div>
              )}
            </TabsContent>

            <TabsContent value="smoke" className="mt-4 flex flex-col gap-3">
              <div>
                <Button size="sm" variant="secondary" loading={smoking} onClick={smokeTest}>Send smoke test</Button>
              </div>
              {smokeResult && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-xs text-fg-muted">
                    <Badge variant={smokeResult.ok ? 'pass' : 'fail'}>{smokeResult.ok ? 'pass' : 'fail'}</Badge>
                    {smokeResult.ok && (
                      <>
                        <span>status {smokeResult.value.status}</span>
                        <span>{smokeResult.value.latencyMs}ms</span>
                      </>
                    )}
                  </div>
                  {smokeResult.ok ? (
                    <ScrollArea className="max-h-[280px] rounded-md border border-border bg-surface-2">
                      <pre className="p-2.5 font-mono text-xs text-fg">{JSON.stringify(smokeResult.value.response, null, 2)}</pre>
                    </ScrollArea>
                  ) : (
                    <div className="text-xs text-fail">{String(smokeResult.error)}</div>
                  )}
                </div>
              )}
            </TabsContent>

            <TabsContent value="map" className="mt-4 flex flex-col gap-3">
              {smokeResult?.ok ? (
                <>
                  <p className="text-xs text-fg-muted">Click a value in the response to set its JSONPath:</p>
                  <JsonPathPicker json={smokeResult.value.response} onPick={p => setHttp({ ...http, responseTextPath: p })} />
                  <div className="text-xs text-fg-muted">
                    Response path: <code className="font-mono text-fg">{http.responseTextPath}</code>
                  </div>
                  {smokeResult.value.extracted != null && (
                    <div className="text-xs text-pass">
                      Extracted with current path: "{String(smokeResult.value.extracted).slice(0, 120)}"
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-fg-muted">Run the smoke test first to map the response path.</p>
              )}
            </TabsContent>
          </Tabs>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={saving} disabled={!name || !http.url}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
