import keytar from 'keytar';
import type { SecretStore } from '../../engine/secrets';

const SERVICE = 'trainai';

export class KeytarSecretStore implements SecretStore {
  async read(label: string): Promise<string> {
    const v = await keytar.getPassword(SERVICE, label);
    if (v == null) throw new Error(`secret missing: ${label}`);
    return v;
  }
  async write(label: string, value: string): Promise<void> {
    await keytar.setPassword(SERVICE, label, value);
  }
  async delete(label: string): Promise<void> {
    await keytar.deletePassword(SERVICE, label);
  }
  async list(): Promise<string[]> {
    const creds = await keytar.findCredentials(SERVICE);
    return creds.map(c => c.account);
  }
}
