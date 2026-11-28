import { describe, expect, it } from 'vitest';

import { encodeCanonicalJson } from '../canonical-json';

describe('encodeCanonicalJson', () => {
  it('orders object keys so that key order does not change the output', () => {
    expect(encodeCanonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
      encodeCanonicalJson({ a: { c: 3, d: 2 }, b: 1 }),
    );
    expect(encodeCanonicalJson({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
  });
});

describe('encodeCanonicalJson with numbers JSON cannot represent', () => {
  it('throws instead of silently writing null', () => {
    expect(() => encodeCanonicalJson({ value: Number.NaN })).toThrow(/finite/);
    expect(() => encodeCanonicalJson([Number.POSITIVE_INFINITY])).toThrow(
      /finite/,
    );
  });
});
