import type { Commit, Hash, RefUpdate, Remote } from '@syncify/core';

/**
 * Serves the remote protocol over HTTP with web-standard Request/Response,
 * so any framework can mount it:
 *   GET  <base>/refs
 *   POST <base>/fetch  { want, have }
 *   POST <base>/push   { commits, updates }
 */
export function createRemoteHandler(
  remote: Remote,
): (request: Request) => Promise<Response> {
  return async (request) => {
    const operation = new URL(request.url).pathname.split('/').pop();

    try {
      return json(200, await route(remote, operation, request));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      return json(400, { error: message });
    }
  };
}

async function route(
  remote: Remote,
  operation: string | undefined,
  request: Request,
): Promise<unknown> {
  if (operation === 'refs' && request.method === 'GET') {
    return { refs: await remote.listRefs() };
  }

  if (operation === 'fetch' && request.method === 'POST') {
    const body = (await request.json()) as {
      want: Array<Hash>;
      have: Array<Hash>;
    };

    return { commits: await remote.fetch(body.want, body.have) };
  }

  if (operation === 'push' && request.method === 'POST') {
    const body = (await request.json()) as {
      commits: Array<Commit>;
      updates: Array<RefUpdate>;
    };

    return remote.push(body.commits, body.updates);
  }

  throw new Error(`Unknown operation "${request.method} ${operation}".`);
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
