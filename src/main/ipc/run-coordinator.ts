import { BrowserWindow } from 'electron';
import type { AppContext } from '../app-context';
import { EVT } from '../../shared/ipc-channels';
import type { RunEvent } from '../../shared/types';
import { ConnectorConfigRepo } from '../db/repos/connector-config-repo';
import { TargetAgentRepo } from '../db/repos/target-agent-repo';
import { TestCaseRepo } from '../db/repos/test-case-repo';
import { RunRepo } from '../db/repos/run-repo';
import { CaseRunRepo } from '../db/repos/case-run-repo';
import { AppSettingRepo } from '../db/repos/app-setting-repo';
import { runBatch } from '../../engine/orchestrator';
import { sendToTarget } from '../../engine/target/client';
import { AuthResolver } from '../../engine/auth/resolver';
import type { Message } from '../../engine/connectors/types';

type CreateRunPayload = {
  name: string;
  targetAgentId: string;
  caseIds: string[];
  personaConnectorId: string;
  personaModel: string;
  judgeConnectorId: string;
  judgeModel: string;
  concurrency?: number;
  language?: 'pt' | 'en';
};

const aborters = new Map<string, AbortController>();

export class RunCoordinator {
  private runs: RunRepo;
  private caseRuns: CaseRunRepo;
  constructor(private ctx: AppContext) {
    this.runs = new RunRepo(ctx.db);
    this.caseRuns = new CaseRunRepo(ctx.db);
  }

  async create(payload: CreateRunPayload): Promise<{ id: string }> {
    const agents = new TargetAgentRepo(this.ctx.db);
    const agent = agents.findById(payload.targetAgentId);
    if (!agent) throw new Error('target agent not found');
    const run = this.runs.insert({
      name: payload.name,
      configSnapshot: payload as unknown as Record<string, unknown>,
      targetAgentSnapshot: agent as unknown as Record<string, unknown>,
      caseIds: payload.caseIds,
    });
    for (const cid of payload.caseIds) this.caseRuns.create(run.id, cid);
    return { id: run.id };
  }

