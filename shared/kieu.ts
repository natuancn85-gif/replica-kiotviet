// Hình dạng dữ liệu máy chủ trả về, dùng chung cho máy chủ và giao diện.
// Số tiền là số nguyên (number); số lượng, giá vốn, giá trị kho là chữ số thập phân (string) để không mất số lẻ.
// Ô có dấu ? là ô bị giấu với người không có quyền xem, hoặc chỉ có ở một vài câu trả lời.

import type { MucLuong } from './cong.ts';
import type { NoiCuaPhieu, NoiCuaQuy } from './kieu-noi.ts';

/** Dòng tổng của một bảng: tiền là số, số lượng là chữ. */
export type DongTong = Record<string, number | string | null>;

/** Lô hoặc serial của một dòng hàng. */
export interface LoCuaDong {
  id: string;
  so_lo: string;
  han_dung: string | null;
  so_luong: number;
}
export interface ThanhPhan {
  hang_hoa_id: string;
  ma: string;
  ten: string;
  so_luong: string;
  don_vi?: string;
  ton?: string;
}

export interface DongPhieu {
  id: string;
  chung_tu_id: string;
  thu_tu: number;
  hang_hoa_id: string;
  don_vi_id: string;
  ten_don_vi: string;
  quy_doi: string;
  so_luong: string;
  don_gia: number;
  giam_gia: number;
  thanh_tien: number;
  giam_phan_bo: number;
  phi_phan_bo: number;
  gia_tri_von?: string;
  ton_luc_dem: string | null;
  dong_goc_id: string | null;
  so_da_tra: string;
  tien_da_tra: number;
  /** Phiếu chuyển nhận thiếu: số thực nhận. Trống là nhận đủ. */
  sl_nhan: string | null;
  ghi_chu: string;
  bao_hanh: number;
  bao_tri: number;
  lo_tam: { id?: string; so_lo?: string; han_dung?: string | null; so_luong: number }[] | null;
  thue: string;
  tien_thue: number;
  /** Dòng hàng tặng theo chương trình khuyến mại này. */
  qua_km_id: string | null;
  ma: string;
  ten: string;
  loai_hang: string;
  theo_doi: string;
  lo: LoCuaDong[] | null;
  /** Phần lô, serial của dòng bán hoặc nhập còn trả lại được. */
  lo_con: LoCuaDong[] | null;
  /** Tên đơn vị cơ bản của hàng; số lượng lô luôn tính theo đơn vị này. */
  don_vi_goc: string;
  thanh_phan: { ma: string; ten: string; so_luong: number }[] | null;
}

