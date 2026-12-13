import type { Json } from '../json';
import type { StateDelta } from './delta';
import { type Hash, hashCommitContent } from './hash';

export type RootCommit = {
  readonly hash: Hash;

  readonly parents: readonly [];

  readonly delta: StateDelta;
};

export type RootCommitInput = {
  readonly state: Json;
};

export function createRootCommit(input: RootCommitInput): RootCommit {
  const parents = [] as const;
  const delta: StateDelta = { type: 'state', state: input.state };

  return { hash: hashCommitContent({ parents, delta }), parents, delta };
}
