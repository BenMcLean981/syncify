import { describe, expect, it } from 'vitest';

import { createRootCommit } from '../root-commit';

describe('createRootCommit', () => {
  it('gives every replica the same root for the same initial state', () => {
    const a = createRootCommit({ state: { value: 0 } });
    const b = createRootCommit({ state: { value: 0 } });
    const other = createRootCommit({ state: { value: 1 } });

    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(b.hash).toBe(a.hash);
    expect(other.hash).not.toBe(a.hash);
    expect(a.parents).toEqual([]);
  });
});
