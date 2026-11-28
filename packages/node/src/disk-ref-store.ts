import fs from 'node:fs/promises';
import path from 'node:path';

import type { Hash, RefName, RefStore } from '@syncify/core';

/**
 * Refs in `<directory>/refs.json`, replaced atomically (write, then rename)
 * on every change. Compare-and-swap is atomic within one process.
 */
export class DiskRefStore implements RefStore {
  private readonly _file: string;

  private _queue: Promise<unknown> = Promise.resolve();

  public constructor(directory: string) {
    this._file = path.join(directory, 'refs.json');
  }

  public async read(name: RefName): Promise<Hash | undefined> {
    return (await this.readRefs())[name];
  }

  public async list(prefix = ''): Promise<ReadonlyMap<RefName, Hash>> {
    const entries = Object.entries(await this.readRefs());

    return new Map(entries.filter(([name]) => name.startsWith(prefix)));
  }

  public async compareAndSwap(
    name: RefName,
    expected: Hash | undefined,
    next: Hash | undefined,
  ): Promise<boolean> {
    return this.runExclusively(async () => {
      const refs = await this.readRefs();

      if (refs[name] !== expected) {
        return false;
      }

      const { [name]: _replaced, ...others } = refs;
      await this.writeRefs(
        next === undefined ? others : { ...others, [name]: next },
      );

      return true;
    });
  }

  private async readRefs(): Promise<Record<RefName, Hash>> {
    try {
      return JSON.parse(await fs.readFile(this._file, 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return {};
      }

      throw error;
    }
  }

  private async writeRefs(refs: Record<RefName, Hash>): Promise<void> {
    const temporary = `${this._file}.${process.pid}.tmp`;

    await fs.mkdir(path.dirname(this._file), { recursive: true });
    await fs.writeFile(temporary, JSON.stringify(refs, null, 2));
    await fs.rename(temporary, this._file);
  }

  private runExclusively<T>(operation: () => Promise<T>): Promise<T> {
    const result = this._queue.then(operation);
    this._queue = result.catch(() => undefined);

    return result;
  }
}
