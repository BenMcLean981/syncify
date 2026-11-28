import type { DocumentSnapshot, SyncedDocument } from '@syncify/core';
import { useCallback, useSyncExternalStore } from 'react';

/** The document's current snapshot; re-renders whenever it changes. */
export function useSyncedDocument<S, C>(
  document: SyncedDocument<S, C>,
): DocumentSnapshot<S, C> {
  const subscribe = useCallback(
    (listener: () => void) => document.subscribe(listener),
    [document],
  );

  return useSyncExternalStore(subscribe, () => document.snapshot);
}
