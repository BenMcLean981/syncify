import { describe, expect, it } from 'vitest';

import { makeChange, makeRoot } from '../../testing/commits';
import { CommitGraph } from '../commit-graph';

describe('CommitGraph', () => {
  it('accepts a commit only once its parents are present', () => {
    const graph = new CommitGraph();
    const root = makeRoot();
    const child = makeChange(root.hash, [{ op: 'add', n: 1 }]);

    expect(() => graph.add(child)).toThrow(/missing parent/i);

    graph.add(root);
    graph.add(child);

    expect(graph.has(root.hash)).toBe(true);
    expect(graph.has(child.hash)).toBe(true);
  });

  it('rejects a commit whose content does not match its hash', () => {
    const graph = new CommitGraph();
    const root = makeRoot();
    const tampered = {
      ...makeChange(root.hash, [{ op: 'add', n: 1 }]),
      parents: [root.hash, root.hash],
    };

    graph.add(root);

    expect(() => graph.add(tampered)).toThrow(/hash/i);
    expect(graph.has(tampered.hash)).toBe(false);
  });
});
