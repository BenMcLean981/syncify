import { describe, expect, it } from 'vitest';

import { createCommit, createRootCommit, isCommitIntact } from '../commit';

describe('isCommitIntact', () => {
  it('accepts commits as created and rejects any whose content no longer matches the hash', () => {
    const tampered = {
      ...change,
      delta: { type: 'commands', commands: [{ op: 'add', n: 1000 }] },
    } as const;

    expect(isCommitIntact(root)).toBe(true);
    expect(isCommitIntact(change)).toBe(true);
    expect(isCommitIntact(tampered)).toBe(false);
  });
});

const root = createRootCommit({
  document: 'doc-1',
  schema: 'counter@1',
  state: { value: 0 },
});

const change = createCommit({
  parents: [root.hash],
  delta: { type: 'commands', commands: [{ op: 'add', n: 1 }] },
  meta: { author: 'laptop', time: 1000 },
});
