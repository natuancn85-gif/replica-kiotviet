// Hình dạng dữ liệu của các chỗ nối: đứng ở một khách, một hàng, một phiếu mà thấy mọi thứ liên quan tới nó.
// Ô có dấu ? là ô bị giấu với người không có quyền xem.

/** Một phiếu khác, đủ để ghi mã và bấm mở. */
export interface PhieuNoi {
  id: string;
  ma: string;
}
export interface PhieuNoiTt extends PhieuNoi {
  trang_thai: string;
}

/** Một lô, một serial, đủ để ghi số và bấm mở lịch sử. */
export interface SoLo {
  id: string;
  so_lo: string;
}

// ---------------------------------------------------------------- sửa chữa
/** Một phiếu sửa chữa trong danh sách. */
export interface PhieuSua {
  id: string;
  ma: string;
  doi_tac_id: string | null;
  dong_id: string | null;
  ten_hang: string;
  serial: string;
  tinh_trang: string;
  ket_qua: string;
  trong_bao_hanh: boolean;
  ky_thuat_id: string | null;
  hen_tra: string | null;
  phi: number;
  trang_thai: string;
  tao_luc: string;
  qua_hen: boolean | null;
  khach_ma: string | null;
  khach: string | null;
  sdt: string | null;
  ky_thuat: string | null;
  hoa_don_id: string | null;
  ma_hoa_don: string | null;
  /** Món đã bán, khi phiếu sửa lập từ hóa đơn. */
  hang_hoa_id: string | null;
  ma_hang: string | null;
  phieu_id: string | null;
  ma_phieu: string | null;
  /** Phần tiền sửa khách chưa trả lúc lấy máy, đã ghi vào công nợ. */
  ghi_no: number;
  /** Số phiếu xuất phụ tùng còn hiệu lực. */
  so_phieu_xuat: number;
}
/** Một món phụ tùng đã xuất kho cho phiếu sửa. */
export interface PhuTung {
  id: string;
  chung_tu_id: string;
  ma: string;
  thoi_gian: string;
  hang_hoa_id: string;
  ma_hang: string;
  ten: string;
  don_vi: string;
  so_luong: string;
  /** Tính theo giá bán hiện nay, để gợi ý tiền thu khách. */
  tien_ban: number;
  gia_von?: number;
}
export interface PhieuSuaDayDu extends PhieuSua {
  nguoi_tao: string;
  phu_tung: PhuTung[];
  tien_phu_tung: number;
  von_phu_tung?: number;
  /** Những lần sửa khác của đúng món này: cùng dòng hóa đơn hoặc cùng serial. */
  lan_khac: { id: string; ma: string; tao_luc: string; trang_thai: string; tinh_trang: string; ket_qua: string }[];
  /** Các số máy ghi trên phiếu mà cửa hàng từng nhập hoặc bán. */
  lo: SoLo[];
}

