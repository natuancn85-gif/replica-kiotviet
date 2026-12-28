// Hàng bán theo khách, theo nhân viên; hàng nhập theo nhà cung cấp. Mỗi dòng là một cặp hàng và người, đứng chung bảng cho dễ so.
import type { ReactNode } from 'react';
import type { DongHangBan, DongNhapHang, DongNhapNcc } from '../../../../shared/kieu.ts';
import { soLe, vnd } from '../../api.ts';
import { Bang, type Cot, useCo } from '../../ui.tsx';
import { NoiDoiTac, NoiNguoi } from '../Noi.tsx';
import { cotMaHang, cotNguoi, cotTenHang, luong, tien } from './chung.tsx';
import { MoPhieuBan, MoPhieuKy } from './nguon.tsx';

type Loc = Record<string, unknown>;
/** Mã của dòng là mã hàng, dấu hai chấm, mã người; dòng không ghi người thì phần sau trống. */
const haiMa = (r: { id: string }) => r.id.split(':') as [string, string];
/** `nguoiTruoc`: gom theo người trước rồi mới tới hàng. */
export function HangBan({ theo, nguoiTruoc, loc }: { theo: 'khach' | 'nhan_vien'; nguoiTruoc?: boolean; loc: Loc }) {
  const von = useCo()('gia_von.xem');
  const khach = theo === 'khach';
  const hang: Cot<DongHangBan>[] = [cotTenHang(), cotMaHang({ an: nguoiTruoc })];
  const phieu = (loai: 'HD' | 'TH', r: DongHangBan, chu: ReactNode, so: number) => {
    const [mon, ai] = haiMa(r);
    // Hóa đơn không ghi người bán thì không có ô lọc nào chỉ ra được.
    const loc2 = khach ? { khach: ai || 'le' } : { nguoi_ban: ai };
    return <MoPhieuBan loai={loai} chu={chu} co={!!so && (khach || !!ai)} loc={{ ...loc, ...loc2, hang: mon }} them={`có ${r.ten}, ${r.nguoi}`} />;
  };
  const nguoi: Cot<DongHangBan>[] = [
    khach
      ? cotNguoi('Khách', 'khach', (r) => ({ ma: r.nguoi_ma, ten: r.nguoi }))
      : { ten: 'Nhân viên', ve: (r) => (haiMa(r)[1] ? <NoiNguoi ten={r.nguoi} /> : r.nguoi), csv: (r) => r.nguoi },
    ...(khach ? [{ ten: 'Mã khách', an: true, ve: (r: DongHangBan) => r.nguoi_ma }] : []),
  ];
  const tenTep = khach ? 'khach' : 'nhan-vien';
  return (
    <>
      <p className="mo">Thu khác và phí trả hàng tính trên cả hóa đơn, không thuộc hàng nào, nên không có ở đây.</p>
      <Bang<DongHangBan>
        key={`${theo}${nguoiTruoc}`}
        url="/api/bao-cao/hang-ban"
        loc={{ ...loc, theo, xep: nguoiTruoc ? 'nguoi' : 'hang' }}
        rong="Không có số liệu trong kỳ"
        file={nguoiTruoc ? `hang-ban-theo-${tenTep}` : `${tenTep}-theo-hang-ban`}
        cot={[
          ...(nguoiTruoc ? [...nguoi, ...hang] : [...hang, ...nguoi]),
          { ...luong('Số lượng', 'so_luong'), sap: 'so_luong' },
          { ten: 'Hóa đơn', so: true, ve: (r) => phieu('HD', r, r.so_hoa_don, r.so_hoa_don), csv: (r) => r.so_hoa_don, tong: (t) => t.so_hoa_don },
          tien('Tiền bán', 'tien_ban'),
          { ...tien('Tiền trả lại', 'tien_tra'), sap: 'tien_tra', ve: (r) => phieu('TH', r, vnd(r.tien_tra), r.tien_tra) },
          { ...tien('Doanh thu', 'doanh_thu'), sap: 'doanh_thu' },
          ...(von ? [tien('Giá vốn', 'gia_von'), tien('Lợi nhuận', 'loi_nhuan')] : []),
        ]}
      />
    </>
  );
}

