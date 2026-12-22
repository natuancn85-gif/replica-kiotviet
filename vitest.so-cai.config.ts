import { defineConfig } from 'vitest/config';

// Bài thử gọi thẳng bộ ghi sổ, để thử đột biến server/so-cai.ts. Cần TEST_DATABASE_URL.
export default defineConfig({
  test: { include: ['test/so-cai.test.ts'], globalSetup: ['test/toan-cuc.ts'], testTimeout: 60_000, hookTimeout: 60_000 },
});
