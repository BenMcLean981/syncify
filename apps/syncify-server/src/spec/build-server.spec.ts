import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { calculator, calculatorCodec } from '@syncify/calculator';
import {
  MAIN,
  MemoryObjectStore,
  MemoryRefStore,
  remoteRef,
  Repo,
} from '@syncify/core';
import { HttpRemote } from '@syncify/http';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';

import { buildServer } from '../build-server';

describe('buildServer', () => {
  let server: FastifyInstance | undefined;

  afterEach(async () => server?.close());

  it('hosts each document so replicas can push and fetch over HTTP', async () => {
    server = await buildServer({
      dataDirectory: await makeDirectory(),
      logger: false,
    });

    const laptop = await openRepo('laptop', connect(server, 'doc-1'));
    await laptop.commit(MAIN, [{ op: 'add', n: 7 }]);
    expect(await laptop.push(MAIN, 'origin')).toEqual({ type: 'pushed' });

    const phone = await openRepo('phone', connect(server, 'doc-1'));
    await phone.fetch('origin');
    expect(await phone.readState(remoteRef('origin', MAIN))).toEqual({
      value: 7,
    });

    const stranger = await openRepo('phone', connect(server, 'doc-2'));
    await stranger.fetch('origin');
    expect(await stranger.readHead(remoteRef('origin', MAIN))).toBeUndefined();
  });

  it('refuses document ids that could escape the data folder', async () => {
    server = await buildServer({
      dataDirectory: await makeDirectory(),
      logger: false,
    });

    const response = await server.inject({
      method: 'GET',
      url: '/api/docs/..%2Fetc/refs',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: '"../etc" is not a valid document id.',
    });
  });
});

/** An HttpRemote whose requests go straight into Fastify, with no port. */
function connect(server: FastifyInstance, document: string): HttpRemote {
  return new HttpRemote(
    `http://test/api/docs/${document}`,
    async (input, init) => {
      const response = await server.inject({
        method: (init?.method ?? 'GET') as 'GET' | 'POST',
        url: String(input).replace('http://test', ''),
        headers: { 'content-type': 'application/json' },
        payload: init?.body as string | undefined,
      });

      return new Response(response.body, { status: response.statusCode });
    },
  );
}

function openRepo(author: string, origin: HttpRemote) {
  return Repo.open({
    document: 'doc-1',
    initial: { value: 0 },
    model: calculator,
    codec: calculatorCodec,
    objects: new MemoryObjectStore(),
    refs: new MemoryRefStore(),
    author,
    remotes: { origin },
  });
}

function makeDirectory(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'syncify-server-'));
}
