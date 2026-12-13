import type { Hash } from '../commit/commit';
import { SerialQueue } from '../concurrency/serial-queue';
import type { MergeResult, MergeStrategy } from '../merge/merge-strategy';
import { NetworkError, RemoteError } from '../remote/remote-errors';
import {
  branchRef,
  MAIN,
  type HistoryEntry,
  type PendingMerge,
  remoteRef,
  type Repo,
} from '../repo/repo';
import type { RefName } from '../storage/stores';
import { SyncScheduler } from './sync-scheduler';
import type {
  Conflict,
  DocumentSnapshot,
  SyncedDocument,
  SyncStatus,
} from './synced-document';
import { UndoHistory } from './undo-history';

/** A cycle gives up after this many rejected pushes and backs off. */
const MAX_PUSH_ATTEMPTS = 5;

export type SyncEngineOptions<S, C> = {
  readonly repo: Repo<S, C>;
  readonly strategy: MergeStrategy<S, C>;
  /** Defaults to "main". */
  readonly branch?: string;
  /** Defaults to "origin". */
  readonly remote?: string;
  /** Sync this long after the last local edit. Defaults to 500 ms. */
  readonly debounceMs?: number;
  /** Sync at least this often. Defaults to 30 s. */
  readonly intervalMs?: number;
  /** Defaults to Date.now. */
  readonly clock?: () => number;
  /**
   * How to integrate remote changes. "merge" (the default) records a merge
   * commit; "rebase" replays unpushed local commits on top for linear
   * history, falling back to a merge when that is not possible.
   */
  readonly integration?: Integration;
};

export type Integration = 'merge' | 'rebase';

/**
 * Keeps one branch of a Repo in sync with a remote. Network calls run
 * outside the local queue; only operations that move local refs (commit,
 * merge, fast-forward) are serialized, so an edit never waits on a request.
 */
export class SyncEngine<S, C> implements SyncedDocument<S, C> {
  private readonly _repo: Repo<S, C>;

  private readonly _branch: string;

  private readonly _remote: string;

  private readonly _strategy: MergeStrategy<S, C>;

  private readonly _clock: () => number;

  private readonly _integration: Integration;

  private readonly _scheduler: SyncScheduler;

  private readonly _history = new UndoHistory();

  private readonly _listeners = new Set<() => void>();

  private _snapshot: DocumentSnapshot<S, C>;

  private readonly _localQueue = new SerialQueue();

  /** A merge the strategy deferred, waiting for a person. */
  private _pending: PendingMerge<S, C> | null = null;

  /** Commands applied locally whose commits are not yet in the repo. */
  private readonly _unsaved: Array<ReadonlyArray<C>> = [];

  private constructor(options: SyncEngineOptions<S, C>, state: S) {
    this._repo = options.repo;
    this._branch = options.branch ?? MAIN;
    this._remote = options.remote ?? 'origin';
    this._strategy = options.strategy;
    this._clock = options.clock ?? Date.now;
    this._integration = options.integration ?? 'merge';
    this._scheduler = new SyncScheduler(() => this.attemptSync(), {
      debounceMs: options.debounceMs ?? 500,
      intervalMs: options.intervalMs ?? 30_000,
    });
    this._snapshot = makeInitialSnapshot(state);
  }

  public static async start<S, C>(
    options: SyncEngineOptions<S, C>,
  ): Promise<SyncEngine<S, C>> {
    const branch = options.branch ?? MAIN;
    const state = await options.repo.readState(branchRef(branch));

    const engine = new SyncEngine(options, state);
    engine._scheduler.start();

    return engine;
  }

  public get snapshot(): DocumentSnapshot<S, C> {
    return this._snapshot;
  }

  public subscribe(listener: () => void): () => void {
    this._listeners.add(listener);

    return () => this._listeners.delete(listener);
  }

