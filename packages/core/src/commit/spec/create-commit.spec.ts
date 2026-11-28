import { describe, expect, it } from 'vitest';

import { createCommit, createRootCommit } from '../commit';

describe('createCommit', () => {
  it('gives identical edits by different authors different hashes', () => {
    const delta = {
      type: 'commands',
      commands: [{ op: 'add', n: 1 }],
    } as const;

    const laptop = createCommit({
      parents: [root.hash],
      delta,
      meta: { author: 'laptop', time: 1000 },
    });
    const phone = createCommit({
      parents: [root.hash],
      delta,
      meta: { author: 'phone', time: 1000 },
    });

    expect(laptop.hash).not.toBe(phone.hash);
    expect(laptop.parents).toEqual([root.hash]);
    expect(laptop.delta).toEqual(delta);
  });
});

const root = createRootCommit({
  document: 'doc-1',
  schema: 'counter@1',
  state: { value: 0 },
});
