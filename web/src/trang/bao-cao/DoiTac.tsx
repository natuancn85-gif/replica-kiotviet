// Báo cáo theo khách, theo nhà cung cấp, theo nhân viên.
import { useState } from 'react';
import { O } from '../../ui.tsx';
import type { PKy } from './chung.tsx';
import { LOC_HANG, useLoc } from './LocBaoCao.tsx';
import { HangBan, HangNhap, NhapTheoNcc } from './TheoNguoi.tsx';

export function TheoKhach({ ky }: PKy) {
  const { loc, khung } = useLoc({ o: ['nhom_khach', 'q_dt', ...LOC_HANG, 'gop'], ky });
  return (
    <>
      <h2>Hàng bán theo khách</h2>
      {khung}
      <HangBan theo="khach" nguoiTruoc loc={{ tu: ky[0], den: ky[1], ...loc }} />
    </>
  );
}
export function TheoNhanVien({ ky }: PKy) {
  const { loc, khung } = useLoc({ o: ['nguoi_ban', ...LOC_HANG, 'gop'], ky });
  return (
    <>
      <h2>Hàng bán theo nhân viên</h2>
      {khung}
      <HangBan theo="nhan_vien" nguoiTruoc loc={{ tu: ky[0], den: ky[1], ...loc }} />
    </>
  );
}
export function TheoNcc({ ky }: PKy) {
  const [xem, dat] = useState('nhap');
  const { loc, khung } = useLoc({
    o: ['nhom_ncc', 'q_dt', ...(xem === 'hang' ? [...LOC_HANG.filter((o) => o !== 'loai_hang'), 'gop' as const] : [])],
    ky,
  });
  const l = { tu: ky[0], den: ky[1], ...loc };
  return (
    <>
      <div className="o-bao-cao khong-in">
        <O ten="Mối quan tâm">
          <select value={xem} onChange={(e) => dat(e.target.value)}>
            <option value="nhap">Nhập hàng theo nhà cung cấp</option>
            <option value="hang">Hàng nhập theo nhà cung cấp</option>
          </select>
        </O>
      </div>
      {khung}
      {xem === 'nhap' ? <NhapTheoNcc loc={l} /> : <HangNhap nguoiTruoc loc={l} />}
    </>
  );
}
