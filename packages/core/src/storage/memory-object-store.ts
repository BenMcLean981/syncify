import type { Commit, Hash } from '../commit/commit';
import type { ObjectStore } from './stores';

export class MemoryObjectStore implements ObjectStore {
  private readonly _commits = new Map<Hash, Commit>();

  public async loadAll(): Promise<ReadonlyArray<Commit>> {
    return [...this._commits.values()];
  }

  public async save(commits: ReadonlyArray<Commit>): Promise<void> {
    commits
      .filter((commit) => !this._commits.has(commit.hash))
      .forEach((commit) => this._commits.set(commit.hash, commit));
  }
}
