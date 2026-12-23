import type { HangTim } from '../../../shared/kieu.ts';
import { soLe, vnd } from '../api.ts';

/** Dòng chữ nhỏ về hàng đã hứa với khách và hàng đang về; không có thì trống. Số theo đơn vị đang bán. */
export const datCua = (h: Pick<HangTim, 'dat_khach' | 'dat_ncc' | 'quy_doi'>) =>
  [
    Number(h.dat_khach) ? `Khách đặt ${soLe(Number(h.dat_khach) / Number(h.quy_doi))}` : '',
    Number(h.dat_ncc) ? `Đặt nhà cung cấp ${soLe(Number(h.dat_ncc) / Number(h.quy_doi))}` : '',
  ].filter(Boolean);
export const thuocTinhCua = (h: Pick<HangTim, 'thuoc_tinh'>) => h.thuoc_tinh?.map((t) => `${t.ten} ${t.gia_tri}`).join(', ') ?? '';

/** Một gợi ý hàng ở quầy: ngoài tên, giá, tồn còn có thuộc tính để phân biệt hàng cùng loại và số đã hứa với khách. */
export const veHangBan = (h: HangTim) => {
  const tt = thuocTinhCua(h);
  return (
    <>
      <span>
        <b>{h.ten}</b> <span className="the">{h.don_vi}</span>
        {tt && <span className="nho"> {tt}</span>}
        <br />
        <span className="mo nho">
          {[
            h.ma,
            h.lo && `${h.theo_doi === 'serial' ? 'Serial' : 'Lô'} ${h.lo.so_lo}`,
            h.loai !== 'dich_vu' && `Tồn ${soLe(Number(h.ton) / Number(h.quy_doi))}`,
            ...datCua(h),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <b>{vnd(h.gia_ban)}</b>
    </>
  );
};
