import type { Json } from '../json';

export type Delta = CommandsDelta | StateDelta;

export type CommandsDelta = {
  readonly type: 'commands';
  readonly commands: ReadonlyArray<Json>;
};

export type StateDelta = {
  readonly type: 'state';
  readonly state: Json;
};
