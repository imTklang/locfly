import { defineConfig } from 'vitest/config';

// Testes de integração (`*.int.test.ts`) precisam de Postgres/Redis: rode com `npm run test:int`.
export default defineConfig({
  test: {
    exclude: process.env.INTEGRATION ? ['node_modules/**'] : ['node_modules/**', '**/*.int.test.ts'],
    testTimeout: 30_000,
  },
});
