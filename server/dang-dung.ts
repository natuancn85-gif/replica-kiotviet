// Nơi nào đang dựa vào một mặt hàng, nhóm hàng, nhóm khách, khách, nhân viên: để chỉ cho người xem, và để không xóa mất thứ nơi khác đang dùng.
import type { DungCuaHang, NoiDung } from '../shared/kieu-noi.ts';
import type { Tx } from './db.ts';
import { vuong } from './loi.ts';
import { co, type NguCanh } from './ngu-canh.ts';

const NAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;
/** Còn chạy hoặc sắp chạy. Thứ đã hết hạn, đã dừng thì xóa hàng đi cũng không đổi gì. */
const KM_CON = `(k.hoat_dong and k.den_ngay >= ${NAY})`;
const DOT_CON = `(o.hoat_dong and coalesce(o.den_ngay >= ${NAY}, true))`;
/** Hàng $1 là món được tặng, được giảm của chương trình `k`. */
const LA_QUA = `exists (select 1 from jsonb_array_elements(k.bac) m, jsonb_array_elements_text(coalesce(m->'qua', '[]')) q(dv) join don_vi_tinh v on v.id = q.dv::uuid where v.hang_hoa_id = $1)`;
/** Nhóm của hàng $1 và các nhóm chứa nhóm đó. */
const NHOM_TREN =
  '(with recursive len as (select nhom_id as id from hang_hoa where id = $1 and nhom_id is not null union select n.cha_id from nhom_hang n join len on n.id = len.id where n.cha_id is not null) select id from len)';

/** Mặt hàng $1 đang nằm ở đâu ngoài kho: thành phần của hàng khác, khuyến mại, đợt voucher, bảng hoa hồng. */
export async function dungCuaHang(x: NguCanh, id: string): Promise<DungCuaHang> {
  const { db } = x;
  const kq: DungCuaHang = {
    thanh_phan: await db.q(
      'select h.id, h.ma, h.ten, h.loai, p.so_luong, h.hoat_dong from thanh_phan p join hang_hoa h on h.id = p.hang_hoa_id where p.thanh_phan_id = $1 order by h.ten_tim, h.id',
      [id],
    ),
  };
  if (co(x, 'khuyen_mai.sua')) {
    kq.khuyen_mai = await db.q<NoiDung>(
      `select k.id, k.ma, k.ten, case when k.hang_hoa_id = $1 then 'hang' when ${LA_QUA} then 'qua' else 'nhom' end as cach, ${KM_CON} as con_chay from khuyen_mai k
        where (k.chi_nhanh_id is null or k.chi_nhanh_id = $2) and (k.hang_hoa_id = $1 or k.nhom_id in ${NHOM_TREN} or ${LA_QUA}) order by con_chay desc, k.tao_luc desc limit 200`,
      [id, x.cn],
    );
    kq.dot_voucher = await db.q<NoiDung>(
      `select o.id, o.ma, o.ten, case when $1 = any(o.hang_ids) then 'hang' else 'nhom' end as cach, ${DOT_CON} as con_chay from dot_voucher o
        where (o.chi_nhanh_ids is null or $2 = any(o.chi_nhanh_ids)) and ($1 = any(o.hang_ids) or o.nhom_ids && array${NHOM_TREN}) order by con_chay desc, o.tao_luc desc limit 200`,
      [id, x.cn],
    );
  }
  if (co(x, 'luong.xem'))
    kq.hoa_hong = await db.q<NoiDung>(
      `select distinct on (b.ten, b.id) b.id, '' as ma, b.ten, case when d.hang_hoa_id = $1 then 'hang' else 'nhom' end as cach, b.hoat_dong as con_chay
         from bang_hoa_hong_dong d join bang_hoa_hong b on b.id = d.bang_id where d.hang_hoa_id = $1 or d.nhom_id in ${NHOM_TREN} order by b.ten, b.id, d.hang_hoa_id is null`,
      [id],
    );
  return kq;
}

/** Kể tên vài nơi đầu, để câu báo không dài cả màn hình. */
const ke = (ds: string[]) => ds.slice(0, 3).join(', ') + (ds.length > 3 ? ` và ${ds.length - 3} nơi khác` : '');

