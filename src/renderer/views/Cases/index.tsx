import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { ipc } from '../../ipc/client';
import type { Conversation, TestCase } from '../../../shared/types';
import { Button } from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/PageHeader';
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
      <PageHeader
        title="Cases"
        description="Conversas importadas e casos de teste extraídos"
        actions={
          <Button onClick={() => setImportOpen(true)}>
            <Plus size={16} />
            Import
          </Button>
        }
      />
      <CaseList
        cases={cases}
        conversations={conversations}
        onEdit={setEditing}
        onRefresh={refresh}
        onImport={() => setImportOpen(true)}
      />
      {importOpen && (
        <ImportDialog onClose={() => { setImportOpen(false); void refresh(); }} />
      )}
      {editing && (
        <CaseEditor testCase={editing} onClose={() => { setEditing(null); void refresh(); }} />
      )}
    </div>
  );
}
