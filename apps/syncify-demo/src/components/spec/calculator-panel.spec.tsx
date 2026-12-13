import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CalculatorPanel } from '../calculator-panel';

describe('CalculatorPanel', () => {
  it('turns the entered number and an operation into a command', () => {
    const onApply = vi.fn();
    render(<CalculatorPanel value={10} onApply={onApply} />);

    expect(screen.getByRole('status', { name: 'Value' })).toHaveTextContent(
      '10',
    );
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Number'), {
      target: { value: '4' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Multiply' }));

    expect(onApply).toHaveBeenCalledWith({ op: 'multiply', n: 4 });
  });

  it('explains instead of applying a division by zero', () => {
    const onApply = vi.fn();
    render(<CalculatorPanel value={10} onApply={onApply} />);

    fireEvent.change(screen.getByLabelText('Number'), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Divide' }));

    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Cannot divide by zero.',
    );
  });
});
