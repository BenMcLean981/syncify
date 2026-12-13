import { describe, expect, it } from 'vitest';

import type { CounterCommand, CounterState } from '../../testing/counter';
import type { MergeInput } from '../merge-strategy';
import { SelectableMergeStrategy } from '../selectable-merge-strategy';
import { keepOurs, keepTheirs } from '../strategies';

describe('SelectableMergeStrategy', () => {
  it('resolves with the strategy selected most recently', async () => {
    const strategy = new SelectableMergeStrategy<CounterState, CounterCommand>(
      keepOurs(),
    );
    expect(await strategy.resolve(input)).toEqual({
      type: 'resolved',
      result: { commands: [] },
    });

    strategy.select(keepTheirs());

    expect(await strategy.resolve(input)).toEqual({
      type: 'resolved',
      result: { state: { value: 20 } },
    });
  });
});

const input: MergeInput<CounterState, CounterCommand> = {
  base: { value: 10 },
  ours: { value: 15 },
  theirs: { value: 20 },
  ourCommands: [],
  theirCommands: [],
};
