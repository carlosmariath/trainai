export function SchemaForm({ schema, value, onChange }: { schema: any; value: any; onChange: (v: any) => void }) {
  if (schema?.type !== 'object' || !schema.properties) return <em>Unsupported schema</em>;
  const props = schema.properties as Record<string, any>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {Object.entries(props).map((entry) => {
        const [k, prop] = entry as [string, any];
        const t = prop.type;
        const v = value?.[k] ?? '';
        const update = (next: any) => onChange({ ...value, [k]: next });
        if (prop.enum) return (
          <label key={k}>{prop.title ?? k}
            <select value={v} onChange={e => update(e.target.value)}>
              {!prop.default && <option value="">—</option>}
              {(prop.enum as string[]).map((e: string) => <option key={e} value={e}>{e}</option>)}
            </select>
          </label>
        );
        if (t === 'string') return <label key={k}>{prop.title ?? k}<input value={v} onChange={e => update(e.target.value)} /></label>;
        if (t === 'integer' || t === 'number') return <label key={k}>{prop.title ?? k}<input type="number" value={v} onChange={e => update(Number(e.target.value))} /></label>;
        if (t === 'boolean') return <label key={k}><input type="checkbox" checked={!!v} onChange={e => update(e.target.checked)} /> {prop.title ?? k}</label>;
        if (t === 'object') return (
          <label key={k}>{prop.title ?? k} (JSON)
            <textarea value={JSON.stringify(v ?? {}, null, 2)} onChange={e => { try { update(JSON.parse(e.target.value)); } catch {} }} rows={4} style={{ fontFamily: 'monospace' }} />
          </label>
        );
        return null;
      })}
    </div>
  );
}
