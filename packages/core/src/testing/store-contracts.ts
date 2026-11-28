import { describe, expect, it } from 'vitest';

import type { ObjectStore, RefStore } from '../storage/stores';
import { makeChange, makeRoot } from './commits';
import { add } from './counter';

/** The behavior every ObjectStore must have. Call from a spec file. */
export function describeObjectStoreContract(
  name: string,
  makeStore: () => Promise<ObjectStore>,
): void {
  describe(`${name} (ObjectStore contract)`, () => {
    it('saves idempotently and loads in the order saved', async () => {
      const store = await makeStore();
      const root = makeRoot();
      const child = makeChange(root.hash, [add(1)]);
      const grandchild = makeChange(child.hash, [add(2)]);

      await store.save([root]);
      await store.save([root, child]);
      await store.save([grandchild, child]);

      expect(await store.loadAll()).toEqual([root, child, grandchild]);
    });
  });
}

/** The behavior every RefStore must have. Call from a spec file. */
export function describeRefStoreContract(
  name: string,
  makeStore: () => Promise<RefStore>,
): void {
  describe(`${name} (RefStore contract)`, () => {
    it('moves a ref only from the value the caller expects', async () => {
      const refs = await makeStore();

      expect(await refs.compareAndSwap('heads/main', undefined, 'a')).toBe(
        true,
      );
      expect(await refs.compareAndSwap('heads/main', undefined, 'b')).toBe(
        false,
      );
      expect(await refs.compareAndSwap('heads/main', 'x', 'b')).toBe(false);
      expect(await refs.read('heads/main')).toBe('a');
      expect(await refs.compareAndSwap('heads/main', 'a', 'b')).toBe(true);
      expect(await refs.read('heads/main')).toBe('b');
    });

    it('deletes a ref when swapped to undefined', async () => {
      const refs = await makeStore();
      await refs.compareAndSwap('heads/old', undefined, 'a');

      expect(await refs.compareAndSwap('heads/old', 'a', undefined)).toBe(true);
      expect(await refs.read('heads/old')).toBeUndefined();
    });

    it('lists refs under a prefix', async () => {
      const refs = await makeStore();
      await refs.compareAndSwap('heads/main', undefined, 'a');
      await refs.compareAndSwap('heads/feature', undefined, 'b');
      await refs.compareAndSwap('remotes/origin/main', undefined, 'c');

      expect(await refs.list('heads/')).toEqual(
        new Map([
          ['heads/main', 'a'],
          ['heads/feature', 'b'],
        ]),
      );
      expect((await refs.list()).size).toBe(3);
    });

    it('lets exactly one of two racing swaps from the same value win', async () => {
      const refs = await makeStore();
      await refs.compareAndSwap('heads/main', undefined, 'a');

      const results = await Promise.all([
        refs.compareAndSwap('heads/main', 'a', 'b'),
        refs.compareAndSwap('heads/main', 'a', 'c'),
      ]);

      expect(results.filter(Boolean)).toHaveLength(1);
    });
  });
}
