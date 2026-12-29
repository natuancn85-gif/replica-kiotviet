// Định nghĩa số liệu dùng chung cho mọi báo cáo: số bán, phần phiếu tính vào kỳ, ô lọc, kết quả kinh doanh.
// Báo cáo nào cũng lấy từ đây, để tổng ở hai màn khác nhau của cùng một kỳ luôn bằng nhau.
import { z } from 'zod';
import type { SoTaiChinh } from '../shared/kieu.ts';
import { veDong } from '../shared/tinh.ts';
import type { Tx } from './db.ts';
import { CHI_PHI_DV } from './dich-vu.ts';
import { CAY_NHOM } from './hang.ts';
import { Loi } from './loi.ts';
import { can, co, type NguCanh } from './ngu-canh.ts';

export const VN = `at time zone 'Asia/Ho_Chi_Minh'`;
/** Đầu ngày của tham số `$n`, và lúc ngày đó khép lại. */
export const dauNgay = (n: number) => `($${n}::date)::timestamp ${VN}`;
export const hetNgay = (n: number) => `($${n}::date + 1)::timestamp ${VN}`;

// ---------------------------------------------------------------- số bán

/** Các ô của soBan; bảng chia theo hàng, khách có thêm tên, mã, số lượng. */
export interface SoBan {
  id?: string;
  ma?: string;
  ten?: string;
  so_luong?: string | null;
  doanh_thu: number;
  gia_von: string;
  tien_ban: number;
  tien_tra: number;
  so_hoa_don: number;
  so_phieu_tra: number;
}
export const themLai = <T extends { doanh_thu: number; gia_von: string }>(r: T) => ({
  ...r,
  loi_nhuan: r.doanh_thu - veDong(r.gia_von),
  gia_von: veDong(r.gia_von),
});
export const boVon = <T extends { doanh_thu: number; gia_von: string }>(x: NguCanh, r: T) => {
  if (co(x, 'gia_von.xem')) return themLai(r);
  const { gia_von: _g, ...con } = r;
  return con;
};
/** Bỏ các cột giá trị theo giá vốn (tên bắt đầu bằng gt_, và gia_von) với người không được xem. */
export const boGiaTri = <T extends object>(x: NguCanh, r: T): Partial<T> =>
  co(x, 'gia_von.xem') ? r : (Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('gt_') && k !== 'gia_von')) as Partial<T>);

/** Giá nhập lộ ra giá vốn, nên cần quyền xem giá vốn hoặc quyền nhập hàng (người nhập hàng đã thấy giá trên phiếu). */
export const canGiaNhap = (x: NguCanh) => {
  can(x, 'bao_cao.xem');
  if (!co(x, 'gia_von.xem') && !co(x, 'nhap.tao')) throw new Loi(403, 'Bạn không có quyền xem giá nhập hàng');
};

/** `het` là lúc kỳ báo cáo khép lại: hóa đơn, phiếu trả đã hủy trước lúc đó thì không đếm nữa. */
export const soBan = (het: string) => `coalesce(sum(v.doanh_thu),0)::bigint as doanh_thu, coalesce(sum(v.gia_von),0) as gia_von,
  coalesce(sum(v.doanh_thu) filter (where v.loai='HD'),0)::bigint as tien_ban, coalesce(-sum(v.doanh_thu) filter (where v.loai='TH'),0)::bigint as tien_tra,
  count(distinct v.chung_tu_id) filter (where v.loai='HD' and (v.huy_luc is null or v.huy_luc >= ${het}))::int as so_hoa_don,
  count(distinct v.chung_tu_id) filter (where v.loai='TH' and (v.huy_luc is null or v.huy_luc >= ${het}))::int as so_phieu_tra`;

/** Chỉ mang theo cột cần cho việc chia nhóm, để bảng trung gian của ba năm bán hàng vẫn nằm gọn trong bộ nhớ. */
const COT_BAN = `v.chung_tu_id, v.loai, v.huy_luc, v.luc, v.hang_hoa_id, v.doi_tac_id, v.nguoi_ban_id, v.kenh, v.chi_nhanh_id, v.so_luong, v.doanh_thu, v.gia_von`;
const SO_BAN = 'z.doanh_thu, z.gia_von::text, z.tien_ban, z.tien_tra, z.so_hoa_don, z.so_phieu_tra, z.so_luong::text';
/**
 * Bảng số bán chia theo hàng, khách, người bán: một trang dòng, dòng tổng và số dòng, chỉ đọc sổ bán một lượt.
 * `o.chiHang`: bỏ phần thu khác, phí trả hàng khỏi bảng và dòng tổng; phần đó trả riêng ở `thu_khac`. Số lẻ đi bằng chữ để không mất số.
 */