/** Một phiếu trong danh sách. */
export interface Phieu {
  id: string;
  khoa_lap: string;
  loai: string;
  ma: string;
  trang_thai: string;
  chi_nhanh_id: string;
  chi_nhanh_den_id: string | null;
  doi_tac_id: string | null;
  goc_id: string | null;
  thay_cho_id: string | null;
  bang_gia_id: string | null;
  nguoi_tao_id: string;
  nguoi_ban_id: string | null;
  thoi_gian: string;
  tien_hang: number;
  giam_gia: number;
  /** Phiếu trả hàng: phí trả hàng bớt `thu_khac_hoan`, nên có thể âm. */
  phu_phi: number;
  thu_khac_hoan: number;
  tong: number;
  da_tra: number;
  khach_dua: number;
  tru_no: number;
  so_ngoai: string;
  ly_do: string;
  ghi_chu: string;
  huy_luc: string | null;
  huy_boi_id: string | null;
  huy_ly_do: string;
  nhan_luc: string | null;
  nhan_boi_id: string | null;
  tao_luc: string;
  coc_con: number;
  tru_coc: number;
  hen_ngay: string | null;
  mat_mang_luc: string | null;
  khuyen_mai: string;
  diem_muc: number;
  diem_dung: number;
  kenh: string;
  voucher_id: string | null;
  chi_phi_khac: number;
  /** Phiếu nhập lưu tạm: cách trả tiền đã chọn. */
  tra_tam: { phuong_thuc: string; tai_khoan_id: string | null } | null;
  doi_cung_id: string | null;
  tien_thue: number;
  /** Lần đổi gần nhất sau khi lập; trống là chưa đổi. */
  sua_luc: string | null;
  /** Người nhập, đặt, trả, xuất, kiểm; trống là người lập phiếu. */
  nguoi_lam_id: string | null;
  /** Lúc và người lưu tạm lần đầu; trống khi phiếu lập một lần là xong. */
  lap_tam_luc: string | null;
  lap_tam_boi_id: string | null;
  /** Phiếu XH: trống là xuất hủy, noi_bo là xuất dùng nội bộ. */
  loai_xuat: '' | 'noi_bo';
  /** Phiếu xuất dùng nội bộ: phụ tùng của phiếu sửa chữa này. */
  sua_chua_id: string | null;
  /** Đơn đặt hàng nhập: đặt cho đơn này của khách. */
  cho_don_id: string | null;
  nguoi_nhan: string;
  khoan_phu: KhoanPhuPhieu[];
  giao_dat: GiaoDat | null;
  doi_tac: string | null;
  nguoi_tao: string;
  nguoi_ban: string | null;
  chi_nhanh: string;
  chi_nhanh_den: string | null;
  ma_goc: string | null;
}
export type LoaiKhoan = 'thu_khac' | 'chi_phi_ncc' | 'chi_phi_khac';
/** Tên và số tiền của một khoản nằm trong ô thu khác, chi phí nhập. */
export interface KhoanPhuPhieu {
  ten: string;
  so_tien: number;
  loai: LoaiKhoan;
}
/** Số liệu của một hàng để lập phiếu mua, phiếu kho. */
export interface HangCuaPhieu {
  don_vi_id: string;
  hang_hoa_id: string;
  ma: string;
  ten: string;
  ma_vach: string | null;
  loai: string;
  theo_doi: string;
  don_vi: string;
  quy_doi: string;
  don_vi_goc: string;
  la_goc: boolean;
  gia_ban: number;
  thue: string;
  thuong_hieu: string;
  co_anh: boolean;
  anh_ban: number;
  ton: string;
  /** Giá vốn một đơn vị cơ bản. Không có khi không được xem giá vốn. */
  gia_von?: string;
  /** Tồn ở chi nhánh nhận hàng chuyển. */
  ton_den?: string | null;
  /** Còn phải giao cho khách, và còn chờ nhà cung cấp giao, theo đơn vị cơ bản. */
  dat_khach: string;
  dat_ncc: string;
  /** Lần nhập gần nhất của ai cũng được, và của đúng nhà cung cấp đang chọn. Không có khi không xem được phiếu nhập của người khác. */
  nhap_cuoi?: LanNhap | null;
  ncc_cuoi?: LanNhap | null;
}
/** Giá một đơn vị cơ bản ở một lần nhập, sau mọi khoản giảm. */
export interface LanNhap {
  phieu_id: string;
  ma: string;
  luc: string;
  ncc: string | null;
  gia: number | null;
}
/** Một món hàng của một phiếu trong file Xuất chi tiết. Phiếu kho không có các ô tiền. */
export interface DongXuatChiTiet {
  id: string;
  ma: string;
  thoi_gian: string;
  trang_thai: string;
  chi_nhanh: string;
  chi_nhanh_den: string | null;
  ma_goc: string | null;
  doi_tac_ma: string | null;
  doi_tac: string | null;
  doi_tac_sdt: string | null;
  nguoi_lap: string;
  nguoi_ban: string | null;
  ghi_chu: string;
  ma_hang: string;
  ten_hang: string;
  thuong_hieu: string;
  nhom: string | null;
  ten_don_vi: string;
  so_luong: string;
  sl_nhan: string | null;
  ghi_chu_hang: string;
  don_gia?: number;
  giam_gia?: number;
  giam_phan_bo?: number;
  thanh_tien?: number;
  tien_thue?: number;
  ton_luc_dem: string | null;
  gia_tri_von?: string | null;
  so_lo: string | null;
}
/** Một dòng của danh mục thu khác, chi phí nhập. */
export interface KhoanPhu {
  id: string;
  loai: LoaiKhoan;
  ma: string;
  ten: string;
  kieu: 'tien' | 'phan_tram';
  muc: string;
  tu_dong: boolean;
  hoat_dong: boolean;
}
/** Nơi giao ghi sẵn trên đơn đặt hàng. */
export interface GiaoDat {
  nguoi_nhan: string;
  sdt: string;
  dia_chi: string;
  khu_vuc: string;
  phuong_xa: string;
  doi_tac_id?: string | null;
  /** Tên, mã của bên giao và người giao: máy chủ điền lúc xem phiếu. */
  doi_tac?: string | null;
  doi_tac_ma?: string | null;
  phi?: number;
  ma_van_don?: string;
  /** Gam. Trống là cộng theo hàng lúc giao. */
  trong_luong?: number;
  dai?: number;
  rong?: number;
  cao?: number;
  khai_gia?: number;
  dich_vu?: DichVuGiao;
  nguoi_giao_id?: string | null;
  nguoi_giao?: string | null;
  nguoi_giao_ma?: string | null;
}
/** Phiếu kho gửi cho người không được xem giá vốn thì hai ô tiền này là null. */
export type AnTien<T extends Phieu> = Omit<T, 'tong' | 'tien_hang'> & { tong: number | null; tien_hang: number | null };
export interface PhieuTrongDanhSach extends Phieu {
  /** Đơn đặt có ghi sẵn nơi giao; địa chỉ thì xem ở chi tiết. */
  co_giao: boolean;
  ma_tra: string | null;
  so_mat_hang: number;
  /** Phiếu trả hàng: mã vận đơn của hóa đơn đã bán. */
  van_don_ban?: string | null;
  goc_loai: string | null;
  /** Phiếu lập ra từ phiếu này: hóa đơn của đơn đặt, phiếu trả của hóa đơn. */
  phieu_con: { id: string; ma: string }[] | null;
  /** Lúc và người lập phiếu lần đầu, kể cả lúc còn là phiếu tạm. */
  lap_luc: string;
  nguoi_lap: string;
  cap_nhat_luc: string;
  nguoi_lam: string;
  nhan_boi: string | null;
  so_luong: string;
  con_no: number;
  /** Số ngày từ lúc lập đến nay của đơn chưa xong. */
  so_ngay_cho: number | null;
  da_tra_ncc: number;
  bang_gia: string | null;
  giao_luc: string | null;
  doi_tac_ma: string | null;
  doi_tac_sdt: string | null;
  doi_tac_email: string | null;
  doi_tac_dia_chi: string | null;
  doi_tac_khu_vuc: string | null;
  doi_tac_ngay_sinh: string | null;
  /** Phiếu kiểm kho, theo đơn vị cơ bản. Giá trị trống khi không được xem giá vốn. */
  sl_thuc: string | null;
  gt_thuc?: number | null;
  sl_tang: string | null;
  sl_giam: string | null;
  gt_tang?: number | null;
  gt_giam?: number | null;
  /** Phiếu chuyển đã nhận. */
  sl_nhan: string | null;
  gt_nhan?: number | null;
}

