import { describe, it, expect } from 'vitest';
import { redactSecrets } from './redact';

describe('redactSecrets', () => {
  it('redacts known secret values found in object', () => {
    const out = redactSecrets({ headers: { Authorization: 'Bearer abc123' } }, ['abc123']);
    expect(out).toEqual({ headers: { Authorization: '«redacted»' } });
  });
  it('redacts in nested arrays', () => {
    const out = redactSecrets({ list: [{ token: 'sek' }] }, ['sek']);
    expect(out).toEqual({ list: [{ token: '«redacted»' }] });
  });
  it('always strips Authorization header value', () => {
    const out = redactSecrets({ headers: { Authorization: 'xyz' } }, []);
    expect(out).toEqual({ headers: { Authorization: '«redacted»' } });
  });
  it('no partial leak: Cookie with mixed known/unknown values is fully redacted', () => {
    const out = redactSecrets({ Cookie: 'a=KNOWN; b=UNKNOWN' }, ['KNOWN']);
    expect(out).toEqual({ Cookie: '«redacted»' });
    expect(JSON.stringify(out)).not.toContain('UNKNOWN');
  });
  it('preserves non-secret data', () => {
    const out = redactSecrets({ a: 1, b: 'hi' }, ['nope']);
    expect(out).toEqual({ a: 1, b: 'hi' });
  });
  it('substring-redacts non-credential keys', () => {
    const out = redactSecrets({ note: 'token is abc123' }, ['abc123']);
    expect(out).toEqual({ note: 'token is «redacted»' });
  });
});
