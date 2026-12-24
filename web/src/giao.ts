// Thông tin giao hàng của một hóa đơn đang bán, và cách đọc, gửi, hiện ra chữ. Không dính tới giao diện để thử riêng được.
import type { DichVuGiao, GiaoCuaPhieu, GiaoDat } from '../../shared/kieu.ts';
import { soLe, vnd } from './api.ts';

/** Phần tả gói hàng và người giao; không ô nào làm đổi phí, thu hộ hay nợ. */
export interface GoiHang {
  khu_vuc: string;
  phuong_xa: string;
  /** Gam. Trống là tự cộng theo hàng trong giỏ. */
  trong_luong: number | null;
  dai: number;
  rong: number;
  cao: number;
  khai_gia: number;
  dich_vu: DichVuGiao;
  nguoi_giao_id: string;
}
export interface Giao extends GoiHang {
  doi_tac_id: string;
  ten: string;
  nguoi_nhan: string;
  sdt: string;
  dia_chi: string;
  phi: number;
  thu_ho: boolean;
  hen_giao: string;
  ma_van_don: string;
  ghi_chu: string;
}
export const DICH_VU: Record<DichVuGiao, string> = { thuong: 'Giao thường', nhanh: 'Giao nhanh', trong_ngay: 'Giao trong ngày' };
export const GIAO_TRONG: Giao = {
  doi_tac_id: '',
  ten: '',
  nguoi_nhan: '',
  sdt: '',
  dia_chi: '',
  phi: 0,
  thu_ho: false,
  hen_giao: '',
  ma_van_don: '',
  ghi_chu: '',
  khu_vuc: '',
  phuong_xa: '',
  trong_luong: null,
  dai: 0,
  rong: 0,
  cao: 0,
  khai_gia: 0,
  dich_vu: 'thuong',
  nguoi_giao_id: '',
};

/** Gói hàng của đơn giao đã lưu, về đúng kiểu của ô nhập. */
export const tuGoi = (g: GiaoCuaPhieu): GoiHang => ({
  khu_vuc: g.khu_vuc,
  phuong_xa: g.phuong_xa,
  trong_luong: Number(g.trong_luong),
  dai: Number(g.dai),
  rong: Number(g.rong),
  cao: Number(g.cao),
  khai_gia: g.khai_gia,
  dich_vu: g.dich_vu,
  nguoi_giao_id: g.nguoi_giao_id ?? '',
});
/** Mở lại hóa đơn đã lưu để sửa. Đơn chưa ghi cân nặng thì để tự cộng lại theo giỏ. */
export const tuGiao = (g: GiaoCuaPhieu): Giao => ({
  ...tuGoi(g),
  trong_luong: Number(g.trong_luong) || null,
  doi_tac_id: g.doi_tac_id ?? '',
  ten: g.doi_tac ?? '',
  nguoi_nhan: g.nguoi_nhan,
  sdt: g.sdt,
  dia_chi: g.dia_chi,
  phi: g.phi,
  thu_ho: g.thu_ho > 0,
  hen_giao: g.hen_giao ?? '',
  ma_van_don: g.ma_van_don,
  ghi_chu: g.ghi_chu,
});
/** Số bên giao đang phải thu của đơn này: đơn chưa giao xong và chưa bị hoàn. */
export const dangThuHo = (g: GiaoCuaPhieu | null | undefined) => (g && ['cho_giao', 'dang_giao'].includes(g.trang_thai) ? g.thu_ho : 0);
/** Phần gửi lên máy chủ. Nháp lưu từ bản cũ chưa có đủ ô thì lấy giá trị trống. `nang`: cân nặng cộng từ giỏ hàng. */
export function guiGiao(g: Giao, thuHo: number, nang: number) {
  const { ten: _, ...o } = { ...GIAO_TRONG, ...g };
  return {
    ...o,
    trong_luong: o.trong_luong ?? nang,
    doi_tac_id: o.doi_tac_id || null,
    nguoi_giao_id: o.nguoi_giao_id || null,
    hen_giao: o.hen_giao || null,
    thu_ho: thuHo > 0,
  };
}

/** Nơi giao và gói hàng ghi trên đơn đặt: chỉ gửi ô đã điền. Chưa điền gì thì đơn không ghi nơi giao. */
export function guiGiaoDat(g: Giao): GiaoDat | null {
  const { nguoi_nhan, sdt, dia_chi, khu_vuc, phuong_xa, doi_tac_id, phi, ma_van_don, trong_luong, dai, rong, cao, khai_gia, dich_vu, nguoi_giao_id } =
    g;
  const noi = { nguoi_nhan, sdt, dia_chi, khu_vuc, phuong_xa };
  const goi = Object.fromEntries(
    Object.entries({ doi_tac_id, phi, ma_van_don, trong_luong, dai, rong, cao, khai_gia, dich_vu, nguoi_giao_id }).filter(
      ([k, v]) => v && v !== GIAO_TRONG[k as keyof Giao],
    ),
  );
  return Object.keys(goi).length || Object.values(noi).some((v) => v.trim()) ? { ...noi, ...goi } : null;
}
export const tuGiaoDat = ({ doi_tac, nguoi_giao: _, ...g }: GiaoDat): Partial<Giao> => ({
  ...g,
  ten: doi_tac ?? '',
  doi_tac_id: g.doi_tac_id ?? '',
  nguoi_giao_id: g.nguoi_giao_id ?? '',
});
/** Địa chỉ đầy đủ. Đơn cũ ghi cả phường, tỉnh vào ô địa chỉ thì không lặp lại. */
export const diaChiDu = (g: Partial<Pick<GiaoDat, 'dia_chi' | 'phuong_xa' | 'khu_vuc'>>) =>
  [g.dia_chi, ...[g.phuong_xa, g.khu_vuc].filter((x) => x && !g.dia_chi?.toLowerCase().includes(x.toLowerCase()))].filter(Boolean).join(', ');
type SoCuaGoi = { dai?: number | string; rong?: number | string; cao?: number | string };
/** "30 × 20 × 10 cm"; chưa đo cạnh nào thì trống. */
export const kichThuoc = (g: SoCuaGoi) =>
  [g.dai, g.rong, g.cao].some((x) => Number(x)) ? `${[g.dai, g.rong, g.cao].map((x) => soLe(x ?? 0, 1)).join(' × ')} cm` : '';
export const canNang = (gam: number | string | null | undefined) =>
  Number(gam) ? (Number(gam) >= 1000 ? `${soLe(Number(gam) / 1000)} kg` : `${soLe(gam)} g`) : '';
/** Các dòng tả gói hàng để hiện trên phiếu; ô nào trống thì bỏ. */
export const taGoi = (
  g: SoCuaGoi & { trong_luong?: number | string | null; khai_gia?: number; dich_vu?: string; nguoi_giao?: string | null },
): [string, string][] =>
  (
    [
      ['Dịch vụ', g.dich_vu && g.dich_vu !== 'thuong' ? DICH_VU[g.dich_vu as DichVuGiao] : ''],
      ['Người giao', g.nguoi_giao ?? ''],
      ['Trọng lượng', canNang(g.trong_luong)],
      ['Kích thước', kichThuoc(g)],
      ['Khai giá', g.khai_gia ? `${vnd(g.khai_gia)} đ` : ''],
    ] as [string, string][]
  ).filter(([, v]) => v);

/** Giờ Việt Nam cho ô chọn ngày giờ, và ngược lại. */
export const oNgayGio = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 16) : '');
export const tuNgayGio = (o: string) => `${o.slice(0, 16)}:00+07:00`;