export type DichVuGiao = 'thuong' | 'nhanh' | 'trong_ngay';
export interface GiaoCuaPhieu {
  chung_tu_id: string;
  doi_tac_id: string | null;
  doi_tac: string | null;
  doi_tac_ma: string | null;
  nguoi_nhan: string;
  sdt: string;
  dia_chi: string;
  ma_van_don: string;
  phi: number;
  thu_ho: number;
  hen_giao: string | null;
  ghi_chu: string;
  trang_thai: string;
  sua_luc: string;
  khu_vuc: string;
  phuong_xa: string;
  /** Gam. */
  trong_luong: string;
  /** Kích thước gói hàng, cm. */
  dai: string;
  rong: string;
  cao: string;
  khai_gia: number;
  dich_vu: DichVuGiao;
  /** Nhân viên đi giao. */
  nguoi_giao_id: string | null;
  nguoi_giao: string | null;
  nguoi_giao_ma: string | null;
  /** Lúc giao xong thật; trống khi chưa giao xong. */
  giao_luc: string | null;
}
export interface TienCuaPhieu {
  id: string;
  ma: string;
  chieu: string;
  so_tien: number;
  phuong_thuc: string;
  tai_khoan_id: string;
  tai_khoan: string;
  thoi_gian: string;
  nguoi_tao: string;
  da_huy: boolean;
  dao_cua_id: string | null;
  /** Tiền ngân hàng báo đã về cho phiếu này. Trống khi chưa bật theo dõi tiền chuyển khoản. */
  da_ve: number | null;
}
/** Một khoản tiền ngân hàng báo về. */
export interface DongTienVe {
  id: string;
  nguon: 'sms' | 'tay';
  thoi_gian: string;
  luc_ngan_hang: string | null;
  so_tien: number;
  /** Phần chưa khớp với phiếu thu nào. */
  con: number;
  noi_dung: string;
  duoi_tai_khoan: string;
  tai_khoan: string | null;
  tai_khoan_id: string | null;
  nguoi_tao: string | null;
  bo_qua_ly_do: string;
  bo_qua_boi: string | null;
  ly_do: string;
  khop: {
    phieu_id: string;
    ma: string;
    chung_tu_id: string | null;
    ma_chung_tu: string | null;
    so_tien: number;
    nguoi: string | null;
    luc: string;
  }[];
}
interface PhieuChoTien {
  id: string;
  ma: string;
  thoi_gian: string;
  so_tien: number;
  da_ve: number;
  tai_khoan: string;
  chung_tu_id: string | null;
  ma_chung_tu: string | null;
  khach: string;
}
/** Phiếu thu chuyển khoản có thể là của khoản tiền đang xem. */
export interface GoiYTien extends PhieuChoTien {
  dung_ma: boolean;
}
/** Phiếu thu chuyển khoản chưa thấy đủ tiền. */
export interface CanhBaoTien extends PhieuChoTien {
  loai: string;
  tai_khoan_id: string;
  /** Hồ sơ người chuyển, để mở ra gọi hỏi. Khách lẻ thì trống. */
  khach_ma: string | null;
  khach_loai: string | null;
  nguoi_tao: string | null;
  trang_thai: 'cho' | 'chua_ve' | 'thieu';
  xem_ly_do: string | null;
  xem_boi: string | null;
  xem_luc: string | null;
}
/** Một phiếu mở ra xem đủ. */
export interface PhieuDayDu extends Phieu {
  /** Ba ô `huy_` là hóa đơn điều chỉnh lập sau khi phiếu này bị hủy. */
  hoa_don_dt: { ky_hieu: string; so: string; ngay: string; huy_ky_hieu: string | null; huy_so: string | null; huy_ngay: string | null } | null;
  /** Hóa đơn điện tử của phiếu này phải điều chỉnh hoặc thay thế mà chưa ghi số. */
  phai_dieu_chinh: boolean;
  doi_tac_ma: string | null;
  doi_tac_sdt: string | null;
  doi_tac_dia_chi: string | null;
  doi_tac_no: number | null;
  doi_tac_diem: number | null;
  chi_nhanh_dia_chi: string;
  chi_nhanh_sdt: string;
  huy_boi: string | null;
  nhan_boi: string | null;
  bang_gia: string | null;
  lap_luc: string;
  nguoi_lap: string;
  nguoi_lam: string;
  giao: GiaoCuaPhieu | null;
  doi_cung: { id: string; ma: string; loai: string } | null;
  voucher: { ma: string; kieu: string; giam: number; giam_toi_da: number; don_tu: number } | null;
  /** Mọi voucher khách đã đưa cho hóa đơn này. */
  voucher_ds: (PhieuGiam & { giam_that: number })[];
  /** Voucher cửa hàng tặng kèm hóa đơn này. */
  voucher_tang: {
    ma: string;
    ten: string;
    den_ngay: string;
    hoat_dong: boolean;
    da_dung: boolean;
    dung_o: string | null;
    dung_o_id: string | null;
    het_vi_tra: boolean;
  }[];
  dong: DongPhieu[];
  quy: TienCuaPhieu[];
  dich_vu?: ChiTietDichVu | null;
  tra: { id: string; loai: string; ma: string; tong: number; giam_gia: number; thu_khac_hoan: number; thoi_gian: string; trang_thai: string }[];
  /** Phiếu sửa chữa, hóa đơn thay thế, đơn gộp, đơn đặt nhà cung cấp, điểm, khuyến mại nối với phiếu này. */
  noi: NoiCuaPhieu;
}

