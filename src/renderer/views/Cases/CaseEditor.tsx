import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { cn } from '@renderer/lib/utils';
import type { TestCase, SuccessCriterion } from '../../../shared/types';
import { ipc } from '../../ipc/client';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogFooter,
  Field, Input, Textarea, Label, Button,
} from '@renderer/components/ui';

export function CaseEditor({ testCase, onClose }: { testCase: TestCase; onClose: () => void }) {
  const [draft, setDraft] = useState(testCase);
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try {
      await ipc.cases.update(testCase.id, {
        title: draft.title, intent: draft.intent,
        personaSystemPrompt: draft.personaSystemPrompt,
        successCriteria: draft.successCriteria,
        maxTurns: draft.maxTurns,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }
  function addCriterion() {
    setDraft({ ...draft, successCriteria: [...draft.successCriteria, { id: `c${draft.successCriteria.length + 1}`, description: '', required: true }] });
  }
  function updateCriterion(i: number, patch: Partial<SuccessCriterion>) {
    const next = draft.successCriteria.map((c, idx) => idx === i ? { ...c, ...patch } : c);
    setDraft({ ...draft, successCriteria: next });
  }
  function removeCriterion(i: number) {
    setDraft({ ...draft, successCriteria: draft.successCriteria.filter((_, idx) => idx !== i) });
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-[720px]">
        <DialogHeader>
          <DialogTitle>Edit case</DialogTitle>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Field label="Title">
            <Input value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} />
          </Field>
          <Field label="Intent">
            <Textarea rows={2} value={draft.intent} onChange={e => setDraft({ ...draft, intent: e.target.value })} />
          </Field>
          <Field label="Persona system prompt">
            <Textarea mono rows={8} value={draft.personaSystemPrompt} onChange={e => setDraft({ ...draft, personaSystemPrompt: e.target.value })} />
          </Field>
          <Field label="Max turns" className="w-32">
            <Input type="number" min={2} max={40} value={draft.maxTurns} onChange={e => setDraft({ ...draft, maxTurns: Number(e.target.value) })} />
          </Field>

          <div className="flex flex-col gap-2">
            <Label>Success criteria</Label>
            {draft.successCriteria.map((c, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  className="w-16 font-mono text-xs"
                  value={c.id}
                  onChange={e => updateCriterion(i, { id: e.target.value })}
                />
                <Input
                  className="flex-1"
                  placeholder="Description"
                  value={c.description}
                  onChange={e => updateCriterion(i, { description: e.target.value })}
                />
                <Button
                  type="button"
                  size="sm"
                  variant={c.required ? 'secondary' : 'ghost'}
                  className={cn('shrink-0', c.required && 'text-fg')}
                  onClick={() => updateCriterion(i, { required: !c.required })}
                >
                  {c.required ? 'Required' : 'Optional'}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0"
                  onClick={() => removeCriterion(i)}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            ))}
            <div>
              <Button type="button" size="sm" variant="secondary" onClick={addCriterion}>
                <Plus size={14} />
                Add criterion
              </Button>
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={saving}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
