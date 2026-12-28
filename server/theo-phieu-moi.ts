// Sửa hóa đơn, gộp đơn đặt thì ra một phiếu mới và phiếu cũ bị hủy. Những thứ gắn với phiếu cũ mà không nằm trong sổ nào phải đi theo phiếu mới, kẻo từ phiếu mới không lần ra được.
import type { Tx } from './db.ts';
import { KHOA_KHOP } from './tien-ve.ts';

/** Dấu sao mọi người đã đánh cho các phiếu cũ. Một người đánh nhiều phiếu cũ thì phiếu mới vẫn chỉ một dấu. */
export async function chuyenSao(t: Tx, cu: string[], moi: string) {
  await t.q(
    `with x as (delete from danh_dau_sao where chung_tu_id = any($1::uuid[]) returning nguoi_dung_id)
     insert into danh_dau_sao (nguoi_dung_id, chung_tu_id) select distinct nguoi_dung_id, $2::uuid from x`,
    [cu, moi],
  );
}

/** Dòng hóa đơn `y` bán đúng chiếc máy có số ghi ở phiếu sửa `s`. */
const DUNG_MAY = `exists (select 1 from the_lo z join lo_hang o on o.id = z.lo_id where z.dong_id = y.id and lower(o.so_lo) = any(string_to_array(lower(s.serial), ', ')))`;
/**
 * Phiếu sửa máy nhận theo hóa đơn cũ: sang đúng món đó trên hóa đơn mới. Nhiều dòng cùng món thì chọn dòng có đúng số máy, rồi đúng đơn vị, rồi gần chỗ cũ nhất.
 * Món không còn trên hóa đơn mới thì phiếu sửa ở lại hóa đơn cũ, vì đó là nơi duy nhất còn ghi khách đã mua nó.
 */
async function chuyenPhieuSua(t: Tx, cu: string, moi: string) {
  await t.q(
    `update sua_chua s set dong_id = coalesce(
        (select y.id from chung_tu_dong y where y.chung_tu_id = $2 and y.hang_hoa_id = c.hang_hoa_id
          order by ${DUNG_MAY} desc, y.don_vi_id = c.don_vi_id desc, abs(y.thu_tu - c.thu_tu), y.thu_tu limit 1), s.dong_id)
       from chung_tu_dong c where c.id = s.dong_id and c.chung_tu_id = $1`,
    [cu, moi],
  );
}

/**
 * Phiếu thu `cu` bị hủy để ghi lại thành phiếu `moi`, cùng số tiền, cùng tài khoản: khoản tiền về đã khớp, cảnh báo đã xem, dấu sao đi theo.
 * Người gọi đã giữ KHOA_KHOP từ trước khi hủy phiếu cũ.
 */
export async function theoPhieuThu(t: Tx, cu: string, moi: string) {
  await t.q(
    'insert into khop_tien (tien_ve_id, phieu_id, so_tien, nguoi_tao_id) select tien_ve_id, $2, so_tien, nguoi_tao_id from khop_tien where phieu_id = $1 and go_luc is null',
    [cu, moi],
  );
  await t.q(
    'insert into canh_bao_da_xem (phieu_id, ly_do, nguoi_tao_id, luc) select $2, ly_do, nguoi_tao_id, luc from canh_bao_da_xem where phieu_id = $1',
    [cu, moi],
  );
  await t.q('update danh_dau_sao set phieu_quy_id = $2 where phieu_quy_id = $1', [cu, moi]);
}

/**
 * Phiếu thu nào của hóa đơn cũ được ghi lại y nguyên ở hóa đơn mới: cùng tài khoản, cùng cách trả, cùng số tiền. Đã khác thì không đi theo,
 * khoản tiền về trở lại danh sách chờ cho người xem lại. `n` để hai phiếu giống hệt nhau không cùng ứng với một phiếu mới.
 */
const thuYNguyen = (t: Tx, cu: string, moi: string) =>
  t.q<{ cu: string; moi: string }>(
    `with p as (select id, chung_tu_id, tai_khoan_id, phuong_thuc, so_tien, row_number() over (partition by chung_tu_id, tai_khoan_id, phuong_thuc, so_tien order by ma) as n
        from phieu_quy where chung_tu_id in ($1, $2) and chieu = 'thu' and dao_cua_id is null)
      select c.id as cu, m.id as moi from p c join p m using (tai_khoan_id, phuong_thuc, so_tien, n) where c.chung_tu_id = $1 and m.chung_tu_id = $2 order by c.id`,
    [cu, moi],
  );

export interface HoaDonCu {
  id: string;
  /** Hàng đang trên đường: bên giao, người giao nào đang cầm. */
  dang_giao?: { ben: string | null; nguoi: string | null };
}
/** Gọi trước khi hủy hóa đơn cũ: hủy rồi thì không còn biết hàng đã đi hay chưa. Khóa khớp tiền từ đây, cùng thứ tự với lúc khớp tay. */
export async function nhoHoaDonCu(t: Tx, id: string): Promise<HoaDonCu> {
  await t.q(KHOA_KHOP);
  const [g] = await t.q<{ ben: string | null; nguoi: string | null }>(
    `select doi_tac_id as ben, nguoi_giao_id as nguoi from giao_hang where chung_tu_id = $1 and trang_thai = 'dang_giao'`,
    [id],
  );
  return { id, dang_giao: g };
}

/** Gọi sau khi hóa đơn mới đã ghi đủ dòng hàng, tiền và đơn giao. */
export async function theoHoaDonMoi(t: Tx, cu: HoaDonCu, moi: string) {
  await chuyenSao(t, [cu.id], moi);
  await chuyenPhieuSua(t, cu.id, moi);
  for (const p of await thuYNguyen(t, cu.id, moi)) await theoPhieuThu(t, p.cu, p.moi);
  // Sửa giấy tờ thì hàng vẫn đang trên đường. Đổi bên giao, đổi người giao là gửi lại từ đầu nên để Chờ giao.
  if (cu.dang_giao)
    await t.q(
      `update giao_hang set trang_thai = 'dang_giao' where chung_tu_id = $1 and doi_tac_id is not distinct from $2 and nguoi_giao_id is not distinct from $3`,
      [moi, cu.dang_giao.ben, cu.dang_giao.nguoi],
    );
}
