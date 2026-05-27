# TrainAI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a desktop tool (Electron + TS) that validates HTTP-accessible conversational agents by extracting intent/persona from real conversations, simulating a persona ↔ target dialogue, and judging the outcome against structured criteria.

**Architecture:** Electron Main (Node) hosts a self-contained engine module + SQLite + keytar. Renderer (React) is presentation only, talking to Main via typed IPC. Engine has pluggable LLM connectors, generic HTTP target client, first-class auth, heuristic + LLM-assisted parsers.

**Tech Stack:** Electron, TypeScript, React, Vite, Vitest, Playwright, better-sqlite3, keytar, @anthropic-ai/sdk, msw, JSONPath-plus.

**Spec:** `docs/superpowers/specs/2026-05-26-trainai-agent-validator-design.md`

---

## File Structure

```
trainai/
├── package.json, tsconfig.*, vite.config.ts, vitest.config.ts, electron-builder.yml
├── src/
│   ├── shared/                     # types crossing IPC boundary
│   │   ├── types.ts                # entity DTOs
│   │   └── ipc-channels.ts         # channel names & payloads
│   ├── main/                       # Electron main process
│   │   ├── index.ts                # entry: window, lifecycle
│   │   ├── preload.ts              # contextBridge
│   │   ├── db/
│   │   │   ├── index.ts            # connection factory
│   │   │   ├── migrations/
│   │   │   │   ├── runner.ts
│   │   │   │   └── 001_initial.sql
│   │   │   └── repos/              # one repo per entity
│   │   ├── ipc/
│   │   │   ├── handlers.ts         # registers all IPC handlers
│   │   │   └── event-bus.ts        # main → renderer streaming
│   │   ├── secrets/
│   │   │   └── keytar-store.ts
│   │   └── logger/index.ts
│   ├── engine/                     # Electron-agnostic
│   │   ├── interfaces.ts           # LLMConnector, ConnectorPlugin, ...
│   │   ├── result.ts               # Result<T,E>
│   │   ├── errors.ts               # EngineError union
│   │   ├── orchestrator.ts         # public engine façade
│   │   ├── pipeline/
│   │   │   ├── extract.ts
│   │   │   ├── simulate.ts
│   │   │   ├── judge.ts
│   │   │   └── prompts/{extractor,persona,judge}.ts
│   │   ├── connectors/
│   │   │   ├── types.ts
│   │   │   ├── registry.ts
│   │   │   ├── anthropic.ts
│   │   │   └── http-custom.ts
│   │   ├── target/
│   │   │   ├── types.ts
│   │   │   ├── templating.ts
│   │   │   └── client.ts
│   │   ├── auth/
│   │   │   ├── types.ts
│   │   │   └── resolver.ts
│   │   ├── parsers/
│   │   │   ├── types.ts
│   │   │   ├── index.ts            # facade
│   │   │   ├── heuristic.ts
│   │   │   ├── llm-assisted.ts
│   │   │   └── patterns/{whatsapp,structured-json,structured-csv}.ts
│   │   └── __fixtures__/{conversations,transcripts}/
│   └── renderer/                   # React UI
│       ├── index.html
│       ├── main.tsx
│       ├── App.tsx
│       ├── ipc/client.ts
│       ├── components/
│       └── views/{Cases,Agents,Connectors,Runs,Compare,Settings}/
└── tests/
    ├── integration/                # engine end-to-end with msw
    └── e2e/                        # Playwright + Electron
```

---

## Phase 0 — Scaffold

### Task 0.1: Init Node project

**Files:** Create `package.json`, `.gitignore`, `.nvmrc`

- [ ] **Step 1:** Init project

```bash
cd /Users/carlosmariath/Development/TrainAI
npm init -y
node -v > .nvmrc
```

- [ ] **Step 2:** Set package.json fields

Edit `package.json` `name` to `"trainai"`, `version` to `"0.0.1"`, `private: true`, `main: "dist/main/index.js"`.

- [ ] **Step 3:** Write `.gitignore`

```
node_modules
dist
dist-electron
out
release
.vite
.env
*.log
.DS_Store
coverage
playwright-report
test-results
```

- [ ] **Step 4:** Commit

```bash
git add package.json .gitignore .nvmrc
git commit -m "chore: init node project"
```

### Task 0.2: Install dependencies

**Files:** Modify `package.json`

- [ ] **Step 1:** Install runtime deps

```bash
npm i electron@^32 better-sqlite3 keytar @anthropic-ai/sdk jsonpath-plus react react-dom react-router-dom zod
```

- [ ] **Step 2:** Install dev deps

```bash
npm i -D typescript @types/node @types/better-sqlite3 @types/react @types/react-dom \
  vite @vitejs/plugin-react vite-plugin-electron vite-plugin-electron-renderer \
  vitest @vitest/coverage-v8 msw @playwright/test electron-builder \
  tsx
```

- [ ] **Step 3:** Commit

```bash
git add package.json package-lock.json
git commit -m "chore: install dependencies"
```

### Task 0.3: TypeScript configs

**Files:** Create `tsconfig.json`, `tsconfig.node.json`

- [ ] **Step 1:** Base `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "baseUrl": ".",
    "paths": {
      "@shared/*": ["src/shared/*"],
      "@engine/*": ["src/engine/*"],
      "@main/*": ["src/main/*"],
      "@renderer/*": ["src/renderer/*"]
    }
  },
  "include": ["src/**/*", "tests/**/*"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

- [ ] **Step 2:** `tsconfig.node.json` for vite config

```json
{
  "compilerOptions": {
    "composite": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "allowSyntheticDefaultImports": true
  },
  "include": ["vite.config.ts", "vitest.config.ts"]
}
```

- [ ] **Step 3:** Commit

```bash
git add tsconfig.json tsconfig.node.json
git commit -m "chore: typescript configs"
```

### Task 0.4: Vite + Vitest configs

**Files:** Create `vite.config.ts`, `vitest.config.ts`, `src/renderer/index.html`

- [ ] **Step 1:** `vite.config.ts`

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron/simple';
import path from 'node:path';

export default defineConfig({
  plugins: [
    react(),
    electron({
      main: { entry: 'src/main/index.ts' },
      preload: { input: 'src/main/preload.ts' },
      renderer: {},
    }),
  ],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'src/shared'),
      '@engine': path.resolve(__dirname, 'src/engine'),
      '@main': path.resolve(__dirname, 'src/main'),
      '@renderer': path.resolve(__dirname, 'src/renderer'),
    },
  },
  root: 'src/renderer',
  build: { outDir: '../../dist/renderer' },
});
```

- [ ] **Step 2:** `vitest.config.ts`

```ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    coverage: { provider: 'v8', reporter: ['text', 'html'] },
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'src/shared'),
      '@engine': path.resolve(__dirname, 'src/engine'),
      '@main': path.resolve(__dirname, 'src/main'),
    },
  },
});
```

- [ ] **Step 3:** `src/renderer/index.html`

```html
<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /><title>TrainAI</title></head>
  <body><div id="root"></div><script type="module" src="./main.tsx"></script></body>
</html>
```

- [ ] **Step 4:** Add scripts to `package.json`

```json
"scripts": {
  "dev": "vite",
  "build": "tsc --noEmit && vite build && electron-builder",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test",
  "typecheck": "tsc --noEmit"
}
```

- [ ] **Step 5:** Commit

```bash
git add vite.config.ts vitest.config.ts src/renderer/index.html package.json
git commit -m "chore: vite + vitest configs"
```

### Task 0.5: Smoke test infrastructure

**Files:** Create `src/engine/__smoke__.test.ts`

- [ ] **Step 1:** Write smoke test

```ts
import { describe, it, expect } from 'vitest';

describe('infrastructure', () => {
  it('runs vitest', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 2:** Run

```bash
npm test
```
Expected: 1 passed.

- [ ] **Step 3:** Commit

```bash
git add src/engine/__smoke__.test.ts
git commit -m "test: vitest smoke"
```

---

## Phase 1 — Engine foundations (Result, errors, interfaces)

### Task 1.1: `Result<T, E>` helper

**Files:** Create `src/engine/result.ts`, `src/engine/result.test.ts`

- [ ] **Step 1:** Write failing test

```ts
import { describe, it, expect } from 'vitest';
import { ok, err, isOk, isErr, mapOk } from './result';

describe('Result', () => {
  it('ok wraps value', () => {
    const r = ok(42);
    expect(isOk(r)).toBe(true);
    if (isOk(r)) expect(r.value).toBe(42);
  });
  it('err wraps error', () => {
    const r = err({ category: 'internal' as const });
    expect(isErr(r)).toBe(true);
  });
  it('mapOk transforms', () => {
    const r = mapOk(ok(2), n => n * 3);
    if (isOk(r)) expect(r.value).toBe(6);
  });
  it('mapOk preserves err', () => {
    const r = mapOk(err('x'), (n: number) => n * 3);
    expect(isErr(r)).toBe(true);
  });
});
```

- [ ] **Step 2:** Run, expect fail (module missing).

- [ ] **Step 3:** Implement `result.ts`

```ts
export type Ok<T> = { ok: true; value: T };
export type Err<E> = { ok: false; error: E };
export type Result<T, E> = Ok<T> | Err<E>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = <E>(error: E): Err<E> => ({ ok: false, error });
export const isOk = <T, E>(r: Result<T, E>): r is Ok<T> => r.ok;
export const isErr = <T, E>(r: Result<T, E>): r is Err<E> => !r.ok;
export const mapOk = <T, U, E>(r: Result<T, E>, fn: (v: T) => U): Result<U, E> =>
  r.ok ? ok(fn(r.value)) : r;
```

- [ ] **Step 4:** Run, expect pass.

- [ ] **Step 5:** Commit

```bash
git add src/engine/result.ts src/engine/result.test.ts
git commit -m "feat(engine): Result<T,E> helper"
```

### Task 1.2: `EngineError` types

**Files:** Create `src/engine/errors.ts`

- [ ] **Step 1:** Implement (no behaviour, type only — test in next task)

```ts
export type EngineError =
  | { category: 'connector_auth';       provider: string; detail: string }
  | { category: 'connector_rate_limit'; provider: string; retryAfterMs?: number }
  | { category: 'connector_timeout';    provider: string }
  | { category: 'connector_response';   provider: string; raw?: unknown }
  | { category: 'target_http';          status: number; body?: string }
  | { category: 'target_timeout' }
  | { category: 'target_response_path'; path: string; payload: unknown }
  | { category: 'parse_input';          reason: string; line?: number }
  | { category: 'config_invalid';       field: string; reason: string }
  | { category: 'cancelled' }
  | { category: 'internal';             stack?: string };

export const isRetryable = (e: EngineError): boolean => {
  switch (e.category) {
    case 'connector_rate_limit':
    case 'connector_timeout':
    case 'target_timeout':
      return true;
    case 'target_http':
      return e.status >= 500 || e.status === 429;
    default:
      return false;
  }
};
```

- [ ] **Step 2:** Write test `src/engine/errors.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { isRetryable, type EngineError } from './errors';

describe('isRetryable', () => {
  it.each<[EngineError, boolean]>([
    [{ category: 'connector_timeout', provider: 'x' }, true],
    [{ category: 'target_http', status: 500 }, true],
    [{ category: 'target_http', status: 429 }, true],
    [{ category: 'target_http', status: 400 }, false],
    [{ category: 'connector_response', provider: 'x' }, false],
    [{ category: 'cancelled' }, false],
  ])('%j → %s', (e, expected) => {
    expect(isRetryable(e)).toBe(expected);
  });
});
```

- [ ] **Step 3:** Run, expect pass.

- [ ] **Step 4:** Commit

```bash
git add src/engine/errors.ts src/engine/errors.test.ts
git commit -m "feat(engine): EngineError types + isRetryable"
```

### Task 1.3: Connector & target interfaces

**Files:** Create `src/engine/connectors/types.ts`, `src/engine/target/types.ts`, `src/engine/auth/types.ts`

- [ ] **Step 1:** `connectors/types.ts`

```ts
import type { JSONSchema7 } from 'json-schema';
import type { Result } from '../result';
import type { EngineError } from '../errors';

export type Role = 'system' | 'user' | 'assistant';
export type Message = { role: Role; content: string };

export type ChatOptions = {
  model: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: 'text' | { type: 'json_schema'; schema: JSONSchema7 };
  signal?: AbortSignal;
};

export type ChatResult = {
  text: string;
  parsed?: unknown;
  usage?: { inputTokens: number; outputTokens: number };
  latencyMs: number;
  raw?: unknown;
};

export interface LLMConnector {
  chat(messages: Message[], opts: ChatOptions): Promise<Result<ChatResult, EngineError>>;
}

export type ConnectorCapabilities = { jsonSchema: boolean; streaming: boolean };

export type ConnectorManifest = {
  id: string;
  displayName: string;
  settingsSchema: JSONSchema7;
  capabilities: ConnectorCapabilities;
};

export interface SecretReader {
  read(label: string): Promise<string>;
}

export interface ConnectorPlugin {
  manifest: ConnectorManifest;
  create(settings: unknown, secrets: SecretReader): LLMConnector;
}
```

- [ ] **Step 2:** `auth/types.ts`

```ts
export type AuthConfig =
  | { type: 'none' }
  | { type: 'bearer'; token_secret_ref: string }
  | { type: 'basic'; username: string; password_secret_ref: string }
  | { type: 'api_key'; placement: 'header' | 'query'; name: string; value_secret_ref: string }
  | { type: 'oauth2_client_credentials';
      token_url: string; client_id: string; client_secret_secret_ref: string;
      scope?: string; audience?: string;
      extra_params?: Record<string, string>;
      send_as: 'basic_header' | 'body_form'; }
  | { type: 'oauth2_password';
      token_url: string; client_id: string; client_secret_secret_ref?: string;
      username: string; password_secret_ref: string; scope?: string; }
  | { type: 'custom_header'; header_name: string; value_template: string };
```

- [ ] **Step 3:** `target/types.ts`

```ts
import type { AuthConfig } from '../auth/types';
import type { Message } from '../connectors/types';

export type SessionMode = 'stateless' | 'session_id' | 'full_history';

export type TargetHttpConfig = {
  url: string;
  method: 'POST' | 'GET';
  headers: Record<string, string>;
  sessionMode: SessionMode;
  bodyTemplate: string;
  responseTextPath: string;
  responseErrorPath?: string;
  timeoutMs: number;
  retries: number;
  retryOnStatuses: number[];
};

export type TargetCallInput = {
  config: TargetHttpConfig;
  auth: AuthConfig;
  history: Message[];
  sessionId?: string;
  signal?: AbortSignal;
};
```

- [ ] **Step 4:** Add `json-schema` types: `npm i -D @types/json-schema`

- [ ] **Step 5:** Verify `npm run typecheck` passes.

- [ ] **Step 6:** Commit

```bash
git add src/engine/connectors/types.ts src/engine/auth/types.ts src/engine/target/types.ts package.json package-lock.json
git commit -m "feat(engine): core interfaces (connector, auth, target)"
```

---

## Phase 2 — Persistence

### Task 2.1: SQLite migration runner

**Files:** Create `src/main/db/migrations/runner.ts`, `src/main/db/migrations/runner.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from './runner';

const migrations = [
  { id: '001_a', sql: 'CREATE TABLE foo (id INTEGER PRIMARY KEY);' },
  { id: '002_b', sql: 'CREATE TABLE bar (id INTEGER PRIMARY KEY);' },
];

describe('runMigrations', () => {
  let db: Database.Database;
  beforeEach(() => { db = new Database(':memory:'); });

  it('runs all on empty db', () => {
    runMigrations(db, migrations);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[];
    expect(tables.map(t => t.name).sort()).toEqual(['_migrations', 'bar', 'foo']);
  });

  it('is idempotent', () => {
    runMigrations(db, migrations);
    runMigrations(db, migrations);
    const applied = db.prepare('SELECT id FROM _migrations').all() as { id: string }[];
    expect(applied).toHaveLength(2);
  });

  it('runs only new migrations', () => {
    runMigrations(db, [migrations[0]!]);
    runMigrations(db, migrations);
    const applied = db.prepare('SELECT id FROM _migrations ORDER BY id').all() as { id: string }[];
    expect(applied.map(a => a.id)).toEqual(['001_a', '002_b']);
  });
});
```

- [ ] **Step 2:** Run, expect fail.

- [ ] **Step 3:** Implement `runner.ts`

```ts
import type Database from 'better-sqlite3';

export type Migration = { id: string; sql: string };

export function runMigrations(db: Database.Database, migrations: Migration[]): void {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')));`);
  const stmt = db.prepare('SELECT id FROM _migrations WHERE id = ?');
  const insert = db.prepare('INSERT INTO _migrations (id) VALUES (?)');
  const apply = db.transaction((m: Migration) => {
    db.exec(m.sql);
    insert.run(m.id);
  });
  for (const m of migrations) {
    if (!stmt.get(m.id)) apply(m);
  }
}
```

- [ ] **Step 4:** Run, expect pass.

- [ ] **Step 5:** Commit

```bash
git add src/main/db/migrations/runner.ts src/main/db/migrations/runner.test.ts
git commit -m "feat(db): migration runner"
```

### Task 2.2: Initial schema migration

**Files:** Create `src/main/db/migrations/001_initial.sql`, `src/main/db/migrations/index.ts`

- [ ] **Step 1:** Write `001_initial.sql`

```sql
CREATE TABLE conversation (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  source_format TEXT NOT NULL,
  raw_path TEXT,
  parsed_turns TEXT NOT NULL,           -- JSON
  parse_strategy TEXT NOT NULL,
  parse_warnings TEXT NOT NULL DEFAULT '[]',
  parsed_by_model TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE test_case (
  id TEXT PRIMARY KEY,
  conversation_id TEXT REFERENCES conversation(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  intent TEXT NOT NULL,
  persona_profile TEXT NOT NULL,        -- JSON
  persona_system_prompt TEXT NOT NULL,
  success_criteria TEXT NOT NULL,       -- JSON
  max_turns INTEGER NOT NULL,
  extraction_metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_test_case_conv ON test_case(conversation_id);

CREATE TABLE target_agent (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  version_tag TEXT,
  http_config TEXT NOT NULL,            -- JSON
  auth_config TEXT NOT NULL,            -- JSON
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE connector_config (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  settings TEXT NOT NULL,               -- JSON
  secret_refs TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE run_config (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  target_agent_id TEXT NOT NULL REFERENCES target_agent(id) ON DELETE CASCADE,
  persona_connector_id TEXT NOT NULL REFERENCES connector_config(id),
  persona_model_override TEXT,
  judge_connector_id TEXT NOT NULL REFERENCES connector_config(id),
  judge_model_override TEXT,
  extract_connector_id TEXT NOT NULL REFERENCES connector_config(id),
  extract_model_override TEXT
);

CREATE TABLE run (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  config_snapshot TEXT NOT NULL,        -- JSON
  target_agent_snapshot TEXT NOT NULL,  -- JSON
  case_ids TEXT NOT NULL,               -- JSON array
  status TEXT NOT NULL,                 -- queued|running|completed|partial|failed|cancelled
  started_at TEXT,
  finished_at TEXT,
  stats TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX idx_run_status ON run(status);

CREATE TABLE case_run (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES run(id) ON DELETE CASCADE,
  case_id TEXT NOT NULL REFERENCES test_case(id),
  status TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  transcript TEXT NOT NULL DEFAULT '[]',
  end_reason TEXT,
  judge_result TEXT,
  overall_pass INTEGER,                 -- 0/1
  score REAL,
  error TEXT
);
CREATE INDEX idx_case_run_run ON case_run(run_id);
CREATE INDEX idx_case_run_case ON case_run(case_id);
```

- [ ] **Step 2:** Bundle via `index.ts`

```ts
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Migration } from './runner';

const dir = dirname(fileURLToPath(import.meta.url));

export const migrations: Migration[] = [
  { id: '001_initial', sql: readFileSync(join(dir, '001_initial.sql'), 'utf8') },
];
```

- [ ] **Step 3:** Integration smoke `src/main/db/migrations/initial.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from './runner';
import { migrations } from './index';

describe('initial migration', () => {
  it('creates all tables and indices', () => {
    const db = new Database(':memory:');
    runMigrations(db, migrations);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as { name: string }[];
    expect(tables.map(t => t.name)).toEqual(
      ['_migrations','case_run','connector_config','conversation','run','run_config','target_agent','test_case']
    );
  });
});
```

- [ ] **Step 4:** Run all tests, expect pass.

- [ ] **Step 5:** Commit

```bash
git add src/main/db/migrations/
git commit -m "feat(db): initial schema migration"
```

### Task 2.3: DB factory + ID helper

**Files:** Create `src/main/db/index.ts`, `src/shared/id.ts`, `src/shared/id.test.ts`

- [ ] **Step 1:** Test for ID

```ts
import { describe, it, expect } from 'vitest';
import { newId } from './id';

describe('newId', () => {
  it('generates unique 21-char IDs', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newId()));
    expect(ids.size).toBe(1000);
    expect([...ids][0]).toMatch(/^[A-Za-z0-9_-]{21}$/);
  });
});
```

- [ ] **Step 2:** Install nanoid: `npm i nanoid`

- [ ] **Step 3:** Implement `id.ts`

```ts
import { nanoid } from 'nanoid';
export const newId = (): string => nanoid();
```

- [ ] **Step 4:** Implement `src/main/db/index.ts`

```ts
import Database from 'better-sqlite3';
import { runMigrations } from './migrations/runner';
import { migrations } from './migrations';

export type Db = Database.Database;

export function openDb(filename: string): Db {
  const db = new Database(filename);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  runMigrations(db, migrations);
  return db;
}
```

- [ ] **Step 5:** Run tests, commit

```bash
git add src/shared/id.ts src/shared/id.test.ts src/main/db/index.ts package.json package-lock.json
git commit -m "feat(db): connection factory + id helper"
```

### Task 2.4: Repos — Conversation & TestCase

**Files:** Create `src/main/db/repos/conversation-repo.ts`, `src/main/db/repos/test-case-repo.ts` (+ tests)

- [ ] **Step 1:** Failing test `conversation-repo.test.ts`

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { ConversationRepo, type ConversationInput } from './conversation-repo';

describe('ConversationRepo', () => {
  let db: Db; let repo: ConversationRepo;
  beforeEach(() => { db = openDb(':memory:'); repo = new ConversationRepo(db); });

  const sample: ConversationInput = {
    title: 'Refund chat',
    sourceFormat: 'csv',
    rawPath: '/tmp/x.csv',
    parsedTurns: [{ speaker: 'customer', text: 'hi' }],
    parseStrategy: 'structured-csv',
    parseWarnings: [],
  };

  it('inserts and finds by id', () => {
    const c = repo.insert(sample);
    expect(c.id).toMatch(/^[A-Za-z0-9_-]{21}$/);
    const found = repo.findById(c.id);
    expect(found?.title).toBe('Refund chat');
    expect(found?.parsedTurns[0]?.text).toBe('hi');
  });

  it('lists in reverse chrono order', () => {
    repo.insert({ ...sample, title: 'A' });
    repo.insert({ ...sample, title: 'B' });
    const list = repo.list();
    expect(list.map(c => c.title)).toEqual(['B', 'A']);
  });
});
```

- [ ] **Step 2:** Implement `conversation-repo.ts`

```ts
import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type ParsedTurn = { speaker: string; text: string; ts?: string; confidence?: number };

export type ConversationInput = {
  title: string;
  sourceFormat: string;
  rawPath?: string;
  parsedTurns: ParsedTurn[];
  parseStrategy: string;
  parseWarnings: string[];
  parsedByModel?: string;
};

export type Conversation = ConversationInput & { id: string; createdAt: string };

type Row = {
  id: string; title: string; source_format: string; raw_path: string | null;
  parsed_turns: string; parse_strategy: string; parse_warnings: string;
  parsed_by_model: string | null; created_at: string;
};

const fromRow = (r: Row): Conversation => ({
  id: r.id, title: r.title, sourceFormat: r.source_format,
  rawPath: r.raw_path ?? undefined,
  parsedTurns: JSON.parse(r.parsed_turns),
  parseStrategy: r.parse_strategy,
  parseWarnings: JSON.parse(r.parse_warnings),
  parsedByModel: r.parsed_by_model ?? undefined,
  createdAt: r.created_at,
});

export class ConversationRepo {
  constructor(private db: Db) {}

  insert(input: ConversationInput): Conversation {
    const id = newId();
    this.db.prepare(`INSERT INTO conversation
      (id, title, source_format, raw_path, parsed_turns, parse_strategy, parse_warnings, parsed_by_model)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, input.title, input.sourceFormat, input.rawPath ?? null,
      JSON.stringify(input.parsedTurns), input.parseStrategy,
      JSON.stringify(input.parseWarnings), input.parsedByModel ?? null,
    );
    return this.findById(id)!;
  }

  findById(id: string): Conversation | null {
    const r = this.db.prepare('SELECT * FROM conversation WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  list(): Conversation[] {
    const rows = this.db.prepare('SELECT * FROM conversation ORDER BY created_at DESC, id DESC').all() as Row[];
    return rows.map(fromRow);
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM conversation WHERE id = ?').run(id);
  }
}
```

- [ ] **Step 3:** Run, expect pass.

- [ ] **Step 4:** Repeat pattern for `test-case-repo.ts` (test first)

```ts
// src/main/db/repos/test-case-repo.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, type Db } from '../index';
import { ConversationRepo } from './conversation-repo';
import { TestCaseRepo, type TestCaseInput } from './test-case-repo';

