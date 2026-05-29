import { app } from 'electron';
import path from 'node:path';
import { openDb, type Db } from './db';
import { KeytarSecretStore } from './secrets/keytar-store';
import { buildDefaultRegistry } from '../engine/connectors/registry';
import { configureLogger } from './logger';
import type { ConnectorRegistry } from '../engine/connectors/registry';
import type { SecretStore } from '../engine/secrets';

export type AppContext = {
  db: Db;
  secrets: SecretStore;
  registry: ConnectorRegistry;
};

export function buildAppContext(): AppContext {
  const userData = app.getPath('userData');
  configureLogger({ path: path.join(userData, 'logs', 'engine.log') });
  const db = openDb(path.join(userData, 'trainai.db'));
  const secrets = new KeytarSecretStore();
  const registry = buildDefaultRegistry();
  return { db, secrets, registry };
}
