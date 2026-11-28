import type { Model } from '@syncify/core';

export type CalculatorState = { readonly value: number };

export type CalculatorCommand = {
  readonly op: 'add' | 'subtract' | 'multiply' | 'divide' | 'set';
  readonly n: number;
};

export const calculator: Model<CalculatorState, CalculatorCommand> = {
  apply(state, { op, n }) {
    switch (op) {
      case 'add':
        return { value: state.value + n };
      case 'subtract':
        return { value: state.value - n };
      case 'multiply':
        return { value: state.value * n };
      case 'divide':
        if (n === 0) {
          throw new Error('Cannot divide by zero.');
        }

        return { value: state.value / n };
      case 'set':
        return { value: n };
    }
  },
  invert(before, { op, n }) {
    switch (op) {
      case 'add':
        return { op: 'subtract', n };
      case 'subtract':
        return { op: 'add', n };
      case 'divide':
        return { op: 'multiply', n };
      case 'multiply':
        return n === 0 ? { op: 'set', n: before.value } : { op: 'divide', n };
      case 'set':
        return { op: 'set', n: before.value };
    }
  },
};