describe('TestCaseRepo', () => {
  let db: Db, repo: TestCaseRepo, convId: string;
  beforeEach(() => {
    db = openDb(':memory:');
    const cr = new ConversationRepo(db);
    convId = cr.insert({ title: 't', sourceFormat: 'csv', parsedTurns: [], parseStrategy: 'p', parseWarnings: [] }).id;
    repo = new TestCaseRepo(db);
  });

  const sample: TestCaseInput = {
    conversationId: '', title: 'case',
    intent: 'refund', personaProfile: { tone: 'calm' },
    personaSystemPrompt: 'You are a customer',
    successCriteria: [{ id: 'c1', description: 'X', required: true }],
    maxTurns: 10, extractionMetadata: {},
  };

  it('round-trips', () => {
    const c = repo.insert({ ...sample, conversationId: convId });
    const f = repo.findById(c.id)!;
    expect(f.intent).toBe('refund');
    expect(f.successCriteria[0]?.id).toBe('c1');
  });

  it('lists by conversation', () => {
    repo.insert({ ...sample, conversationId: convId, title: 'a' });
    repo.insert({ ...sample, conversationId: convId, title: 'b' });
    expect(repo.listByConversation(convId)).toHaveLength(2);
  });
});
```

```ts
// src/main/db/repos/test-case-repo.ts
import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type SuccessCriterion = { id: string; description: string; required: boolean };

export type TestCaseInput = {
  conversationId?: string;
  title: string;
  intent: string;
  personaProfile: Record<string, unknown>;
  personaSystemPrompt: string;
  successCriteria: SuccessCriterion[];
  maxTurns: number;
  extractionMetadata: Record<string, unknown>;
};

export type TestCase = TestCaseInput & { id: string; createdAt: string };

type Row = {
  id: string; conversation_id: string | null; title: string;
  intent: string; persona_profile: string; persona_system_prompt: string;
  success_criteria: string; max_turns: number; extraction_metadata: string;
  created_at: string;
};

const fromRow = (r: Row): TestCase => ({
  id: r.id,
  conversationId: r.conversation_id ?? undefined,
  title: r.title, intent: r.intent,
  personaProfile: JSON.parse(r.persona_profile),
  personaSystemPrompt: r.persona_system_prompt,
  successCriteria: JSON.parse(r.success_criteria),
  maxTurns: r.max_turns,
  extractionMetadata: JSON.parse(r.extraction_metadata),
  createdAt: r.created_at,
});

export class TestCaseRepo {
  constructor(private db: Db) {}

  insert(input: TestCaseInput): TestCase {
    const id = newId();
    this.db.prepare(`INSERT INTO test_case
      (id, conversation_id, title, intent, persona_profile, persona_system_prompt,
       success_criteria, max_turns, extraction_metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, input.conversationId ?? null, input.title, input.intent,
      JSON.stringify(input.personaProfile), input.personaSystemPrompt,
      JSON.stringify(input.successCriteria), input.maxTurns,
      JSON.stringify(input.extractionMetadata),
    );
    return this.findById(id)!;
  }

  findById(id: string): TestCase | null {
    const r = this.db.prepare('SELECT * FROM test_case WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  list(): TestCase[] {
    return (this.db.prepare('SELECT * FROM test_case ORDER BY created_at DESC, id DESC').all() as Row[]).map(fromRow);
  }

  listByConversation(conversationId: string): TestCase[] {
    return (this.db.prepare('SELECT * FROM test_case WHERE conversation_id = ?').all(conversationId) as Row[]).map(fromRow);
  }

  update(id: string, patch: Partial<TestCaseInput>): void {
    const current = this.findById(id);
    if (!current) throw new Error(`test_case ${id} not found`);
    const next = { ...current, ...patch };
    this.db.prepare(`UPDATE test_case SET
      title=?, intent=?, persona_profile=?, persona_system_prompt=?,
      success_criteria=?, max_turns=?, extraction_metadata=?
      WHERE id=?`).run(
      next.title, next.intent,
      JSON.stringify(next.personaProfile), next.personaSystemPrompt,
      JSON.stringify(next.successCriteria), next.maxTurns,
      JSON.stringify(next.extractionMetadata), id,
    );
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM test_case WHERE id = ?').run(id);
  }
}
```

- [ ] **Step 5:** Run tests, commit

```bash
git add src/main/db/repos/conversation-repo.ts src/main/db/repos/conversation-repo.test.ts \
        src/main/db/repos/test-case-repo.ts src/main/db/repos/test-case-repo.test.ts
git commit -m "feat(db): conversation + test-case repos"
```

### Task 2.5: Repos — TargetAgent & ConnectorConfig

**Files:** Create `src/main/db/repos/target-agent-repo.ts`, `connector-config-repo.ts` (+ tests)

- [ ] **Step 1:** `target-agent-repo.ts` mirroring the pattern in Task 2.4

```ts
import type { Db } from '../index';
import { newId } from '../../../shared/id';
import type { TargetHttpConfig } from '../../../engine/target/types';
import type { AuthConfig } from '../../../engine/auth/types';

export type TargetAgentInput = {
  name: string;
  versionTag?: string;
  httpConfig: TargetHttpConfig;
  authConfig: AuthConfig;
  notes?: string;
};

export type TargetAgent = TargetAgentInput & { id: string; createdAt: string };

type Row = {
  id: string; name: string; version_tag: string | null;
  http_config: string; auth_config: string; notes: string | null;
  created_at: string;
};

const fromRow = (r: Row): TargetAgent => ({
  id: r.id, name: r.name,
  versionTag: r.version_tag ?? undefined,
  httpConfig: JSON.parse(r.http_config),
  authConfig: JSON.parse(r.auth_config),
  notes: r.notes ?? undefined,
  createdAt: r.created_at,
});

export class TargetAgentRepo {
  constructor(private db: Db) {}

  insert(input: TargetAgentInput): TargetAgent {
    const id = newId();
    this.db.prepare(`INSERT INTO target_agent
      (id, name, version_tag, http_config, auth_config, notes)
      VALUES (?, ?, ?, ?, ?, ?)`).run(
      id, input.name, input.versionTag ?? null,
      JSON.stringify(input.httpConfig), JSON.stringify(input.authConfig),
      input.notes ?? null,
    );
    return this.findById(id)!;
  }

  findById(id: string): TargetAgent | null {
    const r = this.db.prepare('SELECT * FROM target_agent WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  list(): TargetAgent[] {
    return (this.db.prepare('SELECT * FROM target_agent ORDER BY created_at DESC').all() as Row[]).map(fromRow);
  }

  update(id: string, patch: Partial<TargetAgentInput>): void {
    const cur = this.findById(id);
    if (!cur) throw new Error(`target_agent ${id} not found`);
    const next = { ...cur, ...patch };
    this.db.prepare(`UPDATE target_agent SET name=?, version_tag=?, http_config=?, auth_config=?, notes=? WHERE id=?`).run(
      next.name, next.versionTag ?? null,
      JSON.stringify(next.httpConfig), JSON.stringify(next.authConfig),
      next.notes ?? null, id,
    );
  }

  delete(id: string): void {
    this.db.prepare('DELETE FROM target_agent WHERE id = ?').run(id);
  }
}
```

- [ ] **Step 2:** Test (analogous to Task 2.4 — round-trip + list).

- [ ] **Step 3:** `connector-config-repo.ts` (same pattern)

```ts
import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type ConnectorConfigInput = {
  type: string;
  name: string;
  settings: Record<string, unknown>;
  secretRefs: Record<string, string>;
};

export type ConnectorConfig = ConnectorConfigInput & { id: string; createdAt: string };

type Row = { id: string; type: string; name: string; settings: string; secret_refs: string; created_at: string };

const fromRow = (r: Row): ConnectorConfig => ({
  id: r.id, type: r.type, name: r.name,
  settings: JSON.parse(r.settings), secretRefs: JSON.parse(r.secret_refs),
  createdAt: r.created_at,
});

export class ConnectorConfigRepo {
  constructor(private db: Db) {}
  insert(input: ConnectorConfigInput): ConnectorConfig {
    const id = newId();
    this.db.prepare(`INSERT INTO connector_config (id, type, name, settings, secret_refs)
      VALUES (?, ?, ?, ?, ?)`).run(id, input.type, input.name,
      JSON.stringify(input.settings), JSON.stringify(input.secretRefs));
    return this.findById(id)!;
  }
  findById(id: string): ConnectorConfig | null {
    const r = this.db.prepare('SELECT * FROM connector_config WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }
  list(): ConnectorConfig[] {
    return (this.db.prepare('SELECT * FROM connector_config ORDER BY created_at DESC').all() as Row[]).map(fromRow);
  }
  delete(id: string): void { this.db.prepare('DELETE FROM connector_config WHERE id = ?').run(id); }
}
```

- [ ] **Step 4:** Test (round-trip + list). Run all tests.

- [ ] **Step 5:** Commit

```bash
git add src/main/db/repos/target-agent-repo.ts src/main/db/repos/target-agent-repo.test.ts \
        src/main/db/repos/connector-config-repo.ts src/main/db/repos/connector-config-repo.test.ts
git commit -m "feat(db): target-agent + connector-config repos"
```

### Task 2.6: Repos — Run, CaseRun, RunConfig

**Files:** Create `src/main/db/repos/run-config-repo.ts`, `run-repo.ts`, `case-run-repo.ts` (+ tests)

- [ ] **Step 1:** `run-config-repo.ts`

```ts
import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type RunConfigInput = {
  name: string;
  targetAgentId: string;
  personaConnectorId: string;
  personaModelOverride?: string;
  judgeConnectorId: string;
  judgeModelOverride?: string;
  extractConnectorId: string;
  extractModelOverride?: string;
};

export type RunConfig = RunConfigInput & { id: string };

type Row = {
  id: string; name: string;
  target_agent_id: string;
  persona_connector_id: string; persona_model_override: string | null;
  judge_connector_id: string; judge_model_override: string | null;
  extract_connector_id: string; extract_model_override: string | null;
};

const fromRow = (r: Row): RunConfig => ({
  id: r.id, name: r.name,
  targetAgentId: r.target_agent_id,
  personaConnectorId: r.persona_connector_id,
  personaModelOverride: r.persona_model_override ?? undefined,
  judgeConnectorId: r.judge_connector_id,
  judgeModelOverride: r.judge_model_override ?? undefined,
  extractConnectorId: r.extract_connector_id,
  extractModelOverride: r.extract_model_override ?? undefined,
});

export class RunConfigRepo {
  constructor(private db: Db) {}
  insert(i: RunConfigInput): RunConfig {
    const id = newId();
    this.db.prepare(`INSERT INTO run_config
      (id, name, target_agent_id, persona_connector_id, persona_model_override,
       judge_connector_id, judge_model_override, extract_connector_id, extract_model_override)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, i.name, i.targetAgentId,
      i.personaConnectorId, i.personaModelOverride ?? null,
      i.judgeConnectorId, i.judgeModelOverride ?? null,
      i.extractConnectorId, i.extractModelOverride ?? null,
    );
    return this.findById(id)!;
  }
  findById(id: string): RunConfig | null {
    const r = this.db.prepare('SELECT * FROM run_config WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }
  list(): RunConfig[] {
    return (this.db.prepare('SELECT * FROM run_config').all() as Row[]).map(fromRow);
  }
}
```

- [ ] **Step 2:** `run-repo.ts`

```ts
import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type RunStatus = 'queued'|'running'|'completed'|'partial'|'failed'|'cancelled';

export type RunInput = {
  name: string;
  configSnapshot: Record<string, unknown>;
  targetAgentSnapshot: Record<string, unknown>;
  caseIds: string[];
};

export type Run = RunInput & {
  id: string;
  status: RunStatus;
  startedAt?: string;
  finishedAt?: string;
  stats: Record<string, unknown>;
};

type Row = {
  id: string; name: string;
  config_snapshot: string; target_agent_snapshot: string; case_ids: string;
  status: RunStatus; started_at: string | null; finished_at: string | null;
  stats: string;
};

const fromRow = (r: Row): Run => ({
  id: r.id, name: r.name,
  configSnapshot: JSON.parse(r.config_snapshot),
  targetAgentSnapshot: JSON.parse(r.target_agent_snapshot),
  caseIds: JSON.parse(r.case_ids),
  status: r.status,
  startedAt: r.started_at ?? undefined,
  finishedAt: r.finished_at ?? undefined,
  stats: JSON.parse(r.stats),
});

export class RunRepo {
  constructor(private db: Db) {}
  insert(i: RunInput): Run {
    const id = newId();
    this.db.prepare(`INSERT INTO run
      (id, name, config_snapshot, target_agent_snapshot, case_ids, status)
      VALUES (?, ?, ?, ?, ?, 'queued')`).run(
      id, i.name,
      JSON.stringify(i.configSnapshot), JSON.stringify(i.targetAgentSnapshot),
      JSON.stringify(i.caseIds),
    );
    return this.findById(id)!;
  }
  findById(id: string): Run | null {
    const r = this.db.prepare('SELECT * FROM run WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }
  list(): Run[] {
    return (this.db.prepare('SELECT * FROM run ORDER BY id DESC').all() as Row[]).map(fromRow);
  }
  markStarted(id: string): void {
    this.db.prepare(`UPDATE run SET status='running', started_at=datetime('now') WHERE id=?`).run(id);
  }
  finish(id: string, status: RunStatus, stats: Record<string, unknown>): void {
    this.db.prepare(`UPDATE run SET status=?, stats=?, finished_at=datetime('now') WHERE id=?`)
      .run(status, JSON.stringify(stats), id);
  }
}
```

- [ ] **Step 3:** `case-run-repo.ts`

```ts
import type { Db } from '../index';
import { newId } from '../../../shared/id';

export type CaseRunStatus = 'queued'|'running'|'completed'|'error'|'cancelled';

export type TranscriptTurn = {
  role: 'persona' | 'target';
  text: string;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  latencyMs?: number;
};

export type JudgeResult = {
  criteria: { id: string; passed: boolean; evidence: string }[];
  overallPass: boolean;
  score: number;
  reasoning: string;
  flags?: string[];
};

export type CaseRun = {
  id: string;
  runId: string;
  caseId: string;
  status: CaseRunStatus;
  startedAt?: string;
  finishedAt?: string;
  transcript: TranscriptTurn[];
  endReason?: string;
  judgeResult?: JudgeResult;
  overallPass?: boolean;
  score?: number;
  error?: Record<string, unknown>;
};

type Row = {
  id: string; run_id: string; case_id: string; status: CaseRunStatus;
  started_at: string | null; finished_at: string | null;
  transcript: string; end_reason: string | null;
  judge_result: string | null; overall_pass: number | null;
  score: number | null; error: string | null;
};

const fromRow = (r: Row): CaseRun => ({
  id: r.id, runId: r.run_id, caseId: r.case_id, status: r.status,
  startedAt: r.started_at ?? undefined,
  finishedAt: r.finished_at ?? undefined,
  transcript: JSON.parse(r.transcript),
  endReason: r.end_reason ?? undefined,
  judgeResult: r.judge_result ? JSON.parse(r.judge_result) : undefined,
  overallPass: r.overall_pass == null ? undefined : Boolean(r.overall_pass),
  score: r.score ?? undefined,
  error: r.error ? JSON.parse(r.error) : undefined,
});

export class CaseRunRepo {
  constructor(private db: Db) {}

  create(runId: string, caseId: string): CaseRun {
    const id = newId();
    this.db.prepare(`INSERT INTO case_run (id, run_id, case_id, status) VALUES (?, ?, ?, 'queued')`).run(id, runId, caseId);
    return this.findById(id)!;
  }
  findById(id: string): CaseRun | null {
    const r = this.db.prepare('SELECT * FROM case_run WHERE id = ?').get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }
  listByRun(runId: string): CaseRun[] {
    return (this.db.prepare('SELECT * FROM case_run WHERE run_id = ? ORDER BY id').all(runId) as Row[]).map(fromRow);
  }
  markStarted(id: string): void {
    this.db.prepare(`UPDATE case_run SET status='running', started_at=datetime('now') WHERE id=?`).run(id);
  }
  appendTurn(id: string, turn: TranscriptTurn): void {
    const cur = this.findById(id);
    if (!cur) throw new Error(`case_run ${id} not found`);
    const next = [...cur.transcript, turn];
    this.db.prepare('UPDATE case_run SET transcript=? WHERE id=?').run(JSON.stringify(next), id);
  }
  finish(id: string, args: {
    status: CaseRunStatus; endReason?: string;
    judgeResult?: JudgeResult; overallPass?: boolean; score?: number;
    error?: Record<string, unknown>;
  }): void {
    this.db.prepare(`UPDATE case_run SET
      status=?, finished_at=datetime('now'), end_reason=?,
      judge_result=?, overall_pass=?, score=?, error=?
      WHERE id=?`).run(
      args.status, args.endReason ?? null,
      args.judgeResult ? JSON.stringify(args.judgeResult) : null,
      args.overallPass == null ? null : (args.overallPass ? 1 : 0),
      args.score ?? null,
      args.error ? JSON.stringify(args.error) : null,
      id,
    );
  }
}
```

- [ ] **Step 4:** Tests for all three (round-trip + status transitions). Run.

- [ ] **Step 5:** Commit

```bash
git add src/main/db/repos/run-config-repo.ts src/main/db/repos/run-config-repo.test.ts \
        src/main/db/repos/run-repo.ts src/main/db/repos/run-repo.test.ts \
        src/main/db/repos/case-run-repo.ts src/main/db/repos/case-run-repo.test.ts
git commit -m "feat(db): run + case_run + run_config repos"
```

---

## Phase 3 — Secrets store + logger

### Task 3.1: SecretReader contract + in-memory impl for tests

**Files:** Create `src/engine/secrets.ts`, `src/engine/secrets.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { describe, it, expect } from 'vitest';
import { InMemorySecretStore } from './secrets';

describe('InMemorySecretStore', () => {
  it('writes and reads', async () => {
    const s = new InMemorySecretStore();
    await s.write('k', 'v');
    expect(await s.read('k')).toBe('v');
  });
  it('throws on missing key', async () => {
    const s = new InMemorySecretStore();
    await expect(s.read('missing')).rejects.toThrow(/missing/);
  });
});
```

- [ ] **Step 2:** Implement

```ts
import type { SecretReader } from './connectors/types';

export interface SecretStore extends SecretReader {
  write(label: string, value: string): Promise<void>;
  delete(label: string): Promise<void>;
  list(): Promise<string[]>;
}

export class InMemorySecretStore implements SecretStore {
  private m = new Map<string, string>();
  async read(label: string): Promise<string> {
    const v = this.m.get(label);
    if (v == null) throw new Error(`secret missing: ${label}`);
    return v;
  }
  async write(label: string, value: string): Promise<void> { this.m.set(label, value); }
  async delete(label: string): Promise<void> { this.m.delete(label); }
  async list(): Promise<string[]> { return [...this.m.keys()]; }
}
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/secrets.ts src/engine/secrets.test.ts
git commit -m "feat(engine): SecretStore contract + in-memory impl"
```

### Task 3.2: Keytar-backed secret store (main process)

**Files:** Create `src/main/secrets/keytar-store.ts`

- [ ] **Step 1:** Implement (no unit test — wraps keytar; covered via integration later)

```ts
import keytar from 'keytar';
import type { SecretStore } from '../../engine/secrets';

const SERVICE = 'trainai';

export class KeytarSecretStore implements SecretStore {
  async read(label: string): Promise<string> {
    const v = await keytar.getPassword(SERVICE, label);
    if (v == null) throw new Error(`secret missing: ${label}`);
    return v;
  }
  async write(label: string, value: string): Promise<void> {
    await keytar.setPassword(SERVICE, label, value);
  }
  async delete(label: string): Promise<void> {
    await keytar.deletePassword(SERVICE, label);
  }
  async list(): Promise<string[]> {
    const creds = await keytar.findCredentials(SERVICE);
    return creds.map(c => c.account);
  }
}
```

- [ ] **Step 2:** Commit

```bash
git add src/main/secrets/keytar-store.ts
git commit -m "feat(main): keytar-backed secret store"
```

### Task 3.3: JSON-lines logger with redaction

**Files:** Create `src/main/logger/index.ts`, `src/main/logger/redact.ts`, `src/main/logger/redact.test.ts`

- [ ] **Step 1:** Failing test for redaction

```ts
import { describe, it, expect } from 'vitest';
import { redactSecrets } from './redact';

describe('redactSecrets', () => {
  it('redacts known secret values found in object', () => {
    const out = redactSecrets({ headers: { Authorization: 'Bearer abc123' } }, ['abc123']);
    expect(out).toEqual({ headers: { Authorization: 'Bearer «redacted»' } });
  });
  it('redacts in nested arrays', () => {
    const out = redactSecrets({ list: [{ token: 'sek' }] }, ['sek']);
    expect(out).toEqual({ list: [{ token: '«redacted»' }] });
  });
  it('always strips Authorization header value', () => {
    const out = redactSecrets({ headers: { Authorization: 'xyz' } }, []);
    expect(out).toEqual({ headers: { Authorization: '«redacted»' } });
  });
  it('preserves non-secret data', () => {
    const out = redactSecrets({ a: 1, b: 'hi' }, ['nope']);
    expect(out).toEqual({ a: 1, b: 'hi' });
  });
});
```

- [ ] **Step 2:** Implement `redact.ts`

```ts
const REDACTED = '«redacted»';
const ALWAYS_STRIP_KEYS = new Set(['authorization', 'cookie', 'set-cookie', 'proxy-authorization']);

export function redactSecrets(value: unknown, secrets: string[]): unknown {
  const sx = secrets.filter(s => s && s.length >= 4);
  return walk(value, sx);
}

function walk(v: unknown, sx: string[]): unknown {
  if (v == null) return v;
  if (typeof v === 'string') {
    let s = v;
    for (const sec of sx) {
      if (s.includes(sec)) s = s.split(sec).join(REDACTED);
    }
    return s;
  }
  if (Array.isArray(v)) return v.map(item => walk(item, sx));
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (ALWAYS_STRIP_KEYS.has(k.toLowerCase())) out[k] = REDACTED;
      else out[k] = walk(val, sx);
    }
    return out;
  }
  return v;
}
```

- [ ] **Step 3:** Run, expect pass.

- [ ] **Step 4:** Implement `logger/index.ts`

```ts
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { redactSecrets } from './redact';

export type Level = 'debug' | 'info' | 'warn' | 'error';

let secretValues: string[] = [];
let logPath: string | null = null;

export function configureLogger(opts: { path: string; secretAccessor?: () => string[] }) {
  logPath = opts.path;
  mkdirSync(dirname(opts.path), { recursive: true });
  if (opts.secretAccessor) secretValues = opts.secretAccessor();
}

export function setSecretsForRedaction(values: string[]): void {
  secretValues = values;
}

export function log(level: Level, msg: string, data?: Record<string, unknown>): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(), level, msg,
    ...(data ? { data: redactSecrets(data, secretValues) } : {}),
  });
  if (logPath) appendFileSync(logPath, line + '\n');
  if (process.env.TRAINAI_LOG_STDOUT) console.error(line);
}

