import { describe, it, expect } from 'vitest';
import { ConnectorRegistry, buildDefaultRegistry } from './registry';
import type { ConnectorPlugin, LLMConnector } from './types';
import { ok } from '../result';

const fakePlugin: ConnectorPlugin = {
  manifest: {
    id: 'fake', displayName: 'Fake',
    settingsSchema: { type: 'object' } as any,
    capabilities: { jsonSchema: false, streaming: false },
  },
  create: () => ({
    chat: async () => ok({ text: 'hi', latencyMs: 1 }),
  } as LLMConnector),
};

describe('ConnectorRegistry', () => {
  it('registers and retrieves by id', () => {
    const r = new ConnectorRegistry();
    r.register(fakePlugin);
    expect(r.get('fake')).toBe(fakePlugin);
    expect(r.list()).toHaveLength(1);
  });
  it('throws on duplicate id', () => {
    const r = new ConnectorRegistry();
    r.register(fakePlugin);
    expect(() => r.register(fakePlugin)).toThrow(/already registered/);
  });
  it('returns undefined for unknown id', () => {
    const r = new ConnectorRegistry();
    expect(r.get('nope')).toBeUndefined();
  });
  it('instantiate creates a connector instance from settings', async () => {
    const r = new ConnectorRegistry();
    r.register(fakePlugin);
    const inst = r.instantiate('fake', {}, { read: async () => '' });
    const result = await inst.chat([], { model: 'm' });
    expect(result.ok).toBe(true);
  });
});

describe('buildDefaultRegistry', () => {
  it('contains anthropic and http-custom', () => {
    const r = buildDefaultRegistry();
    expect(r.get('anthropic')).toBeDefined();
    expect(r.get('http-custom')).toBeDefined();
  });
});