/** Voucher tra ở quầy. Voucher thuộc đợt thì có thêm bốn ô cuối. */
export interface PhieuGiam {
  ma: string;
  kieu: string;
  giam: number;
  giam_toi_da: number;
  don_tu: number;
  dot?: string;
  gop?: boolean;
  /** Trong đơn phải có một trong các hàng, nhóm hàng này; cả hai trống là không cần. */
  hang_ids?: string[];
  nhom_ids?: string[];
}
/** Món được tặng hoặc được giảm giá của một chương trình khuyến mại. */
export interface MonKm {
  don_vi_id: string;
  hang_hoa_id: string;
  ma: string;
  ten: string;
  don_vi: string;
  con_ban: boolean;
}
export interface DongVoucher {
  id: string;
  ma: string;
  dot: string;
  dot_id: string | null;
  ma_dot: string | null;
  dot_chay: boolean | null;
  kieu: string;
  giam: number;
  giam_toi_da: number;
  don_tu: number;
  tu_ngay: string | null;
  /** Trống là tính từ ngày phát hành, mà mã này chưa phát hành. */
  den_ngay: string | null;
  hieu_luc_ngay: number;
  so_lan: number;
  da_dung: number;
  da_het: boolean;
  hoat_dong: boolean;
  het_han: boolean;
  phat_hanh_luc: string | null;
  dung_luc: string | null;
  gia_ban: number;
  da_ban: boolean;
  /** Tên khách và mã hóa đơn chỉ có khi thuộc chi nhánh đang xem. */
  nguoi_mua: string | null;
  nguoi_mua_ma: string | null;
  co_khach: boolean;
  chung_tu_id: string | null;
  ma_hoa_don: string | null;
  tang_kem: string | null;
  tang_cho_id: string | null;
  /** Phiếu thu tiền bán mã này. */
  phieu_ban: { id: string; ma: string } | null;
  /** Hóa đơn được tặng kèm voucher này đã có phiếu trả hàng. */
  kem_da_tra: boolean;
  nguoi_tao: string | null;
  ghi_chu: string;
}
export interface DotVoucher {
  id: string;
  ma: string;
  ten: string;
  kieu: 'tien' | 'phan_tram';
  giam: number;
  giam_toi_da: number;
  don_tu: number;
  tu_ngay: string | null;
  den_ngay: string | null;
  hieu_luc_ngay: number;
  nhom_ids: string[];
  hang_ids: string[];
  nhom_khach: string[];
  chi_nhanh_ids: string[] | null;
  gop: boolean;
  ghi_chu: string;
  hoat_dong: boolean;
  het_han: boolean;
  nguoi_tao: string | null;
  so_luong: number;
  da_phat: number;
  da_dung: number;
  con_lai: number;
  hang: { id: string; ma: string; ten: string }[];
  nhom: { id: string; ten: string }[];
}

/** Thông tin riêng để xuất hóa đơn; ô không ghi thì không có. */
export type XuatHd = Partial<
  Record<
    | 'ten_nguoi_mua'
    | 'ten_cong_ty'
    | 'ma_so_thue'
    | 'dia_chi'
    | 'khu_vuc'
    | 'phuong_xa'
    | 'cccd'
    | 'ho_chieu'
    | 'email'
    | 'sdt'
    | 'ngan_hang'
    | 'so_tai_khoan',
    string
  >
>;
/** Một nơi nhận hàng khác của khách. */
export interface NoiNhan {
  ten: string;
  sdt: string;
  dia_chi: string;
  khu_vuc: string;
  phuong_xa: string;
}
/** Khách, nhà cung cấp hoặc bên giao hàng. */
export interface DoiTac {
  id: string;
  loai: string;
  chi_nhanh_id: string;
  ma: string;
  ten: string;
  sdt: string;
  dia_chi: string;
  email: string;
  ma_so_thue: string;
  nhom: string;
  ghi_chu: string;
  no: number;
  diem: number;
  no_toi_da: number;
  hoat_dong: boolean;
  tao_luc: string;
  sdt2: string;
  ngay_sinh: string | null;
  gioi_tinh: string;
  facebook: string;
  khu_vuc: string;
  phuong_xa: string;
  loai_khach: string;
  ten_cong_ty: string;
  cccd: string;
  phu_trach_id: string | null;
  nguoi_tao_id: string | null;
  /** Nhóm thêm, chỉ để lọc và xem; giảm giá, bảng giá vẫn theo `nhom`. */
  nhom_phu: string[];
  xuat_hd: XuatHd;
  dia_chi_khac: NoiNhan[];
  /** Ghi ở hồ sơ khách: người này cũng là nhà cung cấp nào. */
  cung_la_id: string | null;
  co_anh: boolean;
  /** Đổi mỗi lần đổi ảnh, gắn vào địa chỉ ảnh để trình duyệt không giữ ảnh cũ. */
  anh_ban: string;
  nhom_giam: string | null;
  nhom_bang_gia: string | null;
  nhom_bang_gia_ten?: string | null;
  /** Tiền đang nhờ bên giao thu, không tính vào hạn mức nợ. Chỉ có ở khách được đặt hạn mức. */
  cho_thu_ho?: number;
  tong_mua: number;
}
/** Người vừa là khách vừa là nhà cung cấp: hồ sơ bên kia. */
export interface HoSoBenKia {
  id: string;
  ma: string;
  ten: string;
  no: number;
}
/** Một dòng của danh sách đối tác, kèm các ô tính ra. */
export interface DoiTacTrongDanhSach extends DoiTac {
  nguoi_tao: string | null;
  phu_trach: string | null;
  gd_cuoi: string | null;
  so_ngay_no: number | null;
  tong_ban: number;
  /** Tổng bán trong khoảng ngày đang lọc; không lọc theo ngày thì không có. */
  ban_ky?: number;
  cung_la: HoSoBenKia | null;
}
/** Điều kiện lọc danh sách khách, nhà cung cấp; nhóm theo điều kiện lưu đúng bộ này. */
export interface DieuKienKhach {
  nhom?: string;
  no_tu?: number;
  no_den?: number;
  ngay_no_tu?: number;
  ngay_no_den?: number;
  mua_tu?: number;
  mua_den?: number;
  mua_tu_ngay?: string;
  mua_den_ngay?: string;
  tao_tu?: string;
  tao_den?: string;
  gd_tu?: string;
  gd_den?: string;
  nguoi_tao?: string;
  phu_trach?: string;
  loai_khach?: string;
  gioi_tinh?: string;
  sinh_nhat?: string;
  khu_vuc?: string;
  mua_trong_ngay?: number;
  vang_ngay?: number;
  moi_trong_ngay?: number;
  /** Khách đã đồng ý nhận tin Zalo hay chưa: co, khong. */
  zalo?: string;
}
/** Nhóm khách theo điều kiện. Mẫu có sẵn thì `mau` là true và không sửa được. */
export interface NhomDieuKien {
  id: string;
  ten: string;
  dieu_kien: DieuKienKhach;
  ghi_chu: string;
  mau: boolean;
  so_khach: number | null;
}