// ---------------------------------------------------------------- hàng hóa với khách, nhà cung cấp
/** Đơn đặt còn chờ giao có hàng này. `an` là số đơn không được xem, để người xem biết vì sao cộng lại chưa bằng số ở danh sách. */
export interface DonChoCuaHang {
  dong: DonCho[];
  an: number;
}
export interface DonCho extends PhieuNoiTt {
  loai: 'DH' | 'DN';
  thoi_gian: string;
  hen_ngay: string | null;
  tre: boolean;
  doi_tac_ma: string | null;
  doi_tac: string | null;
  don_vi: string;
  con: string;
  /** Theo đơn vị cơ bản, để cộng lại được. */
  con_goc: string;
}
/** Một cặp hàng và người mua, bán hàng đó. Đứng ở hàng thì `ten` là tên người, đứng ở người thì là tên hàng. */
export interface DongMuaBan {
  /** Trống là khách lẻ. */
  id: string | null;
  ma: string | null;
  ten: string;
  don_vi: string;
  so_lan: number;
  /** Đã trừ hàng trả, theo đơn vị cơ bản. */
  so_luong: string;
  tien: number;
  /** Giá một đơn vị cơ bản ở lần gần nhất, sau mọi khoản giảm. Trống khi lần đó chỉ là hàng tặng. */
  gia_cuoi: number | null;
  lan_cuoi: string;
  phieu_id: string;
  ma_phieu: string;
}
/** Nơi dùng trỏ tới hàng bằng cách nào: đúng hàng này, cả nhóm của hàng, hay là món được tặng, được giảm. */
export type CachDung = 'hang' | 'nhom' | 'qua';
export interface NoiDung {
  id: string;
  ma: string;
  ten: string;
  cach: CachDung;
  con_chay: boolean;
}
/** Những nơi đang dùng một mặt hàng. Mục trống là không có quyền xem. */
export interface DungCuaHang {
  /** Combo, hàng sản xuất có hàng này trong thành phần. */
  thanh_phan: { id: string; ma: string; ten: string; loai: string; so_luong: string; hoat_dong: boolean }[];
  khuyen_mai?: NoiDung[];
  dot_voucher?: NoiDung[];
  hoa_hong?: NoiDung[];
}
/** Voucher của một khách: được tặng, đã mua, hoặc đã đưa ra dùng. */
export interface VoucherCuaKhach {
  id: string;
  /** Người không được làm khuyến mại chỉ thấy ba chữ cuối. */
  ma: string;
  dot: string;
  kieu: string;
  giam: number;
  giam_toi_da: number;
  don_tu: number;
  den_ngay: string | null;
  gia_ban: number;
  /** `tra_hang`: khách đã trả hàng nên hóa đơn không còn đủ mức được tặng mã này. */
  tinh_trang: 'con' | 'da_dung' | 'het_han' | 'ngung' | 'tra_hang';
  /** Các hóa đơn của khách này đã dùng mã. */
  dung_o: PhieuNoi[];
  tang_kem: PhieuNoi | null;
  phieu_ban: PhieuNoi | null;
}
/** Việc còn dở với một khách, nhà cung cấp, bên giao. */
export interface DangCo {
  don_cho?: number;
  coc_con?: number;
  dang_giao?: number;
  dang_sua?: number;
  voucher_con?: number;
}

// ---------------------------------------------------------------- đặt hàng cho đơn của khách
/** Phần còn thiếu của một đơn khách đặt, quy về hàng có tồn. */
export interface DongThieu {
  hang_hoa_id: string;
  don_vi_id: string;
  ma: string;
  ten: string;
  don_vi: string;
  /** Đơn này còn phải giao. */
  can: string;
  ton: string;
  /** Đã đặt nhà cung cấp mà chưa về, kể cả đặt cho đơn khác. */
  dang_ve: string;
  /** Mọi đơn khách đang chờ. */
  khach_cho: string;
  /** Nên đặt thêm. */
  thieu: string;
  /** Hàng cửa hàng tự sản xuất: thiếu thì lập phiếu sản xuất, không đặt nhà cung cấp. */
  san_xuat: boolean;
}
export interface DonThieu extends PhieuNoi {
  doi_tac: string | null;
  hen_ngay: string | null;
  dong: DongThieu[];
}

// ---------------------------------------------------------------- lương của một nhân viên
/** Lương một tháng đã chốt của một người, và những phiếu chi đã trả. */
export interface LuongCuaNguoi {
  id: string;
  /** Ngày đầu tháng. */
  thang: string;
  thuc_nhan: number;
  tam_ung: number;
  da_tra: number;
  phieu: PhieuNoi[];
}

// ---------------------------------------------------------------- ca bán hàng
/** Một ca bán hàng: tiền mặt phải có theo sổ và tiền đếm được lúc kết ca. Ca đang mở thì các ô lúc kết còn trống. */
export interface CaBan {
  id: string;
  nguoi_dung_id: string;
  nguoi: string;
  mo_luc: string;
  ket_luc: string | null;
  /** Mở quá một ngày mà chưa kết. */
  qua_ngay: boolean;
  tien_dau_ca: number;
  tien_phai_co: number;
  tien_dem: number | null;
  lech: number | null;
  ly_do: string;
  /** Phiếu thu, chi đã ghi tiền thừa, thiếu vào sổ quỹ. */
  phieu_lech: { id: string; ma: string } | null;
}

