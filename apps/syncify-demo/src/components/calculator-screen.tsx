import type { CalculatorCommand, CalculatorState } from '@syncify/calculator';
import type { HistoryEntry, Integration } from '@syncify/core';
import { useSyncedDocument } from '@syncify/react';
import { useCallback, useEffect, useState } from 'react';

import {
  type OpenCalculator,
  STRATEGIES,
  type StrategyName,
} from '../open-calculator';
import { CalculatorPanel } from './calculator-panel';
import { ConflictPanel } from './conflict-panel';
import { describeSyncStatus, type StatusTone } from './describe-sync-status';
import { HistoryPanel } from './history-panel';

export type CalculatorScreenProps = {
  readonly calculator: OpenCalculator;
  readonly integration: Integration;
  readonly onIntegrationChange: (integration: Integration) => void;
};

export function CalculatorScreen(props: CalculatorScreenProps) {
  const { actorId, document: doc, remote, selectStrategy } = props.calculator;
  const snapshot = useSyncedDocument(doc);
  const history = useHistory(doc, snapshot);
  const [online, setOnline] = useState(true);
  const [strategy, setStrategy] = useState<StrategyName>('replay');
  const status = describeSyncStatus(snapshot.sync, snapshot.conflict !== null);

  const syncNow = useCallback(() => void doc.syncNow(), [doc]);
  useSyncOnBrowserEvents(syncNow);

  function toggleOnline(next: boolean): void {
    setOnline(next);
    remote.setOnline(next);
    void doc.syncNow();
  }

  return (
    <main className='mx-auto flex min-h-full max-w-3xl flex-col gap-10 px-4 py-8'>
      <header className='flex flex-wrap items-center justify-between gap-4'>
        <div>
          <h1 className='text-2xl font-semibold text-orange-300'>
            Syncify calculator
          </h1>
          <p className='text-sm text-neutral-400'>
            Open this link in another tab to edit the same number together.
          </p>
        </div>
        <span
          role='status'
          aria-label='Sync status'
          className={`rounded-full border px-3 py-1 text-sm ${TONES[status.tone]}`}
        >
          {status.label}
        </span>
      </header>

      <CalculatorPanel
        value={snapshot.state.value}
        onApply={(command) => doc.apply(command)}
      />

      <div className='flex justify-center gap-3'>
        <button
          type='button'
          disabled={!snapshot.canUndo}
          onClick={() => doc.undo()}
          className='rounded border border-neutral-500 px-4 py-2 text-neutral-200 disabled:opacity-40'
        >
          Undo
        </button>
        <button
          type='button'
          disabled={!snapshot.canRedo}
          onClick={() => doc.redo()}
          className='rounded border border-neutral-500 px-4 py-2 text-neutral-200 disabled:opacity-40'
        >
          Redo
        </button>
      </div>

      {snapshot.conflict && (
        <div className='flex justify-center'>
          <ConflictPanel conflict={snapshot.conflict} />
        </div>
      )}

      <div className='flex justify-center'>
        <HistoryPanel entries={history} me={actorId} />
      </div>

      <footer className='flex flex-wrap items-center justify-center gap-6 text-sm text-neutral-300'>
        <label className='flex items-center gap-2'>
          <input
            type='checkbox'
            checked={!online}
            onChange={(e) => toggleOnline(!e.target.checked)}
          />
          Work offline
        </label>
        <label className='flex items-center gap-2'>
          When edits clash
          <select
            value={strategy}
            onChange={(e) => {
              const name = e.target.value as StrategyName;
              setStrategy(name);
              selectStrategy(name);
            }}
            className='rounded border border-neutral-500 bg-neutral-900 px-2 py-1'
          >
            {STRATEGIES.map(({ name, label }) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className='flex items-center gap-2'>
          <input
            type='checkbox'
            checked={props.integration === 'rebase'}
            onChange={(e) =>
              props.onIntegrationChange(e.target.checked ? 'rebase' : 'merge')
            }
          />
          Rebase instead of merging
        </label>
        <button
          type='button'
          onClick={syncNow}
          className='rounded border border-neutral-500 px-3 py-1'
        >
          Sync now
        </button>
      </footer>
      {snapshot.sync.lastError && (
        <p className='text-center text-xs text-neutral-500'>
          Last error: {snapshot.sync.lastError.message}
        </p>
      )}
    </main>
  );
}

const TONES: Record<StatusTone, string> = {
  good: 'border-emerald-400 text-emerald-300',
  busy: 'border-sky-400 text-sky-300',
  warning: 'border-amber-400 text-amber-300',
  critical: 'border-red-400 text-red-300',
};

/** The latest saved history, re-read whenever the snapshot changes. */
function useHistory(
  doc: OpenCalculator['document'],
  snapshot: unknown,
): ReadonlyArray<HistoryEntry<CalculatorState, CalculatorCommand>> {
  const [entries, setEntries] = useState<
    ReadonlyArray<HistoryEntry<CalculatorState, CalculatorCommand>>
  >([]);

  useEffect(() => {
    let current = true;
    void doc.readHistory(12).then((next) => current && setEntries(next));

    return () => {
      current = false;
    };
  }, [doc, snapshot]);

  return entries;
}

/** Sync when the browser comes back online or the tab becomes visible. */
function useSyncOnBrowserEvents(sync: () => void): void {
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && sync();

    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [sync]);
}
