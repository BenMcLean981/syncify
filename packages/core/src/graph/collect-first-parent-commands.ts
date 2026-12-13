import type { Hash } from '../commit/commit';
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
  const batches: Array<ReadonlyArray<Json>> = [];
  let current: Hash | undefined = head;

  while (current !== base) {
    if (current === undefined) {
      return null;
    }

    const commit = graph.get(current);

    if (commit.delta.type === 'state') {
      return null;
    }

    batches.push(commit.delta.commands);
    current = commit.parents[0];
  }

  return batches.reverse().flat();
}
