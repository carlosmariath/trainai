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
