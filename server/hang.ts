// Phần dùng chung quanh hàng hóa: cây nhóm hàng, số khách đặt, đặt nhà cung cấp, sức bán, giá nhập cuối, và luật hàng nào được bán ở đâu.
import { ghiThapPhan, nghin } from '../shared/tinh.ts';
import type { Tx } from './db.ts';
import { vuong } from './loi.ts';
import { co, type NguCanh } from './ngu-canh.ts';
import { gonSo } from './so-cai.ts';

/** Nhóm này và mọi nhóm con, cháu của nó. Dùng trong `cot in ${CAY_NHOM}`, dấu ? là mã nhóm. */
export const CAY_NHOM =
  '(with recursive cay as (select id from nhom_hang where id = ? union select n.id from nhom_hang n join cay on n.cha_id = cay.id) select id from cay)';
/** Nhóm hàng có nhiều nhất từng này cấp. */
export const CAP_NHOM = 3;

/** Còn phải giao cho khách (khach) và còn chờ nhà cung cấp giao (ncc) của từng hàng ở chi nhánh $1, theo đơn vị cơ bản. */
export const DON_MO = `(select d.hang_hoa_id, sum((d.so_luong - d.so_da_tra) * d.quy_doi) filter (where c.loai = 'DH') as khach, sum((d.so_luong - d.so_da_tra) * d.quy_doi) filter (where c.loai = 'DN') as ncc
   from chung_tu c join chung_tu_dong d on d.chung_tu_id = c.id where c.loai in ('DH','DN') and c.trang_thai in ('cho','mot_phan') and c.chi_nhanh_id = $1 group by 1)`;
/** Hai cột đi kèm khi câu lệnh có `left join ${DON_MO} o`. */
export const COT_DAT = 'round(coalesce(o.khach, 0), 3) as dat_khach, round(coalesce(o.ncc, 0), 3) as dat_ncc';

/** Số bán ra 30 ngày qua của từng hàng ở chi nhánh $1, đã trừ hàng trả và phiếu hủy. Cùng cách tính với trang Phân tích. */
export const BAN_30 = `(select k.hang_hoa_id, greatest(-sum(k.so_luong), 0) as sl from the_kho k left join chung_tu c on c.id = k.chung_tu_id
   where k.chi_nhanh_id = $1 and k.thoi_gian >= now() - interval '30 days' and (k.loai in ('ban','tra_hang') or (k.loai = 'huy' and c.loai in ('HD','TH'))) group by 1)`;
/** Tồn còn bán được khoảng mấy ngày. Không bán gì trong 30 ngày thì để trống. */
export const CON_NGAY = `case when h.loai = 'hang' and b30.sl > 0 then least(floor(greatest(coalesce(k.so_luong, 0), 0) * 30 / b30.sl), 99999)::int end`;

/** Giá một đơn vị cơ bản ở lần nhập gần nhất còn hiệu lực tại chi nhánh $1, sau mọi khoản giảm. `hang` là cột mã hàng. */
export const giaNhapCuoi = (hang: string) =>
  `(select round(sum(d.thanh_tien - d.giam_phan_bo)::numeric / nullif(sum(d.so_luong * d.quy_doi), 0), 4) from chung_tu_dong d where d.hang_hoa_id = ${hang} and d.chung_tu_id = (
     select k.chung_tu_id from the_kho k join chung_tu c on c.id = k.chung_tu_id where k.chi_nhanh_id = $1 and k.hang_hoa_id = ${hang} and k.loai = 'nhap' and c.loai = 'PN' and c.trang_thai = 'hoan_thanh' order by k.stt desc limit 1))`;

/** Hai câu dưới cần `h` là hàng, `k` là tồn của hàng ở chi nhánh $1. */
// Combo không có tồn riêng: bán được bao nhiêu tùy thành phần ít nhất; giá vốn là tổng các thành phần.
export const TON = `case when h.loai = 'combo' then coalesce((select greatest(min(floor(coalesce(q.so_luong, 0) / p.so_luong)), 0) from thanh_phan p join hang_hoa m on m.id = p.thanh_phan_id and m.loai = 'hang' left join ton_kho q on q.hang_hoa_id = p.thanh_phan_id and q.chi_nhanh_id = $1 where p.hang_hoa_id = h.id), 0) else coalesce(k.so_luong, 0) end`;
export const VON = `case when h.loai = 'combo' then coalesce((select sum(p.so_luong * coalesce(q.gia_von, 0)) from thanh_phan p left join ton_kho q on q.hang_hoa_id = p.thanh_phan_id and q.chi_nhanh_id = $1 where p.hang_hoa_id = h.id), 0) else coalesce(k.gia_von, 0) end`;