export const logger = {
  debug: (m: string, d?: Record<string, unknown>) => log('debug', m, d),
  info:  (m: string, d?: Record<string, unknown>) => log('info', m, d),
  warn:  (m: string, d?: Record<string, unknown>) => log('warn', m, d),
  error: (m: string, d?: Record<string, unknown>) => log('error', m, d),
};
```

- [ ] **Step 5:** Commit

```bash
git add src/main/logger/
git commit -m "feat(main): json-lines logger with redaction"
```

---

## Phase 4 — Templating + Target HTTP client

### Task 4.1: Template engine

**Files:** Create `src/engine/target/templating.ts`, `src/engine/target/templating.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { describe, it, expect } from 'vitest';
import { renderTemplate } from './templating';

describe('renderTemplate', () => {
  it('substitutes string placeholder JSON-escaped', () => {
    const out = renderTemplate('{"msg": "{{user_message}}"}', {
      user_message: 'hello "world"',
    });
    expect(JSON.parse(out)).toEqual({ msg: 'hello "world"' });
  });

  it('substitutes structural placeholder as JSON', () => {
    const messages = [{ role: 'user', content: 'hi' }];
    const out = renderTemplate('{"messages": {{messages}}}', { messages });
    expect(JSON.parse(out)).toEqual({ messages });
  });

  it('throws on unknown placeholder', () => {
    expect(() => renderTemplate('{"x": "{{ghost}}"}', {})).toThrow(/ghost/);
  });

  it('allows multiple placeholders', () => {
    const out = renderTemplate('{"a":"{{x}}","b":"{{y}}"}', { x: '1', y: '2' });
    expect(JSON.parse(out)).toEqual({ a: '1', b: '2' });
  });

  it('renders headers map placeholders too', () => {
    const out = renderTemplate('Bearer {{secret_token}}', { secret_token: 'abc' });
    expect(out).toBe('Bearer abc');
  });
});
```

- [ ] **Step 2:** Implement

```ts
export type TemplateContext = Record<string, unknown>;

const PLACEHOLDER = /(?<quoted>"\s*\{\{\s*(?<sname>[a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}\s*")|(?<unq>\{\{\s*(?<uname>[a-zA-Z_][a-zA-Z0-9_]*)\s*\}\})/g;

export function renderTemplate(template: string, ctx: TemplateContext): string {
  return template.replace(PLACEHOLDER, (match, _q, sname, _u, uname) => {
    const name: string = sname ?? uname;
    if (!(name in ctx)) throw new Error(`Unknown placeholder: ${name}`);
    const value = ctx[name];

    if (sname) {
      // string position: must be string-coercible, JSON-escape
      const s = typeof value === 'string' ? value : String(value);
      return JSON.stringify(s);
    }
    // unquoted: serialize JSON
    return JSON.stringify(value);
  });
}

export function validatePlaceholders(template: string, allowed: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const m of template.matchAll(PLACEHOLDER)) {
    const name = (m.groups?.['sname'] ?? m.groups?.['uname']) as string;
    if (!seen.has(name) && !allowed.has(name)) {
      errors.push(`Unknown placeholder: ${name}`);
      seen.add(name);
    }
  }
  return errors;
}
```

- [ ] **Step 3:** Run, expect pass.

- [ ] **Step 4:** Commit

```bash
git add src/engine/target/templating.ts src/engine/target/templating.test.ts
git commit -m "feat(engine): JSON-aware template engine"
```

### Task 4.2: Target client — stateless + full_history

**Files:** Create `src/engine/target/client.ts`, `src/engine/target/client.test.ts`

- [ ] **Step 1:** Failing test using `msw`

```ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { sendToTarget } from './client';
import type { TargetCallInput } from './types';
import { InMemorySecretStore } from '../secrets';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

describe('sendToTarget (full_history)', () => {
  it('sends entire history and extracts response via JSONPath', async () => {
    let captured: any;
    server.use(http.post('https://x.example/agent', async ({ request }) => {
      captured = await request.json();
      return HttpResponse.json({ choices: [{ message: { content: 'hello back' } }] });
    }));

    const input: TargetCallInput = {
      config: {
        url: 'https://x.example/agent', method: 'POST', headers: {},
        sessionMode: 'full_history',
        bodyTemplate: '{"messages": {{messages}}}',
        responseTextPath: '$.choices[0].message.content',
        timeoutMs: 5000, retries: 0, retryOnStatuses: [],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hey' }],
    };

    const result = await sendToTarget(input, new InMemorySecretStore());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.text).toBe('hello back');
    expect(captured.messages).toHaveLength(2);
  });

  it('returns target_response_path error when JSONPath does not match', async () => {
    server.use(http.post('https://x.example/agent', () =>
      HttpResponse.json({ different: 'shape' }),
    ));

    const result = await sendToTarget({
      config: {
        url: 'https://x.example/agent', method: 'POST', headers: {},
        sessionMode: 'stateless',
        bodyTemplate: '{"text": "{{user_message}}"}',
        responseTextPath: '$.choices[0].message.content',
        timeoutMs: 5000, retries: 0, retryOnStatuses: [],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }],
    }, new InMemorySecretStore());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.category).toBe('target_response_path');
  });
});
```

- [ ] **Step 2:** Implement `client.ts` (initial: no auth, no retry yet)

```ts
import { JSONPath } from 'jsonpath-plus';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import type { TargetCallInput } from './types';
import type { SecretStore } from '../secrets';
import { renderTemplate } from './templating';

export async function sendToTarget(input: TargetCallInput, _secrets: SecretStore): Promise<Result<{ text: string; status: number; latencyMs: number }, EngineError>> {
  const { config, history, sessionId } = input;
  const userMessage = history.at(-1)?.content ?? '';

  const ctx: Record<string, unknown> = {
    user_message: userMessage,
    messages: history,
    session_id: sessionId ?? '',
  };

  let body: string;
  try { body = renderTemplate(config.bodyTemplate, ctx); }
  catch (e) {
    return err({ category: 'config_invalid', field: 'bodyTemplate', reason: String(e) });
  }

  const start = Date.now();
  let resp: Response;
  try {
    resp = await fetch(config.url, {
      method: config.method,
      headers: { 'content-type': 'application/json', ...config.headers },
      body: config.method === 'POST' ? body : undefined,
      signal: input.signal,
    });
  } catch (e: unknown) {
    if ((e as { name?: string })?.name === 'AbortError') return err({ category: 'cancelled' });
    return err({ category: 'target_timeout' });
  }
  const latencyMs = Date.now() - start;

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    return err({ category: 'target_http', status: resp.status, body: text });
  }

  const json = await resp.json().catch(() => null);
  const extracted = JSONPath({ path: config.responseTextPath, json, wrap: false });
  if (typeof extracted !== 'string') {
    return err({ category: 'target_response_path', path: config.responseTextPath, payload: json });
  }
  return ok({ text: extracted, status: resp.status, latencyMs });
}
```

- [ ] **Step 3:** Run tests, expect pass.

- [ ] **Step 4:** Commit

```bash
git add src/engine/target/client.ts src/engine/target/client.test.ts
git commit -m "feat(engine): target client (no auth/retry)"
```

### Task 4.3: Target client — retry + timeout

**Files:** Modify `src/engine/target/client.ts`; add cases to `client.test.ts`

- [ ] **Step 1:** Failing tests

```ts
describe('sendToTarget retry', () => {
  it('retries on 503 then succeeds', async () => {
    let n = 0;
    server.use(http.post('https://x.example/r', () => {
      n++;
      if (n < 2) return new HttpResponse(null, { status: 503 });
      return HttpResponse.json({ out: 'ok' });
    }));
    const r = await sendToTarget({
      config: {
        url: 'https://x.example/r', method: 'POST', headers: {},
        sessionMode: 'stateless', bodyTemplate: '{"x":"{{user_message}}"}',
        responseTextPath: '$.out',
        timeoutMs: 5000, retries: 2, retryOnStatuses: [503],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }],
    }, new InMemorySecretStore());
    expect(r.ok).toBe(true); expect(n).toBe(2);
  });

  it('gives up after max retries on 4xx (not retryable)', async () => {
    server.use(http.post('https://x.example/r2', () => new HttpResponse(null, { status: 400 })));
    const r = await sendToTarget({
      config: {
        url: 'https://x.example/r2', method: 'POST', headers: {},
        sessionMode: 'stateless', bodyTemplate: '{}',
        responseTextPath: '$.out',
        timeoutMs: 5000, retries: 3, retryOnStatuses: [503],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'hi' }],
    }, new InMemorySecretStore());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.category).toBe('target_http');
  });
});
```

- [ ] **Step 2:** Update `client.ts` to add retry loop

Replace the single fetch with:

```ts
const maxAttempts = (config.retries ?? 0) + 1;
let lastErr: EngineError | null = null;
for (let attempt = 0; attempt < maxAttempts; attempt++) {
  if (attempt > 0) {
    const delay = Math.min(4000, 250 * Math.pow(2, attempt - 1)) + Math.random() * 100;
    await new Promise(r => setTimeout(r, delay));
  }
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort('timeout'), config.timeoutMs);
  let resp: Response;
  try {
    resp = await fetch(config.url, {
      method: config.method,
      headers: { 'content-type': 'application/json', ...config.headers },
      body: config.method === 'POST' ? body : undefined,
      signal: anySignal(input.signal, controller.signal),
    });
  } catch (e: unknown) {
    clearTimeout(tid);
    if (input.signal?.aborted) return err({ category: 'cancelled' });
    lastErr = { category: 'target_timeout' };
    continue;
  } finally {
    clearTimeout(tid);
  }

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    const isRetryable = config.retryOnStatuses.includes(resp.status);
    lastErr = { category: 'target_http', status: resp.status, body: text };
    if (!isRetryable) return err(lastErr);
    continue;
  }

  const latencyMs = Date.now() - start;
  const json = await resp.json().catch(() => null);
  const extracted = JSONPath({ path: config.responseTextPath, json, wrap: false });
  if (typeof extracted !== 'string') {
    return err({ category: 'target_response_path', path: config.responseTextPath, payload: json });
  }
  return ok({ text: extracted, status: resp.status, latencyMs });
}
return err(lastErr ?? { category: 'internal' });
```

And add helper:

```ts
function anySignal(...signals: (AbortSignal | undefined)[]): AbortSignal {
  const ac = new AbortController();
  for (const s of signals) {
    if (!s) continue;
    if (s.aborted) ac.abort(s.reason);
    else s.addEventListener('abort', () => ac.abort(s.reason), { once: true });
  }
  return ac.signal;
}
```

- [ ] **Step 3:** Move `const start = Date.now();` above the loop. Run tests.

- [ ] **Step 4:** Commit

```bash
git add src/engine/target/client.ts src/engine/target/client.test.ts
git commit -m "feat(engine): target client retry + timeout"
```

### Task 4.4: Target client — session_id mode

**Files:** Modify `src/engine/target/client.ts` and `client.test.ts`

- [ ] **Step 1:** Failing test

```ts
describe('sendToTarget session_id', () => {
  it('sends only last user message + session_id when sessionMode=session_id', async () => {
    let body: any;
    server.use(http.post('https://x.example/s', async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({ reply: 'ok' });
    }));
    const r = await sendToTarget({
      config: {
        url: 'https://x.example/s', method: 'POST', headers: {},
        sessionMode: 'session_id',
        bodyTemplate: '{"sid":"{{session_id}}","msg":"{{user_message}}"}',
        responseTextPath: '$.reply',
        timeoutMs: 5000, retries: 0, retryOnStatuses: [],
      },
      auth: { type: 'none' },
      history: [{ role: 'user', content: 'first' }, { role: 'assistant', content: 'a' }, { role: 'user', content: 'second' }],
      sessionId: 'sess-1',
    }, new InMemorySecretStore());
    expect(r.ok).toBe(true);
    expect(body).toEqual({ sid: 'sess-1', msg: 'second' });
  });
});
```

- [ ] **Step 2:** No code change needed — `user_message` already picks `history.at(-1)`. Confirm and ensure `sessionId` is propagated correctly.

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/target/client.test.ts
git commit -m "test(engine): target client session_id mode"
```

---

## Phase 5 — Auth resolver

### Task 5.1: Resolver — bearer, basic, api_key, custom_header

**Files:** Create `src/engine/auth/resolver.ts`, `src/engine/auth/resolver.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { describe, it, expect } from 'vitest';
import { AuthResolver } from './resolver';
import { InMemorySecretStore } from '../secrets';

describe('AuthResolver simple types', () => {
  it('none → no headers added', async () => {
    const r = new AuthResolver(new InMemorySecretStore());
    const { headers, query, secretsUsed } = await r.resolve({ type: 'none' });
    expect(headers).toEqual({}); expect(query).toEqual({}); expect(secretsUsed).toEqual([]);
  });
  it('bearer reads secret', async () => {
    const s = new InMemorySecretStore(); await s.write('tok', 'abc123');
    const r = new AuthResolver(s);
    const out = await r.resolve({ type: 'bearer', token_secret_ref: 'tok' });
    expect(out.headers).toEqual({ Authorization: 'Bearer abc123' });
    expect(out.secretsUsed).toEqual(['abc123']);
  });
  it('basic uses base64', async () => {
    const s = new InMemorySecretStore(); await s.write('pw', 'pass');
    const r = new AuthResolver(s);
    const out = await r.resolve({ type: 'basic', username: 'u', password_secret_ref: 'pw' });
    expect(out.headers['Authorization']).toBe('Basic ' + Buffer.from('u:pass').toString('base64'));
  });
  it('api_key in header', async () => {
    const s = new InMemorySecretStore(); await s.write('k', 'KEY');
    const r = new AuthResolver(s);
    const out = await r.resolve({ type: 'api_key', placement: 'header', name: 'X-Key', value_secret_ref: 'k' });
    expect(out.headers).toEqual({ 'X-Key': 'KEY' });
  });
  it('api_key in query', async () => {
    const s = new InMemorySecretStore(); await s.write('k', 'KEY');
    const r = new AuthResolver(s);
    const out = await r.resolve({ type: 'api_key', placement: 'query', name: 'key', value_secret_ref: 'k' });
    expect(out.query).toEqual({ key: 'KEY' });
  });
  it('custom_header expands {{secret:...}}', async () => {
    const s = new InMemorySecretStore(); await s.write('foo', 'bar');
    const r = new AuthResolver(s);
    const out = await r.resolve({ type: 'custom_header', header_name: 'X-Foo', value_template: 'p-{{secret:foo}}-q' });
    expect(out.headers).toEqual({ 'X-Foo': 'p-bar-q' });
    expect(out.secretsUsed).toEqual(['bar']);
  });
});
```

- [ ] **Step 2:** Implement

```ts
import type { AuthConfig } from './types';
import type { SecretReader } from '../connectors/types';

export type ResolvedAuth = {
  headers: Record<string, string>;
  query: Record<string, string>;
  secretsUsed: string[];          // raw values, used for log redaction
};

const SECRET_TPL = /\{\{\s*secret:([a-zA-Z0-9_\-.]+)\s*\}\}/g;

export class AuthResolver {
  // OAuth caches keyed by hash of (token_url + client_id + scope + audience)
  private oauthCache = new Map<string, { token: string; expiresAt: number }>();
  constructor(private secrets: SecretReader) {}

  async resolve(auth: AuthConfig): Promise<ResolvedAuth> {
    const out: ResolvedAuth = { headers: {}, query: {}, secretsUsed: [] };
    switch (auth.type) {
      case 'none': return out;
      case 'bearer': {
        const t = await this.secrets.read(auth.token_secret_ref);
        out.headers['Authorization'] = `Bearer ${t}`;
        out.secretsUsed.push(t);
        return out;
      }
      case 'basic': {
        const p = await this.secrets.read(auth.password_secret_ref);
        out.headers['Authorization'] = 'Basic ' + Buffer.from(`${auth.username}:${p}`).toString('base64');
        out.secretsUsed.push(p);
        return out;
      }
      case 'api_key': {
        const v = await this.secrets.read(auth.value_secret_ref);
        if (auth.placement === 'header') out.headers[auth.name] = v;
        else out.query[auth.name] = v;
        out.secretsUsed.push(v);
        return out;
      }
      case 'custom_header': {
        const value = await this.expandTemplate(auth.value_template, out.secretsUsed);
        out.headers[auth.header_name] = value;
        return out;
      }
      case 'oauth2_client_credentials':
      case 'oauth2_password': {
        const tok = await this.getOauthToken(auth);
        out.headers['Authorization'] = `Bearer ${tok}`;
        out.secretsUsed.push(tok);
        return out;
      }
    }
  }

  private async expandTemplate(tpl: string, secretsUsed: string[]): Promise<string> {
    const matches = [...tpl.matchAll(SECRET_TPL)];
    let result = tpl;
    for (const m of matches) {
      const label = m[1]!;
      const value = await this.secrets.read(label);
      result = result.split(m[0]).join(value);
      secretsUsed.push(value);
    }
    return result;
  }

  // OAuth implementation in next task
  protected async getOauthToken(_auth: AuthConfig): Promise<string> {
    throw new Error('not implemented');
  }
}
```

- [ ] **Step 3:** Run simple-type tests, expect pass.

- [ ] **Step 4:** Commit

```bash
git add src/engine/auth/resolver.ts src/engine/auth/resolver.test.ts
git commit -m "feat(engine): auth resolver (bearer/basic/api_key/custom_header)"
```

### Task 5.2: Resolver — OAuth2 client_credentials with cache

**Files:** Modify `src/engine/auth/resolver.ts`; extend `resolver.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { beforeAll, afterAll } from 'vitest';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

describe('AuthResolver oauth2_client_credentials', () => {
  it('fetches token (basic_header) and caches', async () => {
    let calls = 0;
    server.use(http.post('https://auth.example/token', async ({ request }) => {
      calls++;
      const auth = request.headers.get('authorization');
      expect(auth).toBe('Basic ' + Buffer.from('cid:csec').toString('base64'));
      return HttpResponse.json({ access_token: 'AT', expires_in: 3600, token_type: 'Bearer' });
    }));

    const s = new InMemorySecretStore(); await s.write('csec_ref', 'csec');
    const r = new AuthResolver(s);
    const cfg = {
      type: 'oauth2_client_credentials' as const,
      token_url: 'https://auth.example/token',
      client_id: 'cid',
      client_secret_secret_ref: 'csec_ref',
      send_as: 'basic_header' as const,
    };
    const a = await r.resolve(cfg);
    const b = await r.resolve(cfg);
    expect(a.headers.Authorization).toBe('Bearer AT');
    expect(b.headers.Authorization).toBe('Bearer AT');
    expect(calls).toBe(1); // cached
  });

  it('sends as body_form when configured', async () => {
    let captured: any;
    server.use(http.post('https://auth.example/token2', async ({ request }) => {
      captured = await request.text();
      return HttpResponse.json({ access_token: 'AT2', expires_in: 3600 });
    }));
    const s = new InMemorySecretStore(); await s.write('csec', 'sec');
    const r = new AuthResolver(s);
    await r.resolve({
      type: 'oauth2_client_credentials',
      token_url: 'https://auth.example/token2',
      client_id: 'cid', client_secret_secret_ref: 'csec',
      send_as: 'body_form', scope: 'read',
    });
    expect(captured).toContain('grant_type=client_credentials');
    expect(captured).toContain('client_id=cid');
    expect(captured).toContain('client_secret=sec');
    expect(captured).toContain('scope=read');
  });
});
```

- [ ] **Step 2:** Update `resolver.ts` — replace stub `getOauthToken` with real impl

```ts
import { createHash } from 'node:crypto';

// inside class:
protected async getOauthToken(auth: AuthConfig): Promise<string> {
  if (auth.type !== 'oauth2_client_credentials' && auth.type !== 'oauth2_password') {
    throw new Error('unexpected auth type');
  }
  const key = this.cacheKey(auth);
  const cached = this.oauthCache.get(key);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;

  const body = new URLSearchParams();
  const headers: Record<string, string> = {
    'content-type': 'application/x-www-form-urlencoded',
  };

  if (auth.type === 'oauth2_client_credentials') {
    body.set('grant_type', 'client_credentials');
    if (auth.scope) body.set('scope', auth.scope);
    if (auth.audience) body.set('audience', auth.audience);
    for (const [k, v] of Object.entries(auth.extra_params ?? {})) body.set(k, v);
    const secret = await this.secrets.read(auth.client_secret_secret_ref);
    if (auth.send_as === 'basic_header') {
      headers['Authorization'] = 'Basic ' + Buffer.from(`${auth.client_id}:${secret}`).toString('base64');
    } else {
      body.set('client_id', auth.client_id);
      body.set('client_secret', secret);
    }
  } else {
    body.set('grant_type', 'password');
    body.set('client_id', auth.client_id);
    body.set('username', auth.username);
    body.set('password', await this.secrets.read(auth.password_secret_ref));
    if (auth.client_secret_secret_ref) {
      body.set('client_secret', await this.secrets.read(auth.client_secret_secret_ref));
    }
    if (auth.scope) body.set('scope', auth.scope);
  }

  const resp = await fetch(auth.token_url, { method: 'POST', headers, body: body.toString() });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw Object.assign(new Error(`oauth_token_fetch_failed: ${resp.status} ${text}`), { __auth: true });
  }
  const j = await resp.json() as { access_token: string; expires_in?: number };
  const ttl = (j.expires_in ?? 3600) * 1000;
  this.oauthCache.set(key, { token: j.access_token, expiresAt: Date.now() + ttl });
  return j.access_token;
}

private cacheKey(auth: AuthConfig): string {
  if (auth.type !== 'oauth2_client_credentials' && auth.type !== 'oauth2_password') return '';
  const parts = [
    auth.token_url, auth.client_id,
    'scope' in auth ? auth.scope ?? '' : '',
    'audience' in auth ? auth.audience ?? '' : '',
    auth.type === 'oauth2_password' ? auth.username : '',
  ];
  return createHash('sha256').update(parts.join('|')).digest('hex');
}
```

- [ ] **Step 3:** Run tests, expect pass.

- [ ] **Step 4:** Commit

```bash
git add src/engine/auth/resolver.ts src/engine/auth/resolver.test.ts
git commit -m "feat(engine): oauth2 client_credentials + password with cache"
```

---

## Phase 6 — Connectors

### Task 6.1: ConnectorRegistry

