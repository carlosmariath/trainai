import { describe, it, expect } from 'vitest';
import { InMemorySecretStore } from './secrets';

describe('InMemorySecretStore', () => {
  it('writes and reads', async () => {
    const s = new InMemorySecretStore();
    await s.write('k', 'v');
    expect(await s.read('k')).toBe('v');
  });
  it('throws on missing key', async () => {
    const s = new InMemorySecretStore();
    await expect(s.read('missing')).rejects.toThrow(/missing/);
  });
});
