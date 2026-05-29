import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import type { Conversation, TestCase } from '../../../shared/types';
import { CaseList } from './CaseList';
import { ImportDialog } from './ImportDialog';
import { CaseEditor } from './CaseEditor';

export function CasesView() {
  const [conversations, setConvs] = useState<Conversation[]>([]);
  const [cases, setCases] = useState<TestCase[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<TestCase | null>(null);

  async function refresh() {
    setConvs(await ipc.conversations.list());
    setCases(await ipc.cases.list());
  }
  useEffect(() => { void refresh(); }, []);

  return (
    <div>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1>Cases</h1>
        <button onClick={() => setImportOpen(true)}>+ Import</button>
      </header>
      <CaseList cases={cases} conversations={conversations} onEdit={setEditing} onRefresh={refresh} />
      {importOpen && <ImportDialog onClose={() => { setImportOpen(false); void refresh(); }} />}
      {editing && <CaseEditor testCase={editing} onClose={() => { setEditing(null); void refresh(); }} />}
    </div>
  );
}
