import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import './app.css';
import './nhan-vien.css';
import './them.css';
import { ChevronDown, CircleUserRound, Menu, ShoppingCart } from 'lucide-react';
import { Component, type ComponentType, lazy, type ReactNode, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import type { Quyen } from '../../shared/quyen.ts';
import { datNguoiLam, doiChiNhanh, gui, LoiApi, lay, layChiNhanh, mayChuSaiGio, type Toi, useTai } from './api.ts';
import { dangXuat, sangChiNhanh } from './giu-trang.tsx';
import './nut-mo.ts';
import BanHang from './trang/BanHang.tsx';
import { CauCoMa } from './trang/CauCoMa.tsx';
import { LOAI } from './trang/ChiTietPhieu.tsx';
import { DangNhap } from './trang/DangNhap.tsx';
import { KhungNoi } from './trang/KhungNoi.tsx';
import { MaMayMoi } from './trang/May.tsx';
import { BatBuocHaiBuoc, TaiKhoanCuaToi } from './trang/TaiKhoan.tsx';
import { KhungBao, ToiCtx, useCo, useToi, VeCauCtx } from './ui.tsx';

// Màn bán hàng nằm trong gói đầu để mất mạng vẫn mở được; các màn còn lại chỉ tải khi mở.
const tre = <M, K extends keyof M>(nap: () => Promise<M>, ten: K) => lazy(async () => ({ default: (await nap())[ten] as ComponentType }));
const BaoCao = tre(() => import('./trang/BaoCao.tsx'), 'default');
const TongQuan = tre(() => import('./trang/BaoCao.tsx'), 'TongQuan');
const BaoHanh = tre(() => import('./trang/BaoHanh.tsx'), 'BaoHanh');
const DoiTac = tre(() => import('./trang/DoiTac.tsx'), 'default');
const NhomKhach = tre(() => import('./trang/NhomKhach.tsx'), 'NhomKhach');
const SoQuy = tre(() => import('./trang/SoQuy.tsx'), 'SoQuy');
const KetCa = tre(() => import('./trang/KetCa.tsx'), 'KetCa');
const MuaDichVu = tre(() => import('./trang/MuaDichVu.tsx'), 'MuaDichVu');
const GiaoHang = tre(() => import('./trang/GiaoHang.tsx'), 'GiaoHang');
const HangHoa = tre(() => import('./trang/HangHoa.tsx'), 'default');
const BangGia = tre(() => import('./trang/BangGia.tsx'), 'BangGia');
const InTem = tre(() => import('./trang/InTem.tsx'), 'InTem');
const KhuyenMai = tre(() => import('./trang/KhuyenMai.tsx'), 'KhuyenMai');
const Voucher = tre(() => import('./trang/Voucher.tsx'), 'Voucher');
const NhanVien = tre(() => import('./trang/NhanVien.tsx'), 'NhanVien');
const PhanTich = tre(() => import('./trang/PhanTich.tsx'), 'PhanTich');
const DanhSachPhieu = tre(() => import('./trang/Phieu.tsx'), 'default');
const LapPhieu = tre(() => import('./trang/LapPhieu.tsx'), 'LapPhieu');
const ThietLap = tre(() => import('./trang/ThietLap.tsx'), 'default');
const TienChuyenKhoan = tre(() => import('./trang/TienChuyenKhoan.tsx'), 'TienChuyenKhoan');
const TrangLo = tre(() => import('./trang/TrangLo.tsx'), 'TrangLo');
// Máy chủ vừa lên bản mới mà trang đang mở là bản cũ: tải lại một lần để lấy mã mới.
addEventListener('vite:preloadError', (e) => {
  if (Date.now() - Number(sessionStorage.getItem('sq.tai_lai') ?? 0) < 60_000) return;
  e.preventDefault();
  sessionStorage.setItem('sq.tai_lai', String(Date.now()));
  location.reload();
});

const NV: Quyen[] = ['cham_cong.sua', 'luong.xem'];
type Co =
  | 'dung_dat_hang'
  | 'dung_giao_hang'
  | 'dung_khuyen_mai'
  | 'dung_lo'
  | 'dung_serial'
  | 'dung_san_xuat'
  | 'dung_bao_hanh'
  | 'dung_nhan_vien'
  | 'dung_thue';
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
      phieu('XN'),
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
  [
    'Mua hàng',
    [
      phieu('DN'),
      phieu('PN'),
      phieu('TN'),
      ['Mua dịch vụ', '/mua-dich-vu', LOAI.DV!.quyen],
      ['Nhà cung cấp', '/doi-tac/nha-cung-cap', ['ncc.sua', 'nhap.tao']],
    ],
  ],
  [
    'Khách hàng',
    [
      ['Danh sách khách', '/doi-tac/khach', ['khach.sua', 'khach.no', 'ban.tao']],
      ['Nhóm khách', '/nhom-khach', ['khuyen_mai.sua']],
      ['Khuyến mại', '/khuyen-mai', ['khuyen_mai.sua'], 'dung_khuyen_mai'],
      ['Voucher, coupon', '/voucher', ['khuyen_mai.sua'], 'dung_khuyen_mai'],
    ],
  ],
  [
    'Sổ quỹ',
    [
      ['Sổ quỹ', '/so-quy', ['quy.xem']],
      ['Kết ca', '/ket-ca', ['bao_cao.xem']],
    ],
  ],
  ['Chuyển khoản', [['Tiền chuyển khoản', '/tien-chuyen-khoan', ['quy.xem']]]],
  [
    'Nhân viên',
    [
      ['Hồ sơ nhân viên', '/nhan-vien/ho-so', NV, 'dung_nhan_vien'],
      ['Lịch làm việc', '/nhan-vien/lich', NV, 'dung_nhan_vien'],
      ['Bảng công tháng', '/nhan-vien/cham-cong', NV, 'dung_nhan_vien'],
      ['Ca làm việc', '/nhan-vien/ca', NV, 'dung_nhan_vien'],
      ['Hoa hồng', '/nhan-vien/hoa-hong', ['luong.xem'], 'dung_nhan_vien'],
      ['Mẫu lương', '/nhan-vien/mau-luong', ['luong.xem'], 'dung_nhan_vien'],
      ['Bảng lương', '/nhan-vien/luong', ['luong.xem'], 'dung_nhan_vien'],
    ],
  ],
  [
    'Báo cáo',
    [
      ['Cuối ngày', '/bao-cao/cuoi-ngay', ['bao_cao.xem', 'ban.tao']],
      ['Bán hàng', '/bao-cao/ban-hang', ['bao_cao.xem']],
      ['Đặt hàng', '/bao-cao/dat-hang', ['bao_cao.xem'], 'dung_dat_hang'],
      ['Hàng hóa', '/bao-cao/hang-hoa', ['bao_cao.xem']],
      ['Xuất nhập tồn', '/bao-cao/kho', ['bao_cao.xem']],
      ['Khách hàng', '/bao-cao/khach', ['bao_cao.xem']],
      ['Nhà cung cấp', '/bao-cao/nha-cung-cap', ['gia_von.xem']],
      ['Nhân viên', '/bao-cao/nhan-vien', ['bao_cao.xem']],
      ['Công nợ', '/bao-cao/cong-no', ['bao_cao.xem']],
      ['Kết quả kinh doanh', '/bao-cao/tai-chinh', ['gia_von.xem']],
      ['Thuế', '/bao-cao/thue', ['bao_cao.xem'], 'dung_thue'],
      ['Đối soát sổ sách', '/bao-cao/doi-soat', ['gia_von.xem']],
      ['Phân tích', '/phan-tich/kinh-doanh', ['gia_von.xem']],
    ],
  ],
  ['Thiết lập', [['Thiết lập', '/thiet-lap', ['thiet_lap.sua']]]],
];

