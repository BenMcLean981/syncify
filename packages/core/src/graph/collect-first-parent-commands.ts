import type { Commit, Hash } from '../commit/commit';
import type { Json } from '../json';
import type { CommitGraph } from './commit-graph';

/**
 * The encoded commands on the first-parent chain from `base` (exclusive) to
 * `head`, oldest first. Null when that chain contains a state delta or does
 * not pass through `base`, since the commands alone then do not explain how
 * the state was reached.
 */
export function collectFirstParentCommands(
  graph: CommitGraph,
  head: Hash,
  base: Hash,
): ReadonlyArray<Json> | null {
  const commits = collectFirstParentCommits(graph, head, base);
  const batches: Array<ReadonlyArray<Json>> = [];

  for (const { delta } of commits ?? []) {
    if (delta.type === 'state') {
      return null;
    }

    batches.push(delta.commands);
  }

  return commits === null ? null : batches.flat();
}

/**
 * The commits on the first-parent chain from `base` (exclusive) to `head`,
 * oldest first. Null when that chain does not pass through `base`.
 */
export function collectFirstParentCommits(
  graph: CommitGraph,
  head: Hash,
  base: Hash,
): ReadonlyArray<Commit> | null {
  const commits: Array<Commit> = [];
  let current: Hash | undefined = head;

  while (current !== base) {
    if (current === undefined) {
      return null;
    }

    const commit = graph.get(current);
    commits.push(commit);
    current = commit.parents[0];
  }

  return commits.reverse();
}
