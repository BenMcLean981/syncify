import type { Json } from '../json';

/**
 * How commands change state. Owned by core, implemented by the app.
 */
export interface Model<S, C> {
  /** Pure. Throws when `command` cannot be applied to `state`. */
  apply(state: S, command: C): S;

  /** Optional. A command that undoes `command` when applied after it. */
  invert?(before: S, command: C): C;
}

/**
 * How state and commands are written to and read from JSON. Kept apart from
 * Model because wire format and behavior change for different reasons.
 */
export interface Codec<S, C> {
  /** Stored in the root commit, e.g. "calculator@1". */
  readonly schema: string;

  encodeState(state: S): Json;

  /** Validates; throws on input that is not a state. */
  decodeState(json: Json): S;

  encodeCommand(command: C): Json;

  /** Validates; throws on input that is not a command. */
  decodeCommand(json: Json): C;
}
