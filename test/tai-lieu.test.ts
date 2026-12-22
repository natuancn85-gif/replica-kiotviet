// 4.9: tài liệu đường dẫn luôn khớp với mã. Ghi lại bằng `npx tsx cong-cu/duong-dan.ts`.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { sinhTaiLieu } from '../cong-cu/duong-dan.ts';

it('docs/duong-dan.md đúng bằng bản sinh từ mã', () => {
  expect(readFileSync(new URL('../docs/duong-dan.md', import.meta.url), 'utf8')).toBe(sinhTaiLieu());
});
it('đường dẫn không cần đăng nhập đúng bằng danh sách đã duyệt', () => {
  const ds = [...sinhTaiLieu().matchAll(/### `([^`]+)`\n\n- Ai dùng được: không cần/g)].map((m) => m[1]);
  expect(ds.sort()).toEqual([
    'GET /api/may-nay',
    'GET /api/san-sang',
    'GET /api/song',
    'POST /api/dang-nhap',
    'POST /api/dang-nhap-pin',
    'POST /api/dang-xuat',
    'POST /api/dat-lai-mat-khau',
    'POST /api/lam-moi',
    'POST /api/quen-mat-khau',
  ]);
});
