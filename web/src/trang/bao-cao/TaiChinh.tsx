// Kết quả kinh doanh: một kỳ, hoặc nhiều tháng, quý, năm đặt cạnh nhau.
import { Download } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { CotTaiChinh, SoTaiChinh } from '../../../../shared/kieu.ts';
import { thamSo, useTai, vnd } from '../../api.ts';
import { Cuon, LamMoiCtx, O, taiBang } from '../../ui.tsx';
import { LinkNoi } from '../Noi.tsx';
import { CotDung, DangTai, type PKy } from './chung.tsx';
import { MoChietKhau, MoPhieuBan, MoPhieuKy, MoPhiGiao, MoThuChi, MoTienSua } from './nguon.tsx';

type Mo = (o: { chu: string; co: boolean; loc: { tu: string; den: string } }) => ReactNode;
const toiBaoCao =
  (toi: string, them: Record<string, string> = {}): Mo =>
  ({ chu, co, loc }) =>
    co ? <LinkNoi toi={`/bao-cao/${toi}?${thamSo({ ...them, ...loc })}`}>{chu}</LinkNoi> : chu;
/** `an`: chỉ hiện khi có số. `mo`: bấm vào số thì thấy các phiếu tạo ra số đó, hoặc báo cáo chia nhỏ số đó. */
const DONG: { ten: string; so: (d: SoTaiChinh) => number; dam?: boolean; an?: boolean; mo?: Mo }[] = [
  { ten: 'Tiền bán hàng', so: (d) => d.tien_ban, mo: (o) => <MoPhieuBan loai="HD" {...o} /> },
  { ten: 'Trừ tiền hàng trả lại', so: (d) => -d.tien_tra, mo: (o) => <MoPhieuBan loai="TH" {...o} /> },
  { ten: 'Doanh thu thuần', so: (d) => d.doanh_thu, dam: true, mo: toiBaoCao('ban-hang') },
  { ten: 'Trừ giá vốn hàng bán', so: (d) => -d.gia_von, mo: toiBaoCao('ban-hang', { theo: 'hang' }) },
  // Bảng theo hàng hóa không có thu khác và phí trả hàng, nên lợi nhuận gộp phải xem ở bảng theo ngày mới ra đúng số này.
  { ten: 'Lợi nhuận gộp', so: (d) => d.lai_gop, dam: true, mo: toiBaoCao('ban-hang') },
  { ten: 'Trừ hàng xuất hủy', so: (d) => d.xuat_noi_bo - d.xuat_huy, mo: (o) => <MoPhieuKy loai="XH" {...o} /> },
  { ten: 'Trừ hàng xuất dùng nội bộ', so: (d) => -d.xuat_noi_bo, an: true, mo: (o) => <MoPhieuKy loai="XN" {...o} /> },
  { ten: 'Cộng, trừ chênh lệch kiểm kho', so: (d) => -d.lech_kiem_kho, mo: (o) => <MoPhieuKy loai="KK" {...o} /> },
  { ten: 'Trừ chênh giá vốn do bán lúc kho âm', so: (d) => -d.chenh_gia_von, an: true, mo: (o) => <MoPhieuKy loai="chenh" {...o} /> },
  { ten: 'Trừ chiết khấu cho khách trả nợ', so: (d) => -d.chiet_khau_cho_khach, mo: (o) => <MoChietKhau cua="khach" {...o} /> },
  { ten: 'Cộng chiết khấu nhà cung cấp cho', so: (d) => d.chiet_khau_duoc_huong, mo: (o) => <MoChietKhau cua="ncc" {...o} /> },
  { ten: 'Trừ phí trả bên giao hàng', so: (d) => -d.phi_giao, an: true, mo: (o) => <MoPhiGiao {...o} /> },
  { ten: 'Trừ chi phí trong sổ quỹ', so: (d) => -d.chi_phi, mo: (o) => <MoQuy phia="chi" {...o} /> },
  { ten: 'Trừ chi phí mua dịch vụ', so: (d) => -d.mua_dich_vu, an: true, mo: (o) => <MoPhieuKy loai="DV" {...o} /> },
  { ten: 'Cộng tiền sửa chữa', so: (d) => d.tien_sua, an: true, mo: (o) => <MoTienSua {...o} /> },
  { ten: 'Cộng thu nhập khác', so: (d) => d.thu_khac, mo: (o) => <MoQuy phia="thu" {...o} /> },
  { ten: 'Lợi nhuận', so: (d) => d.loi_nhuan, dam: true },
];
/** Tiền sửa chữa có dòng riêng nên không nằm trong thu nhập khác. */
const MoQuy = ({ phia, loc, ...o }: { phia: 'thu' | 'chi' } & Parameters<Mo>[0]) => (
  <MoThuChi
    {...o}
    ten={phia === 'chi' ? 'Chi phí trong sổ quỹ' : 'Thu nhập khác'}
    loc={{ ...loc, phia, hach_toan: 1, ...(phia === 'thu' && { bo_loai: 'sua_chua' }) }}
  />
);
const XEM: [string, string][] = [
  ['', 'Kỳ đang chọn'],
  ['thang', 'Các tháng cạnh nhau'],
  ['quy', 'Các quý cạnh nhau'],
  ['nam', 'Các năm cạnh nhau'],
];

