// Tạo tài khoản chủ cửa hàng đầu tiên trên máy chủ thật. Mật khẩu gõ vào khi được hỏi, không để trên dòng lệnh.
import { createInterface } from 'node:readline/promises';
import { khoiTao } from './app.ts';
import { docUrl } from './cau-hinh.ts';
import { moDb } from './db.ts';
import { kiemMatKhau, taoMatKhau } from './mat-khau.ts';

const url = docUrl();
const [tenDangNhap, ten] = process.argv.slice(2);
if (!url || !tenDangNhap || !ten) {
  console.error('Cách dùng: node --import tsx server/tao-chu.ts <tên đăng nhập> "<tên hiển thị>"');
  process.exit(1);
}
const hoi = createInterface({ input: process.stdin, output: process.stdout });
hoi.once('close', () => {
  if (mk === undefined) {
    console.error('Chưa nhận được mật khẩu');
    process.exit(1);
  }
});
let mk: string | undefined;
mk = await hoi.question('Mật khẩu (từ 10 ký tự): ');
hoi.close();
try {
  kiemMatKhau(mk, tenDangNhap.toLowerCase());
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
const db = await moDb({ url: url });
await khoiTao(db);
await db.q(`insert into chi_nhanh (ten) select 'Chi nhánh chính' where not exists (select 1 from chi_nhanh)`);
await db.q(`insert into nguoi_dung (ten_dang_nhap, ten, vai_tro, mat_khau) values ($1,$2,'chu',$3)`, [
  tenDangNhap.toLowerCase(),
  ten,
  await taoMatKhau(mk),
]);
console.log(`Đã tạo tài khoản ${tenDangNhap}`);
await db.dong();
