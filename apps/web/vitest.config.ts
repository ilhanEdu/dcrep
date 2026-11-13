import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Scope to source. Without this the default glob also walks `.next`, whose
    // build output contains bundled copies of these very files.
    include: ['src/**/*.test.ts'],
    exclude: ['node_modules', '.next'],
    environment: 'node',
  },
});