**Files:** Create `src/engine/connectors/registry.ts`, `src/engine/connectors/registry.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { describe, it, expect } from 'vitest';
import { ConnectorRegistry } from './registry';
import type { ConnectorPlugin, LLMConnector } from './types';
import { ok } from '../result';

const fakePlugin: ConnectorPlugin = {
  manifest: {
    id: 'fake', displayName: 'Fake',
    settingsSchema: { type: 'object' } as any,
    capabilities: { jsonSchema: false, streaming: false },
  },
  create: () => ({
    chat: async () => ok({ text: 'hi', latencyMs: 1 }),
  } as LLMConnector),
};

describe('ConnectorRegistry', () => {
  it('registers and retrieves by id', () => {
    const r = new ConnectorRegistry();
    r.register(fakePlugin);
    expect(r.get('fake')).toBe(fakePlugin);
    expect(r.list()).toHaveLength(1);
  });
  it('throws on duplicate id', () => {
    const r = new ConnectorRegistry();
    r.register(fakePlugin);
    expect(() => r.register(fakePlugin)).toThrow(/already registered/);
  });
  it('returns undefined for unknown id', () => {
    const r = new ConnectorRegistry();
    expect(r.get('nope')).toBeUndefined();
  });
  it('instantiate creates a connector instance from settings', async () => {
    const r = new ConnectorRegistry();
    r.register(fakePlugin);
    const inst = r.instantiate('fake', {}, { read: async () => '' });
    const result = await inst.chat([], { model: 'm' });
    expect(result.ok).toBe(true);
  });
});
```

- [ ] **Step 2:** Implement

```ts
import type { ConnectorPlugin, LLMConnector, SecretReader } from './types';

export class ConnectorRegistry {
  private plugins = new Map<string, ConnectorPlugin>();

  register(plugin: ConnectorPlugin): void {
    if (this.plugins.has(plugin.manifest.id)) {
      throw new Error(`Connector already registered: ${plugin.manifest.id}`);
    }
    this.plugins.set(plugin.manifest.id, plugin);
  }

  get(id: string): ConnectorPlugin | undefined {
    return this.plugins.get(id);
  }

  list(): ConnectorPlugin[] {
    return [...this.plugins.values()];
  }

  instantiate(id: string, settings: unknown, secrets: SecretReader): LLMConnector {
    const plugin = this.get(id);
    if (!plugin) throw new Error(`Unknown connector: ${id}`);
    return plugin.create(settings, secrets);
  }
}
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/connectors/registry.ts src/engine/connectors/registry.test.ts
git commit -m "feat(engine): connector registry"
```

### Task 6.2: Anthropic connector — basic chat

**Files:** Create `src/engine/connectors/anthropic.ts`, `src/engine/connectors/anthropic.test.ts`

- [ ] **Step 1:** Failing test (mocks the SDK)

```ts
import { describe, it, expect, vi } from 'vitest';
import anthropicPlugin from './anthropic';
import { InMemorySecretStore } from '../secrets';

vi.mock('@anthropic-ai/sdk', () => {
  const create = vi.fn(async () => ({
    content: [{ type: 'text', text: 'reply' }],
    usage: { input_tokens: 10, output_tokens: 5 },
  }));
  return { default: vi.fn().mockImplementation(() => ({ messages: { create } })), __mockCreate: create };
});

describe('anthropic connector', () => {
  it('chat returns text', async () => {
    const s = new InMemorySecretStore(); await s.write('anthropic_key', 'sk');
    const conn = anthropicPlugin.create({ apiKey_secret_ref: 'anthropic_key' }, s);
    const r = await conn.chat(
      [{ role: 'user', content: 'hi' }],
      { model: 'claude-sonnet-4-6', maxTokens: 32 },
    );
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.value.text).toBe('reply'); expect(r.value.usage?.inputTokens).toBe(10); }
  });
});
```

- [ ] **Step 2:** Implement `anthropic.ts`

```ts
import Anthropic from '@anthropic-ai/sdk';
import type { ConnectorPlugin, LLMConnector } from './types';
import { ok, err } from '../result';

type Settings = { apiKey_secret_ref: string; baseURL?: string };

const plugin: ConnectorPlugin = {
  manifest: {
    id: 'anthropic',
    displayName: 'Anthropic (Claude)',
    settingsSchema: {
      type: 'object',
      properties: {
        apiKey_secret_ref: { type: 'string', title: 'API key (secret label)' },
        baseURL: { type: 'string', title: 'Base URL (optional)' },
      },
      required: ['apiKey_secret_ref'],
    },
    capabilities: { jsonSchema: true, streaming: false },
  },
  create(settings, secrets): LLMConnector {
    const s = settings as Settings;
    return {
      async chat(messages, opts) {
        const start = Date.now();
        let apiKey: string;
        try { apiKey = await secrets.read(s.apiKey_secret_ref); }
        catch (e) { return err({ category: 'connector_auth', provider: 'anthropic', detail: String(e) }); }

        const client = new Anthropic({ apiKey, baseURL: s.baseURL });
        const system = messages.find(m => m.role === 'system')?.content;
        const nonSystem = messages.filter(m => m.role !== 'system')
          .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));

        try {
          const resp = await client.messages.create({
            model: opts.model,
            max_tokens: opts.maxTokens ?? 1024,
            temperature: opts.temperature,
            system,
            messages: nonSystem,
          }, { signal: opts.signal });

          const text = resp.content
            .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
            .map(b => b.text).join('');

          return ok({
            text,
            usage: { inputTokens: resp.usage.input_tokens, outputTokens: resp.usage.output_tokens },
            latencyMs: Date.now() - start,
            raw: resp,
          });
        } catch (e: any) {
          if (e?.status === 429) return err({ category: 'connector_rate_limit', provider: 'anthropic', retryAfterMs: 1000 });
          if (e?.name === 'AbortError') return err({ category: 'cancelled' });
          return err({ category: 'connector_response', provider: 'anthropic', raw: { message: String(e) } });
        }
      },
    };
  },
};

export default plugin;
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/connectors/anthropic.ts src/engine/connectors/anthropic.test.ts
git commit -m "feat(engine): anthropic connector (basic chat)"
```

### Task 6.3: Anthropic connector — structured JSON output via tool use

**Files:** Modify `anthropic.ts` + add test case

- [ ] **Step 1:** Failing test

```ts
it('chat with json_schema uses tool_use and returns parsed', async () => {
  const mod = await import('@anthropic-ai/sdk');
  const create = (mod as any).__mockCreate as ReturnType<typeof vi.fn>;
  create.mockResolvedValueOnce({
    content: [{ type: 'tool_use', name: '__structured', input: { intent: 'refund' } }],
    usage: { input_tokens: 5, output_tokens: 3 },
  });

  const s = new InMemorySecretStore(); await s.write('anthropic_key', 'sk');
  const conn = anthropicPlugin.create({ apiKey_secret_ref: 'anthropic_key' }, s);
  const r = await conn.chat(
    [{ role: 'user', content: 'extract' }],
    {
      model: 'claude-sonnet-4-6', maxTokens: 32,
      responseFormat: { type: 'json_schema', schema: { type: 'object', properties: { intent: { type: 'string' } }, required: ['intent'] } as any },
    },
  );
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.value.parsed).toEqual({ intent: 'refund' });
});
```

- [ ] **Step 2:** Modify `anthropic.ts` `chat` to handle `responseFormat`

Add before the `client.messages.create` call:

```ts
const wantsSchema = opts.responseFormat && typeof opts.responseFormat === 'object' && opts.responseFormat.type === 'json_schema';
const tools = wantsSchema ? [{
  name: '__structured',
  description: 'Return the structured output requested by the user.',
  input_schema: (opts.responseFormat as any).schema,
}] : undefined;
const toolChoice = wantsSchema ? { type: 'tool' as const, name: '__structured' } : undefined;
```

Pass them in the request:

```ts
const resp = await client.messages.create({
  model: opts.model,
  max_tokens: opts.maxTokens ?? 1024,
  temperature: opts.temperature,
  system,
  messages: nonSystem,
  ...(tools ? { tools, tool_choice: toolChoice } : {}),
}, { signal: opts.signal });
```

After response, extract:

```ts
let parsed: unknown;
const toolBlock = resp.content.find((b: any) => b.type === 'tool_use' && b.name === '__structured');
if (toolBlock) parsed = (toolBlock as any).input;

const text = toolBlock
  ? JSON.stringify(parsed)
  : resp.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');

return ok({
  text, parsed,
  usage: { inputTokens: resp.usage.input_tokens, outputTokens: resp.usage.output_tokens },
  latencyMs: Date.now() - start, raw: resp,
});
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/connectors/anthropic.ts src/engine/connectors/anthropic.test.ts
git commit -m "feat(engine): anthropic structured output via tool use"
```

### Task 6.4: http-custom connector

**Files:** Create `src/engine/connectors/http-custom.ts`, `src/engine/connectors/http-custom.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import httpCustom from './http-custom';
import { InMemorySecretStore } from '../secrets';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

describe('http-custom connector', () => {
  it('makes OpenAI-style request and extracts content', async () => {
    let captured: any;
    server.use(http.post('https://llm.example/v1/chat/completions', async ({ request }) => {
      captured = await request.json();
      return HttpResponse.json({ choices: [{ message: { content: 'hi from llm' } }],
        usage: { prompt_tokens: 7, completion_tokens: 3 } });
    }));

    const s = new InMemorySecretStore(); await s.write('llm_key', 'sk');
    const conn = httpCustom.create({
      url: 'https://llm.example/v1/chat/completions',
      method: 'POST',
      headers: { Authorization: 'Bearer {{secret:llm_key}}' },
      bodyTemplate: '{"model":"{{model}}","messages":{{messages}}}',
      responseTextPath: '$.choices[0].message.content',
      inputTokensPath: '$.usage.prompt_tokens',
      outputTokensPath: '$.usage.completion_tokens',
    }, s);
    const r = await conn.chat(
      [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }],
      { model: 'gpt-4o' },
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.text).toBe('hi from llm');
      expect(r.value.usage).toEqual({ inputTokens: 7, outputTokens: 3 });
    }
    expect(captured.model).toBe('gpt-4o');
  });
});
```

- [ ] **Step 2:** Implement

```ts
import { JSONPath } from 'jsonpath-plus';
import type { ConnectorPlugin, LLMConnector } from './types';
import { ok, err } from '../result';
import { renderTemplate } from '../target/templating';

type Settings = {
  url: string;
  method: 'POST' | 'GET';
  headers: Record<string, string>;       // values may include {{secret:label}}
  bodyTemplate: string;                  // {{messages}}, {{system}}, {{model}}
  responseTextPath: string;
  inputTokensPath?: string;
  outputTokensPath?: string;
  jsonSchemaStrategy?: 'prompt' | 'openai_response_format' | 'none';
  timeoutMs?: number;
};

const SECRET_TPL = /\{\{\s*secret:([a-zA-Z0-9_\-.]+)\s*\}\}/g;

const plugin: ConnectorPlugin = {
  manifest: {
    id: 'http-custom',
    displayName: 'HTTP Custom (OpenAI-compat or proxy)',
    settingsSchema: {
      type: 'object',
      properties: {
        url: { type: 'string' },
        method: { type: 'string', enum: ['POST', 'GET'], default: 'POST' },
        headers: { type: 'object', additionalProperties: { type: 'string' } },
        bodyTemplate: { type: 'string' },
        responseTextPath: { type: 'string', default: '$.choices[0].message.content' },
        inputTokensPath: { type: 'string' },
        outputTokensPath: { type: 'string' },
        jsonSchemaStrategy: { type: 'string', enum: ['prompt', 'openai_response_format', 'none'], default: 'prompt' },
        timeoutMs: { type: 'integer', default: 60000 },
      },
      required: ['url', 'method', 'headers', 'bodyTemplate', 'responseTextPath'],
    },
    capabilities: { jsonSchema: true, streaming: false },
  },
  create(settings, secrets): LLMConnector {
    const s = settings as Settings;
    return {
      async chat(messages, opts) {
        const start = Date.now();

        const system = messages.find(m => m.role === 'system')?.content ?? '';
        const nonSystem = messages.filter(m => m.role !== 'system');
        let effectiveMessages = nonSystem;
        const strategy = s.jsonSchemaStrategy ?? 'prompt';

        if (opts.responseFormat && typeof opts.responseFormat === 'object' && opts.responseFormat.type === 'json_schema' && strategy === 'prompt') {
          const schemaText = JSON.stringify(opts.responseFormat.schema);
          effectiveMessages = [
            ...nonSystem,
            { role: 'user' as const, content: `Respond with ONLY valid JSON matching this schema:\n${schemaText}` },
          ];
        }

        let body: string;
        try {
          body = renderTemplate(s.bodyTemplate, {
            model: opts.model,
            messages: effectiveMessages,
            system,
          });
        } catch (e) {
          return err({ category: 'config_invalid', field: 'bodyTemplate', reason: String(e) });
        }

        // expand secret placeholders in headers
        const expandedHeaders: Record<string, string> = {};
        for (const [k, v] of Object.entries(s.headers)) {
          let value = v;
          for (const m of value.matchAll(SECRET_TPL)) {
            const label = m[1]!;
            try {
              const sv = await secrets.read(label);
              value = value.split(m[0]).join(sv);
            } catch (e) {
              return err({ category: 'connector_auth', provider: 'http-custom', detail: String(e) });
            }
          }
          expandedHeaders[k] = value;
        }

        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort('timeout'), s.timeoutMs ?? 60000);
        let resp: Response;
        try {
          resp = await fetch(s.url, {
            method: s.method,
            headers: { 'content-type': 'application/json', ...expandedHeaders },
            body: s.method === 'POST' ? body : undefined,
            signal: opts.signal ?? controller.signal,
          });
        } catch (e: any) {
          clearTimeout(tid);
          if (opts.signal?.aborted) return err({ category: 'cancelled' });
          return err({ category: 'connector_timeout', provider: 'http-custom' });
        } finally { clearTimeout(tid); }

        if (!resp.ok) {
          const text = await resp.text().catch(() => '');
          if (resp.status === 429) return err({ category: 'connector_rate_limit', provider: 'http-custom' });
          return err({ category: 'connector_response', provider: 'http-custom', raw: { status: resp.status, body: text } });
        }

        const json = await resp.json().catch(() => null);
        const text = JSONPath({ path: s.responseTextPath, json, wrap: false });
        if (typeof text !== 'string') {
          return err({ category: 'connector_response', provider: 'http-custom', raw: json });
        }

        const inTok = s.inputTokensPath
          ? Number(JSONPath({ path: s.inputTokensPath, json, wrap: false })) || undefined
          : undefined;
        const outTok = s.outputTokensPath
          ? Number(JSONPath({ path: s.outputTokensPath, json, wrap: false })) || undefined
          : undefined;

        let parsed: unknown;
        if (opts.responseFormat && typeof opts.responseFormat === 'object' && opts.responseFormat.type === 'json_schema') {
          try { parsed = JSON.parse(text); }
          catch { /* leave unparsed */ }
        }

        return ok({
          text, parsed,
          usage: (inTok || outTok) ? { inputTokens: inTok ?? 0, outputTokens: outTok ?? 0 } : undefined,
          latencyMs: Date.now() - start, raw: json,
        });
      },
    };
  },
};

export default plugin;
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/connectors/http-custom.ts src/engine/connectors/http-custom.test.ts
git commit -m "feat(engine): http-custom connector"
```

### Task 6.5: Register built-in plugins at boot

**Files:** Modify `src/engine/connectors/registry.ts` (add `loadBuiltins`); add test

- [ ] **Step 1:** Add to `registry.ts`

```ts
import anthropic from './anthropic';
import httpCustom from './http-custom';

export function buildDefaultRegistry(): ConnectorRegistry {
  const r = new ConnectorRegistry();
  r.register(anthropic);
  r.register(httpCustom);
  return r;
}
```

- [ ] **Step 2:** Test

```ts
import { buildDefaultRegistry } from './registry';
describe('buildDefaultRegistry', () => {
  it('contains anthropic and http-custom', () => {
    const r = buildDefaultRegistry();
    expect(r.get('anthropic')).toBeDefined();
    expect(r.get('http-custom')).toBeDefined();
  });
});
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/connectors/registry.ts src/engine/connectors/registry.test.ts
git commit -m "feat(engine): default registry bundles anthropic + http-custom"
```

---

## Phase 7 — Parsers (conversation ingestion)

### Task 7.1: Parser types + heuristic detector

**Files:** Create `src/engine/parsers/types.ts`, `src/engine/parsers/heuristic.ts`, `src/engine/parsers/heuristic.test.ts`

- [ ] **Step 1:** `types.ts`

```ts
export type CanonicalTurn = {
  speaker: 'customer' | 'agent' | 'system' | 'unknown';
  text: string;
  ts?: string;
  confidence?: number;
};

export type ParseStrategy =
  | 'structured-json' | 'structured-csv'
  | 'pattern-whatsapp' | 'pattern-slack'
  | 'llm-assisted';

export type ParseResult = {
  turns: CanonicalTurn[];
  strategy: ParseStrategy;
  warnings: string[];
  detectedFormat: string;
  parsedByModel?: string;
};

export type DetectionHint = { strategy: ParseStrategy; confidence: number };
```

- [ ] **Step 2:** Failing test for heuristic

```ts
import { describe, it, expect } from 'vitest';
import { detectFormat } from './heuristic';

describe('detectFormat', () => {
  it('detects JSON array of role/content objects', () => {
    const raw = JSON.stringify([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }]);
    expect(detectFormat(raw).strategy).toBe('structured-json');
  });
  it('detects CSV with speaker/text headers', () => {
    const raw = 'speaker,text\ncustomer,hi\nagent,hello';
    expect(detectFormat(raw).strategy).toBe('structured-csv');
  });
  it('detects WhatsApp export', () => {
    const raw = '[12/01/24, 10:23] Carlos: oi\n[12/01/24, 10:24] Bot: olá';
    expect(detectFormat(raw).strategy).toBe('pattern-whatsapp');
  });
  it('falls back to llm-assisted for free text', () => {
    expect(detectFormat('alguma conversa solta sem padrão claro').strategy).toBe('llm-assisted');
  });
});
```

- [ ] **Step 3:** Implement `heuristic.ts`

```ts
import type { DetectionHint } from './types';

const WHATSAPP_LINE = /^\[\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\]\s*[^:]+:/m;

export function detectFormat(raw: string): DetectionHint {
  const trimmed = raw.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const j = JSON.parse(trimmed);
      const arr = Array.isArray(j) ? j : Array.isArray((j as any).messages) ? (j as any).messages : null;
      if (arr && arr.length > 0) {
        const sample = arr[0];
        if (sample && typeof sample === 'object' &&
            ('role' in sample || 'speaker' in sample || 'sender' in sample) &&
            ('content' in sample || 'text' in sample || 'message' in sample)) {
          return { strategy: 'structured-json', confidence: 0.95 };
        }
      }
    } catch { /* not JSON */ }
  }

  const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? '';
  if (/(^|,)(speaker|role|from|sender)(,|$)/i.test(firstLine) &&
      /(^|,)(text|content|message)(,|$)/i.test(firstLine)) {
    return { strategy: 'structured-csv', confidence: 0.9 };
  }

  if (WHATSAPP_LINE.test(trimmed)) return { strategy: 'pattern-whatsapp', confidence: 0.9 };

  return { strategy: 'llm-assisted', confidence: 0.5 };
}
```

- [ ] **Step 4:** Run, expect pass. Commit.

```bash
git add src/engine/parsers/types.ts src/engine/parsers/heuristic.ts src/engine/parsers/heuristic.test.ts
git commit -m "feat(parsers): format heuristic detector"
```

### Task 7.2: Pattern parsers — structured-json, structured-csv, whatsapp

**Files:** Create `src/engine/parsers/patterns/{structured-json,structured-csv,whatsapp}.ts` + tests

- [ ] **Step 1:** Failing test `structured-json.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { parseStructuredJson } from './structured-json';

describe('parseStructuredJson', () => {
  it('maps role to canonical speaker', () => {
    const raw = JSON.stringify([
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: 'hello' },
    ]);
    const r = parseStructuredJson(raw);
    expect(r.turns).toEqual([
      { speaker: 'customer', text: 'hi' },
      { speaker: 'agent', text: 'hello' },
    ]);
    expect(r.strategy).toBe('structured-json');
  });
  it('supports speaker/text and sender/message variants', () => {
    const raw = JSON.stringify([
      { speaker: 'customer', text: 'a' },
      { sender: 'bot', message: 'b' },
    ]);
    const r = parseStructuredJson(raw);
    expect(r.turns[0]?.speaker).toBe('customer');
    expect(r.turns[1]?.speaker).toBe('agent');
  });
});
```

- [ ] **Step 2:** Implement

```ts
import type { CanonicalTurn, ParseResult } from '../types';

const CUSTOMER_NAMES = new Set(['user', 'customer', 'client', 'cliente', 'human']);
const AGENT_NAMES = new Set(['assistant', 'agent', 'bot', 'system_bot', 'support']);

function classifySpeaker(raw: string): CanonicalTurn['speaker'] {
  const n = raw.toLowerCase();
  if (CUSTOMER_NAMES.has(n)) return 'customer';
  if (AGENT_NAMES.has(n)) return 'agent';
  if (n === 'system') return 'system';
  return 'unknown';
}

export function parseStructuredJson(raw: string): ParseResult {
  const parsed = JSON.parse(raw);
  const arr: any[] = Array.isArray(parsed) ? parsed : parsed?.messages ?? [];
  const warnings: string[] = [];
  const turns: CanonicalTurn[] = arr.map((m, i) => {
    const speakerRaw = String(m.role ?? m.speaker ?? m.sender ?? m.from ?? 'unknown');
    const text = String(m.content ?? m.text ?? m.message ?? '');
    if (!text) warnings.push(`turn ${i}: empty text`);
    return {
      speaker: classifySpeaker(speakerRaw),
      text,
      ts: m.ts ?? m.timestamp,
    };
  });
  return { turns, strategy: 'structured-json', warnings, detectedFormat: 'structured-json' };
}
```

- [ ] **Step 3:** Failing test `structured-csv.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { parseStructuredCsv } from './structured-csv';

describe('parseStructuredCsv', () => {
  it('parses speaker/text columns', () => {
    const raw = 'speaker,text\ncustomer,hi there\nagent,"hello, how can I help?"';
    const r = parseStructuredCsv(raw);
    expect(r.turns).toEqual([
      { speaker: 'customer', text: 'hi there' },
      { speaker: 'agent', text: 'hello, how can I help?' },
    ]);
  });
});
```

- [ ] **Step 4:** Install csv parser: `npm i papaparse @types/papaparse`

- [ ] **Step 5:** Implement `structured-csv.ts`

```ts
import Papa from 'papaparse';
import type { CanonicalTurn, ParseResult } from '../types';

const CUSTOMER_NAMES = new Set(['user', 'customer', 'client', 'cliente', 'human']);
const AGENT_NAMES = new Set(['assistant', 'agent', 'bot', 'support']);

function classifySpeaker(raw: string): CanonicalTurn['speaker'] {
  const n = raw.toLowerCase();
  if (CUSTOMER_NAMES.has(n)) return 'customer';
  if (AGENT_NAMES.has(n)) return 'agent';
  if (n === 'system') return 'system';
  return 'unknown';
}

const SPEAKER_KEYS = ['speaker', 'role', 'from', 'sender'];
const TEXT_KEYS = ['text', 'content', 'message'];

function pick(row: Record<string, string>, keys: string[]): string | undefined {
  for (const k of keys) {
    const v = row[k] ?? row[k.toLowerCase()] ?? row[k.toUpperCase()];
    if (v != null) return v;
  }
  return undefined;
}

export function parseStructuredCsv(raw: string): ParseResult {
  const parsed = Papa.parse<Record<string, string>>(raw, { header: true, skipEmptyLines: true });
  const warnings: string[] = parsed.errors.map(e => `${e.row}: ${e.message}`);
  const turns: CanonicalTurn[] = parsed.data.map((row, i) => {
    const speakerRaw = pick(row, SPEAKER_KEYS) ?? 'unknown';
    const text = pick(row, TEXT_KEYS) ?? '';
    if (!text) warnings.push(`row ${i}: empty text`);
    return { speaker: classifySpeaker(speakerRaw), text };
  });
  return { turns, strategy: 'structured-csv', warnings, detectedFormat: 'structured-csv' };
}
```

