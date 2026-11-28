import type { Hash } from '../commit/commit';
import type { RefName, RefStore } from './stores';

export class MemoryRefStore implements RefStore {
  private readonly _refs = new Map<RefName, Hash>();

  public async read(name: RefName): Promise<Hash | undefined> {
    return this._refs.get(name);
  }

  public async list(prefix = ''): Promise<ReadonlyMap<RefName, Hash>> {
    return new Map([...this._refs].filter(([name]) => name.startsWith(prefix)));
  }

  public async compareAndSwap(
    name: RefName,
    expected: Hash | undefined,
    next: Hash | undefined,
  ): Promise<boolean> {
    if (this._refs.get(name) !== expected) {
      return false;
    }

    if (next === undefined) {
      this._refs.delete(name);
    } else {
      this._refs.set(name, next);
    }

    return true;
  }
}
