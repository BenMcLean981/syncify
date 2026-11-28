# Syncify

Git-style version control and sync for arbitrary data structures. You
describe your state and the commands that change it; Syncify keeps a commit
graph of those commands, syncs it with a server, and merges divergent
histories with strategies you choose.

This workspace is managed with [`@stack-dev/cli`](https://www.npmjs.com/package/@stack-dev/cli):
pnpm workspaces with a dependency catalog, oxlint, oxfmt, tsdown and
TypeScript 7.

## Layout

| Path                   | What it is                                      |
| ---------------------- | ----------------------------------------------- |
| `packages/core`        | Commit model, branches, remotes and syncing     |
| `packages/node`        | Node adapters (disk-backed storage)             |
| `packages/react`       | React bindings                                  |
| `apps/syncify-demo`    | Vite + React demo client                        |
| `apps/syncify-server`  | Fastify server the demo syncs with              |
| `configs/*`            | Shared TypeScript, oxlint and oxfmt configs     |

## Development

```bash
pnpm install
pnpm build
pnpm test
pnpm ok        # check-types, lint, format:check and test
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
