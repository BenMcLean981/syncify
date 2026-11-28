import { describe, expect, it } from 'vitest';

import { manual, replayTheirs } from '../../merge/strategies';
import type { Remote } from '../../remote/remote';
import { RemoteHost } from '../../remote/remote-host';
import { MemoryObjectStore } from '../../storage/memory-object-store';
import { MemoryRefStore } from '../../storage/memory-ref-store';
import { makeChange, makeRoot } from '../../testing/commits';
import { counterCodec, counterModel, multiply } from '../../testing/counter';
import { branchRef, MAIN, remoteRef, Repo } from '../repo';

describe('Repo.fetch', () => {
  it('brings in remote commits and updates remote-tracking refs only', async () => {
    const root = makeRoot(10);
    const remoteChange = makeChange(root.hash, [multiply(2)], 'phone');
    const host = await openHost([root, remoteChange], remoteChange.hash);
    const repo = await openRepo('laptop', host);

    await repo.fetch('origin');

    expect(await repo.readHead(remoteRef('origin', MAIN))).toBe(
      remoteChange.hash,
    );
    expect(await repo.readState(remoteRef('origin', MAIN))).toEqual({
      value: 20,
    });
    expect(await repo.readHead(branchRef(MAIN))).toBe(root.hash);
  });
});

describe('Repo.push', () => {
  it('sends local commits and moves the remote branch and the tracking ref', async () => {
    const root = makeRoot(10);
    const host = await openHost([root], root.hash);
    const repo = await openRepo('laptop', host);
    await repo.fetch('origin');
    const head = await repo.commit(MAIN, [{ op: 'add', n: 5 }]);

    expect(await repo.push(MAIN, 'origin')).toEqual({ type: 'pushed' });

    expect(await host.listRefs()).toEqual({ [branchRef(MAIN)]: head });
    expect(await repo.readHead(remoteRef('origin', MAIN))).toBe(head);
  });
});

describe('two replicas syncing through a host', () => {
  it('converges after a rejected push, a merge and a fast-forward', async () => {
    const host = await RemoteHost.open(
      new MemoryObjectStore(),
      new MemoryRefStore(),
    );
    const laptop = await openRepo('laptop', host);
    const phone = await openRepo('phone', host);

    await laptop.commit(MAIN, [{ op: 'add', n: 5 }]);
    await phone.commit(MAIN, [{ op: 'multiply', n: 2 }]);

    expect(await phone.push(MAIN, 'origin')).toEqual({ type: 'pushed' });
    expect(await laptop.push(MAIN, 'origin')).toEqual({ type: 'rejected' });

    await laptop.fetch('origin');
    const merged = await laptop.merge(
      MAIN,
      remoteRef('origin', MAIN),
      replayTheirs(counterModel),
    );
    expect(merged.type).toBe('merged');
    expect(await laptop.push(MAIN, 'origin')).toEqual({ type: 'pushed' });

    await phone.fetch('origin');
    expect(
      (await phone.merge(MAIN, remoteRef('origin', MAIN), manual())).type,
    ).toBe('fast-forward');

    expect(await laptop.readState(branchRef(MAIN))).toEqual({ value: 30 });
    expect(await phone.readState(branchRef(MAIN))).toEqual({ value: 30 });
  });
});

async function openHost(
  commits: Parameters<MemoryObjectStore['save']>[0],
  head: string,
): Promise<RemoteHost> {
  const objects = new MemoryObjectStore();
  const refs = new MemoryRefStore();
  await objects.save(commits);
  await refs.compareAndSwap(branchRef(MAIN), undefined, head);

  return RemoteHost.open(objects, refs);
}

function openRepo(author: string, origin: Remote) {
  return Repo.open({
    document: 'doc-1',
    initial: { value: 10 },
    model: counterModel,
    codec: counterCodec,
    objects: new MemoryObjectStore(),
    refs: new MemoryRefStore(),
    author,
    remotes: { origin },
  });
}
