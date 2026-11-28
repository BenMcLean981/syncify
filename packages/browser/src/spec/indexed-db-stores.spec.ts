import {
  describeObjectStoreContract,
  describeRefStoreContract,
} from '@syncify/core/testing';
import { IDBFactory } from 'fake-indexeddb';

import { openIndexedDbStores } from '../indexed-db-stores';

describeObjectStoreContract(
  'IndexedDbObjectStore',
  async () => (await openFresh()).objects,
);
describeRefStoreContract(
  'IndexedDbRefStore',
  async () => (await openFresh()).refs,
);

function openFresh() {
  return openIndexedDbStores('syncify-test', new IDBFactory());
}
