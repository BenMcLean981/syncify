import { calculator, type CalculatorCommand } from '@syncify/calculator';
import { useState } from 'react';

export type CalculatorPanelProps = {
  readonly value: number;
  readonly onApply: (command: CalculatorCommand) => void;
};

/** The shared value and the five operations that change it. */
export function CalculatorPanel(props: CalculatorPanelProps) {
  const { value, onApply } = props;
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const n = Number.parseFloat(input);
  const isValid = Number.isFinite(n);

  function apply(op: CalculatorCommand['op']): void {
    const command = { op, n };
    const failure = findFailure({ value }, command);

    setError(failure);

    if (failure === null) {
      onApply(command);
    }
  }

  return (
    <section className='flex flex-col items-center gap-6'>
      <output
        role='status'
        aria-label='Value'
        className='font-mono text-6xl tabular-nums text-orange-200'
      >
        {formatValue(value)}
      </output>
      <div className='flex flex-wrap items-center justify-center gap-3'>
        <label className='sr-only' htmlFor='number'>
          Number
        </label>
        <input
          id='number'
          type='number'
          inputMode='decimal'
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className='w-28 rounded border-2 border-neutral-500 bg-neutral-900 p-2 text-center font-mono text-2xl text-white focus:border-orange-300 focus:outline-none'
        />
        {OPERATIONS.map(({ op, label, symbol }) => (
          <button
            key={op}
            type='button'
            aria-label={label}
            disabled={!isValid}
            onClick={() => apply(op)}
            className='min-w-12 rounded bg-neutral-600 px-4 py-3 font-mono text-xl text-white hover:bg-neutral-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-300 active:translate-y-px disabled:opacity-40'
          >
            {symbol}
          </button>
        ))}
      </div>
      {error && (
        <p role='alert' className='text-sm text-red-300'>
          {error}
        </p>
      )}
    </section>
  );
}

const OPERATIONS: ReadonlyArray<{
  op: CalculatorCommand['op'];
  label: string;
  symbol: string;
}> = [
  { op: 'add', label: 'Add', symbol: '+' },
  { op: 'subtract', label: 'Subtract', symbol: '−' },
  { op: 'multiply', label: 'Multiply', symbol: '×' },
  { op: 'divide', label: 'Divide', symbol: '÷' },
  { op: 'set', label: 'Set', symbol: '=' },
];

/** The model's own message if `command` cannot apply, otherwise null. */
function findFailure(
  state: { value: number },
  command: CalculatorCommand,
): string | null {
  try {
    calculator.apply(state, command);

    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function formatValue(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(4).replace(/0+$/, '');
}