- [ ] **Step 6:** Failing test `whatsapp.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { parseWhatsapp } from './whatsapp';

describe('parseWhatsapp', () => {
  it('parses lines with timestamp + sender', () => {
    const raw = [
      '[12/01/24, 10:23] Carlos: oi tudo bem',
      '[12/01/24, 10:24] Bot: olá! como posso ajudar',
      '[12/01/24, 10:25] Carlos: quero cancelar',
    ].join('\n');
    const r = parseWhatsapp(raw);
    expect(r.turns).toHaveLength(3);
    expect(r.turns[0]?.text).toBe('oi tudo bem');
    // All speakers default to unknown — UI will let user flip
    expect(r.turns.every(t => ['unknown','customer','agent'].includes(t.speaker))).toBe(true);
  });

  it('handles multi-line messages by appending to previous turn', () => {
    const raw = '[12/01/24, 10:23] Carlos: linha 1\nlinha 2\n[12/01/24, 10:24] Bot: ok';
    const r = parseWhatsapp(raw);
    expect(r.turns).toHaveLength(2);
    expect(r.turns[0]?.text).toBe('linha 1\nlinha 2');
  });
});
```

- [ ] **Step 7:** Implement `whatsapp.ts`

```ts
import type { CanonicalTurn, ParseResult } from '../types';

const LINE_RE = /^\[(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?)\]\s+([^:]+):\s?(.*)$/;

export function parseWhatsapp(raw: string): ParseResult {
  const lines = raw.split(/\r?\n/);
  const turns: CanonicalTurn[] = [];
  const senders = new Map<string, number>();

  for (const line of lines) {
    const m = LINE_RE.exec(line);
    if (m) {
      const [, , , sender, text] = m;
      senders.set(sender!.trim(), (senders.get(sender!.trim()) ?? 0) + 1);
      turns.push({ speaker: 'unknown', text: text!.trim() });
      (turns[turns.length - 1] as any).__sender = sender!.trim();
    } else if (turns.length > 0 && line.trim().length > 0) {
      turns[turns.length - 1]!.text += '\n' + line;
    }
  }

  // Heuristic: if exactly 2 senders, assume the one with shorter avg turn length is the customer
  const senderList = [...senders.keys()];
  let agentSender: string | null = null;
  let customerSender: string | null = null;
  if (senderList.length === 2) {
    const avgLen = (name: string) => {
      const filtered = turns.filter(t => (t as any).__sender === name);
      const total = filtered.reduce((acc, t) => acc + t.text.length, 0);
      return filtered.length ? total / filtered.length : 0;
    };
    const [a, b] = senderList as [string, string];
    if (avgLen(a) >= avgLen(b)) { agentSender = a; customerSender = b; }
    else { agentSender = b; customerSender = a; }
  }

  const warnings: string[] = [];
  for (const t of turns) {
    const sender = (t as any).__sender as string | undefined;
    if (sender && customerSender && agentSender) {
      t.speaker = sender === customerSender ? 'customer' : 'agent';
    } else {
      warnings.push(`unable to classify speaker for: ${(sender ?? '?').slice(0, 30)}`);
    }
    delete (t as any).__sender;
  }
  return { turns, strategy: 'pattern-whatsapp', warnings, detectedFormat: 'WhatsApp export' };
}
```

- [ ] **Step 8:** Run all parser tests. Commit.

```bash
git add src/engine/parsers/patterns/ src/engine/parsers/types.ts package.json package-lock.json
git commit -m "feat(parsers): structured-json, structured-csv, whatsapp"
```

### Task 7.3: LLM-assisted parser

**Files:** Create `src/engine/parsers/llm-assisted.ts`, `src/engine/parsers/llm-assisted.test.ts`

- [ ] **Step 1:** Failing test (uses a fake LLMConnector)

```ts
import { describe, it, expect } from 'vitest';
import { llmAssistedParse } from './llm-assisted';
import type { LLMConnector } from '../connectors/types';
import { ok } from '../result';

const fakeConn: LLMConnector = {
  chat: async () => ok({
    text: '',
    parsed: {
      turns: [
        { speaker: 'customer', text: 'oi', confidence: 0.95 },
        { speaker: 'agent', text: 'olá', confidence: 0.9 },
      ],
      detected_format: 'free-form transcript in Portuguese',
      warnings: ['line 3 ambiguous'],
    },
    latencyMs: 1,
  }),
};

describe('llmAssistedParse', () => {
  it('uses connector to extract canonical turns', async () => {
    const r = await llmAssistedParse('alguma conversa qualquer', fakeConn, 'claude-sonnet-4-6');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.turns).toHaveLength(2);
      expect(r.value.strategy).toBe('llm-assisted');
      expect(r.value.parsedByModel).toBe('claude-sonnet-4-6');
      expect(r.value.warnings).toContain('line 3 ambiguous');
    }
  });
});
```

- [ ] **Step 2:** Implement

```ts
import type { LLMConnector } from '../connectors/types';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import type { CanonicalTurn, ParseResult } from './types';

const SCHEMA = {
  type: 'object',
  required: ['turns', 'detected_format', 'warnings'],
  properties: {
    turns: {
      type: 'array',
      items: {
        type: 'object',
        required: ['speaker', 'text'],
        properties: {
          speaker: { type: 'string', enum: ['customer', 'agent', 'system', 'unknown'] },
          text: { type: 'string' },
          ts: { type: 'string' },
          confidence: { type: 'number' },
        },
      },
    },
    detected_format: { type: 'string' },
    warnings: { type: 'array', items: { type: 'string' } },
  },
} as const;

const SYSTEM_PROMPT = `You are a conversation parser. Given a raw transcript in any format, identify each turn of the dialogue, classify each as customer/agent/system/unknown, and preserve text verbatim (only normalize whitespace). Output structured JSON matching the schema. Mark uncertain classifications with confidence < 0.7.`;

export async function llmAssistedParse(
  raw: string,
  connector: LLMConnector,
  model: string,
  hint?: string,
): Promise<Result<ParseResult, EngineError>> {
  const userText = hint
    ? `Hint from user: ${hint}\n\n---\n${raw}`
    : raw;

  const r = await connector.chat(
    [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userText },
    ],
    {
      model,
      maxTokens: 4000,
      temperature: 0.1,
      responseFormat: { type: 'json_schema', schema: SCHEMA as any },
    },
  );
  if (!r.ok) return err(r.error);
  const parsed = r.value.parsed as {
    turns: CanonicalTurn[]; detected_format: string; warnings: string[];
  } | undefined;
  if (!parsed) return err({ category: 'connector_response', provider: 'parser', raw: r.value });
  return ok({
    turns: parsed.turns,
    strategy: 'llm-assisted',
    warnings: parsed.warnings,
    detectedFormat: parsed.detected_format,
    parsedByModel: model,
  });
}
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/parsers/llm-assisted.ts src/engine/parsers/llm-assisted.test.ts
git commit -m "feat(parsers): llm-assisted parser"
```

### Task 7.4: Parser facade

**Files:** Create `src/engine/parsers/index.ts`, `src/engine/parsers/index.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { describe, it, expect } from 'vitest';
import { parseConversation } from './index';
import { InMemorySecretStore } from '../secrets';
import { ok } from '../result';

const fakeConn = { chat: async () => ok({ text: '', parsed: { turns: [], detected_format: 'x', warnings: [] }, latencyMs: 1 }) };

describe('parseConversation facade', () => {
  it('routes structured-json by heuristic', async () => {
    const raw = JSON.stringify([{ role: 'user', content: 'a' }]);
    const r = await parseConversation(raw, { llmConnector: fakeConn, model: 'm' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.strategy).toBe('structured-json');
  });
  it('falls back to llm-assisted', async () => {
    const r = await parseConversation('totally free text', { llmConnector: fakeConn, model: 'm' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.strategy).toBe('llm-assisted');
  });
});
```

- [ ] **Step 2:** Implement

```ts
import type { LLMConnector } from '../connectors/types';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok } from '../result';
import { detectFormat } from './heuristic';
import { parseStructuredJson } from './patterns/structured-json';
import { parseStructuredCsv } from './patterns/structured-csv';
import { parseWhatsapp } from './patterns/whatsapp';
import { llmAssistedParse } from './llm-assisted';
import type { ParseResult } from './types';

export type ParseOptions = {
  llmConnector: LLMConnector;
  model: string;
  hint?: string;
  forceStrategy?: 'llm-assisted';
};

export async function parseConversation(raw: string, opts: ParseOptions): Promise<Result<ParseResult, EngineError>> {
  const detected = opts.forceStrategy ? { strategy: opts.forceStrategy } : detectFormat(raw);
  switch (detected.strategy) {
    case 'structured-json': return ok(parseStructuredJson(raw));
    case 'structured-csv':  return ok(parseStructuredCsv(raw));
    case 'pattern-whatsapp': return ok(parseWhatsapp(raw));
    case 'llm-assisted':
    default:
      return llmAssistedParse(raw, opts.llmConnector, opts.model, opts.hint);
  }
}

export type { ParseResult, CanonicalTurn } from './types';
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/parsers/index.ts src/engine/parsers/index.test.ts
git commit -m "feat(parsers): facade routing"
```

---

## Phase 8 — Pipeline (extract → simulate → judge)

### Task 8.1: Prompt templates

**Files:** Create `src/engine/pipeline/prompts/{extractor,persona,judge}.ts`

- [ ] **Step 1:** `extractor.ts`

```ts
export const EXTRACTOR_SYSTEM = `You analyze conversation transcripts to produce a synthetic test case for a conversational agent.

Given the transcript, you extract:
- intent: a concise sentence describing what the customer wanted.
- persona_profile: structured traits (tone, knowledge_level, emotional_state, domain_context).
- persona_system_prompt: a complete prompt to drive a persona agent simulating this customer. Write it in 2nd person ("You are a customer who...") and capture quirks, emotional state, knowledge, what they know vs don't.
- success_criteria: a list of 3-7 checkable conditions for resolution. Each has id (c1, c2, ...), description, and required (boolean).
- suggested_max_turns: integer 6-20.

CRITICAL: capture WHAT THE CUSTOMER WANTED, not what the original agent did. Ignore the resolution path the original agent took. Your output must work even if the customer's goal was never reached.

Respond with JSON only. Do not include any commentary.`;

export const EXTRACTOR_SCHEMA = {
  type: 'object',
  required: ['intent', 'persona_profile', 'persona_system_prompt', 'success_criteria', 'suggested_max_turns'],
  properties: {
    intent: { type: 'string' },
    persona_profile: {
      type: 'object',
      properties: {
        tone: { type: 'string' },
        knowledge_level: { type: 'string' },
        emotional_state: { type: 'string' },
        domain_context: { type: 'string' },
      },
    },
    persona_system_prompt: { type: 'string' },
    success_criteria: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'description', 'required'],
        properties: {
          id: { type: 'string' },
          description: { type: 'string' },
          required: { type: 'boolean' },
        },
      },
    },
    suggested_max_turns: { type: 'integer', minimum: 4, maximum: 30 },
  },
} as const;
```

- [ ] **Step 2:** `persona.ts`

```ts
export const PERSONA_TURN_SCHEMA = {
  type: 'object',
  required: ['message', 'state'],
  properties: {
    message: { type: 'string' },
    state: { type: 'string', enum: ['continue', 'satisfied', 'gave_up'] },
    state_reason: { type: 'string' },
  },
} as const;

export const PERSONA_INSTRUCTIONS_SUFFIX = `
ROLE INSTRUCTIONS:
- Speak only as the customer described above.
- Respond as a real person would — react naturally to what the agent says.
- Set state = 'satisfied' if your goal was reached.
- Set state = 'gave_up' if the agent is unhelpful, off-topic, or you've tried enough.
- Otherwise state = 'continue'.
- 'message' is what you actually say to the agent. Do NOT mention your internal state.
Respond as JSON only.`;
```

- [ ] **Step 3:** `judge.ts`

```ts
export const JUDGE_SYSTEM = `You are an impartial evaluator of a customer service conversation. You receive:
- the customer's original intent
- a list of success criteria
- the full transcript of a simulated conversation

For each criterion, output:
- passed: true/false
- evidence: short quote or paraphrase from the transcript supporting your judgment.

Compute overall_pass = all required criteria passed. Compute score = fraction of criteria passed (0-1).
Add flags from this set when applicable: ['off_topic', 'hallucination', 'loop', 'escalation_needed', 'rude_agent'].
Provide one paragraph of reasoning.

Be strict but fair. If evidence is missing, mark passed=false.

Respond with JSON only.`;

export const JUDGE_SCHEMA = {
  type: 'object',
  required: ['criteria', 'overall_pass', 'score', 'reasoning'],
  properties: {
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'passed', 'evidence'],
        properties: {
          id: { type: 'string' },
          passed: { type: 'boolean' },
          evidence: { type: 'string' },
        },
      },
    },
    overall_pass: { type: 'boolean' },
    score: { type: 'number', minimum: 0, maximum: 1 },
    reasoning: { type: 'string' },
    flags: { type: 'array', items: { type: 'string' } },
  },
} as const;
```

- [ ] **Step 4:** Commit

```bash
git add src/engine/pipeline/prompts/
git commit -m "feat(pipeline): prompt templates"
```

### Task 8.2: Extract stage

**Files:** Create `src/engine/pipeline/extract.ts`, `src/engine/pipeline/extract.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { describe, it, expect } from 'vitest';
import { extractTestCase } from './extract';
import type { LLMConnector } from '../connectors/types';
import { ok } from '../result';

const fake: LLMConnector = {
  chat: async () => ok({
    text: '',
    parsed: {
      intent: 'cancelar conta',
      persona_profile: { tone: 'firme', knowledge_level: 'medium', emotional_state: 'frustrated', domain_context: 'streaming' },
      persona_system_prompt: 'You are a customer wanting to cancel.',
      success_criteria: [
        { id: 'c1', description: 'agente confirmou cancelamento', required: true },
        { id: 'c2', description: 'agente foi cordial', required: false },
      ],
      suggested_max_turns: 10,
    },
    latencyMs: 1,
  }),
};

describe('extractTestCase', () => {
  it('returns a TestCase draft from a conversation', async () => {
    const r = await extractTestCase({
      conversation: [
        { speaker: 'customer', text: 'quero cancelar' },
        { speaker: 'agent', text: 'tudo bem, vou processar' },
      ],
      connector: fake,
      model: 'claude-sonnet-4-6',
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.intent).toBe('cancelar conta');
      expect(r.value.successCriteria).toHaveLength(2);
      expect(r.value.maxTurns).toBe(10);
    }
  });
});
```

- [ ] **Step 2:** Implement

```ts
import type { LLMConnector } from '../connectors/types';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import { EXTRACTOR_SYSTEM, EXTRACTOR_SCHEMA } from './prompts/extractor';
import type { CanonicalTurn } from '../parsers/types';
import type { SuccessCriterion } from '../../main/db/repos/test-case-repo';

export type ExtractInput = {
  conversation: CanonicalTurn[];
  connector: LLMConnector;
  model: string;
  hint?: string;
  signal?: AbortSignal;
};

export type ExtractedCase = {
  intent: string;
  personaProfile: Record<string, unknown>;
  personaSystemPrompt: string;
  successCriteria: SuccessCriterion[];
  maxTurns: number;
  rawExtractor: unknown;
};

function formatTranscript(turns: CanonicalTurn[]): string {
  return turns.map((t, i) => `[${i}] ${t.speaker}: ${t.text}`).join('\n');
}

export async function extractTestCase(input: ExtractInput): Promise<Result<ExtractedCase, EngineError>> {
  const transcript = formatTranscript(input.conversation);
  const user = input.hint
    ? `Hint: ${input.hint}\n\n--- TRANSCRIPT ---\n${transcript}`
    : transcript;

  const r = await input.connector.chat(
    [{ role: 'system', content: EXTRACTOR_SYSTEM }, { role: 'user', content: user }],
    { model: input.model, maxTokens: 3000, temperature: 0.2, signal: input.signal,
      responseFormat: { type: 'json_schema', schema: EXTRACTOR_SCHEMA as any } },
  );
  if (!r.ok) return err(r.error);
  const p = r.value.parsed as {
    intent: string;
    persona_profile: Record<string, unknown>;
    persona_system_prompt: string;
    success_criteria: SuccessCriterion[];
    suggested_max_turns: number;
  } | undefined;
  if (!p) return err({ category: 'connector_response', provider: 'extractor', raw: r.value });
  return ok({
    intent: p.intent,
    personaProfile: p.persona_profile,
    personaSystemPrompt: p.persona_system_prompt,
    successCriteria: p.success_criteria,
    maxTurns: p.suggested_max_turns,
    rawExtractor: p,
  });
}
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/pipeline/extract.ts src/engine/pipeline/extract.test.ts
git commit -m "feat(pipeline): extract stage"
```

### Task 8.3: Simulate stage — base loop

**Files:** Create `src/engine/pipeline/simulate.ts`, `src/engine/pipeline/simulate.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { describe, it, expect, vi } from 'vitest';
import { simulate, type SimulateInput } from './simulate';
import type { LLMConnector } from '../connectors/types';
import { ok } from '../result';

function scriptedPersona(scripts: { message: string; state: 'continue' | 'satisfied' | 'gave_up' }[]): LLMConnector {
  let i = 0;
  return {
    chat: async () => {
      const turn = scripts[i++]!;
      return ok({ text: '', parsed: turn, latencyMs: 1 });
    },
  };
}

const fakeTarget = vi.fn(async () => ok({ text: 'ok, processing', status: 200, latencyMs: 5 }));

describe('simulate', () => {
  it('runs persona ↔ target until satisfied', async () => {
    const persona = scriptedPersona([
      { message: 'quero cancelar', state: 'continue' },
      { message: 'obrigado!', state: 'satisfied' },
    ]);
    const input: SimulateInput = {
      personaSystemPrompt: 'You are a customer.',
      intent: 'cancelar conta',
      personaConnector: persona,
      personaModel: 'm',
      targetSend: fakeTarget,
      maxTurns: 10,
    };
    const r = await simulate(input);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.endReason).toBe('resolved_satisfied');
      expect(r.value.transcript).toHaveLength(3); // persona, target, persona
    }
  });

  it('ends with max_turns_reached when neither side gives up', async () => {
    const persona = scriptedPersona(Array(20).fill({ message: 'x', state: 'continue' }));
    const r = await simulate({
      personaSystemPrompt: 'You are a customer.',
      intent: 'i', personaConnector: persona, personaModel: 'm',
      targetSend: fakeTarget, maxTurns: 4,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.endReason).toBe('max_turns_reached');
  });
});
```

- [ ] **Step 2:** Implement

```ts
import type { LLMConnector, Message } from '../connectors/types';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import { PERSONA_TURN_SCHEMA, PERSONA_INSTRUCTIONS_SUFFIX } from './prompts/persona';
import type { TranscriptTurn } from '../../main/db/repos/case-run-repo';

export type EndReason =
  | 'resolved_satisfied' | 'gave_up' | 'max_turns_reached'
  | 'target_error' | 'persona_error' | 'target_looping' | 'cancelled';

export type TargetSend = (history: Message[]) => Promise<Result<{ text: string; status: number; latencyMs: number }, EngineError>>;

export type SimulateInput = {
  personaSystemPrompt: string;
  intent: string;
  personaConnector: LLMConnector;
  personaModel: string;
  targetSend: TargetSend;
  maxTurns: number;
  signal?: AbortSignal;
  onEvent?: (e: { kind: 'turn'; turn: TranscriptTurn } | { kind: 'end'; reason: EndReason }) => void;
};

export type SimulateResult = {
  transcript: TranscriptTurn[];
  endReason: EndReason;
};

const PERSONA_SYSTEM = (sysPrompt: string) => `${sysPrompt}${PERSONA_INSTRUCTIONS_SUFFIX}`;

export async function simulate(input: SimulateInput): Promise<Result<SimulateResult, EngineError>> {
  const { personaConnector, personaModel, targetSend, maxTurns, signal, onEvent, intent } = input;
  const transcript: TranscriptTurn[] = [];
  let endReason: EndReason = 'max_turns_reached';

  const personaMessages: Message[] = [
    { role: 'system', content: PERSONA_SYSTEM(input.personaSystemPrompt) },
    { role: 'user', content: `Your goal: ${intent}\nOpen the conversation. Respond as JSON.` },
  ];

  for (let turn = 0; turn < maxTurns; turn++) {
    if (signal?.aborted) { endReason = 'cancelled'; break; }

    // Persona turn
    const personaResp = await personaConnector.chat(personaMessages, {
      model: personaModel, temperature: 0.7, maxTokens: 600, signal,
      responseFormat: { type: 'json_schema', schema: PERSONA_TURN_SCHEMA as any },
    });
    if (!personaResp.ok) return err(personaResp.error);
    const parsed = personaResp.value.parsed as { message: string; state: 'continue'|'satisfied'|'gave_up'; state_reason?: string } | undefined;
    if (!parsed) return err({ category: 'connector_response', provider: 'persona', raw: personaResp.value });

    const personaTurn: TranscriptTurn = {
      role: 'persona', text: parsed.message, model: personaModel,
      tokensIn: personaResp.value.usage?.inputTokens,
      tokensOut: personaResp.value.usage?.outputTokens,
      latencyMs: personaResp.value.latencyMs,
    };
    transcript.push(personaTurn);
    onEvent?.({ kind: 'turn', turn: personaTurn });

    personaMessages.push({ role: 'assistant', content: JSON.stringify(parsed) });

    if (parsed.state === 'satisfied') { endReason = 'resolved_satisfied'; break; }
    if (parsed.state === 'gave_up') { endReason = 'gave_up'; break; }

    // Target turn
    const visibleHistory: Message[] = transcript.map(t => ({
      role: t.role === 'persona' ? 'user' : 'assistant',
      content: t.text,
    }));
    const targetResp = await targetSend(visibleHistory);
    if (!targetResp.ok) {
      transcript.push({ role: 'target', text: `[ERROR: ${targetResp.error.category}]`, latencyMs: 0 });
      endReason = 'target_error';
      return ok({ transcript, endReason });
    }
    const targetTurn: TranscriptTurn = {
      role: 'target', text: targetResp.value.text, latencyMs: targetResp.value.latencyMs,
    };
    transcript.push(targetTurn);
    onEvent?.({ kind: 'turn', turn: targetTurn });

    personaMessages.push({ role: 'user', content: targetResp.value.text });
  }

  onEvent?.({ kind: 'end', reason: endReason });
  return ok({ transcript, endReason });
}
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/pipeline/simulate.ts src/engine/pipeline/simulate.test.ts
git commit -m "feat(pipeline): simulate base loop"
```

### Task 8.4: Simulate — loop detection

**Files:** Modify `src/engine/pipeline/simulate.ts`, add test

- [ ] **Step 1:** Failing test

```ts
it('detects target loop and ends with target_looping', async () => {
  const persona = scriptedPersona(Array(10).fill({ message: 'ainda preciso de ajuda', state: 'continue' }));
  const repeatTarget = vi.fn(async () => ok({ text: 'desculpe, pode repetir?', status: 200, latencyMs: 1 }));
  const r = await simulate({
    personaSystemPrompt: 'p', intent: 'i', personaConnector: persona,
    personaModel: 'm', targetSend: repeatTarget, maxTurns: 10,
  });
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.value.endReason).toBe('target_looping');
});
```

- [ ] **Step 2:** Add similarity helper + detection

In `simulate.ts`, after pushing target turn:

```ts
function normalized(s: string): string { return s.toLowerCase().replace(/\s+/g, ' ').trim(); }

function jaccard(a: string, b: string): number {
  const A = new Set(normalized(a).split(' '));
  const B = new Set(normalized(b).split(' '));
  const inter = [...A].filter(x => B.has(x)).length;
  const union = new Set([...A, ...B]).size || 1;
  return inter / union;
}
```

After pushing target turn:

```ts
const prevTargets = transcript.filter(t => t.role === 'target');
if (prevTargets.length >= 2) {
  const last = prevTargets[prevTargets.length - 1]!.text;
  const prev = prevTargets[prevTargets.length - 2]!.text;
  if (jaccard(last, prev) > 0.85) {
    endReason = 'target_looping';
    break;
  }
}
```

