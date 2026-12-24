import type { AnTien, PhieuTrongDanhSach } from '../../../shared/kieu.ts';
import { gio, soLe, TRANG_THAI, vnd } from '../api.ts';
import { type Cot, the } from '../ui.tsx';
import { LA_KHO, NoiPhieu } from './ChiTietPhieu.tsx';
import { Lech } from './HopPhieu.tsx';

export type DongDs = AnTien<PhieuTrongDanhSach>;
type C = Cot<DongDs>;
type Khoa = keyof DongDs;
type Them = Pick<C, 'an' | 'sap'>;
const AN: Them = { an: true };

/** Cột tiền có dòng tổng; máy chủ cộng sẵn các ô này. */
const tien = (
  ten: string,
  k: 'tien_hang' | 'giam_gia' | 'tong' | 'da_tra' | 'phu_phi' | 'thu_khac_hoan' | 'tien_thue' | 'con_no',
  o: Them = {},
): C => ({
  ten,
  so: true,
  sap: k,
  ve: (r) => vnd(r[k]),
  csv: (r) => r[k],
  tong: (t) => vnd(t[k]),
  ...o,
});
const tienDong = (ten: string, k: 'gt_thuc' | 'gt_tang' | 'gt_giam' | 'gt_nhan' | 'da_tra_ncc'): C => ({
  ten,
  so: true,
  an: true,
  ve: (r) => vnd(r[k]),
  csv: (r) => r[k],
});
const so = (ten: string, k: 'so_luong' | 'sl_thuc' | 'sl_nhan' | 'so_mat_hang' | 'so_ngay_cho', o: Them = AN): C => ({
  ten,
  so: true,
  ve: (r) => (r[k] === null ? '' : soLe(r[k])),
  csv: (r) => (r[k] === null ? null : Number(r[k])),
  ...o,
});
const lech = (ten: string, tinh: (r: DongDs) => number, o: Them = AN): C => ({ ten, so: true, ve: (r) => <Lech n={tinh(r)} />, csv: tinh, ...o });
const chu = (ten: string, k: Khoa, o: Them = AN): C => ({ ten, ve: (r) => String(r[k] ?? ''), ...o });
const luc = (ten: string, k: 'thoi_gian' | 'lap_luc' | 'cap_nhat_luc' | 'nhan_luc' | 'giao_luc', o: Them = AN): C => ({
  ten,
  sap: k === 'giao_luc' ? undefined : k,
  ve: (r) => (r[k] ? gio(r[k]) : ''),
  ...o,
});
const ngay = (s: string | null) => s?.split('-').reverse().join('/') ?? '';
/** Mã phiếu lập ra từ phiếu này, bấm vào là mở. */
const con = (ten: string): C => ({
  ten,
  an: true,
  ve: (r) => r.phieu_con?.map((p, i) => [i > 0 && ', ', <NoiPhieu key={p.id} id={p.id} ma={p.ma} />]),
  csv: (r) => r.ma_tra,
});
const goc = (ten: string, trong = '', o: Them = AN): C => ({
  ten,
  ve: (r) => (r.goc_id && r.ma_goc ? <NoiPhieu id={r.goc_id} ma={r.ma_goc} /> : trong),
  csv: (r) => r.ma_goc ?? trong,
  ...o,
});
const KHACH: C[] = [
  chu('Mã khách', 'doi_tac_ma'),
  chu('Điện thoại', 'doi_tac_sdt'),
  chu('Địa chỉ', 'doi_tac_dia_chi'),
  chu('Khu vực, phường xã', 'doi_tac_khu_vuc'),
  { ten: 'Ngày sinh', an: true, ve: (r) => ngay(r.doi_tac_ngay_sinh) },
];
const ghiChu = chu('Ghi chú', 'ghi_chu');
const taoLuc = luc('Thời gian tạo', 'lap_luc');
const capNhat = luc('Ngày cập nhật', 'cap_nhat_luc');
const soLuong = so('Tổng số lượng', 'so_luong');
const soMatHang = so('Số mặt hàng', 'so_mat_hang');
/** Người lập phiếu lần đầu, kể cả lúc còn là phiếu tạm. */
const lap = chu('Người tạo', 'nguoi_lap', {});
const soMat = so('Số mặt hàng', 'so_mat_hang', {});
const hen: C = { ten: 'Hẹn giao', ve: (r) => ngay(r.hen_ngay) };
const ncc: C = { ten: 'Nhà cung cấp', ve: (r) => r.doi_tac ?? '' };
const khach: C = { ten: 'Khách hàng', ve: (r) => r.doi_tac ?? 'Khách lẻ' };
const vonNeu = (xem: boolean, ...c: C[]) => (xem ? c : []);

