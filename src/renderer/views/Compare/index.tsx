import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, GitCompare, Minus, XCircle } from 'lucide-react';
import { ipc } from '../../ipc/client';
import type { Run, CaseRun } from '../../../shared/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
} from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/PageHeader';
import { EmptyState } from '@renderer/components/EmptyState';
import { cn } from '@renderer/lib/utils';

function PassCell({ pass }: { pass: boolean | undefined }) {
  return pass ? (
    <CheckCircle2 size={16} className="text-pass" />
  ) : (
    <XCircle size={16} className="text-fail" />
  );
}

export function CompareView() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [aRuns, setARuns] = useState<CaseRun[]>([]);
  const [bRuns, setBRuns] = useState<CaseRun[]>([]);

  useEffect(() => { void ipc.runs.list().then(setRuns); }, []);
  useEffect(() => { if (a) void ipc.runs.caseRuns(a).then(setARuns); }, [a]);
  useEffect(() => { if (b) void ipc.runs.caseRuns(b).then(setBRuns); }, [b]);

  const aMap = new Map(aRuns.map(c => [c.caseId, c]));
  const bMap = new Map(bRuns.map(c => [c.caseId, c]));
  const common = [...aMap.keys()].filter(k => bMap.has(k));

  return (
    <div>
      <PageHeader title="Compare" description="Diff de duas execuções caso a caso" />

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Select value={a} onValueChange={setA}>
          <SelectTrigger>
            <SelectValue placeholder="Run A —" />
          </SelectTrigger>
          <SelectContent>
            {runs.map(r => (
              <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={b} onValueChange={setB}>
          <SelectTrigger>
            <SelectValue placeholder="Run B —" />
          </SelectTrigger>
          <SelectContent>
            {runs.map(r => (
              <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {common.length === 0 ? (
        <EmptyState
          icon={GitCompare}
          title="Nada para comparar"
          description="Selecione dois runs para comparar"
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <Table>
            <THead>
              <TR className="bg-surface-2">
                <TH>case</TH>
                <TH className="text-center">A pass</TH>
                <TH className="text-center">B pass</TH>
                <TH className="text-right">A score</TH>
                <TH className="text-right">B score</TH>
                <TH className="text-right">Δ</TH>
              </TR>
            </THead>
            <TBody>
              {common.map(cid => {
                const ar = aMap.get(cid)!;
                const br = bMap.get(cid)!;
                const d = (br.score ?? 0) - (ar.score ?? 0);
                const DeltaIcon = d > 0 ? ArrowUp : d < 0 ? ArrowDown : Minus;
                return (
                  <TR key={cid} className="last:border-0">
                    <TD className="font-mono text-xs text-fg-muted">{cid.slice(0, 8)}</TD>
                    <TD>
                      <div className="flex justify-center">
                        <PassCell pass={ar.overallPass} />
                      </div>
                    </TD>
                    <TD>
                      <div className="flex justify-center">
                        <PassCell pass={br.overallPass} />
                      </div>
                    </TD>
                    <TD className="text-right tabular-nums text-fg">{((ar.score ?? 0) * 100).toFixed(0)}%</TD>
                    <TD className="text-right tabular-nums text-fg">{((br.score ?? 0) * 100).toFixed(0)}%</TD>
                    <TD>
                      <div
                        className={cn(
                          'flex items-center justify-end gap-1 tabular-nums',
                          d > 0 ? 'text-pass' : d < 0 ? 'text-fail' : 'text-fg-muted',
                        )}
                      >
                        <DeltaIcon size={14} />
                        {(d * 100).toFixed(0)}%
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </div>
      )}
    </div>
  );
}
