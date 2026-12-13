import { describe, expect, it } from 'vitest';

import { calculatorCodec } from '../calculator-codec';

describe('calculatorCodec', () => {
  it('round-trips valid states and commands', () => {
    const command = { op: 'divide', n: 4 } as const;

    expect(
      calculatorCodec.decodeState(calculatorCodec.encodeState({ value: 3 })),
    ).toEqual({
      value: 3,
    });
    expect(
      calculatorCodec.decodeCommand(calculatorCodec.encodeCommand(command)),
    ).toEqual(command);
  });

  it('rejects data that is not a calculator state or command', () => {
    expect(() => calculatorCodec.decodeState({ value: 'ten' })).toThrow(
      /state/,
    );
    expect(() => calculatorCodec.decodeState(null)).toThrow(/state/);
    expect(() => calculatorCodec.decodeCommand({ op: 'power', n: 2 })).toThrow(
      /command/,
    );
    expect(() => calculatorCodec.decodeCommand({ op: 'add' })).toThrow(
      /command/,
    );
  });
});
