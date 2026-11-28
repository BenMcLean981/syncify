import type { Hash } from '../commit/commit';
import { collectAncestors } from './collect-ancestors';
import type { CommitGraph } from './commit-graph';
import { findMergeBase } from './find-merge-base';

export type Relation =
  | { readonly kind: 'equal' }
  | { readonly kind: 'ahead'; readonly ahead: number }
  | { readonly kind: 'behind'; readonly behind: number }
  | {
      readonly kind: 'diverged';
      readonly base: Hash;
      readonly ahead: number;
      readonly behind: number;
    };

/** How `ours` relates to `theirs`: which commits each has that the other lacks. */
export function compareHeads(
  graph: CommitGraph,
  ours: Hash,
  theirs: Hash,
): Relation {
  const ourAncestors = collectAncestors(graph, ours);
  const theirAncestors = collectAncestors(graph, theirs);

  const ahead = countMissingFrom(ourAncestors, theirAncestors);
  const behind = countMissingFrom(theirAncestors, ourAncestors);

  if (ahead === 0 && behind === 0) {
    return { kind: 'equal' };
  }

  if (behind === 0) {
    return { kind: 'ahead', ahead };
  }

  if (ahead === 0) {
    return { kind: 'behind', behind };
  }

  const base = findMergeBase(graph, ours, theirs) as Hash;

  return { kind: 'diverged', base, ahead, behind };
}

function countMissingFrom(
  source: ReadonlySet<Hash>,
  other: ReadonlySet<Hash>,
): number {
  return [...source].filter((hash) => !other.has(hash)).length;
}
