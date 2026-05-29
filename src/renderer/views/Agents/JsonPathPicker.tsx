import { type ReactElement, useState } from 'react';
export function JsonPathPicker({ json, onPick }: { json: unknown; onPick: (path: string) => void }) {
  const [path, setPath] = useState('$');
  function render(value: unknown, p: string, depth = 0): ReactElement {
    if (value == null) return <span style={{ color: 'var(--fg-2)' }}>null</span>;
    if (typeof value !== 'object') return (
      <span style={{ cursor: 'pointer', color: 'var(--good)' }} onClick={() => { setPath(p); onPick(p); }}>{JSON.stringify(value)}</span>
    );
    const entries = Array.isArray(value) ? value.map((v, i) => [i, v] as const) : Object.entries(value as Record<string, unknown>);
    return (
      <div style={{ marginLeft: depth * 12 }}>
        {entries.map(([k, v]) => {
          const childPath = Array.isArray(value) ? `${p}[${k}]` : `${p}.${k}`;
          return (
            <div key={String(k)}>
              <span style={{ color: 'var(--fg-2)' }}>{String(k)}:</span> {render(v, childPath, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <div>
      <div style={{ marginBottom: 4 }}>Selected: <code>{path}</code></div>
      <div style={{ background: 'var(--bg-3)', padding: 8, borderRadius: 4, maxHeight: 220, overflow: 'auto', fontFamily: 'monospace', fontSize: 12 }}>
        {render(json, '$')}
      </div>
    </div>
  );
}
