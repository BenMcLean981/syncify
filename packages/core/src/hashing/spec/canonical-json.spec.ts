import { describe, expect, it } from 'vitest';

import { canonicalJson } from '../canonical-json';

describe('canonicalJson', () => {
  it('orders object keys so that key order does not change the output', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
      canonicalJson({ a: { c: 3, d: 2 }, b: 1 }),
    );
    expect(canonicalJson({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
  });
});

describe('canonicalJson with numbers JSON cannot represent', () => {
  it('throws instead of silently writing null', () => {
    expect(() => canonicalJson({ value: Number.NaN })).toThrow(/finite/);
    expect(() => canonicalJson([Number.POSITIVE_INFINITY])).toThrow(/finite/);
  });
});
