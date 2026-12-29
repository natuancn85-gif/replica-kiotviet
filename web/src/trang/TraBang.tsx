// Chọn cách trả tiền và đúng tài khoản nhận, chi tiền. Mọi hộp có tiền đều dùng chung, để sổ quỹ ghi đúng nơi tiền thật nằm.
import { useState } from 'react';
import { LoiApi, PHUONG_THUC, useDanhMuc } from '../api.ts';
import { type TaiKhoanQuy, tkNhan } from '../qr.ts';
import { O, XacNhan } from '../ui.tsx';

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
  const data = useDanhMuc<TaiKhoanQuy[]>('/api/tai-khoan-quy');
  const [tra, dat] = useState<CachTra>({ phuong_thuc: dau, tai_khoan_id: tkDau });
  return {
    gui: roTaiKhoan(data, tra),
    dat,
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

/** Lệnh ghi phiếu; `them` là phần xác nhận khi người dùng bấm Vẫn chi. */
type LenhChi<T> = (them: { cho_quy_am?: true }) => Promise<T>;
/** Ghi phiếu có thể là phiếu chi. Chi quá số đang có trong quỹ thì hỏi lại; bấm Vẫn chi là gửi lại đúng phiếu đó. */
export function useChi<T>(xong: (r: T) => void) {
  const [hoi, dat] = useState<{ cau: string; ghi: LenhChi<T> } | null>(null);
  return {
    ghi: async (ghi: LenhChi<T>) => {
      try {
        xong(await ghi({}));
      } catch (e) {
        if (!(e instanceof LoiApi) || !e.kem?.quy_am) throw e;
        dat({ cau: e.message, ghi });
      }
    },
    hoi: hoi && (
      <XacNhan
        cau={`${hoi.cau}. Hãy đếm lại tiền và xem có quên ghi khoản thu nào không. Nếu tiền thật vẫn đủ thì cứ chi.`}
        nut="Vẫn chi"
        dong={() => dat(null)}
        lam={async () => xong(await hoi.ghi({ cho_quy_am: true }))}
      />
    ),
  };
}
