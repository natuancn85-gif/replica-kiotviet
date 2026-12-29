// Báo cáo đặt hàng: khách đặt bao nhiêu, đã giao bao nhiêu, còn phải giao bao nhiêu. Theo hàng hóa hoặc theo từng đơn.
import { useState } from 'react';
import type { DongDatHang, DongDonDat } from '../../../../shared/kieu.ts';
import { gio, TRANG_THAI, vnd } from '../../api.ts';
import { Bang, type Cot, O, the } from '../../ui.tsx';
import { NoiPhieu } from '../ChiTietPhieu.tsx';
import { NoiNguoi, NutHop } from '../Noi.tsx';
import { type CoO, cotMaHang, cotNguoi, cotTenHang, luong, type PKy, tien } from './chung.tsx';
import { LOC_HANG, useLoc } from './LocBaoCao.tsx';

type SoDat = CoO<'dat' | 'da_giao' | 'con_lai' | 'thoi' | 'gia_tri' | 'tien_giao' | 'tien_con'>;
const COT_SO: Cot<SoDat>[] = [
  { ...luong('Số lượng đặt', 'dat'), sap: 'dat' },
  { ...luong('Đã giao', 'da_giao'), sap: 'da_giao' },
  { ...luong('Còn phải giao', 'con_lai'), sap: 'con_lai' },
  { ...luong('Không giao nữa', 'thoi'), an: true },
  { ...tien('Giá trị đặt', 'gia_tri'), sap: 'gia_tri' },
  { ...tien('Giá trị đã giao', 'tien_giao'), sap: 'tien_giao', an: true },
  { ...tien('Giá trị còn phải giao', 'tien_con'), sap: 'tien_con' },
];

/** Mỗi đơn một dòng. Lọc theo hàng thì số lượng, giá trị chỉ tính phần hàng đó trong đơn. */
const BangDon = ({ loc, file }: { loc: Record<string, unknown>; file: string }) => (
  <Bang<DongDonDat>
    url="/api/bao-cao/dat-hang"
    loc={loc}
    file={file}
    rong="Không có đơn đặt nào trong kỳ"
    cot={[
      { ten: 'Mã đơn', sap: 'ma', ve: (r) => <NoiPhieu id={r.id} ma={r.ma} />, csv: (r) => r.ma },
      { ten: 'Thời gian', sap: 'thoi_gian', ve: (r) => gio(r.thoi_gian) },
      cotNguoi('Khách', 'khach', (r) => ({ ma: r.doi_tac_ma, ten: r.doi_tac })),
      { ten: 'Nhân viên', ve: (r) => <NoiNguoi ten={r.nguoi_ban} />, csv: (r) => r.nguoi_ban ?? '' },
      { ten: 'Trạng thái', ve: (r) => the(TRANG_THAI[r.trang_thai]!), csv: (r) => TRANG_THAI[r.trang_thai]![0] },
      { ten: 'Hẹn giao', an: true, ve: (r) => r.hen_ngay?.split('-').reverse().join('/') ?? '' },
      ...COT_SO,
      { ten: 'Tổng tiền của đơn', so: true, sap: 'tong', an: true, ve: (r) => vnd(r.tong), csv: (r) => r.tong },
      { ten: 'Cọc còn giữ', so: true, an: true, ve: (r) => vnd(r.coc_con), csv: (r) => r.coc_con },
    ]}
  />
);

export function DatHang({ ky }: PKy) {
  const [theo, dat] = useState('hang');
  const { loc, khung } = useLoc({
    o: ['trang_thai', 'khach', 'nhom_khach', 'nguoi_ban', ...LOC_HANG, ...(theo === 'hang' ? (['gop'] as const) : [])],
    ky,
  });
  const l = { tu: ky[0], den: ky[1], theo, ...loc };
  return (
    <>
      <div className="o-bao-cao khong-in">
        <O ten="Xem theo">
          <select value={theo} onChange={(e) => dat(e.target.value)}>
            <option value="hang">Theo hàng hóa</option>
            <option value="don">Theo giao dịch</option>
          </select>
        </O>
      </div>
      {khung}
      <p className="mo">Tính các đơn lập trong kỳ. Đã giao là số tới hôm nay, kể cả hóa đơn giao sau kỳ. Giá trị đã trừ giảm giá của đơn.</p>
      {theo === 'hang' ? (
        <Bang<DongDatHang>
          key="hang"
          url="/api/bao-cao/dat-hang"
          loc={l}
          file="dat-hang-theo-hang"
          rong="Không có đơn đặt nào trong kỳ"
          cot={[
            cotMaHang(),
            cotTenHang({ sap: 'ten' }),
            { ten: 'Đơn vị', ve: (r) => r.don_vi },
            {
              ten: 'Số đơn',
              so: true,
              ve: (r) => (
                <NutHop chu={r.so_don} ten={`Đơn đặt có ${r.ten}`}>
                  {() => <BangDon loc={{ ...l, theo: 'don', hang: r.id }} file="dat-hang-cua-mot-hang" />}
                </NutHop>
              ),
              csv: (r) => r.so_don,
              tong: (t) => t.so_don,
            },
            ...COT_SO,
          ]}
        />
      ) : (
        <BangDon key="don" loc={l} file="dat-hang-theo-don" />
      )}
    </>
  );
}
