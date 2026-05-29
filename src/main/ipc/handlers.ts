import { ipcMain } from 'electron';
import { IPC } from '../../shared/ipc-channels';
import type { AppContext } from '../app-context';
import { RunCoordinator } from './run-coordinator';
import { ConversationRepo, type ConversationInput } from '../db/repos/conversation-repo';
import { TestCaseRepo, type TestCaseInput } from '../db/repos/test-case-repo';
import { TargetAgentRepo, type TargetAgentInput } from '../db/repos/target-agent-repo';
import { ConnectorConfigRepo, type ConnectorConfigInput } from '../db/repos/connector-config-repo';
import { RunRepo } from '../db/repos/run-repo';
import { CaseRunRepo } from '../db/repos/case-run-repo';

export function registerIpcHandlers(ctx: AppContext): void {
  const conv = new ConversationRepo(ctx.db);
  const cases = new TestCaseRepo(ctx.db);
  const agents = new TargetAgentRepo(ctx.db);
  const conns = new ConnectorConfigRepo(ctx.db);
  const runs = new RunRepo(ctx.db);
  const caseRuns = new CaseRunRepo(ctx.db);

  // Conversations
  ipcMain.handle(IPC.ConversationList, () => conv.list());
  ipcMain.handle(IPC.ConversationImport, (_e, p: ConversationInput) => conv.insert(p));
  ipcMain.handle(IPC.ConversationDelete, (_e, id: string) => conv.delete(id));

  // TestCase
  ipcMain.handle(IPC.TestCaseList, () => cases.list());
  ipcMain.handle(IPC.TestCaseCreate, (_e, p: TestCaseInput) => cases.insert(p));
  ipcMain.handle(IPC.TestCaseUpdate, (_e, { id, patch }: { id: string; patch: Partial<TestCaseInput> }) => {
    cases.update(id, patch); return cases.findById(id);
  });
  ipcMain.handle(IPC.TestCaseDelete, (_e, id: string) => cases.delete(id));

  // TargetAgent
  ipcMain.handle(IPC.TargetAgentList, () => agents.list());
  ipcMain.handle(IPC.TargetAgentCreate, (_e, p: TargetAgentInput) => agents.insert(p));
  ipcMain.handle(IPC.TargetAgentUpdate, (_e, { id, patch }: { id: string; patch: Partial<TargetAgentInput> }) => {
    agents.update(id, patch); return agents.findById(id);
  });
  ipcMain.handle(IPC.TargetAgentDelete, (_e, id: string) => agents.delete(id));

  // Connectors
  ipcMain.handle(IPC.ConnectorPluginList, () =>
    ctx.registry.list().map(p => p.manifest));
  ipcMain.handle(IPC.ConnectorConfigList, () => conns.list());
  ipcMain.handle(IPC.ConnectorConfigCreate, (_e, p: ConnectorConfigInput) => conns.insert(p));
  ipcMain.handle(IPC.ConnectorConfigDelete, (_e, id: string) => conns.delete(id));

  // Secrets
  ipcMain.handle(IPC.SecretList, () => ctx.secrets.list());
  ipcMain.handle(IPC.SecretWrite, (_e, { label, value }: { label: string; value: string }) =>
    ctx.secrets.write(label, value));
  ipcMain.handle(IPC.SecretDelete, (_e, label: string) => ctx.secrets.delete(label));

  // Runs
  ipcMain.handle(IPC.RunList, () => runs.list());
  ipcMain.handle(IPC.RunGet, (_e, id: string) => runs.findById(id));
  ipcMain.handle(IPC.CaseRunListByRun, (_e, runId: string) => caseRuns.listByRun(runId));

  const coord = new RunCoordinator(ctx);
  ipcMain.handle(IPC.RunCreate, (_e, p) => coord.create(p));
  ipcMain.handle(IPC.RunStart, (_e, id: string) => { void coord.start(id); return { ok: true }; });
  ipcMain.handle(IPC.RunCancel, (_e, id: string) => coord.cancel(id));

  // TestCaseExtract, TargetAgentSmokeTest/TestToken, ConnectorConfigValidate, conversation:parse — implemented in Task 9.6
}
