import type {
  MergeDecision,
  MergeInput,
  MergeStrategy,
} from './merge-strategy';

/** Delegates to whichever strategy was selected most recently. */
export class SelectableMergeStrategy<S, C> implements MergeStrategy<S, C> {
  private _current: MergeStrategy<S, C>;

  public constructor(initial: MergeStrategy<S, C>) {
    this._current = initial;
  }

  public select(strategy: MergeStrategy<S, C>): void {
    this._current = strategy;
  }

  public resolve(input: MergeInput<S, C>): Promise<MergeDecision<S, C>> {
    return this._current.resolve(input);
  }
}
