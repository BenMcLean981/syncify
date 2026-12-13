import envPaths from 'env-paths';

import { buildServer } from './build-server';

const dataDirectory =
  process.env.SYNCIFY_DATA ?? envPaths('syncify-demo', { suffix: '' }).data;
const port = Number(process.env.PORT) || 3001;

const server = await buildServer({
  dataDirectory,
  logger: { transport: { target: 'pino-pretty' } },
});

try {
  await server.listen({ port });
  server.log.info(`Storing documents in ${dataDirectory}`);
} catch (error) {
  server.log.error(error);
  process.exit(1);
}
