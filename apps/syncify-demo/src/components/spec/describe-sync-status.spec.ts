import type { SyncStatus } from '@syncify/core';
import { describe, expect, it } from 'vitest';

import { describeSyncStatus } from '../describe-sync-status';

describe('describeSyncStatus', () => {
  it.each<[string, Partial<SyncStatus>, boolean, string]>([
    ['a conflict first', { connection: 'offline' }, true, 'Conflict'],
    [
      'paused',
      { activity: 'paused', pendingCommits: 2 },
      false,
      'Paused · 2 waiting',
    ],
    [
      'offline with waiting changes',
      { connection: 'offline', pendingCommits: 3 },
      false,
      'Offline · 3 waiting',
    ],
    [
      'offline with nothing waiting',
      { connection: 'offline' },
      false,
      'Offline',
    ],
    [
      'syncing',
      { connection: 'online', activity: 'syncing' },
      false,
      'Syncing…',
    ],
    ['synced', { connection: 'online' }, false, 'Synced'],
    [
      'online with a change waiting',
      { connection: 'online', pendingCommits: 1 },
      false,
      '1 waiting',
    ],
    ['never connected', {}, false, 'Connecting…'],
  ])('describes %s', (_, overrides, hasConflict, label) => {
    expect(
      describeSyncStatus({ ...idle, ...overrides }, hasConflict).label,
    ).toBe(label);
  });
});

const idle: SyncStatus = {
  connection: 'unknown',
  activity: 'idle',
  relation: 'unknown',
  pendingCommits: 0,
  lastSyncedAt: null,
  lastError: null,
};
