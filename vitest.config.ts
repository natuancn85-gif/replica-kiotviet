import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/toan-cuc.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    coverage: {
      include: ['server/**/*.ts', 'shared/**/*.ts'],
      reporter: ['text-summary', 'json-summary'],
      // 4.7: ngưỡng chỉ được tăng, không được hạ.
      thresholds: { lines: 92, statements: 89, functions: 90, branches: 82 },
    },
  },
});
