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
    ['luong_chua_tra', tl.dung_nhan_vien && co(x, 'luong.xem'), `count(*)::int ${luong}`],
    // Mở đúng tháng lâu nhất còn chưa trả.
    ['luong_thang', tl.dung_nhan_vien && co(x, 'luong.xem'), `min(b.thang)::text ${luong}`],
  ];
  const duoc = muc.filter(([, co]) => co);
  if (!duoc.length) return {};
  const [r] = await x.db.q<CanhBaoViec>(`select ${duoc.map(([ten, , sql]) => `(select ${sql}) as ${ten}`).join(', ')}`, [x.cn]);
  return r!;
}
