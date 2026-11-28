import {
  MAIN,
  MemoryObjectStore,
  MemoryRefStore,
  NetworkError,
  RemoteError,
  RemoteHost,
  Repo,
  branchRef,
  remoteRef,
  type Codec,
  type Model,
} from '@syncify/core';
import { describe, expect, it } from 'vitest';

import { HttpRemote } from '../http-remote';
import { createRemoteHandler } from '../remote-handler';

describe('HttpRemote with createRemoteHandler', () => {
  it('pushes and fetches through HTTP requests', async () => {
    const host = await RemoteHost.open(
      new MemoryObjectStore(),
      new MemoryRefStore(),
    );
    const handler = createRemoteHandler(host);
    const fetchFn = (input: RequestInfo | URL, init?: RequestInit) =>
      handler(new Request(input, init));
    const remote = new HttpRemote(
      'https://example.test/api/docs/doc-1',
      fetchFn,
    );

    const laptop = await openRepo('laptop', remote);
    await laptop.commit(MAIN, [5]);
    expect(await laptop.push(MAIN, 'origin')).toEqual({ type: 'pushed' });
    expect(await laptop.push(MAIN, 'origin')).toEqual({ type: 'up-to-date' });

    const phone = await openRepo('phone', remote);
    await phone.fetch('origin');
    expect(await phone.readState(remoteRef('origin', MAIN))).toBe(5);
    expect(await host.listRefs()).toEqual({
      [branchRef(MAIN)]: await laptop.readHead(branchRef(MAIN)),
    });
  });

  it("reports a rejected request with the server's reason", async () => {
    const host = await RemoteHost.open(
      new MemoryObjectStore(),
      new MemoryRefStore(),
    );
    const handler = createRemoteHandler(host);

    const response = await handler(
      new Request('https://example.test/api/docs/doc-1/push', {
        method: 'POST',
        body: JSON.stringify({
          commits: [
            {
              hash: 'abc',
              parents: [],
              delta: { type: 'state', state: 1 },
              meta: {},
            },
          ],
          updates: [],
        }),
      }),
    );

    const copy = response.clone();
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'Commit "abc" does not match its hash.',
    });

    const remote = new HttpRemote('https://example.test/x', async () => copy);
    const failure = await remote.listRefs().catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(RemoteError);
    expect(failure).toMatchObject({
      status: 400,
      message: 'The server answered 400: Commit "abc" does not match its hash.',
    });
  });
});

describe('HttpRemote with the browser fetch', () => {
  it('calls fetch as a plain function, as browsers require', async () => {
    const browserLikeFetch = function (this: unknown) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError(
          "Failed to execute 'fetch' on 'Window': Illegal invocation",
        );
      }

      return Promise.resolve(Response.json({ refs: {} }));
    } as unknown as typeof fetch;

    const remote = new HttpRemote(
      'https://example.test/api/docs/doc-1',
      browserLikeFetch,
    );

    expect(await remote.listRefs()).toEqual({});
  });
});

describe('HttpRemote when the server cannot be reached', () => {
  it('raises a NetworkError', async () => {
    const unreachable = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;

    const remote = new HttpRemote(
      'https://example.test/api/docs/doc-1',
      unreachable,
    );

    await expect(remote.listRefs()).rejects.toBeInstanceOf(NetworkError);
  });
});

/** State is a number; a command is a number to add. */
const adder: Model<number, number> = { apply: (state, n) => state + n };

const adderCodec: Codec<number, number> = {
  schema: 'adder@1',
  encodeState: (s) => s,
  decodeState: (j) => j as number,
  encodeCommand: (c) => c,
  decodeCommand: (j) => j as number,
};

function openRepo(author: string, origin: HttpRemote) {
  return Repo.open({
    document: 'doc-1',
    initial: 0,
    model: adder,
    codec: adderCodec,
    objects: new MemoryObjectStore(),
    refs: new MemoryRefStore(),
    author,
    remotes: { origin },
  });
}
