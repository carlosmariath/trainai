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
