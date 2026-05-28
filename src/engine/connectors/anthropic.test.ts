import { describe, it, expect, vi } from 'vitest';
import anthropicPlugin from './anthropic';
import { InMemorySecretStore } from '../secrets';

vi.mock('@anthropic-ai/sdk', () => {
  const create = vi.fn(async () => ({
    content: [{ type: 'text', text: 'reply' }],
    usage: { input_tokens: 10, output_tokens: 5 },
  }));
  const MockAnthropic = vi.fn(function (this: any) { this.messages = { create }; });
  return { default: MockAnthropic, __mockCreate: create };
});

describe('anthropic connector', () => {
  it('chat returns text', async () => {
    const s = new InMemorySecretStore(); await s.write('anthropic_key', 'sk');
    const conn = anthropicPlugin.create({ apiKey_secret_ref: 'anthropic_key' }, s);
    const r = await conn.chat(
      [{ role: 'user', content: 'hi' }],
      { model: 'claude-sonnet-4-6', maxTokens: 32 },
    );
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.value.text).toBe('reply'); expect(r.value.usage?.inputTokens).toBe(10); }
  });
});
