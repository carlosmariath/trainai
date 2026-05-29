import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { cn } from '@renderer/lib/utils';
import { ipc } from '../../ipc/client';
import type { TestCase, TargetAgent, ConnectorConfig } from '../../../shared/types';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter,
  Field, Input, Button,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  ScrollArea, toast,
} from '@renderer/components/ui';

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
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    Promise.all([ipc.agents.list(), ipc.cases.list(), ipc.connectors.list()]).then(([a, c, cn]) => {
      setAgents(a); setCases(c); setConns(cn);
    });
    ipc.settings.get('language').then(v => { if (v === 'en' || v === 'pt') setLanguage(v); });
  }, []);

  function toggle(id: string, checked: boolean) {
    setPicked(prev => {
      const next = new Set(prev);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  }

  async function start() {
    setStarting(true);
    try {
      const { id } = await ipc.runs.create({
        name, targetAgentId: targetId, caseIds: [...picked],
        personaConnectorId: pId, personaModel: pModel,
        judgeConnectorId: jId, judgeModel: jModel,
        concurrency: 3, language,
      });
      await ipc.runs.start(id);
      onStarted(id);
    } catch (e) {
      toast.error('Failed to start run: ' + String(e));
      setStarting(false);
    }
  }

  const canStart = !!targetId && !!pId && !!jId && picked.size > 0 && !starting;

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-[720px]">
        <DialogHeader>
          <DialogTitle>New run</DialogTitle>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Field label="Name">
            <Input value={name} onChange={e => setName(e.target.value)} />
          </Field>

          <Field label="Target agent">
            <Select value={targetId} onValueChange={setTargetId}>
              <SelectTrigger>
                <SelectValue placeholder="Select an agent" />
              </SelectTrigger>
              <SelectContent>
                {agents.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface/40 p-3">
              <span className="text-[11px] font-medium uppercase tracking-wide text-fg-faint">Persona</span>
              <Field label="Connector">
                <Select value={pId} onValueChange={setPid}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select connector" />
                  </SelectTrigger>
                  <SelectContent>
                    {conns.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Model">
                <Input className="font-mono" placeholder="model" value={pModel} onChange={e => setPModel(e.target.value)} />
              </Field>
            </div>

            <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface/40 p-3">
              <span className="text-[11px] font-medium uppercase tracking-wide text-fg-faint">Judge</span>
              <Field label="Connector">
                <Select value={jId} onValueChange={setJid}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select connector" />
                  </SelectTrigger>
                  <SelectContent>
                    {conns.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Model">
                <Input className="font-mono" placeholder="model" value={jModel} onChange={e => setJModel(e.target.value)} />
              </Field>
            </div>
          </div>

          <Field label="Idioma">
            <Select value={language} onValueChange={(v) => setLanguage(v as 'pt' | 'en')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pt">Português</SelectItem>
                <SelectItem value="en">English</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-fg-muted">Cases</span>
              <span className="text-xs text-fg-faint">{picked.size} selecionado{picked.size === 1 ? '' : 's'}</span>
            </div>
            {cases.length === 0 ? (
              <div className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-fg-muted">
                Nenhum caso disponível.
              </div>
            ) : (
              <ScrollArea className="max-h-52 rounded-md border border-border">
                <div className="flex flex-col">
                  {cases.map(c => {
                    const checked = picked.has(c.id);
                    return (
                      <label
                        key={c.id}
                        className="flex cursor-pointer items-center gap-2.5 border-b border-border px-3 py-2 text-sm text-fg last:border-0 hover:bg-surface-2"
                      >
                        <span
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors duration-150',
                            checked ? 'border-accent bg-accent text-white' : 'border-border bg-surface',
                          )}
                        >
                          {checked && (
                            <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2}>
                              <path d="M2.5 6.5l2.5 2.5 4.5-5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </span>
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={checked}
                          onChange={e => toggle(c.id, e.target.checked)}
                        />
                        <span className="truncate">{c.title}</span>
                      </label>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={start} disabled={!canStart} loading={starting}>
            {!starting && <Play size={16} />}
            Start
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
