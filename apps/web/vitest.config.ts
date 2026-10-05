import path from 'path';
import { defineConfig } from 'vitest/config';

// e2e (Playwright) fica em e2e/ e roda com `npm run e2e`; aqui só a lógica pura.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  test: { include: ['src/**/*.test.ts'] },
});
