import { ArrowLeftRight, Barcode, Copy, NotebookPen, PackageCheck, Pencil, Printer, Truck, Undo2, Wrench } from 'lucide-react';
import { Fragment, type ReactNode, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { LoaiKhoan } from '../../../shared/kieu.ts';
import type { PhieuNoi } from '../../../shared/kieu-noi.ts';
import type { Quyen } from '../../../shared/quyen.ts';
import { gio, gui, layChiNhanh, ngayCua, soLe, THUE_SUAT, TRANG_THAI, TT_GIAO, TT_SUA, TT_TIN, thamSo, useDanhMuc, useTai, vnd } from '../api.ts';
import { catTen } from '../cat-ten.ts';
import { diaChiDu } from '../giao.ts';
import { baoGiaTu, inChungTu, type MauCo } from '../in.ts';
import { bao, baoLoi, Cuon, Hop, LamMoiCtx, the, useCo, useToi, XacNhan } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { ChiTietDichVu } from './ChiTietDichVu.tsx';
import { DsViec } from './DsViec.tsx';
import { truocThue } from './dong-phieu.ts';
import { NutNo } from './HopNo.tsx';
import { HopGhiChu, HopKetThuc, HopNhan, HopTra, Lech, type PhieuXem } from './HopPhieu.tsx';
import { ngayLo } from './Lo.tsx';
import {
  dongGoi,
  duongUuDai,
  LinkNoi,
  NoiBangGia,
  NoiDoiTac,
  NoiDot,
  NoiHang,
  NoiLo,
  NoiNguoi,
  NoiQuy,
  NoiSua,
  NoiTkQuy,
  NoiVoucher,
  NutHop,
  useDungSua,
} from './Noi.tsx';

export const LOAI: Record<string, { ten: string; quyen: Quyen[]; lap?: Quyen; rong: string }> = {
  HD: {
    ten: 'Hóa đơn',
    quyen: ['ban.tao', 'bao_cao.xem'],
    rong: 'Chưa có hóa đơn nào ở đây. Bấm Bán hàng ở góc trên để bán. Đang tìm hay lọc thì bỏ bớt điều kiện',
  },
  DH: {
    ten: 'Đặt hàng',
    quyen: ['ban.tao', 'bao_cao.xem'],
    rong: 'Chưa có đơn đặt hàng nào khớp. Lập đơn ở màn hình bán hàng, nút Đặt hàng, nhận cọc',
  },
  DN: {
    ten: 'Đặt hàng nhập',
    quyen: ['nhap.tao'],
    lap: 'nhap.tao',
    rong: 'Chưa có đơn đặt hàng nhập nào ở đây. Bấm Lập phiếu để đặt hàng nhà cung cấp',
  },
  TH: {
    ten: 'Trả hàng',
    quyen: ['ban.tao', 'tra_hang.tao'],
    lap: 'tra_hang.nhanh',
    rong: 'Chưa có phiếu trả hàng nào ở đây. Khách trả hàng thì mở hóa đơn đã bán rồi bấm Trả hàng',
  },
  PN: { ten: 'Nhập hàng', quyen: ['nhap.tao'], lap: 'nhap.tao', rong: 'Chưa có phiếu nhập nào ở đây. Bấm Lập phiếu để nhập hàng vào kho' },
  TN: { ten: 'Trả hàng nhập', quyen: ['nhap.tao'], rong: 'Chưa có phiếu trả hàng nhập. Mở một phiếu nhập rồi bấm Trả hàng nhập' },
  KK: { ten: 'Kiểm kho', quyen: ['kho.kiem'], lap: 'kho.kiem', rong: 'Chưa có phiếu kiểm nào ở đây. Bấm Lập phiếu để đếm và sửa tồn kho' },
  CH: {
    ten: 'Chuyển hàng',
    quyen: ['kho.chuyen'],
    lap: 'kho.chuyen',
    rong: 'Chưa có phiếu chuyển nào ở đây. Bấm Lập phiếu để gửi hàng sang chi nhánh khác',
  },
  XH: {
    ten: 'Xuất hủy',
    quyen: ['kho.xuat_huy'],
    lap: 'kho.xuat_huy',
    rong: 'Chưa có phiếu xuất hủy nào ở đây. Bấm Lập phiếu khi có hàng hỏng, hết hạn',
  },
  XN: {
    ten: 'Xuất dùng nội bộ',
    quyen: ['kho.xuat_huy'],
    lap: 'kho.xuat_huy',
    rong: 'Chưa có phiếu xuất dùng nội bộ nào ở đây. Bấm Lập phiếu khi lấy hàng ra dùng cho cửa hàng, làm mẫu hoặc tặng',
  },
  SX: {
    ten: 'Sản xuất',
    quyen: ['kho.san_xuat'],
    lap: 'kho.san_xuat',
    rong: 'Chưa có phiếu sản xuất nào ở đây. Bấm Lập phiếu để làm ra thành phẩm từ nguyên liệu',
  },
  DV: { ten: 'Mua dịch vụ', quyen: ['nhap.tao', 'quy.lap'], rong: 'Chưa có phiếu mua dịch vụ nào ở đây' },
};
/** Dòng bấm nằm cuối màn thì nút vừa mở ra bị khuất: kéo tới vừa đủ thấy. */
const hienRa = (e: HTMLElement | null) => e?.scrollIntoView({ block: 'nearest' });
export const LA_KHO = ['KK', 'CH', 'XH', 'XN', 'SX'];
/** Người đứng tên làm phiếu, khác người bấm máy lập phiếu. */
export const TEN_NGUOI: Record<string, string> = {
  PN: 'Người nhập',
  DN: 'Người đặt',
  TN: 'Người trả',
  TH: 'Người nhận trả',
  KK: 'Người kiểm',
  CH: 'Người chuyển',
  XH: 'Người xuất hủy',
  XN: 'Người xuất',
  SX: 'Người sản xuất',
};
/** Ngân hàng đã báo tiền về cho phiếu thu này chưa. */
export const DaVe = ({ q }: { q: { so_tien: number; da_ve: number | null } }) =>
  the((q.da_ve ?? 0) >= q.so_tien ? ['Đã thấy tiền về', 'xanh'] : q.da_ve ? [`Mới về ${vnd(q.da_ve)} đ`, 'vang'] : ['Chưa thấy tiền về', 'vang']);
/** Mã phiếu bấm được, mở chi tiết ngay tại chỗ. Người không xem được loại phiếu đó chỉ thấy chữ. Không có `loai` thì nhìn hai chữ đầu của mã. */
export function NoiPhieu({ id, ma, loai = ma.slice(0, 2) }: { id: string; ma: string; loai?: string }) {
  const co = useCo();
  if (Object.hasOwn(LOAI, loai) && !co(...LOAI[loai]!.quyen)) return ma;
  return (
    <NutHop chu={ma} ten={`Phiếu ${ma}`}>
      {(daDoi) => <ChiTietPhieu id={id} lai={daDoi} />}
    </NutHop>
  );
}

export const HopPhieu = ({ id, ma, dong, daDoi }: { id: string; ma: string; dong: () => void; daDoi: () => void }) => (
  <Hop rong ten={`Phiếu ${ma}`} dong={dong}>
    <ChiTietPhieu id={id} lai={daDoi} />
  </Hop>
);

/** Tên và số tiền từng khoản nằm trong ô phí ngay phía trên. */
const Khoan = ({ p, loai }: { p: PhieuXem; loai: LoaiKhoan[] }) =>
  p.khoan_phu
    .filter((k) => loai.includes(k.loai))
    .map((k, i) => (
      <Fragment key={i}>
        <span className="mo nho">{k.ten}</span>
        <span className="mo nho">{vnd(k.so_tien)}</span>
      </Fragment>
    ));

/** Các lần thu, chi tiền của phiếu. */
function LichSuTien({ p }: { p: PhieuXem }) {
  if (!p.quy.length) return null;
  return (
    <div>
      <b>Lịch sử thanh toán</b>
      {p.quy.map((q) => (
        <div key={q.id} className="mo">
          {gio(q.thoi_gian)}, <NoiQuy id={q.id} ma={q.ma} />: {q.chieu === 'thu' ? 'thu' : 'chi'} {vnd(q.so_tien)} đ,{' '}
          <NoiTkQuy id={q.tai_khoan_id} ten={q.tai_khoan} />, người {q.chieu === 'thu' ? 'thu' : 'chi'} <NoiNguoi ten={q.nguoi_tao} />
          {q.dao_cua_id ? ', phiếu hủy' : ''}{' '}
          {q.chieu === 'thu' && q.phuong_thuc === 'chuyen_khoan' && !q.da_huy && !q.dao_cua_id && q.da_ve !== null && <DaVe q={q} />}
        </div>
      ))}
    </div>
  );
}

const giaoCua = ({ giao: g }: PhieuXem): [string, ReactNode][] =>
  g
    ? [
        ['Giao hàng', the(TT_GIAO[g.trang_thai]!)],
        ['Người nhận', `${g.nguoi_nhan} ${g.sdt}`],
        ['Địa chỉ giao', diaChiDu(g)],
        ['Bên giao', g.doi_tac && <NoiDoiTac loai="giao_hang" ma={g.doi_tac_ma} ten={g.doi_tac} />],
        ...dongGoi(g),
        ['Giao xong lúc', g.giao_luc && gio(g.giao_luc)],
        ['Nhờ thu hộ', g.thu_ho > 0 && `${vnd(g.thu_ho)} đ`],
        ['Phí trả bên giao', g.phi > 0 && `${vnd(g.phi)} đ`],
      ]
    : [];

const TT_TANG = (v: PhieuXem['voucher_tang'][number]) =>
  v.da_dung
    ? 'đã dùng'
    : !v.hoat_dong
      ? 'đã hủy'
      : v.het_vi_tra
        ? 'không dùng được nữa vì khách đã trả hàng'
        : `hạn dùng ${v.den_ngay.split('-').reverse().join('/')}`;
const cacPhieu = <T extends PhieuNoi>(ds: T[], ve: (p: T) => ReactNode) =>
  ds.length > 0 &&
  ds.map((p, i) => (
    <Fragment key={p.id}>
      {i > 0 && ', '}
      {ve(p)}
    </Fragment>
  ));
const voucherTang = (p: PhieuXem) =>
  p.voucher_tang.map((v, i) => (
    <Fragment key={v.ma}>
      {i > 0 && '; '}
      <NoiVoucher ma={v.ma} /> (<NoiDot ten={v.ten} />
      ), {TT_TANG(v)}
      {v.dung_o && v.dung_o_id && (
        <>
          {' '}
          ở <NoiPhieu id={v.dung_o_id} ma={v.dung_o} loai="HD" />
        </>
      )}
    </Fragment>
  ));
/** Đơn đặt có hẹn giao: giao tới đâu, ai giao. */
const henGiao = ({ giao_dat: g }: PhieuXem): [string, ReactNode][] =>
  g
    ? [
        ['Giao đến', [g.nguoi_nhan, g.sdt, diaChiDu(g)].filter(Boolean).join(', ')],
        ['Bên giao', g.doi_tac && <NoiDoiTac loai="giao_hang" ma={g.doi_tac_ma} ten={g.doi_tac} />],
        ['Phí trả bên giao', g.phi && `${vnd(g.phi)} đ`],
        ['Mã vận đơn', g.ma_van_don],
        ...dongGoi(g),
      ]
    : [];
/** Hàng trong combo, nguyên liệu của hàng sản xuất. */
const MonCon = ({ ds }: { ds: NonNullable<PhieuXem['dong'][number]['thanh_phan']> }) =>
  ds.map((x, i) => (
    <Fragment key={x.ma}>
      {i > 0 && ', '}
      {soLe(x.so_luong)} <NoiHang ma={x.ma} ten={x.ten} />
    </Fragment>
  ));
/** Các lô, serial của một dòng hàng. */
function LoCuaHang({ d }: { d: PhieuXem['dong'][number] }) {
  if (!d.lo) return null;
  const serial = d.theo_doi === 'serial';
  return (
    <div className="nho">
      {serial && 'Serial: '}
      {d.lo.map((x, i) => (
        <Fragment key={x.id}>
          {i > 0 && (serial ? ', ' : '; ')}
          <NoiLo id={x.id} ma={serial ? x.so_lo : `Lô ${x.so_lo}`} />
          {!serial && `${x.han_dung ? `, hạn ${ngayLo(x.han_dung)}` : ''}: ${soLe(x.so_luong)}`}
        </Fragment>
      ))}
    </div>
  );
}
/** Ai đã làm gì với phiếu này, đọc từ Lịch sử thao tác của cửa hàng. */
const LichSuPhieu = ({ id }: { id: string }) => (
  <NutHop chu="Lịch sử thao tác" ten="Lịch sử thao tác của phiếu">
    {() => <DsViec loc={{ phieu: id }} />}
  </NutHop>
);
const soHoaDon = (kyHieu: string, so: string, ngay: string) => `Ký hiệu ${kyHieu}, số ${so}, ngày ${ngay.split('-').reverse().join('/')}`;
/** Sang bảng kê thuế của ngày lập phiếu, hoặc danh sách hóa đơn còn phải điều chỉnh. */
function NoiThue({ p, chua, children }: { p?: PhieuXem; chua?: boolean; children: string }) {
  const co = useCo();
  const { dung_thue } = useToi().thiet_lap;
  const mua = p?.loai === 'PN' || p?.loai === 'TN';
  if (!dung_thue || !co('bao_cao.xem') || (mua && !co('gia_von.xem', 'nhap.tao'))) return children;
  const ngay = p && ngayCua(p.thoi_gian);
  return <LinkNoi toi={`/bao-cao/thue?${thamSo(chua ? { chua: 1 } : { xem: mua && 'mua', tu: ngay, den: ngay })}`}>{children}</LinkNoi>;
}
/** Tiền thuế của phiếu. Phiếu tạm và đơn đặt chưa vào bảng kê nên chỉ là chữ. */
const TienThue = ({ p }: { p: PhieuXem }) =>
  p.trang_thai === 'hoan_thanh' && ['HD', 'TH', 'PN', 'TN'].includes(p.loai) ? <NoiThue p={p}>{vnd(p.tien_thue)}</NoiThue> : vnd(p.tien_thue);
/** Những phiếu khác nối với phiếu này: hóa đơn sửa, đơn gộp, đặt nhà cung cấp cho đơn của khách, phiếu sửa chữa. */
function noiCua(p: PhieuXem): [string, ReactNode][] {
  const { noi: n, hoa_don_dt: h } = p;
  const mo = (loai?: string) => (d: PhieuNoi) => <NoiPhieu id={d.id} ma={d.ma} loai={loai} />;
  return [
    ['Thay cho hóa đơn', n.thay_cho && mo()(n.thay_cho)],
    ['Đã thay bằng hóa đơn', n.thay_boi && mo()(n.thay_boi)],
    ['Gộp từ các đơn', cacPhieu(n.gop_tu, mo())],
    ['Đã gộp vào đơn', n.gop_vao && mo()(n.gop_vao)],
    ['Đặt cho đơn của khách', n.cho_don && mo('DH')(n.cho_don)],
    [
      'Đã đặt nhà cung cấp',
      cacPhieu(n.dat_ncc, (d) => (
        <>
          {mo('DN')(d)} {the(TRANG_THAI[d.trang_thai]!)}
        </>
      )),
    ],
    [
      p.loai === 'XH' ? 'Xuất cho phiếu sửa' : 'Phiếu sửa chữa',
      cacPhieu(n.sua_chua, (s) => (
        <>
          <NoiSua id={s.id} ma={s.ma} /> {s.ten_hang} {the(TT_SUA[s.trang_thai]!)}
        </>
      )),
    ],
    ['Hóa đơn điện tử', h && <NoiThue p={p}>{soHoaDon(h.ky_hieu, h.so, h.ngay)}</NoiThue>],
    ['Hóa đơn điều chỉnh sau khi hủy', h?.huy_so && soHoaDon(h.huy_ky_hieu!, h.huy_so, h.huy_ngay!)],
    ['Hóa đơn điều chỉnh', p.phai_dieu_chinh && <NoiThue chua>Chưa lập, ghi số ở trang Thuế</NoiThue>],
    ['Khách được cộng', n.diem_cong > 0 && `${vnd(n.diem_cong)} điểm`],
    [
      'Tin Zalo cảm ơn khách',
      n.tin_zalo && (
        <>
          {the(TT_TIN[n.tin_zalo.trang_thai]!)} {[gio(n.tin_zalo.luc), n.tin_zalo.ghi_chu].filter(Boolean).join(', ')}
        </>
      ),
    ],
  ];
}

/** Đúng câu đã ghi ở hóa đơn, gồm cả giảm theo nhóm khách, trả bằng điểm. Tên chương trình, mã voucher trong câu thì bấm mở được. */
function UuDai({ p }: { p: PhieuXem }) {
  if (!useCo()('khuyen_mai.sua')) return p.khuyen_mai;
  const noi = new Map<string, ReactNode>([
    ...p.noi.khuyen_mai_ds.map((k): [string, ReactNode] => [
      k.ten,
      <LinkNoi key={k.id} toi={duongUuDai('km', k)}>
        {k.ten}
      </LinkNoi>,
    ]),
    ...[...p.voucher_ds, ...p.voucher_tang, ...(p.voucher ? [p.voucher] : [])].map((v): [string, ReactNode] => [
      v.ma,
      <NoiVoucher key={v.ma} ma={v.ma} />,
    ]),
  ]);
  const manh = catTen(p.khuyen_mai, [...noi.keys()]);
  // Chương trình đã đổi tên sau khi bán thì câu cũ không còn tên mới: để tên mới ở sau.
  const doiTen = p.noi.khuyen_mai_ds.filter((k) => !manh.includes(k.ten)).map((k) => noi.get(k.ten));
  return [...manh.map((m) => noi.get(m) ?? m), ...doiTen.flatMap((n) => [', nay là ', n])].map((m, i) => <Fragment key={i}>{m}</Fragment>);
}

const nguoiLam = (ten: string | null) => ten && <NoiNguoi ten={ten} />;
const cauChu = (cau: string | null) => cau && <CauCoMa cau={cau} />;
const lucAi = (luc: string | null, ten: string | null) =>
  luc && (
    <>
      {gio(luc)}, {nguoiLam(ten)}
    </>
  );
/** Các ô thông tin đầu phiếu; ô trống thì không hiện. */
function DauPhieu({ p, man }: { p: PhieuXem; man: string }) {
  const nhap = ['PN', 'TN', 'DN'].includes(p.loai);
  const nguoi = p.doi_tac ?? (p.loai === 'HD' || p.loai === 'TH' ? 'Khách lẻ' : 'Không có');
  const kiem = p.loai === 'KK' && p.trang_thai !== 'tam';
  return (
    <div className="luoi2" style={{ marginBottom: 12 }}>
      {[
        ['Trạng thái', the(TRANG_THAI[p.trang_thai]!)],
        [kiem ? 'Ngày cân bằng' : 'Thời gian', gio(p.thoi_gian)],
        ['Thời gian tạo', p.lap_luc !== p.thoi_gian && gio(p.lap_luc)],
        ['Người tạo', nguoiLam(p.nguoi_lap)],
        [kiem ? 'Người cân bằng' : 'Người ghi sổ', (kiem || p.nguoi_lap !== p.nguoi_tao) && nguoiLam(p.nguoi_tao)],
        [TEN_NGUOI[man] ?? '', TEN_NGUOI[man] && nguoiLam(p.nguoi_lam)],
        ['Người nhận đặt', p.loai === 'DH' && nguoiLam(p.nguoi_ban ?? p.nguoi_tao)],
        ['Người bán', p.loai === 'HD' && nguoiLam(p.nguoi_ban)],
        ['Kênh bán', p.kenh],
        ['Bảng giá đã dùng', p.bang_gia && <NoiBangGia id={p.bang_gia_id} ten={p.bang_gia} />],
        ['Đổi hàng cùng', p.doi_cung && <NoiPhieu id={p.doi_cung.id} ma={p.doi_cung.ma} />],
        ...giaoCua(p),
        ...henGiao(p),
        ['Hẹn giao', p.hen_ngay?.split('-').reverse().join('/')],
        ['Khuyến mại', p.khuyen_mai && <UuDai p={p} />],
        ['Voucher tặng kèm', p.voucher_tang.length > 0 && voucherTang(p)],
        ['Bán lúc mất mạng', p.mat_mang_luc && gio(p.mat_mang_luc)],
        [nhap ? 'Nhà cung cấp' : 'Khách hàng', !LA_KHO.includes(p.loai) && <NoiDoiTac loai={nhap ? 'ncc' : 'khach'} ma={p.doi_tac_ma} ten={nguoi} />],
        ['Từ', p.chi_nhanh_den && p.chi_nhanh],
        ['Đến', p.chi_nhanh_den],
        ['Theo phiếu', p.ma_goc && p.goc_id && <NoiPhieu id={p.goc_id} ma={p.ma_goc} />],
        ...noiCua(p),
        ['Số hóa đơn của nhà cung cấp', p.so_ngoai],
        [p.loai_xuat ? 'Loại xuất' : 'Lý do', cauChu(p.ly_do)],
        ['Người nhận', p.nguoi_nhan],
        ['Nhận hàng', lucAi(p.nhan_luc, p.nhan_boi)],
        ['Hủy', lucAi(p.huy_luc, p.huy_boi)],
        ['Lý do hủy', cauChu(p.huy_ly_do)],
        ['Ghi chú', cauChu(p.ghi_chu)],
      ]
        .filter((x): x is [string, ReactNode] => !!x[1])
        .map(([t, v], i) => (
          <div key={i}>
            <span className="mo nho">{t}</span>
            <br />
            {v}
          </div>
        ))}
    </div>
  );
}

/** Việc làm tiếp ở màn khác cho phiếu đã ghi sổ: thu nợ, trả nợ, xem đơn giao, nhận bảo hành, in tem hàng vừa nhập. `con`: phần phiếu này còn ghi nợ. */
function ViecTiep({ p, con, xong }: { p: PhieuXem; con: number; xong: () => void }) {
  const co = useCo();
  const sua = useDungSua();
  const ban = p.loai === 'HD';
  const baoHanh = ban && p.dong.some((d) => (d.bao_hanh > 0 || d.bao_tri > 0) && Number(d.so_luong) > Number(d.so_da_tra));
  const ma = encodeURIComponent(p.ma);
  return (
    <>
      {(ban || p.loai === 'PN') && con > 0 && (p.doi_tac_no ?? 0) > 0 && p.doi_tac_id && (
        <NutNo id={p.doi_tac_id} loai={ban ? 'khach' : 'ncc'} tu={{ ma: p.ma, so: con }} xong={xong} />
      )}
      {ban && p.giao && co('giao_hang.sua') && (
        <Link className="nut" to={`/giao-hang?q=${ma}`}>
          <Truck size={16} />
          Đơn giao
        </Link>
      )}
      {baoHanh && sua && (
        <Link className="nut" to={`/bao-hanh/tra-cuu?q=${ma}`}>
          <Wrench size={16} />
          Bảo hành, nhận sửa
        </Link>
      )}
      {p.loai === 'PN' && co('hang.xem') && (
        <Link className="nut" to={`/in-tem?phieu=${p.id}`}>
          <Barcode size={16} />
          In tem mã
        </Link>
      )}
    </>
  );
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
export function ChiTietPhieu({ id, lai }: { id: string; lai: () => void }) {
  const co = useCo();
  const toi = useToi();
  const di = useNavigate();
  const { data: p, loi, lai: nap } = useTai<PhieuXem>(`/api/chung-tu/${id}`);
  const [hop, datHop] = useState<null | 'huy' | 'sua' | 'tra' | 'nhan' | 'ket' | 'ghi'>(null);
  const [mau, datMau] = useState('');
  const mauCo = useDanhMuc<MauCo[]>('/api/mau-in')?.filter((m) => m.loai === p?.loai) ?? [];
  const xong = () => (datHop(null), nap(), lai());
  if (loi) return <p className="loi">{loi}</p>;
  if (!p) return <p className="mo">Đang tải</p>;
  if (p.dich_vu) return <ChiTietDichVu p={p} d={p.dich_vu} xong={xong} />;
  const tien = !LA_KHO.includes(p.loai);
  const man = p.loai_xuat === 'noi_bo' ? 'XN' : p.loai;
  const kiem = p.loai === 'KK';
  const xuat = p.loai === 'XH' || p.loai === 'CH';
  const daNhan = p.loai === 'CH' && p.trang_thai === 'da_nhan';
  const von = !tien && co('gia_von.xem');
  const coThue = p.dong.some((d) => d.thue);
  const laDon = p.loai === 'DH' || p.loai === 'DN';
  const nhap = ['PN', 'TN'].includes(p.loai);
  const xong_ = p.trang_thai === 'hoan_thanh';
  const conGiao = laDon && ['cho', 'mot_phan'].includes(p.trang_thai);
  const cuaDay = p.chi_nhanh_id === layChiNhanh();
  const huyDuoc =
    cuaDay &&
    ['tam', 'cho', ...(laDon ? [] : ['hoan_thanh']), 'dang_chuyen'].includes(p.trang_thai) &&
    (co('chung_tu.huy') || (p.trang_thai === 'tam' && p.nguoi_tao_id === toi.id));
  const lap = LOAI[man]!.lap;
  const con = laDon ? 0 : (p.tong ?? 0) - p.da_tra - p.tru_no;
  return (
    <LamMoiCtx.Provider value={() => (nap(), lai())}>
      {p.trang_thai === 'tam' && cuaDay && lap && co(lap) && (
        <Link className="nut chinh to lam-tiep" ref={hienRa} to={`/phieu/${man}/lap?id=${p.id}`} aria-label="Mở phiếu để làm tiếp">
          <Pencil size={16} />
          Làm tiếp
        </Link>
      )}
      <DauPhieu p={p} man={man} />
      <Cuon>
        <table style={{ background: 'var(--bg)' }}>
          <thead>
            <tr>
              <th>Mã hàng</th>
              <th>Tên hàng</th>
              <th>Đơn vị</th>
              {kiem && <th className="so">Tồn trên sổ</th>}
              <th className="so">{kiem ? 'Đếm được' : 'Số lượng'}</th>
              {kiem && <th className="so">Lệch</th>}
              {daNhan && (
                <>
                  <th className="so">Số nhận</th>
                  <th className="so">Số lệch</th>
                </>
              )}
              {tien && (
                <>
                  {coThue && <th className="so">Giá chưa thuế</th>}
                  <th className="so">{coThue ? 'Đơn giá đã gồm thuế' : 'Đơn giá'}</th>
                  <th className="so">Giảm giá</th>
                  {coThue && <th className="so">Thuế GTGT</th>}
                  <th className="so">Thành tiền</th>
                </>
              )}
              {von && xuat && <th className="so">Giá vốn</th>}
              {von && (
                <th className="so">{{ KK: 'Giá trị lệch', CH: 'Giá trị chuyển', XH: 'Giá trị hủy', XN: 'Giá trị xuất' }[man] ?? 'Giá trị vốn'}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {p.dong.map((d) => (
              <tr key={d.id}>
                <td>
                  <NoiHang ma={d.ma} ten={d.ma} />
                </td>
                <td>
                  {d.ten} {d.qua_km_id && <span className="the xanh">Hàng tặng</span>}
                  {d.ghi_chu && <div className="mo nho">{cauChu(d.ghi_chu)}</div>}
                  <LoCuaHang d={d} />
                  {d.thanh_phan && (
                    <div className="mo nho">
                      {p.loai === 'SX' ? 'Nguyên liệu: ' : 'Gồm: '}
                      <MonCon ds={d.thanh_phan} />
                    </div>
                  )}
                  {Number(d.so_da_tra) > 0 && (
                    <div className={laDon ? 'nho duong' : 'nho am'}>
                      {laDon ? 'Đã giao' : 'Đã trả lại'} {soLe(d.so_da_tra)}
                    </div>
                  )}
                </td>
                <td>{d.ten_don_vi}</td>
                {kiem && <td className="so">{soLe(Number(d.ton_luc_dem) / Number(d.quy_doi))}</td>}
                <td className="so">{soLe(d.so_luong)}</td>
                {kiem && (
                  <td className="so">
                    <Lech n={Number(d.so_luong) - Number(d.ton_luc_dem) / Number(d.quy_doi)} />
                  </td>
                )}
                {daNhan && (
                  <>
                    <td className="so">{soLe(d.sl_nhan ?? d.so_luong)}</td>
                    <td className="so">
                      <Lech n={Number(d.sl_nhan ?? d.so_luong) - Number(d.so_luong)} />
                    </td>
                  </>
                )}
                {tien && (
                  <>
                    {coThue && <td className="so">{vnd(truocThue(d.don_gia, d.thue))}</td>}
                    <td className="so">{vnd(d.don_gia)}</td>
                    <td className="so">{d.giam_gia ? vnd(d.giam_gia) : ''}</td>
                    {coThue && <td className="so">{THUE_SUAT[d.thue] ?? ''}</td>}
                    <td className="so">{vnd(d.thanh_tien)}</td>
                  </>
                )}
                {von && xuat && <td className="so">{vnd(Number(d.gia_tri_von) / Number(d.so_luong))}</td>}
                {von && <td className="so">{vnd(d.gia_tri_von)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      <div className="hang-nut" style={{ alignItems: 'start', marginTop: 12 }}>
        <div>
          <LichSuTien p={p} />
          {co('thiet_lap.sua') && <LichSuPhieu id={p.id} />}
          {p.tra.map((t) => (
            <div key={t.id}>
              {{ TH: 'Phiếu trả ', TN: 'Phiếu trả ', HD: 'Hóa đơn giao ', PN: 'Phiếu nhập ' }[t.loai as string]}
              <NoiPhieu id={t.id} ma={t.ma} />, {vnd(t.tong)} đ{t.trang_thai === 'huy' ? ', đã hủy' : ''}
            </div>
          ))}
        </div>
        {tien && (
          <div className="cap day" style={{ minWidth: 260 }}>
            <span>Tiền hàng</span>
            <b>{vnd(p.tien_hang)}</b>
            {!!p.giam_gia && (
              <>
                <span>Giảm giá</span>
                <b>−{vnd(p.giam_gia)}</b>
              </>
            )}
            {!!p.thu_khac_hoan && (
              <>
                <span>Thu khác hoàn lại</span>
                <b>{vnd(p.thu_khac_hoan)}</b>
              </>
            )}
            {!!(p.phu_phi + p.thu_khac_hoan) && (
              <>
                <span>{p.loai === 'TH' ? 'Phí trả hàng' : p.loai === 'PN' ? 'Phí trả cho nhà cung cấp' : 'Thu khác'}</span>
                <b>
                  {p.loai === 'TH' && '−'}
                  {vnd(p.phu_phi + p.thu_khac_hoan)}
                </b>
                <Khoan p={p} loai={['thu_khac', 'chi_phi_ncc']} />
              </>
            )}
            {!!p.diem_dung && (
              <>
                <span>Trong đó trả bằng điểm</span>
                <b>{vnd(p.diem_dung)} điểm</b>
              </>
            )}
            {!!p.chi_phi_khac && (
              <>
                <span>Tiền xe, bốc vác trả người khác</span>
                <b>{vnd(p.chi_phi_khac)}</b>
                <Khoan p={p} loai={['chi_phi_khac']} />
              </>
            )}
            <span>Tổng cộng</span>
            <b style={{ fontSize: 18 }} data-tong-phieu>
              {vnd(p.tong)}
            </b>
            {!!p.tien_thue && (
              <>
                <span>Trong đó thuế GTGT</span>
                <b>
                  <TienThue p={p} />
                </b>
              </>
            )}
            {p.loai !== 'DN' && (
              <>
                <span>
                  {p.loai === 'DH'
                    ? 'Đã đặt cọc'
                    : p.loai === 'HD'
                      ? 'Khách đã trả'
                      : p.loai === 'TH'
                        ? 'Đã trả khách'
                        : p.loai === 'TN'
                          ? 'Nhà cung cấp đã trả'
                          : 'Đã trả nhà cung cấp'}
                </span>
                <b>{vnd(p.da_tra)}</b>
              </>
            )}
            {p.loai === 'DH' && (
              <>
                <span>Cọc chưa dùng</span>
                <b>{vnd(p.coc_con)}</b>
              </>
            )}
            {!!p.tru_coc && (
              <>
                <span>Trong đó trừ cọc</span>
                <b>{vnd(p.tru_coc)}</b>
              </>
            )}
            {!!p.tru_no && (
              <>
                <span>Trừ vào nợ</span>
                <b>{vnd(p.tru_no)}</b>
              </>
            )}
            {con > 0 && (
              <>
                <span>Ghi nợ</span>
                <b className="am">{vnd(con)}</b>
                {p.doi_tac_no !== null && (
                  <>
                    <span>{nhap ? 'Đang nợ nhà cung cấp lúc này' : 'Khách đang nợ lúc này'}</span>
                    <b>
                      <NoiDoiTac loai={nhap ? 'ncc' : 'khach'} ma={p.doi_tac_ma} ten={vnd(p.doi_tac_no)} />
                    </b>
                  </>
                )}
              </>
            )}
          </div>
        )}
        {!tien && p.tong !== null && (
          <div className="cap day">
            <span>{p.loai === 'KK' ? 'Giá trị lệch' : 'Giá trị vốn'}</span>
            <b>{vnd(p.tong)}</b>
          </div>
        )}
      </div>
      <div className="hang-nut" style={{ marginTop: 12 }}>
        {p.trang_thai === 'dang_chuyen' && p.chi_nhanh_den_id === layChiNhanh() && co('kho.chuyen') && (
          <button type="button" className="nut chinh" onClick={() => datHop('nhan')}>
            <PackageCheck size={16} />
            Nhận hàng
          </button>
        )}
        {xong_ && cuaDay && ((p.loai === 'HD' && co('tra_hang.tao')) || p.loai === 'PN') && (
          <button type="button" className="nut chinh" onClick={() => datHop('tra')}>
            <Undo2 size={16} />
            {p.loai === 'HD' ? 'Trả hàng' : 'Trả hàng nhập'}
          </button>
        )}
        {xong_ && cuaDay && p.loai === 'HD' && co('tra_hang.tao') && co('ban.tao') && (
          <Link className="nut" to={`/ban-hang?doi=${p.id}`}>
            <ArrowLeftRight size={16} />
            Đổi hàng
          </Link>
        )}
        {conGiao && cuaDay && (p.loai === 'DH' ? co('ban.tao') : co('nhap.tao')) && (
          <>
            <Link className="nut chinh" to={p.loai === 'DH' ? `/ban-hang?don=${p.id}` : `/phieu/PN/lap?dat=${p.id}`}>
              <PackageCheck size={16} />
              {p.loai === 'DH' ? 'Giao hàng' : 'Nhập hàng về'}
            </Link>
            {p.loai === 'DH' && co('nhap.tao') && (
              <Link className="nut" to={`/phieu/DN/lap?cho=${p.id}`}>
                <Truck size={16} />
                Đặt nhà cung cấp
              </Link>
            )}
            <button type="button" className="nut" onClick={() => datHop('ket')}>
              Kết thúc đơn
            </button>
          </>
        )}
        {xong_ && cuaDay && <ViecTiep p={p} con={con} xong={xong} />}
        {p.trang_thai !== 'tam' && (
          <>
            <button type="button" className="nut" onClick={() => void inChungTu(p, toi.thiet_lap, mau || undefined).catch(baoLoi)}>
              <Printer size={16} />
              In
            </button>
            {p.loai === 'DH' && (
              <button type="button" className="nut" onClick={() => void inChungTu(baoGiaTu(p), toi.thiet_lap).catch(baoLoi)}>
                <Printer size={16} />
                In báo giá
              </button>
            )}
            {mauCo.length > 1 && (
              <select
                aria-label="Mẫu in"
                style={{ width: 'auto' }}
                value={mau || mauCo.find((m) => m.mac_dinh)?.id || ''}
                onChange={(e) => datMau(e.target.value)}
              >
                {!mauCo.some((m) => m.mac_dinh) && <option value="">Mẫu có sẵn</option>}
                {mauCo.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.ten}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
        {p.loai === 'HD' && !p.goc_id && xong_ && cuaDay && co('ban.tao') && co('chung_tu.huy') && (
          <button type="button" className="nut" onClick={() => datHop('sua')}>
            <Pencil size={16} />
            Sửa
          </button>
        )}
        {p.loai === 'HD' && p.trang_thai !== 'huy' && cuaDay && co('chung_tu.huy') && (
          <button type="button" className="nut" onClick={() => datHop('ghi')}>
            <NotebookPen size={16} />
            Sửa ghi chú, người bán
          </button>
        )}
        {(p.loai === 'HD' || (p.loai === 'DH' && p.trang_thai !== 'tam')) && co('ban.tao') && (
          <Link className="nut" to={`/ban-hang?chep=${p.id}`}>
            <Copy size={16} />
            Sao chép
          </Link>
        )}
        {['PN', 'XH', 'CH', 'DN', 'SX'].includes(p.loai) && cuaDay && p.trang_thai !== 'tam' && co(lap!) && (
          <Link className="nut" to={`/phieu/${man}/lap?chep=${p.id}`}>
            <Copy size={16} />
            Sao chép
          </Link>
        )}
        {huyDuoc && (
          <button type="button" className="nut nguy" onClick={() => datHop('huy')}>
            Hủy phiếu
          </button>
        )}
      </div>
      {hop === 'huy' && (
        <XacNhan
          cau={`Hủy ${p.ma}? ${p.trang_thai === 'tam' ? 'Phiếu tạm chưa ghi sổ nên kho và tiền không đổi.' : 'Kho, tiền và công nợ được ghi ngược lại. Phiếu vẫn còn trong danh sách với chữ Đã hủy.'}`}
          nut="Hủy phiếu"
          canLyDo
          dong={() => datHop(null)}
          lam={async (ly_do) => (await gui(`/api/chung-tu/${p.id}/huy`, { ly_do }), bao(`Đã hủy ${p.ma}`), xong())}
        />
      )}
      {hop === 'ket' && <HopKetThuc p={p} dong={() => datHop(null)} xong={xong} />}
      {hop === 'nhan' && <HopNhan p={p} dong={() => datHop(null)} xong={xong} />}
      {hop === 'ghi' && <HopGhiChu p={p} dong={() => datHop(null)} xong={xong} />}
      {hop === 'sua' && (
        <XacNhan
          cau={`Mở ${p.ma} ra màn hình bán hàng để sửa? Hóa đơn cũ chỉ bị thay khi bạn bấm Thanh toán lại.`}
          nut="Mở để sửa"
          thuong
          dong={() => datHop(null)}
          lam={async () => di(`/ban-hang?sua=${p.id}`)}
        />
      )}
      {hop === 'tra' && <HopTra p={p} dong={() => datHop(null)} xong={xong} />}
    </LamMoiCtx.Provider>
  );
}
