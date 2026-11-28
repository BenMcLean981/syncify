export type SyncSchedulerOptions = {
  readonly debounceMs: number;
  readonly intervalMs: number;
};

/** Resolves true when the sync reached the server. */
export type SyncAttempt = () => Promise<boolean>;

const FIRST_RETRY_MS = 1_000;

const MAX_RETRY_MS = 60_000;

/**
 * Decides when a sync runs: shortly after local edits stop, on a regular
 * interval, and with back-off after failures. Never runs two at once; a
 * request during a run queues exactly one more run.
 */
export class SyncScheduler {
  private readonly _attempt: SyncAttempt;

  private readonly _options: SyncSchedulerOptions;

  private _debounceTimer: ReturnType<typeof setTimeout> | undefined;

  private _retryTimer: ReturnType<typeof setTimeout> | undefined;

  private _intervalTimer: ReturnType<typeof setInterval> | undefined;

  private _running: Promise<void> | undefined;

  private _rerunRequested = false;

  private _failures = 0;

  private _paused = true;

  public constructor(attempt: SyncAttempt, options: SyncSchedulerOptions) {
    this._attempt = attempt;
    this._options = options;
  }

  public start(): void {
    this._paused = false;
    this._intervalTimer = setInterval(
      () => void this.requestSync(),
      this._options.intervalMs,
    );
  }

  /** Call after each local edit; the sync runs once edits pause. */
  public notifyEdit(): void {
    if (this._paused) {
      return;
    }

    clearTimeout(this._debounceTimer);
    this._debounceTimer = setTimeout(
      () => void this.requestSync(),
      this._options.debounceMs,
    );
  }

  /** Runs a sync now, or once more after the one in progress. */
  public requestSync(): Promise<void> {
    if (this._running) {
      this._rerunRequested = true;

      return this._running;
    }

    this._running = this.runUntilSettled().finally(() => {
      this._running = undefined;
    });

    return this._running;
  }

  /** Stops every automatic sync until start is called again. */
  public stop(): void {
    this._paused = true;
    clearTimeout(this._debounceTimer);
    clearTimeout(this._retryTimer);
    clearInterval(this._intervalTimer);
  }

  private async runUntilSettled(): Promise<void> {
    do {
      this._rerunRequested = false;
      this.recordOutcome(await this._attempt());
    } while (this._rerunRequested);
  }

  private recordOutcome(succeeded: boolean): void {
    clearTimeout(this._retryTimer);

    if (succeeded) {
      this._failures = 0;

      return;
    }

    if (this._paused) {
      return;
    }

    const delay = Math.min(FIRST_RETRY_MS * 2 ** this._failures, MAX_RETRY_MS);
    this._failures += 1;
    this._retryTimer = setTimeout(() => void this.requestSync(), delay);
  }
}
