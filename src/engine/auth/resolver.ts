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

  // OAuth implementation in next task
  protected async getOauthToken(_auth: AuthConfig): Promise<string> {
    throw new Error('not implemented');
  }
}
