// Nơi nào đang dựa vào một mặt hàng, nhóm, khách, nhân viên, người dùng, chi nhánh: để chỉ cho người xem, và để không xóa mất thứ nơi khác đang dùng.
import type { DungCuaHang, NoiDung } from '../shared/kieu-noi.ts';
import type { Tx } from './db.ts';
import { Loi, sai, vuong } from './loi.ts';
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

/**
 * Danh sách mã, tên lưu trong một ô thì cơ sở dữ liệu không tự giữ đường nối, nên kiểm ở đây lúc ghi, và các hàm bên dưới kiểm lúc xóa.
 * Hai bên cùng khóa dòng được trỏ tới, để không ai xóa nó đúng lúc người khác đang chọn.
 */
export async function coDu(t: Tx, bang: string, cot: 'id' | 'ten', ds: string[], cau: string) {
  const mot = [...new Set(ds)];
  if (!mot.length) return;
  const co = await t.q(`select 1 from ${bang} where ${cot} = any($1::${cot === 'id' ? 'uuid' : 'text'}[]) for share`, [mot]);
  if (co.length !== mot.length) throw sai(cau);
}
const khoa = (t: Tx, bang: string, id: string) => t.q(`select 1 from ${bang} where id = $1 for update`, [id]);

/** Kể tên vài nơi đầu, để câu báo không dài cả màn hình. */
const ke = (ds: string[]) => ds.slice(0, 3).join(', ') + (ds.length > 3 ? ` và ${ds.length - 3} nơi khác` : '');

/**
 * Xóa hàng hoặc nhóm hàng thì cơ sở dữ liệu xóa theo khuyến mại, dòng hoa hồng trỏ thẳng tới nó mà không báo ai,
 * còn đợt voucher và phần quà thì giữ một mã đã chết. Vì vậy nơi nào còn hiệu lực đang dùng thì phải bỏ ra trước.
 */
