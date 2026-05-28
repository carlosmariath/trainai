import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { ConnectorConfigRepo } from './connector-config-repo';
import { TargetAgentRepo } from './target-agent-repo';
import { RunConfigRepo } from './run-config-repo';

describe('RunConfigRepo', () => {
  let db: Db;
  let repo: RunConfigRepo;
  let targetAgentId: string;
  let connectorId: string;

  beforeEach(() => {
    db = openDb(':memory:');

    // Create required FK rows
    const taRepo = new TargetAgentRepo(db);
    const ta = taRepo.insert({
      name: 'TestAgent',
      httpConfig: {
        url: 'http://localhost:3000',
        method: 'POST',
        headers: {},
        sessionMode: 'stateless',
        bodyTemplate: '{"message":"{{text}}"}',
        responseTextPath: 'response',
        timeoutMs: 5000,
        retries: 0,
        retryOnStatuses: [],
      },
      authConfig: { type: 'none' },
    });
    targetAgentId = ta.id;

    const ccRepo = new ConnectorConfigRepo(db);
    const cc = ccRepo.insert({
      type: 'anthropic',
      name: 'Claude',
      settings: { model: 'claude-sonnet-4-6' },
      secretRefs: {},
    });
    connectorId = cc.id;

    repo = new RunConfigRepo(db);
  });

  it('round-trips required fields', () => {
    const rc = repo.insert({
      name: 'my config',
      targetAgentId,
      personaConnectorId: connectorId,
      judgeConnectorId: connectorId,
      extractConnectorId: connectorId,
    });

    const found = repo.findById(rc.id)!;
    expect(found.name).toBe('my config');
    expect(found.targetAgentId).toBe(targetAgentId);
    expect(found.personaConnectorId).toBe(connectorId);
    expect(found.judgeConnectorId).toBe(connectorId);
    expect(found.extractConnectorId).toBe(connectorId);
  });

  it('omits optional overrides when not provided', () => {
    const rc = repo.insert({
      name: 'no overrides',
      targetAgentId,
      personaConnectorId: connectorId,
      judgeConnectorId: connectorId,
      extractConnectorId: connectorId,
    });

    const found = repo.findById(rc.id)!;
    expect('personaModelOverride' in found).toBe(false);
    expect('judgeModelOverride' in found).toBe(false);
    expect('extractModelOverride' in found).toBe(false);
  });

  it('round-trips set overrides while omitting absent ones', () => {
    const rc = repo.insert({
      name: 'partial overrides',
      targetAgentId,
      personaConnectorId: connectorId,
      personaModelOverride: 'claude-opus-4-5',
      judgeConnectorId: connectorId,
      // judgeModelOverride omitted
      extractConnectorId: connectorId,
      extractModelOverride: 'claude-haiku-3-5',
    });

    const found = repo.findById(rc.id)!;
    expect(found.personaModelOverride).toBe('claude-opus-4-5');
    expect('judgeModelOverride' in found).toBe(false);
    expect(found.extractModelOverride).toBe('claude-haiku-3-5');
  });

  it('lists all configs', () => {
    repo.insert({
      name: 'A',
      targetAgentId,
      personaConnectorId: connectorId,
      judgeConnectorId: connectorId,
      extractConnectorId: connectorId,
    });
    repo.insert({
      name: 'B',
      targetAgentId,
      personaConnectorId: connectorId,
      judgeConnectorId: connectorId,
      extractConnectorId: connectorId,
    });

    expect(repo.list()).toHaveLength(2);
  });

  it('returns null for unknown id', () => {
    expect(repo.findById('nonexistent')).toBeNull();
  });
});
