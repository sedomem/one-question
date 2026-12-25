import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Logic only, native modules mocked: mobile/test/*.test.ts(x)
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['test/**/*.test.{ts,tsx}'] },
});
