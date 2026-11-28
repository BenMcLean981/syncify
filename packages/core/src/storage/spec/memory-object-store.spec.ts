import { describe, expect, it } from 'vitest';

import { makeChange, makeRoot } from '../../testing/commits';
import { add } from '../../testing/counter';
import { MemoryObjectStore } from '../memory-object-store';

describe('MemoryObjectStore', () => {
  it('saves idempotently and loads in the order saved', async () => {
    const store = new MemoryObjectStore();
    const root = makeRoot();
    const child = makeChange(root.hash, [add(1)]);

    await store.save([root]);
    await store.save([root, child]);

    expect(await store.loadAll()).toEqual([root, child]);
  });
});
