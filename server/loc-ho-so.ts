// Bộ lọc và cột tính của danh sách khách, nhà cung cấp. Nhóm theo điều kiện lưu đúng bộ lọc này rồi đem đếm lại.
import { z } from 'zod';
import type { DieuKienKhach, HoSoBenKia } from '../shared/kieu.ts';
import type { Tx } from './db.ts';
import { Loi } from './loi.ts';
import { co, type NguCanh } from './ngu-canh.ts';

const VN = `at time zone 'Asia/Ho_Chi_Minh'`;
const NAY = `(now() ${VN})::date`;

const tien = z.coerce.number().int().min(-1e12).max(1e12).optional();
const soNgay = z.coerce.number().int().min(0).max(36500).optional();
const nNgay = z.coerce.number().int().min(1, 'Số ngày phải từ 1 trở lên').max(3650).optional();
const ngay = z.iso.date().optional();
export const zDieuKien = z.strictObject({
  nhom: z.string().trim().max(300).optional(),
  no_tu: tien,
  no_den: tien,
  ngay_no_tu: soNgay,
  ngay_no_den: soNgay,
  mua_tu: tien,
  mua_den: tien,
  mua_tu_ngay: ngay,
  mua_den_ngay: ngay,
  tao_tu: ngay,
  tao_den: ngay,
  gd_tu: ngay,
  gd_den: ngay,
  nguoi_tao: z.uuid().optional(),
  phu_trach: z.uuid().optional(),
  loai_khach: z.enum(['ca_nhan', 'cong_ty']).optional(),
  gioi_tinh: z.enum(['nam', 'nu', 'chua']).optional(),
  sinh_nhat: z.enum(['hom_nay', 'bay_ngay', 'thang', 'thang_sau']).optional(),
  khu_vuc: z.string().trim().max(100).optional(),
  mua_trong_ngay: nNgay,
  vang_ngay: nNgay,
  moi_trong_ngay: nNgay,
  zalo: z.enum(['co', 'khong']).optional(),
}) satisfies z.ZodType<DieuKienKhach>;

/** Bốn nhóm có sẵn, dùng được ngay khi chưa tạo nhóm nào. */
export const MAU_DIEU_KIEN: { id: string; ten: string; dieu_kien: DieuKienKhach; ghi_chu: string }[] = [
  { id: 'mua-gan-day', ten: 'Mua gần đây', dieu_kien: { mua_trong_ngay: 30 }, ghi_chu: 'Có mua hàng trong 30 ngày qua' },
  { id: 'lau-chua-quay-lai', ten: 'Lâu chưa quay lại', dieu_kien: { vang_ngay: 90 }, ghi_chu: 'Từng mua, nhưng 90 ngày qua không mua lần nào' },
  { id: 'khach-moi', ten: 'Khách mới', dieu_kien: { moi_trong_ngay: 30 }, ghi_chu: 'Mới thêm vào danh sách trong 30 ngày qua' },
  { id: 'sinh-nhat-thang-nay', ten: 'Sinh nhật tháng này', dieu_kien: { sinh_nhat: 'thang' }, ghi_chu: 'Có ghi ngày sinh trong tháng này' },
];

/**
 * Từng lần mua còn nằm trong số đang nợ của đối tác `d`: số đang nợ coi là của những lần mua sau cùng.
 * `truoc` là tổng những lần mua sau nó, nên phần còn nợ của lần đó là least(so_tien, d.no - truoc).
 */
const LAN_NO = `(select n.thoi_gian, n.so_tien, sum(n.so_tien) over (order by n.stt desc) - n.so_tien as truoc from so_no n where n.doi_tac_id = d.id and n.so_tien > 0 and d.no > 0)`;
const TUOI_NO = `(${NAY} - (s.thoi_gian ${VN})::date)`;

/** Khách có khoản nợ cũ hơn `ngay` ngày: nợ lâu nhất mấy ngày và tổng phần đã quá hạn. Không có thì `ngay` là 0. */
export async function noQuaHan(t: Tx, x: NguCanh, id: string, ngay: number): Promise<{ ngay: number; tien: number } | null> {
  const [r] = await t.q<{ ngay: number; tien: number }>(
    `select coalesce(max(${TUOI_NO}), 0)::int as ngay, coalesce(sum(least(s.so_tien, d.no - s.truoc)), 0)::bigint as tien
       from doi_tac d left join lateral ${LAN_NO} s on s.truoc < d.no and ${TUOI_NO} > $3 where d.id = $1 and d.chi_nhanh_id = $2 and d.loai = 'khach' group by d.id`,
    [id, x.cn, ngay],
  );
  return r ?? null;
}

