import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const cong = process.env.E2E_PORT ?? '3210';
// Mỗi lần chạy dùng một cơ sở dữ liệu mẫu mới, không đụng dữ liệu chạy thử của bạn.
export default defineConfig({
  testDir: 'e2e',
  outputDir: `test-results/${cong}`,
  workers: 1,
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${cong}`,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined },
  },
  webServer: {
    command: process.env.E2E_DA_BUILD ? 'npx tsx server/index.ts' : 'npx vite build && npx tsx server/index.ts',
    url: `http://localhost:${cong}`,
    timeout: 90_000,
    env: { PORT: cong, TIN_PROXY: '1', THU_MUC_DU_LIEU: join(mkdtempSync(join(tmpdir(), 'so-quay-')), 'db') },
  },
});
