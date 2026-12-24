import { existsSync } from 'node:fs';
import type { Server } from 'node:http';
import { serve } from '@hono/node-server';
import { datGuiCanhBao, suKien } from './an-ninh.ts';
import { khoiTao, taoApp } from './app.ts';
import { datGocZalo } from './bot-zalo.ts';
import { type CauHinh, docCauHinh, LoiCauHinh } from './cau-hinh.ts';
import { DoLuong } from './chan.ts';
import { doiCheDoThu } from './che-do-thu.ts';
import { moDb } from './db.ts';
import { doiSoatHangNgay, donDep } from './doi-soat.ts';
import { napDuLieuMau } from './du-lieu-mau.ts';
import { chiTietLoi, ghiMay } from './ghi-may.ts';
import { PHIEN_BAN } from './phien-ban.ts';
import { tatEm } from './tat-em.ts';
import { khopLai } from './tien-ve.ts';
import { giuKetNoi, nhanKhach } from './zalo.ts';
import { type GoiMang, zaloGia } from './zalo-goi.ts';

let ch: CauHinh;
try {
  ch = docCauHinh();
} catch (e) {
  if (!(e instanceof LoiCauHinh)) throw e;
  console.error(`Máy chủ không khởi động vì cấu hình chưa đúng:\n${e.message}\nXem tệp .env.example để biết từng mục.`);
  process.exit(1);
}
const db = await moDb({ url: ch.url, thuMuc: ch.thuMuc });
await khoiTao(db);
await doiCheDoThu(db, ch.cheDoThu);
if (!(await db.q('select 1 from nguoi_dung limit 1')).length) {
  // Chỉ bản chạy thử mới tự nạp dữ liệu mẫu. Máy chủ thật không bao giờ tự nạp.
  if (ch.moiTruong === 'thu') await napDuLieuMau(db);
  else console.log('Chưa có tài khoản nào. Tạo chủ cửa hàng: npx tsx server/tao-chu.ts <tên đăng nhập> "<tên>"');
}

datGuiCanhBao(
  ch.canhBaoUrl
    ? (cau) =>
        void fetch(ch.canhBaoUrl as string, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: cau }),
          signal: AbortSignal.timeout(10_000),
        }).catch((e: unknown) => ghiMay('loi', 'gui_canh_bao', chiTietLoi(e)))
    : undefined,
);

if (ch.gocZalo) datGocZalo(ch.gocZalo);

let dangTat = false;
const dem = new DoLuong();
// Bản chạy thử không bao giờ nhắn cho khách thật.
const zalo: GoiMang = ch.moiTruong === 'that' ? (url, o) => fetch(url, o) : zaloGia;
const app = taoApp(db, { dist: existsSync('dist') ? 'dist' : undefined, cauHinh: ch, dangTat: () => dangTat, do: dem, zalo });
const may = serve({ fetch: app.fetch, port: ch.cong, hostname: ch.nghe }, () => {
  ghiMay('tin', 'khoi_dong', { ban: PHIEN_BAN, moi_truong: ch.moiTruong, cong: ch.cong });
  console.log(`App đã chạy. Mở trình duyệt vào địa chỉ: http://localhost:${ch.cong}`);
}) as Server;
// Giữ đường nối rảnh lâu hơn cloudflared (90 giây) và cổng HTTPS (120 giây). Mặc định của Node là 5 giây: app vừa đóng đúng lúc
// bên kia gửi lệnh ghi vào thì người bán nhận lỗi 502, vì lệnh ghi không được tự gửi lại như lệnh đọc.
may.keepAliveTimeout = 150_000;

// Việc nền. Lỗi ở đây chỉ ghi nhật ký, không làm máy chủ dừng.
const nen = (ten: string, viec: () => Promise<unknown>) => () =>
  void viec().then(
    (kq) => ghiMay('tin', ten, { kq }),
    (e: unknown) => ghiMay('loi', ten, chiTietLoi(e)),
  );
const ngay = nen('viec_hang_ngay', async () => ({ don: await donDep(db), doi_soat: await doiSoatHangNgay(db), zalo: await giuKetNoi(db, ch, zalo) }));
let daBao = 0;
const hen = [
  // Chạy êm mỗi 20 giây, chỉ ghi nhật ký khi có tin gửi đi hoặc bị lỗi.
  setInterval(() => void nhanKhach(db, ch, zalo).catch((e: unknown) => ghiMay('loi', 'nhan_zalo', chiTietLoi(e))), 20_000),
  setTimeout(ngay, 60_000),
  setInterval(ngay, 24 * 3600_000),
  setInterval(() => void khopLai(db).catch((e: unknown) => ghiMay('loi', 'khop_lai', chiTietLoi(e))), 60_000),
  setInterval(
    nen('do_nguong', async () => {
      const bao = dem.canhBao();
      if (!bao.length || Date.now() - daBao < 3600_000) return 0;
      daBao = Date.now();
      await suKien(db, 'he_thong', bao.join('. '), { nang: true });
      return bao.length;
    }),
    60_000,
  ),
];
for (const s of ['SIGINT', 'SIGTERM'] as const)
  process.on(s, () => {
    if (dangTat) return;
    dangTat = true;
    for (const h of hen) clearTimeout(h);
    void tatEm(may, db).then((ma) => process.exit(ma));
  });
