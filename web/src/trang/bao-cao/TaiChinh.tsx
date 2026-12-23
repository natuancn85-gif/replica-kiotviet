// Kết quả kinh doanh: một kỳ, hoặc nhiều tháng, quý, năm đặt cạnh nhau.
import { Download } from 'lucide-react';
import { useState } from 'react';
import type { CotTaiChinh, SoTaiChinh } from '../../../../shared/kieu.ts';
import { thamSo, useTai, vnd } from '../../api.ts';
import { Cuon, O, taiBang } from '../../ui.tsx';
import { CotDung, DangTai, type PKy } from './chung.tsx';

/** `an`: chỉ hiện khi có số. */
const DONG: { ten: string; so: (d: SoTaiChinh) => number; dam?: boolean; an?: boolean }[] = [
  { ten: 'Tiền bán hàng', so: (d) => d.tien_ban },
  { ten: 'Trừ tiền hàng trả lại', so: (d) => -d.tien_tra },
  { ten: 'Doanh thu thuần', so: (d) => d.doanh_thu, dam: true },
  { ten: 'Trừ giá vốn hàng bán', so: (d) => -d.gia_von },
  { ten: 'Lợi nhuận gộp', so: (d) => d.lai_gop, dam: true },
  { ten: 'Trừ hàng xuất hủy', so: (d) => d.xuat_noi_bo - d.xuat_huy },
  { ten: 'Trừ hàng xuất dùng nội bộ', so: (d) => -d.xuat_noi_bo, an: true },
  { ten: 'Cộng, trừ chênh lệch kiểm kho', so: (d) => -d.lech_kiem_kho },
  { ten: 'Trừ chênh giá vốn do bán lúc kho âm', so: (d) => -d.chenh_gia_von, an: true },
  { ten: 'Trừ chiết khấu cho khách trả nợ', so: (d) => -d.chiet_khau_cho_khach },
  { ten: 'Cộng chiết khấu nhà cung cấp cho', so: (d) => d.chiet_khau_duoc_huong },
  { ten: 'Trừ phí trả bên giao hàng', so: (d) => -d.phi_giao, an: true },
  { ten: 'Trừ chi phí trong sổ quỹ', so: (d) => -d.chi_phi },
  { ten: 'Trừ chi phí mua dịch vụ', so: (d) => -d.mua_dich_vu, an: true },
  { ten: 'Cộng thu nhập khác', so: (d) => d.thu_khac },
  { ten: 'Lợi nhuận', so: (d) => d.loi_nhuan, dam: true },
];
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
      {t.loi ? <p className="loi">{t.loi}</p> : !cot ? <DangTai /> : <BangKetQua cot={cot} nhieu={!!kieu} cu={t.cu} dang={t.dang} />}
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
                      {vnd(h.so(c))}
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
