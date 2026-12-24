// Chế độ thử: trong lúc chủ cửa hàng còn dùng thử, app nhận mật khẩu 123456 và không hỏi mã 6 số.
// Đổi lại, app chỉ trả lời máy ở đúng mạng nhà. Hai việc chung một công tắc CHE_DO_THU nên không thể bỏ mã mà quên khóa mạng.
import { BlockList, isIP } from 'node:net';
import type { MiddlewareHandler } from 'hono';
import { suKien } from './an-ninh.ts';
import { diaChiMang } from './chan.ts';
import type { Db } from './db.ts';
import { dungMatKhau, MK_THU } from './mat-khau.ts';
import type { Bien } from './ngu-canh.ts';

const RIENG = new BlockList();
for (const [ip, bit] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['224.0.0.0', 3],
] as const)
  RIENG.addSubnet(ip, bit, 'ipv4');
const NGOAI_6 = new BlockList();
NGOAI_6.addSubnet('2000::', 3, 'ipv6');

/**
 * Đọc MANG_NHA: các địa chỉ internet của nhà, cách nhau dấu phẩy. IPv4 thì cả nhà chung một địa chỉ.
 * IPv6 thì mỗi máy một địa chỉ, chung 64 bit đầu. Trống, viết sai hay là địa chỉ trong mạng riêng thì trả null.
 */
export function docMangNha(s: string): BlockList | null {
  const ds = s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const nha = new BlockList();
  for (const ip of ds) {
    const loai = isIP(ip);
    if (loai === 4 && !RIENG.check(ip, 'ipv4')) nha.addAddress(ip, 'ipv4');
    else if (loai === 6 && NGOAI_6.check(ip, 'ipv6')) nha.addSubnet(ip, 64, 'ipv6');
    else return null;
  }
  return ds.length ? nha : null;
}
const trongNha = (nha: BlockList, ip: string) => {
  const loai = isIP(ip);
  return loai !== 0 && nha.check(ip, loai === 4 ? 'ipv4' : 'ipv6');
};

const CAU = 'Sổ Quầy đang ở chế độ thử nên chỉ mở được trong mạng nhà của chủ cửa hàng';
const TRANG = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sổ Quầy</title>
<main><h1>Chưa mở được Sổ Quầy ở đây</h1><p>${CAU}.</p>
<ul><li>Đang ở nhà: tắt 4G và VPN, nối vào wifi nhà, mở bằng địa chỉ web của cửa hàng rồi tải lại trang.</li>
<li>Vẫn không được: mạng nhà có thể vừa đổi địa chỉ. Trên máy chủ, bấm đúp tệp <b>Mo-Lai-Mang-Nha</b> ở màn hình chính, đợi chữ XONG rồi tải lại trang.</li></ul></main></html>`;
/**
 * Việc chính máy chủ gọi thẳng vào app, không qua máy trung gian nào nên không có X-Forwarded-For:
 * hỏi app còn sống không, và báo tiền về (đường này có khóa bí mật riêng).
 */
const NOI_BO = new Set(['/api/song', '/api/san-sang', '/api/tien-ve/nhan']);

/** Đứng trước mọi đường dẫn, kể cả tệp giao diện. Không rõ địa chỉ thì từ chối. */
export const chiMangNha =
  (nha: BlockList | undefined): MiddlewareHandler<Bien> =>
  async (c, next) => {
    if (!nha) return next();
    const qua = c.req.header('x-forwarded-for');
    if (qua === undefined ? NOI_BO.has(c.req.path) : trongNha(nha, diaChiMang(c, true))) return next();
    c.header('cache-control', 'no-store');
    return c.req.path.startsWith('/api/') ? c.json({ loi: CAU }, 403) : c.html(TRANG, 403);
  };

/** Tài khoản còn dùng được mà vẫn để mật khẩu thử. */
export async function conMatKhauThu(db: Db) {
  const ds = await db.q<{ ten: string; ten_dang_nhap: string; mat_khau: string }>(
    'select ten, ten_dang_nhap, mat_khau from nguoi_dung where hoat_dong order by ten_dang_nhap',
  );
  const con: typeof ds = [];
  for (const n of ds) if (await dungMatKhau(MK_THU, n.mat_khau)) con.push(n);
  return con;
}

/**
 * Gọi lúc khởi động, trước khi nhận khách. Dấu nằm trong cơ sở dữ liệu nên tắt bằng cách nào cũng được dọn:
 * phiên và PIN có từ lúc thử là vào không cần mã 6 số, nên hết thử thì mọi người đăng nhập lại từ đầu.
 */
export async function doiCheDoThu(db: Db, bat: boolean) {
  await db.tx(async (t) => {
    if (bat) {
      const moi = await t.q(`insert into thiet_lap (khoa, gia_tri) values ('che_do_thu', 'true') on conflict do nothing returning khoa`);
      if (moi.length)
        await suKien(t, 'he_thong', 'Bật chế độ thử: nhận mật khẩu 123456, không hỏi mã 6 số, chỉ mở trong mạng nhà. Tắt trước ngày bán thật', {
          nang: true,
        });
      return;
    }
    if (!(await t.q(`delete from thiet_lap where khoa = 'che_do_thu' returning khoa`)).length) return;
    await t.q('delete from phien');
    await t.q('update nguoi_dung set pin = null where pin is not null');
    await suKien(t, 'he_thong', 'Tắt chế độ thử: mọi người đăng nhập lại, mã 6 số được hỏi như cũ. Xem lại danh sách máy được dùng ở mục An ninh', {
      nang: true,
    });
  });
}
