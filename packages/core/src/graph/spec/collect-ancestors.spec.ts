import { describe, expect, it } from 'vitest';

import { createChangeCommit } from '../../commit/change-commit';
import type { Hash } from '../../commit/hash';
import { createRootCommit } from '../../commit/root-commit';
import { collectAncestors } from '../collect-ancestors';
import { CommitGraph } from '../commit-graph';

describe('collectAncestors', () => {
  it('includes the head and everything reachable from it', () => {
    expect(collectAncestors(graph, left.hash)).toEqual(
      new Set([left.hash, root.hash]),
    );
  });

  it('follows every parent of a merge', () => {
    expect(collectAncestors(graph, merge.hash)).toEqual(
      new Set([merge.hash, left.hash, right.hash, root.hash]),
    );
  });
});

const root = createRootCommit({
  state: { value: 0 },
});

const left = change([root.hash], 1);
const right = change([root.hash], 2);
const merge = change([left.hash, right.hash], 3);

const graph = new CommitGraph();

[root, left, right, merge].forEach((commit) => graph.add(commit));

function change(parents: ReadonlyArray<Hash>, n: number) {
  return createChangeCommit({
    parents,
    delta: { type: 'commands', commands: [{ op: 'add', n }] },
  });
}
