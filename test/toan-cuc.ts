// Chạy trước và sau cả bộ thử: gom nhật ký của mọi bài rồi quét bí mật (1.39).
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';

export const TEP_NHAT_KY = 'test-results/nhat-ky-bai-thu.log';
export const TEP_BI_MAT = 'test-results/bi-mat-bai-thu.txt';

export default function dau() {
  mkdirSync('test-results', { recursive: true });
  for (const t of [TEP_NHAT_KY, TEP_BI_MAT]) rmSync(t, { force: true });
  return function cuoi() {
    if (!existsSync(TEP_BI_MAT) || !existsSync(TEP_NHAT_KY)) return;
    const nk = readFileSync(TEP_NHAT_KY, 'utf8');
    const lo = [
      ...new Set(
        readFileSync(TEP_BI_MAT, 'utf8')
          .split('\n')
          .filter((s) => s.length >= 6),
      ),
    ].filter((s) => nk.includes(s));
    rmSync(TEP_BI_MAT);
    if (lo.length) throw new Error(`Nhật ký để lộ ${lo.length} bí mật, ví dụ ${lo[0]!.slice(0, 4)}…`);
  };
}