const KHONG_CHI_PHI = 'Tiền nhập đã trừ giảm giá của cả phiếu. Chi phí nhập tính trên cả phiếu nên không chia vào từng hàng.';
export function HangNhap({ nguoiTruoc, loc }: { nguoiTruoc?: boolean; loc: Loc }) {
  const hang: Cot<DongNhapHang>[] = [cotTenHang(), cotMaHang({ an: nguoiTruoc })];
  const phieu = (loai: 'PN' | 'TN', r: DongNhapHang, chu: ReactNode, so: number) => {
    const [mon, ai] = haiMa(r);
    return <MoPhieuKy loai={loai} chu={chu} co={!!so} loc={{ ...loc, khach: ai || 'le', hang: mon }} them={`có ${r.ten}, ${r.nguoi}`} />;
  };
  const nguoi: Cot<DongNhapHang>[] = [
    cotNguoi('Nhà cung cấp', 'ncc', (r) => ({ ma: r.nguoi_ma, ten: r.nguoi })),
    { ten: 'Mã nhà cung cấp', an: true, ve: (r) => r.nguoi_ma },
  ];
  return (
    <>
      <p className="mo">{KHONG_CHI_PHI}</p>
      <Bang<DongNhapHang>
        key={`${nguoiTruoc}`}
        url="/api/bao-cao/hang-nhap"
        loc={{ ...loc, xep: nguoiTruoc ? 'nguoi' : 'hang' }}
        rong="Không nhập hàng trong kỳ"
        file={nguoiTruoc ? 'hang-nhap-theo-nha-cung-cap' : 'nha-cung-cap-theo-hang-nhap'}
        cot={[
          ...(nguoiTruoc ? [...nguoi, ...hang] : [...hang, ...nguoi]),
          { ten: 'Phiếu nhập', so: true, ve: (r) => phieu('PN', r, r.so_phieu, r.so_phieu), csv: (r) => r.so_phieu, tong: (t) => t.so_phieu },
          { ...luong('Số lượng nhập', 'sl_nhap'), sap: 'sl_nhap' },
          { ...luong('Số lượng trả', 'sl_tra'), sap: 'sl_tra', ve: (r) => phieu('TN', r, soLe(r.sl_tra), Number(r.sl_tra)) },
          { ...tien('Tiền nhập', 'nhap'), sap: 'nhap' },
          { ...tien('Tiền trả hàng', 'tra'), sap: 'tra' },
          { ...tien('Nhập trừ trả', 'thuan'), sap: 'thuan' },
        ]}
      />
    </>
  );
}
const cuaNcc = (loai: 'PN' | 'TN', r: DongNhapNcc, loc: Loc, chu: ReactNode, so: number) => (
  <MoPhieuKy loai={loai} chu={chu} co={!!so} loc={{ ...loc, khach: r.id === 'khong' ? 'le' : r.id }} them={`của ${r.ten}`} />
);
export const NhapTheoNcc = ({ loc }: { loc: Loc }) => (
  <Bang<DongNhapNcc>
    url="/api/bao-cao/nhap-hang"
    loc={loc}
    rong="Không nhập hàng trong kỳ"
    file="nhap-hang-theo-nha-cung-cap"
    cot={[
      cotNguoi('Nhà cung cấp', 'ncc', (r) => r, { sap: 'ten' }),
      { ten: 'Mã', ve: (r) => <NoiDoiTac loai="ncc" ma={r.ma} ten={r.ma} />, csv: (r) => r.ma },
      { ten: 'Phiếu nhập', so: true, ve: (r) => cuaNcc('PN', r, loc, r.so_phieu, r.so_phieu), csv: (r) => r.so_phieu, tong: (t) => t.so_phieu },
      { ...tien('Tiền hàng nhập', 'tien_hang'), sap: 'tien_hang' },
      { ...tien('Giảm giá', 'giam_gia'), sap: 'giam_gia' },
      { ...tien('Chi phí nhập', 'chi_phi'), sap: 'chi_phi', an: true },
      { ...tien('Tổng nhập', 'nhap'), sap: 'nhap' },
      {
        ten: 'Phiếu trả',
        so: true,
        an: true,
        ve: (r) => cuaNcc('TN', r, loc, r.so_phieu_tra, r.so_phieu_tra),
        csv: (r) => r.so_phieu_tra,
        tong: (t) => t.so_phieu_tra,
      },
      { ...tien('Trả hàng nhập', 'tra'), sap: 'tra', ve: (r) => cuaNcc('TN', r, loc, vnd(r.tra), r.tra) },
      { ...tien('Nhập trừ trả', 'thuan'), sap: 'thuan' },
    ]}
  />
);
