import { useState } from 'react';
import { ipc } from '../../ipc/client';
import { ParsePreview } from './ParsePreview';

type ParsedResult = { turns: { speaker: string; text: string; confidence?: number }[]; strategy: string; warnings: string[]; detectedFormat: string };

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [raw, setRaw] = useState('');
  const [parsed, setParsed] = useState<ParsedResult | null>(null);
  const [title, setTitle] = useState('');
  const [parsing, setParsing] = useState(false);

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
      else alert('Parse failed: ' + JSON.stringify(res.error));
    } finally { setParsing(false); }
  }

  async function save() {
    if (!parsed) return;
    await ipc.conversations.import({
      title: title || 'Untitled',
      sourceFormat: mode,
      parsedTurns: parsed.turns,
      parseStrategy: parsed.strategy,
      parseWarnings: parsed.warnings,
    });
    onClose();
  }

  return (
    <div style={overlay}>
      <div style={panel}>
        <h2>Import conversation</h2>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <button onClick={() => setMode('file')} style={mode === 'file' ? activeBtn : {}}>File</button>
          <button onClick={() => setMode('paste')} style={mode === 'paste' ? activeBtn : {}}>Paste</button>
        </div>
        <input placeholder="Title" value={title} onChange={e => setTitle(e.target.value)} style={{ width: '100%', marginBottom: 12 }} />
        {mode === 'file' ? (
          <input type="file" accept=".csv,.json,.jsonl,.txt,.md" onChange={handleFile} />
        ) : (
          <textarea value={raw} onChange={e => setRaw(e.target.value)} rows={10} style={{ width: '100%' }} />
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button onClick={doParse} disabled={!raw || parsing}>{parsing ? 'Parsing…' : 'Parse'}</button>
          <button onClick={onClose}>Cancel</button>
        </div>
        {parsed && (
          <>
            <ParsePreview parsed={parsed} onUpdate={setParsed} />
            <button onClick={save} style={{ marginTop: 12 }}>Save conversation</button>
          </>
        )}
      </div>
    </div>
  );
}

const overlay: React.CSSProperties = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 };
const panel: React.CSSProperties = { background: 'var(--bg-2)', padding: 24, borderRadius: 8, width: 720, maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--border)' };
const activeBtn: React.CSSProperties = { background: 'var(--accent)', color: '#000' };