/** Cột riêng của từng loại phiếu, nằm giữa Thời gian và Trạng thái. */
const COT: Record<string, (von: boolean) => C[]> = {
  HD: () => [
    khach,
    ...KHACH,
    chu('Email', 'doi_tac_email'),
    tien('Tiền hàng', 'tien_hang'),
    tien('Giảm giá', 'giam_gia'),
    tien('Thuế', 'tien_thue', AN),
    tien('Khách phải trả', 'tong'),
    tien('Khách đã trả', 'da_tra'),
    tien('Còn nợ', 'con_no'),
    lap,
    chu('Người bán', 'nguoi_ban'),
    chu('Kênh bán', 'kenh'),
    chu('Bảng giá', 'bang_gia'),
    goc('Mã đặt hàng'),
    con('Mã trả hàng'),
    luc('Thời gian giao hàng', 'giao_luc'),
    taoLuc,
    capNhat,
    ghiChu,
  ],
  TH: () => [
    khach,
    chu('Mã khách', 'doi_tac_ma'),
    goc('Theo phiếu', 'Trả nhanh', {}),
    tien('Tổng tiền hàng', 'tien_hang', AN),
    tien('Giảm giá', 'giam_gia', AN),
    { ten: 'Tổng sau giảm giá', so: true, an: true, ve: (r) => vnd((r.tien_hang ?? 0) - r.giam_gia), csv: (r) => (r.tien_hang ?? 0) - r.giam_gia },
    tien('Thu khác hoàn lại', 'thu_khac_hoan', AN),
    { ten: 'Phí trả hàng', so: true, an: true, ve: (r) => vnd(r.phu_phi + r.thu_khac_hoan), csv: (r) => r.phu_phi + r.thu_khac_hoan },
    tien('Tổng cộng', 'tong'),
    tien('Đã thanh toán', 'da_tra'),
    lap,
    chu('Người nhận trả', 'nguoi_lam'),
    chu('Người bán', 'nguoi_ban'),
    chu('Kênh bán', 'kenh'),
    chu('Mã vận đơn lúc bán', 'van_don_ban'),
    taoLuc,
    ghiChu,
  ],
  DH: () => [
    khach,
    ...KHACH,
    hen,
    so('Số ngày chờ', 'so_ngay_cho', {}),
    tien('Tổng tiền hàng', 'tien_hang', AN),
    tien('Giảm giá', 'giam_gia', AN),
    tien('Tổng cộng', 'tong'),
    tien('Đã đặt cọc', 'da_tra'),
    lap,
    chu('Người nhận đặt', 'nguoi_ban'),
    chu('Kênh bán', 'kenh'),
    con('Mã hóa đơn'),
    taoLuc,
    capNhat,
    ghiChu,
  ],
  DN: () => [
    ncc,
    hen,
    so('Số ngày chờ', 'so_ngay_cho', {}),
    soLuong,
    soMatHang,
    tien('Tổng tiền hàng', 'tien_hang', AN),
    tien('Giảm giá', 'giam_gia', AN),
    tien('Tổng cộng', 'tong'),
    tienDong('Tiền đã trả nhà cung cấp', 'da_tra_ncc'),
    con('Mã phiếu nhập'),
    lap,
    chu('Người đặt', 'nguoi_lam'),
    taoLuc,
    capNhat,
    ghiChu,
  ],
  PN: () => [
    chu('Mã nhà cung cấp', 'doi_tac_ma'),
    ncc,
    chu('Số hóa đơn đầu vào', 'so_ngoai'),
    soLuong,
    soMatHang,
    tien('Tiền hàng', 'tien_hang'),
    tien('Giảm giá', 'giam_gia'),
    tien('Tổng cộng', 'tong'),
    tien('Đã thanh toán', 'da_tra'),
    goc('Mã đặt hàng nhập'),
    con('Mã trả hàng nhập'),
    lap,
    chu('Người nhập', 'nguoi_lam'),
    taoLuc,
    capNhat,
    ghiChu,
  ],
  TN: () => [
    ncc,
    goc('Theo phiếu', '', {}),
    soLuong,
    soMatHang,
    tien('Tổng tiền hàng', 'tien_hang', AN),
    tien('Giảm giá', 'giam_gia', AN),
    tien('Tổng cộng', 'tong'),
    tien('Đã thanh toán', 'da_tra'),
    lap,
    chu('Người trả', 'nguoi_lam'),
    taoLuc,
    ghiChu,
  ],
  KK: (von) => [
    soMat,
    so('Tổng số thực tế', 'sl_thuc'),
    ...vonNeu(von, tienDong('Giá trị thực tế', 'gt_thuc')),
    lech('Tổng số lệch', (r) => Number(r.sl_tang) + Number(r.sl_giam), {}),
    lech('Số lệch tăng', (r) => Number(r.sl_tang)),
    ...vonNeu(von, tienDong('Giá trị lệch tăng', 'gt_tang')),
    lech('Số lệch giảm', (r) => Number(r.sl_giam)),
    ...vonNeu(von, tienDong('Giá trị lệch giảm', 'gt_giam'), tien('Giá trị lệch', 'tong')),
    lap,
    chu('Người kiểm', 'nguoi_lam'),
    { ten: 'Ngày cân bằng', an: true, ve: (r) => (r.trang_thai === 'tam' ? '' : gio(r.thoi_gian)) },
    { ten: 'Người cân bằng', an: true, ve: (r) => (r.trang_thai === 'tam' ? '' : r.nguoi_tao) },
    taoLuc,
    ghiChu,
  ],
  CH: (von) => [
    chu('Từ chi nhánh', 'chi_nhanh', {}),
    chu('Đến chi nhánh', 'chi_nhanh_den', {}),
    soMat,
    so('Tổng số lượng chuyển', 'so_luong', {}),
    so('Tổng số lượng nhận', 'sl_nhan', {}),
    ...vonNeu(von, tien('Giá trị chuyển', 'tong'), tienDong('Giá trị nhận', 'gt_nhan')),
    lap,
    luc('Ngày nhận', 'nhan_luc'),
    chu('Người nhận', 'nhan_boi'),
    taoLuc,
    ghiChu,
  ],
  XH: (von) => [
    chu('Lý do', 'ly_do', {}),
    soMat,
    ...vonNeu(von, tien('Tổng giá trị hủy', 'tong')),
    lap,
    chu('Người xuất hủy', 'nguoi_lam'),
    taoLuc,
    ghiChu,
  ],
  XN: (von) => [
    chu('Loại xuất', 'ly_do', {}),
    chu('Người nhận', 'nguoi_nhan', {}),
    soMat,
    ...vonNeu(von, tien('Tổng giá trị', 'tong')),
    chu('Người xuất', 'nguoi_lam', {}),
    lap,
    taoLuc,
    ghiChu,
  ],
  SX: (von) => [soMat, ...vonNeu(von, tien('Giá trị vốn', 'tong')), lap, taoLuc, ghiChu],
};

export function cotPhieu(loai: string, von: boolean): C[] {
  const don = loai === 'DH' || loai === 'DN';
  return [
    { ten: 'Mã phiếu', sap: 'ma', ve: (r) => <b>{r.ma}</b>, csv: (r) => r.ma },
    luc('Thời gian', 'thoi_gian', {}),
    ...(Object.hasOwn(COT, loai) ? COT[loai]!(von) : []),
    ...(loai === 'CH' ? [] : [chu('Chi nhánh', 'chi_nhanh')]),
    {
      ten: 'Trạng thái',
      ve: (r) => (
        <>
          {the(TRANG_THAI[r.trang_thai]!)}
          {r.ma_tra && !don && !LA_KHO.includes(loai) && (
            <>
              {' '}
              <span className="the">Có trả hàng</span>
            </>
          )}
        </>
      ),
      csv: (r) => TRANG_THAI[r.trang_thai]![0],
    },
  ];
}
