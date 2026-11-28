import type { Model } from '../model/model';
import type { MergeDecision, MergeStrategy } from './merge-strategy';

/** Keep our state; their commits are recorded as merged but have no effect. */
export function keepOurs<S, C>(): MergeStrategy<S, C> {
  return {
    resolve: async () => ({ type: 'resolved', result: { commands: [] } }),
  };
}

/** Take their state wholesale. */
export function keepTheirs<S, C>(): MergeStrategy<S, C> {
  return {
    resolve: async ({ theirs }) => ({
      type: 'resolved',
      result: { state: theirs },
    }),
  };
}

/**
 * Run their commands on top of our state, so both sides' edits survive.
 * Defers when their commands are unavailable or one of them throws.
 */
export function replayTheirs<S, C>(model: Model<S, C>): MergeStrategy<S, C> {
  return {
    resolve: async ({ ours, theirCommands }) => {
      const replay = tryReplay(model, ours, theirCommands);

      return replay.ok
        ? { type: 'resolved', result: { commands: replay.commands } }
        : { type: 'deferred', reason: replay.reason };
    },
  };
}

/** Run our commands on top of their state; stored as a state delta. */
export function replayOurs<S, C>(model: Model<S, C>): MergeStrategy<S, C> {
  return {
    resolve: async ({ theirs, ourCommands }) => {
      const replay = tryReplay(model, theirs, ourCommands);

      return replay.ok
        ? { type: 'resolved', result: { state: replay.state } }
        : { type: 'deferred', reason: replay.reason };
    },
  };
}

/** Always defers, so a person can resolve the merge. */
export function manual<S, C>(): MergeStrategy<S, C> {
  return {
    resolve: async () => ({
      type: 'deferred',
      reason: 'Waiting for someone to resolve it.',
    }),
  };
}

/** Tries each strategy in order and uses the first that does not defer. */
export function firstOf<S, C>(
  ...strategies: ReadonlyArray<MergeStrategy<S, C>>
): MergeStrategy<S, C> {
  return {
    resolve: async (input) => {
      let last: MergeDecision<S, C> = { type: 'deferred' };

      for (const strategy of strategies) {
        last = await strategy.resolve(input);

        if (last.type === 'resolved') {
          return last;
        }
      }

      return last;
    },
  };
}

type Replay<S, C> =
  | { ok: true; state: S; commands: ReadonlyArray<C> }
  | { ok: false; reason: string };

function tryReplay<S, C>(
  model: Model<S, C>,
  start: S,
  commands: ReadonlyArray<C> | null,
): Replay<S, C> {
  if (commands === null) {
    return { ok: false, reason: 'The commands to replay are not available.' };
  }

  try {
    const state = commands.reduce((s, c) => model.apply(s, c), start);

    return { ok: true, state, commands };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);

    return { ok: false, reason };
  }
}
