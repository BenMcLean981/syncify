import { describe, expect, it } from 'vitest';

import { createChangeCommit } from '../change-commit';
import { isCommitIntact } from '../commit';
import { createRootCommit } from '../root-commit';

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
  state: { value: 0 },
});

const change = createChangeCommit({
  parents: [root.hash],
  delta: { type: 'commands', commands: [{ op: 'add', n: 1 }] },
});