/** Một mặt hàng trong danh sách. */
export interface Hang {
  id: string;
  ma: string;
  ten: string;
  loai: string;
  nhom_id: string | null;
  nhom: string | null;
  thuong_hieu: string;
  vi_tri: string;
  mo_ta: string;
  ton_min: string;
  ton_max: string;
  hoat_dong: boolean;
  tao_luc: string;
  theo_doi: string;
  san_xuat: boolean;
  bao_hanh: number;
  bao_tri: number;
  co_anh: boolean;
  /** Đổi mỗi lần sửa hàng, gắn vào địa chỉ ảnh để trình duyệt không giữ ảnh cũ. */
  anh_ban: number;
  cung_loai: string | null;
  thue: string;
  don_vi_id: string;
  don_vi: string;
  gia_ban: number;
  ma_vach: string | null;
  ton: string;
  gia_von?: string;
  gia_tri?: string;
  /** Gam. */
  trong_luong: string;
  ban_truc_tiep: boolean;
  /** Đơn vị cơ bản có bán lẻ được không. */
  goc_truc_tiep: boolean;
  tich_diem: boolean;
  mau_ghi_chu: string;
  thuoc_tinh: ThuocTinh[];
  /** Trống: bán ở mọi chi nhánh. */
  chi_nhanh_ids: string[] | null;
  chi_nhanh: string | null;
  ban_o_day: boolean;
  /** Trống: hàng có từ trước khi app ghi người tạo. */
  nguoi_tao: string | null;
  sao?: boolean;
  so_anh: number;
  /** Còn phải giao cho khách, còn chờ nhà cung cấp giao, ở chi nhánh đang xem, theo đơn vị cơ bản. */
  dat_khach: string;
  dat_ncc: string;
  /** Tồn còn đủ bán khoảng mấy ngày; trống là 30 ngày qua không bán. */
  con_ngay: number | null;
}
export interface ThuocTinh {
  ten: string;
  gia_tri: string;
}
/** Nhóm hàng, xếp cha trước con sau. */
export interface NhomHang extends MaTen {
  cha_id: string | null;
  /** 1 là nhóm ngoài cùng. */
  cap: number;
  /** Tên đủ từ nhóm ngoài cùng, để phân biệt khi chọn. */
  duong: string;
  /** Số hàng nằm thẳng trong nhóm, không kể nhóm con. */
  so_hang: number;
  /** Số hàng của nhóm và mọi nhóm con. */
  so_hang_ca: number;
}
/** Tên đang ghi trên hàng, kèm số hàng đang dùng. */
export interface NhanHang {
  ten: string;
  so_hang: number;
}
export interface DanhMucHang {
  thuong_hieu: NhanHang[];
  vi_tri: NhanHang[];
  don_vi: NhanHang[];
  thuoc_tinh: (NhanHang & { gia_tri: NhanHang[] })[];
}
/** Một dòng ở màn Bảng giá. `gia` theo mã bảng giá; bảng không có giá riêng cho đơn vị này thì không có khóa. */
export interface DongGia {
  don_vi_id: string;
  ma: string;
  ten: string;
  don_vi: string;
  loai: string;
  quy_doi: string;
  gia_chung: number;
  gia: Record<string, number | null>;
  ton: string;
  gia_von?: string;
  gia_nhap_cuoi?: string | null;
}

/** Một đơn vị bán được, trả về khi tìm hàng. */
export interface HangTim {
  don_vi_id: string;
  hang_hoa_id: string;
  nhom_id: string | null;
  ma: string;
  ten: string;
  loai: string;
  theo_doi: string;
  san_xuat: boolean;
  bao_hanh: number;
  thue: string;
  co_anh: boolean;
  don_vi: string;
  /** Tên đơn vị cơ bản; danh mục lưu sẵn cho lúc mất mạng không có. */
  don_vi_goc?: string;
  quy_doi: string;
  la_goc: boolean;
  gia_ban: number;
  ma_vach: string | null;
  ton: string;
  gia_von?: string;
  thuoc_tinh: ThuocTinh[];
  /** Chữ tự điền vào ghi chú dòng khi bán, đặt hàng. */
  mau_ghi_chu: string;
  tich_diem: boolean;
  /** Bán lẻ được ở quầy của chi nhánh này. */
  ban_duoc: boolean;
  /** Còn phải giao cho khách, còn chờ nhà cung cấp giao, theo đơn vị cơ bản như `ton`. */
  dat_khach: string;
  dat_ncc: string;
  lo: Omit<LoCuaDong, 'so_luong'> | null;
  trung_ma: boolean;
  tong_so: number;
}