export async function soatXoaHang(t: Tx, loai: 'hang' | 'nhom', id: string) {
  const [cot, mang] = loai === 'hang' ? ['hang_hoa_id', 'hang_ids'] : ['nhom_id', 'nhom_ids'];
  await khoa(t, loai === 'hang' ? 'hang_hoa' : 'nhom_hang', id);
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

/** Quà của khuyến mại nhớ đúng đơn vị được tặng. Bỏ đơn vị đó khỏi hàng thì chương trình vẫn báo đang chạy mà không tặng được gì. */
export async function soatBoDonVi(t: Tx, donVi: string[]) {
  await t.q('select 1 from don_vi_tinh where id = any($1::uuid[]) for update', [donVi]);
  const [d] = await t.q<{ don_vi: string; ten: string }>(
    `select v.ten as don_vi, k.ten from don_vi_tinh v join khuyen_mai k on ${KM_CON}
        and exists (select 1 from jsonb_array_elements(k.bac) m, jsonb_array_elements_text(coalesce(m->'qua', '[]')) q(dv) where q.dv = v.id::text)
      where v.id = any($1::uuid[]) order by v.ten, k.ten limit 1`,
    [donVi],
  );
  if (d) throw vuong(`Đơn vị ${d.don_vi} đang là món được tặng, được giảm ở khuyến mại ${d.ten} nên chưa bỏ được. Hãy sửa chương trình đó trước`);
}

/** Khuyến mại, đợt voucher chỉ dành cho nhóm khách `n`, đang chạy hoặc sắp chạy ở chi nhánh $1. */
export const UU_DAI_NHOM = `(select coalesce(json_agg(json_build_object('loai', u.loai, 'ma', u.ma, 'ten', u.ten) order by u.ten, u.ma), '[]') from (
    select 'km' as loai, k.ma, k.ten from khuyen_mai k where ${KM_CON} and (k.chi_nhanh_id is null or k.chi_nhanh_id = $1) and n.ten = any(k.nhom_khach)
    union all select 'dot', o.ma, o.ten from dot_voucher o where ${DOT_CON} and (o.chi_nhanh_ids is null or $1 = any(o.chi_nhanh_ids)) and n.ten = any(o.nhom_khach)) u)`;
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

/** Đơn đặt còn chờ mà nơi giao ghi sẵn bên giao, người giao mang mã $1. */
const DON_HEN_GIAO = (cot: 'doi_tac_id' | 'nguoi_giao_id') =>
  `'đơn đặt hẹn giao ' || string_agg(c.ma, ', ' order by c.ma) as ten from (select ma from chung_tu where loai = 'DH' and trang_thai in ('tam','cho','mot_phan') and giao_dat->>'${cot}' = $1::text order by ma limit 3) c`;
/** Phiếu sửa chữa, đơn giao, voucher không phải giao dịch tiền nhưng cũng là việc đã làm với người này. */
export async function soatXoaDoiTac(t: Tx, id: string) {
  const ds = await t.q<{ ten: string }>(
    `select ten from (select 1 as tt, 'phiếu sửa chữa ' || string_agg(s.ma, ', ' order by s.ma) as ten from (select ma from sua_chua where doi_tac_id = $1 order by ma limit 3) s
      union all select 4, ${DON_HEN_GIAO('doi_tac_id')}
      union all select 2, count(*) || ' đơn giao hàng' from giao_hang where doi_tac_id = $1 having count(*) > 0
      union all select 3, count(*) || ' voucher' from voucher where khach_id = $1 having count(*) > 0) x where ten is not null order by tt`,
    [id],
  );
  if (ds.length) throw vuong(`Đang có ${ds.map((d) => d.ten).join(', ')} nên không xóa được. Muốn ẩn đi thì bấm Sửa rồi bỏ chọn ô Đang giao dịch`);
}

/** Đơn giao nhớ người đi giao; xóa hồ sơ thì đơn cũ mất tên người giao. */
export async function soatXoaNhanVien(t: Tx, id: string) {
  await khoa(t, 'nhan_vien', id);
  const [g] = await t.q<{ n: number; hen: string | null }>(
    `select (select count(*)::int from giao_hang where nguoi_giao_id = $1) as n, (select x.ten from (select ${DON_HEN_GIAO('nguoi_giao_id')}) x) as hen`,
    [id],
  );
  if (g!.n) throw vuong(`Người này đã đi giao ${g!.n} đơn nên không xóa được. Hãy bấm Sửa rồi chuyển sang Đã nghỉ`);
  if (g!.hen)
    throw vuong(`Người này đang được ghi ở ${g!.hen} nên không xóa được. Hãy đổi người giao trên đơn, hoặc bấm Sửa rồi chuyển sang Đã nghỉ`);
}

/** Tài khoản chưa đăng nhập lần nào vẫn có thể đã được giao khách, giao việc: xóa đi thì những chỗ đó mất tên mà không ai hay. */
export async function soatXoaNguoiDung(t: Tx, id: string) {
  await khoa(t, 'nguoi_dung', id);
  const ds = await t.q<{ ten: string }>(
    `select ten from (select 1 as tt, count(*) || ' khách do người này phụ trách' as ten from doi_tac where phu_trach_id = $1 having count(*) > 0
      union all select 2, 'phiếu sửa chữa ' || string_agg(s.ma, ', ' order by s.ma) from (select ma from sua_chua where ky_thuat_id = $1 order by ma limit 3) s
      union all select 3, 'khuyến mại ' || k.ten from khuyen_mai k where ${KM_CON} and $1 = any(k.nguoi_ban_ids)
      union all select 4, 'nhóm theo điều kiện ' || d.ten from nhom_dieu_kien d where $1::text in (d.dieu_kien->>'phu_trach', d.dieu_kien->>'nguoi_tao')) x where ten is not null order by tt, ten`,
    [id],
  );
  if (ds.length) throw vuong(`Đang có ${ke(ds.map((d) => d.ten))} nên không xóa được. Hãy đổi sang người khác trước, hoặc bỏ dấu Được đăng nhập`);
}

/**
 * Xóa chi nhánh mở nhầm, trả về tên của nó. Hàng, tài khoản, đợt voucher ghi nơi được dùng bằng danh sách chi nhánh: thứ chỉ dùng ở chi nhánh này
 * thì xóa xong không dùng được ở đâu nữa, nên phải chọn nơi khác trước; thứ còn dùng ở nơi khác thì bỏ chi nhánh này khỏi danh sách.
 * Lệnh xóa đứng trước câu báo của ta: chi nhánh đã có chứng từ thì báo ngay là không xóa được, đừng để người dùng dọn xong các mục mới biết.
 */
export async function xoaChiNhanh(t: Tx, id: string) {
  await khoa(t, 'chi_nhanh', id);
  const chi = (b: string) => `$1 = any(${b}.chi_nhanh_ids) and ${b}.chi_nhanh_ids <@ array[$1::uuid]`;
  const ds = await t.q<{ ten: string }>(
    `select 'hàng ' || h.ten as ten from hang_hoa h where ${chi('h')}
      union all select 'tài khoản ' || k.ten from tai_khoan_quy k where ${chi('k')}
      union all select 'đợt voucher ' || o.ten from dot_voucher o where ${DOT_CON} and ${chi('o')}
      union all select 'khuyến mại ' || k.ten from khuyen_mai k where ${KM_CON} and k.chi_nhanh_id = $1
      union all select 'người dùng ' || n.ten from nguoi_dung n where n.hoat_dong and n.vai_tro <> 'chu' and (select array_agg(c.chi_nhanh_id) from nguoi_dung_chi_nhanh c where c.nguoi_dung_id = n.id) = array[$1::uuid] order by 1`,
    [id],
  );
  const [r] = await t.q<{ ten: string }>('delete from chi_nhanh where id = $1 returning ten', [id]);
  if (!r) throw new Loi(404, 'Không thấy chi nhánh');
  if (ds.length) throw vuong(`Chỉ chi nhánh này có ${ke(ds.map((d) => d.ten))} nên chưa xóa được. Hãy chọn chi nhánh khác cho các mục đó trước`);
  for (const bang of ['hang_hoa', 'tai_khoan_quy', 'dot_voucher'])
    await t.q(`update ${bang} set chi_nhanh_ids = array_remove(chi_nhanh_ids, $1) where $1 = any(chi_nhanh_ids)`, [id]);
  return r.ten;
}