/** Dải báo hóa đơn chuyển khoản chưa thấy tiền. Tự xem lại mỗi hai phút khi trang đang mở trước mặt. Cửa hàng không dùng phần này thì đổi trang không hỏi máy chủ nữa. */
function BaoTienVe() {
  const { pathname } = useLocation();
  const { data, lai } = useTai<{ bat: boolean; canh_bao: number; mat_tin: boolean }>('/api/tien-ve/dem');
  const bat = data?.bat;
  // biome-ignore lint/correctness/useExhaustiveDependencies: đổi trang thì xem lại, pathname là cớ chạy chứ không dùng bên trong
  useEffect(() => void (bat && lai()), [pathname]);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && lai(), 120_000);
    addEventListener('tien-ve', lai);
    return () => (clearInterval(t), removeEventListener('tien-ve', lai));
  }, [lai]);
  if (!data) return null;
  return (
    <>
      {data.canh_bao > 0 && (
        <p className="dai-bao" role="status">
          Có {data.canh_bao} khoản chuyển khoản chưa thấy tiền về. <Link to="/tien-chuyen-khoan">Xem ngay</Link>
        </p>
      )}
      {data.mat_tin && (
        <p className="dai-bao" role="status">
          App không nhận được tin ngân hàng từ máy chủ. <Link to="/tien-chuyen-khoan/tien-ve">Xem cách xử lý</Link>
        </p>
      )}
    </>
  );
}

