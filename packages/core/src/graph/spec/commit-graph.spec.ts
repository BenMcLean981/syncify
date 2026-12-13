import { describe, expect, it } from 'vitest';

import { createChangeCommit } from '../../commit/change-commit';
import { createRootCommit } from '../../commit/root-commit';
import { CommitGraph } from '../commit-graph';

describe('CommitGraph', () => {
  it('accepts a commit only once its parents are present', () => {
    const graph = new CommitGraph();

    expect(() => graph.add(child)).toThrow(/missing parent/i);

    graph.add(root);
    graph.add(child);

    expect(graph.has(root.hash)).toBe(true);
    expect(graph.has(child.hash)).toBe(true);
  });

  it('rejects a commit whose content does not match its hash', () => {
    const graph = new CommitGraph();
    const tampered = { ...child, parents: [root.hash, root.hash] };

    graph.add(root);

    expect(() => graph.add(tampered)).toThrow(/hash/i);
    expect(graph.has(tampered.hash)).toBe(false);
  });
});

const root = createRootCommit({
  state: { value: 0 },
});

const child = createChangeCommit({
  parents: [root.hash],
  delta: { type: 'commands', commands: [{ op: 'add', n: 1 }] },
});
