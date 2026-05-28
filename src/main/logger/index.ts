import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { redactSecrets } from './redact';

export type Level = 'debug' | 'info' | 'warn' | 'error';

let secretValues: string[] = [];
let logPath: string | null = null;

export function configureLogger(opts: { path: string; secretAccessor?: () => string[] }) {
  logPath = opts.path;
  mkdirSync(dirname(opts.path), { recursive: true });
  if (opts.secretAccessor) secretValues = opts.secretAccessor();
}

export function setSecretsForRedaction(values: string[]): void {
  secretValues = values;
}

export function log(level: Level, msg: string, data?: Record<string, unknown>): void {
  const safeMsg = redactSecrets(msg, secretValues) as string;
  const line = JSON.stringify({
    ts: new Date().toISOString(), level, msg: safeMsg,
    ...(data ? { data: redactSecrets(data, secretValues) } : {}),
  });
  if (logPath) appendFileSync(logPath, line + '\n');
  if (process.env.TRAINAI_LOG_STDOUT) console.error(line);
}

export const logger = {
  debug: (m: string, d?: Record<string, unknown>) => log('debug', m, d),
  info:  (m: string, d?: Record<string, unknown>) => log('info', m, d),
  warn:  (m: string, d?: Record<string, unknown>) => log('warn', m, d),
  error: (m: string, d?: Record<string, unknown>) => log('error', m, d),
};
