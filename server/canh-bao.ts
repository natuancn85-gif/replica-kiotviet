// Việc cần để ý ở chi nhánh. Con số ở Tổng quan và danh sách mở ra khi bấm vào nó dùng chung một điều kiện ở đây, nên luôn bằng nhau.
import type { CanhBaoViec } from '../shared/kieu-noi.ts';
import { CA_CHUA_GHI, CA_MO_LAU } from './ca.ts';
import { cotTinh } from './loc-ho-so.ts';
import { co, type NguCanh, type ThietLap } from './ngu-canh.ts';
import { duocLoai } from './xem-phieu.ts';

const NAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;
/** Đơn đặt `c`, của khách hoặc gửi nhà cung cấp, đã quá ngày hẹn mà chưa giao hết. */
export const DON_TRE = `c.trang_thai in ('cho','mot_phan') and c.hen_ngay < ${NAY}`;
/** Phiếu sửa `s` đã quá ngày hẹn trả khách. */
export const SUA_TRE = `s.hen_tra < ${NAY} and s.trang_thai in ('tiep_nhan','dang_sua','xong')`;
/**
 * Hóa đơn điện tử đã phát hành mà sau đó khách trả hàng hoặc hóa đơn bị hủy: phải lập hóa đơn điều chỉnh hoặc thay thế.
 * `t` là phiếu trả hoặc hóa đơn đã hủy, `h` hóa đơn gốc, `e` số của hóa đơn gốc, `m` số của phiếu trả.
 * Phiếu trả đã lập hóa đơn điều chỉnh rồi lại bị hủy cũng vậy: hóa đơn điều chỉnh đó đang trừ thuế của một lần trả không còn nữa.
 * `y` là hóa đơn thay cho hóa đơn đã hủy: sửa nhiều lần thì lấy hóa đơn gần nhất đã có số, chưa cái nào có số thì lấy hóa đơn sau cùng.
 */
export const TU_DIEU_CHINH = `from chung_tu t join chung_tu h on h.id = case when t.loai = 'TH' then t.goc_id else t.id end join hoa_don_dien_tu e on e.chung_tu_id = h.id
  left join hoa_don_dien_tu m on m.chung_tu_id = t.id and t.loai = 'TH'
  left join lateral (with recursive z as (select n.id, n.ma, n.trang_thai, 1 as cap from chung_tu n where n.thay_cho_id = t.id
      union all select n.id, n.ma, n.trang_thai, z.cap + 1 from chung_tu n join z on n.thay_cho_id = z.id)
    select z.id, z.ma, z.trang_thai, k.ky_hieu, k.so, k.ngay from z left join hoa_don_dien_tu k on k.chung_tu_id = z.id
     order by k.so is null, case when k.so is null then -z.cap else z.cap end limit 1) y on t.loai = 'HD'`;
export const PHAI_DIEU_CHINH = `((t.loai = 'TH' and (t.trang_thai = 'hoan_thanh' or m.so is not null)) or (t.loai = 'HD' and t.trang_thai = 'huy'))`;
/** Dòng phải điều chỉnh mà chưa có số hóa đơn điều chỉnh hoặc thay thế. */
export const CHUA_DIEU_CHINH = `case when t.loai = 'HD' then coalesce(e.huy_so, y.so) when t.trang_thai = 'huy' then m.huy_so else m.so end is null`;
/** Số đã trả của một dòng bảng lương `b`. */
export const LUONG_DA_TRA = `coalesce((select sum(p.so_tien) from phieu_quy p where p.bang_luong_id = b.id and not p.da_huy and p.dao_cua_id is null), 0)::bigint`;

/** Chỉ báo về ca kết trong 30 ngày qua, tính cả hôm nay: ca từ trước khi cửa hàng dùng cách ghi này thì không nhắc nữa. Màn Kết ca mở ra với cùng khoảng ngày. */
const CA_GAN_DAY = `a.ket_luc >= (${NAY} - 29)::timestamp at time zone 'Asia/Ho_Chi_Minh'`;

/** Mỗi mục chỉ có khi cửa hàng dùng tính năng đó và người xem mở được danh sách của nó. */
export async function canhBaoViec(x: NguCanh, tl: ThietLap): Promise<CanhBaoViec> {
  const don = (loai: string) => co(x, 'chung_tu.xem_het') && duocLoai(x, loai);
  const luong = `from bang_luong b where b.chi_nhanh_id = $1 and b.thuc_nhan > ${LUONG_DA_TRA}`;
  const muc: [keyof CanhBaoViec, boolean, string][] = [
    ['don_khach_tre', tl.dung_dat_hang && don('DH'), `count(*)::int from chung_tu c where c.chi_nhanh_id = $1 and c.loai = 'DH' and ${DON_TRE}`],
    ['don_nhap_tre', don('DN'), `count(*)::int from chung_tu c where c.chi_nhanh_id = $1 and c.loai = 'DN' and ${DON_TRE}`],
    ['sua_tre', tl.dung_bao_hanh && co(x, 'bao_hanh.sua'), `count(*)::int from sua_chua s where s.chi_nhanh_id = $1 and ${SUA_TRE}`],
    [
      'no_lau',
      tl.no_canh_bao_ngay > 0 && (co(x, 'khach.no') || co(x, 'khach.sua')),
      `count(*)::int from doi_tac d where d.chi_nhanh_id = $1 and d.loai = 'khach' and d.no > 0 and ${cotTinh('khach').so_ngay_no} > ${Math.trunc(tl.no_canh_bao_ngay)}`,
    ],
    // Có nơi không bắt buộc mở ca mà thu ngân vẫn tự mở, nên không hỏi ô Dùng ca làm việc.
    ['ca_lech', true, `count(*)::int from ca_lam a where a.chi_nhanh_id = $1 and ${CA_GAN_DAY} and ${CA_CHUA_GHI}`],
    ['ca_mo_lau', true, `count(*)::int from ca_lam a where a.chi_nhanh_id = $1 and ${CA_MO_LAU}`],
    [
      'thue_dieu_chinh',
      tl.dung_thue && co(x, 'bao_cao.xem'),
      `count(*)::int ${TU_DIEU_CHINH} where t.chi_nhanh_id = $1 and ${PHAI_DIEU_CHINH} and ${CHUA_DIEU_CHINH}`,
    ],
    // Bảng lương mở theo từng tháng, nên chỉ đếm tháng lâu nhất còn chưa trả và mở đúng tháng đó. Trả xong thì tới tháng sau.
    ['luong_chua_tra', tl.dung_nhan_vien && co(x, 'luong.xem'), `count(*)::int ${luong} and b.thang = (select min(b.thang) ${luong})`],
    ['luong_thang', tl.dung_nhan_vien && co(x, 'luong.xem'), `min(b.thang)::text ${luong}`],
  ];
  const duoc = muc.filter(([, co]) => co);
  if (!duoc.length) return {};
  const [r] = await x.db.q<CanhBaoViec>(`select ${duoc.map(([ten, , sql]) => `(select ${sql}) as ${ten}`).join(', ')}`, [x.cn]);
  return r!;
}
