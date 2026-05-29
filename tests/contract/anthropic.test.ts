import { describe, it, expect } from 'vitest';
import anthropic from '../../src/engine/connectors/anthropic';
import { InMemorySecretStore } from '../../src/engine/secrets';

const runContract = !!process.env.TRAINAI_CONTRACT_ANTHROPIC_KEY;

describe.skipIf(!runContract)('contract: anthropic real call', () => {
  it('chat with claude-haiku', async () => {
    const s = new InMemorySecretStore();
    await s.write('k', process.env.TRAINAI_CONTRACT_ANTHROPIC_KEY!);
    const c = anthropic.create({ apiKey_secret_ref: 'k' }, s);
    const r = await c.chat([{ role: 'user', content: 'reply with one word' }], { model: 'claude-haiku-4-5-20251001', maxTokens: 8 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.text.length).toBeGreaterThan(0);
  });
});
