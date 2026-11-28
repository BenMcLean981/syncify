import { describe, expect, it } from 'vitest';

import { replayTheirs } from '../../merge/strategies';
import { RemoteHost } from '../../remote/remote-host';
import { MemoryObjectStore } from '../../storage/memory-object-store';
import { MemoryRefStore } from '../../storage/memory-ref-store';
import { counterCodec, counterModel } from '../../testing/counter';
import { openSyncedDocument } from '../open-synced-document';

describe('openSyncedDocument', () => {
  it('opens two replicas of a document that converge through a server', async () => {
    const remote = await RemoteHost.open(
      new MemoryObjectStore(),
      new MemoryRefStore(),
    );
    const laptop = await openSyncedDocument(makeOptions('laptop', remote));
    const phone = await openSyncedDocument(makeOptions('phone', remote));

    laptop.apply({ op: 'add', n: 5 });
    phone.apply({ op: 'multiply', n: 2 });
    await phone.syncNow();
    await laptop.syncNow();
    await phone.syncNow();

    expect(laptop.snapshot.state).toEqual({ value: 30 });
    expect(phone.snapshot.state).toEqual({ value: 30 });
    await Promise.all([laptop.close(), phone.close()]);
  });
});

function makeOptions(author: string, remote: RemoteHost) {
  return {
    document: 'doc-1',
    initial: { value: 10 },
    model: counterModel,
    codec: counterCodec,
    objects: new MemoryObjectStore(),
    refs: new MemoryRefStore(),
    author,
    remote,
    strategy: replayTheirs(counterModel),
  };
}
