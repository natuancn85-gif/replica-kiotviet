import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { type Dong, gui, lay } from '../api.ts';
import { O, Tich } from '../ui.tsx';

type Buoc = 'mat_khau' | 'ma2' | 'pin' | 'quen' | 'dat_lai';
const TEN: Record<Buoc, string> = {
  mat_khau: 'Đăng nhập',
  ma2: 'Xác thực hai bước',
  pin: 'Chọn người bán',
  quen: 'Quên mật khẩu',
  dat_lai: 'Đặt lại mật khẩu',
};

export function DangNhap({ xong }: { xong: () => Promise<void> }) {
  const di = useNavigate();
  const [buoc, datBuoc] = useState<Buoc>('mat_khau');
  const [ten, datTen] = useState('');
  const [mk, datMk] = useState('');
  const [ma, datMa] = useState('');
  const [nho, datNho] = useState(false);
  const [loi, datLoi] = useState('');
  const [tin, datTin] = useState('');
  const [dang, datDang] = useState(false);
  const [dich, datDich] = useState('/');
  const [nguoi, datNguoi] = useState<Dong[]>([]);
  const [chon, datChon] = useState<Dong | null>(null);
  useEffect(() => {
    lay<Dong[]>('/api/may-nay').then(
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
      if (buoc === 'mat_khau' || buoc === 'ma2') {
        datDich(toi);
        const r = await gui<{ can_ma2?: boolean }>('/api/dang-nhap', { ten_dang_nhap: ten, mat_khau: mk, duy_tri: nho, ma2: ma || null });
        if (r.can_ma2) doi('ma2');
        else await vao(toi);
      } else if (buoc === 'pin' && chon) {
        await gui('/api/dang-nhap-pin', { nguoi_dung_id: chon.id, pin: ma });
        await vao('/ban-hang');
      } else if (buoc === 'quen') {
        const r = await gui<{ cau: string }>('/api/quen-mat-khau', { ten_dang_nhap: ten });
        doi('dat_lai', r.cau);
      } else if (buoc === 'dat_lai') {
        await gui('/api/dat-lai-mat-khau', { ten_dang_nhap: ten, ma, moi: mk });
        doi('mat_khau', 'Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới');
      }
    });
  const oTen = (
    <O ten="Tên đăng nhập">
      <input autoFocus autoComplete="username" autoCapitalize="none" value={ten} onChange={(e) => datTen(e.target.value)} required />
    </O>
  );
  const veDangNhap = (
    <button type="button" className="nut trong" onClick={() => doi('mat_khau')}>
      Đăng nhập bằng mật khẩu
    </button>
  );
  return (
    <div className="dn">
      <div className="trai">
        <span>Sổ Quầy</span>
        <b>Bán nhanh, sổ sách khớp từng đồng.</b>
        <p>Bán hàng, kho, công nợ và sổ quỹ của cửa hàng.</p>
      </div>
      <form
        key={buoc}
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void nop(buoc === 'ma2' ? dich : '/');
        }}
      >
        <h1>{buoc === 'pin' && chon ? `Chào ${chon.ten}` : TEN[buoc]}</h1>
        {tin && <p role="status">{tin}</p>}
        {buoc === 'mat_khau' && (
          <>
            {oTen}
            <O ten="Mật khẩu">
              <input type="password" autoComplete="current-password" value={mk} onChange={(e) => datMk(e.target.value)} required />
            </O>
            <Tich ten="Giữ đăng nhập 30 ngày trên máy này" co={nho} doi={datNho} />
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
            <O ten="Mật khẩu mới, từ 10 ký tự">
              <input type="password" autoComplete="new-password" minLength={10} value={mk} onChange={(e) => datMk(e.target.value)} required />
            </O>
          </>
        )}
        {loi && (
          <p className="loi" role="alert">
            {loi}
          </p>
        )}
        {(buoc !== 'pin' || chon) && (
          <button type="submit" className="nut chinh to" disabled={dang}>
            {{ mat_khau: 'Vào quản lý', ma2: 'Xác nhận', pin: 'Vào bán hàng', quen: 'Báo chủ cửa hàng', dat_lai: 'Đổi mật khẩu' }[buoc]}
          </button>
        )}
        {buoc === 'mat_khau' && (
          <>
            <button type="button" className="nut tra" disabled={dang || !ten || !mk} onClick={() => void nop('/ban-hang')}>
              Vào bán hàng
            </button>
            {nguoi.length > 0 && (
              <button type="button" className="nut trong" onClick={() => (datChon(null), doi('pin'))}>
                Vào nhanh bằng PIN
              </button>
            )}
            <button type="button" className="nut trong" onClick={() => doi('quen')}>
              Quên mật khẩu
            </button>
          </>
        )}
        {buoc === 'pin' && chon && (
          <button type="button" className="nut" onClick={() => (datChon(null), doi('pin'))}>
            Chọn người khác
          </button>
        )}
        {buoc === 'quen' && (
          <button type="button" className="nut" onClick={() => doi('dat_lai')}>
            Tôi đã có mã
          </button>
        )}
        {buoc !== 'mat_khau' && veDangNhap}
      </form>
    </div>
  );
}
