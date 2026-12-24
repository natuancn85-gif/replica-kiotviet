import { createHash } from 'node:crypto';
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
  /** Khóa chống ghi trùng do trình duyệt gửi kèm mỗi lệnh ghi. */
  khoaLenh?: { khoa: string; duong: string; than?: unknown };
  phien?: string;
  thietBi?: string | null;
  canMa2?: boolean;
  ma2?: boolean;
}

export type Bien = { Variables: { ctx: NguCanh; maYeuCau: string } };

/**
 * Một lệnh ghi là một giao dịch. Có khóa lệnh thì lần gửi lại nhận đúng kết quả lần đầu, không ghi thêm gì.
 * Có `than` (thân lệnh) mà lần gửi lại khác lần đầu thì kèm `da_co`: người dùng đã sửa số sau khi lần đầu vào sổ, màn hình phải nói.
 */
export function motLan<T>(c: NguCanh, viec: (t: Tx) => Promise<T>): Promise<T> {
  const k = c.khoaLenh;
  if (!k) return c.db.tx(viec);
  return c.db.tx(async (t) => {
    await t.q('select pg_advisory_xact_lock(hashtextextended($1, 1))', [k.khoa]);
    const [cu] = await t.q('select nguoi_dung_id, duong, ket_qua from lenh_da_ghi where khoa = $1', [k.khoa]);
    const dau = k.than === undefined ? null : createHash('sha256').update(JSON.stringify(k.than)).digest('hex').slice(0, 32);
    if (cu) {
      if (cu.nguoi_dung_id !== c.nd.id || cu.duong !== k.duong) throw new Loi(409, 'Khóa chống ghi trùng đã dùng cho việc khác. Hãy tải lại trang');
      const { dau_than, ...kq } = (cu.ket_qua ?? {}) as { dau_than?: string };
      return (dau_than ? { ...kq, ...(dau && dau !== dau_than ? { da_co: true } : {}) } : cu.ket_qua) as T;
    }
    const kq = await viec(t);
    await t.q('insert into lenh_da_ghi (khoa, duong, nguoi_dung_id, ket_qua) values ($1,$2,$3,$4::jsonb)', [
      k.khoa,
      k.duong,
      c.nd.id,
      JSON.stringify(dau ? { ...kq, dau_than: dau } : (kq ?? null)),
    ]);
    return kq;
  });
}

/** Ai thấy đủ số điện thoại khách: người sửa hồ sơ khách, hoặc người được xuất dữ liệu. Người khác thấy 3 số cuối. */
export const cheSdt = (c: NguCanh, sdt: string | null) =>
  !sdt || co(c, 'khach.sua') || co(c, 'du_lieu.xuat') ? sdt : `${'•'.repeat(Math.max(0, sdt.length - 3))}${sdt.slice(-3)}`;

export const co = (c: NguCanh, q: Quyen) => c.nd.quyen.has(q);
export function can(c: NguCanh, q: Quyen, cau = 'Bạn không có quyền làm việc này') {
  if (!co(c, q)) throw new Loi(403, cau);
}

export const O_BAT_BUOC = ['sdt', 'dia_chi', 'khu_vuc', 'ngay_sinh', 'gioi_tinh', 'email', 'nhom'] as const;
type OBatBuoc = (typeof O_BAT_BUOC)[number];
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
  khach_bat_buoc: [] as OBatBuoc[], // ô phải nhập khi thêm, sửa khách; tên thì luôn bắt buộc
  no_canh_bao_ngay: 0, // khách nợ quá số ngày này thì quầy báo, 0 là không báo
  dat_het_ton: true, // cho đặt hàng khi số có thể bán không đủ
  dung_dat_hang: true,
  dung_giao_hang: true,
  dung_khuyen_mai: true,
  dung_lo: true,
  dung_serial: true,
  dung_san_xuat: true,
  dung_bao_hanh: true,
  dung_nhan_vien: true,
  dung_thue: false, // ghi thuế GTGT trên từng dòng bán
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
  t.q('insert into nhat_ky (nguoi_dung_id, chi_nhanh_id, viec, mo_ta, chung_tu_id) values ($1,$2,$3,$4,$5)', [
    c.nd.id,
    c.cn ?? null,
    viec,
    moTa,
    chungTu ?? null,
  ]);

export const tien = (n: number) => `${n.toLocaleString('vi-VN')} đ`;
