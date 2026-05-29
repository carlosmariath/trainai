import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AuthResolver } from './resolver';
import { InMemorySecretStore } from '../secrets';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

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

describe('AuthResolver oauth2_password', () => {
  it('builds password grant body with client_secret + scope and returns bearer token', async () => {
    let captured: string | undefined;
    server.use(http.post('https://auth.example/pwtoken', async ({ request }) => {
      captured = await request.text();
      return HttpResponse.json({ access_token: 'PWAT', expires_in: 3600 });
    }));
    const s = new InMemorySecretStore();
    await s.write('pw_ref', 'hunter2');
    await s.write('cs_ref', 'clientsecret');
    const r = new AuthResolver(s);
    const out = await r.resolve({
      type: 'oauth2_password',
      token_url: 'https://auth.example/pwtoken',
      client_id: 'cid',
      client_secret_secret_ref: 'cs_ref',
      username: 'alice',
      password_secret_ref: 'pw_ref',
      scope: 'openid',
    });
    expect(out.headers.Authorization).toBe('Bearer PWAT');
    expect(out.secretsUsed).toContain('PWAT');
    expect(captured).toContain('grant_type=password');
    expect(captured).toContain('client_id=cid');
    expect(captured).toContain('username=alice');
    expect(captured).toContain('password=hunter2');
    expect(captured).toContain('client_secret=clientsecret');
    expect(captured).toContain('scope=openid');
  });

  it('omits client_secret when not provided', async () => {
    let captured: string | undefined;
    server.use(http.post('https://auth.example/pwtoken2', async ({ request }) => {
      captured = await request.text();
      return HttpResponse.json({ access_token: 'PWAT2', expires_in: 3600 });
    }));
    const s = new InMemorySecretStore();
    await s.write('pw_ref', 'pw');
    const r = new AuthResolver(s);
    const out = await r.resolve({
      type: 'oauth2_password',
      token_url: 'https://auth.example/pwtoken2',
      client_id: 'cid2',
      username: 'bob',
      password_secret_ref: 'pw_ref',
    });
    expect(out.headers.Authorization).toBe('Bearer PWAT2');
    expect(captured).not.toContain('client_secret=');
  });
});
