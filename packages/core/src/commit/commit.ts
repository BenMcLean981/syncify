import type { ChangeCommit } from './change-commit';
import { hashCommitContent } from './hash';
import type { RootCommit } from './root-commit';

export type Commit = RootCommit | ChangeCommit;

export function isCommitIntact(commit: Commit): boolean {
  return hashCommitContent(commit) === commit.hash;
}
