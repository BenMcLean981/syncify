import {
  type ChangeMeta,
  type Commit,
  type Delta,
  createCommit,
  createRootCommit,
  type Hash,
  type RootCommit,
} from '../commit/commit';
import {
  collectFirstParentCommands,
  collectFirstParentCommits,
} from '../graph/collect-first-parent-commands';
import { CommitGraph } from '../graph/commit-graph';
import { compareHeads, type Relation } from '../graph/compare-heads';
import { listMissing } from '../graph/list-missing';
import type { Json } from '../json';
import type {
  MergeInput,
  MergeResult,
  MergeStrategy,
} from '../merge/merge-strategy';
import type { Codec, Model } from '../model/model';
import type { Remote } from '../remote/remote';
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
  /** Remotes by name, e.g. { origin: httpRemote(url) }. */
  readonly remotes?: Readonly<Record<string, Remote>>;
};

export const MAIN = 'main';

export type MergeOutcome<S, C> =
  | { readonly type: 'up-to-date' }
  | { readonly type: 'fast-forward'; readonly head: Hash }
  | { readonly type: 'merged'; readonly head: Hash }
  | { readonly type: 'deferred'; readonly pending: PendingMerge<S, C> };

export type PushOutcome =
  | { readonly type: 'pushed' }
  | { readonly type: 'up-to-date' }
  | { readonly type: 'rejected' };

export type HistoryEntry<S, C> = {
  readonly hash: Hash;
  readonly parents: ReadonlyArray<Hash>;
  readonly kind: 'root' | 'change' | 'merge' | 'undo';
  /** Null for the root, which has no author. */
  readonly author: string | null;
  readonly time: number | null;
  /** Null when the commit replaced the state instead of running commands. */
  readonly commands: ReadonlyArray<C> | null;
  /** The state after this commit. */
  readonly state: S;
};

