import { MAIN_BRANCH } from '../branches';
import type { Commit } from '../commit';
import type { Workspace } from './workspace';

export function getHead<TState>(
  workspace: Workspace<TState>,
  branchName: string = MAIN_BRANCH,
): Commit<TState> {
  return workspace.getCommit(getHeadHash(workspace, branchName));
}

export function getHeadHash(
  workspace: Workspace<unknown>,
  branchName: string = MAIN_BRANCH,
): string {
  return workspace.branches.getLocalBranch(branchName).head;
}

export function getHeadState<TState>(
  workspace: Workspace<TState>,
  branchName: string = MAIN_BRANCH,
): TState {
  const headHash = getHeadHash(workspace, branchName);

  return workspace.getState(headHash);
}
