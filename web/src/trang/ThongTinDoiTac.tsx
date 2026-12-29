import type { ReactNode } from 'react';
import type { DoiTacTrongDanhSach } from '../../../shared/kieu.ts';
import { gio, soLe, vnd } from '../api.ts';
import { CauCoMa } from './CauCoMa.tsx';
import { anhDoiTac } from './FormDoiTac.tsx';
import { LinkNoi, NoiBangGia, NoiNguoi } from './Noi.tsx';

export const GIOI_TINH: Record<string, string> = { nam: 'Nam', nu: 'Nữ' };
export const LOAI_KHACH: Record<string, string> = { ca_nhan: 'Cá nhân', cong_ty: 'Công ty' };
export const ngayChu = (s: string | null) => (s ? s.split('-').reverse().join('/') : '');

const O = ({ ds }: { ds: [string, ReactNode][] }) =>
  ds.map(([t, v]) => (
    <div key={t}>
      <span className="mo nho">{t}</span>
      <br />
      {v || 'Chưa có'}
    </div>
  ));

/** Tên nhóm, bấm vào thấy mọi người cùng nhóm. Bên giao không có mục nhóm để mở. */
const oNhom = (r: DoiTacTrongDanhSach, ds: string[]) =>
  r.loai === 'giao_hang'
    ? ds.join(', ')
    : ds.map((n, i) => (
        <span key={n}>
          {i > 0 && ', '}
          <LinkNoi toi={`/doi-tac/${r.loai === 'khach' ? 'khach' : 'nha-cung-cap'}?nhom=${encodeURIComponent(n)}`}>{n}</LinkNoi>
        </span>
      ));

/** Phần thông tin trong chi tiết hồ sơ. Ô mới còn trống thì không hiện, để hồ sơ ít ô vẫn gọn. */
export function ThongTinDoiTac({ r }: { r: DoiTacTrongDanhSach }) {
  const khach = r.loai === 'khach';
  const chinh: [string, ReactNode][] = [
    ['Mã', r.ma],
    ['Số điện thoại', r.sdt],
    ['Địa chỉ', r.dia_chi],
    ['Nhóm', r.nhom && oNhom(r, [r.nhom])],
    ['Email', r.email],
    ['Mã số thuế', r.ma_so_thue],
    ...((khach
      ? [
          ['Nợ tối đa', r.no_toi_da ? `${vnd(r.no_toi_da)} đ` : 'Không giới hạn'],
          ...(Number(r.nhom_giam) ? [['Giảm theo nhóm', `${soLe(r.nhom_giam)}%`]] : []),
          ...(r.nhom_bang_gia_ten ? [['Bảng giá theo nhóm', <NoiBangGia key="bg" id={r.nhom_bang_gia} ten={r.nhom_bang_gia_ten} />]] : []),
        ]
      : []) as [string, ReactNode][]),
    ['Ghi chú', r.ghi_chu && <CauCoMa cau={r.ghi_chu} />],
    ['Ngày tạo', gio(r.tao_luc)],
  ];
  const them: [string, ReactNode][] = [
    ['Điện thoại 2', r.sdt2],
    ['Nhóm thêm', r.nhom_phu.length > 0 && oNhom(r, r.nhom_phu)],
    ['Tỉnh, thành phố', r.khu_vuc],
    ['Phường, xã', r.phuong_xa],
    ['Ngày sinh', ngayChu(r.ngay_sinh)],
    ['Giới tính', GIOI_TINH[r.gioi_tinh] ?? ''],
    ['Facebook', r.facebook],
    ['Loại khách', r.loai_khach === 'cong_ty' ? 'Công ty' : ''],
    ['Tên công ty', r.ten_cong_ty],
    ['Số căn cước', r.cccd],
    ['Người phụ trách', r.phu_trach && <NoiNguoi ten={r.phu_trach} />],
    ['Người tạo', r.nguoi_tao && <NoiNguoi ten={r.nguoi_tao} />],
    ['Ngày giao dịch cuối', gio(r.gd_cuoi)],
    ['Số ngày nợ', r.so_ngay_no === null ? '' : `${r.so_ngay_no} ngày`],
  ];
  const h = r.xuat_hd;
  const hoaDon: [string, ReactNode][] = [
    ['Tên người mua', h.ten_nguoi_mua],
    ['Tên công ty trên hóa đơn', h.ten_cong_ty],
    ['Mã số thuế trên hóa đơn', h.ma_so_thue],
    ['Địa chỉ xuất hóa đơn', [h.dia_chi, h.phuong_xa, h.khu_vuc].filter(Boolean).join(', ')],
    ['Số căn cước người mua', h.cccd],
    ['Số hộ chiếu', h.ho_chieu],
    ['Email nhận hóa đơn', h.email],
    ['Số điện thoại xuất hóa đơn', h.sdt],
    ['Ngân hàng', h.ngan_hang],
    ['Số tài khoản', h.so_tai_khoan],
  ];
  const co = (ds: [string, ReactNode][]) => ds.filter(([, v]) => !!v);
  return (
    <>
      {r.co_anh && <img className="anh-ho-so" src={anhDoiTac(r)} alt={`Ảnh ${r.ten}`} />}
      <div className="luoi2">
        <O ds={[...chinh, ...co(them)]} />
      </div>
      {co(hoaDon).length > 0 && (
        <>
          <h3>Thông tin xuất hóa đơn</h3>
          <div className="luoi2">
            <O ds={co(hoaDon)} />
          </div>
        </>
      )}
      {r.dia_chi_khac.length > 0 && (
        <>
          <h3>Nơi nhận hàng khác</h3>
          <ul style={{ margin: 0 }}>
            {r.dia_chi_khac.map((n, i) => (
              <li key={i}>{[[n.dia_chi, n.phuong_xa, n.khu_vuc].filter(Boolean).join(', '), n.ten, n.sdt].filter(Boolean).join('. ')}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