const phieu = (loai: string, them = '') => `from chung_tu c where c.doi_tac_id = d.id and c.loai in (${loai}) and c.trang_thai = 'hoan_thanh'${them}`;
/** Phiếu bán (với nhà cung cấp là phiếu nhập) và phiếu trả của từng loại đối tác. */
const BAN: Record<string, [string, string]> = { khach: ['HD', 'TH'], ncc: ['PN', 'TN'], giao_hang: ['PN', 'TN'] };
/** Các cột tính của một dòng doi_tac tên là `d`. */
export const cotTinh = (loai: string) => {
  const [ban, tra] = BAN[loai]!;
  return {
    tong_ban: `(select coalesce(sum(c.tong), 0)::bigint ${phieu(`'${ban}'`)})`,
    tong_mua: `(select coalesce(sum(case when c.loai = '${ban}' then c.tong else -c.tong end), 0)::bigint ${phieu(`'${ban}','${tra}'`)})`,
    gd_cuoi: `(select max(c.thoi_gian) ${phieu(loai === 'khach' ? `'HD','TH'` : `'PN','TN','DV'`)})`,
    // Cùng cách tính với phần công nợ của trang Phân tích: số đang nợ coi là của những lần mua sau cùng, tuổi nợ là tuổi của lần cũ nhất trong số đó.
    so_ngay_no: `(select max(${TUOI_NO}) from ${LAN_NO} s where s.truoc < d.no)`,
  };
};

interface BoGom {
  /** Thêm một điều kiện, dùng ? cho tham số. */
  them(sql: string, ...v: unknown[]): unknown;
}
const SINH_NHAT: Record<string, string> = {
  hom_nay: `to_char(d.ngay_sinh, 'MM-DD') = to_char(${NAY}, 'MM-DD')`,
  bay_ngay: `to_char(d.ngay_sinh, 'MM-DD') in (select to_char(${NAY} + i, 'MM-DD') from generate_series(0, 6) i)`,
  thang: `extract(month from d.ngay_sinh) = extract(month from ${NAY})`,
  thang_sau: `extract(month from d.ngay_sinh) = extract(month from ${NAY} + interval '1 month')`,
};
/** Đầu ngày thứ N tính ngược từ hôm nay, hôm nay là ngày thứ nhất. */
const TU_N_NGAY = `(${NAY} - ?::int + 1)::timestamp ${VN}`;

/** Phiếu bán trong khoảng ngày đang lọc; `null` khi không lọc theo ngày. */
export function banTrongKy(loai: string, dk: DieuKienKhach): { sql: string; ts: string[] } | null {
  const dieu: string[] = [];
  const ts: string[] = [];
  if (dk.mua_tu_ngay) dieu.push(` and c.thoi_gian >= (?::date)::timestamp ${VN}`), ts.push(dk.mua_tu_ngay);
  if (dk.mua_den_ngay) dieu.push(` and c.thoi_gian < (?::date + 1)::timestamp ${VN}`), ts.push(dk.mua_den_ngay);
  return ts.length ? { sql: `(select coalesce(sum(c.tong), 0)::bigint ${phieu(`'${BAN[loai]![0]}'`, dieu.join(''))})`, ts } : null;
}

function locMua(l: BoGom, loai: string, dk: DieuKienKhach) {
  const cot = cotTinh(loai);
  const ky = banTrongKy(loai, dk);
  const so = ky ?? { sql: cot.tong_ban, ts: [] };
  if (dk.mua_tu !== undefined) l.them(`${so.sql} >= ?`, ...so.ts, dk.mua_tu);
  if (dk.mua_den !== undefined) l.them(`${so.sql} <= ?`, ...so.ts, dk.mua_den);
  // Chỉ chọn khoảng ngày mà không ghi số tiền: lấy người có mua trong khoảng đó.
  if (ky && dk.mua_tu === undefined && dk.mua_den === undefined) l.them(`${ky.sql} > 0`, ...ky.ts);
  const ban = `'${BAN[loai]![0]}'`;
  if (dk.mua_trong_ngay) l.them(`exists (select 1 ${phieu(ban, ` and c.thoi_gian >= ${TU_N_NGAY}`)})`, dk.mua_trong_ngay);
  if (dk.vang_ngay)
    l.them(`exists (select 1 ${phieu(ban)}) and not exists (select 1 ${phieu(ban, ` and c.thoi_gian >= ${TU_N_NGAY}`)})`, dk.vang_ngay);
  if (dk.gd_tu) l.them(`(${cot.gd_cuoi} ${VN})::date >= ?::date`, dk.gd_tu);
  if (dk.gd_den) l.them(`(${cot.gd_cuoi} ${VN})::date <= ?::date`, dk.gd_den);
}

