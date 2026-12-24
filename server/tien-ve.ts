// Tiền chuyển khoản về ngân hàng: nhận tin, chống giả, chống trùng, khớp với phiếu thu, cảnh báo phiếu chưa thấy tiền.
// Chỉ đối chiếu. Quỹ và nợ đã được ghi lúc lập hóa đơn, nên ở đây không bao giờ ghi thêm vào sổ.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { docTin, type LyDoBo, laHoanTien, timMa } from '../shared/tien-ve.ts';
import { suKien } from './an-ninh.ts';
import type { Db, Tx } from './db.ts';
import { Loi, sai, vuong } from './loi.ts';
import { giaiMa } from './mat-khau.ts';
import { type NguCanh, nhatKy, tien } from './ngu-canh.ts';

export interface CauHinhTienVe {
  kenh: 'tat' | 'tay' | 'sms';
  khoa: string;
  nguoi_gui: string[];
  khong_theo_doi: string[];
  cho_phut: number;
  bat_tu: Date | null;
  goi_cuoi: Date | null;
  loi_doc: '' | 'thieu_quyen' | 'loi';
}
export const docCauHinhTienVe = async (t: Tx) => (await t.q<CauHinhTienVe>('select * from cau_hinh_tien_ve'))[0]!;

// ---------------------------------------------------------------- kiểm người gửi

const dungKhoa = (khoa: string, tieuDe: string) => {
  const [x, y] = [Buffer.from(`Bearer ${khoa}`), Buffer.from(tieuDe)];
  return x.length === y.length && timingSafeEqual(x, y);
};

let baoGia = 0;
/** Kênh đang tắt hay khóa sai đều trả lời như nhau. Báo chủ cửa hàng mỗi giờ nhiều nhất một lần. */
export async function kiemKhoa(db: Db, khoaMaHoa: Buffer, tieuDe: string): Promise<CauHinhTienVe> {
  const ch = await docCauHinhTienVe(db);
  const mo = ch.kenh === 'sms';
  if (mo && dungKhoa(giaiMa(ch.khoa, khoaMaHoa), tieuDe)) return ch;
  if (mo && Date.now() - baoGia > 3600_000) {
    baoGia = Date.now();
    await suKien(db, 'tien_ve_gia', 'Có tin báo tiền về gửi tới mà sai khóa bí mật. App đã từ chối, không ghi gì', { nang: true });
  }
  throw new Loi(401, 'Khóa không đúng');
}

// ---------------------------------------------------------------- nhận tin

interface TinMoi {
  nguon: 'sms' | 'tay';
  ma: string;
  /** Tin nhắn thường chỉ ghi vài số cuối của tài khoản nhận. */
  duoi: string;
  soTien: number;
  noiDung: string;
  luc: string | null;
  nguoiTao?: string;
}
export type KetQuaNhan = { ket_qua: 'da_ghi' | 'da_co' | 'co_the_trung' | 'bo_qua'; ly_do?: LyDoBo | 'nguoi_gui_la'; id?: string };

async function timTaiKhoan(t: Tx, duoi: string): Promise<string | null> {
  if (duoi.length < 3) return null;
  const r = await t.q<{ id: string }>(
    `select id from tai_khoan_quy where loai = 'ngan_hang' and right(regexp_replace(so_tai_khoan, '\\D', '', 'g'), length($1)) = $1`,
    [duoi],
  );
  return r.length === 1 ? r[0]!.id : null; // hai tài khoản trùng số cuối thì không đoán
}

export const KHOA_KHOP = `select pg_advisory_xact_lock(hashtextextended('khop_tien', 2))`;
async function nhanTien(t: Tx, m: TinMoi): Promise<KetQuaNhan> {
  const [r] = await t.q<{ id: string }>(
    `insert into tien_ve (nguon, ma_ngoai, duoi_tai_khoan, so_tien, noi_dung, luc_ngan_hang, nguoi_tao_id) values ($1,$2,$3,$4,$5,$6,$7) on conflict (ma_ngoai) do nothing returning id`,
    [m.nguon, m.ma, m.duoi.slice(-6), m.soTien, m.noiDung, m.luc, m.nguoiTao ?? null],
  );
  if (!r) return { ket_qua: 'da_co' };
  await tuKhop(t, r.id);
  return { ket_qua: 'da_ghi', id: r.id };
}

/**
 * Tin nhắn không có mã giao dịch chung, nên lấy dấu băm của cả tin. Bản gốc không được lưu.
 * Tin không ghi giờ thì hai lần chuyển có thể giống hệt nhau, nên băm thêm lúc điện thoại nhận tin.
 * Dán tay mà giống một khoản đã có thì hỏi lại; `vanGhi` là người dán đã xem và nói đây là khoản khác.
 */
