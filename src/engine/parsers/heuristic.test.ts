import { describe, it, expect } from 'vitest';
import { detectFormat } from './heuristic';

describe('detectFormat', () => {
  it('detects JSON array of role/content objects', () => {
    const raw = JSON.stringify([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }]);
    expect(detectFormat(raw).strategy).toBe('structured-json');
  });
  it('detects CSV with speaker/text headers', () => {
    const raw = 'speaker,text\ncustomer,hi\nagent,hello';
    expect(detectFormat(raw).strategy).toBe('structured-csv');
  });
  it('detects WhatsApp export', () => {
    const raw = '[12/01/24, 10:23] Carlos: oi\n[12/01/24, 10:24] Bot: olá';
    expect(detectFormat(raw).strategy).toBe('pattern-whatsapp');
  });
  it('falls back to llm-assisted for free text', () => {
    expect(detectFormat('alguma conversa solta sem padrão claro').strategy).toBe('llm-assisted');
  });
});
