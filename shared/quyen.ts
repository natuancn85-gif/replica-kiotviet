// Danh sách quyền. Thêm quyền mới thì thêm một dòng ở đây, máy chủ và màn hình phân quyền cùng đọc.
export const QUYEN = {
  'ban.tao': ['Bán hàng', 'Lập hóa đơn'],
  'ban.giam_gia': ['Bán hàng', 'Giảm giá, sửa giá bán'],
  'ban.no': ['Bán hàng', 'Cho khách nợ'],
  'tra_hang.tao': ['Bán hàng', 'Nhận trả hàng theo hóa đơn'],
  'tra_hang.nhanh': ['Bán hàng', 'Trả hàng không cần hóa đơn'],
  'giao_hang.sua': ['Bán hàng', 'Theo dõi giao hàng'],
  'bao_hanh.sua': ['Bán hàng', 'Bảo hành, sửa chữa'],
  'chung_tu.xem_het': ['Giao dịch', 'Xem phiếu của người khác'],
  'chung_tu.huy': ['Giao dịch', 'Hủy, sửa chứng từ đã hoàn thành'],
  'hang.xem': ['Hàng hóa', 'Xem danh sách hàng'],
  'hang.sua': ['Hàng hóa', 'Thêm, sửa, ngừng bán hàng'],
  'gia.sua': ['Hàng hóa', 'Sửa bảng giá'],
  'gia_von.xem': ['Hàng hóa', 'Xem giá vốn, lợi nhuận'],
  'nhap.tao': ['Mua hàng', 'Nhập hàng, trả hàng nhập'],
  'ncc.sua': ['Mua hàng', 'Quản lý và trả nợ nhà cung cấp'],
  'kho.kiem': ['Kho', 'Kiểm kho'],
  'kho.chuyen': ['Kho', 'Chuyển hàng'],
  'kho.xuat_huy': ['Kho', 'Xuất hủy, xuất nội bộ'],
  'kho.san_xuat': ['Kho', 'Sản xuất hàng'],
  'khach.sua': ['Khách hàng', 'Thêm, sửa khách hàng'],
  'khach.no': ['Khách hàng', 'Thu nợ, điều chỉnh nợ'],
  'khuyen_mai.sua': ['Khách hàng', 'Khuyến mại, voucher'],
  'quy.xem': ['Sổ quỹ', 'Xem sổ quỹ'],
  'quy.lap': ['Sổ quỹ', 'Lập và hủy phiếu thu, chi'],
  'bao_cao.xem': ['Báo cáo', 'Xem báo cáo'],
  'cham_cong.sua': ['Nhân viên', 'Hồ sơ, lịch làm, chấm công'],
  'luong.xem': ['Nhân viên', 'Mức lương, hoa hồng, trả lương'],
  'thiet_lap.sua': ['Thiết lập', 'Sửa thiết lập, người dùng, chi nhánh'],
} as const;

export type Quyen = keyof typeof QUYEN;
export const MOI_QUYEN = Object.keys(QUYEN) as Quyen[];
