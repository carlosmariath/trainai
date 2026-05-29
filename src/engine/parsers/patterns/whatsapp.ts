import type { CanonicalTurn, ParseResult } from '../types';

const LINE_RE = /^\[(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?)\]\s+([^:]+):\s?(.*)$/;

type TurnWithSender = CanonicalTurn & { __sender?: string };

export function parseWhatsapp(raw: string): ParseResult {
  const lines = raw.split(/\r?\n/);
  const turns: TurnWithSender[] = [];
  const senders = new Map<string, number>();

  for (const line of lines) {
    const m = LINE_RE.exec(line);
    if (m) {
      const [, , , sender, text] = m;
      const senderTrimmed = sender!.trim();
      senders.set(senderTrimmed, (senders.get(senderTrimmed) ?? 0) + 1);
      turns.push({ speaker: 'unknown', text: text!.trim(), __sender: senderTrimmed });
    } else if (turns.length > 0 && line.trim().length > 0) {
      turns[turns.length - 1]!.text += '\n' + line;
    }
  }

  const senderList = [...senders.keys()];
  let agentSender: string | null = null;
  let customerSender: string | null = null;

  if (senderList.length === 2) {
    const avgLen = (name: string) => {
      const filtered = turns.filter(t => t.__sender === name);
      const total = filtered.reduce((acc, t) => acc + t.text.length, 0);
      return filtered.length ? total / filtered.length : 0;
    };
    const [a, b] = senderList as [string, string];
    if (avgLen(a) >= avgLen(b)) {
      agentSender = a;
      customerSender = b;
    } else {
      agentSender = b;
      customerSender = a;
    }
  }

  const warnings: string[] = [];
  const result: CanonicalTurn[] = turns.map(t => {
    const sender = t.__sender;
    let speaker: CanonicalTurn['speaker'] = 'unknown';
    if (sender && customerSender && agentSender) {
      speaker = sender === customerSender ? 'customer' : 'agent';
    } else {
      warnings.push(`unable to classify speaker for: ${(sender ?? '?').slice(0, 30)}`);
    }
    return { speaker, text: t.text };
  });

  return { turns: result, strategy: 'pattern-whatsapp', warnings, detectedFormat: 'WhatsApp export' };
}
