import type { Commit, Hash } from '../commit/commit';
import { collectAncestors } from '../graph/collect-ancestors';
import { CommitGraph } from '../graph/commit-graph';
import { listMissing } from '../graph/list-missing';
import type { ObjectStore, RefName, RefStore } from '../storage/stores';
import type { PushResult, RefUpdate, Remote } from './remote';

/**
 * Serves the remote protocol from a pair of stores. Model-agnostic: it
 * checks hashes, parent closure, compare-and-swap and fast-forwards, but
 * never decodes a command.
 */
export class RemoteHost implements Remote {
  private readonly _graph: CommitGraph;

  private readonly _objects: ObjectStore;

  private readonly _refs: RefStore;

  private _pushes: Promise<unknown> = Promise.resolve();

  private constructor(
    graph: CommitGraph,
    objects: ObjectStore,
    refs: RefStore,
  ) {
    this._graph = graph;
    this._objects = objects;
    this._refs = refs;
  }

  public static async open(
    objects: ObjectStore,
    refs: RefStore,
  ): Promise<RemoteHost> {
    const graph = new CommitGraph();
    (await objects.loadAll()).forEach((c) => graph.add(c));

    return new RemoteHost(graph, objects, refs);
  }

  public async listRefs(): Promise<Readonly<Record<RefName, Hash>>> {
    return Object.fromEntries(await this._refs.list());
  }

  public async fetch(
    want: ReadonlyArray<Hash>,
    have: ReadonlyArray<Hash>,
  ): Promise<ReadonlyArray<Commit>> {
    return listMissing(this._graph, want, have);
  }

  public async push(
    commits: ReadonlyArray<Commit>,
    updates: ReadonlyArray<RefUpdate>,
  ): Promise<PushResult> {
    const result = this._pushes.then(() => this.applyPush(commits, updates));
    this._pushes = result.catch(() => undefined);

    return result;
  }

  /** Runs inside the push queue, so check-then-swap cannot interleave. */
  private async applyPush(
    commits: ReadonlyArray<Commit>,
    updates: ReadonlyArray<RefUpdate>,
  ): Promise<PushResult> {
    const fresh = commits.filter((c) => !this._graph.has(c.hash));
    fresh.forEach((c) => this._graph.add(c));
    await this._objects.save(fresh);

    updates.forEach((update) => this.assertFastForward(update));

    const rejected = await this.findStaleUpdates(updates);

    if (rejected.length > 0) {
      return { ok: false, rejected };
    }

    for (const { ref, expected, next } of updates) {
      await this._refs.compareAndSwap(ref, expected, next);
    }

    return { ok: true };
  }

  private assertFastForward({ ref, expected, next }: RefUpdate): void {
    if (expected === undefined) {
      return;
    }

    if (!collectAncestors(this._graph, next).has(expected)) {
      throw new Error(`Updating "${ref}" to "${next}" is not a fast-forward.`);
    }
  }

  private async findStaleUpdates(
    updates: ReadonlyArray<RefUpdate>,
  ): Promise<Array<{ ref: RefName; actual: Hash | undefined }>> {
    const rejected = [];

    for (const { ref, expected } of updates) {
      const actual = await this._refs.read(ref);

      if (actual !== expected) {
        rejected.push({ ref, actual });
      }
    }

    return rejected;
  }
}
