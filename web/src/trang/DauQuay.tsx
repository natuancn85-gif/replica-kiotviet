// Thanh trên của màn hình bán: các hóa đơn đang mở, tình trạng mạng, chi nhánh, menu; và hai hộp mở từ đó.
import {
  ArrowLeftRight,
  Banknote,
  ClipboardList,
  FileSpreadsheet,
  Keyboard,
  LogOut,
  Menu,
  NotebookPen,
  PackagePlus,
  Plus,
  ReceiptText,
  Settings2,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';
import type { MaTen } from '../../../shared/kieu.ts';
import { gio, layChiNhanh, vnd } from '../api.ts';
import { dangXuat, sangChiNhanh } from '../giu-trang.tsx';
import { boCho, type Cho, type ChoDuyet, choTheoCN, demCho } from '../mat-mang.ts';
import { CauMay, Hop, useCo, useLenh, useToi, viSaoMo } from '../ui.tsx';
import { ChoDuyetGui } from './BanThem.tsx';
import type { HoaDon } from './gio-hang.ts';

export const tenTab = (x: HoaDon) => (x.thayCho ? `Sửa ${x.thayCho.ma}` : x.don ? `Giao ${x.don.ma}` : x.doi ? `Đổi ${x.doi.ma}` : `Hóa đơn ${x.so}`);

/** Các hộp mở được từ menu của quầy. */
export type ViecMenu = 'doi' | 'ca' | 'phim' | 'excel' | 'nhanh' | 'phieu_thu';

export function DauQuay({
  tim,
  ds,
  dang,
  dangGhi,
  chon,
  dong,
  them,
  mang,
  cho,
  duyet,
  mo,
}: {
  tim: ReactNode;
  ds: HoaDon[];
  dang: string;
  /** Hóa đơn đang gửi lên máy chủ thì chưa đóng được. */
  dangGhi: string;
  chon: (khoa: string) => void;
  dong: (x: HoaDon) => void;
  them: () => void;
  mang: boolean;
  /** Số hóa đơn chờ gửi và chờ duyệt. */
  cho: number;
  duyet: number;
  mo: (v: ViecMenu | 'cho') => void;
}) {
  const toi = useToi();
  const co = useCo();
  // Hóa đơn chờ gửi chỉ gửi được khi đang đứng ở đúng chi nhánh đã bán, nên phải nhắc cả phần của chi nhánh khác.
  const noiKhac = demCho(toi.id, layChiNhanh());
  const [menu, datMenu] = useState(false);
  const nut = (v: ViecMenu, Hinh: typeof Menu, ten: string) => (
    <button type="button" onClick={() => mo(v)}>
      <Hinh size={16} />
      {ten}
    </button>
  );
  return (
    <header className="dau">
      {tim}
      <div className="tab-hd" role="group" aria-label="Hóa đơn đang mở">
        {ds.map((x) => (
          <div key={x.khoa} className={x.khoa === dang ? 'dang' : ''}>
            <button type="button" aria-pressed={x.khoa === dang} onClick={() => chon(x.khoa)}>
              {tenTab(x)}
            </button>
            <button type="button" aria-label={`Đóng hóa đơn ${x.so}`} disabled={x.khoa === dangGhi} onClick={() => dong(x)}>
              <X size={14} />
            </button>
          </div>
        ))}
        <button type="button" onClick={them} aria-label="Hóa đơn mới (F1)" title="Hóa đơn mới (F1)">
          <Plus size={18} />
        </button>
      </div>
      <span className="day" />
      {(!mang || cho + duyet + noiKhac > 0) && (
        <button type="button" className="nut" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }} onClick={() => mo('cho')}>
          <WifiOff size={16} />
          {mang ? '' : 'Mất mạng. '}
          {cho > 0 && `${cho} chờ gửi`}
          {duyet > 0 && ` ${duyet} chờ duyệt`}
          {noiKhac > 0 && ` ${noiKhac} chờ gửi ở chi nhánh khác`}
        </button>
      )}
      {toi.chi_nhanh.length > 1 && (
        <select aria-label="Chi nhánh" value={layChiNhanh()} onChange={(e) => sangChiNhanh(e.target.value)}>
          {toi.chi_nhanh.map((c) => (
            <option key={c.id} value={c.id}>
              {c.ten}
            </option>
          ))}
        </select>
      )}
      <div className="muc">
        <button type="button" onClick={() => datMenu(!menu)} aria-expanded={menu} aria-label="Mở menu">
          <Menu size={20} />
        </button>
        {menu && (
          // biome-ignore lint/a11y/noStaticElementInteractions: khung chỉ bắt sự kiện nổi lên từ nút, đường dẫn bên trong; các nút đó đều dùng được bằng bàn phím
          // biome-ignore lint/a11y/useKeyWithClickEvents: như dòng trên
          <div className="tha phai" onClick={() => datMenu(false)}>
            <Link to="/">
              <Settings2 size={16} />
              Trang quản lý
            </Link>
            <Link to="/bao-cao/cuoi-ngay">
              <Banknote size={16} />
              Báo cáo cuối ngày
            </Link>
            <Link to="/phieu/DH">
              <ClipboardList size={16} />
              Đơn đặt hàng
            </Link>
            {co('tra_hang.tao') && nut('doi', ArrowLeftRight, 'Đổi hàng')}
            <Link to="/phieu/TH">
              <NotebookPen size={16} />
              Trả hàng
            </Link>
            {nut('excel', FileSpreadsheet, 'Đưa hàng vào từ Excel')}
            {co('hang.sua') && nut('nhanh', PackagePlus, 'Thêm hàng mới')}
            {co('quy.lap') && nut('phieu_thu', ReceiptText, 'Lập phiếu thu')}
            {nut('ca', Wallet, 'Ca làm việc')}
            {nut('phim', Keyboard, 'Phím tắt')}
            <button type="button" onClick={() => dangXuat(toi.id)}>
              <LogOut size={16} />
              Đăng xuất
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

const PHIM = [
  ['F1', 'Hóa đơn mới'],
  ['F2', 'Bật, tắt in sau khi bán'],
  ['F3', 'Tìm hàng'],
  ['F4', 'Tìm khách'],
  ['F6', 'Giảm giá hóa đơn'],
  ['F8', 'Nhập tiền khách đưa'],
  ['F9', 'Thanh toán'],
  ['F11', 'Toàn màn hình'],
  ['↑ ↓', 'Tăng, giảm số lượng ở ô số lượng'],
  ['Enter', 'Chọn hàng, hoặc quay về ô tìm hàng'],
];
export const HopPhim = ({ dong }: { dong: () => void }) => (
  <Hop ten="Phím tắt" dong={dong}>
    <table>
      <tbody>
        {PHIM.map(([p, v]) => (
          <tr key={p}>
            <td>
              <b>{p}</b>
            </td>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </Hop>
);

/** Hóa đơn bán lúc mất mạng còn nằm trên máy. */
export function HopCho({
  mang,
  cho,
  kho,
  duyet,
  nguoi,
  guiHet,
  moLai,
  dong,
}: {
  mang: boolean;
  cho: Cho[];
  kho: string;
  duyet: ChoDuyet[];
  nguoi: MaTen[] | undefined;
  guiHet: () => Promise<void>;
  moLai: (hd: HoaDon) => void;
  dong: () => void;
}) {
  const toi = useToi();
  const noiKhac = choTheoCN(toi.id).filter(([cn]) => cn !== layChiNhanh());
  const l = useLenh();
  return (
    <Hop
      ten="Hóa đơn chờ gửi"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !cho.length}
          data-thieu={viSaoMo(!cho.length && 'Không còn hóa đơn nào chờ gửi')}
          onClick={() => l.chay(guiHet)}
        >
          Gửi ngay
        </button>
      }
    >
      <p className="mo">
        {mang ? 'Máy đang có mạng.' : 'Máy đang mất mạng. Bạn vẫn bán được, hóa đơn giữ trên máy này và tự gửi khi có mạng.'} Đừng xóa dữ liệu trình
        duyệt khi còn hóa đơn chờ gửi.
      </p>
      {cho.map((c) => (
        <div key={c.khoa} className="hang-nut" style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          <div>
            <b>{vnd(c.tong)} đ</b> <span className="mo">{gio(c.luc)}</span>
            {c.loi && (
              <p className="loi" style={{ margin: 0 }}>
                <CauMay cau={c.loi} />
              </p>
            )}
          </div>
          <button type="button" className="nut day" onClick={() => (boCho(kho, c.khoa), moLai(c.hd as HoaDon))}>
            Mở lại để sửa
          </button>
        </div>
      ))}
      {noiKhac.map(([cn, so]) => (
        <p key={cn} className="loi" role="alert">
          Còn {so} hóa đơn bán ở {toi.chi_nhanh.find((c) => c.id === cn)?.ten ?? 'chi nhánh khác'} chưa gửi. Hãy chọn chi nhánh đó ở thanh trên cùng,
          máy sẽ tự gửi.
        </p>
      ))}
      {!cho.length && !duyet.length && !noiKhac.length && <p>Không có hóa đơn nào chờ gửi.</p>}
      <ChoDuyetGui ds={duyet} nguoi={nguoi} />
    </Hop>
  );
}
