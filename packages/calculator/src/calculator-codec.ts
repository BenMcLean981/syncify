import type { Codec, Json } from '@syncify/core';

import type { CalculatorCommand, CalculatorState } from './calculator';

export const calculatorCodec: Codec<CalculatorState, CalculatorCommand> = {
  schema: 'calculator@1',
  encodeState: (state) => state,
  decodeState: (json) => {
    if (!isRecord(json) || !isFiniteNumber(json.value)) {
      throw new Error(`Not a calculator state: ${JSON.stringify(json)}.`);
    }

    return { value: json.value };
  },
  encodeCommand: (command) => command,
  decodeCommand: (json) => {
    if (!isRecord(json) || !isOperation(json.op) || !isFiniteNumber(json.n)) {
      throw new Error(`Not a calculator command: ${JSON.stringify(json)}.`);
    }

    return { op: json.op, n: json.n };
  },
};

const OPERATIONS: ReadonlyArray<CalculatorCommand['op']> = [
  'add',
  'subtract',
  'multiply',
  'divide',
  'set',
];

function isRecord(json: Json): json is { readonly [key: string]: Json } {
  return typeof json === 'object' && json !== null && !Array.isArray(json);
}

function isFiniteNumber(json: Json | undefined): json is number {
  return typeof json === 'number' && Number.isFinite(json);
}

function isOperation(json: Json | undefined): json is CalculatorCommand['op'] {
  return OPERATIONS.some((op) => op === json);
}
