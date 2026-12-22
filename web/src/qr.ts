import { encode } from 'uqr';
import { vietQr } from '../../shared/viet-qr.ts';
import { type Dong, lay } from './api.ts';

/** Vẽ mã QR thành SVG, dùng chung cho màn hình và bản in. */
export function svgQr(chuoi: string): string {
  const { data, size } = encode(chuoi, { ecc: 'M', border: 2 });
  const d = data.map((h, y) => h.map((o, x) => (o ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
/** Tài khoản nhận chuyển khoản: tài khoản đã chọn, không thì tài khoản đầu tiên đủ mã ngân hàng và số. */
export const tkNhan = (ds: Dong[] | null | undefined, id?: string | null): Dong | undefined =>
  (id ? ds?.filter((t) => t.id === id) : ds)?.find((t) => t.loai === 'ngan_hang' && t.ngan_hang && t.so_tai_khoan);
export const qrChuyen = (tk: Dong, soTien: number, noiDung: string) =>
  svgQr(vietQr({ nganHang: tk.ngan_hang, taiKhoan: tk.so_tai_khoan, soTien, noiDung }));
export const layTk = () => lay<Dong[]>('/api/tai-khoan-quy').catch(() => [] as Dong[]);