/** Cân nặng một đơn vị cơ bản, gam. Combo chưa ghi cân nặng thì cộng từ thành phần. */
export const NANG = `case when h.loai = 'combo' and h.trong_luong = 0 then coalesce((select sum(p.so_luong * m.trong_luong) from thanh_phan p join hang_hoa m on m.id = p.thanh_phan_id where p.hang_hoa_id = h.id), 0) else h.trong_luong end`;

/** Đơn vị này bán lẻ được ở quầy của chi nhánh $1. */
export const BAN_DUOC = '(h.ban_truc_tiep and d.ban_truc_tiep and (h.chi_nhanh_ids is null or $1 = any(h.chi_nhanh_ids)))';

/** Bỏ các cột giá vốn với người không được xem. */
export const anVon = <T extends object>(c: NguCanh, r: T): T => {
  if (co(c, 'gia_von.xem')) return r;
  const { gia_von: _v, gia_tri: _t, gia_nhap_cuoi: _n, ...con } = r as T & { gia_von?: unknown; gia_tri?: unknown; gia_nhap_cuoi?: unknown };
  return con as T;
};

/** Các món trong danh sách không được bán ở quầy này, kèm lý do. */
export async function khongBanDuoc(t: Tx, cn: string, donVi: Iterable<string>): Promise<string[]> {
  const r = await t.q<{ ten: string; don_vi: string; hang: boolean; dv: boolean }>(
    `select h.ten, d.ten as don_vi, h.ban_truc_tiep as hang, d.ban_truc_tiep as dv from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id
      where d.id = any($2::uuid[]) and not ${BAN_DUOC} order by h.ten_tim, d.quy_doi`,
    [cn, [...donVi]],
  );
  return r.map((h) =>
    !h.hang
      ? `${h.ten} đang tắt Bán trực tiếp nên không bán riêng được`
      : !h.dv
        ? `${h.ten} không bán trực tiếp theo ${h.don_vi}. Hãy chọn đơn vị khác`
        : `${h.ten} không bán ở chi nhánh này`,
  );
}
/** Bán và đặt hàng ở quầy đều phải qua đây, kể cả khi sửa hoặc chép phiếu cũ. */
export async function soatBanDuoc(t: Tx, cn: string, donVi: Iterable<string>) {
  const [cau] = await khongBanDuoc(t, cn, donVi);
  if (cau) throw vuong(cau);
}

/** Cửa hàng tắt Đặt hàng khi hết tồn: mỗi hàng chỉ được đặt tới số tồn trừ đi phần các đơn khác đang chờ giao. `nghin` là phần nghìn đơn vị cơ bản. */
export async function soatConDat(t: Tx, cn: string, dong: { hang: string; nghin: bigint }[]) {
  const can = new Map<string, bigint>();
  for (const d of dong) can.set(d.hang, (can.get(d.hang) ?? 0n) + d.nghin);
  const r = await t.q<{ id: string; ten: string; don_vi: string; con: string }>(
    `select h.id, h.ten, (select v.ten from don_vi_tinh v where v.hang_hoa_id = h.id and v.la_goc) as don_vi, round(${TON} - coalesce(o.khach, 0), 3) as con
       from hang_hoa h left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 left join ${DON_MO} o on o.hang_hoa_id = h.id
      where h.id = any($2::uuid[]) and h.loai <> 'dich_vu' order by h.ten_tim, h.id`,
    [cn, [...can.keys()]],
  );
  for (const h of r) {
    const con = nghin(h.con);
    if (can.get(h.id)! > con)
      throw vuong(
        `${h.ten} chỉ còn đặt được ${gonSo(ghiThapPhan(con > 0n ? con : 0n, 3))} ${h.don_vi}, sau khi trừ số khách khác đã đặt. Cửa hàng đang tắt Đặt hàng khi hết tồn`,
      );
  }
}
