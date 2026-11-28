import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  describeObjectStoreContract,
  describeRefStoreContract,
} from '@syncify/core/testing';

import { DiskObjectStore } from '../disk-object-store';
import { DiskRefStore } from '../disk-ref-store';

describeObjectStoreContract(
  'DiskObjectStore',
  async () => new DiskObjectStore(await makeDirectory()),
);
describeRefStoreContract(
  'DiskRefStore',
  async () => new DiskRefStore(await makeDirectory()),
);

function makeDirectory(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'syncify-disk-'));
}
