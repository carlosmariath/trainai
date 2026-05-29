import { useEffect, useState } from 'react';
import { Plug, Trash2 } from 'lucide-react';
import { ipc } from '../../ipc/client';
import { SchemaForm } from './SchemaForm';
import type { ConnectorConfig } from '../../../shared/types';
import {
  Button,
  Input,
  Field,
  Card,
  CardRow,
  Badge,
  ScrollArea,
  toast,
} from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/PageHeader';
import { EmptyState } from '@renderer/components/EmptyState';

export function ConnectorsView() {
  const [plugins, setPlugins] = useState<{ id: string; displayName: string; settingsSchema: any }[]>([]);
  const [configs, setConfigs] = useState<ConnectorConfig[]>([]);
  const [creating, setCreating] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [settings, setSettings] = useState<any>({});
  const [validation, setValidation] = useState<any>(null);
  const [validating, setValidating] = useState(false);
  const [saving, setSaving] = useState(false);

  async function refresh() {
    setPlugins(await ipc.connectors.plugins());
    setConfigs(await ipc.connectors.list());
  }
  useEffect(() => { void refresh(); }, []);

  function resetForm() {
    setCreating(null);
    setName('');
    setSettings({});
    setValidation(null);
  }

  async function save() {
    if (!creating) return;
    setSaving(true);
    try {
      await ipc.connectors.create({ type: creating, name, settings, secretRefs: {} });
      toast.success('Connector saved');
      resetForm();
      void refresh();
    } catch (e) {
      toast.error('Save failed: ' + String(e));
    } finally {
      setSaving(false);
    }
  }

  async function validate() {
    if (!creating) return;
    setValidating(true);
    try {
      setValidation(await ipc.connectors.validate(creating, settings));
    } catch (e) {
      toast.error('Validation failed: ' + String(e));
    } finally {
      setValidating(false);
    }
  }

  async function remove(id: string) {
    try {
      await ipc.connectors.delete(id);
      toast.success('Connector deleted');
      void refresh();
    } catch (e) {
      toast.error('Delete failed: ' + String(e));
    }
  }

  const activePlugin = plugins.find(p => p.id === creating);

  return (
    <div>
      <PageHeader
        title="Connectors"
        description="Conexões LLM para persona, juiz e extrator"
      />

      <div className="flex flex-col gap-6">
        <section>
          <div className="mb-2 flex items-center gap-2">
            <h2 className="text-sm font-medium text-fg">Configured</h2>
            <span className="text-xs text-fg-faint">{configs.length}</span>
          </div>
          {configs.length === 0 ? (
            <EmptyState
              icon={Plug}
              title="Nenhum connector configurado"
              description="Adicione uma conexão LLM abaixo para começar."
            />
          ) : (
            <Card>
              {configs.map(c => (
                <CardRow key={c.id}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="truncate text-sm font-medium text-fg">{c.name}</span>
                    <Badge className="font-mono">{c.type}</Badge>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={() => remove(c.id)}
                  >
                    <Trash2 size={14} />
                  </Button>
                </CardRow>
              ))}
            </Card>
          )}
        </section>

        <section>
          <div className="mb-2 flex items-center gap-2">
            <h2 className="text-sm font-medium text-fg">+ New</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {plugins.map(p => (
              <Button
                key={p.id}
                size="sm"
                variant={creating === p.id ? 'default' : 'secondary'}
                onClick={() => { setCreating(p.id); setValidation(null); }}
              >
                {p.displayName}
              </Button>
            ))}
          </div>

          {activePlugin && (
            <Card className="mt-3 p-4">
              <div className="flex flex-col gap-3.5">
                <Field label="Name">
                  <Input value={name} onChange={e => setName(e.target.value)} placeholder="My connector" />
                </Field>

                <SchemaForm schema={activePlugin.settingsSchema} value={settings} onChange={setSettings} />

                <div className="flex items-center gap-2 border-t border-border pt-3.5">
                  <Button size="sm" variant="secondary" loading={validating} onClick={validate}>Validate</Button>
                  <Button size="sm" onClick={save} loading={saving} disabled={!name}>Save</Button>
                  <Button size="sm" variant="ghost" onClick={resetForm}>Cancel</Button>
                </div>

                {validation && (
                  <div className="flex flex-col gap-2">
                    {validation.ok ? (
                      <Badge variant="pass" className="w-fit">Valid</Badge>
                    ) : (
                      <Badge variant="fail" className="w-fit">Invalid</Badge>
                    )}
                    <ScrollArea className="max-h-52 rounded-md border border-border bg-surface-2">
                      <pre className="whitespace-pre-wrap break-words p-3 font-mono text-xs text-fg-muted">
                        {validation.ok
                          ? (typeof validation.value === 'string'
                              ? validation.value
                              : JSON.stringify(validation.value, null, 2))
                          : JSON.stringify(validation, null, 2)}
                      </pre>
                    </ScrollArea>
                  </div>
                )}
              </div>
            </Card>
          )}
        </section>
      </div>
    </div>
  );
}
