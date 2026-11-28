import type { Hash } from '../commit/commit';
import type { CommitGraph } from './commit-graph';

/** Every commit reachable from `head`, including `head` itself. */
export function collectAncestors(
  graph: CommitGraph,
  head: Hash,
): ReadonlySet<Hash> {
  const seen = new Set<Hash>();
  const toVisit = [head];

  while (toVisit.length > 0) {
    const hash = toVisit.pop() as Hash;

    if (!seen.has(hash)) {
      seen.add(hash);
      toVisit.push(...graph.get(hash).parents);
    }
  }

  return seen;
}
