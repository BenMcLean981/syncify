import type { Commit, Hash } from '../commit/commit';
import type { RefName } from '../storage/stores';

/** What a server exposes. Three calls, one round trip each. */
export interface Remote {
  listRefs(): Promise<Readonly<Record<RefName, Hash>>>;

  /** Commits reachable from `want` and not from `have`, parents first. */
  fetch(
    want: ReadonlyArray<Hash>,
    have: ReadonlyArray<Hash>,
  ): Promise<ReadonlyArray<Commit>>;

  /** Stores the commits, then applies every ref update, or none. */
  push(
    commits: ReadonlyArray<Commit>,
    updates: ReadonlyArray<RefUpdate>,
  ): Promise<PushResult>;
}

export type RefUpdate = {
  readonly ref: RefName;
  /** Undefined when the ref should not exist yet. */
  readonly expected: Hash | undefined;
  readonly next: Hash;
};

export type PushResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly rejected: ReadonlyArray<{
        readonly ref: RefName;
        readonly actual: Hash | undefined;
      }>;
    };
