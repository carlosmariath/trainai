import Papa from 'papaparse';
import type { CanonicalTurn, ParseResult } from '../types';

const CUSTOMER_NAMES = new Set(['user', 'customer', 'client', 'cliente', 'human']);
const AGENT_NAMES = new Set(['assistant', 'agent', 'bot', 'support']);

function classifySpeaker(raw: string): CanonicalTurn['speaker'] {
  const n = raw.toLowerCase();
  if (CUSTOMER_NAMES.has(n)) return 'customer';
  if (AGENT_NAMES.has(n)) return 'agent';
  if (n === 'system') return 'system';
  return 'unknown';
}

const SPEAKER_KEYS = ['speaker', 'role', 'from', 'sender'];
const TEXT_KEYS = ['text', 'content', 'message'];

function pick(row: Record<string, string>, keys: string[]): string | undefined {
  for (const k of keys) {
    const v = row[k] ?? row[k.toLowerCase()] ?? row[k.toUpperCase()];
    if (v != null) return v;
  }
  return undefined;
}

export function parseStructuredCsv(raw: string): ParseResult {
  const parsed = Papa.parse<Record<string, string>>(raw, { header: true, skipEmptyLines: true });
  const warnings: string[] = parsed.errors.map(e => `${e.row}: ${e.message}`);
  const turns: CanonicalTurn[] = parsed.data.map((row, i) => {
    const speakerRaw = pick(row, SPEAKER_KEYS) ?? 'unknown';
    const text = pick(row, TEXT_KEYS) ?? '';
    if (!text) warnings.push(`row ${i}: empty text`);
    return { speaker: classifySpeaker(speakerRaw), text };
  });
  return { turns, strategy: 'structured-csv', warnings, detectedFormat: 'structured-csv' };
}
