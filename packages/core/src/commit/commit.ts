import type { Json, JsonObject } from '../json';
import { hashJson } from './hash';

export type Hash = string;

/** How a commit's state is derived from the state of its first parent. */
export type Delta = CommandsDelta | StateDelta;

/** Apply these encoded commands, in order, to the first parent's state. */
export type CommandsDelta = {
  readonly type: 'commands';
  readonly commands: ReadonlyArray<Json>;
};

/** Replace the first parent's state outright (also used by root commits). */
export type StateDelta = { readonly type: 'state'; readonly state: Json };

export type RootMeta = { readonly document: string; readonly schema: string };

export type ChangeMeta = {
  readonly author: string;
  readonly time: number;
  readonly message?: string;
  /** Set on undo and redo commits: the commit whose effect this reverses. */
  readonly reverts?: Hash;
};

export type RootCommit = {
  readonly hash: Hash;
  readonly parents: readonly [];
  readonly delta: StateDelta;
  readonly meta: RootMeta;
};

/** One parent for an ordinary change, two or more for a merge. */
export type ChangeCommit = {
  readonly hash: Hash;
  readonly parents: ReadonlyArray<Hash>;
  readonly delta: Delta;
  readonly meta: ChangeMeta;
};

export type Commit = RootCommit | ChangeCommit;

export type RootInput = {
  readonly document: string;
  readonly schema: string;
  readonly state: Json;
};

export type CommitInput = {
  readonly parents: ReadonlyArray<Hash>;
  readonly delta: Delta;
  readonly meta: ChangeMeta;
};

export function createRootCommit(input: RootInput): RootCommit {
  const parents = [] as const;
  const delta: StateDelta = { type: 'state', state: input.state };
  const meta: RootMeta = { document: input.document, schema: input.schema };

  return { hash: hashContent({ parents, delta, meta }), parents, delta, meta };
}

export function createCommit(input: CommitInput): ChangeCommit {
  const { parents, delta } = input;
  const meta = dropUndefined(input.meta);

  return { hash: hashContent({ parents, delta, meta }), parents, delta, meta };
}

export function isCommitIntact(commit: Commit): boolean {
  return hashContent(commit) === commit.hash;
}

type CommitContent = Pick<Commit, 'parents' | 'delta' | 'meta'>;

function hashContent(content: CommitContent): Hash {
  const { parents, delta, meta } = content;

  return hashJson({ parents, delta, meta: meta as JsonObject });
}

function dropUndefined(meta: ChangeMeta): ChangeMeta {
  return Object.fromEntries(
    Object.entries(meta).filter(([, value]) => value !== undefined),
  ) as ChangeMeta;
}
