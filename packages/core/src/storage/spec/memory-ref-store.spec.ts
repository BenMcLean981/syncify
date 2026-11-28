import { describe, expect, it } from 'vitest';

import { MemoryRefStore } from '../memory-ref-store';

describe('MemoryRefStore', () => {
  it('moves a ref only from the value the caller expects', async () => {
    const refs = new MemoryRefStore();

    expect(await refs.compareAndSwap('heads/main', undefined, 'a')).toBe(true);
    expect(await refs.compareAndSwap('heads/main', undefined, 'b')).toBe(false);
    expect(await refs.compareAndSwap('heads/main', 'x', 'b')).toBe(false);
    expect(await refs.read('heads/main')).toBe('a');

    expect(await refs.compareAndSwap('heads/main', 'a', 'b')).toBe(true);
    expect(await refs.read('heads/main')).toBe('b');
  });

  it('lists refs under a prefix', async () => {
    const refs = new MemoryRefStore();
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
});