- [ ] **Step 3:** Run all simulate tests. Commit.

```bash
git add src/engine/pipeline/simulate.ts src/engine/pipeline/simulate.test.ts
git commit -m "feat(pipeline): target loop detection"
```

### Task 8.5: Judge stage

**Files:** Create `src/engine/pipeline/judge.ts`, `src/engine/pipeline/judge.test.ts`

- [ ] **Step 1:** Failing test

```ts
import { describe, it, expect } from 'vitest';
import { judge } from './judge';
import type { LLMConnector } from '../connectors/types';
import { ok } from '../result';

const fake: LLMConnector = {
  chat: async () => ok({
    text: '',
    parsed: {
      criteria: [
        { id: 'c1', passed: true, evidence: 'turn 4: confirma' },
        { id: 'c2', passed: false, evidence: 'never offered refund' },
      ],
      overall_pass: false,
      score: 0.5,
      reasoning: 'partial',
      flags: ['off_topic'],
    },
    latencyMs: 1,
  }),
};

describe('judge', () => {
  it('produces structured verdict', async () => {
    const r = await judge({
      transcript: [
        { role: 'persona', text: 'quero cancelar', latencyMs: 0 },
        { role: 'target', text: 'ok', latencyMs: 0 },
      ],
      intent: 'cancelar',
      criteria: [
        { id: 'c1', description: 'agente confirmou', required: true },
        { id: 'c2', description: 'reembolso oferecido', required: true },
      ],
      connector: fake, model: 'm',
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.overallPass).toBe(false);
      expect(r.value.criteria).toHaveLength(2);
      expect(r.value.flags).toEqual(['off_topic']);
    }
  });
});
```

- [ ] **Step 2:** Implement

```ts
import type { LLMConnector } from '../connectors/types';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok, err } from '../result';
import { JUDGE_SYSTEM, JUDGE_SCHEMA } from './prompts/judge';
import type { JudgeResult, TranscriptTurn } from '../../main/db/repos/case-run-repo';
import type { SuccessCriterion } from '../../main/db/repos/test-case-repo';

export type JudgeInput = {
  transcript: TranscriptTurn[];
  intent: string;
  criteria: SuccessCriterion[];
  connector: LLMConnector;
  model: string;
  signal?: AbortSignal;
};

function formatTranscript(t: TranscriptTurn[]): string {
  return t.map((x, i) => `[${i}] ${x.role}: ${x.text}`).join('\n');
}

export async function judge(input: JudgeInput): Promise<Result<JudgeResult, EngineError>> {
  const user = [
    `INTENT: ${input.intent}`,
    `CRITERIA:\n${input.criteria.map(c => `- ${c.id} (${c.required ? 'required' : 'optional'}): ${c.description}`).join('\n')}`,
    `TRANSCRIPT:\n${formatTranscript(input.transcript)}`,
  ].join('\n\n');

  const r = await input.connector.chat(
    [{ role: 'system', content: JUDGE_SYSTEM }, { role: 'user', content: user }],
    { model: input.model, maxTokens: 2000, temperature: 0,
      responseFormat: { type: 'json_schema', schema: JUDGE_SCHEMA as any }, signal: input.signal },
  );
  if (!r.ok) return err(r.error);
  const p = r.value.parsed as {
    criteria: { id: string; passed: boolean; evidence: string }[];
    overall_pass: boolean; score: number; reasoning: string; flags?: string[];
  } | undefined;
  if (!p) return err({ category: 'connector_response', provider: 'judge', raw: r.value });
  return ok({
    criteria: p.criteria,
    overallPass: p.overall_pass,
    score: p.score,
    reasoning: p.reasoning,
    flags: p.flags,
  });
}
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/pipeline/judge.ts src/engine/pipeline/judge.test.ts
git commit -m "feat(pipeline): judge stage"
```

### Task 8.6: Orchestrator (single case)

**Files:** Create `src/engine/orchestrator.ts`, `src/engine/orchestrator.test.ts`

- [ ] **Step 1:** Failing test (integration with mocks)

```ts
import { describe, it, expect, vi } from 'vitest';
import { runCase } from './orchestrator';
import type { LLMConnector } from './connectors/types';
import { ok } from './result';

const persona: LLMConnector = {
  chat: async () => ok({ text: '', parsed: { message: 'oi', state: 'satisfied' }, latencyMs: 1 }),
};
const judgeConn: LLMConnector = {
  chat: async () => ok({
    text: '',
    parsed: {
      criteria: [{ id: 'c1', passed: true, evidence: 'turn 0' }],
      overall_pass: true, score: 1, reasoning: 'ok',
    },
    latencyMs: 1,
  }),
};

describe('runCase orchestrator', () => {
  it('runs simulate then judge and returns combined result', async () => {
    const targetSend = vi.fn(async () => ok({ text: 'ok', status: 200, latencyMs: 1 }));
    const r = await runCase({
      testCase: {
        intent: 'cancelar',
        personaSystemPrompt: 'You are a customer.',
        successCriteria: [{ id: 'c1', description: 'agente respondeu', required: true }],
        maxTurns: 5,
      },
      personaConnector: persona,
      personaModel: 'm',
      judgeConnector: judgeConn,
      judgeModel: 'm',
      targetSend,
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.endReason).toBe('resolved_satisfied');
      expect(r.value.judgeResult?.overallPass).toBe(true);
      expect(r.value.transcript).toHaveLength(1);
    }
  });
});
```

- [ ] **Step 2:** Implement

```ts
import type { LLMConnector } from './connectors/types';
import type { Result } from './result';
import type { EngineError } from './errors';
import { ok, err } from './result';
import { simulate, type EndReason, type TargetSend } from './pipeline/simulate';
import { judge } from './pipeline/judge';
import type { JudgeResult, TranscriptTurn } from '../main/db/repos/case-run-repo';
import type { SuccessCriterion } from '../main/db/repos/test-case-repo';

export type RunCaseInput = {
  testCase: {
    intent: string;
    personaSystemPrompt: string;
    successCriteria: SuccessCriterion[];
    maxTurns: number;
  };
  personaConnector: LLMConnector;
  personaModel: string;
  judgeConnector: LLMConnector;
  judgeModel: string;
  targetSend: TargetSend;
  signal?: AbortSignal;
  onEvent?: (e: { kind: 'turn'; turn: TranscriptTurn } | { kind: 'end'; reason: EndReason } | { kind: 'judged'; judgeResult: JudgeResult }) => void;
};

export type RunCaseResult = {
  transcript: TranscriptTurn[];
  endReason: EndReason;
  judgeResult?: JudgeResult;
};

export async function runCase(input: RunCaseInput): Promise<Result<RunCaseResult, EngineError>> {
  const sim = await simulate({
    personaSystemPrompt: input.testCase.personaSystemPrompt,
    intent: input.testCase.intent,
    personaConnector: input.personaConnector,
    personaModel: input.personaModel,
    targetSend: input.targetSend,
    maxTurns: input.testCase.maxTurns,
    signal: input.signal,
    onEvent: input.onEvent,
  });
  if (!sim.ok) return err(sim.error);

  const j = await judge({
    transcript: sim.value.transcript,
    intent: input.testCase.intent,
    criteria: input.testCase.successCriteria,
    connector: input.judgeConnector,
    model: input.judgeModel,
    signal: input.signal,
  });
  if (!j.ok) return ok({ transcript: sim.value.transcript, endReason: sim.value.endReason });

  input.onEvent?.({ kind: 'judged', judgeResult: j.value });
  return ok({ transcript: sim.value.transcript, endReason: sim.value.endReason, judgeResult: j.value });
}
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/orchestrator.ts src/engine/orchestrator.test.ts
git commit -m "feat(engine): orchestrator (runCase)"
```

### Task 8.7: Batch orchestrator with concurrency

**Files:** Modify `src/engine/orchestrator.ts` to add `runBatch`; add test

- [ ] **Step 1:** Failing test

```ts
it('runBatch processes cases with limited concurrency', async () => {
  const targetSend = vi.fn(async () => ok({ text: 'ok', status: 200, latencyMs: 1 }));
  const testCases = Array.from({ length: 5 }, (_, i) => ({
    id: `case-${i}`,
    intent: 'x', personaSystemPrompt: 'p',
    successCriteria: [{ id: 'c1', description: 'd', required: true }],
    maxTurns: 1,
  }));
  const events: string[] = [];
  const r = await runBatch({
    cases: testCases,
    personaConnector: persona, personaModel: 'm',
    judgeConnector: judgeConn, judgeModel: 'm',
    targetSendFor: () => targetSend,
    concurrency: 2,
    onEvent: e => events.push(`${e.kind}:${'caseId' in e ? e.caseId : ''}`),
  });
  expect(r.ok).toBe(true);
  if (r.ok) {
    expect(r.value).toHaveLength(5);
    expect(r.value.every(x => x.result.ok)).toBe(true);
  }
});
```

- [ ] **Step 2:** Add to `orchestrator.ts`

```ts
export type BatchInput = {
  cases: ({ id: string } & RunCaseInput['testCase'])[];
  personaConnector: LLMConnector;
  personaModel: string;
  judgeConnector: LLMConnector;
  judgeModel: string;
  targetSendFor: (caseId: string) => TargetSend;
  concurrency?: number;
  signal?: AbortSignal;
  onEvent?: (e:
    | { kind: 'case_start'; caseId: string }
    | { kind: 'case_event'; caseId: string; inner: Parameters<NonNullable<RunCaseInput['onEvent']>>[0] }
    | { kind: 'case_done'; caseId: string; result: Result<RunCaseResult, EngineError> }
  ) => void;
};

export type BatchItem = { caseId: string; result: Result<RunCaseResult, EngineError> };

export async function runBatch(input: BatchInput): Promise<Result<BatchItem[], EngineError>> {
  const concurrency = Math.max(1, input.concurrency ?? 3);
  const results: BatchItem[] = [];
  const queue = [...input.cases];

  const workers = Array.from({ length: concurrency }, async () => {
    while (queue.length > 0) {
      const tc = queue.shift()!;
      if (input.signal?.aborted) {
        results.push({ caseId: tc.id, result: err({ category: 'cancelled' }) });
        continue;
      }
      input.onEvent?.({ kind: 'case_start', caseId: tc.id });
      const r = await runCase({
        testCase: tc,
        personaConnector: input.personaConnector, personaModel: input.personaModel,
        judgeConnector: input.judgeConnector, judgeModel: input.judgeModel,
        targetSend: input.targetSendFor(tc.id),
        signal: input.signal,
        onEvent: e => input.onEvent?.({ kind: 'case_event', caseId: tc.id, inner: e }),
      });
      results.push({ caseId: tc.id, result: r });
      input.onEvent?.({ kind: 'case_done', caseId: tc.id, result: r });
    }
  });

  await Promise.all(workers);
  return ok(results);
}
```

- [ ] **Step 3:** Run, expect pass. Commit.

```bash
git add src/engine/orchestrator.ts src/engine/orchestrator.test.ts
git commit -m "feat(engine): batch orchestrator with concurrency"
```

---

## Phase 9 — Main process + IPC

### Task 9.1: IPC channels + shared types

**Files:** Create `src/shared/ipc-channels.ts`, `src/shared/types.ts`

- [ ] **Step 1:** `src/shared/ipc-channels.ts`

```ts
export const IPC = {
  // Conversations
  ConversationList:   'conversation:list',
  ConversationImport: 'conversation:import',
  ConversationDelete: 'conversation:delete',

  // TestCase
  TestCaseList:    'testCase:list',
  TestCaseCreate:  'testCase:create',
  TestCaseUpdate:  'testCase:update',
  TestCaseDelete:  'testCase:delete',
  TestCaseExtract: 'testCase:extract',

  // TargetAgent
  TargetAgentList:   'targetAgent:list',
  TargetAgentCreate: 'targetAgent:create',
  TargetAgentUpdate: 'targetAgent:update',
  TargetAgentDelete: 'targetAgent:delete',
  TargetAgentSmokeTest: 'targetAgent:smokeTest',
  TargetAgentTestToken: 'targetAgent:testToken',

  // Connectors
  ConnectorPluginList:  'connector:plugins',
  ConnectorConfigList:  'connectorConfig:list',
  ConnectorConfigCreate:'connectorConfig:create',
  ConnectorConfigDelete:'connectorConfig:delete',
  ConnectorConfigValidate: 'connectorConfig:validate',

  // Runs
  RunList:   'run:list',
  RunCreate: 'run:create',
  RunStart:  'run:start',
  RunCancel: 'run:cancel',
  RunGet:    'run:get',
  CaseRunListByRun: 'caseRun:listByRun',

  // Secrets
  SecretList:  'secret:list',
  SecretWrite: 'secret:write',
  SecretDelete:'secret:delete',
} as const;

export const EVT = {
  RunEvent: 'run:event',   // streaming
} as const;
```

- [ ] **Step 2:** `src/shared/types.ts` — re-export entity DTOs for renderer use

```ts
export type { Conversation, ParsedTurn } from '../main/db/repos/conversation-repo';
export type { TestCase, TestCaseInput, SuccessCriterion } from '../main/db/repos/test-case-repo';
export type { TargetAgent, TargetAgentInput } from '../main/db/repos/target-agent-repo';
export type { ConnectorConfig, ConnectorConfigInput } from '../main/db/repos/connector-config-repo';
export type { RunConfig, RunConfigInput } from '../main/db/repos/run-config-repo';
export type { Run, RunStatus } from '../main/db/repos/run-repo';
export type { CaseRun, TranscriptTurn, JudgeResult, CaseRunStatus } from '../main/db/repos/case-run-repo';

export type RunEvent =
  | { runId: string; kind: 'run_started' }
  | { runId: string; kind: 'case_start'; caseId: string; caseRunId: string }
  | { runId: string; kind: 'turn'; caseRunId: string; turn: import('../main/db/repos/case-run-repo').TranscriptTurn }
  | { runId: string; kind: 'case_done'; caseRunId: string; status: 'completed'|'error'|'cancelled'; score?: number; pass?: boolean }
  | { runId: string; kind: 'run_done'; stats: Record<string, unknown> };
```

- [ ] **Step 3:** Commit

```bash
git add src/shared/
git commit -m "feat(shared): IPC channels + DTO types"
```

### Task 9.2: Preload bridge

**Files:** Create `src/main/preload.ts`, `src/renderer/global.d.ts`

- [ ] **Step 1:** Implement `preload.ts`

```ts
import { contextBridge, ipcRenderer } from 'electron';

const api = {
  invoke: <T = unknown>(channel: string, payload?: unknown) =>
    ipcRenderer.invoke(channel, payload) as Promise<T>,
  on: (channel: string, listener: (data: unknown) => void) => {
    const wrapped = (_: unknown, data: unknown) => listener(data);
    ipcRenderer.on(channel, wrapped);
    return () => ipcRenderer.removeListener(channel, wrapped);
  },
};

contextBridge.exposeInMainWorld('api', api);
export type Api = typeof api;
```

- [ ] **Step 2:** `src/renderer/global.d.ts`

```ts
import type { Api } from '../main/preload';
declare global {
  interface Window { api: Api; }
}
export {};
```

- [ ] **Step 3:** Commit

```bash
git add src/main/preload.ts src/renderer/global.d.ts
git commit -m "feat(main): preload contextBridge"
```

### Task 9.3: Main entry, window lifecycle, DB bootstrap

**Files:** Create `src/main/index.ts`, `src/main/app-context.ts`

- [ ] **Step 1:** `src/main/app-context.ts`

```ts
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
```

- [ ] **Step 2:** `src/main/index.ts`

```ts
import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { buildAppContext } from './app-context';
import { registerIpcHandlers } from './ipc/handlers';

let ctx: ReturnType<typeof buildAppContext> | null = null;

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280, height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    backgroundColor: '#0b0b0d',
  });
  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  }
  return win;
}

app.whenReady().then(() => {
  ctx = buildAppContext();
  registerIpcHandlers(ctx);
  const win = createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
```

- [ ] **Step 3:** Commit

```bash
git add src/main/app-context.ts src/main/index.ts
git commit -m "feat(main): app bootstrap + window"
```

### Task 9.4: IPC handlers — CRUD + secrets

**Files:** Create `src/main/ipc/handlers.ts`

- [ ] **Step 1:** Implement (long but straightforward — registers handlers for each IPC channel)

```ts
import { ipcMain } from 'electron';
import { IPC } from '../../shared/ipc-channels';
import type { AppContext } from '../app-context';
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

  // RunCreate/RunStart/RunCancel handlers — implemented in Task 9.5 (run-coordinator)
}
```

- [ ] **Step 2:** Commit (handlers compile; behavioural coverage via integration test in Phase 12)

```bash
git add src/main/ipc/handlers.ts
git commit -m "feat(ipc): CRUD + secret handlers"
```

### Task 9.5: Run coordinator (engine wiring) + streaming events

**Files:** Create `src/main/ipc/run-coordinator.ts`; modify `handlers.ts`

- [ ] **Step 1:** Implement `run-coordinator.ts`

```ts
import { BrowserWindow } from 'electron';
import type { AppContext } from '../app-context';
import { EVT } from '../../shared/ipc-channels';
import type { RunEvent } from '../../shared/types';
import { ConnectorConfigRepo } from '../db/repos/connector-config-repo';
import { TargetAgentRepo } from '../db/repos/target-agent-repo';
import { TestCaseRepo } from '../db/repos/test-case-repo';
import { RunRepo } from '../db/repos/run-repo';
import { CaseRunRepo } from '../db/repos/case-run-repo';
import { runBatch } from '../../engine/orchestrator';
import { sendToTarget } from '../../engine/target/client';
import { AuthResolver } from '../../engine/auth/resolver';
import type { Message } from '../../engine/connectors/types';
import { ok } from '../../engine/result';

type CreateRunPayload = {
  name: string;
  targetAgentId: string;
  caseIds: string[];
  personaConnectorId: string;
  personaModel: string;
  judgeConnectorId: string;
  judgeModel: string;
  concurrency?: number;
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
    const conns = new ConnectorConfigRepo(this.ctx.db);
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
    const payload = run.configSnapshot as unknown as CreateRunPayload;

    const conns = new ConnectorConfigRepo(this.ctx.db);
    const cases = new TestCaseRepo(this.ctx.db);
    const personaCfg = conns.findById(payload.personaConnectorId)!;
    const judgeCfg = conns.findById(payload.judgeConnectorId)!;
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

    const abort = new AbortController();
    aborters.set(runId, abort);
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
      targetSendFor: () => async (history: Message[]) => {
        const auth = await authResolver.resolve(agentSnap.authConfig);
        const mergedHeaders = { ...auth.headers, ...agentSnap.httpConfig.headers };
        const cfg = { ...agentSnap.httpConfig, headers: mergedHeaders };
        return sendToTarget({ config: cfg, auth: agentSnap.authConfig, history, signal: abort.signal }, this.ctx.secrets);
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
        } else if (e.kind === 'case_done') {
          const crId = caseRunIdByCase.get(e.caseId)!;
          const r = e.result;
          if (r.ok) {
            this.caseRuns.finish(crId, {
              status: 'completed', endReason: r.value.endReason,
              judgeResult: r.value.judgeResult,
              overallPass: r.value.judgeResult?.overallPass,
              score: r.value.judgeResult?.score,
            });
            this.emit({ runId, kind: 'case_done', caseRunId: crId, status: 'completed',
              score: r.value.judgeResult?.score, pass: r.value.judgeResult?.overallPass });
          } else {
            this.caseRuns.finish(crId, { status: 'error', error: r.error as unknown as Record<string, unknown> });
            this.emit({ runId, kind: 'case_done', caseRunId: crId, status: 'error' });
          }
        }
      },
    });

    aborters.delete(runId);
    const status = result.ok ? this.computeRunStatus(runId) : 'failed';
    const stats = result.ok ? this.computeStats(runId) : {};
    this.runs.finish(runId, status, stats);
    this.emit({ runId, kind: 'run_done', stats });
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
```

- [ ] **Step 2:** Wire into `handlers.ts`

```ts
import { RunCoordinator } from './run-coordinator';

// at end of registerIpcHandlers:
const coord = new RunCoordinator(ctx);
ipcMain.handle(IPC.RunCreate, (_e, p) => coord.create(p));
ipcMain.handle(IPC.RunStart, (_e, id: string) => { void coord.start(id); return { ok: true }; });
ipcMain.handle(IPC.RunCancel, (_e, id: string) => coord.cancel(id));
```

- [ ] **Step 3:** Commit

```bash
git add src/main/ipc/handlers.ts src/main/ipc/run-coordinator.ts
git commit -m "feat(main): run coordinator wiring engine + streaming events"
```

### Task 9.6: Smoke/validate handlers (target + connector)

**Files:** Modify `src/main/ipc/handlers.ts`

- [ ] **Step 1:** Add handlers

```ts
import { sendToTarget } from '../../engine/target/client';
import { AuthResolver } from '../../engine/auth/resolver';

ipcMain.handle(IPC.TargetAgentSmokeTest, async (_e, payload: { httpConfig: any; authConfig: any }) => {
  const resolver = new AuthResolver(ctx.secrets);
  const auth = await resolver.resolve(payload.authConfig);
  const mergedHeaders = { ...auth.headers, ...payload.httpConfig.headers };
  return sendToTarget({
    config: { ...payload.httpConfig, headers: mergedHeaders },
    auth: payload.authConfig,
    history: [{ role: 'user', content: 'hello, this is a smoke test' }],
  }, ctx.secrets);
});

ipcMain.handle(IPC.TargetAgentTestToken, async (_e, payload: { authConfig: any }) => {
  const resolver = new AuthResolver(ctx.secrets);
  try { await resolver.resolve(payload.authConfig); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e) }; }
});

ipcMain.handle(IPC.ConnectorConfigValidate, async (_e, payload: { type: string; settings: any }) => {
  const conn = ctx.registry.instantiate(payload.type, payload.settings, ctx.secrets);
  return conn.chat([{ role: 'user', content: 'ping' }], { model: payload.settings.model ?? 'claude-haiku-4-5-20251001', maxTokens: 5 });
});
```

- [ ] **Step 2:** Commit

```bash
git add src/main/ipc/handlers.ts
git commit -m "feat(ipc): smoke test + validate handlers"
```

---

## Phase 10 — Renderer shell

### Task 10.1: React entry, router, theme

**Files:** Create `src/renderer/main.tsx`, `src/renderer/App.tsx`, `src/renderer/theme.css`

- [ ] **Step 1:** `main.tsx`

```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import './theme.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter><App /></HashRouter>
  </React.StrictMode>,
);
```

- [ ] **Step 2:** `theme.css`

```css
:root {
  --bg: #0b0b0d;
  --bg-2: #15151a;
  --bg-3: #1d1d24;
  --border: #2a2a33;
  --fg: #e6e6ea;
  --fg-2: #a6a6b0;
  --accent: #7aa2f7;
  --good: #84c987;
  --bad: #e57373;
  --warn: #d6b969;
}
html, body, #root { height: 100%; }
body {
  margin: 0; background: var(--bg); color: var(--fg);
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', system-ui, sans-serif;
}
* { box-sizing: border-box; }
button { background: var(--bg-3); color: var(--fg); border: 1px solid var(--border); padding: 6px 12px; border-radius: 6px; cursor: pointer; }
button:hover { background: #25252e; }
input, textarea, select { background: var(--bg-2); color: var(--fg); border: 1px solid var(--border); padding: 6px 10px; border-radius: 6px; font: inherit; }
```

- [ ] **Step 3:** `App.tsx`

