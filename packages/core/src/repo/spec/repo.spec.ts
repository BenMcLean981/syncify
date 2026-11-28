import { describe, expect, it } from 'vitest';

import { createRootCommit } from '../../commit/commit';
import { MemoryObjectStore } from '../../storage/memory-object-store';
import { MemoryRefStore } from '../../storage/memory-ref-store';
import {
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
