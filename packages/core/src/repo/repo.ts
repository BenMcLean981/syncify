import {
  type Commit,
  createCommit,
  createRootCommit,
  type Hash,
} from '../commit/commit';
import { CommitGraph } from '../graph/commit-graph';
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
    const { codec, author, clock = Date.now } = this._options;

    const commit = createCommit({
      parents: [head],
      delta: {
        type: 'commands',
        commands: commands.map((c) => codec.encodeCommand(c)),
      },
      meta: { author, time: clock() },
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
