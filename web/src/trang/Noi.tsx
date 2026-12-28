// Ô bấm để đi từ chỗ đang xem sang chỗ có liên quan. Người không có quyền mở thì chỉ thấy chữ, không thấy ô bấm.
import { type ReactNode, useContext, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Quyen } from '../../../shared/quyen.ts';
import { Hop, LamMoiCtx, useCo, useToi } from '../ui.tsx';

/** Hộp chi tiết mở chồng lên màn đang xem. */
export interface HopNoi {
  loai: 'sua' | 'quy';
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

const TRANG_DOI_TAC = { khach: 'khach', ncc: 'nha-cung-cap', giao_hang: 'giao-hang' };
const XEM_DOI_TAC: Record<string, Quyen[]> = {
  khach: ['khach.sua', 'khach.no', 'ban.tao'],
  ncc: ['ncc.sua', 'nhap.tao'],
  giao_hang: ['giao_hang.sua'],
};
export type LoaiNguoi = keyof typeof TRANG_DOI_TAC;
/** Tên khách, nhà cung cấp, bên giao: bấm vào mở đúng hồ sơ đó. */
export function NoiDoiTac({ loai, ma, ten }: { loai: string; ma: string | null | undefined; ten: ReactNode }) {
  const co = useCo();
  if (!ma || !Object.hasOwn(XEM_DOI_TAC, loai) || !co(...XEM_DOI_TAC[loai]!)) return ten;
  return <LinkNoi toi={`/doi-tac/${TRANG_DOI_TAC[loai as LoaiNguoi]}?q=${encodeURIComponent(ma)}`}>{ten}</LinkNoi>;
}
export function NoiHang({ ma, ten }: { ma: string | null | undefined; ten: ReactNode }) {
  const duoc = useCo()('hang.xem');
  return ma && duoc ? <LinkNoi toi={`/hang-hoa?q=${encodeURIComponent(ma)}`}>{ten}</LinkNoi> : ten;
}
/** Người làm được phiếu sửa và cửa hàng có dùng phần sửa chữa. */
export const useDungSua = () => {
  const co = useCo();
  return useToi().thiet_lap.dung_bao_hanh && co('bao_hanh.sua');
};
