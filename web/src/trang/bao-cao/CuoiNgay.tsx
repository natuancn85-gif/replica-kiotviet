// Báo cáo cuối ngày, bốn cách xem: tổng hợp, bán hàng, thu chi, hàng hóa. In và xuất file theo cách đang xem.
import { Download } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import type { HangTrongNgay, PhieuBaoCao, PhieuQuyBaoCao, SoBanKy } from '../../../../shared/kieu.ts';
import type { CaBan } from '../../../../shared/kieu-noi.ts';
import { gio, LOAI_QUY, PHUONG_THUC, soLe, thamSo, useTai, vnd } from '../../api.ts';
import { type Cot, Cuon, LamMoiCtx, O, taiBang, useCo, useLenh } from '../../ui.tsx';
import { chuLech } from '../Ca.tsx';
import { NoiPhieu } from '../ChiTietPhieu.tsx';
import { cotCa } from '../KetCa.tsx';
import { NoiHang, NoiQuy } from '../Noi.tsx';
import { BangCaKy, cotMaHang, DangTai, luong, type PKy, TheSo, tien } from './chung.tsx';
import { type TenO, useLoc } from './LocBaoCao.tsx';
import { cotPhieu } from './phieu-ban.tsx';

interface SoQuy {
  dau: number;
  ton: number;
}
interface SoCuoiNgay {
  ban: SoBanKy;
  quy: { phuong_thuc: string; thu: number; chi: number }[];
  theo_loai: { loai: string; so_tien: number }[];
  phieu: (Pick<PhieuBaoCao, 'id' | 'loai' | 'ma' | 'thoi_gian' | 'trang_thai' | 'tong' | 'da_tra' | 'doi_tac'> & object)[];
  hang: { ma: string; ten: string; so_luong: string; doanh_thu: number }[];
  so_quy: SoQuy | null;
  /** Ca kết trong kỳ, và ca đang mở nếu kỳ có hôm nay. */
  ca: CaBan[];
  chi_cua_minh: boolean;
}
type Loc = Record<string, unknown>;
const XEM: [string, string][] = [
  ['tong-hop', 'Tổng hợp'],
  ['ban-hang', 'Bán hàng'],
  ['thu-chi', 'Thu chi'],
  ['hang-hoa', 'Hàng hóa'],
];

