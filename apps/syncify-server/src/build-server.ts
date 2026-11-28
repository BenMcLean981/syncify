import { createRemoteHandler } from '@syncify/http';
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from 'fastify';

import { DocumentHosts } from './document-hosts';

export type ServerOptions = {
  /** Each document's commits and refs live in a folder under here. */
  readonly dataDirectory: string;
  readonly logger?: FastifyServerOptions['logger'];
};

type DocumentRoute = { Params: { id: string; operation: string } };

/**
 * The demo server: hosts every document's history and serves the sync
 * protocol at /api/docs/:id/{refs,fetch,push}. It never decodes a command,
 * so it knows nothing about calculators.
 */
export async function buildServer(
  options: ServerOptions,
): Promise<FastifyInstance> {
  const fastify = Fastify({ logger: options.logger ?? true });
  const hosts = new DocumentHosts(options.dataDirectory);

  fastify.route<DocumentRoute>({
    method: ['GET', 'POST'],
    url: '/api/docs/:id/:operation',
    handler: async (request, reply) => {
      try {
        const handler = createRemoteHandler(
          await hosts.getHost(request.params.id),
        );

        return await forward(handler, request, reply);
      } catch (error) {
        return reply.code(400).send({ error: (error as Error).message });
      }
    },
  });

  return fastify;
}

/** Bridges Fastify to the framework-neutral Request/Response handler. */
async function forward(
  handler: (request: Request) => Promise<Response>,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const response = await handler(
    new Request(`http://localhost${request.url}`, {
      method: request.method,
      headers: { 'content-type': 'application/json' },
      body:
        request.method === 'POST' ? JSON.stringify(request.body) : undefined,
    }),
  );

  return reply
    .code(response.status)
    .header('content-type', 'application/json')
    .send(await response.text());
}
