// Chọn cách trả tiền và đúng tài khoản nhận, chi tiền. Mọi hộp có tiền đều dùng chung, để sổ quỹ ghi đúng nơi tiền thật nằm.
import { useState } from 'react';
import { PHUONG_THUC, useTai } from '../api.ts';
import { type TaiKhoanQuy, tkNhan } from '../qr.ts';
import { O } from '../ui.tsx';

/** Phương thức trả tiền nào thì vào loại tài khoản quỹ nào. */
const LOAI_TK: Record<string, string> = { tien_mat: 'tien_mat', chuyen_khoan: 'ngan_hang', the: 'ngan_hang', vi: 'vi' };
export interface CachTra {
  phuong_thuc: string;
  tai_khoan_id: string | null;
}
export const tkCua = (ds: TaiKhoanQuy[] | undefined, pt: string) => ds?.filter((k) => k.loai === LOAI_TK[pt]) ?? [];
/** Tài khoản sẽ ghi khi chưa chọn: đúng tài khoản mà mã QR đang hiện, không có thì tài khoản đầu tiên. */
export const tkMacDinh = (ds: TaiKhoanQuy[] | undefined, pt: string) => {
  const cua = tkCua(ds, pt);
  return tkNhan(cua) ?? cua[0];
};
export const roTaiKhoan = <T extends CachTra>(ds: TaiKhoanQuy[] | undefined, t: T): T => ({
  ...t,
  tai_khoan_id: t.tai_khoan_id ?? tkMacDinh(ds, t.phuong_thuc)?.id ?? null,
});

export function ChonTaiKhoan({ ds, tra, doi, ten }: { ds: TaiKhoanQuy[] | undefined; tra: CachTra; doi: (id: string) => void; ten: string }) {
  const cua = tkCua(ds, tra.phuong_thuc);
  if (cua.length < 2) return null;
  return (
    <select aria-label={ten} value={tra.tai_khoan_id ?? tkMacDinh(ds, tra.phuong_thuc)?.id} onChange={(e) => doi(e.target.value)}>
      {cua.map((k) => (
        <option key={k.id} value={k.id}>
          {k.ten} {k.so_tai_khoan}
        </option>
      ))}
    </select>
  );
}

/** Dùng trong hộp thu, chi: `gui` là phần gửi lên máy chủ, `o` là các ô chọn. */
export function useTraBang(dau: string, tkDau: string | null = null) {
  const { data } = useTai<TaiKhoanQuy[]>('/api/tai-khoan-quy');
  const [tra, dat] = useState<CachTra>({ phuong_thuc: dau, tai_khoan_id: tkDau });
  return {
    gui: roTaiKhoan(data, tra),
    o: (ten: string) => (
      <>
        <O ten={ten}>
          <select value={tra.phuong_thuc} onChange={(e) => dat({ phuong_thuc: e.target.value, tai_khoan_id: null })}>
            {Object.entries(PHUONG_THUC).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
        {tkCua(data, tra.phuong_thuc).length > 1 && (
          <O ten="Tài khoản">
            <ChonTaiKhoan ds={data} tra={tra} ten="Tài khoản" doi={(tai_khoan_id) => dat({ ...tra, tai_khoan_id })} />
          </O>
        )}
      </>
    ),
  };
}
