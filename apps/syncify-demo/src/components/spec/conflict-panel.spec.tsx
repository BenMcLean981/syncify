import type { CalculatorCommand, CalculatorState } from '@syncify/calculator';
import type { Conflict } from '@syncify/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ConflictPanel } from '../conflict-panel';

describe('ConflictPanel', () => {
  it('previews each way to combine the edits and resolves with the chosen value', () => {
    const conflict = makeConflict();
    render(<ConflictPanel conflict={conflict} />);

    expect(screen.getByText('Before: 10')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Keep mine 15' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Keep theirs 20' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Theirs, then mine 25' }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Mine, then theirs 30' }),
    );

    expect(conflict.resolve).toHaveBeenCalledWith({ state: { value: 30 } });
  });

  it('offers only the outcomes it can compute', () => {
    render(<ConflictPanel conflict={makeConflict({ theirCommands: null })} />);

    expect(
      screen.queryByRole('button', { name: /Mine, then theirs/ }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Keep theirs 20' }),
    ).toBeInTheDocument();
  });
});

function makeConflict(
  overrides: Partial<Conflict<CalculatorState, CalculatorCommand>> = {},
): Conflict<CalculatorState, CalculatorCommand> {
  return {
    base: { value: 10 },
    ours: { value: 15 },
    theirs: { value: 20 },
    ourCommands: [{ op: 'add', n: 5 }],
    theirCommands: [{ op: 'multiply', n: 2 }],
    resolve: vi.fn(async () => undefined),
    ...overrides,
  };
}