  async start(runId: string): Promise<void> {
    const run = this.runs.findById(runId);
    if (!run) throw new Error('run not found');

    const abort = new AbortController();
    aborters.set(runId, abort);

    try {
      const payload = run.configSnapshot as unknown as CreateRunPayload;

      const conns = new ConnectorConfigRepo(this.ctx.db);
      const cases = new TestCaseRepo(this.ctx.db);
      const settingsRepo = new AppSettingRepo(this.ctx.db);
      const language = payload.language ?? (settingsRepo.get('language') as ('pt' | 'en' | null)) ?? 'pt';
      const personaCfg = conns.findById(payload.personaConnectorId);
      const judgeCfg = conns.findById(payload.judgeConnectorId);
      if (!personaCfg) throw new Error(`connector ${payload.personaConnectorId} not found`);
      if (!judgeCfg) throw new Error(`connector ${payload.judgeConnectorId} not found`);
      const persona = this.ctx.registry.instantiate(personaCfg.type, personaCfg.settings, this.ctx.secrets);
      const judge = this.ctx.registry.instantiate(judgeCfg.type, judgeCfg.settings, this.ctx.secrets);

      const agentSnap = run.targetAgentSnapshot as any;
      const authResolver = new AuthResolver(this.ctx.secrets);

      const testCases = payload.caseIds.map(id => {
        const tc = cases.findById(id);
        if (!tc) throw new Error(`case ${id} not found`);
        return {
          id: tc.id,
          intent: tc.intent,
          personaSystemPrompt: tc.personaSystemPrompt,
          successCriteria: tc.successCriteria,
          maxTurns: tc.maxTurns,
        };
      });

      this.runs.markStarted(runId);
      this.emit({ runId, kind: 'run_started' });

      const caseRunIdByCase = new Map<string, string>();
      for (const cr of this.caseRuns.listByRun(runId)) caseRunIdByCase.set(cr.caseId, cr.id);

      const result = await runBatch({
        cases: testCases,
        personaConnector: persona, personaModel: payload.personaModel,
        judgeConnector: judge, judgeModel: payload.judgeModel,
        concurrency: payload.concurrency ?? 3,
        signal: abort.signal,
        language,
        targetSendFor: () => async (history: Message[]) => {
          const auth = await authResolver.resolve(agentSnap.authConfig);
          const mergedHeaders = { ...auth.headers, ...agentSnap.httpConfig.headers };
          const cfg = { ...agentSnap.httpConfig, headers: mergedHeaders };
          return sendToTarget({
            config: cfg, auth: agentSnap.authConfig, history, signal: abort.signal,
            ...(Object.keys(auth.query).length ? { queryParams: auth.query } : {}),
          }, this.ctx.secrets);
        },
        onEvent: (e) => {
          if (e.kind === 'case_start') {
            const crId = caseRunIdByCase.get(e.caseId)!;
            this.caseRuns.markStarted(crId);
            this.emit({ runId, kind: 'case_start', caseId: e.caseId, caseRunId: crId });
          } else if (e.kind === 'case_event' && e.inner.kind === 'turn') {
            const crId = caseRunIdByCase.get(e.caseId)!;
            this.caseRuns.appendTurn(crId, e.inner.turn);
            this.emit({ runId, kind: 'turn', caseRunId: crId, turn: e.inner.turn });
          } else if (e.kind === 'case_event' && e.inner.kind === 'thinking') {
            const crId = caseRunIdByCase.get(e.caseId)!;
            this.emit({ runId, kind: 'thinking', caseRunId: crId, actor: e.inner.actor });
          } else if (e.kind === 'case_done') {
            const crId = caseRunIdByCase.get(e.caseId)!;
            const r = e.result;
            if (r.ok) {
              const jr = r.value.judgeResult;
              this.caseRuns.finish(crId, {
                status: 'completed', endReason: r.value.endReason,
                ...(jr ? { judgeResult: jr, overallPass: jr.overallPass, score: jr.score } : {}),
              });
              this.emit({
                runId, kind: 'case_done', caseRunId: crId, status: 'completed',
                ...(jr ? { score: jr.score, pass: jr.overallPass } : {}),
              });
            } else {
              // Fix 1: distinguish cancelled errors so computeRunStatus reflects cancellation
              const isCancelled = r.error.category === 'cancelled';
              this.caseRuns.finish(crId, {
                status: isCancelled ? 'cancelled' : 'error',
                error: r.error as unknown as Record<string, unknown>,
              });
              this.emit({ runId, kind: 'case_done', caseRunId: crId, status: isCancelled ? 'cancelled' : 'error' });
            }
          }
        },
      });

      const status = result.ok ? this.computeRunStatus(runId) : 'failed';
      const stats = result.ok ? this.computeStats(runId) : {};
      this.runs.finish(runId, status, stats);
      this.emit({ runId, kind: 'run_done', stats });
    } catch (err) {
      // Mark the run failed and notify the renderer so the UI doesn't hang
      try { this.runs.finish(runId, 'failed', { error: String(err) }); } catch { /* ignore */ }
      this.emit({ runId, kind: 'run_done', stats: { error: String(err) } });
    } finally {
      aborters.delete(runId);
    }
  }

  cancel(runId: string): void {
    aborters.get(runId)?.abort('cancelled');
  }

  private computeRunStatus(runId: string): 'completed'|'partial'|'cancelled' {
    const crs = this.caseRuns.listByRun(runId);
    const hasError = crs.some(c => c.status === 'error');
    const hasCancelled = crs.some(c => c.status === 'cancelled');
    if (hasError && hasCancelled) return 'partial';
    if (hasError) return 'partial';
    if (hasCancelled) return 'cancelled';
    return 'completed';
  }

  private computeStats(runId: string): Record<string, unknown> {
    const crs = this.caseRuns.listByRun(runId);
    const total = crs.length;
    const passed = crs.filter(c => c.overallPass).length;
    return { total, passed, passRate: total ? passed / total : 0 };
  }

  private emit(e: RunEvent): void {
    for (const w of BrowserWindow.getAllWindows()) {
      w.webContents.send(EVT.RunEvent, e);
    }
  }
}
