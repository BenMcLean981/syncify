import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

import { encodeCanonicalJson } from '../hashing/canonical-json';
import type { Json } from '../json';
import type { Hash } from './commit';

export function hashJson(value: Json): Hash {
  return bytesToHex(sha256(utf8ToBytes(encodeCanonicalJson(value))));
}
