import { describe, expect, it } from 'vitest';

import { createChangeCommit } from '../change-commit';
import { createRootCommit } from '../root-commit';

describe('createChangeCommit', () => {
  it('records its parents and delta', () => {
    const delta = {
      type: 'commands',
      commands: [{ op: 'add', n: 1 }],
    } as const;

    const commit = createChangeCommit({ parents: [root.hash], delta });

    expect(commit.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(commit.parents).toEqual([root.hash]);
    expect(commit.delta).toEqual(delta);
  });
});

const root = createRootCommit({
  state: { value: 0 },
});
