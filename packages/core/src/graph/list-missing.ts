import type { Commit, Hash } from '../commit/commit';
import { collectAncestors } from './collect-ancestors';
import type { CommitGraph } from './commit-graph';

/**
 * Commits reachable from `want` but not from `have`, parents before
 * children, so a receiver can add them in order. Hashes in `have` that this
 * graph does not know are ignored.
 */
export function listMissing(
  graph: CommitGraph,
  want: ReadonlyArray<Hash>,
  have: ReadonlyArray<Hash>,
): ReadonlyArray<Commit> {
  const excluded = collectAncestorsOfAll(graph, have);
  const ordered: Array<Commit> = [];
  const visited = new Set<Hash>(excluded);

  for (const head of want) {
    appendPostOrder(graph, head, visited, ordered);
  }

  return ordered;
}

function collectAncestorsOfAll(
  graph: CommitGraph,
  heads: ReadonlyArray<Hash>,
): ReadonlySet<Hash> {
  const result = new Set<Hash>();

  heads
    .filter((head) => graph.has(head))
    .forEach((head) => {
      collectAncestors(graph, head).forEach((h) => result.add(h));
    });

  return result;
}

/** Iterative post-order walk: a commit is appended after all its parents. */
function appendPostOrder(
  graph: CommitGraph,
  head: Hash,
  visited: Set<Hash>,
  ordered: Array<Commit>,
): void {
  const stack: Array<{ hash: Hash; expanded: boolean }> = [
    { hash: head, expanded: false },
  ];

  while (stack.length > 0) {
    const frame = stack.pop() as { hash: Hash; expanded: boolean };

    if (frame.expanded) {
      ordered.push(graph.get(frame.hash));
    } else if (!visited.has(frame.hash)) {
      visited.add(frame.hash);
      stack.push({ hash: frame.hash, expanded: true });
      graph
        .get(frame.hash)
        .parents.forEach((parent) =>
          stack.push({ hash: parent, expanded: false }),
        );
    }
  }
}
