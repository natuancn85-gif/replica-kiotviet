// Hàng bán theo khách, theo nhân viên; hàng nhập theo nhà cung cấp. Mỗi dòng là một cặp hàng và người, đứng chung bảng cho dễ so.
import type { DongHangBan, DongNhapHang, DongNhapNcc } from '../../../../shared/kieu.ts';
import { Bang, type Cot, useCo } from '../../ui.tsx';
import { cotMaHang, cotNguoi, luong, tien } from './chung.tsx';

type Loc = Record<string, unknown>;
/** `nguoiTruoc`: gom theo người trước rồi mới tới hàng. */
export function HangBan({ theo, nguoiTruoc, loc }: { theo: 'khach' | 'nhan_vien'; nguoiTruoc?: boolean; loc: Loc }) {
  const von = useCo()('gia_von.xem');
  const khach = theo === 'khach';
  const hang: Cot<DongHangBan>[] = [{ ten: 'Tên hàng', ve: (r) => r.ten }, cotMaHang({ an: nguoiTruoc })];
  const nguoi: Cot<DongHangBan>[] = [
    khach ? cotNguoi('Khách', 'khach', (r) => ({ ma: r.nguoi_ma, ten: r.nguoi })) : { ten: 'Nhân viên', ve: (r) => r.nguoi },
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
          { ten: 'Hóa đơn', so: true, an: true, ve: (r) => r.so_hoa_don, tong: (t) => t.so_hoa_don },
          tien('Tiền bán', 'tien_ban'),
          { ...tien('Tiền trả lại', 'tien_tra'), sap: 'tien_tra' },
          { ...tien('Doanh thu', 'doanh_thu'), sap: 'doanh_thu' },
          ...(von ? [tien('Giá vốn', 'gia_von'), tien('Lợi nhuận', 'loi_nhuan')] : []),
        ]}
      />
    </>
  );
}

const KHONG_CHI_PHI = 'Tiền nhập đã trừ giảm giá của cả phiếu. Chi phí nhập tính trên cả phiếu nên không chia vào từng hàng.';
export function HangNhap({ nguoiTruoc, loc }: { nguoiTruoc?: boolean; loc: Loc }) {
  const hang: Cot<DongNhapHang>[] = [{ ten: 'Tên hàng', ve: (r) => r.ten }, cotMaHang({ an: nguoiTruoc })];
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
          { ten: 'Phiếu nhập', so: true, an: true, ve: (r) => r.so_phieu, tong: (t) => t.so_phieu },
          { ...luong('Số lượng nhập', 'sl_nhap'), sap: 'sl_nhap' },
          { ...luong('Số lượng trả', 'sl_tra'), sap: 'sl_tra' },
          { ...tien('Tiền nhập', 'nhap'), sap: 'nhap' },
          { ...tien('Tiền trả hàng', 'tra'), sap: 'tra' },
          { ...tien('Nhập trừ trả', 'thuan'), sap: 'thuan' },
        ]}
      />
    </>
  );
}
export const NhapTheoNcc = ({ loc }: { loc: Loc }) => (
  <Bang<DongNhapNcc>
    url="/api/bao-cao/nhap-hang"
    loc={loc}
    rong="Không nhập hàng trong kỳ"
    file="nhap-hang-theo-nha-cung-cap"
    cot={[
      cotNguoi('Nhà cung cấp', 'ncc', (r) => r, { sap: 'ten' }),
      { ten: 'Mã', ve: (r) => r.ma },
      { ten: 'Phiếu nhập', so: true, ve: (r) => r.so_phieu, tong: (t) => t.so_phieu },
      { ...tien('Tiền hàng nhập', 'tien_hang'), sap: 'tien_hang' },
      { ...tien('Giảm giá', 'giam_gia'), sap: 'giam_gia' },
      { ...tien('Chi phí nhập', 'chi_phi'), sap: 'chi_phi', an: true },
      { ...tien('Tổng nhập', 'nhap'), sap: 'nhap' },
      { ten: 'Phiếu trả', so: true, an: true, ve: (r) => r.so_phieu_tra, tong: (t) => t.so_phieu_tra },
      { ...tien('Trả hàng nhập', 'tra'), sap: 'tra' },
      { ...tien('Nhập trừ trả', 'thuan'), sap: 'thuan' },
    ]}
  />
);
