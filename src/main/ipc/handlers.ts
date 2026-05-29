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
import { AppSettingRepo } from '../db/repos/app-setting-repo';
import { sendToTarget, probeTarget } from '../../engine/target/client';
import { AuthResolver } from '../../engine/auth/resolver';
import { parseConversation } from '../../engine/parsers';
import { detectFormat } from '../../engine/parsers/heuristic';
import { extractTestCase } from '../../engine/pipeline/extract';

export function registerIpcHandlers(ctx: AppContext): void {
  const conv = new ConversationRepo(ctx.db);
  const cases = new TestCaseRepo(ctx.db);
  const agents = new TargetAgentRepo(ctx.db);
  const conns = new ConnectorConfigRepo(ctx.db);
  const runs = new RunRepo(ctx.db);
  const caseRuns = new CaseRunRepo(ctx.db);
  const settings = new AppSettingRepo(ctx.db);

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

  // Settings
  ipcMain.handle(IPC.SettingGet, (_e, key: string) => settings.get(key));
  ipcMain.handle(IPC.SettingSet, (_e, { key, value }: { key: string; value: string }) => settings.set(key, value));

  // Runs
  ipcMain.handle(IPC.RunList, () => runs.list());
  ipcMain.handle(IPC.RunGet, (_e, id: string) => runs.findById(id));
  ipcMain.handle(IPC.CaseRunListByRun, (_e, runId: string) => caseRuns.listByRun(runId));

  const coord = new RunCoordinator(ctx);
  ipcMain.handle(IPC.RunCreate, (_e, p) => coord.create(p));
  ipcMain.handle(IPC.RunStart, (_e, id: string) => { void coord.start(id); return { ok: true }; });
  ipcMain.handle(IPC.RunCancel, (_e, id: string) => coord.cancel(id));

  // Target agent smoke test (resolve auth + send one hardcoded turn)
  // Returns the raw API response JSON plus a preview of what the configured path extracts,
  // so the UI can both show the real response and allow the user to fix the JSONPath.
  ipcMain.handle(IPC.TargetAgentSmokeTest, async (_e, payload: { httpConfig: any; authConfig: any }) => {
    const resolver = new AuthResolver(ctx.secrets);
    const auth = await resolver.resolve(payload.authConfig);
    const mergedHeaders = { ...auth.headers, ...payload.httpConfig.headers };
    const probe = await probeTarget({
      config: { ...payload.httpConfig, headers: mergedHeaders },
      auth: payload.authConfig,
      history: [{ role: 'user', content: 'hello, this is a smoke test' }],
      ...(Object.keys(auth.query).length ? { queryParams: auth.query } : {}),
    }, ctx.secrets);
    if (!probe.ok) return probe;  // {ok: false, error}
    // Also try extracting with the configured path so the UI can preview it
    let extracted: string | null = null;
    try {
      const { JSONPath } = await import('jsonpath-plus');
      const v = JSONPath({ path: payload.httpConfig.responseTextPath, json: probe.value.json as object, wrap: false });
      if (typeof v === 'string') extracted = v;
    } catch { /* ignore */ }
    return { ok: true as const, value: { status: probe.value.status, latencyMs: probe.value.latencyMs, response: probe.value.json, extracted } };
  });

  // Validate just the auth (fetch token / resolve headers) in isolation
  ipcMain.handle(IPC.TargetAgentTestToken, async (_e, payload: { authConfig: any }) => {
    const resolver = new AuthResolver(ctx.secrets);
    try { await resolver.resolve(payload.authConfig); return { ok: true }; }
    catch (e) { return { ok: false, error: String(e) }; }
  });

  // Validate a connector config with a tiny ping
  ipcMain.handle(IPC.ConnectorConfigValidate, async (_e, payload: { type: string; settings: any }) => {
    const conn = ctx.registry.instantiate(payload.type, payload.settings, ctx.secrets);
    const r = await conn.chat([{ role: 'user', content: 'ping' }], { model: payload.settings.model ?? 'claude-haiku-4-5-20251001', maxTokens: 5 });
    if (r.ok) {
      // Strip `raw` (provider class instance) before crossing the IPC boundary via
      // structured clone — non-plain objects would throw DataCloneError at runtime.
      const { raw: _raw, ...rest } = r.value;
      return { ok: true as const, value: rest };
    }
    return r;
  });

  // Parse a raw conversation (heuristic or LLM-assisted fallback)
  ipcMain.handle('conversation:parse', async (_e, { raw, connectorId, model, hint }: { raw: string; connectorId?: string; model?: string; hint?: string }) => {
    const strategy = detectFormat(raw).strategy;
    const needsLlm = strategy === 'llm-assisted' || strategy === 'pattern-slack';
    const cfg = connectorId ? conns.findById(connectorId) : conns.list()[0];
    if (needsLlm && !cfg) return { ok: false, error: 'This conversation format needs an LLM connector to parse. Configure a connector first, or import a structured JSON/CSV/WhatsApp export.' };
    // For non-LLM strategies, parseConversation won't call the connector, but the facade signature
    // requires one. Pass a throwing stub when there's genuinely no connector and it's not needed.
    const llm = cfg
      ? ctx.registry.instantiate(cfg.type, cfg.settings, ctx.secrets)
      : { chat: async () => { throw new Error('no connector'); } } as any;
    return parseConversation(raw, { llmConnector: llm, model: model ?? 'claude-sonnet-4-6', ...(hint ? { hint } : {}) });
  });

  // Extract a TestCase from a stored conversation
  ipcMain.handle(IPC.TestCaseExtract, async (_e, p: { conversationId: string; connectorId: string; model: string; hint?: string }) => {
    const conversation = conv.findById(p.conversationId);
    if (!conversation) throw new Error('conversation not found');
    const cfg = conns.findById(p.connectorId);
    if (!cfg) throw new Error('connector not found');
    const llm = ctx.registry.instantiate(cfg.type, cfg.settings, ctx.secrets);
    const language = (settings.get('language') as ('pt' | 'en') | null) ?? 'pt';
    const r = await extractTestCase({
      conversation: conversation.parsedTurns.map(t => ({ speaker: t.speaker as any, text: t.text })),
      connector: llm, model: p.model, language, ...(p.hint ? { hint: p.hint } : {}),
    });
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    return cases.insert({
      conversationId: p.conversationId,
      title: conversation.title,
      intent: r.value.intent,
      personaProfile: r.value.personaProfile,
      personaSystemPrompt: r.value.personaSystemPrompt,
      successCriteria: r.value.successCriteria,
      maxTurns: r.value.maxTurns,
      extractionMetadata: { model: p.model, hint: p.hint ?? null },
    });
  });
}