export function CuoiNgay({ ky }: PKy) {
  const [xem, dat] = useState('tong-hop');
  const caQuay = useCo()('bao_cao.xem');
  const o: TenO[] = [...(caQuay ? (['nguoi_ban', 'nguoi_tao'] as const) : []), 'khach', 'phuong_thuc', 'kieu_ban'];
  const { loc, khung, dangLoc } = useLoc({ o, ky });
  const l = { tu: ky[0], den: ky[1], ...loc };
  return (
    <>
      <div className="o-bao-cao khong-in">
        <O ten="Mối quan tâm">
          <select value={xem} onChange={(e) => dat(e.target.value)}>
            {XEM.map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
      </div>
      {khung}
      {!caQuay && <p className="mo">Báo cáo này chỉ tính phần của riêng bạn.</p>}
      {xem === 'tong-hop' ? (
        <TongHop loc={l} dangLoc={dangLoc} />
      ) : xem === 'ban-hang' ? (
        <PhieuTrongNgay loc={l} />
      ) : xem === 'thu-chi' ? (
        <ThuChi loc={l} dangLoc={dangLoc} />
      ) : (
        <Hang loc={l} />
      )}
    </>
  );
}

const CotQuy: Cot<{ ten: string; thu: number; chi: number }>[] = [
  { ten: 'Phương thức', ve: (r) => r.ten },
  { ten: 'Thu', so: true, ve: (r) => vnd(r.thu) },
  { ten: 'Chi', so: true, ve: (r) => vnd(r.chi) },
  { ten: 'Còn', so: true, ve: (r) => vnd(r.thu - r.chi) },
];
/** Lọc hẹp thì chỉ còn một phần phiếu thu chi, nên số quỹ đầu kỳ và tồn quỹ không có nghĩa. */
const KhongTon = () => <p className="mo">Đang lọc nên không có số quỹ đầu kỳ và tồn quỹ. Bỏ lọc để xem.</p>;

function TongHop({ loc, dangLoc }: { loc: Loc; dangLoc: boolean }) {
  const { data: d, loi, dang, cu, lai } = useTai<SoCuoiNgay>(`/api/bao-cao/cuoi-ngay?${thamSo(loc)}`);
  const { chay, dang: dangXuat } = useLenh();
  if (loi) return <p className="loi">{loi}</p>;
  if (!d) return <DangTai />;
  const thu = d.quy.reduce((a, q) => a + q.thu, 0);
  const chi = d.quy.reduce((a, q) => a + q.chi, 0);
  const so: [string, number][] = [
    ['Tiền bán hàng', d.ban.tien_ban],
    ['Tiền hàng trả lại', d.ban.tien_tra],
    ['Doanh thu thuần', d.ban.doanh_thu],
    ['Số hóa đơn', d.ban.so_hoa_don],
    ['Thực thu trừ thực chi', thu - chi],
    ...(d.so_quy ? ([['Quỹ đầu kỳ', d.so_quy.dau], ['Tồn quỹ cuối kỳ', d.so_quy.ton]] satisfies [string, number][]) : []), // biome-ignore format: gọn
  ];
  const quy = [...d.quy.map((q) => ({ ten: PHUONG_THUC[q.phuong_thuc]!, thu: q.thu, chi: q.chi }))];
  const xuat = () => {
    // Một bảng cho cả màn: mỗi dòng là một con số, cột đầu nói nó thuộc phần nào.
    const dong: { phan: string; ten: string; sl?: number; so: number }[] = [
      ...so.map(([ten, n]) => ({ phan: 'Tổng hợp', ten, so: n })),
      ...quy.flatMap((q) => [
        { phan: 'Tiền theo phương thức', ten: `${q.ten}, thu`, so: q.thu },
        { phan: 'Tiền theo phương thức', ten: `${q.ten}, chi`, so: q.chi },
      ]),
      ...d.theo_loai.map((q) => ({ phan: 'Tiền theo việc', ten: LOAI_QUY[q.loai]!, so: q.so_tien })),
      ...d.ca.map((r) => ({ phan: 'Ca bán hàng', ten: `${r.nguoi}, ${r.ket_luc ? `kết ${gio(r.ket_luc)}, ${chuLech(r.lech ?? 0).toLowerCase()}` : 'đang mở'}`, so: r.tien_dem ?? r.tien_phai_co })), // biome-ignore format: gọn
      ...d.phieu.map((p) => ({ phan: 'Hóa đơn và phiếu trả', ten: `${p.ma}${p.trang_thai === 'huy' ? ', đã hủy' : ''}`, so: p.loai === 'TH' ? -p.tong : p.tong })), // biome-ignore format: gọn
      ...d.hang.map((h) => ({ phan: 'Hàng đã bán', ten: `${h.ma} ${h.ten}`, sl: Number(h.so_luong), so: h.doanh_thu })),
    ];
    return taiBang(
      'cuoi-ngay-tong-hop',
      [
        { ten: 'Phần', ve: (r) => r.phan },
        { ten: 'Nội dung', ve: (r) => r.ten },
        { ten: 'Số lượng', ve: () => null, csv: (r) => r.sl },
        { ten: 'Số tiền', ve: (r) => r.so },
      ],
      dong,
    );
  };
  return (
    <div className={`cot ${cu ? 'so-cu' : ''}`} aria-busy={dang}>
      <TheSo ds={so.map(([t, n]) => [t, vnd(n)])} />
      {dangLoc && <KhongTon />}
      <div className="luoi2">
        <section className="khoi">
          <h2>Tiền theo phương thức</h2>
          <BangNho cot={CotQuy} ds={[...quy, { ten: 'Tổng', thu, chi }]} khoa={(r) => r.ten} tong />
        </section>
        <section className="khoi">
          <h2>Tiền theo việc</h2>
          {d.theo_loai.length ? (
            <ul className="xep">
              {d.theo_loai.map((l) => (
                <li key={l.loai}>
                  <span>{LOAI_QUY[l.loai]}</span>
                  <b className={l.so_tien < 0 ? 'am' : ''}>{vnd(l.so_tien)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mo">Chưa có thu chi</p>
          )}
        </section>
      </div>
      {d.ca.length > 0 && (
        <section className="khoi">
          <h2>Ca bán hàng</h2>
          <LamMoiCtx.Provider value={lai}>
            <BangNho khoa={(r) => r.id} ds={d.ca} cot={cotCa().filter((c) => !c.an)} />
          </LamMoiCtx.Provider>
        </section>
      )}
      <section className="khoi">
        <h2>Hóa đơn và phiếu trả</h2>
        {!d.phieu.length ? (
          <p className="mo">Chưa có phiếu nào</p>
        ) : (
          <BangNho
            khoa={(p) => p.id}
            ds={d.phieu}
            cot={[
              {
                ten: 'Mã',
                ve: (p) => (
                  <>
                    <NoiPhieu id={p.id} ma={p.ma} />
                    {p.trang_thai === 'huy' && <span className="the do"> Đã hủy</span>}
                  </>
                ),
              },
              { ten: 'Thời gian', ve: (p) => gio(p.thoi_gian) },
              { ten: 'Khách', ve: (p) => p.doi_tac ?? 'Khách lẻ' },
              { ten: 'Tổng tiền', so: true, ve: (p) => `${p.loai === 'TH' ? '−' : ''}${vnd(p.tong)}` },
              { ten: 'Đã thanh toán', so: true, ve: (p) => `${p.loai === 'TH' && p.da_tra ? '−' : ''}${vnd(p.da_tra)}` },
            ]}
          />
        )}
      </section>
      <section className="khoi">
        <h2>Hàng đã bán</h2>
        {!d.hang.length ? (
          <p className="mo">Chưa bán hàng nào</p>
        ) : (
          <BangNho
            khoa={(h) => h.ma}
            ds={d.hang}
            cot={[
              { ten: 'Mã hàng', ve: (h) => <NoiHang ma={h.ma} ten={h.ma} /> },
              { ten: 'Tên hàng', ve: (h) => h.ten },
              { ten: 'Số lượng', so: true, ve: (h) => soLe(h.so_luong) },
              { ten: 'Doanh thu', so: true, ve: (h) => vnd(h.doanh_thu) },
            ]}
          />
        )}
      </section>
      <div className="phan-trang khong-in">
        <button type="button" className="nut day" disabled={cu || dangXuat} onClick={() => chay(xuat)}>
          <Download size={16} />
          Xuất file
        </button>
      </div>
    </div>
  );
}
/** Máy chủ liệt kê nhiều nhất từng này dòng ở báo cáo cuối ngày. */
const LIET_KE = 1000;
/** Danh sách dài trong báo cáo: hiện trước 100 dòng cho nhẹ máy, bấm thì hiện đủ, còn in ra giấy luôn đủ. */
function DongDai<T>({ ds, ve, cot }: { ds: T[]; ve: (r: T, i: number) => ReactNode; cot: number }) {
  const [du, datDu] = useState(false);
  useEffect(() => {
    const f = () => flushSync(() => datDu(true));
    addEventListener('beforeprint', f);
    return () => removeEventListener('beforeprint', f);
  }, []);
  const an = du ? 0 : Math.max(0, ds.length - 100);
  return (
    <>
      {(an ? ds.slice(0, 100) : ds).map(ve)}
      {an > 0 && (
        <tr>
          <td className="ca-dong" colSpan={cot}>
            <button type="button" className="nut" onClick={() => datDu(true)}>
              Hiện thêm {vnd(an)} dòng
            </button>
          </td>
        </tr>
      )}
      {!an && ds.length >= LIET_KE && (
        <tr>
          <td className="ca-dong mo" colSpan={cot}>
            Chỉ liệt kê {vnd(LIET_KE)} dòng đầu. Các số tổng ở trên vẫn tính đủ.
          </td>
        </tr>
      )}
    </>
  );
}
/** Bảng ngắn không chia trang. `tong`: dòng cuối là dòng tổng. */
function BangNho<T>({ cot, ds, khoa, tong }: { cot: Cot<T>[]; ds: T[]; khoa: (r: T) => string; tong?: boolean }) {
  return (
    <Cuon>
      <table className="the-dt du-ten">
        <thead>
          <tr>
            {cot.map((c) => (
              <th key={c.ten} className={c.so ? 'so' : ''}>
                {c.ten}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <DongDai
            ds={ds}
            cot={cot.length}
            ve={(r, i) => (
              <tr key={khoa(r)} className={tong && i === ds.length - 1 ? 'tong' : ''}>
                {cot.map((c, k) => (
                  <td key={c.ten} className={c.so ? 'so' : k ? '' : 'ca-dong'} data-ten={c.ten}>
                    {c.ve(r)}
                  </td>
                ))}
              </tr>
            )}
          />
        </tbody>
      </table>
    </Cuon>
  );
}

function PhieuTrongNgay({ loc }: { loc: Loc }) {
  const LOAI = [
    ['HD', 'Hóa đơn', 'hoa-don'],
    ['TH', 'Phiếu trả hàng', 'phieu-tra'],
    ['DH', 'Đơn đặt hàng', 'don-dat'],
  ] as const;
  return LOAI.map(([loai, ten, file]) => (
    <section key={loai} className="cot">
      <h2>{ten}</h2>
      <BangCaKy<PhieuBaoCao> url="/api/bao-cao/phieu-ban" loc={{ ...loc, loai }} file={`cuoi-ngay-${file}`} cot={cotPhieu(loai)} />
    </section>
  ));
}

function ThuChi({ loc, dangLoc }: { loc: Loc; dangLoc: boolean }) {
  const cot: Cot<PhieuQuyBaoCao>[] = [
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
    { ten: 'Việc', ve: (r) => r.loai_thu_chi ?? LOAI_QUY[r.loai] },
    { ten: 'Người nộp, nhận', ve: (r) => r.nguoi || '' },
    { ten: 'Phương thức', ve: (r) => PHUONG_THUC[r.phuong_thuc] },
    { ten: 'Tài khoản', an: true, ve: (r) => r.tai_khoan },
    { ten: 'Nội dung', an: true, ve: (r) => r.dien_giai },
    { ten: 'Người thu, chi', ve: (r) => r.nguoi_lam },
    { ten: 'Người tạo', an: true, ve: (r) => r.nguoi_tao },
    { ten: 'Thu', so: true, ve: (r) => (r.chieu === 'thu' ? vnd(r.so_tien) : ''), csv: (r) => (r.chieu === 'thu' ? r.so_tien : 0), tong: (t) => vnd(t.thu) }, // biome-ignore format: gọn
    { ten: 'Chi', so: true, ve: (r) => (r.chieu === 'chi' ? vnd(r.so_tien) : ''), csv: (r) => (r.chieu === 'chi' ? r.so_tien : 0), tong: (t) => vnd(t.chi) }, // biome-ignore format: gọn
  ];
  return (
    <BangCaKy<PhieuQuyBaoCao>
      url="/api/bao-cao/thu-chi"
      loc={loc}
      file="cuoi-ngay-thu-chi"
      cot={cot}
      tren={(d) => {
        const q = d.quy as SoQuy | null;
        const [thu, chi] = [Number(d.tong.thu), Number(d.tong.chi)];
        return (
          <>
            <TheSo
              ds={[
                ...(q ? ([['Quỹ đầu kỳ', vnd(q.dau)]] as [string, string][]) : []),
                ['Tổng thu', vnd(thu)],
                ['Tổng chi', vnd(chi)],
                ...(q ? ([['Tồn quỹ cuối kỳ', vnd(q.ton)]] as [string, string][]) : [['Thu trừ chi', vnd(thu - chi)] as [string, string]]),
              ]}
            />
            {dangLoc && <KhongTon />}
            {!!d.chi_cua_minh && <p className="mo">Danh sách chỉ có phiếu của riêng bạn. Xem phiếu của người khác cần quyền xem sổ quỹ.</p>}
          </>
        );
      }}
    />
  );
}

function Hang({ loc }: { loc: Loc }) {
  // Phiếu xuất hủy, xuất dùng không có khách, cách bán, cách trả tiền: đang lọc theo các thứ đó thì bỏ hai cột này.
  const boXuat = !!(loc.khach || loc.phuong_thuc || loc.kieu_ban);
  const cot: Cot<HangTrongNgay>[] = [
    cotMaHang(),
    { ten: 'Tên hàng', ve: (r) => r.ten },
    { ten: 'Đơn vị', ve: (r) => r.don_vi },
    luong('Bán', 'ban'),
    luong('Khách trả', 'tra'),
    ...(boXuat ? [] : [luong('Xuất hủy', 'huy'), luong('Xuất dùng', 'dung')]),
    tien('Doanh thu', 'doanh_thu'),
  ];
  return (
    <>
      {boXuat && <p className="mo">Đang lọc theo khách, cách bán hoặc cách trả tiền nên không có hai cột xuất hủy và xuất dùng.</p>}
      <BangCaKy<HangTrongNgay> url="/api/bao-cao/hang-trong-ngay" loc={loc} file="cuoi-ngay-hang-hoa" cot={cot} />
    </>
  );
}