export type RebaseOutcome =
  | { readonly type: 'up-to-date' }
  | { readonly type: 'fast-forward'; readonly head: Hash }
  | {
      readonly type: 'rebased';
      readonly head: Hash;
      /** Each replayed commit's old hash and its replacement. */
      readonly replaced: ReadonlyMap<Hash, Hash>;
    }
  | { readonly type: 'not-possible'; readonly reason: string };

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

  private readonly _root: RootCommit;

  private constructor(options: RepoOptions<S, C>, graph: CommitGraph) {
    this._options = options;
    this._graph = graph;
    this._resolver = new StateResolver(graph, options.model, options.codec);
    this._root = createRootCommit({
      document: options.document,
      schema: options.codec.schema,
      state: options.codec.encodeState(options.initial),
    });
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

  /** The document's root commit, the same on every replica. */
  public get rootHash(): Hash {
    return this._root.hash;
  }

  public async readHead(ref: RefName): Promise<Hash | undefined> {
    return this._options.refs.read(ref);
  }

  public async readState(ref: RefName): Promise<S> {
    return this._resolver.resolveState(await this.readRequiredHead(ref));
  }

  /** Pure: what `state` becomes after `commands`. Used for instant local updates. */
  public applyCommands(state: S, commands: ReadonlyArray<C>): S {
    return commands.reduce((s, c) => this._options.model.apply(s, c), state);
  }

  public async commit(
    branch: string,
    commands: ReadonlyArray<C>,
    reverts?: Hash,
  ): Promise<Hash> {
    const ref = branchRef(branch);
    const head = await this.readRequiredHead(ref);

    return this.commitDelta(ref, head, this.encodeDelta({ commands }), reverts);
  }

  private async commitDelta(
    ref: RefName,
    head: Hash,
    delta: Delta,
    reverts?: Hash,
  ): Promise<Hash> {
    const commit = createCommit({
      parents: [head],
      delta,
      meta: { ...this.makeMeta(), reverts },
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

  private getRemote(name: string): Remote {
    const remote = this._options.remotes?.[name];

    if (remote === undefined) {
      throw new Error(`No remote "${name}".`);
    }

    return remote;
  }

  /** For refs that mirror another replica: set unconditionally. */
  private async overwriteRef(ref: RefName, next: Hash): Promise<void> {
    const { refs } = this._options;
    let current = await refs.read(ref);

    while (
      current !== next &&
      !(await refs.compareAndSwap(ref, current, next))
    ) {
      current = await refs.read(ref);
    }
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

  /** Brings in the remote's commits and mirrors its branches as remotes/<name>/*. */
  public async fetch(remote: string): Promise<void> {
    const connection = this.getRemote(remote);
    const advertised = await connection.listRefs();

    const want = Object.values(advertised).filter((h) => !this._graph.has(h));
    const have = [...(await this._options.refs.list()).values()];
    await this.addCommits(await connection.fetch(want, have));

    for (const [ref, head] of Object.entries(advertised)) {
      await this.overwriteRef(trackingRefFor(remote, ref), head);
    }
  }

  /**
   * Sends `branch` to the remote, expecting the remote head to be where we
   * last saw it. Rejected when someone else pushed first.
   */
  public async push(branch: string, remote: string): Promise<PushOutcome> {
    const head = await this.readRequiredHead(branchRef(branch));
    const tracking = remoteRef(remote, branch);
    const expected = await this.readHead(tracking);

    if (head === expected) {
      return { type: 'up-to-date' };
    }

    const commits = listMissing(
      this._graph,
      [head],
      expected ? [expected] : [],
    );
    const result = await this.getRemote(remote).push(commits, [
      { ref: branchRef(branch), expected, next: head },
    ]);

    if (!result.ok) {
      return { type: 'rejected' };
    }

    await this.overwriteRef(tracking, head);

    return { type: 'pushed' };
  }

  public async compare(ours: RefName, theirs: RefName): Promise<Relation> {
    return this.compareCommits(
      await this.readRequiredHead(ours),
      await this.readRequiredHead(theirs),
    );
  }

  public compareCommits(ours: Hash, theirs: Hash): Relation {
    return compareHeads(this._graph, ours, theirs);
  }

  /** Commits reachable from `ref`, newest first, at most `limit` of them. */
  public async readHistory(
    ref: RefName,
    limit = 50,
  ): Promise<ReadonlyArray<HistoryEntry<S, C>>> {
    const head = await this.readRequiredHead(ref);
    const newestFirst = [...listMissing(this._graph, [head], [])].reverse();

    return newestFirst.slice(0, limit).map((c) => this.describeCommit(c));
  }

  private describeCommit(commit: Commit): HistoryEntry<S, C> {
    const { hash, parents, delta } = commit;
    const meta =
      commit.parents.length === 0 ? null : (commit.meta as ChangeMeta);

    return {
      hash,
      parents,
      kind: classifyCommit(commit),
      author: meta?.author ?? null,
      time: meta?.time ?? null,
      commands:
        delta.type === 'commands'
          ? delta.commands.map((j) => this._options.codec.decodeCommand(j))
          : null,
      state: this._resolver.resolveState(hash),
    };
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

  /**
   * Replays `branch`'s commits since the merge base on top of `onto`, so
   * history stays linear. Only for commits nobody else has: their hashes
   * change. Not possible when those commits include a merge or a state
   * replacement, or when a command fails on the new base.
   */
  public async rebase(branch: string, onto: RefName): Promise<RebaseOutcome> {
    const ref = branchRef(branch);
    const ourHead = await this.readRequiredHead(ref);
    const theirHead = await this.readRequiredHead(onto);
    const relation = compareHeads(this._graph, ourHead, theirHead);

    switch (relation.kind) {
      case 'equal':
      case 'ahead':
        return { type: 'up-to-date' };
      case 'behind':
        await this.moveRef(ref, ourHead, theirHead);
        return { type: 'fast-forward', head: theirHead };
      case 'diverged':
        return this.replayOnto(ref, ourHead, theirHead, relation.base);
    }
  }

  private async replayOnto(
    ref: RefName,
    ourHead: Hash,
    theirHead: Hash,
    base: Hash,
  ): Promise<RebaseOutcome> {
    const ours = collectFirstParentCommits(this._graph, ourHead, base);
    const problem =
      ours === null
        ? 'Our changes reach the merge base only through a merge.'
        : this.findReplayProblem(ours, theirHead);

    if (ours === null || problem !== null) {
      return { type: 'not-possible', reason: problem ?? '' };
    }

    const replaced = new Map<Hash, Hash>();
    const replayed: Array<Commit> = [];
    let parent = theirHead;

    for (const original of ours) {
      const meta = original.meta as ChangeMeta;
      const copy = createCommit({
        parents: [parent],
        delta: original.delta,
        meta: { ...meta, time: this.makeMeta().time },
      });

      replaced.set(original.hash, copy.hash);
      replayed.push(copy);
      parent = copy.hash;
    }

    await this.addCommits(replayed);
    await this.moveRef(ref, ourHead, parent);

    return { type: 'rebased', head: parent, replaced };
  }

  /** Why `commits` cannot be replayed on `onto`, or null if they can. */
  private findReplayProblem(
    commits: ReadonlyArray<Commit>,
    onto: Hash,
  ): string | null {
    const { model, codec } = this._options;
    let state = this._resolver.resolveState(onto);

    for (const { parents, delta } of commits) {
      if (parents.length > 1 || delta.type !== 'commands') {
        return 'Our changes include a merge or a replaced state, so they cannot be replayed.';
      }

      try {
        state = delta.commands
          .map((j) => codec.decodeCommand(j))
          .reduce((s, c) => model.apply(s, c), state);
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    }

    return null;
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

  /**
   * Undoes `target` by committing its inverse on top of `branch`, so commits
   * made since are kept. Requires the model to implement invert.
   */
  public async revert(branch: string, target: Hash): Promise<Hash> {
    if (this._options.model.invert) {
      return this.commit(branch, this.invertCommit(target), target);
    }

    return this.revertByReplay(branch, target);
  }

  /**
   * For models without invert: the state as if `target` had never happened,
   * found by replaying the commits after it, stored as a state delta.
   */
  private async revertByReplay(branch: string, target: Hash): Promise<Hash> {
    const ref = branchRef(branch);
    const head = await this.readRequiredHead(ref);
    const later = collectFirstParentCommits(this._graph, head, target);
    const { codec, model } = this._options;

    if (later === null) {
      throw new Error(UNDO_ACROSS_MERGE);
    }

    const state = selectCommandsToReplay(later)
      .map((j) => codec.decodeCommand(j))
      .reduce(
        (s, command) => model.apply(s, command),
        this._resolver.resolveState(this._graph.get(target).parents[0]),
      );

    return this.commitDelta(
      ref,
      head,
      { type: 'state', state: codec.encodeState(state) },
      target,
    );
  }

  /** Redoes `target` by committing its commands again on top of `branch`. */
  public async reapply(branch: string, target: Hash): Promise<Hash> {
    const { delta } = this._graph.get(target);

    if (delta.type !== 'commands') {
      throw new Error(`Commit "${target}" has no commands to re-apply.`);
    }

    const commands = delta.commands.map((j) =>
      this._options.codec.decodeCommand(j),
    );

    return this.commit(branch, commands);
  }

  /** Commands that undo `target`'s commands, in the order to apply them. */
  private invertCommit(target: Hash): ReadonlyArray<C> {
    const { model, codec } = this._options;
    const commit = this._graph.get(target);

    if (!model.invert || commit.delta.type !== 'commands') {
      throw new Error(`Commit "${target}" cannot be inverted.`);
    }

    const invert = model.invert.bind(model);
    let state = this._resolver.resolveState(commit.parents[0]);
    const inverses: Array<C> = [];

    for (const command of commit.delta.commands.map((j) =>
      codec.decodeCommand(j),
    )) {
      inverses.unshift(invert(state, command));
      state = model.apply(state, command);
    }

    return inverses;
  }

  private async readRequiredHead(ref: RefName): Promise<Hash> {
    const head = await this.readHead(ref);

    if (head === undefined) {
      throw new Error(`No ref "${ref}".`);
    }

    return head;
  }

  private async ensureRoot(): Promise<void> {
    const { objects, refs } = this._options;
    const root = this._root;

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

const UNDO_ACROSS_MERGE =
  'This change was made before a merge, so it cannot be undone.';

/**
 * The commands of `later` that still have an effect: earlier undos cancel
 * their targets. Throws when a merge or a state replacement is in the way,
 * since replaying commands cannot reproduce those.
 */
function selectCommandsToReplay(
  later: ReadonlyArray<Commit>,
): ReadonlyArray<Json> {
  const hashes = new Set(later.map((c) => c.hash));
  const undone = new Set<Hash>();

  for (const commit of later) {
    const reverts = readReverts(commit);

    if (
      commit.parents.length > 1 ||
      (commit.delta.type === 'state' && !reverts)
    ) {
      throw new Error(UNDO_ACROSS_MERGE);
    }

    if (reverts && commit.delta.type === 'state') {
      if (!hashes.has(reverts)) {
        throw new Error(UNDO_ACROSS_MERGE);
      }

      undone.add(reverts);
      undone.add(commit.hash);
    }
  }

  return later
    .filter((c) => !undone.has(c.hash))
    .flatMap((c) => (c.delta.type === 'commands' ? c.delta.commands : []));
}

function readReverts(commit: Commit): Hash | undefined {
  return commit.parents.length === 0
    ? undefined
    : (commit.meta as ChangeMeta).reverts;
}

function classifyCommit(
  commit: Commit,
): HistoryEntry<unknown, unknown>['kind'] {
  if (commit.parents.length === 0) {
    return 'root';
  }

  if (commit.parents.length > 1) {
    return 'merge';
  }

  return (commit.meta as ChangeMeta).reverts ? 'undo' : 'change';
}

/** "heads/main" on remote "origin" is tracked locally as "remotes/origin/main". */
function trackingRefFor(remote: string, ref: RefName): RefName {
  return remoteRef(remote, ref.replace(/^heads\//, ''));
}
