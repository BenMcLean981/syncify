import type {
  Commit,
  Hash,
  ObjectStore,
  RefName,
  RefStore,
} from '@syncify/core';

export type IndexedDbStores = {
  readonly objects: ObjectStore;
  readonly refs: RefStore;
};

const COMMITS = 'commits';

const REFS = 'refs';

/**
 * Opens (creating if needed) one IndexedDB database holding a replica's
 * commits and refs. Tabs that open the same name share it safely: every
 * compare-and-swap runs in a single readwrite transaction.
 */
export async function openIndexedDbStores(
  name: string,
  factory: IDBFactory = indexedDB,
): Promise<IndexedDbStores> {
  const database = await openDatabase(name, factory);

  return {
    objects: new IndexedDbObjectStore(database),
    refs: new IndexedDbRefStore(database),
  };
}

/** Commits in save order (auto-increment keys), unique by hash. */
export class IndexedDbObjectStore implements ObjectStore {
  private readonly _database: IDBDatabase;

  public constructor(database: IDBDatabase) {
    this._database = database;
  }

  public async loadAll(): Promise<ReadonlyArray<Commit>> {
    const transaction = this._database.transaction(COMMITS, 'readonly');

    return settle(transaction.objectStore(COMMITS).getAll());
  }

  public async save(commits: ReadonlyArray<Commit>): Promise<void> {
    const transaction = this._database.transaction(COMMITS, 'readwrite');
    const store = transaction.objectStore(COMMITS);

    for (const commit of commits) {
      const existing = await settle(store.index('hash').getKey(commit.hash));

      if (existing === undefined) {
        store.add(commit);
      }
    }

    await complete(transaction);
  }
}

export class IndexedDbRefStore implements RefStore {
  private readonly _database: IDBDatabase;

  public constructor(database: IDBDatabase) {
    this._database = database;
  }

  public async read(name: RefName): Promise<Hash | undefined> {
    const transaction = this._database.transaction(REFS, 'readonly');

    return settle<Hash | undefined>(transaction.objectStore(REFS).get(name));
  }

  public async list(prefix = ''): Promise<ReadonlyMap<RefName, Hash>> {
    const transaction = this._database.transaction(REFS, 'readonly');
    const store = transaction.objectStore(REFS);
    const [names, hashes] = await Promise.all([
      settle(store.getAllKeys()),
      settle<Array<Hash>>(store.getAll()),
    ]);

    return new Map(
      names
        .map((name, i): [RefName, Hash] => [String(name), hashes[i]])
        .filter(([name]) => name.startsWith(prefix)),
    );
  }

  public async compareAndSwap(
    name: RefName,
    expected: Hash | undefined,
    next: Hash | undefined,
  ): Promise<boolean> {
    const transaction = this._database.transaction(REFS, 'readwrite');
    const store = transaction.objectStore(REFS);
    const current = await settle<Hash | undefined>(store.get(name));

    if (current !== expected) {
      return false;
    }

    if (next === undefined) {
      store.delete(name);
    } else {
      store.put(next, name);
    }

    await complete(transaction);

    return true;
  }
}

function openDatabase(name: string, factory: IDBFactory): Promise<IDBDatabase> {
  const request = factory.open(name, 1);

  request.onupgradeneeded = () => {
    const database = request.result;
    const commits = database.createObjectStore(COMMITS, {
      autoIncrement: true,
    });
    commits.createIndex('hash', 'hash', { unique: true });
    database.createObjectStore(REFS);
  };

  return settle(request);
}

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function complete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
