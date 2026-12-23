// Nhắn Zalo cảm ơn khách. Chạy riêng ở nền: tự đi tìm hóa đơn mới, việc bán hàng không gọi tới đây nên Zalo hỏng hay chậm không ảnh hưởng quầy.
import { randomBytes } from 'node:crypto';
import { suKien } from './an-ninh.ts';
import type { CauHinh } from './cau-hinh.ts';
import type { Db, Tx } from './db.ts';
import { ghiMay } from './ghi-may.ts';
import { giaiMa, maHoa } from './mat-khau.ts';
import { docThietLap } from './ngu-canh.ts';
import { doiMaVao, type GoiMang, guiTin, LoiZalo, type MaVao, type ThamSoMau } from './zalo-goi.ts';

export interface KetNoi {
  bat: boolean;
  bat_tu: Date | null;
  ma_ung_dung: string;
  khoa_ung_dung: string;
  ma_lam_moi: string;
  ma_vao: string;
  ma_vao_het: Date | null;
  mau_tin: string;
  mau_ten: string;
  mau_tham_so: ThamSoMau[];
  gia_tin: number;
  moi_ngay: number;
  loi: string;
  nghi_den: Date | null;
}
export const docKetNoi = async (t: Tx, khoa = false) =>
  (await t.q<KetNoi>(khoa ? 'select * from zalo_ket_noi for update' : 'select * from zalo_ket_noi'))[0]!;

/** Di động Việt Nam 10 số, viết kiểu Zalo cần: 84 rồi tới 9 số. Số khác thì không gửi. */
export function sdtZalo(sdt: string): string | null {
  const m = /^(?:0|\+?84)([35789]\d{8})$/.exec(sdt.replace(/[ .-]/g, ''));
  return m ? `84${m[1]}` : null;
}

/** Khách đồng ý cho đúng số lúc đó. Đổi sang số khác thì coi như chưa hỏi. Khách đã từ chối thì vẫn là từ chối. Trả về true khi phải hỏi lại. */
export async function doiSoKhach(t: Tx, khach: string, cu: string | null, moi: string): Promise<boolean> {
  if (sdtZalo(cu ?? '') === sdtZalo(moi)) return false;
  const r = await t.q(
    'update zalo_khach set dong_y = null, dong_y_luc = null, dong_y_ghi_boi = null where doi_tac_id = $1 and dong_y returning doi_tac_id',
    [khach],
  );
  return r.length > 0;
}

