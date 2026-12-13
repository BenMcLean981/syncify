import type { Hash } from '../commit/hash';
import { collectAncestors } from './collect-ancestors';
import type { CommitGraph } from './commit-graph';

export function findMergeBase(
  graph: CommitGraph,
  a: Hash,
  b: Hash,
): Hash | undefined {
  const ancestorsB = collectAncestors(graph, b);
  const ancestorsA = collectAncestors(graph, a);

  const commonAncestors = [...ancestorsA].filter((h) => ancestorsB.has(h));

  const properAncestorsOfCommonAncestors = collectProperAncestorsOfAll(
    graph,
    commonAncestors,
  );

  return commonAncestors
    .filter((hash) => !properAncestorsOfCommonAncestors.has(hash))
    .sort()[0];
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
