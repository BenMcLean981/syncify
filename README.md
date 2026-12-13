# Syncify

Git-style version control and sync for arbitrary data structures. You
describe your state and the commands that change it; Syncify keeps a commit
graph of those commands, syncs it with a server, and merges divergent
histories with strategies you choose.

This workspace is managed with [`@stack-dev/cli`](https://www.npmjs.com/package/@stack-dev/cli):
pnpm workspaces with a dependency catalog, oxlint, oxfmt, tsdown and
TypeScript 7.

## Layout

| Path                  | What it is                                                        |
| --------------------- | ----------------------------------------------------------------- |
| `packages/core`       | Commits, graph, repo (branches, merge, fetch, push), sync engine  |
| `packages/http`       | `HttpRemote` client and `createRemoteHandler` for servers         |
| `packages/node`       | Disk-backed `ObjectStore` and `RefStore`                          |
| `packages/browser`    | IndexedDB-backed `ObjectStore` and `RefStore`                     |
| `packages/react`      | `useSyncedDocument`                                               |
| `packages/calculator` | The example domain: model and codec                               |
| `apps/syncify-demo`   | Vite + React calculator that syncs between tabs                   |
| `apps/syncify-server` | Fastify server hosting each document's history                    |
| `configs/*`           | Shared TypeScript, oxlint and oxfmt configs                       |

## Using it

Implement a `Model` (how commands change state) and a `Codec` (how they
are written to JSON), then open a synced document:

```ts
const doc = await openSyncedDocument({
  document: 'doc-1',
  initial: { value: 0 },
  model: calculator,
  codec: calculatorCodec,
  ...(await openIndexedDbStores('calculator:doc-1')),
  author: 'this-device',
  remote: new HttpRemote('/api/docs/doc-1'),
  strategy: firstOf(replayTheirs(calculator), manual()),
});

doc.apply({ op: 'add', n: 5 }); // instant, works offline
doc.snapshot.sync;              // connection, relation, pending changes
doc.snapshot.conflict;          // set when the strategy asks a person
```

Apps that want branches use `Repo` directly: `commit`, `createBranch`,
`merge`, `fetch`, `push`, `revert`.

## Development

```bash
pnpm install
pnpm build
pnpm test
pnpm ok        # check-types, lint, format:check and test
pnpm --filter @syncify/syncify-demo test:e2e   # Playwright, two tabs syncing
```

Run the demo with the server and client in two terminals:

```bash
pnpm --filter @syncify/syncify-server dev   # http://localhost:3001
pnpm --filter @syncify/syncify-demo dev     # http://localhost:3000
```

## Adding packages

```bash
npm install -g @stack-dev/cli
stack g my-library --type library
stack link @syncify/core     # from inside the new package
```
