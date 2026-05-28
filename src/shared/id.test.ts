import { describe, it, expect } from 'vitest';
import { newId } from './id';

describe('newId', () => {
  it('generates unique 21-char IDs', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newId()));
    expect(ids.size).toBe(1000);
    expect([...ids][0]).toMatch(/^[A-Za-z0-9_-]{21}$/);
  });
});
