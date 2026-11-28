/**
 * Turns a divergence into a result. The result is stored in the merge
 * commit, so a strategy may be slow, non-deterministic or ask a person and
 * history still replays identically.
 */
export interface MergeStrategy<S, C> {
  resolve(input: MergeInput<S, C>): Promise<MergeDecision<S, C>>;
}

export type MergeInput<S, C> = {
  readonly base: S;
  readonly ours: S;
  readonly theirs: S;
  /** Our first-parent commands since the base; null if a state delta is in the way. */
  readonly ourCommands: ReadonlyArray<C> | null;
  /** Their first-parent commands since the base; null if a state delta is in the way. */
  readonly theirCommands: ReadonlyArray<C> | null;
};

/** Applied to our state: either commands to run on it or a replacement. */
export type MergeResult<S, C> =
  | { readonly commands: ReadonlyArray<C> }
  | { readonly state: S };

export type MergeDecision<S, C> =
  | { readonly type: 'resolved'; readonly result: MergeResult<S, C> }
  | { readonly type: 'deferred'; readonly reason?: string };
