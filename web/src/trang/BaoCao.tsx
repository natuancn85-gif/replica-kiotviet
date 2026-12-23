import { Download, Printer } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { DongTong, Phieu } from '../../../shared/kieu.ts';
import { gio, KY, LOAI_QUY, PHUONG_THUC, soLe, thamSo, useTai, vnd } from '../api.ts';
import { Bang, baoLoi, ChonKy, type Cot, Cuon, O, Tab, taiBang, useCo, useToi } from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { BaoCaoThue, DoiSoat } from './Thue.tsx';

/** Số bán trong kỳ. Giá vốn và lợi nhuận bị giấu với người không có quyền xem. */
interface SoBan {
  doanh_thu: number;
  tien_ban: number;
  tien_tra: number;
  so_hoa_don: number;
  so_phieu_tra: number;
  gia_von?: number;
  loi_nhuan?: number;
}
/** Doanh thu của một mốc: giờ là số, ngày là chữ. */
type Moc = { moc: string | number; doanh_thu: number };
interface SoTongQuan {
  nay: SoBan;
  truoc: SoBan;
  bieu_do: Moc[];
  top_hang: { ten: string; so_luong: string; doanh_thu: number }[];
  top_khach: { ten: string; doanh_thu: number }[];
  gan_day: { mo_ta: string; thoi_gian: string; nguoi: string }[];
  canh_bao: {
    sap_het: number;
    phai_thu: number;
    phai_tra: number;
    cho_nhan: number;
    sap_het_han: number;
    dang_giao: number;
    dang_sua: number;
    hoan_cho_xu_ly: number;
    quy_am: { ten: string; so: number }[];
  } | null;
}
interface SoCuoiNgay {
  ban: SoBan;
  quy: { phuong_thuc: string; thu: number; chi: number }[];
  theo_loai: { loai: string; so_tien: number }[];
  phieu: (Pick<Phieu, 'id' | 'loai' | 'ma' | 'thoi_gian' | 'trang_thai' | 'tong' | 'da_tra'> & { doi_tac: string | null })[];
  hang: { ma: string; ten: string; so_luong: string; doanh_thu: number }[];
  chi_cua_minh: boolean;
}
/** Mã chỉ có khi xem theo hàng hóa. */
interface DongBan extends SoBan {
  ten: string;
  ma?: string;
  so_luong: string | null;
}
interface DongKho {
  ma: string;
  ten: string;
  don_vi: string;
  dau: string;
  nhap: string;
  xuat: string;
  cuoi: string;
  gt_dau?: string;
  gt_nhap?: string;
  gt_xuat?: string;
  gt_cuoi?: string;
}
interface DongCongNo {
  ma: string;
  ten: string;
  dau: number;
  tang: number;
  giam: number;
  cuoi: number;
}
interface SoTaiChinh {
  doanh_thu: number;
  tien_ban: number;
  tien_tra: number;
  gia_von: number;
  lai_gop: number;
  xuat_huy: number;
  lech_kiem_kho: number;
  chenh_gia_von: number;
  chiet_khau_cho_khach: number;
  phi_giao: number;
  chi_phi: number;
  thu_khac: number;
  chiet_khau_duoc_huong: number;
  loi_nhuan: number;
}

const ngayNgan = (s: string) =>
  s
    .split('-')
    .reverse()
    .slice(0, s.length > 7 ? 2 : 3)
    .join('/');
