import { describe, expect, it } from 'vitest';

import { createRootCommit } from '../../commit/commit';
import { manual, replayTheirs } from '../../merge/strategies';
import { MemoryObjectStore } from '../../storage/memory-object-store';
import { MemoryRefStore } from '../../storage/memory-ref-store';
import {
  type CounterCommand,
  counterCodec,
  counterModel,
  type CounterState,
} from '../../testing/counter';
import { branchRef, MAIN, Repo } from '../repo';

describe('Repo.open', () => {
  it('starts a new document at its deterministic root on main', async () => {
    const repo = await Repo.open(makeOptions());

    const expectedRoot = createRootCommit({
      document: 'doc-1',
      schema: 'counter@1',
      state: { value: 10 },
    });

    expect(await repo.readHead(branchRef(MAIN))).toBe(expectedRoot.hash);
    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 10 });
  });
});

describe('Repo.commit', () => {
  it('applies commands on a branch and persists them in the stores', async () => {
    const options = makeOptions();
    const repo = await Repo.open(options);

    await repo.commit(MAIN, [{ op: 'add', n: 5 }]);
    await repo.commit(MAIN, [{ op: 'multiply', n: 2 }]);

    const reopened = await Repo.open({ ...options, author: 'someone-else' });
    expect(await reopened.readState(branchRef(MAIN))).toEqual({ value: 30 });
  });
});

describe('Repo.createBranch', () => {
  it('starts a branch at a ref, and its commits leave the source alone', async () => {
    const repo = await Repo.open(makeOptions());
    await repo.commit(MAIN, [{ op: 'add', n: 1 }]);

    await repo.createBranch('feature', branchRef(MAIN));
    await repo.commit('feature', [{ op: 'add', n: 100 }]);

    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 11 });
    expect(await repo.readState(branchRef('feature'))).toEqual({ value: 111 });
  });
});

describe('Repo.merge', () => {
  it('fast-forwards when behind and does nothing when up to date', async () => {
    const repo = await Repo.open(makeOptions());
    await repo.createBranch('feature', branchRef(MAIN));
    const featureHead = await repo.commit('feature', [{ op: 'add', n: 1 }]);

    expect(await repo.merge(MAIN, branchRef('feature'), manual())).toEqual({
      type: 'fast-forward',
      head: featureHead,
    });
    expect(await repo.readHead(branchRef(MAIN))).toBe(featureHead);
    expect(await repo.merge(MAIN, branchRef('feature'), manual())).toEqual({
      type: 'up-to-date',
    });
  });

  it('records the strategy result in a merge commit with both heads as parents', async () => {
    const repo = await Repo.open(makeOptions());
    await repo.createBranch('feature', branchRef(MAIN));
    await repo.commit(MAIN, [{ op: 'add', n: 5 }]);
    await repo.commit('feature', [{ op: 'multiply', n: 2 }]);

    const outcome = await repo.merge(
      MAIN,
      branchRef('feature'),
      replayTheirs(counterModel),
    );

    expect(outcome.type).toBe('merged');
    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 30 });
    expect(await repo.compare(branchRef(MAIN), branchRef('feature'))).toEqual({
      kind: 'ahead',
      ahead: 2,
    });
  });

  it('leaves the branch alone when the strategy defers, until the merge is completed', async () => {
    const repo = await Repo.open(makeOptions());
    await repo.createBranch('feature', branchRef(MAIN));
    const ourHead = await repo.commit(MAIN, [{ op: 'add', n: 5 }]);
    await repo.commit('feature', [{ op: 'multiply', n: 2 }]);

    const outcome = await repo.merge(MAIN, branchRef('feature'), manual());

    if (outcome.type !== 'deferred') throw new Error('Expected a deferral.');
    expect(outcome.pending).toMatchObject({
      base: { value: 10 },
      ours: { value: 15 },
      theirs: { value: 20 },
      ourCommands: [{ op: 'add', n: 5 }],
      theirCommands: [{ op: 'multiply', n: 2 }],
    });
    expect(await repo.readHead(branchRef(MAIN))).toBe(ourHead);

    await repo.completeMerge(outcome.pending, { state: { value: 99 } });

    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 99 });
    expect(await repo.compare(branchRef(MAIN), branchRef('feature'))).toEqual({
      kind: 'ahead',
      ahead: 2,
    });
  });
});

describe('Repo.revert', () => {
  it('applies the inverse of a past commit to the current head, keeping later work', async () => {
    const repo = await Repo.open(makeOptions());
    const plusFive = await repo.commit(MAIN, [{ op: 'add', n: 5 }]);
    await repo.commit(MAIN, [{ op: 'multiply', n: 2 }]);

    await repo.revert(MAIN, plusFive);

    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 25 });
  });
});

