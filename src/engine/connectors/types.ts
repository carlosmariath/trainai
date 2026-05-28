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
