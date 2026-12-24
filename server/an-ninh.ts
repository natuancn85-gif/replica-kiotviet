// Sự kiện an ninh báo cho chủ cửa hàng, và chặn dò theo địa chỉ mạng.
import type { Db, Tx } from './db.ts';
import { ghiMay } from './ghi-may.ts';

/** Số lần gõ sai liên tiếp (mật khẩu, PIN, mã) trước khi phải dừng. */
export const SAI_TOI_DA = 5;

export type LoaiSuKien =
  | 'may_la'
  | 'sai_mat_khau'
  | 'khoa_tam'
  | 'ma_lam_moi_dung_lai'
  | 'doi_quyen'
  | 'quen_mat_khau'
  | 'dat_lai_mat_khau'
  | 'ma2'
  | 'doi_soat_lech'
  | 'nhat_ky_sai'
  | 'mat_mang'
  | 'qua_han_muc'
  | 'xem_nhieu_khach'
  | 'tien_ve_gia'
  | 'tien_ve_khoa'
  | 'he_thong';
let gui: ((cau: string) => void) | undefined;
/** Nơi gửi cảnh báo ra ngoài (tùy chọn, cấu hình CANH_BAO_URL). Chỉ gửi câu ngắn, không kèm dữ liệu khách. */
export const datGuiCanhBao = (f: typeof gui) => {
  gui = f;
};
export async function suKien(t: Tx, loai: LoaiSuKien, moTa: string, o: { nguoi?: string | null; ip?: string; nang?: boolean } = {}) {
  await t.q('insert into su_kien (loai, nang, nguoi_dung_id, mo_ta, ip) values ($1,$2,$3,$4,$5)', [
    loai,
    o.nang ?? false,
    o.nguoi ?? null,
    moTa,
    o.ip ?? '',
  ]);
  ghiMay(o.nang ? 'canh_bao' : 'tin', 'su_kien', { loai, nguoi: o.nguoi });
  if (o.nang) gui?.(`Sổ Quầy: ${loai}. Mở mục An ninh trong Thiết lập để xem.`);
}

const IP_TOI_DA = 20;
export const ipBiChan = async (db: Tx, ip: string) =>
  (await db.q('select 1 from chan_thu where khoa = $1 and den > now() and so >= $2', [ip, IP_TOI_DA])).length > 0;
export async function ipSai(db: Db, ip: string) {
  const [r] = await db.q<{ so: number }>(
    `insert into chan_thu (khoa, so, den) values ($1, 1, now() + interval '15 minutes')
     on conflict (khoa) do update set so = case when chan_thu.den < now() then 1 else chan_thu.so + 1 end, den = case when chan_thu.den < now() then excluded.den else chan_thu.den end returning so`,
    [ip],
  );
  if (r?.so === IP_TOI_DA) await suKien(db, 'khoa_tam', `Địa chỉ mạng ${ip} đăng nhập sai ${IP_TOI_DA} lần nên bị chặn 15 phút`, { ip, nang: true });
}