export function TaiChinh({ ky }: PKy) {
  const [kieu, dat] = useState('');
  const [so, datSo] = useState('6');
  const mot = useTai<SoTaiChinh>(kieu ? null : `/api/bao-cao/tai-chinh?${thamSo({ tu: ky[0], den: ky[1] })}`);
  const nhieu = useTai<{ cot: CotTaiChinh[] }>(kieu ? `/api/bao-cao/tai-chinh/so-sanh?${thamSo({ kieu, so, den: ky[1] })}` : null);
  const t = kieu ? nhieu : mot;
  const cot = kieu ? nhieu.data?.cot : mot.data && [{ ...mot.data, ten: 'Số tiền', tu: ky[0], den: ky[1] }];
  return (
    <>
      <div className="o-bao-cao khong-in">
        <O ten="So sánh">
          <select value={kieu} onChange={(e) => dat(e.target.value)}>
            {XEM.map(([k, ten]) => (
              <option key={k} value={k}>
                {ten}
              </option>
            ))}
          </select>
        </O>
        {kieu && (
          <O ten="Số kỳ">
            <select value={so} onChange={(e) => datSo(e.target.value)}>
              {['2', '3', '4', '6', '12'].map((n) => (
                <option key={n} value={n}>
                  {n} kỳ gần nhất
                </option>
              ))}
            </select>
          </O>
        )}
      </div>
      {kieu && <p className="mo">Kỳ cuối là kỳ có ngày {ky[1].split('-').reverse().join('/')}. Mỗi cột tính trọn tháng, quý hoặc năm.</p>}
      {t.loi ? (
        <p className="loi">{t.loi}</p>
      ) : !cot ? (
        <DangTai />
      ) : (
        <LamMoiCtx.Provider value={t.lai}>
          <p className="mo khong-in">Bấm vào từng số để xem các phiếu tạo ra số đó.</p>
          <BangKetQua cot={cot} nhieu={!!kieu} cu={t.cu} dang={t.dang} />
        </LamMoiCtx.Provider>
      )}
    </>
  );
}

function BangKetQua({ cot, nhieu, cu, dang }: { cot: CotTaiChinh[]; nhieu: boolean; cu: boolean; dang: boolean }) {
  const dong = DONG.filter((h) => !h.an || cot.some((c) => h.so(c) !== 0));
  return (
    <>
      {nhieu && (
        <section className={`khoi ${cu ? 'so-cu' : ''}`}>
          <h2>Lợi nhuận</h2>
          <CotDung rong ten="lợi nhuận" ds={cot.map((c) => ({ nhan: c.ten, gt: c.loi_nhuan }))} />
        </section>
      )}
      <section className={`khoi ${cu ? 'so-cu' : ''}`} style={nhieu ? undefined : { maxWidth: 680 }} aria-busy={dang}>
        <Cuon className={nhieu ? 'nhieu-ky' : ''}>
          <table>
            {nhieu && (
              <thead>
                <tr>
                  <th>Khoản</th>
                  {cot.map((c) => (
                    <th key={c.ten} className="so">
                      {c.ten}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {dong.map((h) => (
                <tr key={h.ten} className={h.dam ? 'tong' : ''}>
                  <td>{h.ten}</td>
                  {cot.map((c) => (
                    <td key={c.ten} className={`so ${h.so(c) < 0 ? 'am' : ''}`}>
                      {h.mo?.({ chu: vnd(h.so(c)), co: h.so(c) !== 0, loc: { tu: c.tu, den: c.den } }) ?? vnd(h.so(c))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Cuon>
        <div className="phan-trang khong-in">
          <button
            type="button"
            className="nut day"
            disabled={dang}
            onClick={() =>
              void taiBang(
                'ket-qua-kinh-doanh',
                [{ ten: 'Khoản', ve: (h) => h.ten }, ...cot.map((c) => ({ ten: c.ten, ve: (h: (typeof DONG)[number]) => h.so(c) }))],
                DONG,
              )
            }
          >
            <Download size={16} />
            Xuất file
          </button>
        </div>
      </section>
    </>
  );
}
