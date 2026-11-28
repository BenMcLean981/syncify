import type { Commit, Hash } from '../commit/commit';

/** e.g. "heads/main" or "remotes/origin/main". */
export type RefName = string;

/** Append-only persistence for commits. */
export interface ObjectStore {
  loadAll(): Promise<ReadonlyArray<Commit>>;

  /** Idempotent. Callers save parents before children. */
  save(commits: ReadonlyArray<Commit>): Promise<void>;
}

/** Named pointers to commits, moved only by compare-and-swap. */
export interface RefStore {
  read(name: RefName): Promise<Hash | undefined>;

  /** All refs whose name starts with `prefix`. */
  list(prefix?: string): Promise<ReadonlyMap<RefName, Hash>>;

  /**
   * Atomic. Sets `name` to `next` (undefined deletes it) only if it is
   * currently `expected` (undefined means "does not exist"). Returns whether
   * it did.
   */
  compareAndSwap(
    name: RefName,
    expected: Hash | undefined,
    next: Hash | undefined,
  ): Promise<boolean>;
}
