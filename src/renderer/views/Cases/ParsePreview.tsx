type Parsed = { turns: { speaker: string; text: string; confidence?: number }[]; strategy: string; warnings: string[]; detectedFormat: string };
export function ParsePreview({ parsed, onUpdate }: { parsed: Parsed; onUpdate: (p: Parsed) => void }) {
  function flip(i: number) {
    const turns = parsed.turns.map((t, idx) => idx === i ? { ...t, speaker: t.speaker === 'agent' ? 'customer' : 'agent' } : t);
    onUpdate({ ...parsed, turns });
  }
  function setSpeaker(i: number, sp: string) {
    const turns = parsed.turns.map((t, idx) => idx === i ? { ...t, speaker: sp } : t);
    onUpdate({ ...parsed, turns });
  }

  return (
    <div style={{ marginTop: 16, border: '1px solid var(--border)', borderRadius: 6, padding: 12 }}>
      <div style={{ marginBottom: 8 }}>
        <strong>Detected:</strong> {parsed.detectedFormat} · {parsed.turns.length} turns
        {parsed.warnings.length > 0 && <span style={{ color: 'var(--warn)', marginLeft: 8 }}>⚠ {parsed.warnings.length} warnings</span>}
      </div>
      <div style={{ maxHeight: 280, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {parsed.turns.map((t, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 80px', gap: 8, alignItems: 'start' }}>
            <select value={t.speaker} onChange={e => setSpeaker(i, e.target.value)}>
              <option>customer</option><option>agent</option><option>system</option><option>unknown</option>
            </select>
            <div style={{ background: 'var(--bg-3)', padding: 6, borderRadius: 4 }}>{t.text}</div>
            <button onClick={() => flip(i)}>↔ flip</button>
          </div>
        ))}
      </div>
    </div>
  );
}
