// Bảng phiếu thu, phiếu chi của một kỳ: ở báo cáo Cuối ngày, và ở hộp mở ra khi bấm một con số thu chi.
import type { PhieuQuyBaoCao } from '../../../../shared/kieu.ts';
import { gio, LOAI_QUY, PHUONG_THUC, vnd } from '../../api.ts';
import type { Cot } from '../../ui.tsx';
import { CauCoMa } from '../CauCoMa.tsx';
import { NguoiNopNhan, NoiTenLoai } from '../ChiTietQuy.tsx';
import { NoiNguoi, NoiQuy, NoiTkQuy } from '../Noi.tsx';
import { BangCaKy, TheSo } from './chung.tsx';

export interface SoQuyKy {
  dau: number;
  ton: number;
}
/** Lọc hẹp thì chỉ còn một phần phiếu thu chi, nên số quỹ đầu kỳ và tồn quỹ không có nghĩa. */
export const KhongTon = () => <p className="mo">Đang lọc nên không có số quỹ đầu kỳ và tồn quỹ. Bỏ lọc để xem.</p>;

const COT: Cot<PhieuQuyBaoCao>[] = [
  {
    ten: 'Mã phiếu',
    ve: (r) => (
      <>
        <NoiQuy id={r.id} ma={r.ma} /> {r.da_huy && <span className="the do">Đã hủy</span>}
        {r.la_huy && <span className="the vang">Phiếu hủy</span>}
      </>
    ),
    csv: (r) => r.ma,
  },
  { ten: 'Thời gian', ve: (r) => gio(r.thoi_gian) },
  { ten: 'Việc', ve: (r) => <NoiTenLoai r={r} />, csv: (r) => r.loai_thu_chi ?? LOAI_QUY[r.loai] },
  { ten: 'Người nộp, nhận', ve: (r) => <NguoiNopNhan r={r} />, csv: (r) => r.nguoi || '' },
  { ten: 'Phương thức', ve: (r) => PHUONG_THUC[r.phuong_thuc] },
  { ten: 'Tài khoản', an: true, ve: (r) => <NoiTkQuy id={r.tai_khoan_id} ten={r.tai_khoan} />, csv: (r) => r.tai_khoan },
  { ten: 'Nội dung', an: true, ve: (r) => <CauCoMa cau={r.dien_giai} />, csv: (r) => r.dien_giai },
  { ten: 'Người thu, chi', ve: (r) => <NoiNguoi ten={r.nguoi_lam} />, csv: (r) => r.nguoi_lam },
  { ten: 'Người tạo', an: true, ve: (r) => <NoiNguoi ten={r.nguoi_tao} />, csv: (r) => r.nguoi_tao },
  { ten: 'Thu', so: true, ve: (r) => (r.chieu === 'thu' ? vnd(r.so_tien) : ''), csv: (r) => (r.chieu === 'thu' ? r.so_tien : 0), tong: (t) => vnd(t.thu) }, // biome-ignore format: gọn
  { ten: 'Chi', so: true, ve: (r) => (r.chieu === 'chi' ? vnd(r.so_tien) : ''), csv: (r) => (r.chieu === 'chi' ? r.so_tien : 0), tong: (t) => vnd(t.chi) }, // biome-ignore format: gọn
];

export const BangThuChi = ({ loc, dangLoc, file }: { loc: Record<string, unknown>; dangLoc?: boolean; file: string }) => (
  <BangCaKy<PhieuQuyBaoCao>
    url="/api/bao-cao/thu-chi"
    loc={loc}
    file={file}
    cot={COT}
    tren={(d) => {
      const q = d.quy as SoQuyKy | null;
      const [thu, chi] = [Number(d.tong.thu), Number(d.tong.chi)];
      return (
        <>
          <TheSo
            ds={[
              ...(q ? ([['Quỹ đầu kỳ', vnd(q.dau)]] as [string, string][]) : []),
              ['Tổng thu', vnd(thu)],
              ['Tổng chi', vnd(chi)],
              ['Thu trừ chi', vnd(thu - chi)],
              ...(q ? ([['Tồn quỹ cuối kỳ', vnd(q.ton)]] as [string, string][]) : []),
            ]}
          />
          {dangLoc && <KhongTon />}
          {!!d.chi_cua_minh && <p className="mo">Danh sách chỉ có phiếu của riêng bạn. Xem phiếu của người khác cần quyền xem sổ quỹ.</p>}
        </>
      );
    }}
  />
);
