import { ChartNoAxesCombined, Eye, EyeOff, ShoppingCart } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MaTen } from '../../../shared/kieu.ts';
import { gui, type LoiApi, lamMoi, lay, type Toi } from '../api.ts';
import { O, Tich } from '../ui.tsx';

type Buoc = 'mat_khau' | 'ma2' | 'may' | 'pin' | 'quen' | 'dat_lai';
interface TraVao {
  can_ma2?: boolean;
  cho_ma_may?: boolean;
  nguoi_dung_id?: string;
  da_gui_zalo?: boolean;
}
const TEN: Record<Buoc, string> = {
  mat_khau: 'Đăng nhập',
  ma2: 'Xác thực hai bước',
  may: 'Máy này chưa được duyệt',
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

/** `dangLam`: người đang làm dở lúc hết hạn đăng nhập. Chính người đó vào lại thì ở nguyên màn cũ. */
export function DangNhap({ xong, dangLam }: { xong: () => Promise<Toi | undefined>; dangLam?: string }) {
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
  const [xin, datXin] = useState<TraVao>({});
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
      // Bị từ chối có thể vì tài khoản đang làm dở vừa bị khóa: hỏi lại, đúng vậy thì màn đang che phải gỡ hẳn.
      if (dangLam && (x as LoiApi).ma) await lamMoi().catch(() => false);
      // Mất mạng, hay chờ chủ gỡ máy cũ: mã vẫn đúng, để nguyên cho bấm lại. Mã hai bước thì máy chủ đã nhận là hết dùng.
      const ma = (x as LoiApi).ma;
      if (ma !== 0 && (ma !== 409 || buoc === 'ma2')) datMa('');
    } finally {
      datDang(false);
    }
  };
  const vao = async (toi: string) => {
    const t = await xong();
    if (!dangLam || t?.id !== dangLam) di(toi, { replace: true });
  };
  const vaoMatKhau = async (toi: string) => {
    datDich(toi);
    const r = await gui<TraVao>('/api/dang-nhap', { ten_dang_nhap: ten, mat_khau: mk, duy_tri: nho, ma2: ma || null });
    if (r.can_ma2) return doi('ma2');
    if (!r.cho_ma_may) return vao(toi);
    datXin(r);
    datMk('');
    doi('may');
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
        await vaoMatKhau(toi);
      } else if (buoc === 'may') {
        await gui('/api/may-moi/ma', { nguoi_dung_id: xin.nguoi_dung_id, ma, duy_tri: nho });
        await vao(toi);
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
          void nop(buoc === 'ma2' || buoc === 'may' ? dich : '/');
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
          {dangLam && <p>Đã hết hạn đăng nhập. Đăng nhập lại để làm tiếp, việc đang làm dở vẫn còn.</p>}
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
          {buoc === 'may' && (
            <>
              <p>
                {xin.da_gui_zalo
                  ? 'Mã 6 số vừa được gửi về Zalo của chủ cửa hàng.'
                  : 'Mã 6 số đang hiện trong app của chủ cửa hàng, ở đầu trang sau khi đăng nhập.'}{' '}
                Hãy gọi chủ cửa hàng đọc mã rồi gõ vào đây. Lần sau vào máy này không phải hỏi lại.
              </p>
              <p>
                <b>Đây không phải mã trong Microsoft Authenticator hay Google Authenticator.</b>
              </p>
              <O ten="Mã chủ cửa hàng đọc cho">
                <input
                  autoFocus
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={6}
                  value={ma}
                  onChange={(e) => datMa(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </O>
            </>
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
          {buoc === 'may' && (
            <button
              type="button"
              className="noi"
              disabled={dang}
              onClick={() =>
                chay(async () => {
                  const r = await gui<TraVao>('/api/may-moi/gui-lai', { nguoi_dung_id: xin.nguoi_dung_id });
                  datXin({ ...xin, da_gui_zalo: r.da_gui_zalo || xin.da_gui_zalo });
                  datMa('');
                  datTin('Đã xin lại mã. Hãy hỏi chủ cửa hàng mã mới nhất');
                })
              }
            >
              Lấy mã mới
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
                {{ ma2: 'Xác nhận', may: 'Vào máy này', pin: 'Vào bán hàng', quen: 'Báo chủ cửa hàng', dat_lai: 'Đổi mật khẩu' }[buoc]}
              </button>
            </div>
          )
        )}
      </form>
    </main>
  );
}