// ---------------------------------------------------------------- nội dung tin
/** Tên tham số mà mẫu tin trên Zalo được dùng, và lời giải thích hiện ở màn Thiết lập. */
export const THAM_SO: Record<string, string> = {
  ten_khach: 'Tên khách',
  ma_don: 'Số hóa đơn',
  ngay_mua: 'Ngày mua',
  tong_tien: 'Số tiền của hóa đơn',
  diem_cong: 'Số điểm được cộng lần này',
  diem_hien_co: 'Tổng điểm khách đang có',
  ten_cua_hang: 'Tên cửa hàng',
  ma_xem_diem: 'Mã để mở trang xem điểm, chỉ đặt ở nút bấm',
};
/** Chữ do người gõ: chỉ giữ chữ cái, số và dấu thường gặp trong tên, để không ai gài được đường dẫn vào tin của cửa hàng. */
const chuSach = (s: string) =>
  s
    .replace(/[^\p{L}\p{M}\p{N} .,&'-]/gu, ' ')
    .replace(/\.(?=\S)/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
export interface NoiDung {
  tenKhach: string;
  maDon: string;
  ngay: string;
  tong: number;
  diemCong: number;
  diem: number;
  tenCuaHang: string;
  maXem: string;
}
/** Chỉ gửi những tham số mẫu tin có khai, cắt vừa độ dài Zalo cho. */
export function duLieuMau(ts: ThamSoMau[], n: NoiDung): Record<string, string> {
  const so = (x: number, kieu: string, duoi = '') => (/number|currency|money/i.test(kieu) ? String(x) : `${x.toLocaleString('vi-VN')}${duoi}`);
  const gt: Record<string, (kieu: string) => string> = {
    ten_khach: () => chuSach(n.tenKhach) || 'Quý khách',
    ma_don: () => n.maDon,
    ngay_mua: () => n.ngay,
    tong_tien: (k) => so(n.tong, k, ' đ'),
    diem_cong: (k) => so(n.diemCong, k),
    diem_hien_co: (k) => so(n.diem, k),
    ten_cua_hang: () => chuSach(n.tenCuaHang) || 'Cửa hàng',
    ma_xem_diem: () => n.maXem,
  };
  return Object.fromEntries(ts.filter((p) => Object.hasOwn(gt, p.ten)).map((p) => [p.ten, gt[p.ten]!(p.kieu).slice(0, p.toiDa).trim()]));
}
export const NOI_DUNG_MAU: NoiDung = {
  tenKhach: 'Nguyễn Văn An',
  maDon: 'HD000001',
  ngay: '01/01/2026',
  tong: 150_000,
  diemCong: 15,
  diem: 120,
  tenCuaHang: 'Cửa hàng',
  maXem: 'xem-thu',
};

/** Số chữ của mã xem điểm. */
export const DAI_MA_XEM = 32;
/** Mã ngẫu nhiên trên đường dẫn xem điểm của khách. Không suy ra được từ tên, số điện thoại hay mã khách. */
export async function maXemCua(t: Tx, khach: string, doi = false): Promise<string> {
  const [r] = await t.q<{ ma_xem: string }>(
    `insert into zalo_khach (doi_tac_id, ma_xem) values ($1, $2)
     on conflict (doi_tac_id) do update set ma_xem = case when $3 then excluded.ma_xem else coalesce(zalo_khach.ma_xem, excluded.ma_xem) end returning ma_xem`,
    [khach, randomBytes((DAI_MA_XEM * 3) / 4).toString('base64url'), doi],
  );
  return r!.ma_xem;
}

// ---------------------------------------------------------------- mã vào
export const luuMaVao = (t: Tx, ch: CauHinh, m: MaVao) =>
  t.q('update zalo_ket_noi set ma_vao = $1, ma_lam_moi = $2, ma_vao_het = $3', [maHoa(m.vao, ch.khoaMaHoa), maHoa(m.lamMoi, ch.khoaMaHoa), m.het]);

/**
 * Mã vào còn hạn; sắp hết thì đổi mã. Giữ khóa dòng suốt lúc đổi, vì mã làm mới chỉ dùng được một lần: hai bên cùng đổi là mất kết nối.
 * `hong`: mã vừa bị Zalo từ chối; nếu bên khác đã đổi mã rồi thì dùng luôn mã mới.
 */
export async function layMaVao(db: Db, ch: CauHinh, mang: GoiMang, hong?: string): Promise<string> {
  const kq = await db.tx(async (t) => {
    const k = await docKetNoi(t, true);
    if (!k.ma_lam_moi) return new LoiZalo('chung', 'Chưa nối với Zalo');
    try {
      const vao = giaiMa(k.ma_vao, ch.khoaMaHoa);
      if (vao !== hong && k.ma_vao_het && k.ma_vao_het.getTime() > Date.now() + 10 * 60_000) return vao;
      const moi = await doiMaVao(mang, {
        ungDung: k.ma_ung_dung,
        khoa: giaiMa(k.khoa_ung_dung, ch.khoaMaHoa),
        lamMoi: giaiMa(k.ma_lam_moi, ch.khoaMaHoa),
      });
      await luuMaVao(t, ch, moi);
      return moi.vao;
    } catch (e) {
      // Zalo từ chối hoặc không trả lời: chưa ghi gì nên trả lỗi ra ngoài, không để giao dịch hỏng.
      // Lúc này tin chưa hề đi, nên Zalo không trả lời kịp cũng chỉ là lỗi tạm.
      if (e instanceof LoiZalo) return e.lyDo === 'khong_ro' ? new LoiZalo('tam', e.message) : e;
      if ((e as { code?: string }).code?.startsWith('ERR_') || /authenticate data/.test((e as Error).message))
        return new LoiZalo('chung', 'Khóa mã hóa của máy chủ đã đổi nên không đọc được khóa Zalo. Hãy nối lại');
      throw e;
    }
  });
  if (kq instanceof LoiZalo) throw kq;
  return kq;
}
/** Làm một việc với Zalo; mã vào bị từ chối thì đổi mã rồi làm lại đúng một lần. */
export async function voiMaVao<T>(db: Db, ch: CauHinh, mang: GoiMang, viec: (vao: string) => Promise<T>): Promise<T> {
  const vao = await layMaVao(db, ch, mang);
  try {
    return await viec(vao);
  } catch (e) {
    if (!(e instanceof LoiZalo) || e.lyDo !== 'ma_vao') throw e;
    return viec(await layMaVao(db, ch, mang, vao));
  }
}

// ---------------------------------------------------------------- hàng chờ
const MOI_LUOT = 20;
const THU_TOI_DA = 5;
/** Chỉ nhắn từ 7 giờ đến 21 giờ 30, giờ Việt Nam. Bán ngoài giờ đó thì sáng hôm sau mới nhắn. */
export function trongGioNhan(luc = new Date()) {
  const g = new Date(luc.getTime() + 7 * 3600_000).toISOString().slice(11, 16);
  return g >= '07:00' && g < '21:30';
}

/** Hóa đơn mới của khách đã đồng ý, đủ 2 phút để kịp sửa hay hủy nếu bấm nhầm. Quá một ngày thì thôi không nhắn nữa. */
const TIM_MOI = `insert into tin_zalo (so_goc, chung_tu_id, doi_tac_id)
  select distinct on (split_part(c.ma, '.', 1)) split_part(c.ma, '.', 1), c.id, c.doi_tac_id
    from zalo_ket_noi z join chung_tu c on c.loai = 'HD' and c.trang_thai = 'hoan_thanh' and c.thoi_gian >= greatest(z.bat_tu, now() - interval '1 day') and c.thoi_gian <= now() - interval '2 minutes'
      and coalesce(c.mat_mang_luc, c.thoi_gian) >= greatest(z.bat_tu, now() - interval '1 day')
    join doi_tac d on d.id = c.doi_tac_id and d.loai = 'khach' and d.sdt ~ '^(0|\\+?84)[35789][0-9]{8}$'
    join zalo_khach k on k.doi_tac_id = d.id and k.dong_y and c.thoi_gian >= k.dong_y_luc - interval '30 minutes'
   where not exists (select 1 from tin_zalo x where x.so_goc = split_part(c.ma, '.', 1))
     -- Sửa một hóa đơn cũ thì bản sửa mang giờ mới, nhưng khách đã mua từ trước nên không nhắn.
     and not exists (select 1 from chung_tu g where g.ma = split_part(c.ma, '.', 1) and g.id <> c.id and g.thoi_gian < greatest(z.bat_tu, now() - interval '1 day'))
   order by split_part(c.ma, '.', 1), c.tao_luc desc
  on conflict do nothing`;

interface TinCho {
  id: string;
  lan: number;
  sdt: string;
  duLieu: Record<string, string>;
}
interface HoaDonTin {
  chung_tu_id: string;
  doi_tac_id: string;
  ma: string;
  ngay: string;
  con: number;
  da_tra_het: boolean;
  diem_cong: number;
  ten: string;
  sdt: string;
  diem: number;
  dong_y: boolean;
}
/**
 * Lấy một tin đang chờ, đọc số liệu của hóa đơn ngay lúc này rồi đánh dấu đang gửi trước khi gọi Zalo.
 * Máy chủ có tắt giữa chừng thì tin ở lại trạng thái đang gửi, không bao giờ tự gửi lần hai.
 */
const layTin = (db: Db) =>
  db.tx(async (t): Promise<TinCho | 'bo' | null> => {
    // Khóa dòng kết nối: chủ vừa tắt gửi tin là tin kế tiếp dừng ngay, và mức mỗi ngày không bị vượt.
    const k = await docKetNoi(t, true);
    if (!k.bat || (k.nghi_den && k.nghi_den > new Date())) return null;
    const [c] = await t.q<{ id: string; so_goc: string; lan: number }>(
      `select id, so_goc, lan from tin_zalo where trang_thai = 'cho' and thu_lai_luc <= now() order by thu_lai_luc, so_goc limit 1 for update skip locked`,
    );
    if (!c) return null;
    const bo = async (cau: string) => (await t.q(`update tin_zalo set trang_thai = 'bo', ghi_chu = $2 where id = $1`, [c.id, cau]), 'bo' as const);
    // Hóa đơn sửa rồi thì lấy bản mới nhất. Tiền và điểm tính như sổ điểm: trừ phần khách đã trả hàng.
    const [h] = await t.q<HoaDonTin>(
      `select x.*, x.con <= 0 and x.tra > 0 as da_tra_het from (
         select h.id as chung_tu_id, d.id as doi_tac_id, h.ma, to_char(h.thoi_gian at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY') as ngay, h.tong - r.tra as con, r.tra,
                coalesce((select sum(s.diem) from so_diem s where s.chung_tu_id = h.id and not s.dung), 0)::bigint as diem_cong, d.ten, d.sdt, d.diem, coalesce(k.dong_y, false) as dong_y
           from chung_tu h join doi_tac d on d.id = h.doi_tac_id left join zalo_khach k on k.doi_tac_id = d.id
           cross join lateral (select coalesce(sum(tong + phu_phi + thu_khac_hoan), 0)::bigint as tra from chung_tu where goc_id = h.id and loai = 'TH' and trang_thai <> 'huy') r
          where h.loai = 'HD' and h.trang_thai = 'hoan_thanh' and split_part(h.ma, '.', 1) = $1 order by h.tao_luc desc limit 1) x`,
      [c.so_goc],
    );
    if (!h) return bo('Hóa đơn đã hủy');
    if (h.da_tra_het) return bo('Khách đã trả hết hàng');
    const sdt = sdtZalo(h.sdt);
    if (!h.dong_y || !sdt) return bo(h.dong_y ? 'Số điện thoại không nhắn Zalo được' : 'Khách không còn đồng ý nhận tin');
    const [dem] = await t.q<{ n: number }>(
      `select count(*)::int as n from tin_zalo where gui_luc >= date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh' and trang_thai in ('dang_gui', 'da_gui', 'khong_ro')`,
    );
    if (dem!.n >= k.moi_ngay) return bo(`Đã đủ ${k.moi_ngay} tin trong ngày`);
    const tl = await docThietLap(t);
    const duLieu = duLieuMau(k.mau_tham_so, {
      tenKhach: h.ten,
      maDon: h.ma,
      ngay: h.ngay,
      tong: h.con,
      diemCong: h.diem_cong,
      diem: h.diem,
      tenCuaHang: tl.ten_cua_hang,
      maXem: await maXemCua(t, h.doi_tac_id),
    });
    await t.q(`update tin_zalo set trang_thai = 'dang_gui', gui_luc = now(), lan = lan + 1, chung_tu_id = $2, doi_tac_id = $3 where id = $1`, [
      c.id,
      h.chung_tu_id,
      h.doi_tac_id,
    ]);
    return { id: c.id, lan: c.lan + 1, sdt, duLieu };
  });

/** Lỗi hỏng chung: nghỉ một giờ rồi thử lại. Chỉ báo chủ lần đầu, không báo dồn. */
async function hongChung(db: Db, cau: string) {
  const k = await docKetNoi(db);
  await db.q(`update zalo_ket_noi set loi = $1, nghi_den = now() + interval '1 hour'`, [cau]);
  if (!k.loi) await suKien(db, 'he_thong', `Chưa nhắn Zalo cho khách được: ${cau}. Xem Thiết lập, mục Zalo`, { nang: true });
}

async function ghiKetQua(db: Db, tin: TinCho, viec: () => Promise<string>): Promise<'da_gui' | 'hong' | 'dung'> {
  try {
    const ma = await viec();
    await db.q(`update tin_zalo set trang_thai = 'da_gui', ma_tin = $2, ghi_chu = '' where id = $1`, [tin.id, ma]);
    await db.q(`update zalo_ket_noi set loi = '', nghi_den = null where loi <> ''`);
    return 'da_gui';
  } catch (e) {
    if (!(e instanceof LoiZalo)) throw e;
    const choLai = e.lyDo === 'chung' || e.lyDo === 'ma_vao' || (e.lyDo === 'tam' && tin.lan < THU_TOI_DA);
    const tt = choLai ? 'cho' : e.lyDo === 'khong_ro' ? 'khong_ro' : 'loi';
    // Tin chắc chắn chưa đi thì không tính vào mức mỗi ngày.
    await db.q(
      `update tin_zalo set trang_thai = $2, ghi_chu = $3, gui_luc = case when $2 = 'khong_ro' then gui_luc end, lan = case when $5 then lan - 1 else lan end, thu_lai_luc = now() + make_interval(mins => $4) where id = $1`,
      [tin.id, tt, e.message, 5 * 3 ** (tin.lan - 1), e.lyDo === 'chung' || e.lyDo === 'ma_vao'],
    );
    if (e.lyDo !== 'chung' && e.lyDo !== 'ma_vao') return 'hong';
    await hongChung(db, e.message);
    return 'dung';
  }
}

let dangChay = false;
/** Một lượt của việc nền. Trả về số tin Zalo đã nhận. */
export async function nhanKhach(db: Db, ch: CauHinh, mang: GoiMang, luc = new Date()): Promise<number> {
  if (dangChay) return 0;
  dangChay = true;
  try {
    const k = await docKetNoi(db);
    // Đang gửi mà máy chủ tắt ngang: không biết khách nhận chưa, nên không gửi lại.
    await db.q(
      `update tin_zalo set trang_thai = 'khong_ro', ghi_chu = 'Máy chủ tắt giữa lúc gửi' where trang_thai = 'dang_gui' and gui_luc < now() - interval '5 minutes'`,
    );
    if (!k.bat || !k.bat_tu) return 0;
    await db.q(TIM_MOI);
    await db.q(
      `update tin_zalo x set trang_thai = 'bo', ghi_chu = 'Quá một ngày chưa gửi được' from chung_tu c where c.id = x.chung_tu_id and x.trang_thai = 'cho' and c.thoi_gian < now() - interval '36 hours'`,
    );
    if (!trongGioNhan(luc) || (k.nghi_den && k.nghi_den > new Date())) return 0;
    let xong = 0;
    for (let i = 0; i < MOI_LUOT; i++) {
      const tin = await layTin(db);
      if (!tin) break;
      if (tin === 'bo') continue;
      const kq = await ghiKetQua(db, tin, () =>
        voiMaVao(db, ch, mang, (vao) => guiTin(mang, vao, { sdt: tin.sdt, mau: k.mau_tin, duLieu: tin.duLieu, maTheoDoi: tin.id })),
      );
      if (kq === 'da_gui') xong++;
      if (kq === 'dung') break;
    }
    if (xong) ghiMay('tin', 'nhan_zalo', { so_tin: xong });
    return xong;
  } finally {
    dangChay = false;
  }
}

/** Mã làm mới của Zalo hết hạn sau 3 tháng không dùng: mỗi ngày đổi một lần để tiệm nghỉ lâu vẫn còn nối. */
export async function giuKetNoi(db: Db, ch: CauHinh, mang: GoiMang) {
  const k = await docKetNoi(db);
  if (!k.ma_lam_moi) return 'chưa nối';
  try {
    await layMaVao(db, ch, mang);
    return 'còn nối';
  } catch (e) {
    if (!(e instanceof LoiZalo)) throw e;
    if (e.lyDo === 'chung') await hongChung(db, e.message);
    return 'hỏng';
  }
}
