import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

import { canonicalJson } from '../hashing/canonical-json';
import type { Json } from '../json';
import type { ChangeCommitInput } from './change-commit';

export type Hash = string;

export function hashJson(value: Json): Hash {
  return bytesToHex(sha256(utf8ToBytes(canonicalJson(value))));
}

export function hashCommitContent(content: ChangeCommitInput): Hash {
  const { parents, delta } = content;

  return hashJson({ parents, delta });
}
