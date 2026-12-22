import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import './app.css';
import { ChevronDown, CircleUserRound, Menu, ShoppingCart } from 'lucide-react';
import { Component, useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import type { Quyen } from '../../shared/quyen.ts';
import { doiChiNhanh, gui, lay, layChiNhanh, LoiApi, type Toi } from './api.ts';
import { xoaNho } from './mat-mang.ts';
import { baoLoi, KhungBao, O, Tich, ToiCtx, useCo, useToi } from './ui.tsx';
import BanHang from './trang/BanHang.tsx';
import BaoCao, { TongQuan } from './trang/BaoCao.tsx';
import { BaoHanh } from './trang/BaoHanh.tsx';
import DoiTac, { NhomKhach, SoQuy } from './trang/DoiTac.tsx';
import { GiaoHang } from './trang/GiaoHang.tsx';
import HangHoa, { BangGia } from './trang/HangHoa.tsx';
import { InTem } from './trang/InTem.tsx';
import { KhuyenMai, Voucher } from './trang/KhuyenMai.tsx';
import { TrangLo } from './trang/Lo.tsx';
import { NhanVien } from './trang/NhanVien.tsx';
import { PhanTich } from './trang/PhanTich.tsx';
import DanhSachPhieu, { LapPhieu, LOAI } from './trang/Phieu.tsx';
import ThietLap, { DoiMatKhau } from './trang/ThietLap.tsx';

const NV: Quyen[] = ['cham_cong.sua', 'luong.xem'];
type Co = 'dung_dat_hang' | 'dung_giao_hang' | 'dung_khuyen_mai' | 'dung_lo' | 'dung_serial' | 'dung_san_xuat' | 'dung_bao_hanh' | 'dung_nhan_vien';
/** Tên, đường dẫn, quyền (có một là được), tính năng phải bật trong Thiết lập. */
type Muc = [string, string, Quyen[], ...Co[]];
const phieu = (l: string, ...bat: Co[]): Muc => [LOAI[l]!.ten, `/phieu/${l}`, LOAI[l]!.quyen, ...bat];
const MENU: [string, Muc[]][] = [
  [
    'Hàng hóa',
    [
      ['Danh sách hàng', '/hang-hoa', ['hang.xem']],
      ['Bảng giá', '/bang-gia', ['gia.sua']],
      ['Lô, hạn dùng, serial', '/lo', ['hang.xem'], 'dung_lo', 'dung_serial'],
      ['In tem mã vạch', '/in-tem', ['hang.xem']],
      phieu('KK'),
      phieu('CH'),
      phieu('XH'),
      phieu('SX', 'dung_san_xuat'),
    ],
  ],
  [
    'Đơn hàng',
    [
      phieu('HD'),
      phieu('DH', 'dung_dat_hang'),
      phieu('TH'),
      ['Giao hàng', '/giao-hang', ['giao_hang.sua'], 'dung_giao_hang'],
      ['Bên giao hàng', '/doi-tac/giao-hang', ['giao_hang.sua'], 'dung_giao_hang'],
      ['Bảo hành, sửa chữa', '/bao-hanh', ['bao_hanh.sua'], 'dung_bao_hanh'],
    ],
  ],
  ['Mua hàng', [phieu('DN'), phieu('PN'), phieu('TN'), ['Nhà cung cấp', '/doi-tac/nha-cung-cap', ['ncc.sua', 'nhap.tao']]]],
  [
    'Khách hàng',
    [
      ['Danh sách khách', '/doi-tac/khach', ['khach.sua', 'khach.no', 'ban.tao']],
      ['Nhóm khách', '/nhom-khach', ['khuyen_mai.sua']],
      ['Khuyến mại', '/khuyen-mai', ['khuyen_mai.sua'], 'dung_khuyen_mai'],
      ['Voucher, coupon', '/voucher', ['khuyen_mai.sua'], 'dung_khuyen_mai'],
    ],
  ],
  ['Sổ quỹ', [['Sổ quỹ', '/so-quy', ['quy.xem']]]],
  [
    'Nhân viên',
    [
      ['Hồ sơ nhân viên', '/nhan-vien/ho-so', NV, 'dung_nhan_vien'],
      ['Lịch làm việc', '/nhan-vien/lich', NV, 'dung_nhan_vien'],
      ['Bảng công tháng', '/nhan-vien/cham-cong', NV, 'dung_nhan_vien'],
      ['Ca làm việc', '/nhan-vien/ca', NV, 'dung_nhan_vien'],
      ['Hoa hồng', '/nhan-vien/hoa-hong', ['luong.xem'], 'dung_nhan_vien'],
      ['Bảng lương', '/nhan-vien/luong', ['luong.xem'], 'dung_nhan_vien'],
    ],
  ],
  [
    'Báo cáo',
    [
      ['Cuối ngày', '/bao-cao/cuoi-ngay', ['bao_cao.xem', 'ban.tao']],
      ['Bán hàng', '/bao-cao/ban-hang', ['bao_cao.xem']],
      ['Xuất nhập tồn', '/bao-cao/kho', ['bao_cao.xem']],
      ['Công nợ', '/bao-cao/cong-no', ['bao_cao.xem']],
      ['Kết quả kinh doanh', '/bao-cao/tai-chinh', ['gia_von.xem']],
      ['Phân tích', '/phan-tich/kinh-doanh', ['gia_von.xem']],
    ],
  ],
  ['Thiết lập', [['Thiết lập', '/thiet-lap', ['thiet_lap.sua']]]],
];

function Khung() {
  const toi = useToi();
  const co = useCo();
  const { pathname } = useLocation();
  const [mo, datMo] = useState<string | null>(null);
  const [ngang, datNgang] = useState(false);
  const [mk, datMk] = useState(false);
  useEffect(() => (datMo(null), datNgang(false)), [pathname]);
  useEffect(() => {
    const f = (e: Event) => (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest('.muc')) && datMo(null);
    addEventListener('pointerdown', f);
    addEventListener('keydown', f);
    return () => (removeEventListener('pointerdown', f), removeEventListener('keydown', f));
  }, []);
  const laDang = (d: string) => pathname === d || pathname.startsWith(d + '/');
  return (
    <>
      <header className="dau">
        <button className="nut-dau mo-menu" aria-label="Mở menu" aria-expanded={ngang} onClick={() => datNgang(!ngang)}>
          <Menu size={20} />
        </button>
        <Link to="/" className="ten">
          Sổ Quầy
        </Link>
        <nav className={`menu-ngang ${ngang ? 'mo' : ''}`} aria-label="Menu chính" style={ngang ? undefined : { gap: 2 }}>
          {MENU.map(([ten, ds]) => {
            const duoc = ds.filter(([, , q, ...bat]) => co(...q) && (!bat.length || bat.some((b) => toi.thiet_lap[b])));
            if (!duoc.length) return null;
            const dang = duoc.some(([, d]) => laDang(d));
            return ds.length === 1 ? (
              <div className="muc" key={ten}>
                <Link to={duoc[0]![1]} className={dang ? 'dang' : ''}>
                  {ten}
                </Link>
              </div>
            ) : (
              <div className="muc" key={ten}>
                <button className={dang ? 'dang' : ''} aria-expanded={mo === ten} onClick={() => datMo(mo === ten ? null : ten)}>
                  {ten}
                  <ChevronDown size={14} />
                </button>
                {mo === ten && (
                  <div className="tha">
                    {duoc.map(([t, d]) => (
                      <Link key={d} to={d} aria-current={laDang(d) ? 'page' : undefined} onClick={() => (datMo(null), datNgang(false))}>
                        {t}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <span className="day" />
        {toi.chi_nhanh.length > 1 && (
          <select aria-label="Chi nhánh đang làm" value={layChiNhanh()} onChange={(e) => (doiChiNhanh(e.target.value), location.reload())}>
            {toi.chi_nhanh.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ten}
              </option>
            ))}
          </select>
        )}
        <div className="muc">
          <button aria-label={`Tài khoản ${toi.ten}`} aria-expanded={mo === 'tk'} onClick={() => datMo(mo === 'tk' ? null : 'tk')}>
            <CircleUserRound size={20} />
          </button>
          {mo === 'tk' && (
            <div className="tha phai">
              <p style={{ padding: '6px 10px', margin: 0 }}>
                <b>{toi.ten}</b>
              </p>
              <button onClick={() => (datMo(null), datMk(true))}>Đổi mật khẩu</button>
              <button
                onClick={() =>
                  void gui('/api/dang-xuat')
                    .then(xoaNho)
                    .then(() => location.assign('/dang-nhap'), baoLoi)
                }
              >
                Đăng xuất
              </button>
            </div>
          )}
        </div>
        {co('ban.tao') && (
          <Link
            to="/ban-hang"
            className="nut"
            aria-label="Bán hàng"
            style={{ background: 'var(--pay)', borderColor: 'var(--pay)', color: 'var(--on-pay)' }}
          >
            <ShoppingCart size={16} />
            <span className="chu">Bán hàng</span>
          </Link>
        )}
      </header>
      <Outlet />
      {mk && <DoiMatKhau dong={() => datMk(false)} />}
    </>
  );
}

function DangNhap({ xong }: { xong: () => Promise<void> }) {
  const di = useNavigate();
  const [ten, datTen] = useState('');
  const [mk, datMk] = useState('');
  const [nho, datNho] = useState(false);
  const [loi, datLoi] = useState('');
  const [dang, datDang] = useState(false);
  const gui1 = async (e: FormEvent, dich: string) => {
    e.preventDefault();
    datDang(true);
    datLoi('');
    try {
      await gui('/api/dang-nhap', { ten_dang_nhap: ten, mat_khau: mk, duy_tri: nho });
      await xong();
      di(dich, { replace: true });
    } catch (x) {
      datLoi((x as Error).message);
    } finally {
      datDang(false);
    }
  };
  return (
    <div className="dn">
      <div className="trai">
        <span>Sổ Quầy</span>
        <b>Bán nhanh, sổ sách khớp từng đồng.</b>
        <p>Bán hàng, kho, công nợ và sổ quỹ của cửa hàng.</p>
      </div>
      <form onSubmit={(e) => void gui1(e, '/')}>
        <h1>Đăng nhập</h1>
        <O ten="Tên đăng nhập">
          <input autoFocus autoComplete="username" autoCapitalize="none" value={ten} onChange={(e) => datTen(e.target.value)} required />
        </O>
        <O ten="Mật khẩu">
          <input type="password" autoComplete="current-password" value={mk} onChange={(e) => datMk(e.target.value)} required />
        </O>
        <Tich ten="Giữ đăng nhập 30 ngày trên máy này" co={nho} doi={datNho} />
        {loi && (
          <p className="loi" role="alert">
            {loi}
          </p>
        )}
        <button className="nut chinh" style={{ minHeight: 46 }} disabled={dang}>
          Vào quản lý
        </button>
        <button type="button" className="nut tra" disabled={dang || !ten || !mk} onClick={(e) => void gui1(e, '/ban-hang')}>
          Vào bán hàng
        </button>
      </form>
    </div>
  );
}

const CanQuyen = ({ q, children }: { q: Quyen[]; children: ReactNode }) =>
  useCo()(...q) ? (
    children
  ) : (
    <main className="trang">
      <p className="loi">Bạn không có quyền xem trang này. Hãy nhờ chủ cửa hàng cấp quyền.</p>
    </main>
  );

function App() {
  const [toi, datToi] = useState<Toi | null | undefined>(undefined);
  const [loi, datLoi] = useState('');
  const nap = useCallback(async () => {
    try {
      let t: Toi;
      try {
        t = await lay<Toi>('/api/toi');
      } catch (e) {
        // Chi nhánh nhớ trên máy không còn được gán: bỏ đi rồi hỏi lại.
        if (!(e instanceof LoiApi) || e.ma !== 403 || !layChiNhanh()) throw e;
        doiChiNhanh('');
        t = await lay<Toi>('/api/toi');
      }
      if (!t.chi_nhanh.some((c) => c.id === layChiNhanh())) doiChiNhanh(t.chi_nhanh[0]?.id ?? '');
      datLoi('');
      datToi(t);
    } catch (e) {
      if (e instanceof LoiApi && e.ma === 401) datToi(null);
      else datLoi((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void nap();
    const f = () => datToi(null);
    addEventListener('het-phien', f);
    return () => removeEventListener('het-phien', f);
  }, [nap]);
  if (loi)
    return (
      <main className="trang">
        <p className="loi">{loi}</p>
        <div>
          <button className="nut" onClick={() => void nap()}>
            Thử lại
          </button>
        </div>
      </main>
    );
  if (toi === undefined) return <p className="trong-rong">Đang mở</p>;
  if (toi === null) return <DangNhap xong={nap} />;
  return (
    <ToiCtx.Provider value={{ toi, lai: nap }}>
      <Routes>
        <Route
          path="/ban-hang"
          element={
            <CanQuyen q={['ban.tao']}>
              <BanHang key={layChiNhanh()} />
            </CanQuyen>
          }
        />
        <Route element={<Khung />}>
          <Route index element={<TongQuan />} />
          <Route
            path="hang-hoa"
            element={
              <CanQuyen q={['hang.xem']}>
                <HangHoa />
              </CanQuyen>
            }
          />
          <Route
            path="bang-gia"
            element={
              <CanQuyen q={['gia.sua']}>
                <BangGia />
              </CanQuyen>
            }
          />
          <Route
            path="in-tem"
            element={
              <CanQuyen q={['hang.xem']}>
                <InTem />
              </CanQuyen>
            }
          />
          <Route
            path="khuyen-mai"
            element={
              <CanQuyen q={['khuyen_mai.sua']}>
                <KhuyenMai />
              </CanQuyen>
            }
          />
          <Route
            path="voucher"
            element={
              <CanQuyen q={['khuyen_mai.sua']}>
                <Voucher />
              </CanQuyen>
            }
          />
          <Route
            path="nhom-khach"
            element={
              <CanQuyen q={['khuyen_mai.sua']}>
                <NhomKhach />
              </CanQuyen>
            }
          />
          <Route
            path="lo"
            element={
              <CanQuyen q={['hang.xem']}>
                <TrangLo />
              </CanQuyen>
            }
          />
          <Route
            path="giao-hang"
            element={
              <CanQuyen q={['giao_hang.sua']}>
                <GiaoHang />
              </CanQuyen>
            }
          />
          <Route
            path="bao-hanh/:tab?"
            element={
              <CanQuyen q={['bao_hanh.sua']}>
                <BaoHanh />
              </CanQuyen>
            }
          />
          <Route
            path="phan-tich/:ten"
            element={
              <CanQuyen q={['gia_von.xem']}>
                <PhanTich />
              </CanQuyen>
            }
          />
          <Route
            path="nhan-vien/:tab"
            element={
              <CanQuyen q={NV}>
                <NhanVien />
              </CanQuyen>
            }
          />
          <Route path="phieu/:loai" element={<DanhSachPhieu />} />
          <Route path="phieu/:loai/lap" element={<LapPhieu />} />
          <Route path="doi-tac/:loai" element={<DoiTac />} />
          <Route
            path="so-quy"
            element={
              <CanQuyen q={['quy.xem']}>
                <SoQuy />
              </CanQuyen>
            }
          />
          <Route path="bao-cao/:ten" element={<BaoCao />} />
          <Route
            path="thiet-lap/:tab?"
            element={
              <CanQuyen q={['thiet_lap.sua']}>
                <ThietLap />
              </CanQuyen>
            }
          />
          <Route path="dang-nhap" element={<Navigate to="/" replace />} />
          <Route
            path="*"
            element={
              <main className="trang">
                <p className="loi">Không có trang này.</p>
              </main>
            }
          />
        </Route>
      </Routes>
    </ToiCtx.Provider>
  );
}

/** Một trang bị lỗi thì báo rõ và cho đường ra, không để màn hình trắng. */
class ChanLoi extends Component<{ children: ReactNode }, { loi: boolean }> {
  override state = { loi: false };
  static getDerivedStateFromError() {
    return { loi: true };
  }
  override render() {
    if (!this.state.loi) return this.props.children;
    return (
      <main style={{ maxWidth: 520, margin: '12vh auto', padding: 16 }}>
        <h1>Trang này vừa gặp lỗi</h1>
        <p>Hóa đơn đã ghi và hàng đang bán dở vẫn được giữ. Bấm Tải lại để làm tiếp.</p>
        <div className="hang-nut">
          <button className="nut chinh" onClick={() => location.reload()}>
            Tải lại
          </button>
          <a className="nut" href="/">
            Về trang quản lý
          </a>
        </div>
      </main>
    );
  }
}

createRoot(document.getElementById('goc')!).render(
  <ChanLoi>
    <BrowserRouter>
      <App />
      <KhungBao />
    </BrowserRouter>
  </ChanLoi>,
);
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');
