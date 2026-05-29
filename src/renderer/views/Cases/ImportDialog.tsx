import { useState } from 'react';
import { cn } from '@renderer/lib/utils';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter,
  Field, Input, Textarea, Button, toast,
} from '@renderer/components/ui';
import { ipc } from '../../ipc/client';
import { ParsePreview } from './ParsePreview';

type ParsedResult = { turns: { speaker: string; text: string; confidence?: number }[]; strategy: string; warnings: string[]; detectedFormat: string };

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [raw, setRaw] = useState('');
  const [parsed, setParsed] = useState<ParsedResult | null>(null);
  const [title, setTitle] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    const text = await f.text();
    setRaw(text); setTitle(f.name);
  }

  async function doParse() {
    setParsing(true);
    try {
      const res = await window.api.invoke<{ ok: boolean; value?: ParsedResult; error?: unknown }>('conversation:parse', { raw });
      if (res.ok && res.value) setParsed(res.value);
      else toast.error('Parse failed: ' + JSON.stringify(res.error));
    } finally { setParsing(false); }
  }

  async function save() {
    if (!parsed) return;
    setSaving(true);
    try {
      await ipc.conversations.import({
        title: title || 'Untitled',
        sourceFormat: mode,
        parsedTurns: parsed.turns,
        parseStrategy: parsed.strategy,
        parseWarnings: parsed.warnings,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-[720px]">
        <DialogHeader>
          <DialogTitle>Import conversation</DialogTitle>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <div className="inline-flex w-fit gap-1 rounded-lg bg-surface p-1">
            {(['file', 'paste'] as const).map(m => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  'inline-flex h-7 items-center justify-center rounded-md px-3 text-xs font-medium capitalize transition-colors duration-150',
                  mode === m ? 'bg-elevated text-fg' : 'text-fg-muted hover:text-fg',
                )}
              >
                {m}
              </button>
            ))}
          </div>

          <Field label="Title">
            <Input placeholder="Untitled" value={title} onChange={e => setTitle(e.target.value)} />
          </Field>

          {mode === 'file' ? (
            <Field label="File">
              <input
                type="file"
                accept=".csv,.json,.jsonl,.txt,.md"
                onChange={handleFile}
                className="block w-full text-sm text-fg-muted file:mr-3 file:rounded-md file:border file:border-border file:bg-surface-2 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-fg hover:file:bg-elevated"
              />
            </Field>
          ) : (
            <Field label="Raw transcript">
              <Textarea mono rows={10} value={raw} onChange={e => setRaw(e.target.value)} />
            </Field>
          )}

          <div>
            <Button onClick={doParse} disabled={!raw} loading={parsing} variant="secondary">
              Parse
            </Button>
          </div>

          {parsed && <ParsePreview parsed={parsed} onUpdate={setParsed} />}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          {parsed && <Button onClick={save} loading={saving}>Save conversation</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
