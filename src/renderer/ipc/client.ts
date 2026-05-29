import { IPC, EVT } from '../../shared/ipc-channels';
import type {
  Conversation, TestCase, TestCaseInput, TargetAgent, TargetAgentInput,
  ConnectorConfig, ConnectorConfigInput, Run, CaseRun, RunEvent,
} from '../../shared/types';

const inv = <T>(ch: string, p?: unknown) => window.api.invoke<T>(ch, p);

export const ipc = {
  conversations: {
    list: () => inv<Conversation[]>(IPC.ConversationList),
    import: (p: any) => inv<Conversation>(IPC.ConversationImport, p),
    delete: (id: string) => inv<void>(IPC.ConversationDelete, id),
  },
  cases: {
    list: () => inv<TestCase[]>(IPC.TestCaseList),
    create: (p: TestCaseInput) => inv<TestCase>(IPC.TestCaseCreate, p),
    update: (id: string, patch: Partial<TestCaseInput>) => inv<TestCase>(IPC.TestCaseUpdate, { id, patch }),
    delete: (id: string) => inv<void>(IPC.TestCaseDelete, id),
    extract: (conversationId: string, opts: { connectorId: string; model: string; hint?: string }) =>
      inv<TestCase>(IPC.TestCaseExtract, { conversationId, ...opts }),
  },
  agents: {
    list: () => inv<TargetAgent[]>(IPC.TargetAgentList),
    create: (p: TargetAgentInput) => inv<TargetAgent>(IPC.TargetAgentCreate, p),
    update: (id: string, patch: Partial<TargetAgentInput>) => inv<TargetAgent>(IPC.TargetAgentUpdate, { id, patch }),
    delete: (id: string) => inv<void>(IPC.TargetAgentDelete, id),
    smokeTest: (httpConfig: any, authConfig: any) => inv<any>(IPC.TargetAgentSmokeTest, { httpConfig, authConfig }),
    testToken: (authConfig: any) => inv<{ ok: boolean; error?: string }>(IPC.TargetAgentTestToken, { authConfig }),
  },
  connectors: {
    plugins: () => inv<{ id: string; displayName: string; settingsSchema: any; capabilities: any }[]>(IPC.ConnectorPluginList),
    list: () => inv<ConnectorConfig[]>(IPC.ConnectorConfigList),
    create: (p: ConnectorConfigInput) => inv<ConnectorConfig>(IPC.ConnectorConfigCreate, p),
    delete: (id: string) => inv<void>(IPC.ConnectorConfigDelete, id),
    validate: (type: string, settings: any) => inv<any>(IPC.ConnectorConfigValidate, { type, settings }),
  },
  secrets: {
    list: () => inv<string[]>(IPC.SecretList),
    write: (label: string, value: string) => inv<void>(IPC.SecretWrite, { label, value }),
    delete: (label: string) => inv<void>(IPC.SecretDelete, label),
  },
  settings: {
    get: (key: string) => inv<string | null>(IPC.SettingGet, key),
    set: (key: string, value: string) => inv<void>(IPC.SettingSet, { key, value }),
  },
  runs: {
    list: () => inv<Run[]>(IPC.RunList),
    get: (id: string) => inv<Run | null>(IPC.RunGet, id),
    create: (p: any) => inv<{ id: string }>(IPC.RunCreate, p),
    start: (id: string) => inv<{ ok: true }>(IPC.RunStart, id),
    cancel: (id: string) => inv<void>(IPC.RunCancel, id),
    caseRuns: (runId: string) => inv<CaseRun[]>(IPC.CaseRunListByRun, runId),
  },
  onRunEvent: (cb: (e: RunEvent) => void) =>
    window.api.on(EVT.RunEvent, e => cb(e as RunEvent)),
};
