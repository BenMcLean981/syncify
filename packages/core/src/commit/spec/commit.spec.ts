import { describe, expect, it } from 'vitest';

import { createRootCommit } from '../commit';

describe('createRootCommit', () => {
  it('gives every replica of a document the same root, and other documents a different one', () => {
    const input = {
      document: 'doc-1',
      schema: 'counter@1',
      state: { value: 0 },
    };

    const a = createRootCommit(input);
    const b = createRootCommit({ ...input });
    const other = createRootCommit({ ...input, document: 'doc-2' });

    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(b.hash).toBe(a.hash);
    expect(other.hash).not.toBe(a.hash);
    expect(a.parents).toEqual([]);
  });
});
