import { describe, expect, it, vi } from 'vitest';

import { manual, replayTheirs } from '../../merge/strategies';
import type { Remote } from '../../remote/remote';
import { RemoteError } from '../../remote/remote-errors';
import { RemoteHost } from '../../remote/remote-host';
import { SwitchableRemote } from '../../remote/switchable-remote';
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
    expect(doc.snapshot.sync.pendingCommits).toBe(1);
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

describe('SyncEngine activity', () => {
  it('reports syncing while a cycle is in flight, then idle', async () => {
    const remote = new PushPausingRemote(await openHost());
    const doc = await SyncEngine.start({
      repo: await openRepo('laptop', remote),
      strategy: manual(),
    });
    doc.apply({ op: 'add', n: 1 });

    const sync = doc.syncNow();
    await remote.pushStarted;
    expect(doc.snapshot.sync.activity).toBe('syncing');

    remote.finishPush();
    await sync;
    expect(doc.snapshot.sync.activity).toBe('idle');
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

describe('SyncEngine when another replica pushes first', () => {
  it('fetches, merges and pushes again after a rejected push', async () => {
    const host = await openHost();
    const phone = await openRepo('phone', host);
    const remote = new BeforeFirstPushRemote(host, async () => {
      await phone.commit(MAIN, [{ op: 'multiply', n: 2 }]);
      await phone.push(MAIN, 'origin');
    });
    const doc = await SyncEngine.start({
      repo: await openRepo('laptop', remote),
      strategy: replayTheirs(counterModel),
    });

    doc.apply({ op: 'add', n: 5 });
    await doc.syncNow();

    expect(doc.snapshot.state).toEqual({ value: 30 });
    expect(doc.snapshot.sync.relation).toBe('up-to-date');
    await phone.fetch('origin');
    expect(await phone.readState(remoteRef('origin', MAIN))).toEqual({
      value: 30,
    });
    await doc.close();
  });
});

describe('SyncEngine while offline', () => {
  it('keeps editing, reports what is waiting, and catches up when back online', async () => {
    const remote = new SwitchableRemote(await openHost());
    remote.setOnline(false);
    const doc = await SyncEngine.start({
      repo: await openRepo('laptop', remote),
      strategy: manual(),
    });

    doc.apply({ op: 'add', n: 1 });
    doc.apply({ op: 'add', n: 1 });
    await doc.syncNow();

    expect(doc.snapshot.state).toEqual({ value: 12 });
    expect(doc.snapshot.sync).toMatchObject({
      connection: 'offline',
      relation: 'ahead',
      pendingCommits: 2,
      lastError: { kind: 'network', message: 'The network is unavailable.' },
    });

    remote.setOnline(true);
    await doc.syncNow();

    expect(doc.snapshot.sync).toMatchObject({
      connection: 'online',
      relation: 'up-to-date',
      pendingCommits: 0,
      lastError: null,
    });
    await doc.close();
  });
});

describe('SyncEngine with a merge that needs a person', () => {
  it('exposes the conflict, holds pushes, and syncs the resolution', async () => {
    const host = await openHost();
    const phone = await openRepo('phone', host);
    await phone.commit(MAIN, [{ op: 'multiply', n: 2 }]);
    await phone.push(MAIN, 'origin');
    const doc = await SyncEngine.start({
      repo: await openRepo('laptop', host),
      strategy: manual(),
    });

    doc.apply({ op: 'add', n: 5 });
    await doc.syncNow();

    expect(doc.snapshot.conflict).toMatchObject({
      base: { value: 10 },
      ours: { value: 15 },
      theirs: { value: 20 },
    });
    expect(doc.snapshot.sync).toMatchObject({
      connection: 'online',
      relation: 'diverged',
      lastError: null,
    });

    await doc.snapshot.conflict?.resolve({ state: { value: 25 } });
    expect(doc.snapshot.conflict).toBeNull();
    expect(doc.snapshot.state).toEqual({ value: 25 });

    await doc.syncNow();
    await phone.fetch('origin');
    expect(await phone.readState(remoteRef('origin', MAIN))).toEqual({
      value: 25,
    });
    await doc.close();
  });
});

describe('SyncEngine.readHistory', () => {
  it('lists the branch history once edits are saved, newest first', async () => {
    const doc = await SyncEngine.start({
      repo: await openRepo(),
      strategy: manual(),
    });

    doc.apply({ op: 'add', n: 5 });
    await doc.waitUntilSaved();

    const history = await doc.readHistory(10);
    expect(history.map((e) => e.state)).toEqual([{ value: 15 }, { value: 10 }]);
    await doc.close();
  });
});

describe('SyncEngine with rebase integration', () => {
  it('replays local edits on top of remote ones, keeping history linear and undoable', async () => {
    const host = await openHost();
    const phone = await openRepo('phone', host);
    await phone.commit(MAIN, [{ op: 'multiply', n: 2 }]);
    await phone.push(MAIN, 'origin');
    const doc = await SyncEngine.start({
      repo: await openRepo('laptop', host),
      strategy: manual(),
      integration: 'rebase',
    });

    doc.apply({ op: 'add', n: 5 });
    await doc.syncNow();

    expect(doc.snapshot.state).toEqual({ value: 25 });
    expect(doc.snapshot.conflict).toBeNull();
    expect((await doc.readHistory()).map((e) => e.kind)).toEqual([
      'change',
      'change',
      'root',
    ]);

    doc.undo();
    await doc.waitUntilSaved();
    expect(doc.snapshot.state).toEqual({ value: 20 });
    await doc.close();
  });

  it('falls back to a merge when local commits cannot be replayed', async () => {
    const host = await openHost();
    const phone = await openRepo('phone', host);
    await phone.commit(MAIN, [{ op: 'multiply', n: 2 }]);
    await phone.push(MAIN, 'origin');
    const repo = await openRepo('laptop', host);
    await repo.createBranch('side', branchRef(MAIN));
    await repo.commit('side', [{ op: 'add', n: 1 }]);
    await repo.commit(MAIN, [{ op: 'add', n: 2 }]);
    await repo.merge(MAIN, branchRef('side'), replayTheirs(counterModel));
    const doc = await SyncEngine.start({
      repo,
      strategy: replayTheirs(counterModel),
      integration: 'rebase',
    });

    await doc.syncNow();

    expect(doc.snapshot.state).toEqual({ value: 26 });
    expect((await doc.readHistory(1))[0].kind).toBe('merge');
    await doc.close();
  });
});

describe('SyncEngine undo and redo', () => {
  it("undoes and redoes this session's own edits in order", async () => {
    const doc = await SyncEngine.start({
      repo: await openRepo(),
      strategy: manual(),
    });
    expect(doc.snapshot).toMatchObject({ canUndo: false, canRedo: false });

    doc.apply({ op: 'add', n: 5 });
    doc.apply({ op: 'multiply', n: 2 });
    expect(doc.snapshot).toMatchObject({ state: { value: 30 }, canUndo: true });

    doc.undo();
    await doc.waitUntilSaved();
    expect(doc.snapshot).toMatchObject({ state: { value: 15 }, canRedo: true });

    doc.undo();
    await doc.waitUntilSaved();
    expect(doc.snapshot).toMatchObject({
      state: { value: 10 },
      canUndo: false,
    });

    doc.redo();
    await doc.waitUntilSaved();
    expect(doc.snapshot).toMatchObject({
      state: { value: 15 },
      canUndo: true,
      canRedo: true,
    });

    doc.apply({ op: 'add', n: 1 });
    expect(doc.snapshot.canRedo).toBe(false);
    await doc.close();
  });

  it('explains an undo it cannot do and leaves the value alone', async () => {
    const host = await openHost();
    const phone = await openRepo('phone', host);
    await phone.commit(MAIN, [{ op: 'multiply', n: 2 }]);
    await phone.push(MAIN, 'origin');
    const repo = await Repo.open({
      document: 'doc-1',
      initial: { value: 10 },
      model: { apply: counterModel.apply },
      codec: counterCodec,
      objects: new MemoryObjectStore(),
      refs: new MemoryRefStore(),
      author: 'laptop',
      remotes: { origin: host },
    });
    const doc = await SyncEngine.start({
      repo,
      strategy: replayTheirs(counterModel),
    });
    doc.apply({ op: 'add', n: 5 });
    await doc.syncNow();
    expect(doc.snapshot.state).toEqual({ value: 30 });

    doc.undo();
    await doc.waitUntilSaved();

    expect(doc.snapshot.state).toEqual({ value: 30 });
    expect(doc.snapshot.sync.lastError).toEqual({
      kind: 'local',
      message:
        'Could not undo: This change was made before a merge, so it cannot be undone.',
    });
    expect(doc.snapshot).toMatchObject({ canUndo: false, canRedo: false });
    await doc.close();
  });
});

describe('SyncEngine when the server fails', () => {
  it('reports a server error without claiming to be offline', async () => {
    const failing: Remote = {
      listRefs: async () => {
        throw new RemoteError('The server answered 500: disk full', 500);
      },
      fetch: async () => [],
      push: async () => ({ ok: true }),
    };
    const doc = await SyncEngine.start({
      repo: await openRepo('laptop', failing),
      strategy: manual(),
    });

    await doc.syncNow();

    expect(doc.snapshot.sync).toMatchObject({
      connection: 'online',
      lastError: {
        kind: 'server',
        message: 'The server answered 500: disk full',
      },
    });
    await doc.close();
  });
});

/** Runs `beforePush` once, just before the first push goes through. */
class BeforeFirstPushRemote implements Remote {
  private _pending: (() => Promise<void>) | undefined;

  public constructor(
    private readonly _inner: Remote,
    beforePush: () => Promise<void>,
  ) {
    this._pending = beforePush;
  }

  public listRefs: Remote['listRefs'] = () => this._inner.listRefs();

  public fetch: Remote['fetch'] = (want, have) => this._inner.fetch(want, have);

  public push: Remote['push'] = async (commits, updates) => {
    const hook = this._pending;
    this._pending = undefined;
    await hook?.();

    return this._inner.push(commits, updates);
  };
}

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
