import { Printer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { SoBanKy } from '../../../shared/kieu.ts';
import { gio, KY, soLe, thamSo, useTai, vnd } from '../api.ts';
import { ChonKy, Tab, useCo, useToi } from '../ui.tsx';
import { BanHang } from './bao-cao/BanHang.tsx';
import { CuoiNgay } from './bao-cao/CuoiNgay.tsx';
import { CotDung, kyCua, lapMoc, type Moc, type PKy } from './bao-cao/chung.tsx';
import { DatHang } from './bao-cao/DatHang.tsx';
import { TheoKhach, TheoNcc, TheoNhanVien } from './bao-cao/DoiTac.tsx';
import { HangHoa } from './bao-cao/HangHoa.tsx';
import { CongNo, Kho } from './bao-cao/KhoCongNo.tsx';
import { TaiChinh } from './bao-cao/TaiChinh.tsx';
import { BaoCaoThue, DoiSoat } from './Thue.tsx';

interface SoTongQuan {
  nay: SoBanKy;
  truoc: SoBanKy;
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
  ['dat-hang', 'Đặt hàng'],
  ['hang-hoa', 'Hàng hóa'],
  ['kho', 'Xuất nhập tồn'],
  ['khach', 'Khách hàng'],
  ['nha-cung-cap', 'Nhà cung cấp'],
  ['nhan-vien', 'Nhân viên'],
  ['cong-no', 'Công nợ'],
  ['tai-chinh', 'Kết quả kinh doanh'],
  ['thue', 'Thuế bán ra'],
  ['doi-soat', 'Đối soát sổ sách'],
];
const MAN: Record<string, React.ComponentType<PKy>> = {
  'cuoi-ngay': CuoiNgay,
  'ban-hang': BanHang,
  'dat-hang': DatHang,
  'hang-hoa': HangHoa,
  kho: Kho,
  khach: TheoKhach,
  'nha-cung-cap': TheoNcc,
  'nhan-vien': TheoNhanVien,
  'cong-no': CongNo,
  'tai-chinh': TaiChinh,
  thue: BaoCaoThue,
  'doi-soat': DoiSoat,
};
const ngayVn = (n: string) => n.split('-').reverse().join('/');
const TU_CHON_KY = ['thue', 'doi-soat'];
export default function BaoCao() {
  const ten = useParams().ten ?? 'cuoi-ngay';
  const co = useCo();
  const toi = useToi();
  const di = useNavigate();
  const Man = Object.hasOwn(MAN, ten) ? MAN[ten] : undefined;
  const ds = TRANG.filter(
    ([k]) =>
      k === 'cuoi-ngay' ||
      (co('bao_cao.xem') &&
        (!['tai-chinh', 'doi-soat'].includes(k) || co('gia_von.xem')) &&
        (k !== 'nha-cung-cap' || co('gia_von.xem', 'nhap.tao')) &&
        (k !== 'dat-hang' || toi.thiet_lap.dung_dat_hang) &&
        (k !== 'thue' || toi.thiet_lap.dung_thue)),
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
      {du && !TU_CHON_KY.includes(ten) && (
        <p className="chi-in">
          {ngayVn(ky[0])} đến {ngayVn(ky[1])}
        </p>
      )}
      {!du ? <p className="mo">Chọn đủ ngày bắt đầu và ngày kết thúc.</p> : Man ? <Man ky={ky} /> : <p className="loi">Không có báo cáo này.</p>}
    </main>
  );
}
