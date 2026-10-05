import { defineConfig, devices } from '@playwright/test';

/**
 * e2e do front. Por padrão a API é simulada dentro do teste (e2e/mockApi.ts): rápido, determinístico e sem
 * depender dos sites das locadoras. `E2E_LIVE=1 npm run e2e` roda também o fluxo real (precisa de API + worker + Docker no ar).
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5173', locale: 'pt-BR', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
