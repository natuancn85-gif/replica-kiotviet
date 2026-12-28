// Ai xem được loại phiếu nào, phiếu nào. Danh sách, chi tiết, xuất file, dấu sao đều hỏi ở đây.
import type { Quyen } from '../shared/quyen.ts';
import type { BangChungTu } from './db.ts';
import { QUYEN_DV } from './dich-vu.ts';
import { Loi } from './loi.ts';
import { co, type NguCanh } from './ngu-canh.ts';
import { PHIEU_NGUOI_KHAC } from './phieu-chung.ts';

const QUYEN_LOAI: Record<string, Quyen[]> = {
  HD: ['ban.tao', 'bao_cao.xem'],
  TH: ['ban.tao', 'tra_hang.tao'],
  PN: ['nhap.tao'],
  TN: ['nhap.tao'],
  KK: ['kho.kiem'],
  CH: ['kho.chuyen'],
  XH: ['kho.xuat_huy'],
  XN: ['kho.xuat_huy'],
  DH: ['ban.tao', 'bao_cao.xem'],
  DN: ['nhap.tao'],
  SX: ['kho.san_xuat'],
  DV: QUYEN_DV,
};
/** Hỏi trước khi bày con số hay đường nối tới một loại phiếu; không được thì ẩn đi thay vì báo lỗi. */
export const duocLoai = (x: NguCanh, loai: string) => !!QUYEN_LOAI[loai]?.some((q) => co(x, q));
export function canLoai(x: NguCanh, loai: string) {
  if (!duocLoai(x, loai)) throw new Loi(403, 'Bạn không có quyền xem loại phiếu này');
}

type PhieuCanXem = Pick<BangChungTu, 'loai' | 'chi_nhanh_id' | 'chi_nhanh_den_id' | 'nguoi_tao_id' | 'nguoi_ban_id'>;
/** Phiếu ở chi nhánh đang làm (hoặc đang chuyển tới), đúng loại được xem, và là phiếu của mình nếu không được xem hết. */
export function canXemPhieu<T extends PhieuCanXem>(x: NguCanh, ct: T | undefined): T {
  if (!ct || (ct.chi_nhanh_id !== x.cn && ct.chi_nhanh_den_id !== x.cn)) throw new Loi(404, 'Không thấy chứng từ ở chi nhánh này');
  canLoai(x, ct.loai);
  if (!co(x, 'chung_tu.xem_het') && ![ct.nguoi_tao_id, ct.nguoi_ban_id].includes(x.nd.id) && ct.chi_nhanh_den_id !== x.cn)
    throw new Loi(403, PHIEU_NGUOI_KHAC);
  return ct;
}
