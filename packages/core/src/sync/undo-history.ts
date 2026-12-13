import type { Hash } from '../commit/commit';

/**
 * This session's undo and redo stacks. Undo is a user-interface concept, so
 * it lives here rather than in the shared graph. Entries are promises
 * because an edit's commit may still be queued when it is undone.
 */
export class UndoHistory {
  private readonly _undo: Array<Promise<Hash>> = [];

  private readonly _redo: Array<Promise<Hash>> = [];

  public get canUndo(): boolean {
    return this._undo.length > 0;
  }

  public get canRedo(): boolean {
    return this._redo.length > 0;
  }

  /** A new edit; clears the redo stack. */
  public recordEdit(commit: Promise<Hash>): void {
    this._undo.push(commit);
    this._redo.length = 0;
  }

  /** Moves the latest edit to the redo stack and returns it. */
  public takeUndo(): Promise<Hash> | undefined {
    const commit = this._undo.pop();

    if (commit !== undefined) {
      this._redo.push(commit);
    }

    return commit;
  }

  /** Takes the latest undone edit; record its re-application with recordRedo. */
  public takeRedo(): Promise<Hash> | undefined {
    return this._redo.pop();
  }

  /** The commit that re-applied an undone edit; undoable again. */
  public recordRedo(commit: Promise<Hash>): void {
    this._undo.push(commit);
  }

  /** Drops an undone edit that turned out not to be undoable. */
  public forgetRedo(commit: Promise<Hash>): void {
    const index = this._redo.indexOf(commit);

    if (index !== -1) {
      this._redo.splice(index, 1);
    }
  }

  /** Follows commits that were replaced, e.g. by a rebase. */
  public remap(replaced: ReadonlyMap<Hash, Hash>): void {
    const follow = (commit: Promise<Hash>) =>
      commit.then((hash) => replaced.get(hash) ?? hash);

    this._undo.splice(0, this._undo.length, ...this._undo.map(follow));
    this._redo.splice(0, this._redo.length, ...this._redo.map(follow));
  }
}
