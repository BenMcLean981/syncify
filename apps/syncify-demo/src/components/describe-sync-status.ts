import type { SyncStatus } from '@syncify/core';

export type StatusTone = 'good' | 'busy' | 'warning' | 'critical';

export type StatusDescription = {
  readonly label: string;
  readonly tone: StatusTone;
};

/** One short label for the status chip, most urgent condition first. */
export function describeSyncStatus(
  sync: SyncStatus,
  hasConflict: boolean,
): StatusDescription {
  const waiting = describeWaiting(sync.pendingCommits);

  if (hasConflict) {
    return { label: 'Conflict', tone: 'critical' };
  }

  if (sync.activity === 'paused') {
    return { label: joinParts('Paused', waiting), tone: 'warning' };
  }

  if (sync.connection === 'offline') {
    return { label: joinParts('Offline', waiting), tone: 'warning' };
  }

  if (sync.lastError?.kind === 'server') {
    return { label: 'Server error', tone: 'critical' };
  }

  if (sync.activity === 'syncing') {
    return { label: 'Syncing…', tone: 'busy' };
  }

  if (sync.connection === 'online') {
    return waiting
      ? { label: waiting, tone: 'busy' }
      : { label: 'Synced', tone: 'good' };
  }

  return { label: 'Connecting…', tone: 'busy' };
}

function describeWaiting(pending: number): string | null {
  return pending > 0 ? `${pending} waiting` : null;
}

function joinParts(first: string, second: string | null): string {
  return second ? `${first} · ${second}` : first;
}
