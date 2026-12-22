import { defineConfig } from 'vitest/config';

// Bài thử không cần cơ sở dữ liệu, chạy nhanh, để thử đột biến luật tính tiền.
export default defineConfig({ test: { include: ['test/tinh.test.ts', 'test/thuoc-tinh.test.ts', 'test/luat-*.test.ts'], testTimeout: 60_000 } });