```tsx
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { CasesView } from './views/Cases';
import { AgentsView } from './views/Agents';
import { ConnectorsView } from './views/Connectors';
import { RunsView } from './views/Runs';
import { CompareView } from './views/Compare';
import { SettingsView } from './views/Settings';

const NAV = [
  { to: '/cases', label: 'Cases' },
  { to: '/agents', label: 'Agents' },
  { to: '/connectors', label: 'Connectors' },
  { to: '/runs', label: 'Runs' },
  { to: '/compare', label: 'Compare' },
  { to: '/settings', label: 'Settings' },
];

export default function App() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', height: '100vh' }}>
      <aside style={{ borderRight: '1px solid var(--border)', padding: 12, background: 'var(--bg-2)' }}>
        <h2 style={{ margin: '4px 0 18px', fontSize: 18 }}>TrainAI</h2>
        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {NAV.map(n => (
            <NavLink key={n.to} to={n.to} style={({ isActive }) => ({
              padding: '6px 10px', borderRadius: 6, textDecoration: 'none',
              color: isActive ? 'var(--fg)' : 'var(--fg-2)',
              background: isActive ? 'var(--bg-3)' : 'transparent',
            })}>{n.label}</NavLink>
          ))}
        </nav>
      </aside>
      <main style={{ overflow: 'auto', padding: 24 }}>
        <Routes>
          <Route path="/" element={<Navigate to="/cases" replace />} />
          <Route path="/cases/*" element={<CasesView />} />
          <Route path="/agents/*" element={<AgentsView />} />
          <Route path="/connectors/*" element={<ConnectorsView />} />
          <Route path="/runs/*" element={<RunsView />} />
          <Route path="/compare" element={<CompareView />} />
          <Route path="/settings" element={<SettingsView />} />
        </Routes>
      </main>
    </div>
  );
}
```

- [ ] **Step 4:** Stub each view: create `src/renderer/views/{Cases,Agents,Connectors,Runs,Compare,Settings}/index.tsx` each exporting a placeholder

```tsx
// e.g. src/renderer/views/Cases/index.tsx
export function CasesView() { return <h1>Cases</h1>; }
```

(Repeat for Agents, Connectors, Runs, Compare, Settings — each with its own `index.tsx`.)

- [ ] **Step 5:** Run `npm run dev`, verify window opens with sidebar.

- [ ] **Step 6:** Commit

```bash
git add src/renderer/
git commit -m "feat(renderer): shell with router + stubs"
```

### Task 10.2: Typed IPC client + run-event hook

**Files:** Create `src/renderer/ipc/client.ts`, `src/renderer/hooks/useRunEvents.ts`

- [ ] **Step 1:** `client.ts`

```ts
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
```

- [ ] **Step 2:** `useRunEvents.ts`

```ts
import { useEffect } from 'react';
import { ipc } from '../ipc/client';
import type { RunEvent } from '../../shared/types';

export function useRunEvents(handler: (e: RunEvent) => void, runId?: string): void {
  useEffect(() => {
    return ipc.onRunEvent(e => { if (!runId || e.runId === runId) handler(e); });
  }, [handler, runId]);
}
```

- [ ] **Step 3:** Commit

```bash
git add src/renderer/ipc/client.ts src/renderer/hooks/useRunEvents.ts
git commit -m "feat(renderer): typed IPC client + run-event hook"
```

---

## Phase 11 — UI Views

### Task 11.1: Cases view — list + import dialog

**Files:** Modify `src/renderer/views/Cases/index.tsx`; create `ImportDialog.tsx`, `CaseList.tsx`, `ParsePreview.tsx`

- [ ] **Step 1:** `Cases/index.tsx`

```tsx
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
```

- [ ] **Step 2:** `ImportDialog.tsx`

```tsx
import { useState } from 'react';
import { ipc } from '../../ipc/client';
import { ParsePreview } from './ParsePreview';

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [raw, setRaw] = useState('');
  const [parsed, setParsed] = useState<{ turns: any[]; strategy: string; warnings: string[]; detectedFormat: string } | null>(null);
  const [title, setTitle] = useState('');
  const [parsing, setParsing] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    const text = await f.text();
    setRaw(text); setTitle(f.name);
  }

  async function doParse() {
    setParsing(true);
    try {
      const res = await window.api.invoke<{ ok: boolean; value?: any; error?: any }>('conversation:parse', { raw });
      if ((res as any).ok && (res as any).value) setParsed((res as any).value);
      else alert('Parse failed: ' + JSON.stringify((res as any).error));
    } finally { setParsing(false); }
  }

  async function save() {
    if (!parsed) return;
    await ipc.conversations.import({
      title: title || 'Untitled',
      sourceFormat: mode,
      parsedTurns: parsed.turns,
      parseStrategy: parsed.strategy,
      parseWarnings: parsed.warnings,
    });
    onClose();
  }

  return (
    <div style={overlay}>
      <div style={panel}>
        <h2>Import conversation</h2>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <button onClick={() => setMode('file')} style={mode === 'file' ? activeBtn : {}}>File</button>
          <button onClick={() => setMode('paste')} style={mode === 'paste' ? activeBtn : {}}>Paste</button>
        </div>
        <input placeholder="Title" value={title} onChange={e => setTitle(e.target.value)} style={{ width: '100%', marginBottom: 12 }} />
        {mode === 'file' ? (
          <input type="file" accept=".csv,.json,.jsonl,.txt,.md" onChange={handleFile} />
        ) : (
          <textarea value={raw} onChange={e => setRaw(e.target.value)} rows={10} style={{ width: '100%' }} />
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button onClick={doParse} disabled={!raw || parsing}>{parsing ? 'Parsing…' : 'Parse'}</button>
          <button onClick={onClose}>Cancel</button>
        </div>
        {parsed && (
          <>
            <ParsePreview parsed={parsed} onUpdate={setParsed} />
            <button onClick={save} style={{ marginTop: 12 }}>Save conversation</button>
          </>
        )}
      </div>
    </div>
  );
}

const overlay: React.CSSProperties = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 };
const panel: React.CSSProperties = { background: 'var(--bg-2)', padding: 24, borderRadius: 8, width: 720, maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--border)' };
const activeBtn: React.CSSProperties = { background: 'var(--accent)', color: '#000' };
```

- [ ] **Step 3:** Add `conversation:parse` handler in `handlers.ts`

```ts
import { parseConversation } from '../../engine/parsers';
import { ConnectorConfigRepo } from '../db/repos/connector-config-repo';

ipcMain.handle('conversation:parse', async (_e, { raw, connectorId, model, hint }: { raw: string; connectorId?: string; model?: string; hint?: string }) => {
  const conns = new ConnectorConfigRepo(ctx.db);
  // For heuristic-only path we still need a connector for fallback; pick first if not specified
  const cfg = connectorId ? conns.findById(connectorId) : conns.list()[0];
  if (!cfg) return { ok: false, error: 'no connector configured' };
  const llm = ctx.registry.instantiate(cfg.type, cfg.settings, ctx.secrets);
  return parseConversation(raw, { llmConnector: llm, model: model ?? 'claude-sonnet-4-6', hint });
});
```

- [ ] **Step 4:** `ParsePreview.tsx`

```tsx
type Parsed = { turns: { speaker: string; text: string; confidence?: number }[]; warnings: string[]; detectedFormat: string };
export function ParsePreview({ parsed, onUpdate }: { parsed: Parsed; onUpdate: (p: Parsed) => void }) {
  function flip(i: number) {
    const turns = parsed.turns.map((t, idx) => idx === i ? { ...t, speaker: t.speaker === 'agent' ? 'customer' : 'agent' } : t);
    onUpdate({ ...parsed, turns });
  }
  function setSpeaker(i: number, sp: string) {
    const turns = parsed.turns.map((t, idx) => idx === i ? { ...t, speaker: sp } : t);
    onUpdate({ ...parsed, turns });
  }

  return (
    <div style={{ marginTop: 16, border: '1px solid var(--border)', borderRadius: 6, padding: 12 }}>
      <div style={{ marginBottom: 8 }}>
        <strong>Detected:</strong> {parsed.detectedFormat} · {parsed.turns.length} turns
        {parsed.warnings.length > 0 && <span style={{ color: 'var(--warn)', marginLeft: 8 }}>⚠ {parsed.warnings.length} warnings</span>}
      </div>
      <div style={{ maxHeight: 280, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {parsed.turns.map((t, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 80px', gap: 8, alignItems: 'start' }}>
            <select value={t.speaker} onChange={e => setSpeaker(i, e.target.value)}>
              <option>customer</option><option>agent</option><option>system</option><option>unknown</option>
            </select>
            <div style={{ background: 'var(--bg-3)', padding: 6, borderRadius: 4 }}>{t.text}</div>
            <button onClick={() => flip(i)}>↔ flip</button>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 5:** `CaseList.tsx`

```tsx
import type { Conversation, TestCase } from '../../../shared/types';
import { ipc } from '../../ipc/client';

