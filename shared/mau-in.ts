// Mẫu in là các lựa chọn và chữ thường, không nhận mã HTML, nên không thể chèn mã lệnh vào phiếu in.

export const LOAI_MAU = ['HD', 'TH', 'PN', 'TN', 'KK', 'CH', 'XH', 'DH', 'DN', 'SX'] as const;
export const TEN_LOAI_MAU: Record<string, string> = {
  HD: 'Hóa đơn',
  TH: 'Trả hàng',
  PN: 'Nhập hàng',
  TN: 'Trả hàng nhập',
  KK: 'Kiểm kho',
  CH: 'Chuyển hàng',
  XH: 'Xuất hủy',
  DH: 'Đặt hàng',
  DN: 'Đặt hàng nhập',
  SX: 'Sản xuất',
};
export const HIEN = {
  ma_hang: 'Mã hàng',
  lo: 'Số lô, serial',
  bao_hanh: 'Thời hạn bảo hành',
  don_gia: 'Đơn giá',
  giam_gia: 'Giảm giá từng dòng',
  ghi_chu: 'Ghi chú',
  dia_chi_khach: 'Địa chỉ khách',
  no: 'Tổng nợ hiện tại',
  diem: 'Điểm tích lũy',
  bang_chu: 'Số tiền bằng chữ',
  chu_ky: 'Chỗ ký tên',
  ma_vach: 'Mã vạch của phiếu',
} as const;
export type Hien = keyof typeof HIEN;
export interface MauIn {
  kho: 'K80' | 'K58' | 'A5' | 'A4';
  co_chu: number;
  tieu_de: string;
  dau: string;
  cuoi: string;
  hien: Hien[];
}
export const mauMacDinh = (kho: 'K80' | 'A5'): MauIn => ({
  kho,
  co_chu: 12,
  tieu_de: '',
  dau: '',
  cuoi: '',
  hien: ['don_gia', 'giam_gia', 'ghi_chu', 'lo', 'bao_hanh'],
});
