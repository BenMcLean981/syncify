import type { HistoryEntry, PendingMerge } from '../repo/repo';

/**
 * One auto-synced document for consumers who never see branches. Edits
 * apply locally and instantly; syncing happens in the background.
 */
export interface SyncedDocument<S, C> {
  /** Immutable; replaced on every change. */
  readonly snapshot: DocumentSnapshot<S, C>;

  /** Matches React's useSyncExternalStore. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;

  /** Local-first: never waits on the network. */
  apply(...commands: ReadonlyArray<C>): void;

  undo(): void;

  redo(): void;

  /** The saved history of the synced branch, newest first. */
  readHistory(limit?: number): Promise<ReadonlyArray<HistoryEntry<S, C>>>;

  syncNow(): Promise<void>;

  pause(): void;

  resume(): void;

  /** Resolves once every local change so far has been written to storage. */
  waitUntilSaved(): Promise<void>;

  close(): Promise<void>;
}

export type DocumentSnapshot<S, C> = {
  readonly state: S;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly sync: SyncStatus;
  readonly conflict: Conflict<S, C> | null;
};

export type SyncStatus = {
  readonly connection: 'online' | 'offline' | 'unknown';
  readonly activity: 'idle' | 'syncing' | 'paused';
  readonly relation: 'up-to-date' | 'ahead' | 'behind' | 'diverged' | 'unknown';
  /** Local commits the server has not seen. */
  readonly pendingCommits: number;
  readonly lastSyncedAt: number | null;
  readonly lastError: SyncError | null;
};

/**
 * What went wrong most recently. "network": the remote could not be
 * reached; "server": it answered with a failure; "local": something on this
 * device failed (storage, or an undo that could not be done).
 */
export type SyncError = {
  readonly kind: 'network' | 'server' | 'local';
  readonly message: string;
};

/** A merge waiting for a person. Rebuilt if either side moves. */
export type Conflict<S, C> = Pick<
  PendingMerge<S, C>,
  'base' | 'ours' | 'theirs' | 'ourCommands' | 'theirCommands' | 'reason'
> & {
  resolve(result: { commands: ReadonlyArray<C> } | { state: S }): Promise<void>;
};
