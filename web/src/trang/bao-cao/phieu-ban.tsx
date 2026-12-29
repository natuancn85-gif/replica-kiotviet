// Cột của bảng hóa đơn, phiếu trả, đơn đặt trong báo cáo. Số nhân với `dau` nên cộng các dòng đang hiện thì ra đúng dòng tổng.
import type { DongTong, PhieuBaoCao } from '../../../../shared/kieu.ts';
import { phanTramCua } from '../../../../shared/tinh.ts';
import { gio, soLe, TRANG_THAI, vnd } from '../../api.ts';
import { type Cot, the } from '../../ui.tsx';
import { NoiPhieu } from '../ChiTietPhieu.tsx';
import { NoiBangGia, NoiDoiTac, NoiNguoi } from '../Noi.tsx';

const so = (
  ten: string,
  k: 'tien_hang' | 'giam_gia' | 'phu_phi' | 'thu_khac_hoan' | 'tong' | 'da_tra',
  o: Partial<Cot<PhieuBaoCao>> = {},
): Cot<PhieuBaoCao> => ({
  ten,
  so: true,
  ve: (r) => vnd(r.dau * r[k]),
  csv: (r) => r.dau * r[k],
  tong: (t) => vnd(t[k]),
  ...o,
});
/** Vì sao một phiếu đã hủy vẫn đứng trong báo cáo của kỳ. */
export const tinhTrang = (r: Pick<PhieuBaoCao, 'trang_thai' | 'dau'>) =>
  r.trang_thai !== 'huy' ? '' : r.dau < 0 ? 'Phiếu kỳ trước, hủy trong kỳ này' : r.dau > 0 ? 'Đã hủy sau kỳ này' : 'Đã hủy';

/** Đầu dòng tổng: số phiếu tính vào kỳ, đúng bằng số phiếu ở báo cáo. Phiếu kỳ trước bị hủy trong kỳ này chỉ trừ tiền, không đếm. */
export const tongPhieu = (t: DongTong) => `Tổng ${vnd(t.so_phieu)} phiếu`;

const tenGia = (r: PhieuBaoCao) => r.bang_gia ?? (r.giao === null ? 'Không xác định' : 'Giá chung');

export function cotPhieu(loai: 'HD' | 'TH' | 'DH', giamGia = false): Cot<PhieuBaoCao>[] {
  const tra = loai === 'TH';
  const dat = loai === 'DH';
  return [
    {
      ten: 'Mã phiếu',
      sap: 'ma',
      ve: (r) => (
        <>
          <NoiPhieu id={r.id} ma={r.ma} />
          {tinhTrang(r) && (
            <>
              {' '}
              <span className="the do">{tinhTrang(r)}</span>
            </>
          )}
        </>
      ),
      csv: (r) => r.ma,
      tong: tongPhieu,
    },
    { ten: 'Thời gian', sap: 'thoi_gian', ve: (r) => gio(r.thoi_gian) },
    { ten: 'Khách', ve: (r) => <NoiDoiTac loai="khach" ma={r.doi_tac_ma} ten={r.doi_tac ?? 'Khách lẻ'} />, csv: (r) => r.doi_tac ?? 'Khách lẻ' },
    { ten: 'Người bán', ve: (r) => <NoiNguoi ten={r.nguoi_ban} />, csv: (r) => r.nguoi_ban ?? '' },
    { ten: 'Người tạo', an: true, ve: (r) => <NoiNguoi ten={r.nguoi_tao} />, csv: (r) => r.nguoi_tao },
    ...(tra
      ? [
          {
            ten: 'Hóa đơn gốc',
            ve: (r: PhieuBaoCao) => (r.goc_id ? <NoiPhieu id={r.goc_id} ma={r.ma_goc!} /> : 'Trả nhanh'),
            csv: (r: PhieuBaoCao) => r.ma_goc ?? 'Trả nhanh',
          },
        ]
      : []),
    ...(dat
      ? [{ ten: 'Trạng thái', ve: (r: PhieuBaoCao) => the(TRANG_THAI[r.trang_thai]!), csv: (r: PhieuBaoCao) => TRANG_THAI[r.trang_thai]![0] }]
      : []),
    { ten: 'Kênh bán', an: true, ve: (r) => r.kenh || 'Chưa ghi kênh' },
    { ten: 'Bảng giá', an: true, ve: (r) => <NoiBangGia id={r.bang_gia_id} ten={tenGia(r)} />, csv: tenGia },
    { ten: 'Cách bán', an: true, ve: (r) => (r.giao === null ? 'Không xác định' : r.giao ? 'Giao hàng' : 'Tại quầy') },
    { ten: 'Số lượng', so: true, an: !tra, ve: (r) => soLe(r.dau * Number(r.so_luong)), csv: (r) => r.dau * Number(r.so_luong) },
    { ten: 'Giảm trên từng dòng hàng', so: true, an: true, ve: (r) => vnd(r.dau * r.giam_dong), csv: (r) => r.dau * r.giam_dong },
    so(tra ? 'Tiền hàng trả' : 'Tiền hàng', 'tien_hang', { sap: 'tien_hang' }),
    ...(tra
      ? ([
          so('Thu khác hoàn lại', 'thu_khac_hoan', { an: true }),
          {
            ten: 'Phí trả hàng',
            so: true,
            ve: (r: PhieuBaoCao) => vnd(r.dau * (r.phu_phi + r.thu_khac_hoan)),
            csv: (r: PhieuBaoCao) => r.dau * (r.phu_phi + r.thu_khac_hoan),
            tong: (t) => vnd(Number(t.phu_phi) + Number(t.thu_khac_hoan)),
          },
        ] satisfies Cot<PhieuBaoCao>[])
      : [
          so('Giảm giá', 'giam_gia', { sap: 'giam_gia' }),
          ...(giamGia
            ? [
                {
                  ten: 'Tỷ lệ giảm',
                  so: true,
                  ve: (r: PhieuBaoCao) => (r.dau ? `${soLe(phanTramCua(r.giam_gia, r.tien_hang, 1))}%` : ''),
                  csv: (r: PhieuBaoCao) => phanTramCua(r.giam_gia, r.tien_hang, 1),
                },
              ]
            : []),
          ...(dat ? [] : [so('Thu khác', 'phu_phi', { an: true })]),
        ]),
    so(tra ? 'Tổng tiền trả' : 'Tổng tiền', 'tong', { sap: 'tong' }),
    so(dat ? 'Khách đặt cọc' : 'Đã thanh toán', 'da_tra', { an: giamGia }),
  ];
}
