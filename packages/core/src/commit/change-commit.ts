import type { Delta } from './delta';
import { type Hash, hashCommitContent } from './hash';

export type ChangeCommit = {
  readonly hash: Hash;

  readonly parents: ReadonlyArray<Hash>;

  readonly delta: Delta;
};

export type ChangeCommitInput = {
  readonly parents: ReadonlyArray<Hash>;

  readonly delta: Delta;
};

export function createChangeCommit(input: ChangeCommitInput): ChangeCommit {
  const { parents, delta } = input;

  return { hash: hashCommitContent({ parents, delta }), parents, delta };
}
