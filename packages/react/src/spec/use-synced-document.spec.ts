import {
  manual,
  MemoryObjectStore,
  MemoryRefStore,
  openSyncedDocument,
  RemoteHost,
} from '@syncify/core';
import { counterCodec, counterModel } from '@syncify/core/testing';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useSyncedDocument } from '../use-synced-document';

describe('useSyncedDocument', () => {
  it('re-renders with each new snapshot', async () => {
    const doc = await openSyncedDocument({
      document: 'doc-1',
      initial: { value: 10 },
      model: counterModel,
      codec: counterCodec,
      objects: new MemoryObjectStore(),
      refs: new MemoryRefStore(),
      author: 'laptop',
      remote: await RemoteHost.open(
        new MemoryObjectStore(),
        new MemoryRefStore(),
      ),
      strategy: manual(),
    });
    const { result } = renderHook(() => useSyncedDocument(doc));

    expect(result.current.state).toEqual({ value: 10 });

    act(() => doc.apply({ op: 'add', n: 5 }));

    expect(result.current.state).toEqual({ value: 15 });
    expect(result.current.canUndo).toBe(true);
    await doc.close();
  });
});