export function CotDung({ ds }: { ds: { nhan: string; gt: number }[] }) {
  if (!ds.length) return <div className="trong-rong">Chưa có doanh thu trong kỳ này</div>;
  const max = Math.max(...ds.map((d) => Math.abs(d.gt)), 1);
  const nac = Math.ceil(ds.length / 8);
  return (
    <figure style={{ margin: 0 }} aria-label={`Biểu đồ doanh thu, cao nhất ${vnd(max)} đồng`}>
      <div className="mo nho">Cao nhất {vnd(max)} đ</div>
      <div className="bd" role="img" aria-label={ds.map((d) => `${d.nhan}: ${vnd(d.gt)}`).join(', ')}>
        {ds.map((d) => (
          <div
            key={d.nhan}
            className={d.gt < 0 ? 'thap' : ''}
            style={{ height: `${Math.max(1.5, (Math.abs(d.gt) / max) * 100)}%` }}
            title={`${d.nhan}: ${vnd(d.gt)} đ`}
          />
        ))}
      </div>
      <div style={{ display: 'flex', gap: 3 }} aria-hidden>
        {ds.map((d, i) => (
          <span
            key={d.nhan}
            className="mo nho"
            style={{ flex: 1, maxWidth: 48, minWidth: 4, textAlign: 'center', overflow: 'visible', whiteSpace: 'nowrap' }}
          >
            {i % nac === 0 ? d.nhan : ''}
          </span>
        ))}
      </div>
    </figure>
  );
}
/** Lấp các ngày không bán để trục thời gian đều. */
export function lapMoc(bd: Moc[], tu: string, den: string) {
  const m = new Map(bd.map((b) => [String(b.moc), b.doanh_thu]));
  if (tu === den) {
    const g = bd.map((b) => Number(b.moc));
    if (!g.length) return [];
    return Array.from({ length: Math.max(...g) - Math.min(...g) + 1 }, (_, i) => Math.min(...g) + i).map((h) => ({
      nhan: `${h}h`,
      gt: m.get(String(h)) ?? 0,
    }));
  }
  const kq = [];
  for (let d = new Date(tu); d <= new Date(den) && kq.length < 400; d.setUTCDate(d.getUTCDate() + 1)) {
    const k = d.toISOString().slice(0, 10);
    kq.push({ nhan: ngayNgan(k), gt: m.get(k) ?? 0 });
  }
  return m.size ? kq : [];
}

/** Khoảng ngày của số đang hiện. Vừa đổi kỳ mà số mới chưa về thì khác với kỳ đang chọn. */
const kyCua = (url?: string | null): [string, string] => {
  const p = new URLSearchParams(url?.split('?')[1]);
  return [p.get('tu') ?? '', p.get('den') ?? ''];
};
/** Khối nào đang tải cũng mang aria-busy, kể cả bảng dùng chung, nên nhìn vào đó là biết cả trang đã đủ số chưa. */
function useDangTai() {
  const r = useRef<HTMLElement>(null);
  const [dang, dat] = useState(false);
  useEffect(() => {
    const xem = () => dat(!!r.current!.querySelector('[aria-busy="true"]'));
    const q = new MutationObserver(xem);
    q.observe(r.current!, { subtree: true, childList: true, attributeFilter: ['aria-busy'] });
    xem();
    return () => q.disconnect();
  }, []);
  return [r, dang] as const;
}
const DangTai = () => (
  <p className="mo" aria-busy="true">
    Đang tải
  </p>
);

