// Lịch sử thao tác: ai làm gì lúc nào. Trang Thiết lập, chi tiết phiếu và hộp của từng người cùng dùng bảng này.
import { gio } from '../api.ts';
import { Bang, type Cot } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { NoiNguoi, NoiPhieuMa } from './Noi.tsx';

export interface DongViec {
  stt: number;
  viec: string;
  mo_ta: string;
  thoi_gian: string;
  chung_tu_id: string | null;
  ma_phieu: string | null;
  /** Phiếu mở được ở chi nhánh đang làm. */
  o_day: boolean;
  nguoi: string | null;
  chi_nhanh: string | null;
}
export const cotViec: Record<'luc' | 'nguoi' | 'noi_dung' | 'phieu', Cot<DongViec>> = {
  luc: { ten: 'Thời gian', ve: (r) => gio(r.thoi_gian) },
  nguoi: { ten: 'Người làm', ve: (r) => <NoiNguoi ten={r.nguoi} />, csv: (r) => r.nguoi },
  noi_dung: { ten: 'Nội dung', ve: (r) => <CauCoMa cau={r.mo_ta} />, csv: (r) => r.mo_ta },
  phieu: {
    ten: 'Phiếu',
    ve: (r) => r.chung_tu_id && (r.o_day ? <NoiPhieuMa id={r.chung_tu_id} ma={r.ma_phieu!} /> : `${r.ma_phieu} ở chi nhánh khác`),
    csv: (r) => r.ma_phieu,
  },
};
/** Việc của một phiếu, hoặc của một người. */
export const DsViec = ({ loc }: { loc: { phieu: string } | { nguoi: string } }) => (
  <Bang<DongViec>
    khoa="stt"
    url="/api/nhat-ky"
    tenCot="noi-viec"
    loc={loc}
    rong="Chưa ghi thao tác nào"
    cot={'phieu' in loc ? [cotViec.luc, cotViec.nguoi, cotViec.noi_dung] : [cotViec.luc, cotViec.noi_dung, cotViec.phieu]}
  />
);
