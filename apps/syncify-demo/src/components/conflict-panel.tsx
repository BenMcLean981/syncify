import {
  calculator,
  type CalculatorCommand,
  type CalculatorState,
} from '@syncify/calculator';
import type { Conflict } from '@syncify/core';
import { useState } from 'react';

export type ConflictPanelProps = {
  readonly conflict: Conflict<CalculatorState, CalculatorCommand>;
};

/**
 * Shown when both sides changed the value and the strategy asked a person.
 * Each option previews the value it would produce.
 */
export function ConflictPanel(props: ConflictPanelProps) {
  const { conflict } = props;
  const [custom, setCustom] = useState('');
  const customValue = Number.parseFloat(custom);

  return (
    <section
      aria-labelledby='conflict-title'
      className='flex w-full max-w-xl flex-col gap-4 rounded-lg border-2 border-red-300/60 bg-neutral-900 p-5 text-neutral-100'
    >
      <div>
        <h2 id='conflict-title' className='text-lg font-semibold text-red-200'>
          You and another device both changed the value
        </h2>
        <p className='text-sm text-neutral-400'>
          Before: {conflict.base.value}
        </p>
      </div>
      <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
        {listOutcomes(conflict).map(({ label, value }) => (
          <button
            key={label}
            type='button'
            aria-label={`${label} ${value}`}
            onClick={() => void conflict.resolve({ state: { value } })}
            className='flex items-baseline justify-between gap-3 rounded bg-neutral-700 px-4 py-3 text-left hover:bg-neutral-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-300'
          >
            <span>{label}</span>
            <span className='font-mono text-xl tabular-nums text-orange-200'>
              {value}
            </span>
          </button>
        ))}
      </div>
      <form
        className='flex items-center gap-2'
        onSubmit={(e) => {
          e.preventDefault();
          void conflict.resolve({ state: { value: customValue } });
        }}
      >
        <label htmlFor='custom-value' className='text-sm text-neutral-300'>
          Or use
        </label>
        <input
          id='custom-value'
          type='number'
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          className='w-28 rounded border-2 border-neutral-500 bg-neutral-950 p-1 text-center font-mono'
        />
        <button
          type='submit'
          disabled={!Number.isFinite(customValue)}
          className='rounded bg-orange-300 px-3 py-1 text-neutral-900 disabled:opacity-40'
        >
          Use this value
        </button>
      </form>
    </section>
  );
}

type Outcome = { readonly label: string; readonly value: number };

function listOutcomes(
  conflict: Conflict<CalculatorState, CalculatorCommand>,
): ReadonlyArray<Outcome> {
  const { ours, theirs, ourCommands, theirCommands } = conflict;

  const candidates: ReadonlyArray<Outcome | null> = [
    { label: 'Keep mine', value: ours.value },
    { label: 'Keep theirs', value: theirs.value },
    replay('Mine, then theirs', ours, theirCommands),
    replay('Theirs, then mine', theirs, ourCommands),
  ];

  return candidates.filter((o): o is Outcome => o !== null);
}

/** The value after running `commands` from `start`, or null if it cannot. */
function replay(
  label: string,
  start: CalculatorState,
  commands: ReadonlyArray<CalculatorCommand> | null,
): Outcome | null {
  if (commands === null) {
    return null;
  }

  try {
    const end = commands.reduce((s, c) => calculator.apply(s, c), start);

    return { label, value: end.value };
  } catch {
    return null;
  }
}
