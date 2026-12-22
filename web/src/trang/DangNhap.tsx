import { ChartNoAxesCombined, Eye, EyeOff, ShoppingCart } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MaTen } from '../../../shared/kieu.ts';
import { gui, lay } from '../api.ts';
import { O, Tich } from '../ui.tsx';

type Buoc = 'mat_khau' | 'ma2' | 'pin' | 'quen' | 'dat_lai';
const TEN: Record<Buoc, string> = {
  mat_khau: 'Đăng nhập',
  ma2: 'Xác thực hai bước',
  pin: 'Chọn người bán',
  quen: 'Quên mật khẩu',
  dat_lai: 'Đặt lại mật khẩu',
};

/** Ô mật khẩu có nút hiện, ẩn chữ đang gõ. */
function OMatKhau({ v, doi, ten, ...o }: { v: string; doi: (s: string) => void; ten: string; autoComplete: string; minLength?: number }) {
  const [hien, dat] = useState(false);
  return (
    <div className="o-mk">
      <input aria-label={ten} placeholder={ten} type={hien ? 'text' : 'password'} value={v} onChange={(e) => doi(e.target.value)} required {...o} />
      <button type="button" aria-label={hien ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={hien} onClick={() => dat(!hien)}>
        {hien ? <Eye size={18} /> : <EyeOff size={18} />}
      </button>
    </div>
  );
}

export function DangNhap({ xong }: { xong: () => Promise<void> }) {
  const di = useNavigate();
  const [buoc, datBuoc] = useState<Buoc>('mat_khau');
  const [ten, datTen] = useState('');
  const [mk, datMk] = useState('');
  const [ma, datMa] = useState('');
  const [pin, datPin] = useState('');
  const [nho, datNho] = useState(false);
  const [loi, datLoi] = useState('');
  const [tin, datTin] = useState('');
  const [dang, datDang] = useState(false);
  const [dich, datDich] = useState('/');
  const [nguoi, datNguoi] = useState<MaTen[]>([]);
  const [chon, datChon] = useState<MaTen | null>(null);
  useEffect(() => {
    lay<MaTen[]>('/api/may-nay').then(
      (ds) => {
        datNguoi(ds);
        if (ds.length) datBuoc('pin');
      },
      () => undefined,
    );
  }, []);
  const doi = (b: Buoc, cau = '') => {
    datBuoc(b);
    datLoi('');
    datTin(cau);
    datMa('');
  };
  const chay = async (viec: () => Promise<unknown>) => {
    datDang(true);
    datLoi('');
    try {
      await viec();
    } catch (x) {
      datLoi((x as Error).message);
      datMa('');
    } finally {
      datDang(false);
    }
  };
  const vao = async (toi: string) => {
    await xong();
    di(toi, { replace: true });
  };
  const nop = (toi: string) =>
    chay(async () => {
      if (buoc === 'pin' && chon) {
        const r = await gui<{ can_ma2?: boolean }>('/api/dang-nhap-pin', { nguoi_dung_id: chon.id, pin: ma });
        if (!r.can_ma2) return vao('/ban-hang');
        datPin(ma);
        datDich('/ban-hang');
        doi('ma2');
      } else if (buoc === 'ma2' && chon) {
        await gui('/api/dang-nhap-pin', { nguoi_dung_id: chon.id, pin, ma2: ma });
        await vao(toi);
      } else if (buoc === 'mat_khau' || buoc === 'ma2') {
        datDich(toi);
        const r = await gui<{ can_ma2?: boolean }>('/api/dang-nhap', { ten_dang_nhap: ten, mat_khau: mk, duy_tri: nho, ma2: ma || null });
        if (r.can_ma2) doi('ma2');
        else await vao(toi);
      } else if (buoc === 'quen') {
        const r = await gui<{ cau: string }>('/api/quen-mat-khau', { ten_dang_nhap: ten });
        doi('dat_lai', r.cau);
      } else if (buoc === 'dat_lai') {
        await gui('/api/dat-lai-mat-khau', { ten_dang_nhap: ten, ma, moi: mk });
        doi('mat_khau', 'Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới');
      }
    });
  const oTen = (
    <input
      aria-label="Tên đăng nhập"
      placeholder="Tên đăng nhập"
      autoFocus
      autoComplete="username"
      autoCapitalize="none"
      value={ten}
      onChange={(e) => datTen(e.target.value)}
      required
    />
  );
  const veDangNhap = (
    <button type="button" className="noi" onClick={() => (datChon(null), doi('mat_khau'))}>
      Đăng nhập bằng mật khẩu
    </button>
  );
  return (
    <main className="dn">
      <form
        key={buoc}
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void nop(buoc === 'ma2' ? dich : '/');
        }}
      >
        <div className="than">
          <p className="hieu">
            <svg viewBox="0 0 32 32" width="38" height="38" aria-hidden="true">
              <rect width="32" height="32" rx="7" fill="var(--nav)" />
              <path d="M8 9h16M8 16h16M8 23h9" stroke="var(--pay)" strokeWidth="3" strokeLinecap="round" />
            </svg>
            Sổ Quầy
          </p>
          <h1 className={buoc === 'mat_khau' ? 'an-chu' : ''}>{buoc === 'pin' && chon ? `Chào ${chon.ten}` : TEN[buoc]}</h1>
          {tin && <p role="status">{tin}</p>}
          {buoc === 'mat_khau' && (
            <>
              {oTen}
              <OMatKhau ten="Mật khẩu" autoComplete="current-password" v={mk} doi={datMk} />
              <div className="phu">
                <Tich ten="Duy trì đăng nhập" co={nho} doi={datNho} />
                <button type="button" className="noi" onClick={() => doi('quen')}>
                  Quên mật khẩu?
                </button>
              </div>
            </>
          )}
          {buoc === 'ma2' && (
            <O ten="Mã 6 số trong ứng dụng xác thực, hoặc một mã dự phòng">
              <input autoFocus autoComplete="one-time-code" value={ma} maxLength={20} onChange={(e) => datMa(e.target.value)} required />
            </O>
          )}
          {buoc === 'pin' && !chon && (
            <div className="cot">
              {nguoi.map((n) => (
                <button key={n.id} type="button" className="nut to" onClick={() => datChon(n)}>
                  {n.ten}
                </button>
              ))}
            </div>
          )}
          {buoc === 'pin' && chon && (
            <O ten="Mã PIN">
              <input
                autoFocus
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                value={ma}
                onChange={(e) => datMa(e.target.value.replace(/\D/g, ''))}
                required
              />
            </O>
          )}
          {buoc === 'quen' && (
            <>
              <p>Gõ tên đăng nhập. Chủ cửa hàng sẽ nhận được báo và đưa cho bạn một mã dùng một lần.</p>
              {oTen}
            </>
          )}
          {buoc === 'dat_lai' && (
            <>
              {oTen}
              <O ten="Mã chủ cửa hàng đưa">
                <input autoComplete="off" autoCapitalize="characters" value={ma} maxLength={20} onChange={(e) => datMa(e.target.value)} required />
              </O>
              <OMatKhau ten="Mật khẩu mới, từ 10 ký tự" autoComplete="new-password" minLength={10} v={mk} doi={datMk} />
            </>
          )}
          {loi && (
            <p className="loi" role="alert">
              {loi}
            </p>
          )}
          {buoc === 'mat_khau' && nguoi.length > 0 && (
            <button type="button" className="noi" onClick={() => (datChon(null), doi('pin'))}>
              Vào nhanh bằng PIN
            </button>
          )}
          {buoc === 'pin' && chon && (
            <button type="button" className="noi" onClick={() => (datChon(null), doi('pin'))}>
              Chọn người khác
            </button>
          )}
          {buoc === 'quen' && (
            <button type="button" className="noi" onClick={() => doi('dat_lai')}>
              Tôi đã có mã
            </button>
          )}
          {buoc !== 'mat_khau' && veDangNhap}
        </div>
        {buoc === 'mat_khau' ? (
          <div className="hai-nut">
            <button type="submit" className="quan-ly" disabled={dang}>
              <ChartNoAxesCombined size={19} aria-hidden="true" /> Quản lý
            </button>
            <button
              type="button"
              className="ban-hang"
              disabled={dang}
              onClick={(e) => e.currentTarget.form!.reportValidity() && void nop('/ban-hang')}
            >
              <ShoppingCart size={19} aria-hidden="true" /> Bán hàng
            </button>
          </div>
        ) : (
          (buoc !== 'pin' || chon) && (
            <div className="hai-nut">
              <button type="submit" className="quan-ly" disabled={dang}>
                {{ ma2: 'Xác nhận', pin: 'Vào bán hàng', quen: 'Báo chủ cửa hàng', dat_lai: 'Đổi mật khẩu' }[buoc]}
              </button>
            </div>
          )
        )}
      </form>
    </main>
  );
}
