import {
  describeObjectStoreContract,
  describeRefStoreContract,
} from '../../testing/store-contracts';
import { MemoryObjectStore } from '../memory-object-store';
import { MemoryRefStore } from '../memory-ref-store';

describeObjectStoreContract(
  'MemoryObjectStore',
  async () => new MemoryObjectStore(),
);
describeRefStoreContract('MemoryRefStore', async () => new MemoryRefStore());
