import type { LLMConnector } from '../connectors/types';
import type { Result } from '../result';
import type { EngineError } from '../errors';
import { ok } from '../result';
import { detectFormat } from './heuristic';
import { parseStructuredJson } from './patterns/structured-json';
import { parseStructuredCsv } from './patterns/structured-csv';
import { parseWhatsapp } from './patterns/whatsapp';
import { llmAssistedParse } from './llm-assisted';
import type { ParseResult, ParseStrategy } from './types';

export type ParseOptions = {
  llmConnector: LLMConnector;
  model: string;
  hint?: string;
  forceStrategy?: 'llm-assisted';
};

export async function parseConversation(raw: string, opts: ParseOptions): Promise<Result<ParseResult, EngineError>> {
  const detected: { strategy: ParseStrategy } = opts.forceStrategy
    ? { strategy: opts.forceStrategy }
    : detectFormat(raw);

  switch (detected.strategy) {
    case 'structured-json':  return ok(parseStructuredJson(raw));
    case 'structured-csv':   return ok(parseStructuredCsv(raw));
    case 'pattern-whatsapp': return ok(parseWhatsapp(raw));
    case 'llm-assisted':
    case 'pattern-slack':
    default:
      return llmAssistedParse(raw, opts.llmConnector, opts.model, opts.hint);
  }
}

export type { ParseResult, CanonicalTurn } from './types';
