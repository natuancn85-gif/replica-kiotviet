// 4.9: tài liệu đường dẫn luôn khớp với mã. Ghi lại bằng `npx tsx cong-cu/duong-dan.ts`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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
    'POST /api/may-moi/gui-lai',
    'POST /api/may-moi/ma',
    'POST /api/quen-mat-khau',
    'POST /api/tien-ve/nhan',
  ]);
});

const doc = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const HUONG_DAN = [
  'README.md',
  'docs/huong-dan-su-dung.md',
  'docs/tien-chuyen-khoan.md',
  'docs/so-tay-su-co.md',
  'docs/muc-tieu-phuc-hoi.md',
  'docs/du-lieu-ca-nhan.md',
];
it.each(HUONG_DAN)('6.4 %s: lệnh, tài liệu và tên mục nhắc tới đều có thật', (p) => {
  const s = doc(p);
  for (const [, f] of s.matchAll(/(?<![\w/.-])\/?(van-hanh\/[\w-]+\.sh)/g)) expect(existsSync(new URL(`../${f}`, import.meta.url)), f).toBe(true);
  for (const [, f] of s.matchAll(/\]\((docs\/[^)]+)\)/g)) expect(existsSync(new URL(`../${f}`, import.meta.url)), f).toBe(true);
  const man = readdirSync(new URL('../web/src/', import.meta.url), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => doc(`web/src/${f}`))
    .join('\n');
  // Chữ đậm dạng "Thiết lập, An ninh" là đường đi trong menu: từng tên phải có trên màn hình.
  for (const [, duong] of s.matchAll(/\*\*((?:Thiết lập|Báo cáo|Đơn hàng|Mua hàng|Khách hàng|Nhân viên|Hàng hóa), [^*]+)\*\*/g))
    for (const ten of duong!.split(', ')) expect(man.toLowerCase(), `${duong}`).toContain(ten.toLowerCase());
});
it('4.15 đủ 5 quyết định, mỗi quyết định có bối cảnh, lý do chọn và hệ quả', () => {
  const ds = readdirSync(new URL('../docs/quyet-dinh/', import.meta.url));
  expect(ds.length).toBeGreaterThanOrEqual(5);
  for (const f of ds)
    for (const muc of ['Bối cảnh', 'Quyết định', 'Đã cân nhắc', 'Hệ quả']) expect(doc(`docs/quyet-dinh/${f}`), f).toContain(`**${muc}:**`);
});
it('1.25 mọi cột tên, điện thoại, địa chỉ, email trong cơ sở dữ liệu thuộc bảng đã ghi trong tài liệu dữ liệu cá nhân', () => {
  const co = new Set<string>();
  for (const f of readdirSync(new URL('../server/migrations/', import.meta.url))) {
    const s = doc(`server/migrations/${f}`);
    for (const [, bang, than] of s.matchAll(/(?:create|alter) table (\w+)([\s\S]*?);/g))
      if (/\b(sdt|email|dia_chi|ip) text/.test(than!)) co.add(bang!);
  }
  const ghi = /^Bảng có dữ liệu cá nhân: (.*?)\. /m.exec(doc('docs/du-lieu-ca-nhan.md'))![1]!;
  expect([...co].sort()).toEqual([...ghi.matchAll(/`(\w+)`/g)].map((m) => m[1]));
});
