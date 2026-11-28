import type { CalculatorCommand, CalculatorState } from '@syncify/calculator';
import type { HistoryEntry } from '@syncify/core';

type Entry = HistoryEntry<CalculatorState, CalculatorCommand>;

export type HistoryPanelProps = {
  readonly entries: ReadonlyArray<Entry>;
  /** This tab's actor id, shown as "you". */
  readonly me: string;
};

/** The document's commits, newest first, as a single lane with merge marks. */
export function HistoryPanel(props: HistoryPanelProps) {
  const { entries, me } = props;

  return (
    <section aria-labelledby='history-title' className='w-full max-w-xl'>
      <h2
        id='history-title'
        className='mb-2 text-xs uppercase tracking-wider text-neutral-500'
      >
        History
      </h2>
      <ol aria-label='History' className='flex flex-col'>
        {entries.map((entry) => (
          <li
            key={entry.hash}
            className='flex items-baseline gap-3 border-l-2 border-neutral-700 py-1 pl-3 text-sm'
          >
            <span aria-hidden='true' className={MARKERS[entry.kind].className}>
              {MARKERS[entry.kind].symbol}
            </span>
            <span className='flex-1 text-neutral-300'>
              {describeEntry(entry, me)}
            </span>
            <span className='font-mono tabular-nums text-orange-200'>
              → {entry.state.value}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const MARKERS: Record<Entry['kind'], { symbol: string; className: string }> = {
  root: { symbol: '○', className: 'text-neutral-500' },
  change: { symbol: '●', className: 'text-sky-300' },
  merge: { symbol: '◆', className: 'text-violet-300' },
  undo: { symbol: '↶', className: 'text-amber-300' },
};

const SYMBOLS: Record<CalculatorCommand['op'], string> = {
  add: '+',
  subtract: '−',
  multiply: '×',
  divide: '÷',
  set: '=',
};

function describeEntry(entry: Entry, me: string): string {
  const who = entry.author === me ? 'you' : entry.author;
  const what = describeAction(entry);

  return who ? `${what} · ${who}` : what;
}

function describeAction(entry: Entry): string {
  switch (entry.kind) {
    case 'root':
      return 'Started';
    case 'merge':
      return 'Merged both sides';
    case 'undo':
      return 'Undid a change';
    case 'change':
      return (entry.commands ?? [])
        .map(({ op, n }) => `${SYMBOLS[op]} ${n}`)
        .join(', ');
  }
}
