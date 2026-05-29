export type CanonicalTurn = {
  speaker: 'customer' | 'agent' | 'system' | 'unknown';
  text: string;
  ts?: string;
  confidence?: number;
};

export type ParseStrategy =
  | 'structured-json' | 'structured-csv'
  | 'pattern-whatsapp' | 'pattern-slack'
  | 'llm-assisted';

export type ParseResult = {
  turns: CanonicalTurn[];
  strategy: ParseStrategy;
  warnings: string[];
  detectedFormat: string;
  parsedByModel?: string;
};

export type DetectionHint = { strategy: ParseStrategy; confidence: number };