// ---------------------------------------------------------------- chi tiết phiếu
export interface NoiCuaPhieu {
  /** Hóa đơn: phiếu sửa của món đã bán. Phiếu xuất: phiếu sửa được xuất phụ tùng. */
  sua_chua: (PhieuNoiTt & { ten_hang: string })[];
  /** Sửa hóa đơn thì hóa đơn cũ bị hủy và có hóa đơn khác thay. */
  thay_cho: PhieuNoi | null;
  thay_boi: PhieuNoi | null;
  /** Đơn đặt gộp: đơn mới gồm những đơn nào, đơn cũ đã vào đơn nào. */
  gop_tu: PhieuNoi[];
  gop_vao: PhieuNoi | null;
  /** Đơn đặt hàng nhập đặt cho đơn nào của khách, và ngược lại. */
  cho_don: PhieuNoi | null;
  dat_ncc: PhieuNoiTt[];
  /** Điểm khách được cộng, đã dùng ở hóa đơn này. */
  diem_cong: number;
  /** Tin Zalo cảm ơn của lần mua này. Sửa hóa đơn thì vẫn là tin cũ, không gửi lại. */
  tin_zalo: { trang_thai: string; luc: string; ghi_chu: string } | null;
  khuyen_mai_ds: { id: string; ma: string; ten: string }[];
}
export type CaCuaPhieu = Pick<CaBan, 'nguoi_dung_id' | 'nguoi' | 'mo_luc' | 'ket_luc'>;
export interface NoiCuaQuy {
  sua_chua: PhieuNoi | null;
  bang_luong: { ky: string } | null;
  voucher: { ma: string }[];
  /** Phiếu thu chuyển khoản: đã thấy bao nhiêu tiền về ngân hàng, trống là không theo dõi. */
  da_ve: number | null;
  /** Các khoản tiền về đã khớp với phiếu này. */
  tien_ve: { id: string; luc: string; so_tien: number }[];
  ca: Pick<CaBan, 'id' | 'nguoi_dung_id' | 'nguoi' | 'ket_luc' | 'lech'> | null;
  /** Phiếu tiền mặt nằm trong ca nào. */
  trong_ca: CaCuaPhieu | null;
  /** Phiếu này hủy phiếu nào, bị phiếu nào hủy. */
  huy_cua: PhieuNoi | null;
  huy_boi: PhieuNoi | null;
}

// ---------------------------------------------------------------- tổng quan
/** Việc cần để ý. Mục không có là không có quyền xem hoặc cửa hàng không dùng. */
export interface CanhBaoViec {
  don_khach_tre?: number;
  don_nhap_tre?: number;
  sua_tre?: number;
  no_lau?: number;
  ca_lech?: number;
  ca_mo_lau?: number;
  /** Hóa đơn điện tử đã phát hành phải điều chỉnh mà chưa ghi số. */
  thue_dieu_chinh?: number;
  luong_chua_tra?: number;
  /** Tháng lâu nhất còn lương đã chốt mà chưa trả đủ. */
  luong_thang?: string | null;
}

// ---------------------------------------------------------------- mã và tên nằm trong câu
/** Một mã đọc được trong câu và thứ nó chỉ tới. `loai`: loại phiếu (HD, PN...), `quy`, `sua`, `hang`, loại đối tác, `nhan_vien`, `km`, `dot`, `voucher`. */
export interface MaMo {
  ma: string;
  loai: string;
  id: string;
}
/** Người đứng tên trên phiếu, tra theo tên. */
export interface NguoiLam {
  id: string;
  ten: string;
  vai_tro: string;
  hoat_dong: boolean;
  /** Chỉ có khi người xem mở được trang Người dùng. */
  ten_dang_nhap: string | null;
  /** Mã hồ sơ nhân viên, chỉ có khi người xem mở được hồ sơ. */
  ma_nv: string | null;
}
