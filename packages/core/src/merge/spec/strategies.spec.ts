import { describe, expect, it } from 'vitest';

import {
  type CounterCommand,
  counterModel,
  type CounterState,
} from '../../testing/counter';
import type { MergeInput } from '../merge-strategy';
import {
  firstOf,
  keepOurs,
  keepTheirs,
  manual,
  replayOurs,
  replayTheirs,
} from '../strategies';

describe('keepOurs', () => {
  it('resolves with no commands, leaving our state as the result', async () => {
    expect(
      await keepOurs<CounterState, CounterCommand>().resolve(input),
    ).toEqual({
      type: 'resolved',
      result: { commands: [] },
    });
  });
});

describe('keepTheirs', () => {
  it('replaces our state with theirs', async () => {
    expect(
      await keepTheirs<CounterState, CounterCommand>().resolve(input),
    ).toEqual({
      type: 'resolved',
      result: { state: { value: 20 } },
    });
  });
});

describe('replayTheirs', () => {
  it('runs their commands on top of our state', async () => {
    expect(await replayTheirs(counterModel).resolve(input)).toEqual({
      type: 'resolved',
      result: { commands: [{ op: 'multiply', n: 2 }] },
    });
  });

  it('defers when a command fails on our state or their commands are unknown', async () => {
    const capped = {
      apply(state: CounterState, command: CounterCommand): CounterState {
        const next = counterModel.apply(state, command);
        if (next.value > 25) throw new Error('Value is capped at 25.');
        return next;
      },
    };

    expect(await replayTheirs(capped).resolve(input)).toMatchObject({
      type: 'deferred',
    });
    expect(
      await replayTheirs(counterModel).resolve({
        ...input,
        theirCommands: null,
      }),
    ).toMatchObject({ type: 'deferred' });
  });
});

describe('replayOurs', () => {
  it('runs our commands on top of their state, stored as a state', async () => {
    expect(await replayOurs(counterModel).resolve(input)).toEqual({
      type: 'resolved',
      result: { state: { value: 25 } },
    });
  });

  it('defers when our commands are unknown', async () => {
    expect(
      await replayOurs(counterModel).resolve({ ...input, ourCommands: null }),
    ).toMatchObject({ type: 'deferred' });
  });
});

describe('firstOf', () => {
  it('uses the first strategy that resolves, and defers if none does', async () => {
    const strategy = firstOf(
      manual<CounterState, CounterCommand>(),
      keepTheirs(),
    );

    expect(await strategy.resolve(input)).toEqual({
      type: 'resolved',
      result: { state: { value: 20 } },
    });
    expect(await firstOf(manual(), manual()).resolve(input)).toMatchObject({
      type: 'deferred',
    });
  });
});

/** Base 10; we added 5 (15); they multiplied by 2 (20). */
const input: MergeInput<CounterState, CounterCommand> = {
  base: { value: 10 },
  ours: { value: 15 },
  theirs: { value: 20 },
  ourCommands: [{ op: 'add', n: 5 }],
  theirCommands: [{ op: 'multiply', n: 2 }],
};
