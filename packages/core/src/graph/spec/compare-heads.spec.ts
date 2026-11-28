import { describe, expect, it } from 'vitest';

import { makeChange, makeRoot } from '../../testing/commits';
import { add } from '../../testing/counter';
import { CommitGraph } from '../commit-graph';
import { compareHeads } from '../compare-heads';

describe('compareHeads', () => {
  it('reports equal, ahead and behind with the number of commits between', () => {
    const graph = new CommitGraph();
    const root = makeRoot();
    const a = makeChange(root.hash, [add(1)]);
    const b = makeChange(a.hash, [add(1)]);
    [root, a, b].forEach((c) => graph.add(c));

    expect(compareHeads(graph, b.hash, b.hash)).toEqual({ kind: 'equal' });
    expect(compareHeads(graph, b.hash, root.hash)).toEqual({
      kind: 'ahead',
      ahead: 2,
    });
    expect(compareHeads(graph, a.hash, b.hash)).toEqual({
      kind: 'behind',
      behind: 1,
    });
  });

  it('reports divergence with the merge base and both counts', () => {
    const graph = new CommitGraph();
    const root = makeRoot();
    const shared = makeChange(root.hash, [add(1)]);
    const ours = makeChange(shared.hash, [add(1)]);
    const ours2 = makeChange(ours.hash, [add(1)]);
    const theirs = makeChange(shared.hash, [add(2)], 'phone');
    [root, shared, ours, ours2, theirs].forEach((c) => graph.add(c));

    expect(compareHeads(graph, ours2.hash, theirs.hash)).toEqual({
      kind: 'diverged',
      base: shared.hash,
      ahead: 2,
      behind: 1,
    });
  });
});