function locNo(l: BoGom, loai: string, dk: DieuKienKhach) {
  if (dk.no_tu !== undefined) l.them('d.no >= ?', dk.no_tu);
  if (dk.no_den !== undefined) l.them('d.no <= ?', dk.no_den);
  const { so_ngay_no } = cotTinh(loai);
  if (dk.ngay_no_tu !== undefined) l.them(`d.no > 0 and ${so_ngay_no} >= ?`, dk.ngay_no_tu);
  if (dk.ngay_no_den !== undefined) l.them(`d.no > 0 and ${so_ngay_no} <= ?`, dk.ngay_no_den);
}

/** `duocXem`: người này được xem đủ hồ sơ. Không được thì cũng không cho lọc, vì lọc ra ai là biết ô đó của người ấy. */
export function locHoSo(l: BoGom, loai: string, dk: DieuKienKhach, duocXem: boolean) {
  if (!duocXem && (dk.sinh_nhat || dk.gioi_tinh || dk.khu_vuc || dk.zalo))
    throw new Loi(403, 'Bạn không có quyền lọc theo thông tin cá nhân của khách');
  if (dk.nhom) l.them('d.nhom = ? or ? = any(d.nhom_phu)', dk.nhom, dk.nhom);
  locNo(l, loai, dk);
  locMua(l, loai, dk);
  if (dk.tao_tu) l.them(`d.tao_luc >= (?::date)::timestamp ${VN}`, dk.tao_tu);
  if (dk.tao_den) l.them(`d.tao_luc < (?::date + 1)::timestamp ${VN}`, dk.tao_den);
  if (dk.moi_trong_ngay) l.them(`d.tao_luc >= ${TU_N_NGAY}`, dk.moi_trong_ngay);
  if (dk.nguoi_tao) l.them('d.nguoi_tao_id = ?', dk.nguoi_tao);
  if (dk.phu_trach) l.them('d.phu_trach_id = ?', dk.phu_trach);
  if (dk.loai_khach) l.them('d.loai_khach = ?', dk.loai_khach);
  if (dk.gioi_tinh) l.them('d.gioi_tinh = ?', dk.gioi_tinh === 'chua' ? '' : dk.gioi_tinh);
  if (dk.sinh_nhat) l.them(SINH_NHAT[dk.sinh_nhat]!);
  if (dk.khu_vuc) l.them('lower(d.khu_vuc) = lower(?)', dk.khu_vuc);
  if (dk.zalo) l.them(`exists (select 1 from zalo_khach z where z.doi_tac_id = d.id and z.dong_y) = (? = 'co')`, dk.zalo);
}

export interface OTinh {
  id: string;
  tong_ban: number;
  tong_mua: number;
  gd_cuoi: Date | null;
  so_ngay_no: number | null;
  nguoi_tao: string | null;
  phu_trach: string | null;
  cung_la: HoSoBenKia | null;
  ban_ky?: number;
}
/** Các ô tính chỉ làm cho những dòng đang xem, không làm cho cả danh sách. */
export async function oTinh(t: Tx, x: NguCanh, loai: string, ids: string[], dk: DieuKienKhach): Promise<Map<string, OTinh>> {
  if (!ids.length) return new Map();
  const cot = cotTinh(loai);
  const ky = banTrongKy(loai, dk);
  let n = 1;
  const benKia = loai === 'khach' ? 'k.id = d.cung_la_id' : 'k.cung_la_id = d.id';
  const xemKia = loai === 'khach' ? co(x, 'ncc.sua') : co(x, 'khach.no') || co(x, 'khach.sua');
  const r = await t.q<OTinh>(
    `select d.id, ${Object.entries(cot)
      .map(([ten, sql]) => `${sql} as ${ten}`)
      .join(', ')}${ky ? `, ${ky.sql.replace(/\?/g, () => `$${++n}`)} as ban_ky` : ''}, nt.ten as nguoi_tao, pt.ten as phu_trach,
        ${xemKia ? `(select json_build_object('id', k.id, 'ma', k.ma, 'ten', k.ten, 'no', k.no) from doi_tac k where ${benKia})` : 'null'} as cung_la
       from doi_tac d left join nguoi_dung nt on nt.id = d.nguoi_tao_id left join nguoi_dung pt on pt.id = d.phu_trach_id where d.id = any($1::uuid[])`,
    [ids, ...(ky?.ts ?? [])],
  );
  return new Map(r.map((d) => [d.id, d]));
}