export async function nhanTinNhan(
  t: Tx,
  tin: string,
  o: { nguon: 'sms' | 'tay'; khoaMaHoa: Buffer; nguoiTao?: string; luc?: string; vanGhi?: boolean },
): Promise<KetQuaNhan> {
  const sach = tin.replaceAll('\u0000', '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const d = docTin(sach);
  if (!d.duoc) return { ket_qua: 'bo_qua', ly_do: d.lyDo };
  await t.q(KHOA_KHOP);
  const bam = (s: string) => createHmac('sha256', o.khoaMaHoa).update(s).digest('hex');
  let ma = bam(sach);
  if ((await t.q('select 1 from tien_ve where ma_ngoai = $1', [ma])).length && d.luc) return { ket_qua: 'da_co' };
  const giong = `select 1 from tien_ve where so_tien = $1 and duoi_tai_khoan = $2`;
  const khoan = [d.soTien, d.duoiTaiKhoan.slice(-6)];
  if (o.nguon === 'sms') {
    // Người ta đã dán tay chính tin này trong lúc chương trình đọc tin hỏng.
    const daDan = await t.q(
      `${giong} and nguon = 'tay' and noi_dung = $3 and (luc_ngan_hang = $4 or ($4::timestamptz is null and luc_ngan_hang is null and thoi_gian >= $5::timestamptz))`,
      [...khoan, d.noiDung, d.luc, o.luc ?? null],
    );
    if (daDan.length) return { ket_qua: 'da_co' };
    if (!d.luc && o.luc) ma = bam(`${sach} ${o.luc}`);
  } else if (o.vanGhi) ma = bam(`${sach} ${randomUUID()}`);
  else {
    const trung = await t.q(
      `${giong} and (luc_ngan_hang = $3 or ($3::timestamptz is null and noi_dung = $4 and thoi_gian > now() - interval '7 days'))`,
      [...khoan, d.luc, d.noiDung],
    );
    if (trung.length) return { ket_qua: 'co_the_trung' };
  }
  return nhanTien(t, { ...o, ma, duoi: d.duoiTaiKhoan, soTien: d.soTien, noiDung: d.noiDung, luc: d.luc ?? o.luc ?? null });
}

/** Máy Mac gắn thêm đuôi phân loại vào tên người gửi, ví dụ "VIETCOMBANK(smsft)". */
export const tenGui = (s: string) => s.replace(/\(.*$/, '').trim().toLowerCase();

// ---------------------------------------------------------------- khớp

/** Phần của khoản tiền `v` chưa khớp. Phiếu thu bị hủy thì phần đã khớp với nó coi như chưa khớp. */
export const CON_TIEN = `(v.so_tien - coalesce((select sum(k.so_tien) from khop_tien k join phieu_quy q on q.id = k.phieu_id where k.tien_ve_id = v.id and k.go_luc is null and not q.da_huy), 0))::bigint`;
/** Tiền đã thấy về cho phiếu thu `p`. */
export const DA_VE = `coalesce((select sum(k.so_tien) from khop_tien k where k.phieu_id = p.id and k.go_luc is null), 0)::bigint`;
/** Phiếu thu chuyển khoản còn hiệu lực. */
export const PHIEU_CK = `p.chieu = 'thu' and p.phuong_thuc = 'chuyen_khoan' and not p.da_huy and p.dao_cua_id is null`;

interface PhieuCho {
  id: string;
  ma: string;
  so_tien: number;
  da_ve: number;
  tai_khoan_id: string;
  chung_tu_id: string | null;
}
interface ChungTuCho {
  id: string;
  ma: string;
  trang_thai: string;
  con_no: boolean;
  chi_nhanh_id: string;
  chi_nhanh: string;
}
export interface TienCho {
  id: string;
  so_tien: number;
  con: number;
  noi_dung: string;
  tai_khoan_id: string | null;
  duoi_tai_khoan: string;
  bo_qua_luc: Date | null;
}
const docTien = async (t: Tx, id: string) =>
  (
    await t.q<TienCho>(
      `select v.id, v.so_tien, v.noi_dung, v.tai_khoan_id, v.duoi_tai_khoan, v.bo_qua_luc, ${CON_TIEN} as con from tien_ve v where v.id = $1`,
      [id],
    )
  )[0];

/** Chứng từ mà nội dung nhắc tới. Hóa đơn đã sửa thì lần theo tới bản đang dùng. */
async function chungTuTheoMa(t: Tx, noiDung: string): Promise<ChungTuCho[]> {
  const m = timMa(noiDung);
  if (!m.quay.length && !m.phieu.length) return [];
  return t.q<ChungTuCho>(
    `with recursive x as (
       select id from chung_tu where loai in ('HD','DH') and trang_thai <> 'tam' and (ma = any($1::text[]) or id in (select y.id from unnest($2::uuid[], $3::uuid[]) u(a, b) join chung_tu y on y.khoa_lap between u.a and u.b))
       union select n.id from x cross join lateral (select c.id from chung_tu c where c.thay_cho_id = x.id union all select g.don_moi_id from gop_don g where g.don_cu_id = x.id) n)
     select c.id, c.ma, c.trang_thai, c.tong > c.da_tra as con_no, c.chi_nhanh_id, n.ten as chi_nhanh from chung_tu c join x using (id) join chi_nhanh n on n.id = c.chi_nhanh_id order by c.ma`,
    [m.phieu, m.quay.map((q) => `${q}-0000-0000-0000-000000000000`), m.quay.map((q) => `${q}-ffff-ffff-ffff-ffffffffffff`)],
  );
}

/** Máy chỉ tự khớp khi chắc: đúng một hóa đơn có mã trong nội dung, đúng số tiền, đúng tài khoản. Còn lại trả lý do để người xem. `cn`: chi nhánh của người đang xem. */
export async function xetTien(t: Tx, v: TienCho, cn?: string): Promise<{ khop?: PhieuCho; ly_do: string; chung_tu: string[] }> {
  const ct = await chungTuTheoMa(t, v.noi_dung);
  const chung_tu = ct.map((c) => c.id);
  const cho = (ly_do: string) => ({ ly_do, chung_tu });
  if (laHoanTien(v.noi_dung)) return cho('Nội dung giống tiền hoàn lại, không phải khách trả');
  if (!ct.length) {
    const m = timMa(v.noi_dung);
    return cho(m.quay.length || m.phieu.length ? 'Nội dung có mã nhưng chưa thấy hóa đơn nào mang mã đó' : 'Nội dung không có mã hóa đơn');
  }
  const song = ct.filter((c) => c.trang_thai !== 'huy');
  if (!song.length) return cho(`${ct.at(-1)!.ma} đã hủy. Xem có phải trả lại tiền cho khách không`);
  if (song.length > 1) return cho(`Nội dung nhắc tới nhiều hóa đơn: ${song.map((c) => c.ma).join(', ')}`);
  const { id, ma, con_no, chi_nhanh_id, chi_nhanh } = song[0]!;
  if (cn && cn !== chi_nhanh_id) return cho(`Hóa đơn thuộc chi nhánh ${chi_nhanh}. Chuyển sang chi nhánh đó để khớp`);
  const phieu = await t.q<PhieuCho>(
    `select p.id, p.ma, p.so_tien, p.tai_khoan_id, p.chung_tu_id, ${DA_VE} as da_ve from phieu_quy p where p.chung_tu_id = $1 and ${PHIEU_CK} order by p.ma`,
    [id],
  );
  if (!phieu.length)
    return cho(
      con_no ? `${ma} đang ghi khách nợ. Thu nợ khách này rồi khớp` : `${ma} không ghi trả bằng chuyển khoản. Xem lại cách trả trên hóa đơn`,
    );
  const thieu = phieu.filter((p) => p.da_ve < p.so_tien);
  if (!thieu.length) return cho(`${ma} đã đủ tiền. Khách có thể đã chuyển hai lần`);
  if (!v.tai_khoan_id) return cho('Chưa nhận ra tài khoản nhận tiền. Xem lại số tài khoản ở Thiết lập, Tài khoản ngân hàng');
  const dung = thieu.filter((p) => p.tai_khoan_id === v.tai_khoan_id);
  if (!dung.length) return cho(`Tiền về một tài khoản khác với tài khoản ghi trên ${ma}`);
  const khop = v.con === v.so_tien ? dung.find((p) => !p.da_ve && p.so_tien === v.so_tien) : undefined;
  if (khop) return { khop, ...cho('') };
  const can = dung.reduce((a, p) => a + p.so_tien - p.da_ve, 0);
  if (v.con === can) return cho(`Đủ tiền cho phần còn thiếu của ${ma}, chờ người xem`);
  return cho(v.con < can ? `Khách chuyển thiếu ${tien(can - v.con)} so với ${ma}` : `Khách chuyển thừa ${tien(v.con - can)} so với ${ma}`);
}

const ghiKhop = (t: Tx, v: string, phieu: string, soTien: number, nguoi: string | null) =>
  t.q('insert into khop_tien (tien_ve_id, phieu_id, so_tien, nguoi_tao_id) values ($1,$2,$3,$4)', [v, phieu, soTien, nguoi]);

/** Người gọi đã giữ KHOA_KHOP. */
async function tuKhop(t: Tx, id: string): Promise<boolean> {
  let v = await docTien(t, id);
  if (v && !v.tai_khoan_id) {
    const tk = await timTaiKhoan(t, v.duoi_tai_khoan); // tài khoản có thể mới được khai sau khi tin tới
    if (tk) await t.q('update tien_ve set tai_khoan_id = $2 where id = $1', [id, tk]);
    v = { ...v, tai_khoan_id: tk };
  }
  // Người đã gỡ khớp thì máy không khớp lại.
  if (!v || v.bo_qua_luc || !v.con || (await t.q('select 1 from khop_tien where tien_ve_id = $1 and go_luc is not null limit 1', [id])).length)
    return false;
  const { khop } = await xetTien(t, v);
  if (khop) await ghiKhop(t, id, khop.id, v.con, null);
  return !!khop;
}

/** Nói lại cho người vừa dán tin: khoản này đã khớp với phiếu nào, chưa khớp thì vì sao. */
export async function ketQuaKhop(t: Tx, id: string, cn: string): Promise<{ khop?: string; chua_khop?: string }> {
  const [k] = await t.q<{ ma: string }>(
    'select coalesce(c.ma, q.ma) as ma from khop_tien k join phieu_quy q on q.id = k.phieu_id left join chung_tu c on c.id = q.chung_tu_id where k.tien_ve_id = $1 and k.go_luc is null',
    [id],
  );
  return k ? { khop: k.ma } : { chua_khop: (await xetTien(t, (await docTien(t, id))!, cn)).ly_do };
}

/** Khách quét mã rồi chuyển trước khi người bán bấm Thanh toán: lúc tin tới chưa có hóa đơn, nên mỗi phút xem lại. */
export async function khopLai(db: Db) {
  const cho = await db.q<{ id: string; noi_dung: string }>(
    `select v.id, v.noi_dung from tien_ve v where v.bo_qua_luc is null and v.thoi_gian > now() - interval '7 days' and v.noi_dung ~* 's\\s*q|hd|dh' and ${CON_TIEN} > 0 order by v.thoi_gian limit 500`,
  );
  let khop = 0;
  for (const v of cho) {
    const m = timMa(v.noi_dung);
    if (!m.quay.length && !m.phieu.length) continue;
    if (await db.tx(async (t) => (await t.q(KHOA_KHOP), await tuKhop(t, v.id)))) khop++;
  }
  return khop;
}

// ---------------------------------------------------------------- việc của người giữ sổ quỹ

/** Khoản tiền chưa khớp thì mọi chi nhánh cùng thấy, vì tài khoản ngân hàng dùng chung. Đã khớp thì chỉ chi nhánh của phiếu thu. */
export const TIEN_CUA = `(not exists (select 1 from khop_tien k join phieu_quy q on q.id = k.phieu_id where k.tien_ve_id = v.id and k.go_luc is null and not q.da_huy)
  or exists (select 1 from khop_tien k join phieu_quy q on q.id = k.phieu_id where k.tien_ve_id = v.id and k.go_luc is null and not q.da_huy and q.chi_nhanh_id = ?))`;
export async function layTien(t: Tx, c: NguCanh, id: string): Promise<TienCho> {
  const v = await docTien(t, id);
  const sql = TIEN_CUA.replace('?', '$2');
  if (!v || !(await t.q(`select 1 from tien_ve v where v.id = $1 and ${sql}`, [id, c.cn])).length)
    throw new Loi(404, 'Không thấy khoản tiền này ở chi nhánh đang làm');
  return v;
}

export async function khopTay(t: Tx, c: NguCanh, id: string, phieu: string[]) {
  await t.q(KHOA_KHOP);
  const v = await layTien(t, c, id);
  if (v.bo_qua_luc) throw vuong('Khoản tiền này đang được đánh dấu bỏ qua. Bấm Mở lại trước');
  if (new Set(phieu).size !== phieu.length) throw sai('Một phiếu thu được chọn hai lần');
  // Khóa phiếu: hóa đơn đang bị hủy dở thì chờ xong rồi mới xem còn khớp được không.
  const ds = await t.q<PhieuCho & { goc: string | null }>(
    `select p.id, p.ma, p.so_tien, p.tai_khoan_id, p.chung_tu_id, c.ma as goc, ${DA_VE} as da_ve from phieu_quy p left join chung_tu c on c.id = p.chung_tu_id where p.id = any($1::uuid[]) and p.chi_nhanh_id = $2 and ${PHIEU_CK} order by p.ma for share of p`,
    [phieu, c.cn],
  );
  if (ds.length !== phieu.length) throw new Loi(404, 'Có phiếu thu không còn hoặc không phải chuyển khoản ở chi nhánh này');
  let con = v.con;
  for (const p of ds) {
    const n = Math.min(con, p.so_tien - p.da_ve);
    if (n <= 0) throw vuong(p.da_ve >= p.so_tien ? `Phiếu thu ${p.ma} đã đủ tiền` : 'Khoản tiền không đủ cho các phiếu đã chọn');
    await ghiKhop(t, id, p.id, n, c.nd.id);
    con -= n;
  }
  await nhatKy(t, c, 'tien_ve', `Khớp tay ${tien(v.con - con)} tiền chuyển khoản về với ${ds.map((p) => p.goc ?? p.ma).join(', ')}${con ? `, còn thừa ${tien(con)}` : ''}`); // biome-ignore format: gọn
  return { ok: true, con };
}

export async function goKhop(t: Tx, c: NguCanh, id: string, lyDo: string) {
  await t.q(KHOA_KHOP);
  const v = await layTien(t, c, id);
  const r = await t.q<{ so_tien: number }>(
    `update khop_tien k set go_luc = now(), go_boi_id = $2, go_ly_do = $3 from phieu_quy q where q.id = k.phieu_id and k.tien_ve_id = $1 and k.go_luc is null and q.chi_nhanh_id = $4 returning k.so_tien`,
    [id, c.nd.id, lyDo, c.cn],
  );
  if (!r.length) throw vuong('Khoản tiền này chưa khớp với phiếu nào');
  await nhatKy(t, c, 'tien_ve', `Gỡ khớp khoản tiền về ${tien(v.so_tien)}: ${lyDo}`);
  return { ok: true };
}

/** Lý do trống là mở lại. */
export async function boQua(t: Tx, c: NguCanh, id: string, lyDo: string) {
  await t.q(KHOA_KHOP);
  const v = await layTien(t, c, id);
  if (lyDo && !v.con) throw vuong('Khoản tiền này đã khớp đủ');
  await t.q(`update tien_ve set bo_qua_ly_do = $2, bo_qua_boi_id = $3, bo_qua_luc = case when $2 = '' then null else now() end where id = $1`, [
    id,
    lyDo,
    lyDo ? c.nd.id : null,
  ]);
  await nhatKy(t, c, 'tien_ve', lyDo ? `Bỏ qua khoản tiền về ${tien(v.so_tien)}: ${lyDo}` : `Mở lại khoản tiền về ${tien(v.so_tien)} đã bỏ qua`);
  return { ok: true };
}

/** Khách đòi xóa dữ liệu mà khoản tiền không có mã hóa đơn: app không biết của ai, chủ cửa hàng tìm rồi xóa từng khoản. */
export async function xoaNoiDung(t: Tx, c: NguCanh, id: string) {
  await t.q(KHOA_KHOP);
  const v = await layTien(t, c, id);
  await t.q(`update tien_ve set noi_dung = 'Khách đã xóa' where id = $1`, [id]);
  await nhatKy(t, c, 'tien_ve', `Xóa nội dung chuyển khoản của khoản tiền về ${tien(v.so_tien)} theo yêu cầu của khách`);
  return { ok: true };
}

/** Phiếu thu `p` đang được theo dõi, nối với cấu hình `h`. */
export const THEO_DOI = `h.bat_tu is not null and p.thoi_gian >= h.bat_tu and p.tai_khoan_id <> all(h.khong_theo_doi) and ${PHIEU_CK} and ${DA_VE} < p.so_tien`;
export const QUA_HAN = `p.thoi_gian <= now() - h.cho_phut * interval '1 minute'`;
export const demCanhBao = async (t: Tx, cn: string) =>
  (
    await t.q<{ n: number }>(
      `select count(*)::int as n from phieu_quy p cross join cau_hinh_tien_ve h where p.chi_nhanh_id = $1 and ${THEO_DOI} and ${QUA_HAN} and not exists (select 1 from canh_bao_da_xem x where x.phieu_id = p.id)`,
      [cn],
    )
  )[0]!.n;
