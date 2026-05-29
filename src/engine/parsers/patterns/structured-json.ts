import type { CanonicalTurn, ParseResult } from '../types';

const CUSTOMER_NAMES = new Set(['user', 'customer', 'client', 'cliente', 'human']);
const AGENT_NAMES = new Set(['assistant', 'agent', 'bot', 'system_bot', 'support']);

function classifySpeaker(raw: string): CanonicalTurn['speaker'] {
  const n = raw.toLowerCase();
  if (CUSTOMER_NAMES.has(n)) return 'customer';
  if (AGENT_NAMES.has(n)) return 'agent';
  if (n === 'system') return 'system';
  return 'unknown';
}

export function parseStructuredJson(raw: string): ParseResult {
  const parsed = JSON.parse(raw) as unknown;
  const arr: unknown[] = Array.isArray(parsed)
    ? parsed
    : (parsed as Record<string, unknown>)?.messages != null
      ? ((parsed as Record<string, unknown>).messages as unknown[])
      : [];
  const warnings: string[] = [];
  const turns: CanonicalTurn[] = arr.map((m, i) => {
    const msg = m as Record<string, unknown>;
    const speakerRaw = String(msg.role ?? msg.speaker ?? msg.sender ?? msg.from ?? 'unknown');
    const text = String(msg.content ?? msg.text ?? msg.message ?? '');
    if (!text) warnings.push(`turn ${i}: empty text`);
    const ts = msg.ts ?? msg.timestamp;
    return {
      speaker: classifySpeaker(speakerRaw),
      text,
      ...(ts != null ? { ts: String(ts) } : {}),
    };
  });
  return { turns, strategy: 'structured-json', warnings, detectedFormat: 'structured-json' };
}