export async function bangBan<T extends SoBan>(
  t: Pick<Tx, 'q'>,
  loc: { sql: string; ts: unknown[] },
  o: {
    het: string;
    /** Lúc khép lại của riêng từng dòng, khi mỗi dòng là một ngày hay một tháng trong kỳ. */
    hetDong?: string;
    cot: string[] /** Cột chỉ dùng để xếp, không gửi đi. */;
    them?: string;
    noi: string;
    nhom: string;
    xep: string;
    trang: string;
    chiHang?: boolean;
  },
): Promise<{ dong: T[]; tong_so: number; tong: SoBan; thu_khac: number }> {
  const DK = o.chiHang ? 'where v.hang_hoa_id is not null' : '';
  const cot = (het: string) => `sum(v.so_luong) as so_luong, ${soBan(het)}`;
  const TEN = o.cot.map((c) => `z.${c.split(' as ').pop()!.split('.').pop()!}`).join(', ');
  const [r] = await t.q<{ dong: T[]; tong_so: number; tong: SoBan; thu_khac: number }>(
    `with v as materialized (select ${COT_BAN} from v_ban_hang v ${loc.sql}),
        t as materialized (select ${[...o.cot, ...(o.them ? [o.them] : [])].join(', ')}, ${cot(o.hetDong ?? o.het)} from v ${o.noi} ${DK} group by ${o.nhom})
      select (select count(*)::int from t) as tong_so,
        (select coalesce(json_agg(y), '[]') from (select ${TEN}, ${SO_BAN} from t z ${o.xep} ${o.trang}) y) as dong,
        (select row_to_json(y) from (select ${SO_BAN} from (select ${cot(o.het)} from v ${DK}) z) y) as tong,
        (select coalesce(sum(v.doanh_thu),0)::bigint from v where v.hang_hoa_id is null) as thu_khac`,
    loc.ts,
  );
  return r!;
}

/**
 * Bảng theo hàng từ bảng tạm `t` (id là mã hàng): một trang dòng, dòng tổng và số dòng, chỉ đọc sổ một lượt.
 * `so` là các cột số lẻ, đi bằng chữ để không mất số; `tien` là các cột tiền chẵn. `duoi` là phần xếp và chia trang.
 */
export async function bangHang<T>(t: Pick<Tx, 'q'>, nen: string, ts: unknown[], o: { so: string[]; tien?: string[]; duoi: string }) {
  const tien = o.tien ?? [];
  const TUNG = [...o.so.map((k) => `t.${k}::text as ${k}`), ...tien.map((k) => `t.${k}`)].join(', ');
  const CONG = [...o.so.map((k) => `coalesce(sum(t.${k}),0)::text as ${k}`), ...tien.map((k) => `coalesce(sum(t.${k}),0)::bigint as ${k}`)].join(
    ', ',
  );
  const [r] = await t.q<{ dong: T[]; tong: Record<string, string | number>; tong_so: number }>(
    `${nen} select (select count(*)::int from t) as tong_so, (select row_to_json(y) from (select ${CONG} from t) y) as tong,
        (select coalesce(json_agg(y), '[]') from (select t.id, ${TUNG}, g.ma, g.ten, d.ten as don_vi
          from t join hang_hoa g on g.id = t.id join don_vi_tinh d on d.hang_hoa_id = g.id and d.la_goc ${o.duoi}) y) as dong`,
    ts,
  );
  return r!;
}

/**
 * Một phiếu `c` tính vào kỳ mấy lần, cùng luật với v_ban_hang: lập trong kỳ là 1, bị hủy trong kỳ là trừ 1.
 * Nên phiếu vừa lập vừa hủy trong kỳ là 0, phiếu của kỳ trước bị hủy trong kỳ này là -1.
 */
export const phanKy = (tu: string, den: string) =>
  `((c.thoi_gian >= ${tu} and c.thoi_gian < ${den})::int - (c.trang_thai = 'huy' and c.huy_luc >= ${tu} and c.huy_luc < ${den})::int)`;
