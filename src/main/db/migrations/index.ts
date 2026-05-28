import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Migration } from './runner';

const dir = dirname(fileURLToPath(import.meta.url));

export const migrations: Migration[] = [
  { id: '001_initial', sql: readFileSync(join(dir, '001_initial.sql'), 'utf8') },
];
