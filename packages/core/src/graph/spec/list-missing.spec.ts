import { describe, expect, it } from 'vitest';

import { makeChange, makeMerge, makeRoot } from '../../testing/commits';
import { add } from '../../testing/counter';
import { CommitGraph } from '../commit-graph';
import { listMissing } from '../list-missing';

describe('listMissing', () => {
  it('lists what the other side lacks, every parent before its children', () => {
    const graph = new CommitGraph();
    const root = makeRoot();
    const ours = makeChange(root.hash, [add(1)]);
    const theirs = makeChange(root.hash, [add(2)], 'phone');
    const theirs2 = makeChange(theirs.hash, [add(3)], 'phone');
    const merge = makeMerge([ours.hash, theirs2.hash]);
    const after = makeChange(merge.hash, [add(4)]);
    [root, ours, theirs, theirs2, merge, after].forEach((c) => graph.add(c));

    const hashes = listMissing(graph, [after.hash], [ours.hash]).map(
      (c) => c.hash,
    );

    expect(new Set(hashes)).toEqual(
      new Set([theirs.hash, theirs2.hash, merge.hash, after.hash]),
    );
    expect(hashes).toHaveLength(4);
    expect(hashes.indexOf(theirs.hash)).toBeLessThan(
      hashes.indexOf(theirs2.hash),
    );
    expect(hashes.indexOf(theirs2.hash)).toBeLessThan(
      hashes.indexOf(merge.hash),
    );
    expect(hashes.indexOf(merge.hash)).toBeLessThan(hashes.indexOf(after.hash));
  });
});
