import type { MergeStrategy } from '../merge/merge-strategy';
import type { Remote } from '../remote/remote';
import { Repo, type RepoOptions } from '../repo/repo';
import { type Integration, SyncEngine } from './sync-engine';
import type { SyncedDocument } from './synced-document';

export type SyncedDocumentOptions<S, C> = Omit<RepoOptions<S, C>, 'remotes'> & {
  readonly remote: Remote;
  readonly strategy: MergeStrategy<S, C>;
  readonly debounceMs?: number;
  readonly intervalMs?: number;
  readonly integration?: Integration;
};

/** Opens a local replica of a document and keeps its main branch in sync. */
export async function openSyncedDocument<S, C>(
  options: SyncedDocumentOptions<S, C>,
): Promise<SyncedDocument<S, C>> {
  const {
    remote,
    strategy,
    debounceMs,
    intervalMs,
    integration,
    ...repoOptions
  } = options;
  const repo = await Repo.open({ ...repoOptions, remotes: { origin: remote } });

  return SyncEngine.start({
    repo,
    strategy,
    debounceMs,
    intervalMs,
    integration,
  });
}
