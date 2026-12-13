import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

import { canonicalJson } from '../hashing/canonical-json';
import type { Json } from '../json';
import type { Delta } from './delta';

export type Hash = string;

export type CommitContent = {
  readonly parents: ReadonlyArray<Hash>;
  readonly delta: Delta;
};

export function hashJson(value: Json): Hash {
  return bytesToHex(sha256(utf8ToBytes(canonicalJson(value))));
}

export function hashCommitContent(content: CommitContent): Hash {
  const { parents, delta } = content;

  return hashJson({ parents, delta });
}
