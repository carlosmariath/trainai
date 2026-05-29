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
  queryParams?: Record<string, string>;
};