describe('Repo.revert for a model without invert', () => {
  it('replays the commits after the target without it, storing the result', async () => {
    const repo = await Repo.open({
      ...makeOptions(),
      model: { apply: counterModel.apply },
    });
    const plusFive = await repo.commit(MAIN, [{ op: 'add', n: 5 }]);
    await repo.commit(MAIN, [{ op: 'multiply', n: 2 }]);

    await repo.revert(MAIN, plusFive);

    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 20 });
    expect((await repo.readHistory(branchRef(MAIN), 1))[0].kind).toBe('undo');
  });

  it('undoes several changes in a row', async () => {
    const repo = await Repo.open({
      ...makeOptions(),
      model: { apply: counterModel.apply },
    });
    const plusFive = await repo.commit(MAIN, [{ op: 'add', n: 5 }]);
    const timesTwo = await repo.commit(MAIN, [{ op: 'multiply', n: 2 }]);

    await repo.revert(MAIN, timesTwo);
    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 15 });

    await repo.revert(MAIN, plusFive);
    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 10 });
  });

  it('refuses to undo a change made before a merge', async () => {
    const repo = await Repo.open({
      ...makeOptions(),
      model: { apply: counterModel.apply },
    });
    await repo.createBranch('feature', branchRef(MAIN));
    const plusFive = await repo.commit(MAIN, [{ op: 'add', n: 5 }]);
    await repo.commit('feature', [{ op: 'multiply', n: 2 }]);
    await repo.merge(MAIN, branchRef('feature'), replayTheirs(counterModel));
    const head = await repo.readHead(branchRef(MAIN));

    await expect(repo.revert(MAIN, plusFive)).rejects.toThrow(
      'This change was made before a merge, so it cannot be undone.',
    );
    expect(await repo.readHead(branchRef(MAIN))).toBe(head);
  });
});

describe('Repo.readHistory', () => {
  it('lists commits newest first with their kind, author, commands and resulting state', async () => {
    const repo = await Repo.open({ ...makeOptions(), clock: () => 42 });
    const plusFive = await repo.commit(MAIN, [{ op: 'add', n: 5 }]);
    await repo.commit(MAIN, [{ op: 'multiply', n: 2 }]);

    const history = await repo.readHistory(branchRef(MAIN));

    expect(
      history.map(({ kind, author, commands, state }) => ({
        kind,
        author,
        commands,
        state,
      })),
    ).toEqual([
      {
        kind: 'change',
        author: 'laptop',
        commands: [{ op: 'multiply', n: 2 }],
        state: { value: 30 },
      },
      {
        kind: 'change',
        author: 'laptop',
        commands: [{ op: 'add', n: 5 }],
        state: { value: 15 },
      },
      { kind: 'root', author: null, commands: null, state: { value: 10 } },
    ]);
    expect(history[1]).toMatchObject({ hash: plusFive, time: 42 });
    expect(await repo.readHistory(branchRef(MAIN), 1)).toHaveLength(1);
  });

  it('marks merges and undos', async () => {
    const repo = await Repo.open(makeOptions());
    await repo.createBranch('feature', branchRef(MAIN));
    const plusFive = await repo.commit(MAIN, [{ op: 'add', n: 5 }]);
    await repo.commit('feature', [{ op: 'multiply', n: 2 }]);
    await repo.merge(MAIN, branchRef('feature'), replayTheirs(counterModel));
    await repo.revert(MAIN, plusFive);

    const kinds = (await repo.readHistory(branchRef(MAIN))).map((e) => e.kind);

    expect(kinds.slice(0, 2)).toEqual(['undo', 'merge']);
    expect(kinds).toHaveLength(5);
  });
});

describe('Repo.rebase', () => {
  it('replays our commits on top of theirs as new commits, keeping history linear', async () => {
    const repo = await Repo.open(makeOptions());
    await repo.createBranch('feature', branchRef(MAIN));
    const plusFive = await repo.commit(MAIN, [{ op: 'add', n: 5 }]);
    const theirHead = await repo.commit('feature', [{ op: 'multiply', n: 2 }]);

    const outcome = await repo.rebase(MAIN, branchRef('feature'));

    if (outcome.type !== 'rebased')
      throw new Error(`Expected a rebase, got ${outcome.type}.`);
    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 25 });
    expect(await repo.compare(branchRef(MAIN), branchRef('feature'))).toEqual({
      kind: 'ahead',
      ahead: 1,
    });
    const [replayed] = await repo.readHistory(branchRef(MAIN), 1);
    expect(replayed).toMatchObject({
      kind: 'change',
      author: 'laptop',
      parents: [theirHead],
    });
    expect(outcome.replaced.get(plusFive)).toBe(replayed.hash);
  });

  it('is not possible when our commits include a merge', async () => {
    const repo = await Repo.open(makeOptions());
    await repo.createBranch('feature', branchRef(MAIN));
    await repo.createBranch('side', branchRef(MAIN));
    await repo.commit('side', [{ op: 'add', n: 1 }]);
    await repo.commit(MAIN, [{ op: 'add', n: 2 }]);
    await repo.merge(MAIN, branchRef('side'), replayTheirs(counterModel));
    await repo.commit('feature', [{ op: 'multiply', n: 2 }]);
    const before = await repo.readHead(branchRef(MAIN));

    const outcome = await repo.rebase(MAIN, branchRef('feature'));

    expect(outcome).toMatchObject({ type: 'not-possible' });
    expect(await repo.readHead(branchRef(MAIN))).toBe(before);
  });

  it('is not possible when one of our commands fails on their state', async () => {
    const capped = {
      apply(state: CounterState, command: CounterCommand): CounterState {
        const next = counterModel.apply(state, command);
        if (next.value > 25) throw new Error('Value is capped at 25.');
        return next;
      },
    };
    const repo = await Repo.open({ ...makeOptions(), model: capped });
    await repo.createBranch('feature', branchRef(MAIN));
    await repo.commit(MAIN, [{ op: 'add', n: 10 }]);
    await repo.commit('feature', [{ op: 'multiply', n: 2 }]);

    expect(await repo.rebase(MAIN, branchRef('feature'))).toEqual({
      type: 'not-possible',
      reason: 'Value is capped at 25.',
    });
  });
});

function makeOptions(initial: CounterState = { value: 10 }) {
  return {
    document: 'doc-1',
    initial,
    model: counterModel,
    codec: counterCodec,
    objects: new MemoryObjectStore(),
    refs: new MemoryRefStore(),
    author: 'laptop',
  };
}
