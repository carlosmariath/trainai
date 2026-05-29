import type { Migration } from './runner';

const INITIAL_SQL = `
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
`;

const APP_SETTING_SQL = `
CREATE TABLE app_setting (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export const migrations: Migration[] = [
  { id: '001_initial', sql: INITIAL_SQL },
  { id: '002_app_setting', sql: APP_SETTING_SQL },
];
