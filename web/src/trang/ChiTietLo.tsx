// Lịch sử một lô, một serial: nhập từ ai, bán cho ai, ở phiếu nào. Hiện ở trang Lô, hạn dùng, ở hàng hóa và ở hộp mở từ dòng hàng của phiếu.
import { gio, soLe, useTai } from '../api.ts';
import { Cuon, Hop } from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { DsSua } from './DsNoi.tsx';
import { NoiDoiTac, useDungSua } from './Noi.tsx';

interface DongTheLo {
  stt: number;
  so_luong: string;
  thoi_gian: string;
  chi_nhanh: string;
  chung_tu_id: string | null;
  /** Phiếu mở được ở chi nhánh đang làm. Lô đi qua nhiều chi nhánh, mỗi nơi chỉ mở phiếu của mình. */
  o_day: boolean;
  ma: string | null;
  loai: string | null;
  doi_tac: string | null;
  doi_tac_ma: string | null;
  doi_tac_loai: string | null;
  theo_doi: string;
}
const LOAI: Record<string, string> = {
  HD: 'Bán hàng',
  TH: 'Khách trả',
  PN: 'Nhập hàng',
  TN: 'Trả nhà cung cấp',
  KK: 'Kiểm kho',
  CH: 'Chuyển hàng',
  XH: 'Xuất hủy',
  SX: 'Sản xuất',
};
export function LichSuLo({ id }: { id: string }) {
  const { data, loi } = useTai<DongTheLo[]>(`/api/lo/${id}/lich-su`);
  const coSua = useDungSua();
  if (loi) return <p className="loi">{loi}</p>;
  const di = (
    <Cuon>
      <table>
        <thead>
          <tr>
            <th>Thời gian</th>
            <th>Việc</th>
            <th>Phiếu</th>
            <th>Đối tác</th>
            <th>Chi nhánh</th>
            <th className="so">Số lượng</th>
          </tr>
        </thead>
        <tbody>
          {data?.map((r) => (
            <tr key={r.stt}>
              <td>{gio(r.thoi_gian)}</td>
              <td>{LOAI[r.loai ?? '']}</td>
              <td>{r.chung_tu_id && r.o_day ? <NoiPhieu id={r.chung_tu_id} ma={r.ma ?? ''} /> : r.ma}</td>
              <td>{r.doi_tac && r.o_day ? <NoiDoiTac loai={r.doi_tac_loai ?? ''} ma={r.doi_tac_ma} ten={r.doi_tac} /> : r.doi_tac}</td>
              <td>{r.chi_nhanh}</td>
              <td className="so">
                <b className={Number(r.so_luong) < 0 ? 'am' : 'duong'}>
                  {Number(r.so_luong) > 0 && '+'}
                  {soLe(r.so_luong)}
                </b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Cuon>
  );
  if (!coSua || data?.[0]?.theo_doi !== 'serial') return di;
  return (
    <>
      {di}
      <h3>Phiếu sửa chữa của máy này</h3>
      <DsSua loc={{ lo: id }} rong="Chi nhánh này chưa sửa máy này lần nào" />
    </>
  );
}
/** Lịch sử một lô, một serial, mở từ dòng hàng của phiếu. */
export const HopLo = ({ id, ma, dong }: { id: string; ma: string; dong: () => void }) => (
  <Hop rong ten={`Lịch sử của ${ma}`} dong={dong}>
    <LichSuLo id={id} />
  </Hop>
);
