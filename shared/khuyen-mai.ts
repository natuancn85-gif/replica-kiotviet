// Khuyến mại: máy quầy tính để hiện, máy chủ tính lại để kiểm. Cùng một hàm.
import { chiaTron, nghin, phanTram, tienDong } from './tinh.ts';

export interface KhuyenMai {
  id: string;
  ten: string;
  pham_vi: 'hoa_don' | 'nhom' | 'hang';
  nhom_id: string | null;
  hang_hoa_id: string | null;
  tien_tu: number;
  sl_tu: number | string;
  kieu: 'phan_tram' | 'tien';
  muc: number | string;
}
export interface DongKM {
  hang: string;
  nhom?: string | null;
  soLuong: number;
  quyDoi: number | string;
  donGia: number;
  giamTay?: number;
}

const slGoc = (d: DongKM) => chiaTron(nghin(d.soLuong) * nghin(d.quyDoi), 1000n);

/** Mỗi dòng nhận nhiều nhất một khuyến mại, lấy mức lợi nhất cho khách. Dòng đã giảm tay thì không áp. Số lượng điều kiện cộng mọi dòng cùng hàng. */
export function giamTheoDong(ds: DongKM[], kms: KhuyenMai[]): { giam: number; ten: string }[] {
  return ds.map((d) => {
    let tot = { giam: 0, ten: '' };
    if (d.giamTay) return tot;
    const tien = tienDong(d.soLuong, d.donGia);
    for (const k of kms) {
      const hop = (x: DongKM) => (k.pham_vi === 'hang' ? x.hang === k.hang_hoa_id : k.pham_vi === 'nhom' && !!x.nhom && x.nhom === k.nhom_id);
      if (!hop(d) || ds.filter((x) => x.hang === d.hang).reduce((a, x) => a + slGoc(x), 0n) < nghin(k.sl_tu)) continue;
      const giam = Math.min(
        tien,
        k.kieu === 'phan_tram' ? phanTram(tien, Number(k.muc)) : Number(chiaTron(slGoc(d) * BigInt(Math.round(Number(k.muc))), 1000n)),
      );
      if (giam > tot.giam) tot = { giam, ten: k.ten };
    }
    return tot;
  });
}

/** Một khuyến mại cả hóa đơn lợi nhất, tính trên tiền hàng sau khi trừ giảm giá từng dòng. */
export function giamTheoHoaDon(tienHang: number, kms: KhuyenMai[]): { giam: number; ten: string } {
  let tot = { giam: 0, ten: '' };
  for (const k of kms) {
    if (k.pham_vi !== 'hoa_don' || tienHang < k.tien_tu) continue;
    const giam = Math.min(tienHang, k.kieu === 'phan_tram' ? phanTram(tienHang, Number(k.muc)) : Math.round(Number(k.muc)));
    if (giam > tot.giam) tot = { giam, ten: k.ten };
  }
  return tot;
}
/** Voucher, coupon: giảm theo tiền hoặc theo %, có thể chặn mức tối đa. */
export const giamVoucher = (v: { kieu: string; giam: number; giam_toi_da: number }, tienHang: number) =>
  Math.min(tienHang, v.kieu === 'tien' ? v.giam : Math.min(phanTram(tienHang, v.giam), v.giam_toi_da || tienHang));
export const diemCua = (tien: number, muc: number) => (muc > 0 ? Math.floor(Math.max(tien, 0) / muc) : 0);
