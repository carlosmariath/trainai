import { type ReactElement, useState } from 'react';
import { Badge } from '@renderer/components/ui';

export function JsonPathPicker({ json, onPick }: { json: unknown; onPick: (path: string) => void }) {
  const [path, setPath] = useState('$');

  function render(value: unknown, p: string, depth = 0): ReactElement {
    if (value == null) return <span className="text-fg-faint">null</span>;
    if (typeof value !== 'object') {
      return (
        <span
          className="cursor-pointer text-pass hover:underline"
          onClick={() => { setPath(p); onPick(p); }}
        >
          {JSON.stringify(value)}
        </span>
      );
    }
    const entries = Array.isArray(value)
      ? value.map((v, i) => [i, v] as const)
      : Object.entries(value as Record<string, unknown>);
    return (
      <div style={{ marginLeft: depth * 12 }}>
        {entries.map(([k, v]) => {
          const childPath = Array.isArray(value) ? `${p}[${k}]` : `${p}.${k}`;
          return (
            <div key={String(k)}>
              <span className="text-fg-muted">{String(k)}:</span> {render(v, childPath, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-xs text-fg-muted">
        Selected
        <Badge className="font-mono">{path}</Badge>
      </div>
      <div className="max-h-[240px] overflow-auto rounded-md bg-surface-2 p-2.5 font-mono text-xs">
        {render(json, '$')}
      </div>
    </div>
  );
}
