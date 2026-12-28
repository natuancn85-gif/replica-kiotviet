// Ô bấm để đi từ chỗ đang xem sang chỗ có liên quan. Người không có quyền mở thì chỉ thấy chữ, không thấy ô bấm.
import { Fragment, type ReactNode, useContext, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Quyen } from '../../../shared/quyen.ts';
import { taGoi } from '../giao.ts';
import { Hop, LamMoiCtx, useCo, useToi } from '../ui.tsx';

/** Hộp chi tiết mở chồng lên màn đang xem. */
export interface HopNoi {
  loai: 'sua' | 'quy' | 'lo';
  id: string;
  ma: string;
  /** Tải lại màn bên dưới. Chỉ gọi khi đóng một hộp đã ghi gì đó. */
  lamMoi: () => void;
}
let moHop: (h: HopNoi) => void = () => undefined;
/** Khung vẽ hộp ở KhungNoi.tsx đăng ký tại đây. Tách làm hai tệp để các màn chi tiết mở được nhau mà không nhập vòng. */
export const nhanMoHop = (f: (h: HopNoi) => void) => {
  moHop = f;
};

/** Chữ bấm được, nằm lẫn trong câu hay trong ô của bảng. */
export const NutNoi = ({ bam, children }: { bam: () => void; children: ReactNode }) => (
  <button type="button" className="nut trong noi" onClick={(e) => (e.stopPropagation(), bam())}>
    {children}
  </button>
);
/** Khung của ô bấm có mở hộp mà nằm trong một dòng bảng: hộp vẫn thuộc dòng đó, nên chặn để bấm trong hộp không làm đóng mở dòng bên dưới. */
export const KhungBam = ({ children }: { children: ReactNode }) => (
  // biome-ignore lint/a11y/noStaticElementInteractions: khung chỉ bắt sự kiện nổi lên từ nút, đường dẫn bên trong; các nút đó đều dùng được bằng bàn phím
  // biome-ignore lint/a11y/useKeyWithClickEvents: như dòng trên
  <span onClick={(e) => e.stopPropagation()}>{children}</span>
);
/**
 * Chữ bấm vào thì mở một hộp ngay tại chỗ.
 * `children` nhận hàm báo là trong hộp vừa ghi gì đó; đóng hộp thì màn bên dưới tải lại.
 */
export function NutHop({ chu, ten, children }: { chu: ReactNode; ten: string; children: (daDoi: () => void) => ReactNode }) {
  const [mo, dat] = useState(false);
  const lamMoi = useContext(LamMoiCtx);
  const co = useRef(false);
  const daDoi = () => {
    co.current = true;
  };
  const dong = () => {
    dat(false);
    if (co.current) lamMoi();
    co.current = false;
  };
  return (
    <KhungBam>
      <NutNoi bam={() => dat(true)}>{chu}</NutNoi>
      {mo && (
        <Hop rong ten={ten} dong={dong}>
          <LamMoiCtx.Provider value={daDoi}>{children(daDoi)}</LamMoiCtx.Provider>
        </Hop>
      )}
    </KhungBam>
  );
}
/** Đường sang trang khác, dùng được cả trong dòng bảng bấm để mở chi tiết. */
export const LinkNoi = ({ toi, children }: { toi: string; children: ReactNode }) => (
  <Link to={toi} onClick={(e) => e.stopPropagation()}>
    {children}
  </Link>
);

function NoiHop({ loai, quyen, id, ma }: { loai: HopNoi['loai']; quyen: Quyen; id: string; ma: string }) {
  const lamMoi = useContext(LamMoiCtx);
  return useCo()(quyen) ? <NutNoi bam={() => moHop({ loai, id, ma, lamMoi })}>{ma}</NutNoi> : ma;
}
export const NoiSua = (o: { id: string; ma: string }) => <NoiHop loai="sua" quyen="bao_hanh.sua" {...o} />;
export const NoiQuy = (o: { id: string; ma: string }) => <NoiHop loai="quy" quyen="quy.xem" {...o} />;
/** Số lô, serial: bấm vào thấy nó nhập từ ai, bán cho ai, ở phiếu nào. */
export const NoiLo = (o: { id: string; ma: string }) => <NoiHop loai="lo" quyen="hang.xem" {...o} />;

