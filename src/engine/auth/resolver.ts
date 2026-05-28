import { createHash } from 'node:crypto';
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
}
