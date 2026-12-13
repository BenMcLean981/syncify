import fs from 'node:fs/promises';
import path from 'node:path';

import {
  SerialQueue,
  type Commit,
  type Hash,
  type ObjectStore,
} from '@syncify/core';

/** Commits appended, one JSON line each, to `<directory>/commits.jsonl`. */
export class DiskObjectStore implements ObjectStore {
  private readonly _file: string;

  private readonly _queue = new SerialQueue();

  private _saved: Set<Hash> | undefined;

  public constructor(directory: string) {
    this._file = path.join(directory, 'commits.jsonl');
  }

  public async loadAll(): Promise<ReadonlyArray<Commit>> {
    return this._queue.run(() => this.readCommits());
  }

  public async save(commits: ReadonlyArray<Commit>): Promise<void> {
    await this._queue.run(async () => {
      const saved = await this.readSavedHashes();
      const fresh = commits.filter((c) => !saved.has(c.hash));

      if (fresh.length === 0) {
        return;
      }

      await fs.mkdir(path.dirname(this._file), { recursive: true });
      await fs.appendFile(
        this._file,
        fresh.map((c) => `${JSON.stringify(c)}\n`).join(''),
      );
      fresh.forEach((c) => saved.add(c.hash));
    });
  }

  private async readSavedHashes(): Promise<Set<Hash>> {
    this._saved ??= new Set((await this.readCommits()).map((c) => c.hash));

    return this._saved;
  }

  private async readCommits(): Promise<ReadonlyArray<Commit>> {
    const contents = await fs.readFile(this._file, 'utf8').catch(ignoreMissing);

    return contents
      .split('\n')
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as Commit);
  }
}

function ignoreMissing(error: NodeJS.ErrnoException): string {
  if (error.code === 'ENOENT') {
    return '';
  }

  throw error;
}
