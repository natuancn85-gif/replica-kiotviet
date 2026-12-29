import { encode } from 'uqr';
import { vietQr } from '../../shared/viet-qr.ts';
import { layDanhMuc } from './api.ts';

/** Tài khoản quỹ: két tiền mặt, tài khoản ngân hàng hoặc ví. */
export interface TaiKhoanQuy {
  id: string;
  loai: string;
  ten: string;
  so_tai_khoan: string;
  ngan_hang: string;
  chu_tai_khoan: string;
  hoat_dong: boolean;
  /** Chi nhánh được dùng tài khoản này. Trống là mọi chi nhánh. */
  chi_nhanh_ids: string[] | null;
  ghi_chu: string;
}

/** Vẽ mã QR thành SVG, dùng chung cho màn hình và bản in. */
export function svgQr(chuoi: string): string {
  const { data, size } = encode(chuoi, { ecc: 'M', border: 2 });
  const d = data.map((h, y) => h.map((o, x) => (o ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
/** Tài khoản nhận chuyển khoản: tài khoản đã chọn, không thì tài khoản đầu tiên đủ mã ngân hàng và số. */
export const tkNhan = <T extends Pick<TaiKhoanQuy, 'id' | 'loai' | 'ngan_hang' | 'so_tai_khoan'>>(
  ds: T[] | null | undefined,
  id?: string | null,
): T | undefined => (id ? ds?.filter((t) => t.id === id) : ds)?.find((t) => t.loai === 'ngan_hang' && t.ngan_hang && t.so_tai_khoan);
export const qrChuyen = (tk: Pick<TaiKhoanQuy, 'ngan_hang' | 'so_tai_khoan'>, soTien: number, noiDung: string) =>
  svgQr(vietQr({ nganHang: tk.ngan_hang, taiKhoan: tk.so_tai_khoan, soTien, noiDung }));
export const layTk = () => layDanhMuc<TaiKhoanQuy[]>('/api/tai-khoan-quy').catch((): TaiKhoanQuy[] => []);