function Khung() {
  const toi = useToi();
  const co = useCo();
  const { pathname } = useLocation();
  const [mo, datMo] = useState<string | null>(null);
  const [ngang, datNgang] = useState(false);
  const [mk, datMk] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: đổi trang thì đóng menu, pathname là cớ chạy chứ không dùng bên trong
  useEffect(() => (datMo(null), datNgang(false)), [pathname]);
  useEffect(() => {
    const f = (e: Event) => (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest('.muc')) && datMo(null);
    addEventListener('pointerdown', f);
    addEventListener('keydown', f);
    return () => (removeEventListener('pointerdown', f), removeEventListener('keydown', f));
  }, []);
  const laDang = (d: string) => pathname === d || pathname.startsWith(`${d}/`);
  return (
    <>
      <header className="dau">
        <button type="button" className="nut-dau mo-menu" aria-label="Mở menu" aria-expanded={ngang} onClick={() => datNgang(!ngang)}>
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
                <button type="button" className={dang ? 'dang' : ''} aria-expanded={mo === ten} onClick={() => datMo(mo === ten ? null : ten)}>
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
          <select aria-label="Chi nhánh đang làm" value={layChiNhanh()} onChange={(e) => sangChiNhanh(e.target.value)}>
            {toi.chi_nhanh.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ten}
              </option>
            ))}
          </select>
        )}
        <div className="muc">
          <button type="button" aria-label={`Tài khoản ${toi.ten}`} aria-expanded={mo === 'tk'} onClick={() => datMo(mo === 'tk' ? null : 'tk')}>
            <CircleUserRound size={20} />
          </button>
          {mo === 'tk' && (
            <div className="tha phai">
              <p style={{ padding: '6px 10px', margin: 0 }}>
                <b>{toi.ten}</b>
              </p>
              <button type="button" onClick={() => (datMo(null), datMk(true))}>
                Tài khoản của tôi
              </button>
              <button type="button" onClick={() => dangXuat(toi.id)}>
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
      {toi.vai_tro === 'chu' && toi.bao_an_ninh > 0 && (
        <p className="dai-bao" role="status">
          Có {toi.bao_an_ninh} báo động an ninh chưa xem. <Link to="/thiet-lap/an-ninh">Xem ngay</Link>
        </p>
      )}
      {co('quy.xem') && <BaoTienVe />}
      {toi.chay_thu && <p className="dai-bao thu">Bản chạy thử, dữ liệu mẫu. Đừng ghi sổ thật ở đây.</p>}
      {toi.che_do_thu === 'nha' && <p className="dai-bao thu">Chế độ thử: không hỏi mã 6 số, chỉ mở trong mạng nhà. Tắt trước ngày bán thật.</p>}
      {toi.che_do_thu === 'mo' && (
        <p className="dai-bao thu">
          Chế độ thử, đang mở cho cả internet: người lạ cũng có thể vào. Đừng nhập thông tin khách thật. Tắt trước ngày bán thật.
        </p>
      )}
      <ChanLoi duong={pathname}>
        <Suspense fallback={<p className="trong-rong">Đang mở</p>}>
          <Outlet />
        </Suspense>
      </ChanLoi>
      {mk && <TaiKhoanCuaToi dong={() => datMk(false)} />}
    </>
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

const veCau = (cau: string) => <CauCoMa cau={cau} />;
const chiChu = (cau: string) => cau;

function App() {
  const [toi, datToi] = useState<Toi | null | undefined>(undefined);
  const [loi, datLoi] = useState('');
  const [het, datHet] = useState(false);
  /** `giu`: đang có việc làm dở. Hỏi hỏng thì báo ở màn đăng nhập, không thay cả màn bằng câu báo lỗi. */
  const nap = useCallback(async (giu = false) => {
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
      datNguoiLam(t.id);
      datToi(t);
      return t;
    } catch (e) {
      if (giu) throw e;
      if (e instanceof LoiApi && e.ma === 401) datToi(null);
      else datLoi((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void nap();
    // Hết hạn đăng nhập giữa chừng thì che màn lại chứ không gỡ ra: phiếu đang lập dở còn nguyên, chính người đó vào lại là làm tiếp.
    const het = () => datHet(true);
    const bo = () => datToi(null);
    addEventListener('het-phien', het);
    addEventListener('bo-may', bo);
    return () => {
      removeEventListener('het-phien', het);
      removeEventListener('bo-may', bo);
    };
  }, [nap]);
  const lai = useCallback(async () => void (await nap()), [nap]);
  const vaoLai = async () => {
    const t = await nap(!!toi);
    datHet(false);
    window.dispatchEvent(new Event('vao-lai'));
    return t;
  };
  const vao = !!toi && !toi.can_ma2 && !loi;
  return (
    <ToiCtx.Provider value={toi ? { toi, lai } : null!}>
      <VeCauCtx.Provider value={vao ? veCau : chiChu}>
        <BaoGio />
        {loi ? (
          <main className="trang">
            <p className="loi">{loi}</p>
            <div>
              <button type="button" className="nut" onClick={() => void nap()}>
                Thử lại
              </button>
            </div>
          </main>
        ) : toi === undefined ? (
          <p className="trong-rong">Đang mở</p>
        ) : toi === null ? (
          <DangNhap xong={vaoLai} />
        ) : toi.can_ma2 ? (
          <BatBuocHaiBuoc />
        ) : (
          <TrongApp key={`${toi.id} ${layChiNhanh()}`} />
        )}
        {het && toi && !loi && (
          <LopDangNhap>
            <DangNhap xong={vaoLai} dangLam={toi.id} />
          </LopDangNhap>
        )}
        <KhungBao />
      </VeCauCtx.Provider>
    </ToiCtx.Provider>
  );
}

const ngheGio = (f: () => void) => {
  addEventListener('gio', f);
  return () => removeEventListener('gio', f);
};
/** Máy chủ sai giờ thì nhìn màn nào cũng tưởng bình thường, mà phiếu mang ngày sai. Hiện cả ở màn đăng nhập, vì mã 6 số lúc đó cũng không khớp. */
function BaoGio() {
  const sai = useSyncExternalStore(ngheGio, mayChuSaiGio);
  if (!sai) return null;
  const phut = Math.round(Math.abs(sai) / 60_000);
  const [nam, ngay, gio] = [Math.floor(phut / 525_960), Math.floor(phut / 1440), Math.floor(phut / 60) % 24];
  const lau = [ngay && `${ngay} ngày`, gio && `${gio} giờ`, !ngay && phut % 60 && `${phut % 60} phút`].filter(Boolean).join(' ');
  return (
    <p className="dai-bao" role="alert">
      Đồng hồ máy chủ đang {sai < 0 ? 'chậm' : 'nhanh'} {nam ? `hơn ${nam} năm` : lau}, nên phiếu ghi sai ngày giờ và mã 6 số không khớp. Hãy chỉnh
      lại giờ trên máy chủ{phut >= 60 && ' rồi mới lập phiếu'}.
    </p>
  );
}

/** Màn đăng nhập phủ kín lên việc đang làm dở. Phải là hộp thoại: hộp khác đang mở bên dưới thì chỉ hộp mở sau mới nhận được phím và cú bấm. */
function LopDangNhap({ children }: { children: ReactNode }) {
  const r = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = r.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={r}
      className="lop-dn"
      aria-label="Đăng nhập lại"
      onKeyDown={(e) => e.key === 'Escape' && e.preventDefault()}
      onCancel={(e) => e.preventDefault()}
      onClose={() => r.current?.showModal()}
    >
      {children}
    </dialog>
  );
}

/** Các màn hình sau khi đã đăng nhập. */
function TrongApp() {
  return (
    <>
      {useToi().vai_tro === 'chu' && <MaMayMoi />}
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
          <Route
            path="mua-dich-vu"
            element={
              <CanQuyen q={LOAI.DV!.quyen}>
                <MuaDichVu />
              </CanQuyen>
            }
          />
          <Route path="phieu/DV" element={<Navigate to="/mua-dich-vu" replace />} />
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
          <Route
            path="ket-ca"
            element={
              <CanQuyen q={['bao_cao.xem', 'ban.tao']}>
                <KetCa />
              </CanQuyen>
            }
          />
          <Route
            path="tien-chuyen-khoan/:tab?"
            element={
              <CanQuyen q={['quy.xem']}>
                <TienChuyenKhoan />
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
      <KhungNoi />
    </>
  );
}

/** Một trang bị lỗi thì báo rõ và cho đường ra, không để màn hình trắng. Có `duong` thì sang trang khác là dùng lại được. */
class ChanLoi extends Component<{ children: ReactNode; duong?: string }, { loi: boolean }> {
  override state = { loi: false };
  static getDerivedStateFromError() {
    return { loi: true };
  }
  /** Gửi về máy chủ để biết lỗi gì, ở màn nào. Không gửi phần sau dấu hỏi của đường dẫn vì có thể có tên khách. */
  override componentDidCatch(e: unknown) {
    const x = e instanceof Error ? e : new Error(String(e));
    const vet = (x.stack ?? '').slice(0, 1500);
    void gui('/api/loi-man', { man: location.pathname.slice(0, 200), loi: x.message.slice(0, 500), vet }).catch(() => undefined);
  }
  override componentDidUpdate(truoc: { duong?: string }) {
    if (this.state.loi && truoc.duong !== this.props.duong) this.setState({ loi: false });
  }
  override render() {
    if (!this.state.loi) return this.props.children;
    return (
      <main style={{ maxWidth: 520, margin: '12vh auto', padding: 16 }}>
        <h1>Trang này vừa gặp lỗi</h1>
        <p>Hóa đơn đã ghi và hàng đang bán dở vẫn được giữ. Bấm Tải lại để làm tiếp.</p>
        <div className="hang-nut">
          <button type="button" className="nut chinh" onClick={() => location.reload()}>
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
    </BrowserRouter>
  </ChanLoi>,
);
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');
