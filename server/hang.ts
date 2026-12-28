// Phần dùng chung quanh hàng hóa: cây nhóm hàng, số khách đặt, đặt nhà cung cấp, sức bán, giá nhập cuối, và luật hàng nào được bán ở đâu.
import type { DongThieu } from '../shared/kieu-noi.ts';
import { ghiThapPhan } from '../shared/tinh.ts';
import type { Tx } from './db.ts';
import { Loi, sai, vuong } from './loi.ts';
import { co, type NguCanh } from './ngu-canh.ts';
import { gonSo } from './so-cai.ts';

/** Mã của một hàng đang có trong danh mục, để trang riêng của từng hàng không trả về bảng trống cho mã lạ. */
export async function coHang(x: NguCanh, id: string) {
  if (!(await x.db.q('select 1 from hang_hoa where id = $1', [id])).length) throw new Loi(404, 'Không thấy hàng này');
  return id;
}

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

/** Phiếu nhập gần nhất còn hiệu lực của một hàng tại chi nhánh $1. `hang` là cột mã hàng. */
export const phieuNhapCuoi = (hang: string) =>
  `(select k.chung_tu_id from the_kho k join chung_tu c on c.id = k.chung_tu_id where k.chi_nhanh_id = $1 and k.hang_hoa_id = ${hang} and k.loai = 'nhap' and c.loai = 'PN' and c.trang_thai = 'hoan_thanh' order by k.stt desc limit 1)`;
/** Giá một đơn vị cơ bản ở phiếu `phieu`, sau mọi khoản giảm. */
export const giaTrongPhieu = (hang: string, phieu: string) =>
  `(select round(sum(d.thanh_tien - d.giam_phan_bo)::numeric / nullif(sum(d.so_luong * d.quy_doi), 0), 4) from chung_tu_dong d where d.hang_hoa_id = ${hang} and d.chung_tu_id = ${phieu})`;
/** Giá một đơn vị cơ bản ở lần nhập gần nhất còn hiệu lực tại chi nhánh $1. */
export const giaNhapCuoi = (hang: string) => giaTrongPhieu(hang, phieuNhapCuoi(hang));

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

/** Số `sl` của các hàng trong bảng `tu` tên là y (hang_hoa_id, sl), quy về hàng có tồn: combo thì tính vào từng thành phần, dịch vụ thì bỏ. */
const RA_KHO = (tu: string) =>
  `(select m.id, sum(y.sl * coalesce(p.so_luong, 1)) as sl from ${tu} join hang_hoa g on g.id = y.hang_hoa_id left join thanh_phan p on g.loai = 'combo' and p.hang_hoa_id = g.id
     join hang_hoa m on m.id = coalesce(p.thanh_phan_id, g.id) and m.loai = 'hang' group by m.id)`;
const CAN_DAT = RA_KHO('unnest($2::uuid[], $3::numeric[]) as y(hang_hoa_id, sl)');
const DANG_DAT = RA_KHO(`(select v.hang_hoa_id, v.khach as sl from ${DON_MO} v where v.khach > 0) y`);
/** Cửa hàng tắt Đặt hàng khi hết tồn: mỗi hàng chỉ được đặt tới số tồn trừ đi phần các đơn khác đang chờ giao, kể cả phần nằm trong combo. `nghin` là phần nghìn đơn vị cơ bản. */
export async function soatConDat(t: Tx, cn: string, dong: { hang: string; nghin: bigint }[]) {
  const r = await t.q<{ ten: string; don_vi: string; con: string }>(
    `select h.ten, (select v.ten from don_vi_tinh v where v.hang_hoa_id = h.id and v.la_goc) as don_vi, round(coalesce(k.so_luong, 0) - coalesce(o.sl, 0), 3) as con
       from ${CAN_DAT} x join hang_hoa h on h.id = x.id left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 left join ${DANG_DAT} o on o.id = h.id
      where x.sl > round(coalesce(k.so_luong, 0) - coalesce(o.sl, 0), 3) order by h.ten_tim, h.id limit 1`,
    [cn, dong.map((d) => d.hang), dong.map((d) => ghiThapPhan(d.nghin, 3))],
  );
  for (const h of r)
    throw vuong(
      `${h.ten} chỉ còn đặt được ${gonSo(String(Math.max(0, Number(h.con))))} ${h.don_vi}, sau khi trừ số khách khác đã đặt. Cửa hàng đang tắt Đặt hàng khi hết tồn`,
    );
}