/**
 * Xóa hàng hoặc nhóm hàng thì cơ sở dữ liệu xóa theo khuyến mại, dòng hoa hồng trỏ thẳng tới nó mà không báo ai,
 * còn đợt voucher và phần quà thì giữ một mã đã chết. Vì vậy nơi nào còn hiệu lực đang dùng thì phải bỏ ra trước.
 */
export async function soatXoaHang(t: Tx, loai: 'hang' | 'nhom', id: string) {
  const [cot, mang] = loai === 'hang' ? ['hang_hoa_id', 'hang_ids'] : ['nhom_id', 'nhom_ids'];
  const ds = await t.q<{ ten: string }>(
    `select 'khuyến mại ' || k.ten as ten from khuyen_mai k where ${KM_CON} and (k.${cot} = $1${loai === 'hang' ? ` or ${LA_QUA}` : ''})
      union all select 'đợt voucher ' || o.ten from dot_voucher o where ${DOT_CON} and $1 = any(o.${mang})
      union all select distinct 'bảng hoa hồng ' || b.ten from bang_hoa_hong_dong d join bang_hoa_hong b on b.id = d.bang_id and b.hoat_dong where d.${cot} = $1 order by 1`,
    [id],
  );
  if (!ds.length) return;
  const o = ke(ds.map((d) => d.ten));
  throw vuong(
    loai === 'hang'
      ? `Hàng đang dùng ở ${o} nên không xóa được. Hãy bỏ khỏi đó trước, hoặc chọn Ngừng bán`
      : `Nhóm đang dùng ở ${o} nên chưa xóa được. Hãy bỏ khỏi đó trước`,
  );
}

/** Khuyến mại, voucher, nhóm theo điều kiện nhớ nhóm khách bằng tên: xóa nhóm rồi thì chúng không còn áp cho ai. */
export async function soatXoaNhomKhach(t: Tx, ten: string) {
  const ds = await t.q<{ ten: string }>(
    `select 'khuyến mại ' || k.ten as ten from khuyen_mai k where ${KM_CON} and $1 = any(k.nhom_khach)
      union all select 'đợt voucher ' || o.ten from dot_voucher o where ${DOT_CON} and $1 = any(o.nhom_khach)
      union all select 'nhóm theo điều kiện ' || d.ten from nhom_dieu_kien d where d.dieu_kien->>'nhom' = $1 order by 1`,
    [ten],
  );
  if (ds.length) throw vuong(`Nhóm ${ten} đang dùng ở ${ke(ds.map((d) => d.ten))} nên chưa xóa được. Hãy bỏ khỏi đó trước`);
}

/** Phiếu sửa chữa, đơn giao, voucher không phải giao dịch tiền nhưng cũng là việc đã làm với người này. */
export async function soatXoaDoiTac(t: Tx, id: string) {
  const ds = await t.q<{ ten: string }>(
    `select ten from (select 1 as tt, 'phiếu sửa chữa ' || string_agg(s.ma, ', ' order by s.ma) as ten from (select ma from sua_chua where doi_tac_id = $1 order by ma limit 3) s
      union all select 2, count(*) || ' đơn giao hàng' from giao_hang where doi_tac_id = $1 having count(*) > 0
      union all select 3, count(*) || ' voucher' from voucher where khach_id = $1 having count(*) > 0) x where ten is not null order by tt`,
    [id],
  );
  if (ds.length) throw vuong(`Đang có ${ds.map((d) => d.ten).join(', ')} nên không xóa được. Muốn ẩn đi thì bấm Sửa rồi bỏ chọn ô Đang giao dịch`);
}

/** Đơn giao nhớ người đi giao; xóa hồ sơ thì đơn cũ mất tên người giao. */
export async function soatXoaNhanVien(t: Tx, id: string) {
  const [g] = await t.q<{ n: number }>('select count(*)::int as n from giao_hang where nguoi_giao_id = $1', [id]);
  if (g!.n) throw vuong(`Người này đã đi giao ${g!.n} đơn nên không xóa được. Hãy bấm Sửa rồi chuyển sang Đã nghỉ`);
}
