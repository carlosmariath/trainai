import type { DetectionHint } from './types';

const WHATSAPP_LINE = /^\[\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\]\s*[^:]+:/m;

export function detectFormat(raw: string): DetectionHint {
  const trimmed = raw.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const j = JSON.parse(trimmed);
      const arr = Array.isArray(j) ? j : Array.isArray((j as { messages?: unknown[] }).messages) ? (j as { messages: unknown[] }).messages : null;
      if (arr && arr.length > 0) {
        const sample = arr[0];
        if (sample && typeof sample === 'object' &&
            ('role' in sample || 'speaker' in sample || 'sender' in sample) &&
            ('content' in sample || 'text' in sample || 'message' in sample)) {
          return { strategy: 'structured-json', confidence: 0.95 };
        }
      }
    } catch { /* not JSON */ }
  }

  const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? '';
  if (/(^|,)(speaker|role|from|sender)(,|$)/i.test(firstLine) &&
      /(^|,)(text|content|message)(,|$)/i.test(firstLine)) {
    return { strategy: 'structured-csv', confidence: 0.9 };
  }

  if (WHATSAPP_LINE.test(trimmed)) return { strategy: 'pattern-whatsapp', confidence: 0.9 };

  return { strategy: 'llm-assisted', confidence: 0.5 };
}