/** Phiếu thu, phiếu chi. */
export interface PhieuQuy {
  id: string;
  khoa_lap: string;
  ma: string;
  chi_nhanh_id: string;
  tai_khoan_id: string;
  tai_khoan: string;
  chieu: string;
  so_tien: number;
  loai: string;
  phuong_thuc: string;
  dien_giai: string;
  doi_tac_id: string | null;
  nguoi: string;
  chung_tu_id: string | null;
  ma_chung_tu: string | null;
  dao_cua_id: string | null;
  hach_toan: boolean;
  da_huy: boolean;
  nguoi_tao_id: string;
  nguoi_tao: string;
  thoi_gian: string;
  nhan_vien_id: string | null;
  bang_luong_id: string | null;
  /** Tiền tính vào ca của người này; trống là người lập phiếu. */
  ca_cua_id: string | null;
  loai_thu_chi_id: string | null;
  doi_tuong: string;
  nguoi_nop_id: string | null;
  nguoi_lam_id: string | null;
  ghi_chu: string;
  chuyen_tu_id: string | null;
}
/** Một dòng ở màn Sổ quỹ: thêm tên và thông tin người nộp, nhận lấy từ hồ sơ của họ. */
export interface PhieuQuyXem extends PhieuQuy {
  so_tai_khoan: string;
  /** Người thu, chi; không ghi riêng thì là người lập. */
  nguoi_lam: string;
  loai_thu_chi: string | null;
  /** Nội dung ngân hàng báo về, của tin đã khớp với phiếu này. */
  noi_dung_ck: string | null;
  /** Đối tượng, suy cả ra cho phiếu do máy ghi. */
  nhom_nguoi: string;
  ma_nguoi: string | null;
  sdt_nguoi: string | null;
  dia_chi_nguoi: string | null;
}
/** Chi tiết một phiếu thu, chi, dùng để xem và in. */
export interface PhieuQuyDayDu extends PhieuQuyXem {
  chi_nhanh: string;
  chi_nhanh_dia_chi: string;
  chi_nhanh_sdt: string;
  /** Phiếu kia của lần chuyển quỹ. */
  cap: { id: string; ma: string; tai_khoan_id: string; tai_khoan: string } | null;
  /** Phiếu này sinh ra từ việc gì. */
  noi: NoiCuaQuy;
  /** Người đang xem có quyền hủy phiếu này. Phiếu còn hủy được hay không thì xem các ô khác. */
  duoc_huy: boolean;
}
export interface LoaiThuChi {
  id: string;
  chieu: 'thu' | 'chi';
  ten: string;
  hach_toan: boolean;
  ghi_chu: string;
  hoat_dong: boolean;
  so_phieu: number;
}
/** Người nộp, nhận tiền không phải khách, nhà cung cấp hay nhân viên. */
export interface NguoiNop {
  id: string;
  ma: string;
  ten: string;
  sdt: string;
  dia_chi: string;
  ghi_chu: string;
  hoat_dong: boolean;
}
/** Kết quả tìm người để ghi lên phiếu thu, chi, phiếu mua dịch vụ. */
export interface NguoiTim {
  id: string;
  ma: string;
  ten: string;
  sdt?: string | null;
}
/** Một dòng ở màn Mua dịch vụ. */
export interface PhieuDichVu {
  id: string;
  ma: string;
  thoi_gian: string;
  trang_thai: string;
  loai_thu_chi_id: string;
  loai_chi: string;
  hach_toan: boolean;
  doi_tuong: string;
  doi_tac_id: string | null;
  /** Người trong danh bạ nộp nhận, khi không trả cho nhà cung cấp. */
  nguoi_nop_id: string | null;
  ma_nguoi: string | null;
  nguoi: string;
  sdt_nguoi: string | null;
  dia_chi_nguoi: string | null;
  tong: number;
  da_tra: number;
  con_no: number;
  so_ngoai: string;
  ghi_chu: string;
  nguoi_tao: string;
  nguoi_lam: string;
}
/** Phần riêng của phiếu mua dịch vụ trong chi tiết chứng từ. */
export interface ChiTietDichVu extends PhieuDichVu {
  /** Các lần trả nợ nhà cung cấp này kể từ khi lập phiếu. */
  tra_sau: { id: string; ma: string; so_tien: number; thoi_gian: string }[];
}
// ---------------------------------------------------------------- báo cáo

