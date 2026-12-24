// Dòng hàng đang soạn trên phiếu nhập, phiếu kho và phiếu trả nhanh.
import type { KhoanPhu, KhoanPhuPhieu, LoaiKhoan } from '../../../shared/kieu.ts';
import { giamLanNhan, phanTram, thueTrong, tienDong } from '../../../shared/tinh.ts';
import type { HangTim } from '../ui.tsx';
import type { LoDong } from './Lo.tsx';

export interface DongPhieu {
  dongDat?: string;
  dv: string;
  hang: string;
  ma: string;
  ten: string;
  donVi: string;
  /** Tên đơn vị cơ bản, đơn vị của số lượng lô. */
  goc: string;
  quyDoi: number;
  sl: number | null;
  /** Đơn giá gửi lên máy chủ, đã gồm thuế. */
  gia: number;
  /** Thuế GTGT của nhà cung cấp và đơn giá trước thuế, chỉ để nhập cho dễ. */
  thue: string;
  chuaThue: number;
  giam: number;
  /** Dòng lấy từ đơn đặt: giảm giá tự chia theo số lượng nhận. Người dùng gõ giảm giá thì bỏ. */
  chia?: { giam: number; da: number; mua: number };
  ton: number;
  ghiChu: string;
  theoDoi: string;
  lo?: LoDong[] | null;
  /** Kho đổi trong lúc kiểm: tồn lúc người đếm xác nhận mình đếm trước khi đổi. */
  xacNhan?: number;
}
export const coTheoDoi = (d: DongPhieu) => !!d.theoDoi && d.theoDoi !== 'khong';
export type HangVao = Pick<HangTim, 'don_vi_id' | 'hang_hoa_id' | 'ma' | 'ten' | 'don_vi' | 'don_vi_goc' | 'quy_doi' | 'ton' | 'theo_doi'>;
export const tuHang = (h: HangVao, sl: number | null = 1): DongPhieu => ({
  dv: h.don_vi_id,
  hang: h.hang_hoa_id,
  ma: h.ma,
  ten: h.ten,
  donVi: h.don_vi,
  goc: h.don_vi_goc,
  quyDoi: Number(h.quy_doi),
  sl,
  gia: 0,
  thue: '',
  chuaThue: 0,
  giam: 0,
  ton: Number(h.ton),
  ghiChu: '',
  theoDoi: h.theo_doi,
  lo: null,
});
/** Đơn giá trước thuế suy ra từ đơn giá đã gồm thuế. */
export const truocThue = (gia: number, thue: string) => gia - thueTrong(gia, thue);

/** Giảm giá theo số lượng nhận, không quá tiền của dòng. */
export const giamChia = (chia: NonNullable<DongPhieu['chia']>, sl: number, gia: number) => Math.min(giamLanNhan(chia, sl), tienDong(sl, gia));
export const doiDong = (d: DongPhieu, x: Partial<DongPhieu>): DongPhieu => {
  const moi = { ...d, ...x };
  return moi.chia && 'sl' in x ? { ...moi, giam: giamChia(moi.chia, moi.sl ?? 0, moi.gia) } : moi;
};
/** Số đếm khác số trên sổ, theo đơn vị của dòng. */
export const lechDong = (d: DongPhieu) => (d.sl === null ? null : d.sl - d.ton / d.quyDoi);

/** Khoản đang chọn trên phiếu. `pt`: tính theo phần trăm tiền hàng cho tới khi người dùng gõ số tiền. */
export interface KhoanChon extends KhoanPhuPhieu {
  pt?: number;
}
export const tuDanhMuc = (k: KhoanPhu): KhoanChon =>
  k.kieu === 'phan_tram' ? { ten: k.ten, loai: k.loai, so_tien: 0, pt: Number(k.muc) } : { ten: k.ten, loai: k.loai, so_tien: Number(k.muc) };
/** Số tiền của các khoản khi tiền hàng là `goc`. */
export const tinhKhoan = (ds: KhoanChon[], goc: number): KhoanPhuPhieu[] =>
  ds.map(({ pt, ...k }) => (pt === undefined ? k : { ...k, so_tien: phanTram(goc, pt) }));
/** Tổng các khoản của một loại; phiếu chưa tách khoản nào thì là số gõ thẳng vào ô. */
export const congKhoan = (ds: { loai: LoaiKhoan; so_tien: number }[], loai: LoaiKhoan, goThang: number) =>
  ds.some((k) => k.loai === loai) ? ds.reduce((a, k) => a + (k.loai === loai ? k.so_tien : 0), 0) : goThang;
