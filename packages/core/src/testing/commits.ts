import {
  type ChangeCommit,
  createCommit,
  createRootCommit,
  type Hash,
  type RootCommit,
} from '../commit/commit';
import type { Json } from '../json';

/** Test helpers for building commit graphs; not exported from the package. */

export function makeRoot(value = 0, document = 'doc-1'): RootCommit {
  return createRootCommit({ document, schema: 'counter@1', state: { value } });
}

let clock = 0;

export function makeChange(
  parent: Hash,
  commands: ReadonlyArray<Json>,
  author = 'laptop',
): ChangeCommit {
  clock += 1;

  return createCommit({
    parents: [parent],
    delta: { type: 'commands', commands },
    meta: { author, time: clock },
  });
}

export function makeMerge(
  parents: ReadonlyArray<Hash>,
  commands: ReadonlyArray<Json> = [],
  author = 'laptop',
): ChangeCommit {
  clock += 1;

  return createCommit({
    parents,
    delta: { type: 'commands', commands },
    meta: { author, time: clock },
  });
}
