import { describe, expect, it } from 'vitest';

import { calculator, type CalculatorCommand } from '../calculator';

describe('calculator.apply', () => {
  it('adds, subtracts, multiplies, divides and sets', () => {
    const from = (value: number) => ({ value });

    expect(calculator.apply(from(10), { op: 'add', n: 5 })).toEqual(from(15));
    expect(calculator.apply(from(10), { op: 'subtract', n: 5 })).toEqual(
      from(5),
    );
    expect(calculator.apply(from(10), { op: 'multiply', n: 2 })).toEqual(
      from(20),
    );
    expect(calculator.apply(from(10), { op: 'divide', n: 4 })).toEqual(
      from(2.5),
    );
    expect(calculator.apply(from(10), { op: 'set', n: 3 })).toEqual(from(3));
  });

  it('refuses to divide by zero', () => {
    expect(() =>
      calculator.apply({ value: 1 }, { op: 'divide', n: 0 }),
    ).toThrow('Cannot divide by zero.');
  });
});

describe('calculator.invert', () => {
  it.each<CalculatorCommand>([
    { op: 'add', n: 5 },
    { op: 'subtract', n: 5 },
    { op: 'multiply', n: 4 },
    { op: 'multiply', n: 0 },
    { op: 'divide', n: 4 },
    { op: 'set', n: 99 },
  ])('undoes $op $n', (command) => {
    const before = { value: 12 };
    const after = calculator.apply(before, command);
    const inverse = calculator.invert?.(before, command);

    expect(inverse && calculator.apply(after, inverse)).toEqual(before);
  });
});
