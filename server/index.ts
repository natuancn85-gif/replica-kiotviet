import { existsSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { khoiTao, taoApp } from './app.ts';
import { moDb } from './db.ts';
import { napDuLieuMau } from './du-lieu-mau.ts';

const cong = Number(process.env.PORT ?? 3000);
const url = process.env.DATABASE_URL;
const db = await moDb({ url, thuMuc: process.env.THU_MUC_DU_LIEU ?? 'du-lieu' });
await khoiTao(db);
// Bản chạy thử (cơ sở dữ liệu nhúng) trống thì tự nạp dữ liệu mẫu. Máy chủ thật không bao giờ tự nạp.
if (!url && !(await db.q('select 1 from nguoi_dung limit 1')).length) await napDuLieuMau(db);
if (url && !(await db.q('select 1 from nguoi_dung limit 1')).length) console.log('Chưa có tài khoản nào. Tạo chủ cửa hàng: npx tsx server/tao-chu.ts <tên đăng nhập> "<tên>"');

const may = serve({ fetch: taoApp(db, { dist: existsSync('dist') ? 'dist' : undefined }).fetch, port: cong }, () => {
  console.log(`App đã chạy. Mở trình duyệt vào địa chỉ: http://localhost:${cong}`);
});
for (const s of ['SIGINT', 'SIGTERM'] as const) {
  process.on(s, () => {
    may.close();
    void db.dong().finally(() => process.exit(0));
  });
}
