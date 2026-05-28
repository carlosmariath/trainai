import type { SecretReader } from './connectors/types';

export interface SecretStore extends SecretReader {
  write(label: string, value: string): Promise<void>;
  delete(label: string): Promise<void>;
  list(): Promise<string[]>;
}

export class InMemorySecretStore implements SecretStore {
  private m = new Map<string, string>();
  async read(label: string): Promise<string> {
    const v = this.m.get(label);
    if (v == null) throw new Error(`secret missing: ${label}`);
    return v;
  }
  async write(label: string, value: string): Promise<void> { this.m.set(label, value); }
  async delete(label: string): Promise<void> { this.m.delete(label); }
  async list(): Promise<string[]> { return [...this.m.keys()]; }
}
