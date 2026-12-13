import { describe, expect, it } from 'vitest';

import { createChangeCommit } from '../../commit/change-commit';
import type { Hash } from '../../commit/hash';
import { createRootCommit } from '../../commit/root-commit';
import { CommitGraph } from '../commit-graph';
import { findMergeBase } from '../find-merge-base';

describe('findMergeBase', () => {
  it('is the head itself when both heads are the same', () => {
    expect(findMergeBase(graph, left.hash, left.hash)).toBe(left.hash);
  });

  it('is the older head when one head descends from the other', () => {
    expect(findMergeBase(graph, root.hash, left.hash)).toBe(root.hash);
    expect(findMergeBase(graph, left.hash, root.hash)).toBe(root.hash);
  });

  it('is the fork point when the heads have diverged', () => {
    expect(findMergeBase(graph, left.hash, right.hash)).toBe(root.hash);
  });

  it('picks the smallest hash when criss-cross merges leave several bases', () => {
    const smallest = [left.hash, right.hash].sort()[0];

    expect(findMergeBase(graph, mergeLeft.hash, mergeRight.hash)).toBe(
      smallest,
    );
  });

  it('is undefined when the heads share no history', () => {
    expect(findMergeBase(graph, left.hash, otherRoot.hash)).toBeUndefined();
  });
});

const root = createRootCommit({ state: { value: 0 } });
const otherRoot = createRootCommit({ state: { value: 1 } });

const left = change([root.hash], 1);
const right = change([root.hash], 2);
const mergeLeft = change([left.hash, right.hash], 3);
const mergeRight = change([right.hash, left.hash], 4);

const graph = new CommitGraph();

[root, otherRoot, left, right, mergeLeft, mergeRight].forEach((commit) =>
  graph.add(commit),
);

function change(parents: ReadonlyArray<Hash>, n: number) {
  return createChangeCommit({
    parents,
    delta: { type: 'commands', commands: [{ op: 'add', n }] },
  });
}
