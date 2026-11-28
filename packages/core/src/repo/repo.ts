import {
  type ChangeMeta,
  type Commit,
  type Delta,
  createCommit,
  createRootCommit,
  type Hash,
} from '../commit/commit';
import { collectFirstParentCommands } from '../graph/collect-first-parent-commands';
import { CommitGraph } from '../graph/commit-graph';
import { compareHeads, type Relation } from '../graph/compare-heads';
import type {
  MergeInput,
  MergeResult,
  MergeStrategy,
} from '../merge/merge-strategy';
import type { Codec, Model } from '../model/model';
import { StateResolver } from '../state/state-resolver';
import type { ObjectStore, RefName, RefStore } from '../storage/stores';

export type RepoOptions<S, C> = {
  /** Identifies the document; every replica of it uses the same id. */
  readonly document: string;
  /** The document's state before any commit, used only to create the root. */
  readonly initial: S;
  readonly model: Model<S, C>;
  readonly codec: Codec<S, C>;
  readonly objects: ObjectStore;
  readonly refs: RefStore;
  /** Recorded on every commit this repo creates. */
  readonly author: string;
  /** Defaults to Date.now. */
  readonly clock?: () => number;
};

export const MAIN = 'main';

export type MergeOutcome<S, C> =
  | { readonly type: 'up-to-date' }
  | { readonly type: 'fast-forward'; readonly head: Hash }
  | { readonly type: 'merged'; readonly head: Hash }
  | { readonly type: 'deferred'; readonly pending: PendingMerge<S, C> };

/** A divergence the strategy could not resolve; see Repo.completeMerge. */
export type PendingMerge<S, C> = MergeInput<S, C> & {
  readonly branch: string;
  readonly ourHead: Hash;
  readonly theirHead: Hash;
  readonly reason?: string;
};

/**
 * A local replica of one document: its commit graph, branches and
 * remote-tracking refs.
 */
export class Repo<S, C> {
  private readonly _options: RepoOptions<S, C>;

  private readonly _graph: CommitGraph;

  private readonly _resolver: StateResolver<S, C>;

  private constructor(options: RepoOptions<S, C>, graph: CommitGraph) {
    this._options = options;
    this._graph = graph;
    this._resolver = new StateResolver(graph, options.model, options.codec);
  }

  public static async open<S, C>(
    options: RepoOptions<S, C>,
  ): Promise<Repo<S, C>> {
    const graph = new CommitGraph();
    (await options.objects.loadAll()).forEach((c) => graph.add(c));

    const repo = new Repo(options, graph);
    await repo.ensureRoot();

    return repo;
  }

  public async readHead(ref: RefName): Promise<Hash | undefined> {
    return this._options.refs.read(ref);
  }

  public async readState(ref: RefName): Promise<S> {
    return this._resolver.resolveState(await this.readRequiredHead(ref));
  }

  public async commit(
    branch: string,
    commands: ReadonlyArray<C>,
  ): Promise<Hash> {
    const ref = branchRef(branch);
    const head = await this.readRequiredHead(ref);
    const commit = createCommit({
      parents: [head],
      delta: this.encodeDelta({ commands }),
      meta: this.makeMeta(),
    });

    await this.addCommits([commit]);
    await this.moveRef(ref, head, commit.hash);

    return commit.hash;
  }

  private async addCommits(commits: ReadonlyArray<Commit>): Promise<void> {
    const fresh = commits.filter((c) => !this._graph.has(c.hash));

    fresh.forEach((c) => this._graph.add(c));
    await this._options.objects.save(fresh);
  }

  private async moveRef(
    ref: RefName,
    expected: Hash | undefined,
    next: Hash,
  ): Promise<void> {
    if (!(await this._options.refs.compareAndSwap(ref, expected, next))) {
      throw new Error(`"${ref}" moved while it was being updated.`);
    }
  }

  public async createBranch(branch: string, from: RefName): Promise<void> {
    const head = await this.readRequiredHead(from);

    await this.moveRef(branchRef(branch), undefined, head);
  }

  public async compare(ours: RefName, theirs: RefName): Promise<Relation> {
    return compareHeads(
      this._graph,
      await this.readRequiredHead(ours),
      await this.readRequiredHead(theirs),
    );
  }