export function CaseList({ cases, conversations, onEdit, onRefresh }: {
  cases: TestCase[]; conversations: Conversation[];
  onEdit: (c: TestCase) => void; onRefresh: () => void;
}) {
  async function extract(convId: string) {
    const conns = await ipc.connectors.list();
    if (conns.length === 0) { alert('Configure a connector first'); return; }
    const conn = conns[0]!;
    await ipc.cases.extract(convId, { connectorId: conn.id, model: 'claude-sonnet-4-6' });
    onRefresh();
  }

  return (
    <div>
      <section>
        <h3 style={{ marginTop: 0 }}>Conversations ({conversations.length})</h3>
        <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {conversations.map(c => (
            <li key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: 'var(--bg-2)', borderRadius: 6 }}>
              <span>{c.title} <small style={{ color: 'var(--fg-2)' }}>({c.parseStrategy})</small></span>
              <button onClick={() => extract(c.id)}>Extract case</button>
            </li>
          ))}
        </ul>
      </section>
      <section style={{ marginTop: 24 }}>
        <h3>Test Cases ({cases.length})</h3>
        <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {cases.map(c => (
            <li key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 8, background: 'var(--bg-2)', borderRadius: 6 }}>
              <span>{c.title} — <em style={{ color: 'var(--fg-2)' }}>{c.intent}</em></span>
              <button onClick={() => onEdit(c)}>Edit</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
```

- [ ] **Step 6:** Add IPC handler `testCase:extract` in `handlers.ts`

```ts
import { extractTestCase } from '../../engine/pipeline/extract';
import { ConversationRepo } from '../db/repos/conversation-repo';

ipcMain.handle(IPC.TestCaseExtract, async (_e, p: { conversationId: string; connectorId: string; model: string; hint?: string }) => {
  const convs = new ConversationRepo(ctx.db);
  const conv = convs.findById(p.conversationId);
  if (!conv) throw new Error('conversation not found');
  const conns = new ConnectorConfigRepo(ctx.db);
  const cfg = conns.findById(p.connectorId);
  if (!cfg) throw new Error('connector not found');
  const llm = ctx.registry.instantiate(cfg.type, cfg.settings, ctx.secrets);
  const r = await extractTestCase({
    conversation: conv.parsedTurns.map(t => ({ speaker: t.speaker as any, text: t.text })),
    connector: llm, model: p.model, hint: p.hint,
  });
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return cases.insert({
    conversationId: p.conversationId,
    title: conv.title,
    intent: r.value.intent,
    personaProfile: r.value.personaProfile,
    personaSystemPrompt: r.value.personaSystemPrompt,
    successCriteria: r.value.successCriteria,
    maxTurns: r.value.maxTurns,
    extractionMetadata: { model: p.model, hint: p.hint ?? null },
  });
});
```

- [ ] **Step 7:** `CaseEditor.tsx`

```tsx
import { useState } from 'react';
import type { TestCase } from '../../../shared/types';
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
  function updateCriterion(i: number, patch: Partial<TestCase['successCriteria'][number]>) {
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
```

- [ ] **Step 8:** Run dev, exercise Import → Parse → Save → Extract → Edit. Commit.

```bash
git add src/renderer/views/Cases/ src/main/ipc/handlers.ts
git commit -m "feat(ui): cases view — import, parse, extract, edit"
```

### Task 11.2: Agents view — wizard (HTTP + Auth + Smoke + Map)

**Files:** Create `src/renderer/views/Agents/{index,AgentList,AgentWizard,AuthForm,JsonPathPicker}.tsx`

- [ ] **Step 1:** `Agents/index.tsx`

```tsx
import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import type { TargetAgent } from '../../../shared/types';
import { AgentList } from './AgentList';
import { AgentWizard } from './AgentWizard';

export function AgentsView() {
  const [agents, setAgents] = useState<TargetAgent[]>([]);
  const [editing, setEditing] = useState<Partial<TargetAgent> | null>(null);
  async function refresh() { setAgents(await ipc.agents.list()); }
  useEffect(() => { void refresh(); }, []);

  return (
    <div>
      <header style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h1>Target Agents</h1>
        <button onClick={() => setEditing({})}>+ New agent</button>
      </header>
      <AgentList agents={agents} onEdit={setEditing} onRefresh={refresh} />
      {editing && <AgentWizard initial={editing} onClose={() => { setEditing(null); void refresh(); }} />}
    </div>
  );
}
```

- [ ] **Step 2:** `AgentList.tsx`

```tsx
import type { TargetAgent } from '../../../shared/types';
import { ipc } from '../../ipc/client';
export function AgentList({ agents, onEdit, onRefresh }: { agents: TargetAgent[]; onEdit: (a: TargetAgent) => void; onRefresh: () => void }) {
  return (
    <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {agents.map(a => (
        <li key={a.id} style={{ padding: 10, background: 'var(--bg-2)', borderRadius: 6, display: 'flex', justifyContent: 'space-between' }}>
          <span><strong>{a.name}</strong> {a.versionTag && <small style={{ color: 'var(--fg-2)' }}>v{a.versionTag}</small>} <small style={{ color: 'var(--fg-2)' }}>{a.httpConfig.url}</small></span>
          <span>
            <button onClick={() => onEdit(a)}>Edit</button>
            <button style={{ marginLeft: 6 }} onClick={async () => { await ipc.agents.delete(a.id); onRefresh(); }}>Delete</button>
          </span>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 3:** `AuthForm.tsx`

```tsx
import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import type { AuthConfig } from '../../../engine/auth/types';

const TYPES: AuthConfig['type'][] = ['none','bearer','basic','api_key','oauth2_client_credentials','oauth2_password','custom_header'];

export function AuthForm({ value, onChange }: { value: AuthConfig; onChange: (v: AuthConfig) => void }) {
  const [secrets, setSecrets] = useState<string[]>([]);
  useEffect(() => { void ipc.secrets.list().then(setSecrets); }, []);

  function setType(t: AuthConfig['type']) {
    const defaults: Record<typeof t, AuthConfig> = {
      none: { type: 'none' },
      bearer: { type: 'bearer', token_secret_ref: '' },
      basic: { type: 'basic', username: '', password_secret_ref: '' },
      api_key: { type: 'api_key', placement: 'header', name: '', value_secret_ref: '' },
      oauth2_client_credentials: { type: 'oauth2_client_credentials', token_url: '', client_id: '', client_secret_secret_ref: '', send_as: 'basic_header' },
      oauth2_password: { type: 'oauth2_password', token_url: '', client_id: '', username: '', password_secret_ref: '' },
      custom_header: { type: 'custom_header', header_name: '', value_template: '' },
    } as any;
    onChange(defaults[t]);
  }

  const update = <K extends keyof AuthConfig>(patch: Partial<AuthConfig>) => onChange({ ...value, ...patch } as AuthConfig);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <label>Type
        <select value={value.type} onChange={e => setType(e.target.value as any)}>
          {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </label>
      {value.type === 'bearer' && (
        <label>Token secret
          <select value={value.token_secret_ref} onChange={e => update({ token_secret_ref: e.target.value } as any)}>
            <option value="">— select —</option>{secrets.map(s => <option key={s}>{s}</option>)}
          </select>
        </label>
      )}
      {value.type === 'basic' && (
        <>
          <label>Username<input value={value.username} onChange={e => update({ username: e.target.value } as any)} /></label>
          <label>Password secret<select value={value.password_secret_ref} onChange={e => update({ password_secret_ref: e.target.value } as any)}>
            <option value="">— select —</option>{secrets.map(s => <option key={s}>{s}</option>)}
          </select></label>
        </>
      )}
      {value.type === 'api_key' && (
        <>
          <label>Placement<select value={value.placement} onChange={e => update({ placement: e.target.value as any } as any)}>
            <option value="header">header</option><option value="query">query</option>
          </select></label>
          <label>Name<input value={value.name} onChange={e => update({ name: e.target.value } as any)} /></label>
          <label>Value secret<select value={value.value_secret_ref} onChange={e => update({ value_secret_ref: e.target.value } as any)}>
            <option value="">— select —</option>{secrets.map(s => <option key={s}>{s}</option>)}
          </select></label>
        </>
      )}
      {value.type === 'oauth2_client_credentials' && (
        <>
          <label>Token URL<input value={value.token_url} onChange={e => update({ token_url: e.target.value } as any)} /></label>
          <label>Client ID<input value={value.client_id} onChange={e => update({ client_id: e.target.value } as any)} /></label>
          <label>Client secret<select value={value.client_secret_secret_ref} onChange={e => update({ client_secret_secret_ref: e.target.value } as any)}>
            <option value="">— select —</option>{secrets.map(s => <option key={s}>{s}</option>)}
          </select></label>
          <label>Scope<input value={value.scope ?? ''} onChange={e => update({ scope: e.target.value } as any)} /></label>
          <label>Send as<select value={value.send_as} onChange={e => update({ send_as: e.target.value as any } as any)}>
            <option value="basic_header">basic header</option><option value="body_form">body form</option>
          </select></label>
        </>
      )}
      {value.type === 'custom_header' && (
        <>
          <label>Header name<input value={value.header_name} onChange={e => update({ header_name: e.target.value } as any)} /></label>
          <label>Value template (supports {'{{secret:label}}'})<input value={value.value_template} onChange={e => update({ value_template: e.target.value } as any)} /></label>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 4:** `JsonPathPicker.tsx`

```tsx
import { useState } from 'react';
export function JsonPathPicker({ json, onPick }: { json: unknown; onPick: (path: string) => void }) {
  const [path, setPath] = useState('$');
  function render(value: unknown, p: string, depth = 0): JSX.Element {
    if (value == null) return <span style={{ color: 'var(--fg-2)' }}>null</span>;
    if (typeof value !== 'object') return (
      <span style={{ cursor: 'pointer', color: 'var(--good)' }} onClick={() => { setPath(p); onPick(p); }}>{JSON.stringify(value)}</span>
    );
    const entries = Array.isArray(value) ? value.map((v, i) => [i, v] as const) : Object.entries(value);
    return (
      <div style={{ marginLeft: depth * 12 }}>
        {entries.map(([k, v]) => {
          const childPath = Array.isArray(value) ? `${p}[${k}]` : `${p}.${k}`;
          return (
            <div key={String(k)}>
              <span style={{ color: 'var(--fg-2)' }}>{String(k)}:</span> {render(v, childPath, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <div>
      <div style={{ marginBottom: 4 }}>Selected: <code>{path}</code></div>
      <div style={{ background: 'var(--bg-3)', padding: 8, borderRadius: 4, maxHeight: 220, overflow: 'auto', fontFamily: 'monospace', fontSize: 12 }}>
        {render(json, '$')}
      </div>
    </div>
  );
}
```

- [ ] **Step 5:** `AgentWizard.tsx`

```tsx
import { useState } from 'react';
import { ipc } from '../../ipc/client';
import { AuthForm } from './AuthForm';
import { JsonPathPicker } from './JsonPathPicker';
import type { TargetAgent } from '../../../shared/types';

const DEFAULT_HTTP = {
  url: '', method: 'POST' as const, headers: {} as Record<string, string>,
  sessionMode: 'full_history' as const,
  bodyTemplate: '{"messages": {{messages}}}',
  responseTextPath: '$.choices[0].message.content',
  timeoutMs: 30000, retries: 1, retryOnStatuses: [429, 502, 503, 504],
};

export function AgentWizard({ initial, onClose }: { initial: Partial<TargetAgent>; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initial.name ?? '');
  const [http, setHttp] = useState(initial.httpConfig ?? DEFAULT_HTTP);
  const [auth, setAuth] = useState(initial.authConfig ?? { type: 'none' as const });
  const [smokeResult, setSmokeResult] = useState<any>(null);
  const [tokenOk, setTokenOk] = useState<boolean | null>(null);

  async function testToken() {
    const r = await ipc.agents.testToken(auth);
    setTokenOk(r.ok);
    if (!r.ok) alert('Token fetch failed: ' + r.error);
  }
  async function smokeTest() {
    const r = await ipc.agents.smokeTest(http, auth);
    setSmokeResult(r);
  }
  async function save() {
    if (initial.id) await ipc.agents.update(initial.id, { name, httpConfig: http, authConfig: auth });
    else await ipc.agents.create({ name, httpConfig: http, authConfig: auth });
    onClose();
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
      <div style={{ background: 'var(--bg-2)', padding: 24, borderRadius: 8, width: 780, maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--border)' }}>
        <h2>{initial.id ? 'Edit' : 'New'} agent</h2>
        <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
          {['HTTP','Auth','Smoke','Map'].map((label, i) => (
            <button key={label} onClick={() => setStep(i)} style={{ background: step === i ? 'var(--accent)' : 'var(--bg-3)', color: step === i ? '#000' : 'var(--fg)' }}>{i + 1}. {label}</button>
          ))}
        </div>

        {step === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label>Name<input value={name} onChange={e => setName(e.target.value)} /></label>
            <label>URL<input value={http.url} onChange={e => setHttp({ ...http, url: e.target.value })} /></label>
            <label>Method<select value={http.method} onChange={e => setHttp({ ...http, method: e.target.value as any })}>
              <option>POST</option><option>GET</option></select></label>
            <label>Session mode<select value={http.sessionMode} onChange={e => setHttp({ ...http, sessionMode: e.target.value as any })}>
              <option value="full_history">full_history</option><option value="session_id">session_id</option><option value="stateless">stateless</option></select></label>
            <label>Body template<textarea value={http.bodyTemplate} onChange={e => setHttp({ ...http, bodyTemplate: e.target.value })} rows={6} style={{ fontFamily: 'monospace' }} /></label>
            <label>Headers (JSON)
              <textarea value={JSON.stringify(http.headers, null, 2)}
                onChange={e => { try { setHttp({ ...http, headers: JSON.parse(e.target.value) }); } catch {} }}
                rows={4} style={{ fontFamily: 'monospace' }} />
            </label>
          </div>
        )}

        {step === 1 && (
          <div>
            <AuthForm value={auth} onChange={setAuth} />
            {auth.type.startsWith('oauth2') && (
              <button onClick={testToken} style={{ marginTop: 8 }}>Test fetch token</button>
            )}
            {tokenOk === true && <div style={{ color: 'var(--good)', marginTop: 6 }}>✓ Token fetched</div>}
          </div>
        )}

        {step === 2 && (
          <div>
            <button onClick={smokeTest}>Send "hello, this is a smoke test"</button>
            {smokeResult && (
              <pre style={{ background: 'var(--bg-3)', padding: 8, borderRadius: 4, fontSize: 12, marginTop: 8, maxHeight: 280, overflow: 'auto' }}>
                {JSON.stringify(smokeResult, null, 2)}
              </pre>
            )}
          </div>
        )}

        {step === 3 && smokeResult?.ok && (
          <div>
            <p>Click a value in the response to pick its JSONPath:</p>
            <JsonPathPicker json={(smokeResult.value as any)?.text ?? smokeResult.value} onPick={p => setHttp({ ...http, responseTextPath: p })} />
            <div style={{ marginTop: 8 }}>Response path: <code>{http.responseTextPath}</code></div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button onClick={save} disabled={!name || !http.url}>Save</button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 6:** Run dev, exercise wizard end-to-end. Commit.

```bash
git add src/renderer/views/Agents/
git commit -m "feat(ui): agents wizard (http + auth + smoke + map)"
```

### Task 11.3: Connectors view — list + form

**Files:** Create `src/renderer/views/Connectors/{index,SchemaForm}.tsx`

- [ ] **Step 1:** `Connectors/index.tsx`

```tsx
import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import { SchemaForm } from './SchemaForm';
import type { ConnectorConfig } from '../../../shared/types';

export function ConnectorsView() {
  const [plugins, setPlugins] = useState<{ id: string; displayName: string; settingsSchema: any }[]>([]);
  const [configs, setConfigs] = useState<ConnectorConfig[]>([]);
  const [creating, setCreating] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [settings, setSettings] = useState<any>({});
  const [validation, setValidation] = useState<any>(null);

  async function refresh() {
    setPlugins(await ipc.connectors.plugins());
    setConfigs(await ipc.connectors.list());
  }
  useEffect(() => { void refresh(); }, []);

  async function save() {
    if (!creating) return;
    await ipc.connectors.create({ type: creating, name, settings, secretRefs: {} });
    setCreating(null); setName(''); setSettings({}); setValidation(null); void refresh();
  }
  async function validate() { setValidation(await ipc.connectors.validate(creating!, settings)); }

  return (
    <div>
      <h1>Connectors</h1>
      <h3>Configured</h3>
      <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {configs.map(c => (
          <li key={c.id} style={{ padding: 8, background: 'var(--bg-2)', borderRadius: 6, display: 'flex', justifyContent: 'space-between' }}>
            <span>{c.name} <small style={{ color: 'var(--fg-2)' }}>({c.type})</small></span>
            <button onClick={async () => { await ipc.connectors.delete(c.id); refresh(); }}>Delete</button>
          </li>
        ))}
      </ul>
      <h3>+ New</h3>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {plugins.map(p => (
          <button key={p.id} onClick={() => setCreating(p.id)} style={{ background: creating === p.id ? 'var(--accent)' : 'var(--bg-3)', color: creating === p.id ? '#000' : 'var(--fg)' }}>{p.displayName}</button>
        ))}
      </div>
      {creating && (
        <div style={{ marginTop: 12, padding: 12, border: '1px solid var(--border)', borderRadius: 6 }}>
          <label>Name<input value={name} onChange={e => setName(e.target.value)} /></label>
          <SchemaForm schema={plugins.find(p => p.id === creating)!.settingsSchema} value={settings} onChange={setSettings} />
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <button onClick={validate}>Validate</button>
            <button onClick={save} disabled={!name}>Save</button>
            <button onClick={() => setCreating(null)}>Cancel</button>
          </div>
          {validation && <pre style={{ background: 'var(--bg-3)', padding: 8, fontSize: 12, marginTop: 8, maxHeight: 200, overflow: 'auto' }}>{JSON.stringify(validation, null, 2)}</pre>}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2:** `SchemaForm.tsx` — render JSON schema as fields

```tsx
export function SchemaForm({ schema, value, onChange }: { schema: any; value: any; onChange: (v: any) => void }) {
  if (schema?.type !== 'object' || !schema.properties) return <em>Unsupported schema</em>;
  const props = schema.properties as Record<string, any>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {Object.entries(props).map(([k, prop]: [string, any]) => {
        const t = prop.type;
        const v = value?.[k] ?? '';
        const update = (next: any) => onChange({ ...value, [k]: next });
        if (prop.enum) return (
          <label key={k}>{prop.title ?? k}
            <select value={v} onChange={e => update(e.target.value)}>
              {!prop.default && <option value="">—</option>}
              {prop.enum.map((e: string) => <option key={e} value={e}>{e}</option>)}
            </select>
          </label>
        );
        if (t === 'string') return <label key={k}>{prop.title ?? k}<input value={v} onChange={e => update(e.target.value)} /></label>;
        if (t === 'integer' || t === 'number') return <label key={k}>{prop.title ?? k}<input type="number" value={v} onChange={e => update(Number(e.target.value))} /></label>;
        if (t === 'boolean') return <label key={k}><input type="checkbox" checked={!!v} onChange={e => update(e.target.checked)} /> {prop.title ?? k}</label>;
        if (t === 'object') return (
          <label key={k}>{prop.title ?? k} (JSON)
            <textarea value={JSON.stringify(v ?? {}, null, 2)} onChange={e => { try { update(JSON.parse(e.target.value)); } catch {} }} rows={4} style={{ fontFamily: 'monospace' }} />
          </label>
        );
        return null;
      })}
    </div>
  );
}
```

- [ ] **Step 3:** Run, exercise create flow. Commit.

```bash
git add src/renderer/views/Connectors/
git commit -m "feat(ui): connectors view + auto schema form"
```

### Task 11.4: Runs view — list + new run + live view + inspector

**Files:** Create `src/renderer/views/Runs/{index,NewRunDialog,RunLive,RunInspector,CaseRunRow}.tsx`

- [ ] **Step 1:** `Runs/index.tsx`

```tsx
import { useEffect, useState } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { ipc } from '../../ipc/client';
import type { Run } from '../../../shared/types';
import { NewRunDialog } from './NewRunDialog';
import { RunLive } from './RunLive';

export function RunsView() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [creating, setCreating] = useState(false);
  const nav = useNavigate();
  async function refresh() { setRuns(await ipc.runs.list()); }
  useEffect(() => { void refresh(); }, []);

  return (
    <Routes>
      <Route index element={
        <div>
          <header style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <h1>Runs</h1>
            <button onClick={() => setCreating(true)}>+ New run</button>
          </header>
          <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {runs.map(r => (
              <li key={r.id} style={{ padding: 8, background: 'var(--bg-2)', borderRadius: 6, display: 'flex', justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => nav(`/runs/${r.id}`)}>
                <span><strong>{r.name}</strong> <small style={{ color: 'var(--fg-2)' }}>{r.status}</small></span>
                <span>{r.caseIds.length} cases</span>
              </li>
            ))}
          </ul>
          {creating && <NewRunDialog onClose={() => { setCreating(false); void refresh(); }} onStarted={id => { setCreating(false); nav(`/runs/${id}`); }} />}
        </div>
      } />
      <Route path=":id" element={<RunLive />} />
    </Routes>
  );
}
```

- [ ] **Step 2:** `NewRunDialog.tsx`

```tsx
import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import type { TestCase, TargetAgent, ConnectorConfig } from '../../../shared/types';

export function NewRunDialog({ onClose, onStarted }: { onClose: () => void; onStarted: (id: string) => void }) {
  const [agents, setAgents] = useState<TargetAgent[]>([]);
  const [cases, setCases] = useState<TestCase[]>([]);
  const [conns, setConns] = useState<ConnectorConfig[]>([]);
  const [name, setName] = useState('Run ' + new Date().toISOString().slice(0, 16));
  const [targetId, setTargetId] = useState('');
  const [pId, setPid] = useState(''); const [pModel, setPModel] = useState('claude-sonnet-4-6');
  const [jId, setJid] = useState(''); const [jModel, setJModel] = useState('claude-sonnet-4-6');
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    Promise.all([ipc.agents.list(), ipc.cases.list(), ipc.connectors.list()]).then(([a, c, cn]) => {
      setAgents(a); setCases(c); setConns(cn);
    });
  }, []);

  async function start() {
    const { id } = await ipc.runs.create({
      name, targetAgentId: targetId, caseIds: [...picked],
      personaConnectorId: pId, personaModel: pModel,
      judgeConnectorId: jId, judgeModel: jModel,
      concurrency: 3,
    });
    await ipc.runs.start(id);
    onStarted(id);
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
      <div style={{ background: 'var(--bg-2)', padding: 24, borderRadius: 8, width: 720, maxHeight: '90vh', overflow: 'auto', border: '1px solid var(--border)' }}>
        <h2>New run</h2>
        <label>Name<input value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Target agent<select value={targetId} onChange={e => setTargetId(e.target.value)}>
          <option value="">—</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select></label>
        <fieldset style={{ marginTop: 8 }}>
          <legend>Persona</legend>
          <select value={pId} onChange={e => setPid(e.target.value)}><option value="">—</option>{conns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <input placeholder="model" value={pModel} onChange={e => setPModel(e.target.value)} />
        </fieldset>
        <fieldset style={{ marginTop: 8 }}>
          <legend>Judge</legend>
          <select value={jId} onChange={e => setJid(e.target.value)}><option value="">—</option>{conns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <input placeholder="model" value={jModel} onChange={e => setJModel(e.target.value)} />
        </fieldset>
        <h3>Cases</h3>
        <div style={{ maxHeight: 200, overflow: 'auto', border: '1px solid var(--border)', padding: 8, borderRadius: 4 }}>
          {cases.map(c => (
            <label key={c.id} style={{ display: 'block' }}>
              <input type="checkbox" checked={picked.has(c.id)} onChange={e => {
                const next = new Set(picked);
                e.target.checked ? next.add(c.id) : next.delete(c.id);
                setPicked(next);
              }} /> {c.title}
            </label>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button onClick={start} disabled={!targetId || !pId || !jId || picked.size === 0}>Start</button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3:** `RunLive.tsx`

```tsx
import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { ipc } from '../../ipc/client';
import type { Run, CaseRun, RunEvent } from '../../../shared/types';
import { useRunEvents } from '../../hooks/useRunEvents';

export function RunLive() {
  const { id } = useParams<{ id: string }>();
  const [run, setRun] = useState<Run | null>(null);
  const [caseRuns, setCaseRuns] = useState<CaseRun[]>([]);
  const [active, setActive] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!id) return;
    setRun(await ipc.runs.get(id));
    setCaseRuns(await ipc.runs.caseRuns(id));
  }, [id]);
  useEffect(() => { void refresh(); }, [refresh]);

  useRunEvents(useCallback((e: RunEvent) => {
    if (e.kind === 'turn') {
      setCaseRuns(prev => prev.map(c => c.id === e.caseRunId ? { ...c, transcript: [...c.transcript, e.turn] } : c));
    } else if (e.kind === 'case_done' || e.kind === 'case_start' || e.kind === 'run_done') {
      void refresh();
    }
  }, [refresh]), id);

  const activeCr = caseRuns.find(c => c.id === active) ?? caseRuns.find(c => c.status === 'running') ?? caseRuns[0];

  if (!run) return <div>Loading…</div>;
  return (
    <div>
      <header style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
        <h1>{run.name}</h1>
        <span>
          <strong>Status:</strong> {run.status} ·
          <button onClick={() => id && ipc.runs.cancel(id)} disabled={run.status !== 'running'}>Cancel</button>
        </span>
      </header>
      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 12, height: 'calc(100vh - 160px)' }}>
        <div style={{ overflow: 'auto', border: '1px solid var(--border)', borderRadius: 6, padding: 4 }}>
          {caseRuns.map(c => {
            const mark = c.status === 'completed' ? (c.overallPass ? '✓' : '✗') :
                          c.status === 'running' ? '↻' : c.status === 'error' ? '!' : '⏸';
            return (
              <div key={c.id} onClick={() => setActive(c.id)}
                style={{ padding: 6, cursor: 'pointer', background: active === c.id ? 'var(--bg-3)' : 'transparent', borderRadius: 4 }}>
                <span style={{ color: c.overallPass ? 'var(--good)' : c.status === 'error' ? 'var(--bad)' : 'var(--fg-2)' }}>{mark}</span> {c.caseId.slice(0, 8)} <small>{c.status}</small>
                {c.score != null && <small style={{ float: 'right' }}>{(c.score * 100).toFixed(0)}%</small>}
              </div>
            );
          })}
        </div>
        <div style={{ overflow: 'auto', border: '1px solid var(--border)', borderRadius: 6, padding: 12 }}>
          {activeCr ? (
            <>
              <h3>{activeCr.caseId} — {activeCr.status}</h3>
              {activeCr.transcript.map((t, i) => (
                <div key={i} style={{ marginBottom: 6, padding: 8, background: 'var(--bg-3)', borderRadius: 4 }}>
                  <small style={{ color: 'var(--fg-2)' }}>{t.role}</small>
                  <div>{t.text}</div>
                </div>
              ))}
              {activeCr.judgeResult && (
                <div style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                  <strong>Judge:</strong> {activeCr.overallPass ? '✓ PASS' : '✗ FAIL'} · score {(activeCr.score! * 100).toFixed(0)}%
                  {activeCr.judgeResult.criteria.map(c => (
                    <div key={c.id}>{c.passed ? '✓' : '✗'} {c.id}: <em>{c.evidence}</em></div>
                  ))}
                  <p style={{ color: 'var(--fg-2)' }}>{activeCr.judgeResult.reasoning}</p>
                </div>
              )}
            </>
          ) : <em>No case selected</em>}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4:** Run dev, exercise full flow (import → extract → run). Commit.

```bash
git add src/renderer/views/Runs/
git commit -m "feat(ui): runs view + live streaming"
```

### Task 11.5: Compare view + Settings view

**Files:** Modify `src/renderer/views/Compare/index.tsx`, `Settings/index.tsx`

- [ ] **Step 1:** `Compare/index.tsx`

```tsx
import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';
import type { Run, CaseRun } from '../../../shared/types';

export function CompareView() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [a, setA] = useState(''); const [b, setB] = useState('');
  const [aRuns, setARuns] = useState<CaseRun[]>([]); const [bRuns, setBRuns] = useState<CaseRun[]>([]);
  useEffect(() => { void ipc.runs.list().then(setRuns); }, []);
  useEffect(() => { if (a) void ipc.runs.caseRuns(a).then(setARuns); }, [a]);
  useEffect(() => { if (b) void ipc.runs.caseRuns(b).then(setBRuns); }, [b]);

  const aMap = new Map(aRuns.map(c => [c.caseId, c]));
  const bMap = new Map(bRuns.map(c => [c.caseId, c]));
  const common = [...aMap.keys()].filter(k => bMap.has(k));

  return (
    <div>
      <h1>Compare</h1>
      <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
        <select value={a} onChange={e => setA(e.target.value)}>
          <option value="">Run A —</option>{runs.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <select value={b} onChange={e => setB(e.target.value)}>
          <option value="">Run B —</option>{runs.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr style={{ background: 'var(--bg-3)' }}>
          <th style={th}>case</th><th style={th}>A pass</th><th style={th}>B pass</th><th style={th}>A score</th><th style={th}>B score</th><th style={th}>Δ</th>
        </tr></thead>
        <tbody>{common.map(cid => {
          const ar = aMap.get(cid)!; const br = bMap.get(cid)!;
          const d = (br.score ?? 0) - (ar.score ?? 0);
          return (
            <tr key={cid} style={{ borderBottom: '1px solid var(--border)' }}>
              <td style={td}>{cid.slice(0, 8)}</td>
              <td style={td}>{ar.overallPass ? '✓' : '✗'}</td>
              <td style={td}>{br.overallPass ? '✓' : '✗'}</td>
              <td style={td}>{((ar.score ?? 0) * 100).toFixed(0)}%</td>
              <td style={td}>{((br.score ?? 0) * 100).toFixed(0)}%</td>
              <td style={{ ...td, color: d > 0 ? 'var(--good)' : d < 0 ? 'var(--bad)' : 'var(--fg-2)' }}>{d > 0 ? '▲' : d < 0 ? '▼' : '='} {(d * 100).toFixed(0)}%</td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}
const th: React.CSSProperties = { textAlign: 'left', padding: 6 };
const td: React.CSSProperties = { padding: 6 };
```

- [ ] **Step 2:** `Settings/index.tsx`

```tsx
import { useEffect, useState } from 'react';
import { ipc } from '../../ipc/client';

export function SettingsView() {
  const [secrets, setSecrets] = useState<string[]>([]);
  const [label, setLabel] = useState(''); const [value, setValue] = useState('');
  async function refresh() { setSecrets(await ipc.secrets.list()); }
  useEffect(() => { void refresh(); }, []);
  async function add() {
    await ipc.secrets.write(label, value);
    setLabel(''); setValue(''); void refresh();
  }
  return (
    <div>
      <h1>Settings</h1>
      <section>
        <h3>Secrets (keychain)</h3>
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {secrets.map(s => (
            <li key={s} style={{ display: 'flex', justifyContent: 'space-between', padding: 6, background: 'var(--bg-2)', borderRadius: 4, marginBottom: 4 }}>
              {s}
              <button onClick={async () => { await ipc.secrets.delete(s); refresh(); }}>Delete</button>
            </li>
          ))}
        </ul>
        <div style={{ display: 'flex', gap: 8 }}>
          <input placeholder="label" value={label} onChange={e => setLabel(e.target.value)} />
          <input placeholder="value" type="password" value={value} onChange={e => setValue(e.target.value)} />
          <button onClick={add} disabled={!label || !value}>Add</button>
        </div>
      </section>
    </div>
  );
}
```

- [ ] **Step 3:** Commit

```bash
git add src/renderer/views/Compare/ src/renderer/views/Settings/
git commit -m "feat(ui): compare + settings views"
```

---

## Phase 12 — Integration & E2E tests

### Task 12.1: Engine end-to-end integration test (mocked LLMs + target)

**Files:** Create `tests/integration/pipeline.test.ts`

- [ ] **Step 1:** Write test

```ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { runCase } from '../../src/engine/orchestrator';
import { sendToTarget } from '../../src/engine/target/client';
import { AuthResolver } from '../../src/engine/auth/resolver';
import { InMemorySecretStore } from '../../src/engine/secrets';
import type { LLMConnector } from '../../src/engine/connectors/types';
import { ok } from '../../src/engine/result';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

function scriptedConnector(scripts: any[]): LLMConnector {
  let i = 0;
  return { chat: async () => ok({ text: '', parsed: scripts[i++], latencyMs: 1 }) };
}

describe('end-to-end pipeline', () => {
  it('runs persona ↔ target ↔ judge against a stubbed target', async () => {
    server.use(http.post('https://target.example/agent', async () =>
      HttpResponse.json({ choices: [{ message: { content: 'Tudo bem, posso processar.' } }] })));

    const persona = scriptedConnector([
      { message: 'Olá, quero cancelar minha assinatura', state: 'continue' },
      { message: 'Obrigado!', state: 'satisfied' },
    ]);
    const judge = scriptedConnector([{
      criteria: [
        { id: 'c1', passed: true, evidence: 'turn 1: posso processar' },
        { id: 'c2', passed: true, evidence: 'tone polite' },
      ],
      overall_pass: true, score: 1.0, reasoning: 'all good',
    }]);

    const auth = await new AuthResolver(new InMemorySecretStore()).resolve({ type: 'none' });
    const secrets = new InMemorySecretStore();

    const r = await runCase({
      testCase: {
        intent: 'cancelar assinatura',
        personaSystemPrompt: 'You are a customer who wants to cancel.',
        successCriteria: [
          { id: 'c1', description: 'agente confirmou cancelamento', required: true },
          { id: 'c2', description: 'agente foi cordial', required: false },
        ],
        maxTurns: 6,
      },
      personaConnector: persona, personaModel: 'mock',
      judgeConnector: judge, judgeModel: 'mock',
      targetSend: history => sendToTarget({
        config: {
          url: 'https://target.example/agent', method: 'POST',
          headers: { ...auth.headers },
          sessionMode: 'full_history',
          bodyTemplate: '{"messages": {{messages}}}',
          responseTextPath: '$.choices[0].message.content',
          timeoutMs: 5000, retries: 0, retryOnStatuses: [],
        },
        auth: { type: 'none' }, history,
      }, secrets),
    });

    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.endReason).toBe('resolved_satisfied');
      expect(r.value.judgeResult?.overallPass).toBe(true);
      expect(r.value.transcript.length).toBeGreaterThan(0);
    }
  });
});
```

- [ ] **Step 2:** Run, expect pass. Commit.

```bash
git add tests/integration/pipeline.test.ts
git commit -m "test(integration): end-to-end pipeline with mocks"
```

### Task 12.2: Playwright smoke flow

**Files:** Create `playwright.config.ts`, `tests/e2e/smoke.spec.ts`

- [ ] **Step 1:** `playwright.config.ts`

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  use: { trace: 'on-first-retry' },
});
```

- [ ] **Step 2:** `tests/e2e/smoke.spec.ts`

```ts
import { test, expect, _electron as electron } from '@playwright/test';
import path from 'node:path';

test('app boots and sidebar renders', async () => {
  const app = await electron.launch({
    args: [path.join(__dirname, '../..')],
    env: { ...process.env, VITE_DEV_SERVER_URL: '', NODE_ENV: 'test' },
  });
  const win = await app.firstWindow();
  await expect(win.getByText('TrainAI')).toBeVisible();
  await expect(win.getByText('Cases')).toBeVisible();
  await expect(win.getByText('Agents')).toBeVisible();
  await expect(win.getByText('Runs')).toBeVisible();
  await app.close();
});
```

- [ ] **Step 3:** Run `npx playwright install chromium` then `npm run test:e2e`. Expect pass.

- [ ] **Step 4:** Commit

```bash
git add playwright.config.ts tests/e2e/
git commit -m "test(e2e): playwright smoke"
```

### Task 12.3: Contract test scaffold (opt-in)

**Files:** Create `tests/contract/anthropic.test.ts` with skip when no env var

- [ ] **Step 1:** Write

```ts
import { describe, it, expect } from 'vitest';
import anthropic from '../../src/engine/connectors/anthropic';
import { InMemorySecretStore } from '../../src/engine/secrets';

const runContract = !!process.env.TRAINAI_CONTRACT_ANTHROPIC_KEY;

describe.skipIf(!runContract)('contract: anthropic real call', () => {
  it('chat with claude-haiku', async () => {
    const s = new InMemorySecretStore();
    await s.write('k', process.env.TRAINAI_CONTRACT_ANTHROPIC_KEY!);
    const c = anthropic.create({ apiKey_secret_ref: 'k' }, s);
    const r = await c.chat([{ role: 'user', content: 'reply with one word' }], { model: 'claude-haiku-4-5-20251001', maxTokens: 8 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.text.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2:** Add `test:contract` script in package.json

```json
"test:contract": "TRAINAI_CONTRACT_ANTHROPIC_KEY=$TRAINAI_CONTRACT_ANTHROPIC_KEY vitest run tests/contract"
```

- [ ] **Step 3:** Commit

```bash
git add tests/contract/ package.json
git commit -m "test(contract): anthropic opt-in scaffold"
```

---

## Self-review (executed)

**Spec coverage:** §1 goals (extract + simulate + judge + AB), §2 stack (Electron + TS), §3 architecture (renderer/main/engine), §4 data model (all 7 entities), §5 ingestion (heuristic + LLM parser + UI review), §6 pipeline (extract/simulate/judge/orchestrator/batch), §7 connectors + auth (registry, anthropic, http-custom, AuthConfig union, resolver, redaction, smoke wizard, JSONPath picker, headers/auth precedence), §8 UI flows (all 5 views + wizards), §9 errors (typed EngineError, retry policy, isolation, cancellation), §10 testing (unit + integration + contract + Playwright). **Open future-work items in §12 of the spec are intentionally not in this plan.**

**Placeholder scan:** no TBD/TODO/"handle edge cases"; all code blocks complete. UI components are self-contained (no imports from un-defined files).

**Type consistency:** `TestCase.successCriteria` items match `SuccessCriterion` everywhere; `JudgeResult` shape consistent across `judge.ts`, `case-run-repo.ts`, and orchestrator; `AuthConfig` shapes match across `auth/types.ts`, repos, IPC, and UI form. `TranscriptTurn` consistent across simulate/repo/UI.

**Naming consistency check:** `runCase` vs `runBatch` consistent. `ConnectorPlugin.manifest.id` used everywhere (no `slug` drift). `extractTestCase` vs `parseConversation` vs `simulate`/`judge` — all distinct, no overlap.

---

## Execution handoff

Plan complete and saved to `docs/superpowers/plans/2026-05-26-trainai-implementation.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** — dispatch fresh subagent per task, review between tasks, fast iteration. Required sub-skill: `superpowers:subagent-driven-development`.
2. **Inline Execution** — execute tasks in this session using `superpowers:executing-plans`, batch execution with checkpoints for review.

**Which approach?**
