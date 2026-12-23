// Hình dạng dữ liệu máy chủ trả về, dùng chung cho máy chủ và giao diện.
// Số tiền là số nguyên (number); số lượng, giá vốn, giá trị kho là chữ số thập phân (string) để không mất số lẻ.
// Ô có dấu ? là ô bị giấu với người không có quyền xem, hoặc chỉ có ở một vài câu trả lời.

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
  ghi_chu: string;
  bao_hanh: number;
  bao_tri: number;
  lo_tam: { id?: string; so_lo?: string; han_dung?: string | null; so_luong: number }[] | null;
  thue: string;
  tien_thue: number;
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
  phu_phi: number;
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
  doi_tac: string | null;
  nguoi_tao: string;
  nguoi_ban: string | null;
  chi_nhanh: string;
  chi_nhanh_den: string | null;
  ma_goc: string | null;
}
/** Phiếu kho gửi cho người không được xem giá vốn thì hai ô tiền này là null. */
export type AnTien<T extends Phieu> = Omit<T, 'tong' | 'tien_hang'> & { tong: number | null; tien_hang: number | null };
export interface PhieuTrongDanhSach extends Phieu {
  ma_tra: string | null;
  so_mat_hang: number;
}

export interface GiaoCuaPhieu {
  chung_tu_id: string;
  doi_tac_id: string | null;
  doi_tac: string | null;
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
}
export interface TienCuaPhieu {
  id: string;
  ma: string;
  chieu: string;
  so_tien: number;
  phuong_thuc: string;
  tai_khoan_id: string;
  tai_khoan: string;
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
  nguoi_tao: string | null;
  trang_thai: 'cho' | 'chua_ve' | 'thieu';
  xem_ly_do: string | null;
  xem_boi: string | null;
  xem_luc: string | null;
}
/** Một phiếu mở ra xem đủ. */
export interface PhieuDayDu extends Phieu {
  hoa_don_dt: { ky_hieu: string; so: string; ngay: string } | null;
  doi_tac_ma: string | null;
  doi_tac_sdt: string | null;
  doi_tac_dia_chi: string | null;
  doi_tac_no: number | null;
  doi_tac_diem: number | null;
  chi_nhanh_dia_chi: string;
  chi_nhanh_sdt: string;
  huy_boi: string | null;
  nhan_boi: string | null;
  giao: GiaoCuaPhieu | null;
  doi_cung: { id: string; ma: string; loai: string } | null;
  voucher: { ma: string; kieu: string; giam: number; giam_toi_da: number; don_tu: number } | null;
  dong: DongPhieu[];
  quy: TienCuaPhieu[];
  tra: { id: string; loai: string; ma: string; tong: number; giam_gia: number; thoi_gian: string; trang_thai: string }[];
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
  nhom_giam: string | null;
  nhom_bang_gia: string | null;
  tong_mua: number;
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
  gia: Record<string, number>;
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
}
/** Dòng danh sách chỉ có mã và tên, để chọn. */
export interface MaTen {
  id: string;
  ten: string;
}