  /** Integrates `theirs` into `branch`. */
  public async merge(
    branch: string,
    theirs: RefName,
    strategy: MergeStrategy<S, C>,
  ): Promise<MergeOutcome<S, C>> {
    const ref = branchRef(branch);
    const ourHead = await this.readRequiredHead(ref);
    const theirHead = await this.readRequiredHead(theirs);
    const relation = compareHeads(this._graph, ourHead, theirHead);

    switch (relation.kind) {
      case 'equal':
      case 'ahead':
        return { type: 'up-to-date' };
      case 'behind':
        await this.moveRef(ref, ourHead, theirHead);
        return { type: 'fast-forward', head: theirHead };
      case 'diverged':
        return this.mergeDiverged(
          branch,
          ourHead,
          theirHead,
          relation.base,
          strategy,
        );
    }
  }

  /** Writes a person's resolution of a deferred merge. */
  public async completeMerge(
    pending: PendingMerge<S, C>,
    result: MergeResult<S, C>,
  ): Promise<Hash> {
    const { branch, ourHead, theirHead } = pending;

    return this.commitMerge(branch, ourHead, theirHead, result);
  }

  private async mergeDiverged(
    branch: string,
    ourHead: Hash,
    theirHead: Hash,
    base: Hash,
    strategy: MergeStrategy<S, C>,
  ): Promise<MergeOutcome<S, C>> {
    const input = this.describeDivergence(ourHead, theirHead, base);
    const decision = await strategy.resolve(input);

    if (decision.type === 'deferred') {
      const pending = {
        ...input,
        branch,
        ourHead,
        theirHead,
        reason: decision.reason,
      };

      return { type: 'deferred', pending };
    }

    const head = await this.commitMerge(
      branch,
      ourHead,
      theirHead,
      decision.result,
    );

    return { type: 'merged', head };
  }

  private describeDivergence(
    ourHead: Hash,
    theirHead: Hash,
    base: Hash,
  ): MergeInput<S, C> {
    return {
      base: this._resolver.resolveState(base),
      ours: this._resolver.resolveState(ourHead),
      theirs: this._resolver.resolveState(theirHead),
      ourCommands: this.decodeCommandsSince(ourHead, base),
      theirCommands: this.decodeCommandsSince(theirHead, base),
    };
  }

  private decodeCommandsSince(head: Hash, base: Hash): ReadonlyArray<C> | null {
    const encoded = collectFirstParentCommands(this._graph, head, base);

    return (
      encoded?.map((json) => this._options.codec.decodeCommand(json)) ?? null
    );
  }

  private async commitMerge(
    branch: string,
    ourHead: Hash,
    theirHead: Hash,
    result: MergeResult<S, C>,
  ): Promise<Hash> {
    const merge = createCommit({
      parents: [ourHead, theirHead],
      delta: this.encodeDelta(result),
      meta: this.makeMeta(),
    });

    await this.addCommits([merge]);
    await this.moveRef(branchRef(branch), ourHead, merge.hash);

    return merge.hash;
  }

  private encodeDelta(result: MergeResult<S, C>): Delta {
    const { codec } = this._options;

    if ('state' in result) {
      return { type: 'state', state: codec.encodeState(result.state) };
    }

    return {
      type: 'commands',
      commands: result.commands.map((c) => codec.encodeCommand(c)),
    };
  }

  private makeMeta(): ChangeMeta {
    const { author, clock = Date.now } = this._options;

    return { author, time: clock() };
  }

  private async readRequiredHead(ref: RefName): Promise<Hash> {
    const head = await this.readHead(ref);

    if (head === undefined) {
      throw new Error(`No ref "${ref}".`);
    }

    return head;
  }

  private async ensureRoot(): Promise<void> {
    const { document, codec, initial, objects, refs } = this._options;
    const root = createRootCommit({
      document,
      schema: codec.schema,
      state: codec.encodeState(initial),
    });

    if (!this._graph.has(root.hash)) {
      this._graph.add(root);
      await objects.save([root]);
    }

    await refs.compareAndSwap(branchRef(MAIN), undefined, root.hash);
  }
}

export function branchRef(branch: string): RefName {
  return `heads/${branch}`;
}

export function remoteRef(remote: string, branch: string): RefName {
  return `remotes/${remote}/${branch}`;
}
