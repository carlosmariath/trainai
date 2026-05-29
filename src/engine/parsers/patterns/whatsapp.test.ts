import { describe, it, expect } from 'vitest';
import { parseWhatsapp } from './whatsapp';

describe('parseWhatsapp', () => {
  it('parses lines with timestamp + sender', () => {
    const raw = [
      '[12/01/24, 10:23] Carlos: oi tudo bem',
      '[12/01/24, 10:24] Bot: olá! como posso ajudar',
      '[12/01/24, 10:25] Carlos: quero cancelar',
    ].join('\n');
    const r = parseWhatsapp(raw);
    expect(r.turns).toHaveLength(3);
    expect(r.turns[0]?.text).toBe('oi tudo bem');
    expect(r.turns.every(t => ['unknown', 'customer', 'agent'].includes(t.speaker))).toBe(true);
  });

  it('handles multi-line messages by appending to previous turn', () => {
    const raw = '[12/01/24, 10:23] Carlos: linha 1\nlinha 2\n[12/01/24, 10:24] Bot: ok';
    const r = parseWhatsapp(raw);
    expect(r.turns).toHaveLength(2);
    expect(r.turns[0]?.text).toBe('linha 1\nlinha 2');
  });
});
