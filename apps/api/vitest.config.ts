import { defineConfig } from 'vitest/config';

// Testes de integração (`*.int.test.ts`) precisam de Postgres/Redis: rode com `npm run test:int`.
export default defineConfig({
  test: {
    exclude: process.env.INTEGRATION ? ['node_modules/**'] : ['node_modules/**', '**/*.int.test.ts'],
    testTimeout: 30_000,
    // os testes criam dezenas de contas do mesmo IP; o limite real (5/h) é coberto em produção, não aqui
    env: { REGISTER_RATE_LIMIT_PER_HOUR: '1000' },
  },
});
