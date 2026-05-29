import { useState } from 'react';
import type { TestCase, SuccessCriterion } from '../../../shared/types';
import { ipc } from '../../ipc/client';

export function CaseEditor({ testCase, onClose }: { testCase: TestCase; onClose: () => void }) {
  const [draft, setDraft] = useState(testCase);
  async function save() {
    await ipc.cases.update(testCase.id, {
      title: draft.title, intent: draft.intent,
      personaSystemPrompt: draft.personaSystemPrompt,
      successCriteria: draft.successCriteria,
      maxTurns: draft.maxTurns,
    });
    onClose();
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
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
      <div style={{ background: 'var(--bg-2)', padding: 24, borderRadius: 8, width: 720, maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--border)' }}>
        <h2>Edit case</h2>
        <label>Title<input value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} style={{ width: '100%' }} /></label>
        <label>Intent<textarea value={draft.intent} onChange={e => setDraft({ ...draft, intent: e.target.value })} rows={2} style={{ width: '100%' }} /></label>
        <label>Persona system prompt
          <textarea value={draft.personaSystemPrompt} onChange={e => setDraft({ ...draft, personaSystemPrompt: e.target.value })} rows={8} style={{ width: '100%' }} />
        </label>
        <label>Max turns
          <input type="number" min={2} max={40} value={draft.maxTurns} onChange={e => setDraft({ ...draft, maxTurns: Number(e.target.value) })} />
        </label>
        <h3>Success criteria</h3>
        {draft.successCriteria.map((c, i) => (
          <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            <input value={c.id} onChange={e => updateCriterion(i, { id: e.target.value })} style={{ width: 60 }} />
            <input value={c.description} onChange={e => updateCriterion(i, { description: e.target.value })} style={{ flex: 1 }} />
            <label><input type="checkbox" checked={c.required} onChange={e => updateCriterion(i, { required: e.target.checked })} /> required</label>
            <button onClick={() => removeCriterion(i)}>×</button>
          </div>
        ))}
        <button onClick={addCriterion}>+ Add criterion</button>
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button onClick={save}>Save</button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
