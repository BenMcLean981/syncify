import type { StoredCommitSnapshot, StoredLocalBranch } from '@syncify/core';
import type { FastifyInstance } from 'fastify';

import { DiskStorageSystem } from './disk-storage-system';

// Ported one-to-one from the Next.js route handlers in the old
// apps/syncify-demo/src/app/api/workspaces/[id]. Behavior is unchanged,
// including the un-awaited getAll()/get() calls.

type WorkspaceParams = { id: string };
type BranchParams = WorkspaceParams & { branchId: string };
type CommitParams = WorkspaceParams & { commitId: string };

export function registerWorkspaceRoutes(fastify: FastifyInstance): void {
  registerBranchRoutes(fastify);
  registerCommitRoutes(fastify);
}

function registerBranchRoutes(fastify: FastifyInstance): void {
  fastify.get<{ Params: WorkspaceParams }>(
    '/api/workspaces/:id/branches',
    async (request) => {
      const storageSystem = new DiskStorageSystem(request.params.id);

      const branches = storageSystem.localBranches.getAll();

      return { branches };
    },
  );

  fastify.post<{
    Params: WorkspaceParams;
    Body: { branch: StoredLocalBranch };
  }>('/api/workspaces/:id/branches', async (request) => {
    const storageSystem = new DiskStorageSystem(request.params.id);

    await storageSystem.localBranches.add(request.body.branch);

    return { success: true };
  });

  fastify.patch<{
    Params: WorkspaceParams;
    Body: { branch: StoredLocalBranch };
  }>('/api/workspaces/:id/branches', async (request) => {
    const storageSystem = new DiskStorageSystem(request.params.id);

    await storageSystem.localBranches.update(request.body.branch);

    return { success: true };
  });

  fastify.get<{ Params: BranchParams }>(
    '/api/workspaces/:id/branches/:branchId',
    async (request, reply) => {
      const storageSystem = new DiskStorageSystem(request.params.id);

      if (
        !(await storageSystem.localBranches.contains(request.params.branchId))
      ) {
        return reply.code(404).send();
      }

      const branch = storageSystem.localBranches.get(request.params.branchId);

      return { branch };
    },
  );

  fastify.delete<{ Params: BranchParams }>(
    '/api/workspaces/:id/branches/:branchId',
    async (request) => {
      const storageSystem = new DiskStorageSystem(request.params.id);

      await storageSystem.localBranches.delete(request.params.branchId);

      return { success: true };
    },
  );
}

function registerCommitRoutes(fastify: FastifyInstance): void {
  fastify.get<{ Params: WorkspaceParams }>(
    '/api/workspaces/:id/commits',
    async (request) => {
      const storageSystem = new DiskStorageSystem(request.params.id);

      const branches = storageSystem.commits.getAll();

      return { branches };
    },
  );

  fastify.post<{
    Params: WorkspaceParams;
    Body: { commit: StoredCommitSnapshot };
  }>('/api/workspaces/:id/commits', async (request) => {
    const storageSystem = new DiskStorageSystem(request.params.id);

    await storageSystem.commits.add(request.body.commit);

    return { success: true };
  });

  fastify.patch<{
    Params: WorkspaceParams;
    Body: { commit: StoredCommitSnapshot };
  }>('/api/workspaces/:id/commits', async (request) => {
    const storageSystem = new DiskStorageSystem(request.params.id);

    await storageSystem.commits.update(request.body.commit);

    return { success: true };
  });

  fastify.get<{ Params: CommitParams }>(
    '/api/workspaces/:id/commits/:commitId',
    async (request, reply) => {
      const storageSystem = new DiskStorageSystem(request.params.id);

      if (!(await storageSystem.commits.contains(request.params.commitId))) {
        return reply.code(404).send();
      }

      const commit = storageSystem.commits.get(request.params.commitId);

      return { commit };
    },
  );

  fastify.delete<{ Params: CommitParams }>(
    '/api/workspaces/:id/commits/:commitId',
    async (request) => {
      const storageSystem = new DiskStorageSystem(request.params.id);

      await storageSystem.commits.delete(request.params.commitId);

      return { success: true };
    },
  );
}
