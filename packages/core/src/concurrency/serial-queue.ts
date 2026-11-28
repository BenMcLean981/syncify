/**
 * Runs async operations one at a time, in the order they were queued. A
 * failed operation rejects its own promise without blocking later ones.
 */
export class SerialQueue {
  private _tail: Promise<unknown> = Promise.resolve();

  public run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this._tail.then(operation);
    this._tail = result.catch(() => undefined);

    return result;
  }

  /** Resolves once every operation queued so far has settled. */
  public async waitUntilIdle(): Promise<void> {
    await this._tail;
  }
}
