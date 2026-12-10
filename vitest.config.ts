import { defineConfig } from 'vitest/config';

/** Plain Node service (no NestJS, no decorators): the default transform is enough. */
export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    // The dashboard is its own package with its own test setup.
    include: ['src/**/*.{spec,test}.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      exclude: ['src/main.ts', 'src/**/*.types.ts', 'src/**/*.constants.ts', 'src/**/index.ts'],
      // Floors sit just below current coverage; raise them, do not lower them.
      thresholds: { branches: 70, functions: 72, lines: 78, statements: 78 },
    },
  },
});
