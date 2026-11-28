import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { defineConfig } from '@playwright/test';

/** A fresh server data folder per run, so runs never see each other's documents. */
const dataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'syncify-e2e-'));

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:3000', trace: 'off' },
  webServer: [
    {
      command: 'pnpm --dir ../syncify-server exec tsx src/index.ts',
      url: 'http://localhost:3001/api/docs/health/refs',
      env: { PORT: '3001', SYNCIFY_DATA: dataDirectory },
      reuseExistingServer: false,
    },
    {
      command: 'pnpm exec vite --port 3000 --strictPort',
      url: 'http://localhost:3000',
      reuseExistingServer: false,
    },
  ],
});