/** Số bán trong kỳ. Giá vốn và lợi nhuận bị giấu với người không có quyền xem. */
export interface SoBanKy {
  doanh_thu: number;
  tien_ban: number;
  tien_tra: number;
  so_hoa_don: number;
  so_phieu_tra: number;
  gia_von?: number;
  loi_nhuan?: number;
}
/** Kết quả kinh doanh của một kỳ. */
export interface SoTaiChinh {
  doanh_thu: number;
  tien_ban: number;
  tien_tra: number;
  gia_von: number;
  lai_gop: number;
  xuat_huy: number;
  xuat_noi_bo: number;
  lech_kiem_kho: number;
  chenh_gia_von: number;
  chiet_khau_cho_khach: number;
  phi_giao: number;
  chi_phi: number;
  mua_dich_vu: number;
  /** Tiền sửa chữa đã thu và phần ghi nợ, khi khách lấy máy. */
  tien_sua: number;
  thu_khac: number;
  chiet_khau_duoc_huong: number;
  loi_nhuan: number;
}
export interface CotTaiChinh extends SoTaiChinh {
  ten: string;
  tu: string;
  den: string;
}
/** Hóa đơn, phiếu trả, đơn đặt trong báo cáo. `dau` là số lần tính vào kỳ: 1, 0 (đã hủy), -1 (phiếu kỳ trước bị hủy trong kỳ này). */
export interface PhieuBaoCao {
  id: string;
  ma: string;
  loai: string;
  thoi_gian: string;
  trang_thai: string;
  huy_luc: string | null;
  dau: number;
  doi_tac: string | null;
  doi_tac_ma: string | null;
  nguoi_ban: string | null;
  nguoi_tao: string;
  bang_gia_id: string | null;
  bang_gia: string | null;
  kenh: string;
  goc_id: string | null;
  ma_goc: string | null;
  /** Trống khi phiếu trả không có hóa đơn gốc. */
  giao: boolean | null;
  so_luong: string;
  tien_hang: number;
  giam_dong: number;
  giam_gia: number;
  /** Phiếu trả hàng: phí trả hàng bớt `thu_khac_hoan`, nên có thể âm. */
  phu_phi: number;
  thu_khac_hoan: number;
  tong: number;
  da_tra: number;
  /** Phần của riêng món, nhóm hàng đang xem trong phiếu. Chỉ có khi đang lọc theo hàng. */
  sl_rieng?: string;
  tien_rieng?: number;
}
export interface PhieuQuyBaoCao {
  id: string;
  ma: string;
  thoi_gian: string;
  chieu: string;
  so_tien: number;
  loai: string;
  loai_thu_chi_id: string | null;
  loai_thu_chi: string | null;
  phuong_thuc: string;
  tai_khoan_id: string;
  tai_khoan: string;
  nguoi: string;
  nguoi_nop_id: string | null;
  nhom_nguoi: string;
  ma_nguoi: string | null;
  dien_giai: string;
  nguoi_tao: string;
  nguoi_lam: string;
  da_huy: boolean;
  la_huy: boolean;
}
/**
 * Phiếu đứng sau một con số của báo cáo. `so_tien`: tiền của phiếu nhập, phiếu dịch vụ, hay giá trị hàng ra khỏi kho; trống khi không được xem giá vốn.
 * Phiếu nhập, trả nhập đang lọc theo hàng thì `so_luong`, `tien_rieng` là phần của riêng hàng đó.
 */
export interface PhieuNguon {
  id: string;
  ma: string;
  loai: string;
  thoi_gian: string;
  trang_thai: string;
  dau: number;
  doi_tac_loai: string | null;
  doi_tac_ma: string | null;
  doi_tac: string | null;
  /** Người nhận ghi trong danh bạ, ở phiếu mua dịch vụ. */
  nguoi_nop_id: string | null;
  nguoi_tao: string;
  ghi_chu: string;
  so_luong: string | null;
  so_tien?: number;
  tien_rieng: number | null;
}
/** Dòng sổ nợ của mọi người trong kỳ. */
export interface DongNoKy {
  id: number;
  thoi_gian: string;
  loai: string;
  doi_tuong: string;
  doi_tac_ma: string;
  doi_tac: string;
  ma: string;
  mo_phieu_id: string | null;
  phieu_id: string | null;
  sua_chua_id: string | null;
  da_huy: boolean | null;
  so_tien: number;
  /** Người đó còn nợ bao nhiêu sau dòng này. */
  du_cuoi: number;
  ghi_chu: string;
}
/** Dòng thẻ kho của kỳ, ở mọi hàng hoặc ở một hàng. */
export interface DongKhoKy {
  id: number;
  thoi_gian: string;
  loai: string;
  chung_tu_id: string | null;
  ma_chung_tu: string;
  doi_tac_loai: string | null;
  doi_tac_ma: string | null;
  doi_tac: string | null;
  ma: string;
  ten: string;
  so_luong: string;
  /** Giá trị theo giá vốn, chỉ gửi cho người được xem giá vốn. */
  gt_kho?: string;
  ton_cuoi: string;
}
/** Hàng ra khỏi quầy trong ngày. Hai số xuất trống khi đang lọc theo thứ mà phiếu xuất không có. */
export interface HangTrongNgay {
  id: string;
  ma: string;
  ten: string;
  don_vi: string;
  ban: string;
  tra: string;
  huy: string | null;
  dung: string | null;
  doanh_thu: number;
}
/** Một cặp hàng và người: khách hoặc nhân viên đã mua, bán hàng đó. */
export interface DongHangBan extends SoBanKy {
  id: string;
  ma: string;
  ten: string;
  nguoi_ma: string | null;
  nguoi: string;
  so_luong: string;
}
export interface DongNhapNcc {
  id: string;
  ma: string | null;
  ten: string;
  so_phieu: number;
  tien_hang: number;
  giam_gia: number;
  chi_phi: number;
  nhap: number;
  so_phieu_tra: number;
  tra: number;
  thuan: number;
}
export interface DongNhapHang {
  id: string;
  ma: string;
  ten: string;
  nguoi_ma: string | null;
  nguoi: string;
  so_phieu: number;
  sl_nhap: string;
  sl_tra: string;
  nhap: number;
  tra: number;
  thuan: number;
}
export interface DongGiaTriKho {
  id: string;
  ma: string;
  ten: string;
  nhom_id: string | null;
  nhom: string | null;
  don_vi: string;
  so_luong: string;
  gia_ban: number | null;
  tien_ban: string;
  gia_von?: string;
  gt_kho?: string;
}
/** Xuất nhập tồn chia theo loại phiếu. Đầu kỳ cộng mọi ô nhập, trừ mọi ô xuất thì ra cuối kỳ. */
export const LOAI_NHAP = ['nhap', 'khach_tra', 'chuyen_den', 'kiem_thua', 'san_xuat_vao', 'huy_vao', 'khai_dau'] as const;
export const LOAI_XUAT = ['ban', 'tra_nhap', 'chuyen_di', 'xuat_huy', 'xuat_dung', 'kiem_thieu', 'san_xuat_ra', 'huy_ra'] as const;
type OKho = 'dau' | (typeof LOAI_NHAP)[number] | (typeof LOAI_XUAT)[number] | 'cuoi';
export type DongKhoChiTiet = { id: string; ma: string; ten: string; don_vi: string } & Record<OKho, string> &
  Partial<Record<`gt_${OKho}` | 'gt_dieu_chinh', string>>;
