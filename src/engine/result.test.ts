import { describe, it, expect } from 'vitest';
import { ok, err, isOk, isErr, mapOk } from './result';

describe('Result', () => {
  it('ok wraps value', () => {
    const r = ok(42);
    expect(isOk(r)).toBe(true);
    if (isOk(r)) expect(r.value).toBe(42);
  });
  it('err wraps error', () => {
    const r = err({ category: 'internal' as const });
    expect(isErr(r)).toBe(true);
  });
  it('mapOk transforms', () => {
    const r = mapOk(ok(2), n => n * 3);
    if (isOk(r)) expect(r.value).toBe(6);
  });
  it('mapOk preserves err', () => {
    const r = mapOk(err('x'), (n: number) => n * 3);
    expect(isErr(r)).toBe(true);
  });
});