export type LoaiNguoi = 'khach' | 'ncc' | 'giao_hang';
/** Trang giữ hồ sơ của từng loại người, và quyền mở trang đó. */
const HO_SO: Record<string, [string, Quyen[]]> = {
  khach: ['/doi-tac/khach', ['khach.sua', 'khach.no', 'ban.tao']],
  ncc: ['/doi-tac/nha-cung-cap', ['ncc.sua', 'nhap.tao']],
  giao_hang: ['/doi-tac/giao-hang', ['giao_hang.sua']],
  nhan_vien: ['/nhan-vien/ho-so', ['cham_cong.sua', 'luong.xem']],
};
/** Tên khách, nhà cung cấp, bên giao, nhân viên: bấm vào mở đúng hồ sơ đó. */
export function NoiDoiTac({ loai, ma, ten }: { loai: string; ma: string | null | undefined; ten: ReactNode }) {
  const co = useCo();
  const [trang, quyen] = (Object.hasOwn(HO_SO, loai) && HO_SO[loai]) || [];
  if (!ma || !quyen || !co(...quyen)) return ten;
  return <LinkNoi toi={`${trang}?q=${encodeURIComponent(ma)}`}>{ten}</LinkNoi>;
}
/** Các dòng tả gói hàng của một đơn giao, tên người giao bấm mở được hồ sơ. */
export const dongGoi = (g: Parameters<typeof taGoi>[0] & { nguoi_giao_ma?: string | null }): [string, ReactNode][] =>
  taGoi(g).map(([t, v]) => [t, t === 'Người giao' ? <NoiDoiTac key={t} loai="nhan_vien" ma={g.nguoi_giao_ma} ten={v} /> : v]);
export function NoiHang({ ma, ten }: { ma: string | null | undefined; ten: ReactNode }) {
  const duoc = useCo()('hang.xem');
  return ma && duoc ? <LinkNoi toi={`/hang-hoa?q=${encodeURIComponent(ma)}`}>{ten}</LinkNoi> : ten;
}
export function NoiNhomHang({ id, ten }: { id: string | null | undefined; ten: ReactNode }) {
  const duoc = useCo()('hang.xem');
  return id && duoc ? <LinkNoi toi={`/hang-hoa?nhom=${id}`}>{ten}</LinkNoi> : ten;
}
/** Tên nhóm khách: bấm vào thấy mọi khách trong nhóm. */
export function NoiNhomKhach({ ten }: { ten: string }) {
  const [trang, quyen] = HO_SO.khach!;
  return useCo()(...quyen) ? <LinkNoi toi={`${trang}?nhom=${encodeURIComponent(ten)}`}>{ten}</LinkNoi> : ten;
}
/** Trang của một chương trình khuyến mại, một đợt voucher: tìm theo mã, chưa đặt mã thì theo tên. */
export const duongUuDai = (loai: 'km' | 'dot', u: { ma: string; ten: string }) =>
  `/${loai === 'km' ? 'khuyen-mai?q' : 'voucher?dot'}=${encodeURIComponent(u.ma || u.ten)}`;
/** Nhiều ô bấm trong một ô của bảng, cách nhau bằng dấu phẩy. */
export const cachPhay = (ds: ReactNode[]) =>
  ds.map((o, i) => (
    <Fragment key={i}>
      {i > 0 && ', '}
      {o}
    </Fragment>
  ));
export function NoiBangGia({ id, ten }: { id: string | null | undefined; ten: ReactNode }) {
  const duoc = useCo()('gia.sua');
  return id && duoc ? <LinkNoi toi={`/bang-gia?bang=${id}`}>{ten}</LinkNoi> : ten;
}
export function NoiVoucher({ ma }: { ma: string }) {
  return useCo()('khuyen_mai.sua') ? <LinkNoi toi={`/voucher?ma=${encodeURIComponent(ma)}`}>{ma}</LinkNoi> : ma;
}
/** Tài khoản đăng nhập, tìm theo tên người hoặc tên đăng nhập. */
export function NoiTaiKhoan({ ten }: { ten: string }) {
  return useCo()('thiet_lap.sua') ? <LinkNoi toi={`/thiet-lap/nguoi-dung?q=${encodeURIComponent(ten)}`}>{ten}</LinkNoi> : ten;
}
/** Người làm được phiếu sửa và cửa hàng có dùng phần sửa chữa. */
export const useDungSua = () => {
  const co = useCo();
  return useToi().thiet_lap.dung_bao_hanh && co('bao_hanh.sua');
};