export const trongKy = (tu: string, den: string) =>
  `((c.thoi_gian >= ${tu} and c.thoi_gian < ${den}) or (c.trang_thai = 'huy' and c.huy_luc >= ${tu} and c.huy_luc < ${den}))`;

// ---------------------------------------------------------------- ô lọc

const zId = z.uuid();
const chu = z.string().trim().max(300);
export const zLoc = z
  .object({
    q: chu,
    nhom: zId,
    /** Đúng một nhóm, không kể nhóm con; `trong` là hàng chưa có nhóm. Dùng khi mở từ một dòng của bảng chia theo nhóm. */
    nhom_dung: z.union([zId, z.literal('trong')]),
    /** Đúng một mặt hàng. Đi cùng `gop` thì kể cả các hàng khác của mẫu đó. */
    hang: zId,
    loai_hang: z.enum(['hang', 'dich_vu', 'combo']),
    thuong_hieu: chu,
    thuoc_tinh: chu,
    gia_tri: chu,
    /** Gộp các hàng khác màu, cỡ của cùng một mẫu thành một dòng. */
    gop: z.literal('1'),
    /** Mã bảng giá, `chung` là bán theo giá chung, `khong_ro` là phiếu trả không có hóa đơn gốc. */
    bang_gia: z.union([zId, z.enum(['chung', 'khong_ro'])]),
    kieu_ban: z.enum(['tai_quay', 'giao_hang', 'khong_ro']),
    /** `:trong` là chưa ghi kênh. */
    kenh: z.string().trim().max(40),
    phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']),
    nguoi_ban: zId,
    nguoi_tao: zId,
    /** Mã hồ sơ của khách hay nhà cung cấp, tùy báo cáo. `le` là phiếu không ghi ai. */
    khach: z.union([zId, z.literal('le')]),
    nhom_dt: chu,
    q_dt: chu,
  })
  .partial();
export type LocBaoCao = z.infer<typeof zLoc>;

/** Chỗ gom điều kiện, dùng ? cho tham số. */
interface BoGom {
  them(sql: string, ...v: unknown[]): unknown;
}

/** Điều kiện trên hàng hóa `h`. `tim` là các từ của ô tìm, đã bỏ dấu. */
export function locHang(l: BoGom, b: LocBaoCao, tim: string[]) {
  if (b.nhom) l.them(`h.nhom_id in ${CAY_NHOM}`, b.nhom);
  if (b.nhom_dung === 'trong') l.them('h.nhom_id is null');
  else if (b.nhom_dung) l.them('h.nhom_id = ?', b.nhom_dung);
  if (b.hang && b.gop) l.them('h.id = ? or h.cung_loai = ?', b.hang, b.hang);
  else if (b.hang) l.them('h.id = ?', b.hang);
  if (b.loai_hang) l.them('h.loai = ?', b.loai_hang);
  if (b.thuong_hieu) l.them('h.thuong_hieu = ?', b.thuong_hieu);
  if (b.thuoc_tinh)
    l.them('h.thuoc_tinh @> ?::jsonb', JSON.stringify([b.gia_tri ? { ten: b.thuoc_tinh, gia_tri: b.gia_tri } : { ten: b.thuoc_tinh }]));
  if (tim.length) l.them('h.ten_tim like all (?::text[])', tim);
}
/** Điều kiện trên khách, nhà cung cấp `d`. Khách thuộc nhóm phụ cũng tính là trong nhóm. */
export function locDoiTac(l: BoGom, b: LocBaoCao, tim: string[]) {
  if (b.khach === 'le') l.them('false');
  else if (b.khach) l.them('d.id = ?', b.khach);
  if (b.nhom_dt) l.them('d.nhom = ? or ? = any(d.nhom_phu)', b.nhom_dt, b.nhom_dt);
  if (tim.length) l.them('d.ten_tim like all (?::text[])', tim);
}
/** Dòng của bảng hàng: chính nó, hoặc hàng đầu của mẫu khi gộp hàng cùng loại. Nối `g` sau `h`. */
export const NOI_GOP = (b: LocBaoCao) => `join hang_hoa g on g.id = ${b.gop ? 'coalesce(h.cung_loai, h.id)' : 'h.id'}`;

/** Nối dòng bán `v` tới dòng của bảng hàng `g`. Không gộp thì nối một lần cho nhanh. */
export const NOI_HANG_BAN = (b: LocBaoCao) =>
  b.gop ? `join hang_hoa h on h.id = v.hang_hoa_id ${NOI_GOP(b)}` : 'join hang_hoa g on g.id = v.hang_hoa_id';

