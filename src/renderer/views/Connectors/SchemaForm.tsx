import {
  Field,
  Input,
  Textarea,
  Button,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@renderer/components/ui';
import { cn } from '@renderer/lib/utils';

export function SchemaForm({ schema, value, onChange }: { schema: any; value: any; onChange: (v: any) => void }) {
  if (schema?.type !== 'object' || !schema.properties) {
    return <p className="text-xs text-fg-faint">Unsupported schema</p>;
  }
  const props = schema.properties as Record<string, any>;
  return (
    <div className="flex flex-col gap-3.5">
      {Object.entries(props).map((entry) => {
        const [k, prop] = entry as [string, any];
        const t = prop.type;
        const label = prop.title ?? k;
        const v = value?.[k] ?? '';
        const update = (next: any) => onChange({ ...value, [k]: next });

        if (prop.enum) {
          return (
            <Field key={k} label={label}>
              <Select value={v || undefined} onValueChange={update}>
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  {(prop.enum as string[]).map((e: string) => (
                    <SelectItem key={e} value={e}>{e}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          );
        }

        if (t === 'string') {
          return (
            <Field key={k} label={label}>
              <Input value={v} onChange={e => update(e.target.value)} />
            </Field>
          );
        }

        if (t === 'integer' || t === 'number') {
          return (
            <Field key={k} label={label}>
              <Input type="number" value={v} onChange={e => update(Number(e.target.value))} />
            </Field>
          );
        }

        if (t === 'boolean') {
          const checked = !!v;
          return (
            <Field key={k} label={label}>
              <Button
                type="button"
                variant={checked ? 'default' : 'secondary'}
                size="sm"
                className="w-fit"
                onClick={() => update(!checked)}
              >
                <span
                  className={cn(
                    'inline-block h-2 w-2 rounded-full',
                    checked ? 'bg-white' : 'bg-fg-faint',
                  )}
                />
                {checked ? 'Enabled' : 'Disabled'}
              </Button>
            </Field>
          );
        }

        if (t === 'object') {
          return (
            <Field key={k} label={`${label} (JSON)`}>
              <Textarea
                mono
                rows={4}
                value={JSON.stringify(v ?? {}, null, 2)}
                onChange={e => { try { update(JSON.parse(e.target.value)); } catch {} }}
              />
            </Field>
          );
        }

        return null;
      })}
    </div>
  );
}
