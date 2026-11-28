import type { Hash } from '../commit/commit';
import { collectAncestors } from './collect-ancestors';
import type { CommitGraph } from './commit-graph';

/**
 * The best common ancestor of `a` and `b`: a common ancestor that is not an
 * ancestor of any other common ancestor. With criss-cross histories more
 * than one qualifies; the smallest hash is returned so the answer is stable.
 */
export function findMergeBase(
  graph: CommitGraph,
  a: Hash,
  b: Hash,
): Hash | undefined {
  const ofB = collectAncestors(graph, b);
  const common = [...collectAncestors(graph, a)].filter((h) => ofB.has(h));
  const dominated = collectProperAncestorsOfAll(graph, common);

  return common.filter((hash) => !dominated.has(hash)).sort()[0];
}

function collectProperAncestorsOfAll(
  graph: CommitGraph,
  hashes: ReadonlyArray<Hash>,
): ReadonlySet<Hash> {
  const result = new Set<Hash>();

  for (const hash of hashes) {
    for (const parent of graph.get(hash).parents) {
      collectAncestors(graph, parent).forEach((h) => result.add(h));
    }
  }

  return result;
}