/** Gom điều kiện thành một truy vấn con lấy mã. Không có ô lọc nào thì trả về null; `luon` là điều kiện đi kèm khi có lọc. */
function maCua(bang: string, gom: (l: BoGom) => void, luon: string[] = []): { sql: string; ts: unknown[] } | null {
  const dk: string[] = [];
  const ts: unknown[] = [];
  gom({ them: (sql, ...v) => (dk.push(`(${sql})`), ts.push(...v)) });
  return dk.length ? { sql: `(select ${bang} where ${[...luon, ...dk].join(' and ')})`, ts } : null;
}
/** Chỉ lấy dòng có `cot` là hàng qua được ô lọc hàng. */
export function locTheoHang(l: BoGom, cot: string, b: LocBaoCao, tim: string[]) {
  const m = maCua('h.id from hang_hoa h', (o) => locHang(o, b, tim));
  if (m) l.them(`${cot} in ${m.sql}`, ...m.ts);
}
export function locTheoDoiTac(l: BoGom, cot: string, b: LocBaoCao, tim: string[]) {
  if (b.khach === 'le') return void l.them(`${cot} is null`);
  const m = maCua('d.id from doi_tac d', (o) => locDoiTac(o, b, tim));
  if (m) l.them(`${cot} in ${m.sql}`, ...m.ts);
}
/** Chỉ lấy phiếu có bán, có nhập ít nhất một món hàng qua được ô lọc hàng. */
export function locPhieuCoHang(l: BoGom, cot: string, b: LocBaoCao, tim: string[]) {
  const m = maCua('y.chung_tu_id from chung_tu_dong y join hang_hoa h on h.id = y.hang_hoa_id', (o) => locHang(o, b, tim));
  if (m) l.them(`${cot} in ${m.sql}`, ...m.ts);
}
/**
 * Phần của riêng những món qua được ô lọc hàng trong phiếu `c`: `sl` theo đơn vị gốc, `tien` đã trừ phần giảm chung chia cho từng món,
 * cùng cách tính với báo cáo theo hàng. Không lọc hàng thì trả về null, vì khi đó số của cả phiếu đã là số cần xem.
 */
export const phanRieng = (b: LocBaoCao, tim: string[]) =>
  maCua(
    `coalesce(sum(y.so_luong * y.quy_doi),0) as sl, coalesce(sum(y.thanh_tien - y.giam_phan_bo),0)::bigint as tien
       from chung_tu_dong y join hang_hoa h on h.id = y.hang_hoa_id`,
    (o) => locHang(o, b, tim),
    ['y.chung_tu_id = c.id'],
  );
/**
 * Bảng giá và phương thức bán của phiếu trả là của hóa đơn gốc, cũng như kênh bán. Trả nhanh không có hóa đơn gốc thì không xác định.
 * `w` là hóa đơn đó. Hóa đơn giao từ đơn đặt có goc_id trỏ về đơn, nên chỉ phiếu trả mới đi theo goc_id.
 */
export function locTheoHoaDon(l: BoGom, cot: string, b: LocBaoCao) {
  const giao = 'exists (select 1 from giao_hang z where z.chung_tu_id = w.id)';
  const m = maCua(
    `c.id from chung_tu c left join chung_tu w on w.id = case c.loai when 'HD' then c.id else c.goc_id end`,
    (o) => {
      if (b.bang_gia === 'khong_ro' || b.kieu_ban === 'khong_ro') o.them('w.id is null');
      if (b.bang_gia === 'chung') o.them('w.id is not null and w.bang_gia_id is null');
      else if (b.bang_gia && b.bang_gia !== 'khong_ro') o.them('w.bang_gia_id = ?', b.bang_gia);
      if (b.kieu_ban === 'giao_hang') o.them(giao);
      if (b.kieu_ban === 'tai_quay') o.them(`w.id is not null and not ${giao}`);
    },
    [`c.loai in ('HD','TH')`],
  );
  if (m) l.them(`${cot} in ${m.sql}`, ...m.ts);
}
/** Phiếu có thu, chi bằng phương thức này lúc lập, cùng luật với ô lọc ở danh sách hóa đơn. */
export const CO_PHUONG_THUC = (cot: string) =>
  `exists (select 1 from phieu_quy p where p.chung_tu_id = ${cot} and p.phuong_thuc = ? and p.dao_cua_id is null)`;

