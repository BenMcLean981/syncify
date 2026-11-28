import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { vi } from 'vitest';

import { manual } from '../../merge/strategies';
import { RemoteHost } from '../../remote/remote-host';
import { SwitchableRemote } from '../../remote/switchable-remote';
import { MAIN, remoteRef, Repo } from '../../repo/repo';
import { MemoryObjectStore } from '../../storage/memory-object-store';
import { MemoryRefStore } from '../../storage/memory-ref-store';
import { counterCodec, counterModel } from '../../testing/counter';
import { SyncEngine } from '../sync-engine';

describe('SyncEngine scheduling', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('syncs on its own once local edits pause for the debounce delay', async () => {
    const { host, doc } = await startEngine();

    doc.apply({ op: 'add', n: 1 });
    await vi.advanceTimersByTimeAsync(400);
    doc.apply({ op: 'add', n: 1 });
    await vi.advanceTimersByTimeAsync(400);
    expect(await readServerValue(host)).toBeUndefined();

    await vi.advanceTimersByTimeAsync(200);
    expect(await readServerValue(host)).toEqual({ value: 12 });
    await doc.close();
  });

  it('picks up remote changes on the sync interval', async () => {
    const { host, doc } = await startEngine();
    const phone = await openRepo('phone', host);
    await phone.commit(MAIN, [{ op: 'multiply', n: 3 }]);
    await phone.push(MAIN, 'origin');

    await vi.advanceTimersByTimeAsync(29_000);
    expect(doc.snapshot.state).toEqual({ value: 10 });

    await vi.advanceTimersByTimeAsync(1_000);
    expect(doc.snapshot.state).toEqual({ value: 30 });
    await doc.close();
  });

  it('retries failed syncs with growing delays instead of waiting the interval', async () => {
    const { host, remote, doc } = await startEngine();
    remote.setOnline(false);

    doc.apply({ op: 'add', n: 1 });
    await vi.advanceTimersByTimeAsync(500); // debounced sync fails
    await vi.advanceTimersByTimeAsync(1_000); // first retry fails
    expect(doc.snapshot.sync.connection).toBe('offline');

    remote.setOnline(true);
    await vi.advanceTimersByTimeAsync(1_900);
    expect(await readServerValue(host)).toBeUndefined();

    await vi.advanceTimersByTimeAsync(100); // second retry, 2 s after the first
    expect(await readServerValue(host)).toEqual({ value: 11 });
    expect(doc.snapshot.sync.connection).toBe('online');
    await doc.close();
  });

  it('stops syncing on its own while paused and syncs as soon as it resumes', async () => {
    const { host, doc } = await startEngine();

    doc.pause();
    doc.apply({ op: 'add', n: 1 });
    await vi.advanceTimersByTimeAsync(60_000);

    expect(doc.snapshot.sync.activity).toBe('paused');
    expect(await readServerValue(host)).toBeUndefined();

    doc.resume();
    await vi.advanceTimersByTimeAsync(0);

    expect(doc.snapshot.sync.activity).toBe('idle');
    expect(await readServerValue(host)).toEqual({ value: 11 });
    await doc.close();
  });
});

async function startEngine() {
  const host = await RemoteHost.open(
    new MemoryObjectStore(),
    new MemoryRefStore(),
  );
  const remote = new SwitchableRemote(host);
  const doc = await SyncEngine.start({
    repo: await openRepo('laptop', remote),
    strategy: manual(),
    debounceMs: 500,
    intervalMs: 30_000,
  });

  return { host, remote, doc };
}

async function readServerValue(host: RemoteHost) {
  const observer = await openRepo('observer', host);
  await observer.fetch('origin');

  if ((await observer.readHead(remoteRef('origin', MAIN))) === undefined) {
    return undefined;
  }

  return observer.readState(remoteRef('origin', MAIN));
}

function openRepo(author: string, origin: RemoteHost | SwitchableRemote) {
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
