import type { Commit, Delta, Hash } from '../commit/commit';
import type { CommitGraph } from '../graph/commit-graph';
import type { Codec, Model } from '../model/model';

/**
 * Answers "what is the state at this commit?" by walking first parents back
 * to the root and folding deltas forward. Iterative, so long histories
 * cannot overflow the stack.
 */
export class StateResolver<S, C> {
  private readonly _graph: CommitGraph;

  private readonly _model: Model<S, C>;

  private readonly _codec: Codec<S, C>;

  private readonly _cache = new Map<Hash, S>();

  public constructor(
    graph: CommitGraph,
    model: Model<S, C>,
    codec: Codec<S, C>,
  ) {
    this._graph = graph;
    this._model = model;
    this._codec = codec;
  }

  public resolveState(hash: Hash): S {
    const { unresolved, base } = this.walkBackToKnownState(hash);
    let state = base;

    for (const commit of [...unresolved].reverse()) {
      state = this.applyDelta(state, commit.delta);
      this._cache.set(commit.hash, state);
    }

    return state as S;
  }

  /** Commits from `hash` back to (not including) the nearest cached state. */
  private walkBackToKnownState(hash: Hash): {
    unresolved: ReadonlyArray<Commit>;
    base: S | undefined;
  } {
    const unresolved: Array<Commit> = [];
    let current: Hash | undefined = hash;

    while (current !== undefined && !this._cache.has(current)) {
      const commit = this._graph.get(current);
      unresolved.push(commit);
      current = commit.parents[0];
    }

    const base = current === undefined ? undefined : this._cache.get(current);

    return { unresolved, base };
  }

  private applyDelta(state: S | undefined, delta: Delta): S {
    if (delta.type === 'state') {
      return this._codec.decodeState(delta.state);
    }

    return delta.commands
      .map((json) => this._codec.decodeCommand(json))
      .reduce((s, command) => this._model.apply(s, command), state as S);
  }
}