/** Mọi ô lọc của báo cáo bán hàng, trên một dòng `v` của v_ban_hang. */
export function locBan(l: BoGom, b: LocBaoCao, tim: { hang: string[]; doiTac: string[] }) {
  if (b.nguoi_ban) l.them('v.nguoi_ban_id = ?', b.nguoi_ban);
  if (b.nguoi_tao) l.them('v.nguoi_tao_id = ?', b.nguoi_tao);
  if (b.kenh) l.them('v.kenh = ?', b.kenh === ':trong' ? '' : b.kenh);
  if (b.phuong_thuc) l.them(CO_PHUONG_THUC('v.chung_tu_id'), b.phuong_thuc);
  locTheoHoaDon(l, 'v.chung_tu_id', b);
  locTheoHang(l, 'v.hang_hoa_id', b, tim.hang);
  locTheoDoiTac(l, 'v.doi_tac_id', b, tim.doiTac);
}

// ---------------------------------------------------------------- kết quả kinh doanh

const ky = (cot: string) => `${cot} >= ${dauNgay(2)} and ${cot} < ${hetNgay(3)}`;
/** Tiền thu của một phiếu quỹ. Phiếu đảo ghi ngược chiều, nên trừ vào đúng phía của phiếu gốc. */
const THU = `case when p.chieu='thu' and p.dao_cua_id is null then p.so_tien when p.chieu='chi' and p.dao_cua_id is not null then -p.so_tien end`;

/** Tiền sửa chữa: phần đã thu và phần khách lấy máy mà còn nợ. Phần nợ tính vào kỳ trả máy, vì lúc thu nợ về sau chỉ là đòi lại số này. */
export async function tienSua(t: Tx, cn: string, tu: string, den: string) {
  const [r] = await t.q<{ n: number }>(
    `select ((select coalesce(sum(${THU}),0) from phieu_quy p where p.chi_nhanh_id = $1 and p.hach_toan and p.loai = 'sua_chua' and ${ky('p.thoi_gian')})
        + (select coalesce(sum(s.so_tien),0) from so_no s join doi_tac d on d.id = s.doi_tac_id where d.chi_nhanh_id = $1 and s.loai = 'sua_chua' and ${ky('s.thoi_gian')}))::bigint as n`,
    [cn, tu, den],
  );
  return r!.n;
}
/** Tiền mua dịch vụ có tính vào chi phí. */
export async function tienDichVu(t: Tx, cn: string, tu: string, den: string) {
  const [r] = await t.q<{ n: number }>(
    `select coalesce(sum(v.tien),0)::bigint as n from ${CHI_PHI_DV} v where v.chi_nhanh_id = $1 and ${ky('v.luc')}`,
    [cn, tu, den],
  );
  return r!.n;
}

