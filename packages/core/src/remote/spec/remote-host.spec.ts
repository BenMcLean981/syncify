import { describe, expect, it } from 'vitest';

import type { Commit } from '../../commit/commit';
import { MemoryObjectStore } from '../../storage/memory-object-store';
import { MemoryRefStore } from '../../storage/memory-ref-store';
import { makeChange, makeRoot } from '../../testing/commits';
import { add } from '../../testing/counter';
import { RemoteHost } from '../remote-host';

describe('RemoteHost', () => {
  it('lists refs and serves what the client lacks, parents first', async () => {
    const objects = new MemoryObjectStore();
    const refs = new MemoryRefStore();
    await objects.save([root, a, b]);
    await refs.compareAndSwap('heads/main', undefined, b.hash);
    const host = await RemoteHost.open(objects, refs);

    expect(await host.listRefs()).toEqual({ 'heads/main': b.hash });
    expect(await host.fetch([b.hash], [root.hash])).toEqual([a, b]);
  });

  it('stores pushed commits and moves the ref when the expected head matches', async () => {
    const { host, objects } = await openHostAt(root.hash, [root]);

    const result = await host.push(
      [a, b],
      [{ ref: 'heads/main', expected: root.hash, next: b.hash }],
    );

    expect(result).toEqual({ ok: true });
    expect(await host.listRefs()).toEqual({ 'heads/main': b.hash });
    expect(await objects.loadAll()).toEqual([root, a, b]);
  });

  it('rejects a push whose expected head is stale and reports the actual one', async () => {
    const { host } = await openHostAt(a.hash, [root, a]);
    const ours = makeChange(root.hash, [add(9)], 'phone');

    const result = await host.push(
      [ours],
      [{ ref: 'heads/main', expected: root.hash, next: ours.hash }],
    );

    expect(result).toEqual({
      ok: false,
      rejected: [{ ref: 'heads/main', actual: a.hash }],
    });
    expect(await host.listRefs()).toEqual({ 'heads/main': a.hash });
  });

  it('lets exactly one of two racing pushes win', async () => {
    const { host } = await openHostAt(root.hash, [root]);
    const laptop = makeChange(root.hash, [add(1)], 'laptop');
    const phone = makeChange(root.hash, [add(2)], 'phone');

    const results = await Promise.all([
      host.push(
        [laptop],
        [{ ref: 'heads/main', expected: root.hash, next: laptop.hash }],
      ),
      host.push(
        [phone],
        [{ ref: 'heads/main', expected: root.hash, next: phone.hash }],
      ),
    ]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it('refuses a push that would rewrite history', async () => {
    const { host } = await openHostAt(a.hash, [root, a]);
    const sibling = makeChange(root.hash, [add(9)], 'phone');

    await expect(
      host.push(
        [sibling],
        [{ ref: 'heads/main', expected: a.hash, next: sibling.hash }],
      ),
    ).rejects.toThrow(/fast-forward/);
    expect(await host.listRefs()).toEqual({ 'heads/main': a.hash });
  });
});

async function openHostAt(head: string, commits: ReadonlyArray<Commit>) {
  const objects = new MemoryObjectStore();
  const refs = new MemoryRefStore();
  await objects.save(commits);
  await refs.compareAndSwap('heads/main', undefined, head);

  return { host: await RemoteHost.open(objects, refs), objects, refs };
}

const root = makeRoot();
const a = makeChange(root.hash, [add(1)]);
const b = makeChange(a.hash, [add(2)]);
