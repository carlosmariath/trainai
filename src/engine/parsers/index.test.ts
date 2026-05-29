import { describe, it, expect } from 'vitest';
import { parseConversation } from './index';
import { ok } from '../result';

const fakeConn = { chat: async () => ok({ text: '', parsed: { turns: [], detected_format: 'x', warnings: [] }, latencyMs: 1 }) };

describe('parseConversation facade', () => {
  it('routes structured-json by heuristic', async () => {
    const raw = JSON.stringify([{ role: 'user', content: 'a' }]);
    const r = await parseConversation(raw, { llmConnector: fakeConn, model: 'm' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.strategy).toBe('structured-json');
  });
  it('falls back to llm-assisted', async () => {
    const r = await parseConversation('totally free text', { llmConnector: fakeConn, model: 'm' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.strategy).toBe('llm-assisted');
  });
});
