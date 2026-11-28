import { describe, expect, it, vi } from 'vitest';

import { manual } from '../../merge/strategies';
import type { Remote } from '../../remote/remote';
import { RemoteHost } from '../../remote/remote-host';
import { branchRef, MAIN, remoteRef, Repo } from '../../repo/repo';
import { MemoryObjectStore } from '../../storage/memory-object-store';
import { MemoryRefStore } from '../../storage/memory-ref-store';
import { counterCodec, counterModel } from '../../testing/counter';
import { SyncEngine } from '../sync-engine';

describe('SyncEngine.apply', () => {
  it('updates state immediately, notifies subscribers and persists the commit', async () => {
    const repo = await openRepo();
    const doc = await SyncEngine.start({ repo, strategy: manual() });
    const listener = vi.fn();
    doc.subscribe(listener);

    doc.apply({ op: 'add', n: 5 });

    expect(doc.snapshot.state).toEqual({ value: 15 });
    expect(listener).toHaveBeenCalled();

    await doc.waitUntilSaved();
    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 15 });
    await doc.close();
  });
});

describe('SyncEngine.syncNow', () => {
  it('pushes local commits and reports the branch as up to date', async () => {
    const host = await openHost();
    const doc = await SyncEngine.start({
      repo: await openRepo('laptop', host),
      strategy: manual(),
      clock: () => 1234,
    });

    doc.apply({ op: 'add', n: 5 });
    await doc.syncNow();

    expect(doc.snapshot.sync).toMatchObject({
      connection: 'online',
      relation: 'up-to-date',
      pendingCommits: 0,
      lastSyncedAt: 1234,
      lastError: null,
    });
    const phone = await openRepo('phone', host);
    await phone.fetch('origin');
    expect(await phone.readState(remoteRef('origin', MAIN))).toEqual({
      value: 15,
    });
    await doc.close();
  });
});

describe('SyncEngine with edits during a sync', () => {
  it('keeps an edit visible while its save is still in flight', async () => {
    const remote = new PushPausingRemote(await openHost());
    const objects = new GatedObjectStore();
    const repo = await openRepo('laptop', remote, objects);
    const doc = await SyncEngine.start({ repo, strategy: manual() });

    const sync = doc.syncNow();
    await remote.pushStarted;
    objects.close();
    doc.apply({ op: 'add', n: 5 });
    remote.finishPush();
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(doc.snapshot.state).toEqual({ value: 15 });
    objects.open();
    await sync;
    expect(doc.snapshot.state).toEqual({ value: 15 });
    expect(await repo.readState(branchRef(MAIN))).toEqual({ value: 15 });
    await doc.close();
  });
});

/** Pauses inside push until finishPush, to stage an edit during a push. */
class PushPausingRemote implements Remote {
  public readonly pushStarted: Promise<void>;

  private _markStarted: () => void = () => undefined;

  private _finish: () => void = () => undefined;

  private readonly _finished = new Promise<void>((r) => (this._finish = r));

  public constructor(private readonly _inner: Remote) {
    this.pushStarted = new Promise((r) => (this._markStarted = r));
  }

  public listRefs: Remote['listRefs'] = () => this._inner.listRefs();

  public fetch: Remote['fetch'] = (want, have) => this._inner.fetch(want, have);

  public push: Remote['push'] = async (commits, updates) => {
    this._markStarted();
    await this._finished;

    return this._inner.push(commits, updates);
  };

  public finishPush(): void {
    this._finish();
  }
}

/** Holds saves while closed, to stage an edit whose save is in flight. */
class GatedObjectStore extends MemoryObjectStore {
  private _gate: Promise<void> = Promise.resolve();

  private _release: () => void = () => undefined;

  public close(): void {
    this._gate = new Promise((resolve) => (this._release = resolve));
  }

  public open(): void {
    this._release();
  }

  public override async save(
    commits: Parameters<MemoryObjectStore['save']>[0],
  ): Promise<void> {
    await this._gate;
    await super.save(commits);
  }
}

function openHost(): Promise<RemoteHost> {
  return RemoteHost.open(new MemoryObjectStore(), new MemoryRefStore());
}

function openRepo(
  author = 'laptop',
  origin?: Remote,
  objects = new MemoryObjectStore(),
) {
  return Repo.open({
    document: 'doc-1',
    initial: { value: 10 },
    model: counterModel,
    codec: counterCodec,
    objects,
    refs: new MemoryRefStore(),
    author,
    remotes: origin ? { origin } : {},
  });
}
