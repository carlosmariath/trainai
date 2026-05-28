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
