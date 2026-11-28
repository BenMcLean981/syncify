import { type Commit, type Hash, isCommitIntact } from '../commit/commit';

/**
 * An append-only, in-memory index of commits. Every commit's parents are
 * present before it is, so walks never hit a missing commit.
 */
export class CommitGraph {
  private readonly _commits = new Map<Hash, Commit>();

  public add(commit: Commit): void {
    if (!isCommitIntact(commit)) {
      throw new Error(`Commit "${commit.hash}" does not match its hash.`);
    }

    const missing = commit.parents.find((parent) => !this.has(parent));

    if (missing !== undefined) {
      throw new Error(
        `Commit "${commit.hash}" has a missing parent "${missing}".`,
      );
    }

    this._commits.set(commit.hash, commit);
  }

  public get(hash: Hash): Commit {
    const commit = this._commits.get(hash);

    if (commit === undefined) {
      throw new Error(`No commit "${hash}".`);
    }

    return commit;
  }

  public has(hash: Hash): boolean {
    return this._commits.has(hash);
  }
}
