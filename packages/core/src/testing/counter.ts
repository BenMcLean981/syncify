import type { Json } from '../json';
import type { Codec, Model } from '../model/model';

/** A tiny non-commutative model for tests; not exported from the package. */

export type CounterState = { readonly value: number };

export type CounterCommand =
  | { readonly op: 'add'; readonly n: number }
  | { readonly op: 'multiply'; readonly n: number }
  | { readonly op: 'set'; readonly n: number };

export const counterModel: Model<CounterState, CounterCommand> = {
  apply(state, command) {
    switch (command.op) {
      case 'add':
        return { value: state.value + command.n };
      case 'multiply':
        return { value: state.value * command.n };
      case 'set':
        return { value: command.n };
    }
  },
  invert(before, command) {
    switch (command.op) {
      case 'add':
        return { op: 'add', n: -command.n };
      case 'multiply':
      case 'set':
        return { op: 'set', n: before.value };
    }
  },
};

export const counterCodec: Codec<CounterState, CounterCommand> = {
  schema: 'counter@1',
  encodeState: (state) => state,
  decodeState: (json) => json as CounterState,
  encodeCommand: (command) => command,
  decodeCommand: (json) => json as CounterCommand,
};

export function add(n: number): Json {
  return { op: 'add', n };
}

export function multiply(n: number): Json {
  return { op: 'multiply', n };
}

export function set(n: number): Json {
  return { op: 'set', n };
}
