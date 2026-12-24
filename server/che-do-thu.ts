// Chế độ thử: trong lúc chủ cửa hàng còn dùng thử, app nhận mật khẩu 123456 và không hỏi mã 6 số.
// Công tắc CHE_DO_THU có hai mức. `1`: app chỉ trả lời máy ở đúng mạng nhà, thiếu địa chỉ nhà thì máy chủ không chạy.
// `mo`: vào được từ mọi nơi, nên ai đoán ra 123456 cũng vào được; chỉ dùng khi sổ toàn số liệu thử, và hết thử thì dọn kỹ hơn.
import { BlockList, isIP } from 'node:net';
import type { Hono, MiddlewareHandler } from 'hono';
import { suKien } from './an-ninh.ts';
import { diaChiMang } from './chan.ts';
import type { Db, Tx } from './db.ts';
import { Loi } from './loi.ts';
import { dungMatKhau, MK_THU } from './mat-khau.ts';
import type { Bien } from './ngu-canh.ts';

export type CheDoThu = 'nha' | 'mo';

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

/**
 * Lúc mở từ mọi nơi, người lạ vào được bằng 123456 thì không được để lại đường vào sau khi hết thử, cũng không khóa được chủ ở ngoài:
 * không đổi mã hai bước, không nối Zalo, khóa đọc tin ngân hàng. Tài khoản chủ xem `canTranhChu`.
 */
export const khoaLucMo = (app: Hono<Bien>, dang: CheDoThu | undefined) => {
  if (dang !== 'mo') return;
  for (const d of ['/api/toi/ma2/*', '/api/toi/zalo/*', '/api/nguoi-dung/:id/bo-ma2', '/api/zalo/ket-noi', '/api/tien-ve/cau-hinh/khoa'])
    app.use(d, async (c, next) => {
      if (c.req.method !== 'GET') throw new Loi(403, 'Đang mở thử cho cả internet nên chưa đổi được mục này. Hết thử thì đổi lại được');
      await next();
    });
};
/** Lúc mở từ mọi nơi: không thêm, sửa tài khoản có vai trò chủ, để chủ thật luôn vào lại được. */
export function canTranhChu(dang: CheDoThu | undefined, vaiTro: string) {
  if (dang === 'mo' && vaiTro === 'chu') throw new Loi(403, 'Đang mở thử cho cả internet nên không thêm, sửa được tài khoản chủ cửa hàng');
}

/** Tài khoản còn dùng được mà vẫn để mật khẩu thử. */
export async function conMatKhauThu(db: Db) {
  const ds = await db.q<{ ten: string; ten_dang_nhap: string; mat_khau: string }>(
    'select ten, ten_dang_nhap, mat_khau from nguoi_dung where hoat_dong order by ten_dang_nhap',
  );
  const con: typeof ds = [];
  for (const n of ds) if (await dungMatKhau(MK_THU, n.mat_khau)) con.push(n);
  return con;
}

/** Đang nối dịch vụ thật thì chưa được mở cho cả internet: người lạ vào được sẽ thấy tin ngân hàng, hoặc gửi tin Zalo tốn tiền của cửa hàng. */
export async function dangNoiThat(db: Tx) {
  const [d] = await db.q<{ zalo: boolean; ngan_hang: boolean }>(
    `select exists (select 1 from zalo_ket_noi where ma_lam_moi <> '') as zalo, exists (select 1 from cau_hinh_tien_ve where kenh = 'sms') as ngan_hang`,
  );
  return [...(d?.zalo ? ['Zalo gửi khách'] : []), ...(d?.ngan_hang ? ['đọc tin ngân hàng'] : [])];
}

/** Tài khoản được thêm từ lúc bắt đầu thử. Lúc mở từ mọi nơi thì có thể do người lạ thêm. */
export const themLucThu = (db: Tx) =>
  db.q<{ ten: string; ten_dang_nhap: string }>(
    `select n.ten, n.ten_dang_nhap from nguoi_dung n join thiet_lap k on k.khoa = 'che_do_thu'
      where n.hoat_dong and n.tao_luc >= (k.gia_tri->>'tu')::timestamptz order by n.ten_dang_nhap`,
  );

const CAU_BAT = {
  nha: 'Bật chế độ thử: nhận mật khẩu 123456, không hỏi mã 6 số, chỉ mở trong mạng nhà. Tắt trước ngày bán thật',
  mo: 'Bật chế độ thử, mở từ mọi nơi: nhận mật khẩu 123456, không hỏi mã 6 số. Đừng nhập thông tin khách thật, tắt trước ngày bán thật',
};
/**
 * Gọi lúc khởi động, trước khi nhận khách. Dấu nằm trong cơ sở dữ liệu nên tắt bằng cách nào cũng được dọn:
 * phiên và PIN có từ lúc thử là vào không cần mã 6 số, nên hết thử thì mọi người đăng nhập lại từ đầu.
 * Đã có lúc mở từ mọi nơi thì máy nhận trong lúc thử có thể là của người lạ, nên khi khóa về mạng nhà hay tắt hẳn đều gỡ hết các máy đó.
 */
export async function doiCheDoThu(db: Db, bat: CheDoThu | undefined) {
  await db.tx(async (t) => {
    const [cu] = await t.q<{ dang: CheDoThu; tung_mo: boolean }>(
      `select gia_tri->>'dang' as dang, (gia_tri->>'tung_mo')::boolean as tung_mo from thiet_lap where khoa = 'che_do_thu' for update`,
    );
    if (cu?.dang === bat) return;
    if (cu?.tung_mo && bat !== 'mo') {
      await t.q(`delete from thiet_bi_nguoi where duyet_luc >= (select (gia_tri->>'tu')::timestamptz from thiet_lap where khoa = 'che_do_thu')`);
      await t.q('delete from phien');
    }
    if (bat) {
      await t.q(
        `insert into thiet_lap (khoa, gia_tri) values ('che_do_thu', jsonb_build_object('tu', now(), 'dang', $1::text, 'tung_mo', $2::boolean))
         on conflict (khoa) do update set gia_tri = thiet_lap.gia_tri || jsonb_build_object('dang', $1::text, 'tung_mo', $2::boolean)`,
        [bat, bat === 'mo' || !!cu?.tung_mo],
      );
      await suKien(t, 'he_thong', CAU_BAT[bat], { nang: true });
      return;
    }
    if (!cu) return;
    const them = await themLucThu(t);
    await t.q('delete from phien');
    await t.q('update nguoi_dung set pin = null where pin is not null');
    await t.q(`delete from thiet_lap where khoa = 'che_do_thu'`);
    const cau = [
      'Tắt chế độ thử: mọi người đăng nhập lại, mã 6 số được hỏi như cũ',
      cu.tung_mo ? 'Máy nhận trong lúc thử đã bị gỡ' : 'Xem lại danh sách máy được dùng ở mục An ninh',
      ...(them.length ? [`Tài khoản thêm trong lúc thử, không phải của cửa hàng thì khóa lại: ${them.map((n) => n.ten_dang_nhap).join(', ')}`] : []),
    ];
    await suKien(t, 'he_thong', cau.join('. '), { nang: true });
  });
}