/** Kết quả kinh doanh của chi nhánh đang làm, tính cả hai ngày đầu cuối. */
export async function ketQuaKinhDoanh(t: Tx, cn: string, tu: string, den: string): Promise<SoTaiChinh> {
  const ts = [cn, tu, den];
  const mot = async <T>(sql: string) => (await t.q<T>(sql, ts))[0]!;
  const b = themLai(await mot<SoBan>(`select ${soBan(hetNgay(3))} from v_ban_hang v where v.chi_nhanh_id = $1 and ${ky('v.luc')}`));
  const phi = await mot<{ n: number }>(
    `select coalesce(sum(s.so_tien),0)::bigint as n from so_no s join doi_tac d on d.id = s.doi_tac_id where d.chi_nhanh_id = $1 and s.loai = 'phi_giao' and ${ky('s.thoi_gian')}`,
  );
  const kho = await mot<{ huy: string; noi_bo: string; kiem: string }>(
    `select ${[`c.loai = 'XH' and c.loai_xuat <> 'noi_bo'`, `c.loai = 'XH' and c.loai_xuat = 'noi_bo'`, `c.loai = 'KK'`].map((dk, i) => `coalesce(-sum(k.gia_tri) filter (where ${dk}), 0) as ${['huy', 'noi_bo', 'kiem'][i]}`).join(', ')}
      from the_kho k join chung_tu c on c.id = k.chung_tu_id where k.chi_nhanh_id = $1 and c.loai in ('XH','KK') and ${ky('k.thoi_gian')}`,
  );
  // Bán lúc kho âm rồi nhập bù với giá khác: sổ kho ghi phần chênh, và phần đó là chi phí của kỳ.
  const chenh = await mot<{ n: string }>(
    `select -coalesce(sum(k.dieu_chinh), 0) as n from the_kho k where k.chi_nhanh_id = $1 and ${ky('k.thoi_gian')}`,
  );
  const q = await mot<{ thu: number; chi: number }>(
    `select coalesce(sum(${THU}) filter (where p.loai <> 'sua_chua'),0)::bigint as thu,
        coalesce(sum(case when p.chieu='chi' and p.dao_cua_id is null then p.so_tien when p.chieu='thu' and p.dao_cua_id is not null then -p.so_tien end),0)::bigint as chi
      from phieu_quy p where p.chi_nhanh_id = $1 and p.hach_toan and ${ky('p.thoi_gian')}`,
  );
  const ck = await mot<{ cho_khach: number; duoc_huong: number }>(
    `select coalesce(-sum(s.so_tien) filter (where d.loai='khach'),0)::bigint as cho_khach, coalesce(-sum(s.so_tien) filter (where d.loai='ncc'),0)::bigint as duoc_huong
      from so_no s join doi_tac d on d.id = s.doi_tac_id where d.chi_nhanh_id = $1 and s.loai = 'chiet_khau' and ${ky('s.thoi_gian')}`,
  );
  const noiBo = veDong(kho.noi_bo);
  const r = {
    doanh_thu: b.doanh_thu,
    tien_ban: b.tien_ban,
    tien_tra: b.tien_tra,
    gia_von: b.gia_von,
    lai_gop: b.loi_nhuan,
    // Làm tròn riêng hủy và dùng nội bộ rồi mới cộng, để mỗi dòng đúng bằng tổng các phiếu của nó.
    xuat_huy: veDong(kho.huy) + noiBo,
    // Nằm trong số xuất hủy ở trên, tách ra chỉ để hiện riêng.
    xuat_noi_bo: noiBo,
    lech_kiem_kho: veDong(kho.kiem),
    chenh_gia_von: veDong(chenh.n),
    chiet_khau_cho_khach: ck.cho_khach,
    phi_giao: phi.n,
    chi_phi: q.chi,
    mua_dich_vu: await tienDichVu(t, cn, tu, den),
    tien_sua: await tienSua(t, cn, tu, den),
    thu_khac: q.thu,
    chiet_khau_duoc_huong: ck.duoc_huong,
  };
  return {
    ...r,
    loi_nhuan:
      r.lai_gop -
      r.xuat_huy -
      r.lech_kiem_kho -
      r.chenh_gia_von -
      r.chiet_khau_cho_khach -
      r.phi_giao -
      r.chi_phi -
      r.mua_dich_vu +
      r.tien_sua +
      r.thu_khac +
      r.chiet_khau_duoc_huong,
  };
}

const ISO = (d: Date) => d.toISOString().slice(0, 10);
const THANG_MOI_KY = { thang: 1, quy: 3, nam: 12 } as const;
export type KieuKy = keyof typeof THANG_MOI_KY;
/** `so` tháng, quý hoặc năm liền nhau, kỳ cuối cùng chứa ngày `den`. Mỗi kỳ là trọn lịch. */
export function cacKy(kieu: KieuKy, den: string, so: number) {
  const n = THANG_MOI_KY[kieu];
  const [nam, thang] = den.split('-').map(Number) as [number, number];
  // Đếm tháng từ năm 0, để lùi qua đầu năm không phải tính riêng.
  const cuoi = Math.floor((nam * 12 + thang - 1) / n);
  return Array.from({ length: so }, (_, i) => cuoi - so + 1 + i)
    .filter((k) => k * n >= 12)
    .map((k) => {
      const [y, m] = [Math.floor((k * n) / 12), (k * n) % 12];
      const ngay = (d: number, them: number) => {
        const x = new Date(0);
        x.setUTCFullYear(y, m + them, d);
        return ISO(x);
      };
      const ten = kieu === 'thang' ? `${String(m + 1).padStart(2, '0')}/${y}` : kieu === 'quy' ? `Quý ${m / 3 + 1}/${y}` : `Năm ${y}`;
      return { ten, tu: ngay(1, 0), den: ngay(0, n) };
    });
}