export interface DongXuatHuy {
  id: string;
  ma: string;
  ten: string;
  don_vi: string;
  so_phieu: number;
  huy: string;
  dung: string;
  gt_huy?: string;
  gt_dung?: string;
}
/** Đặt = đã giao + còn lại + không giao nữa. */
export interface DongDatHang {
  id: string;
  ma: string;
  ten: string;
  don_vi: string;
  so_don: number;
  dat: string;
  da_giao: string;
  con_lai: string;
  thoi: string;
  gia_tri: number;
  tien_giao: number;
  tien_con: number;
}
export interface DongDonDat {
  id: string;
  ma: string;
  thoi_gian: string;
  trang_thai: string;
  hen_ngay: string | null;
  doi_tac: string;
  doi_tac_ma: string;
  nguoi_ban: string | null;
  dat: string;
  da_giao: string;
  con_lai: string;
  thoi: string;
  gia_tri: number;
  tien_giao: number;
  tien_con: number;
  tong: number;
  coc_con: number;
}
/** Một nhóm khách ở trang Phân tích: số khách và tiền đã mua trong kỳ. */
export interface NhomKhachMua {
  ten: string;
  so: number;
  tien: number;
}
/** Một khách trong danh sách mở ra từ một con số ở trang Phân tích. */
export interface KhachDaMua {
  id: string;
  ma: string;
  ten: string;
  /** Số hóa đơn và tiền mua trong kỳ, đã trừ hàng trả. */
  lan: number;
  mua: number;
  cuoi: string;
}
export interface KhachNoLau {
  id: string;
  ma: string;
  ten: string;
  no: number;
  so_ngay_no: number;
  gd_cuoi: string | null;
}
/** Dòng danh sách chỉ có mã và tên, để chọn. */
export interface MaTen {
  id: string;
  ten: string;
}

/** Phần mức lương của một nhân viên, cũng là nội dung của một mẫu lương. */
export interface MucCuaNguoi extends MucLuong {
  bang_hoa_hong_id: string | null;
}
/** Hồ sơ nhân viên. Ô có dấu ? chỉ gửi cho người được xem lương. */
export interface NhanVien extends Partial<Omit<MucCuaNguoi, 'loai_luong'>> {
  id: string;
  ma: string;
  ten: string;
  sdt: string;
  email: string;
  phong_ban: string;
  chuc_danh: string;
  ghi_chu: string;
  ngay_vao: string | null;
  chi_nhanh_id: string;
  chi_nhanh: string[];
  noi_tra: string;
  nguoi_dung_id: string | null;
  ten_dang_nhap: string | null;
  hoat_dong: boolean;
  loai_luong: MucLuong['loai_luong'];
  ma_cham_cong: string;
  ngay_sinh: string | null;
  gioi_tinh: string;
  dia_chi: string;
  khu_vuc: string;
  phuong_xa: string;
  facebook: string;
  co_anh: boolean;
  anh_ban: string;
  cccd?: string;
  so_tai_khoan?: string;
  ngan_hang?: string;
  chu_tai_khoan?: string;
  bang_hoa_hong?: string | null;
  mau_luong_id?: string | null;
  mau_luong?: string | null;
  /** Tiền đã ứng ở chi nhánh này mà chưa bảng lương nào trừ. */
  no_ung?: number;
}
export interface MauLuong {
  id: string;
  ten: string;
  muc: MucCuaNguoi;
  ghi_chu: string;
  bang_hoa_hong: string | null;
  /** Người đang làm ở chi nhánh này theo mẫu; trong đó mấy người có mức lương đang khác mẫu. */
  so_nguoi: number;
  so_lech: number;
  /** Người theo mẫu mà không làm ở chi nhánh này. */
  so_noi_khac: number;
}
/** Giá của một hàng, hoặc trung bình các hàng trong nhóm. Giá vốn chỉ có với người được xem giá vốn. */
export interface GiaHoaHong {
  gia_ban: number;
  gia_von?: number;
  so_hang: number;
}
export interface DuKienLuong {
  nhan_vien_id: string;
  so_ca: number;
  tong: number;
  con_khoan_thang: boolean;
}
/** Bảng lương của một tháng ở một chi nhánh, kèm những lần chốt và bỏ chốt. */
export interface KyLuong {
  ma: string;
  ten: string;
  tu: string;
  den: string;
  /** `ten` như trong câu lịch sử. `ma`: mã nhân viên, câu ghi từ bản 1.7.0 mới có. */
  lich_su: { thoi_gian: string; viec: 'chot' | 'bo_chot'; ten: string; ma: string | null; nguoi: string; thuc_nhan: string }[];
}