  public apply(...commands: ReadonlyArray<C>): void {
    const state = this._repo.applyCommands(this._snapshot.state, commands);
    const { sync } = this._snapshot;
    const pendingCommits = sync.pendingCommits + 1;
    this.publish({
      ...this._snapshot,
      state,
      sync: { ...sync, pendingCommits },
    });

    this._unsaved.push(commands);
    const commit = this.enqueueLocal(async () => {
      const hash = await this._repo.commit(this._branch, commands);
      this._unsaved.shift();

      return hash;
    });
    this._history.recordEdit(commit);
    this.publishHistory();
    this._scheduler.notifyEdit();
  }

  public undo(): void {
    const target = this._history.takeUndo();

    if (target !== undefined) {
      void this.enqueueLocal(() => this.revertOrExplain(target));
      this.afterHistoryChange();
    }
  }

  /** An undo that cannot be done is dropped and explained, not thrown. */
  private async revertOrExplain(target: Promise<Hash>): Promise<void> {
    try {
      await this._repo.revert(this._branch, await target);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);

      this._history.forgetRedo(target);
      this.publishHistory();
      this.publishSync({
        lastError: { kind: 'local', message: `Could not undo: ${reason}` },
      });
    }
  }

  public redo(): void {
    const original = this._history.takeRedo();

    if (original !== undefined) {
      this._history.recordRedo(
        this.enqueueLocal(async () =>
          this._repo.reapply(this._branch, await original),
        ),
      );
      this.afterHistoryChange();
    }
  }

  private afterHistoryChange(): void {
    this.publishHistory();
    void this.refreshSnapshot({});
    this._scheduler.notifyEdit();
  }

  private publishHistory(): void {
    this.publish({
      ...this._snapshot,
      canUndo: this._history.canUndo,
      canRedo: this._history.canRedo,
    });
  }

  public async readHistory(
    limit?: number,
  ): Promise<ReadonlyArray<HistoryEntry<S, C>>> {
    return this._repo.readHistory(branchRef(this._branch), limit);
  }

  public async syncNow(): Promise<void> {
    await this._scheduler.requestSync();
  }

  /** One sync cycle; failures become status, never exceptions. */
  private async attemptSync(): Promise<boolean> {
    this.updateActivity('syncing');

    try {
      await this.runCycle();

      return true;
    } catch (error) {
      await this.refreshSnapshot(describeFailure(error));

      return false;
    } finally {
      this.updateActivity('idle');
    }
  }

  /** Paused wins: a manual sync while paused leaves the status paused. */
  private updateActivity(activity: 'syncing' | 'idle'): void {
    if (this._snapshot.sync.activity !== 'paused') {
      this.publishSync({ activity });
    }
  }

  private async runCycle(): Promise<void> {
    await this.waitUntilSaved();

    for (let attempt = 0; attempt < MAX_PUSH_ATTEMPTS; attempt++) {
      await this._repo.fetch(this._remote);
      const integrated = await this.enqueueLocal(() => this.integrateRemote());

      if (integrated === 'conflict') {
        break;
      }

      const pushed = await this._repo.push(this._branch, this._remote);

      if (pushed.type !== 'rejected') {
        break;
      }
    }

    await this.refreshSnapshot({
      connection: 'online',
      lastSyncedAt: this._clock(),
      lastError: null,
    });
  }

  public pause(): void {
    this._scheduler.stop();
    this.publishSync({ activity: 'paused' });
  }

  public resume(): void {
    this._scheduler.start();
    this.publishSync({ activity: 'idle' });
    void this._scheduler.requestSync();
  }

  public async waitUntilSaved(): Promise<void> {
    await this._localQueue.waitUntilIdle();
  }

  public async close(): Promise<void> {
    this._scheduler.stop();
    await this.waitUntilSaved();
    this._listeners.clear();
  }

  /** Merges the remote branch in; reports whether a person is needed. */
  private async integrateRemote(): Promise<'integrated' | 'conflict'> {
    const tracking = remoteRef(this._remote, this._branch);

    if ((await this._repo.readHead(tracking)) === undefined) {
      return 'integrated';
    }

    if (this._integration === 'rebase' && (await this.tryRebase(tracking))) {
      this._pending = null;

      return 'integrated';
    }

    const outcome = await this._repo.merge(
      this._branch,
      tracking,
      this._strategy,
    );
    this._pending = outcome.type === 'deferred' ? outcome.pending : null;

    return this._pending ? 'conflict' : 'integrated';
  }

  /** Rebases onto `tracking`; false when only a merge can integrate it. */
  private async tryRebase(tracking: RefName): Promise<boolean> {
    const outcome = await this._repo.rebase(this._branch, tracking);

    if (outcome.type === 'rebased') {
      this._history.remap(outcome.replaced);
    }

    return outcome.type !== 'not-possible';
  }

  private async resolveConflict(
    pending: PendingMerge<S, C>,
    result: MergeResult<S, C>,
  ): Promise<void> {
    await this.enqueueLocal(async () => {
      await this._repo.completeMerge(pending, result);
      this._pending = null;
    });
    await this.refreshSnapshot({});
  }

  private describeConflict(): Conflict<S, C> | null {
    const pending = this._pending;

    if (pending === null) {
      return null;
    }

    const { base, ours, theirs, ourCommands, theirCommands, reason } = pending;

    return {
      base,
      ours,
      theirs,
      ourCommands,
      theirCommands,
      reason,
      resolve: (result) => this.resolveConflict(pending, result),
    };
  }

  /**
   * Re-reads state and branch relation from the repo, merging in `sync`.
   * Runs in the local queue, so the unsaved commands layered on top are
   * exactly those not yet in the repo.
   */
  private refreshSnapshot(sync: Partial<SyncStatus>): Promise<void> {
    return this.enqueueLocal(async () => {
      const saved = await this._repo.readState(branchRef(this._branch));
      const state = this._repo.applyCommands(saved, this._unsaved.flat());
      const relation = await this.describeRelation();
      const pendingCommits = relation.pendingCommits + this._unsaved.length;

      this.publish({
        ...this._snapshot,
        state,
        conflict: this.describeConflict(),
        sync: { ...this._snapshot.sync, ...sync, ...relation, pendingCommits },
      });
    });
  }

  private async describeRelation(): Promise<
    Pick<SyncStatus, 'relation' | 'pendingCommits'>
  > {
    const tracking = remoteRef(this._remote, this._branch);

    const ours = await this._repo.readHead(branchRef(this._branch));
    const theirs = await this._repo.readHead(tracking);
    const relation = this._repo.compareCommits(
      ours as Hash,
      theirs ?? this._repo.rootHash,
    );

    switch (relation.kind) {
      case 'equal':
        return { relation: 'up-to-date', pendingCommits: 0 };
      case 'ahead':
        return { relation: 'ahead', pendingCommits: relation.ahead };
      case 'behind':
        return { relation: 'behind', pendingCommits: 0 };
      case 'diverged':
        return { relation: 'diverged', pendingCommits: relation.ahead };
    }
  }

  private publishSync(sync: Partial<SyncStatus>): void {
    this.publish({
      ...this._snapshot,
      sync: { ...this._snapshot.sync, ...sync },
    });
  }

  private publish(snapshot: DocumentSnapshot<S, C>): void {
    this._snapshot = snapshot;
    this._listeners.forEach((listener) => listener());
  }

  /** Runs `operation` after every earlier local operation has finished. */
  private enqueueLocal<T>(operation: () => Promise<T>): Promise<T> {
    return this._localQueue.run(operation);
  }
}

function makeInitialSnapshot<S, C>(state: S): DocumentSnapshot<S, C> {
  return {
    state,
    canUndo: false,
    canRedo: false,
    conflict: null,
    sync: {
      connection: 'unknown',
      activity: 'idle',
      relation: 'unknown',
      pendingCommits: 0,
      lastSyncedAt: null,
      lastError: null,
    },
  };
}

/** Only an unreachable remote means offline; a failing one is still online. */
function describeFailure(error: unknown): Partial<SyncStatus> {
  const message = error instanceof Error ? error.message : String(error);

  if (error instanceof NetworkError) {
    return { connection: 'offline', lastError: { kind: 'network', message } };
  }

  if (error instanceof RemoteError) {
    return { connection: 'online', lastError: { kind: 'server', message } };
  }

  return { lastError: { kind: 'local', message } };
}