/** Đơn `don` và các đơn cũ đã gộp vào nó: hàng đặt giúp đơn cũ vẫn là đặt cho đơn mới. */
export const HO_DON = (don: string) =>
  `(with recursive ho as (select ${don} as id union select g.don_cu_id from gop_don g join ho on g.don_moi_id = ho.id) select id from ho)`;
/** Đơn đặt nhà cung cấp chỉ gắn được với đơn khách đặt thật ở cùng chi nhánh. Đơn khách đã hủy thì báo, để không đặt về hàng không ai chờ. */
export async function soatChoDon(t: Tx, cn: string, don: string, loai: string, gui: boolean) {
  if (loai !== 'DN') throw sai('Chỉ đơn đặt hàng nhập mới ghi đặt cho đơn nào của khách');
  const [d] = await t.q<{ ma: string; trang_thai: string }>(
    `select ma, trang_thai from chung_tu where id = $1 and loai = 'DH' and chi_nhanh_id = $2 and trang_thai <> 'tam'`,
    [don, cn],
  );
  if (!d) throw new Loi(404, 'Không thấy đơn khách đặt này ở chi nhánh này');
  if (gui && d.trang_thai === 'huy') throw vuong(`Đơn ${d.ma} của khách đã hủy. Hãy bỏ mục Đặt cho đơn rồi gửi lại nếu vẫn muốn nhập hàng`);
}
/** Hàng nằm trong phần còn phải giao của đơn $2, quy về hàng có tồn. */
const CAN_GIAO = RA_KHO(
  '(select d.hang_hoa_id, sum((d.so_luong - d.so_da_tra) * d.quy_doi) as sl from chung_tu_dong d where d.chung_tu_id = $2 group by 1 having sum(d.so_luong - d.so_da_tra) > 0) y',
);
/**
 * Đơn khách đặt còn thiếu hàng gì để giao. Nên đặt thêm = số mọi khách đang chờ, trừ tồn, trừ hàng nhà cung cấp chưa giao;
 * không quá phần của đơn này chưa ai đặt giúp. Nhờ vậy bấm ở mười đơn cùng chờ một hàng thì tổng số đặt vẫn đúng bằng số thiếu.
 */
export const thieuCuaDon = (t: Tx, cn: string, don: string) =>
  t.q<DongThieu>(
    `select s.hang_hoa_id, s.don_vi_id, s.ma, s.ten, s.don_vi, s.san_xuat, round(s.can, 3) as can, s.ton, round(s.dang_ve, 3) as dang_ve, round(s.khach_cho, 3) as khach_cho,
        round(greatest(least(s.can - s.dat_rieng, s.khach_cho - s.ton - s.dang_ve), 0), 3) as thieu
       from (select h.id as hang_hoa_id, v.id as don_vi_id, h.ma, h.ten, h.ten_tim, v.ten as don_vi, h.san_xuat, x.sl as can, coalesce(k.so_luong, 0) as ton, coalesce(m.ncc, 0) as dang_ve, coalesce(o.sl, 0) as khach_cho,
                coalesce((select sum((d.so_luong - d.so_da_tra) * d.quy_doi) from chung_tu c join chung_tu_dong d on d.chung_tu_id = c.id
                   where c.cho_don_id in ${HO_DON('$2::uuid')} and c.trang_thai in ('cho','mot_phan') and d.hang_hoa_id = h.id), 0) as dat_rieng
               from ${CAN_GIAO} x join hang_hoa h on h.id = x.id join don_vi_tinh v on v.hang_hoa_id = h.id and v.la_goc
               left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 left join ${DON_MO} m on m.hang_hoa_id = h.id left join ${DANG_DAT} o on o.id = h.id) s
      order by s.ten_tim, s.hang_hoa_id`,
    [cn, don],
  );
