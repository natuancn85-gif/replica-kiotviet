import type { Quyen } from '../shared/quyen.ts';
import type { Db, Tx } from './db.ts';
import { Loi } from './loi.ts';

export interface NguoiDung {
  id: string;
  ten: string;
  tenDangNhap: string;
  vaiTro: string;
  quyen: Set<string>;
  chiNhanh: { id: string; ten: string; quyen?: string[] }[];
}

export interface NguCanh {
  db: Db;
  nd: NguoiDung;
  cn: string; // chi nhánh đang làm, đã kiểm quyền
}

export type Bien = { Variables: { ctx: NguCanh } };

export const co = (c: NguCanh, q: Quyen) => c.nd.quyen.has(q);
export function can(c: NguCanh, q: Quyen, cau = 'Bạn không có quyền làm việc này') {
  if (!co(c, q)) throw new Loi(403, cau);
}

export const THIET_LAP_MAC_DINH = {
  ten_cua_hang: 'Cửa hàng của tôi',
  dia_chi: '',
  sdt: '',
  loi_cam_on: 'Cảm ơn quý khách',
  kho_in: 'K80' as 'K80' | 'A5',
  in_tu_dong: true,
  cho_ban_am: false,
  bat_ca: false,
  diem_muc: 0, // số đồng cho một điểm, 0 là không tích điểm
  diem_gia: 0, // một điểm trả được bao nhiêu đồng, 0 là không trả bằng điểm
  xac_nhan_ban: false,
  han_tra_ngay: 0, // 0 là không giới hạn
  nhac_han_ngay: 30, // báo trước khi lô hàng hết hạn
  in_qr: true, // in mã QR chuyển khoản khi khách còn thiếu tiền
  kenh_ban: ['Tại quầy', 'Điện thoại', 'Zalo', 'Facebook'],
  dung_dat_hang: true,
  dung_giao_hang: true,
  dung_khuyen_mai: true,
  dung_lo: true,
  dung_serial: true,
  dung_san_xuat: true,
  dung_bao_hanh: true,
  dung_nhan_vien: true,
  // Chấm công: đi muộn, về sớm, làm thêm chỉ tính khi vượt số phút này.
  muon_tu: 5,
  som_tu: 5,
  them_tu: 30,
  gio_chuan: 8, // giờ của một công, để đổi lương công, lương tháng ra lương giờ
  cong_chuan: 0, // lương tháng chia theo số công này, 0 là trả đủ không theo công
  ngay_le: [] as { ngay: string; ten: string; he_so: number }[],
};
export type ThietLap = typeof THIET_LAP_MAC_DINH;

export async function docThietLap(t: Tx): Promise<ThietLap> {
  const r = await t.q<{ khoa: string; gia_tri: unknown }>('select khoa, gia_tri from thiet_lap');
  return { ...THIET_LAP_MAC_DINH, ...Object.fromEntries(r.map((x) => [x.khoa, x.gia_tri])) };
}

export const nhatKy = (t: Tx, c: { nd: { id: string }; cn?: string | null }, viec: string, moTa: string, chungTu?: string) =>
  t.q('insert into nhat_ky (nguoi_dung_id, chi_nhanh_id, viec, mo_ta, chung_tu_id) values ($1,$2,$3,$4,$5)', [c.nd.id, c.cn ?? null, viec, moTa, chungTu ?? null]);

export const tien = (n: number) => n.toLocaleString('vi-VN') + ' đ';
