// Tên tiếng Việt của từng ô thiết lập, đúng nhãn trên màn, để Lịch sử thao tác ai đọc cũng hiểu.
import { TEN_O_KHACH } from '../shared/ho-so.ts';
import type { ThietLap } from './ngu-canh.ts';

export const TEN_THIET_LAP: Record<keyof ThietLap, string> = {
  ten_cua_hang: 'Tên cửa hàng',
  dia_chi: 'Địa chỉ',
  sdt: 'Số điện thoại',
  loi_cam_on: 'Lời cảm ơn cuối hóa đơn',
  kho_in: 'Khổ giấy in',
  in_tu_dong: 'Tự in hóa đơn sau khi bán',
  cho_ban_am: 'Cho bán khi hết hàng',
  bat_ca: 'Dùng ca làm việc',
  diem_muc: 'Mỗi bao nhiêu đồng được 1 điểm',
  diem_gia: 'Một điểm trả được bao nhiêu đồng',
  xac_nhan_ban: 'Hỏi lại một lần trước khi thanh toán',
  han_tra_ngay: 'Nhận trả hàng trong bao nhiêu ngày',
  nhac_han_ngay: 'Báo trước khi lô hàng hết hạn mấy ngày',
  in_qr: 'In mã QR chuyển khoản khi khách còn thiếu tiền',
  kenh_ban: 'Kênh bán',
  khach_bat_buoc: 'Ô bắt buộc khi thêm khách',
  no_canh_bao_ngay: 'Báo khi khách nợ quá bao nhiêu ngày',
  dat_het_ton: 'Cho đặt hàng khi hết tồn',
  dung_dat_hang: 'Tính năng Đặt hàng',
  dung_giao_hang: 'Tính năng Giao hàng',
  dung_khuyen_mai: 'Tính năng Khuyến mại, voucher',
  dung_lo: 'Tính năng Lô, hạn dùng',
  dung_serial: 'Tính năng Serial, IMEI',
  dung_san_xuat: 'Tính năng Sản xuất',
  dung_bao_hanh: 'Tính năng Bảo hành, sửa chữa',
  dung_nhan_vien: 'Tính năng Nhân viên',
  dung_thue: 'Tính năng Thuế GTGT',
  muon_tu: 'Tính đi muộn khi trễ quá mấy phút',
  som_tu: 'Tính về sớm khi về trước quá mấy phút',
  them_tu: 'Tính làm thêm khi quá ca mấy phút',
  gio_chuan: 'Một công là mấy giờ',
  cong_chuan: 'Số công chuẩn của tháng cho lương tháng',
  ngay_le: 'Ngày lễ',
};

/** Giá trị viết cho người đọc: bật, tắt; ngày lễ kèm hệ số; danh sách cách nhau bằng dấu phẩy. */
export function chuThietLap<K extends keyof ThietLap>(k: K, v: ThietLap[K]): string {
  if (typeof v === 'boolean') return v ? 'bật' : 'tắt';
  if (typeof v === 'number') return v.toLocaleString('vi-VN');
  if (k === 'kho_in') return v === 'A5' ? 'Giấy A5' : 'Giấy cuộn 80 mm';
  if (typeof v === 'string') return v || 'để trống';
  if (k === 'khach_bat_buoc') return (v as string[]).map((o) => TEN_O_KHACH[o]).join('; ') || 'không có';
  const ds = (v as (string | ThietLap['ngay_le'][number])[]).map((n) =>
    typeof n === 'string' ? n : `${n.ten} ${n.ngay.split('-').reverse().join('/')} hệ số ${n.he_so.toLocaleString('vi-VN')}`,
  );
  return ds.join(', ') || 'để trống';
}