export function TongQuan() {
  const co = useCo();
  const [k, dat] = useState('hom_nay');
  const [tu, den] = KY[k]![1]();
  const { data: d, loi, dang, cu: dangCu, url } = useTai<SoTongQuan>(`/api/bao-cao/tong-quan?${thamSo({ tu, den })}`);
  const so = (ten: string, n: number, cu: number | null, donVi = 'đ') => {
    const pt = cu ? Math.round(((n - cu) / Math.abs(cu)) * 100) : null;
    return (
      <div className="khoi">
        <span className="mo">{ten}</span>
        <b>
          {vnd(n)} {donVi}
        </b>
        {pt === null ? (
          <span className="mo nho">Kỳ trước chưa có</span>
        ) : (
          <span className={`nho ${pt < 0 ? 'am' : 'duong'}`}>
            {pt < 0 ? 'Giảm' : 'Tăng'} {Math.abs(pt)}% so với kỳ trước
          </span>
        )}
      </div>
    );
  };
  const cb = d?.canh_bao;
  const [tuSo, denSo] = kyCua(url);
  return (
    <main className="trang">
      <div className="tua">
        <h1>Tổng quan</h1>
        {dangCu && (
          <span className="mo" role="status">
            Đang tải
          </span>
        )}
        <select className="day" style={{ width: 'auto' }} aria-label="Khoảng thời gian" value={k} onChange={(e) => dat(e.target.value)}>
          {['hom_nay', 'hom_qua', 'bay_ngay', 'thang_nay', 'thang_truoc'].map((x) => (
            <option key={x} value={x}>
              {KY[x]![0]}
            </option>
          ))}
        </select>
      </div>
      {loi && <p className="loi">{loi}</p>}
      {d && (
        <div className={`cot ${dangCu ? 'so-cu' : ''}`} aria-busy={dang}>
          {!co('bao_cao.xem') && <p className="mo">Số liệu dưới đây là phần bán hàng của riêng bạn.</p>}
          <div className="the-so">
            {so('Doanh thu', d.nay.doanh_thu, d.truoc.doanh_thu)}
            {so('Hóa đơn', d.nay.so_hoa_don, d.truoc.so_hoa_don, '')}
            {so('Tiền hàng trả lại', d.nay.tien_tra, d.truoc.tien_tra)}
            {d.nay.loi_nhuan !== undefined && so('Lợi nhuận gộp', d.nay.loi_nhuan, d.truoc.loi_nhuan ?? null)}
          </div>
          <div className="hai">
            <div className="cot">
              <section className="khoi">
                <h2>Doanh thu {tuSo === denSo ? 'theo giờ' : 'theo ngày'}</h2>
                <CotDung ds={lapMoc(d.bieu_do, tuSo, denSo)} />
              </section>
              <div className="luoi2">
                <Top ten="Hàng bán chạy" ds={d.top_hang.map((h) => [h.ten, `${vnd(h.doanh_thu)} đ`, `${soLe(h.so_luong)}`])} />
                <Top ten="Khách mua nhiều" ds={d.top_khach.map((h) => [h.ten, `${vnd(h.doanh_thu)} đ`])} />
              </div>
            </div>
            <div className="cot">
              {cb && (
                <section className="khoi">
                  <h2>Cần để ý</h2>
                  <ul className="xep">
                    <li>
                      <Link to="/hang-hoa?ton=duoi_min">Hàng sắp hết</Link>
                      <b className={cb.sap_het ? 'am' : ''}>{cb.sap_het}</b>
                    </li>
                    {co('kho.chuyen') && (
                      <li>
                        <Link to="/phieu/CH?tt=dang_chuyen">Phiếu chuyển chờ nhận</Link>
                        <b className={cb.cho_nhan ? 'am' : ''}>{cb.cho_nhan}</b>
                      </li>
                    )}
                    {!!cb.sap_het_han && (
                      <li>
                        <Link to="/lo?han=sap">Lô hết hạn hoặc sắp hết hạn</Link>
                        <b className="am">{cb.sap_het_han}</b>
                      </li>
                    )}
                    {!!cb.dang_giao && co('giao_hang.sua') && (
                      <li>
                        <Link to="/giao-hang">Đơn đang chờ giao</Link>
                        <b>{cb.dang_giao}</b>
                      </li>
                    )}
                    {!!cb.hoan_cho_xu_ly && co('giao_hang.sua') && (
                      <li>
                        <Link to="/giao-hang?tt=cho_xu_ly">Hàng bị hoàn, chưa cộng lại kho</Link>
                        <b className="am">{cb.hoan_cho_xu_ly}</b>
                      </li>
                    )}
                    {cb.quy_am.map((q) => (
                      <li key={q.ten}>
                        <Link to="/so-quy">Quỹ {q.ten} đang âm</Link>
                        <b className="am">{vnd(q.so)} đ</b>
                      </li>
                    ))}
                    {!!cb.dang_sua && co('bao_hanh.sua') && (
                      <li>
                        <Link to="/bao-hanh/sua-chua">Máy đang sửa cho khách</Link>
                        <b>{cb.dang_sua}</b>
                      </li>
                    )}
                    <li>
                      <Link to="/doi-tac/khach?no=co">Khách đang nợ</Link>
                      <b>{vnd(cb.phai_thu)} đ</b>
                    </li>
                    <li>
                      <Link to="/doi-tac/nha-cung-cap?no=co">Nợ nhà cung cấp</Link>
                      <b>{vnd(cb.phai_tra)} đ</b>
                    </li>
                  </ul>
                </section>
              )}
              <section className="khoi">
                <h2>Hoạt động gần đây</h2>
                {d.gan_day.length ? (
                  <ul className="xep">
                    {d.gan_day.map((n, i) => (
                      <li key={i}>
                        <span>
                          <b>{n.nguoi}</b>
                          <br />
                          {n.mo_ta}
                        </span>
                        <span className="mo nho so">
                          {gio(n.thoi_gian)
                            .split(' ')
                            .map((x) => (
                              <div key={x}>{x}</div>
                            ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mo">Chưa có gì</p>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
export const Top = ({ ten, ds }: { ten: string; ds: string[][] }) => (
  <section className="khoi">
    <h2>{ten}</h2>
    {ds.length ? (
      <ul className="xep">
        {ds.map(([t, n, p], i) => (
          <li key={i}>
            <span>
              {t}
              {p && <span className="mo nho"> · SL {p}</span>}
            </span>
            <b style={{ whiteSpace: 'nowrap' }}>{n}</b>
          </li>
        ))}
      </ul>
    ) : (
      <p className="mo">Chưa có số liệu trong kỳ</p>
    )}
  </section>
);

const TRANG: [string, string][] = [
  ['cuoi-ngay', 'Cuối ngày'],
  ['ban-hang', 'Bán hàng'],
  ['kho', 'Xuất nhập tồn'],
  ['cong-no', 'Công nợ'],
  ['tai-chinh', 'Kết quả kinh doanh'],
  ['thue', 'Thuế bán ra'],
  ['doi-soat', 'Đối soát sổ sách'],
];
const TU_CHON_KY = ['thue', 'doi-soat'];
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
export default function BaoCao() {
  const ten = useParams().ten ?? 'cuoi-ngay';
  const co = useCo();
  const toi = useToi();
  const di = useNavigate();
  const ds = TRANG.filter(
    ([k]) =>
      k === 'cuoi-ngay' ||
      (co('bao_cao.xem') && (!['tai-chinh', 'doi-soat'].includes(k) || co('gia_von.xem')) && (k !== 'thue' || toi.thiet_lap.dung_thue)),
  );
  const [ky, datKy] = useState<[string, string]>(() => (ten === 'cuoi-ngay' ? KY.hom_nay : KY.thang_nay)![1]());
  const du = !!(ky[0] && ky[1]);
  const [khung, dangTai] = useDangTai();
  return (
    <main className="trang" ref={khung}>
      <div className="tua">
        <h1>Báo cáo {TRANG.find(([k]) => k === ten)?.[1].toLowerCase()}</h1>
        <button type="button" className="nut day khong-in" disabled={dangTai} onClick={() => print()}>
          <Printer size={16} />
          {dangTai ? 'Đang tải' : 'In báo cáo'}
        </button>
      </div>
      <div className="khong-in">
        <Tab ds={ds} dang={ten} doi={(k) => di(`/bao-cao/${k}`)} />
        {!TU_CHON_KY.includes(ten) && (
          <div className="luoi2">
            <ChonKy ky={ky} doi={datKy} macDinh={['hom_nay', 'hom_qua', 'bay_ngay', 'thang_nay', 'thang_truoc']} />
          </div>
        )}
      </div>
      {!du ? (
        <p className="mo">Chọn đủ ngày bắt đầu và ngày kết thúc.</p>
      ) : ten === 'cuoi-ngay' ? (
        <CuoiNgay ky={ky} />
      ) : ten === 'ban-hang' ? (
        <BanHang ky={ky} />
      ) : ten === 'kho' ? (
        <Kho ky={ky} />
      ) : ten === 'cong-no' ? (
        <CongNo ky={ky} />
      ) : ten === 'tai-chinh' ? (
        <TaiChinh ky={ky} />
      ) : ten === 'thue' ? (
        <BaoCaoThue />
      ) : ten === 'doi-soat' ? (
        <DoiSoat />
      ) : (
        <p className="loi">Không có báo cáo này.</p>
      )}
    </main>
  );
}
type PKy = { ky: [string, string] };

function BangTinh({
  cot,
  d,
  loi,
  cu,
  file,
}: {
  cot: Cot<DongBan>[];
  d?: { dong: DongBan[]; tong: DongTong };
  loi?: string;
  /** Số đang hiện là của kỳ trước. */
  cu: boolean;
  file: string;
}) {
  if (loi) return <p className="loi">{loi}</p>;
  if (!d) return <DangTai />;
  const lop = `khoi ${cu ? 'so-cu' : ''}`;
  if (!d.dong.length)
    return (
      <div className={`${lop} trong-rong`} aria-busy={cu}>
        Không có số liệu trong kỳ
      </div>
    );
  return (
    <div className={lop} style={{ padding: 0 }} aria-busy={cu}>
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
            <tr className="tong">
              {cot.map((c, i) => (
                <td key={c.ten} className={c.so ? 'so' : 'ca-dong'} data-ten={c.ten}>
                  {c.so ? c.tong?.(d.tong) : i ? '' : 'Tổng'}
                </td>
              ))}
            </tr>
            {d.dong.map((r, i) => (
              <tr key={(r.ma ?? r.ten) + i}>
                {cot.map((c) => (
                  <td key={c.ten} className={c.so ? 'so' : 'ca-dong'} data-ten={c.ten}>
                    {c.ve(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      <div className="phan-trang khong-in">
        <span className="mo">{d.dong.length} dòng</span>
        <button type="button" className="nut day" disabled={cu} onClick={() => void taiBang(file, cot, d.dong).catch(baoLoi)}>
          <Download size={16} />
          Xuất file
        </button>
      </div>
    </div>
  );
}
/** Dòng có ô số tên K; ô bị giấu thì không có. */
type CoO<K extends string> = { [P in K]?: number | string | null };
const tien = <K extends string>(ten: string, k: K): Cot<CoO<K>> => ({
  ten,
  so: true,
  ve: (r) => vnd(r[k]),
  tong: (t) => vnd(t[k]),
  csv: (r) => r[k],
});
const luong = <K extends string>(ten: string, k: K): Cot<CoO<K>> => ({
  ten,
  so: true,
  ve: (r) => soLe(r[k]),
  tong: (t) => soLe(t[k]),
  csv: (r) => Number(r[k]),
});

/** Máy chủ liệt kê nhiều nhất từng này dòng ở báo cáo cuối ngày. */
const LIET_KE = 1000;
/** Danh sách dài trong báo cáo: hiện trước 100 dòng cho nhẹ máy, bấm thì hiện đủ, còn in ra giấy luôn đủ. */
function DongDai<T>({ ds, ve, cot }: { ds: T[]; ve: (r: T) => ReactNode; cot: number }) {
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

function CuoiNgay({ ky }: PKy) {
  const { data: d, loi, dang, cu } = useTai<SoCuoiNgay>(`/api/bao-cao/cuoi-ngay?${thamSo({ tu: ky[0], den: ky[1] })}`);
  if (loi) return <p className="loi">{loi}</p>;
  if (!d) return <DangTai />;
  const thu = d.quy.reduce((a, q) => a + q.thu, 0);
  const chi = d.quy.reduce((a, q) => a + q.chi, 0);
  return (
    <div className={`cot ${cu ? 'so-cu' : ''}`} aria-busy={dang}>
      {d.chi_cua_minh && <p className="mo">Báo cáo này chỉ tính phần của riêng bạn.</p>}
      <div className="the-so">
        {[
          ['Tiền bán hàng', d.ban.tien_ban],
          ['Tiền hàng trả lại', d.ban.tien_tra],
          ['Doanh thu thuần', d.ban.doanh_thu],
          ['Số hóa đơn', d.ban.so_hoa_don],
          ['Thực thu trừ thực chi', thu - chi],
        ].map(([t, n]) => (
          <div key={t} className="khoi">
            <span className="mo">{t}</span>
            <b>{vnd(n)}</b>
          </div>
        ))}
      </div>
      <div className="luoi2">
        <section className="khoi">
          <h2>Tiền theo phương thức</h2>
          <Cuon>
            <table className="the-dt du-ten">
              <thead>
                <tr>
                  <th>Phương thức</th>
                  <th className="so">Thu</th>
                  <th className="so">Chi</th>
                  <th className="so">Còn</th>
                </tr>
              </thead>
              <tbody>
                {d.quy.map((q) => (
                  <tr key={q.phuong_thuc}>
                    <td className="ca-dong" data-ten="Phương thức">
                      {PHUONG_THUC[q.phuong_thuc]}
                    </td>
                    <td className="so" data-ten="Thu">
                      {vnd(q.thu)}
                    </td>
                    <td className="so" data-ten="Chi">
                      {vnd(q.chi)}
                    </td>
                    <td className="so" data-ten="Còn">
                      {vnd(q.thu - q.chi)}
                    </td>
                  </tr>
                ))}
                <tr className="tong">
                  <td className="ca-dong">Tổng</td>
                  <td className="so" data-ten="Thu">
                    {vnd(thu)}
                  </td>
                  <td className="so" data-ten="Chi">
                    {vnd(chi)}
                  </td>
                  <td className="so" data-ten="Còn">
                    {vnd(thu - chi)}
                  </td>
                </tr>
              </tbody>
            </table>
          </Cuon>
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
      <section className="khoi">
        <h2>Hóa đơn và phiếu trả</h2>
        {!d.phieu.length ? (
          <p className="mo">Chưa có phiếu nào</p>
        ) : (
          <Cuon>
            <table className="the-dt">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Thời gian</th>
                  <th>Khách</th>
                  <th className="so">Tổng tiền</th>
                  <th className="so">Đã thanh toán</th>
                </tr>
              </thead>
              <tbody>
                <DongDai
                  ds={d.phieu}
                  cot={5}
                  ve={(p) => (
                    <tr key={p.id}>
                      <td data-ten="Mã">
                        <NoiPhieu id={p.id} ma={p.ma} />
                        {p.trang_thai === 'huy' && <span className="the do"> Đã hủy</span>}
                      </td>
                      <td data-ten="Thời gian">{gio(p.thoi_gian)}</td>
                      <td className="ca-dong" data-ten="Khách">
                        {p.doi_tac ?? 'Khách lẻ'}
                      </td>
                      <td className="so" data-ten="Tổng tiền">
                        {p.loai === 'TH' && '−'}
                        {vnd(p.tong)}
                      </td>
                      <td className="so" data-ten="Đã thanh toán">
                        {p.loai === 'TH' && '−'}
                        {vnd(p.da_tra)}
                      </td>
                    </tr>
                  )}
                />
              </tbody>
            </table>
          </Cuon>
        )}
      </section>
      <section className="khoi">
        <h2>Hàng đã bán</h2>
        {!d.hang.length ? (
          <p className="mo">Chưa bán hàng nào</p>
        ) : (
          <Cuon>
            <table className="the-dt">
              <thead>
                <tr>
                  <th>Mã hàng</th>
                  <th>Tên hàng</th>
                  <th className="so">Số lượng</th>
                  <th className="so">Doanh thu</th>
                </tr>
              </thead>
              <tbody>
                <DongDai
                  ds={d.hang}
                  cot={4}
                  ve={(h) => (
                    <tr key={h.ma}>
                      <td className="ca-dong" data-ten="Mã hàng">
                        {h.ma}
                      </td>
                      <td className="ca-dong" data-ten="Tên hàng">
                        {h.ten}
                      </td>
                      <td className="so" data-ten="Số lượng">
                        {soLe(h.so_luong)}
                      </td>
                      <td className="so" data-ten="Doanh thu">
                        {vnd(h.doanh_thu)}
                      </td>
                    </tr>
                  )}
                />
              </tbody>
            </table>
          </Cuon>
        )}
      </section>
    </div>
  );
}
function BanHang({ ky }: PKy) {
  const [theo, dat] = useState('ngay');
  const { data: d, loi, cu, url } = useTai<{ dong: DongBan[]; tong: DongTong }>(`/api/bao-cao/ban-hang?${thamSo({ tu: ky[0], den: ky[1], theo })}`);
  const TEN: Record<string, string> = {
    ngay: 'Ngày',
    thang: 'Tháng',
    hang: 'Hàng hóa',
    nhom: 'Nhóm hàng',
    nhan_vien: 'Nhân viên',
    khach: 'Khách hàng',
    kenh: 'Kênh bán',
    chi_nhanh: 'Chi nhánh',
  };
  const thoi = theo === 'ngay' || theo === 'thang';
  const cot: Cot<DongBan>[] = [
    ...(theo === 'hang' ? [{ ten: 'Mã hàng', ve: (r: DongBan) => r.ma }] : []),
    { ten: TEN[theo]!, ve: (r) => (thoi && r.ten ? r.ten.split('-').reverse().join('/') : r.ten) },
    ...(theo === 'hang' || theo === 'nhom' ? [luong('Số lượng', 'so_luong')] : []),
    { ten: 'Hóa đơn', so: true, ve: (r) => r.so_hoa_don, tong: (t) => t.so_hoa_don },
    tien('Tiền bán', 'tien_ban'),
    tien('Tiền trả lại', 'tien_tra'),
    tien('Doanh thu', 'doanh_thu'),
    ...(d && 'gia_von' in d.tong ? [tien('Giá vốn', 'gia_von'), tien('Lợi nhuận', 'loi_nhuan')] : []),
  ];
  const dung = url?.includes(`theo=${theo}`) ? d : undefined;
  return (
    <>
      <div className="khong-in" style={{ maxWidth: 260 }}>
        <O ten="Xem theo">
          <select value={theo} onChange={(e) => dat(e.target.value)}>
            {Object.entries(TEN).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
      </div>
      {dung && thoi && dung.dong.length > 1 && (
        <section className={`khoi ${cu ? 'so-cu' : ''}`}>
          <h2>Doanh thu</h2>
          <CotDung
            ds={
              theo === 'ngay'
                ? lapMoc(
                    dung.dong.map((r) => ({ moc: r.ten, doanh_thu: r.doanh_thu })),
                    ...kyCua(url),
                  )
                : dung.dong.map((r) => ({ nhan: r.ten.split('-').reverse().join('/'), gt: r.doanh_thu }))
            }
          />
        </section>
      )}
      {theo === 'hang' || theo === 'khach' ? (
        // Có thể tới hàng nghìn dòng nên chia trang ở máy chủ.
        <Bang<DongBan>
          key={theo}
          url="/api/bao-cao/ban-hang"
          loc={{ tu: ky[0], den: ky[1], theo }}
          rong="Không có số liệu trong kỳ"
          file={`ban-hang-theo-${theo}`}
          cot={cot}
        />
      ) : (
        <BangTinh cot={cot} d={dung} loi={loi} cu={cu} file={`ban-hang-theo-${theo}`} />
      )}
    </>
  );
}
function Kho({ ky }: PKy) {
  const von = useCo()('gia_von.xem');
  const c = <K extends string>(ten: string, k: K, sl = false): Cot<CoO<K>> => ({
    ...(sl ? luong(ten, k) : tien(ten, k)),
    csv: (r) => Number(r[k]),
  });
  return (
    <Bang<DongKho>
      khoa="ma"
      url="/api/bao-cao/kho"
      loc={{ tu: ky[0], den: ky[1] }}
      file="xuat-nhap-ton"
      rong="Không có số liệu trong kỳ"
      cot={[
        { ten: 'Mã hàng', ve: (r) => r.ma },
        { ten: 'Tên hàng', ve: (r) => r.ten },
        { ten: 'Đơn vị', ve: (r) => r.don_vi },
        c('Tồn đầu', 'dau', true),
        ...(von ? [c('Giá trị đầu', 'gt_dau')] : []),
        c('Nhập', 'nhap', true),
        ...(von ? [c('Giá trị nhập', 'gt_nhap')] : []),
        c('Xuất', 'xuat', true),
        ...(von ? [c('Giá trị xuất', 'gt_xuat')] : []),
        c('Tồn cuối', 'cuoi', true),
        ...(von ? [c('Giá trị cuối', 'gt_cuoi')] : []),
      ]}
    />
  );
}
function CongNo({ ky }: PKy) {
  const [loai, dat] = useState('khach');
  const c = <K extends string>(ten: string, k: K): Cot<CoO<K>> => ({ ...tien(ten, k), csv: (r) => Number(r[k]) });
  return (
    <>
      <div className="khong-in" style={{ maxWidth: 260 }}>
        <O ten="Công nợ của">
          <select value={loai} onChange={(e) => dat(e.target.value)}>
            <option value="khach">Khách hàng</option>
            <option value="ncc">Nhà cung cấp</option>
            <option value="giao_hang">Bên giao hàng</option>
          </select>
        </O>
      </div>
      <Bang<DongCongNo>
        key={loai}
        khoa="ma"
        url="/api/bao-cao/cong-no"
        loc={{ tu: ky[0], den: ky[1], loai }}
        rong="Không có số liệu trong kỳ"
        file={`cong-no-${loai}`}
        cot={[
          { ten: 'Mã', ve: (r) => r.ma },
          { ten: 'Tên', ve: (r) => r.ten },
          c('Nợ đầu kỳ', 'dau'),
          c('Nợ tăng', 'tang'),
          c('Nợ giảm', 'giam'),
          c('Nợ cuối kỳ', 'cuoi'),
        ]}
      />
    </>
  );
}
function TaiChinh({ ky }: PKy) {
  const { data: d, loi, dang, cu } = useTai<SoTaiChinh>(`/api/bao-cao/tai-chinh?${thamSo({ tu: ky[0], den: ky[1] })}`);
  if (loi) return <p className="loi">{loi}</p>;
  if (!d) return <DangTai />;
  const h = (t: string, n: number, dam = false): ReactNode => (
    <tr className={dam ? 'tong' : ''}>
      <td>{t}</td>
      <td className={`so ${n < 0 ? 'am' : ''}`}>{vnd(n)}</td>
    </tr>
  );
  return (
    <section className={`khoi ${cu ? 'so-cu' : ''}`} style={{ maxWidth: 680 }} aria-busy={dang}>
      <Cuon>
        <table>
          <tbody>
            {h('Tiền bán hàng', d.tien_ban)}
            {h('Trừ tiền hàng trả lại', -d.tien_tra)}
            {h('Doanh thu thuần', d.doanh_thu, true)}
            {h('Trừ giá vốn hàng bán', -d.gia_von)}
            {h('Lợi nhuận gộp', d.lai_gop, true)}
            {h('Trừ hàng xuất hủy', -d.xuat_huy)}
            {h('Cộng, trừ chênh lệch kiểm kho', -d.lech_kiem_kho)}
            {!!d.chenh_gia_von && h('Trừ chênh giá vốn do bán lúc kho âm', -d.chenh_gia_von)}
            {h('Trừ chiết khấu cho khách trả nợ', -d.chiet_khau_cho_khach)}
            {h('Cộng chiết khấu nhà cung cấp cho', d.chiet_khau_duoc_huong)}
            {!!d.phi_giao && h('Trừ phí trả bên giao hàng', -d.phi_giao)}
            {h('Trừ chi phí trong sổ quỹ', -d.chi_phi)}
            {h('Cộng thu nhập khác', d.thu_khac)}
            {h('Lợi nhuận', d.loi_nhuan, true)}
          </tbody>
        </table>
      </Cuon>
    </section>
  );
}
