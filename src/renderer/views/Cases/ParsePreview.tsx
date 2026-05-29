import { ArrowLeftRight } from 'lucide-react';
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Badge, Button, ScrollArea,
} from '@renderer/components/ui';

type Parsed = { turns: { speaker: string; text: string; confidence?: number }[]; strategy: string; warnings: string[]; detectedFormat: string };

const SPEAKERS = ['customer', 'agent', 'system', 'unknown'] as const;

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
    <div className="rounded-lg border border-border bg-surface/40">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs text-fg-muted">
        <span className="text-fg-faint">Detected</span>
        <span className="font-mono text-fg">{parsed.detectedFormat}</span>
        <span className="text-fg-faint">·</span>
        <span>{parsed.turns.length} turns</span>
        {parsed.warnings.length > 0 && (
          <Badge variant="warn" className="ml-auto">
            {parsed.warnings.length} warnings
          </Badge>
        )}
      </div>
      <ScrollArea className="max-h-[280px]">
        <div className="flex flex-col gap-2 p-3">
          {parsed.turns.map((t, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-2 w-5 shrink-0 text-right font-mono text-[11px] text-fg-faint">{i}</span>
              <Select value={t.speaker} onValueChange={(v) => setSpeaker(i, v)}>
                <SelectTrigger className="h-8 w-[120px] shrink-0 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SPEAKERS.map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex-1 rounded-md bg-surface-2 px-2.5 py-1.5 text-sm text-fg">{t.text}</div>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 shrink-0"
                title="Flip speaker"
                onClick={() => flip(i)}
              >
                <ArrowLeftRight size={14} />
              </Button>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
