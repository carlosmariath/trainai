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
