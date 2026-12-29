// Tài khoản của tôi: mật khẩu, PIN vào nhanh, xác thực hai bước, các máy đang đăng nhập.
import { useContext, useState } from 'react';
import { AnhSvg } from '../anh-svg.tsx';
import { gio, gui, useTai } from '../api.ts';
import { svgQr } from '../qr.ts';
import { bao, Cuon, Hop, O, Tab, ToiCtx, the, useLenh, useToi, viSaoMo } from '../ui.tsx';
import { NoiTaiKhoan } from './Noi.tsx';

const OMk = ({ ten, v, doi, ac = 'current-password' }: { ten: string; v: string; doi: (s: string) => void; ac?: string }) => (
  <O ten={ten}>
    <input type="password" autoComplete={ac} value={v} onChange={(e) => doi(e.target.value)} />
  </O>
);

const MK_TRUOC = 'Gõ mật khẩu đang dùng trước';
function MatKhau() {
  const toi = useToi();
  const { lai: nap } = useContext(ToiCtx);
  const [cu, datCu] = useState('');
  const [moi, datMoi] = useState('');
  const [lai, datLai] = useState('');
  const l = useLenh();
  const ngan = moi.length < 10 && !(toi.che_do_thu && moi === '123456');
  return (
    <div className="cot">
      <OMk ten="Mật khẩu đang dùng" v={cu} doi={datCu} />
      <OMk
        ten={toi.che_do_thu ? 'Mật khẩu mới, từ 10 ký tự, hoặc 123456 trong lúc thử' : 'Mật khẩu mới, từ 10 ký tự'}
        v={moi}
        doi={datMoi}
        ac="new-password"
      />
      <OMk ten="Gõ lại mật khẩu mới" v={lai} doi={datLai} ac="new-password" />
      {lai && moi !== lai && <p className="loi">Hai lần gõ chưa giống nhau</p>}
      <p className="mo">
        Đổi xong, các máy khác đang đăng nhập tài khoản này sẽ bị đăng xuất. Mã PIN cũ cũng bị xóa, muốn vào nhanh thì đặt lại ở mục PIN.
      </p>
      <button
        type="button"
        className="nut chinh"
        disabled={l.dang || !cu || ngan || moi !== lai}
        data-thieu={viSaoMo(!cu && MK_TRUOC, ngan && 'Mật khẩu mới phải từ 10 ký tự', moi !== lai && 'Gõ lại mật khẩu mới cho giống')}
        onClick={() =>
          l.chay(async () => {
            await gui('/api/doi-mat-khau', { cu, moi });
            await nap();
            bao(toi.co_pin ? 'Đã đổi mật khẩu. Mã PIN cũ đã xóa, hãy đặt lại nếu cần' : 'Đã đổi mật khẩu');
            datCu('');
            datMoi('');
            datLai('');
          })
        }
      >
        Đổi mật khẩu
      </button>
    </div>
  );
}

function Pin() {
  const toi = useToi();
  const { lai } = useContext(ToiCtx);
  const [mk, datMk] = useState('');
  const [pin, datPin] = useState('');
  const l = useLenh();
  const luu = (p: string) =>
    l.chay(async () => {
      await gui('/api/toi/pin', { mat_khau: mk, pin: p });
      await lai();
      bao(p ? 'Đã đặt PIN' : 'Đã bỏ PIN');
      datMk('');
      datPin('');
    });
  return (
    <div className="cot">
      <p>PIN giúp vào nhanh ở quầy, chỉ dùng được trên máy bạn đã đăng nhập bằng mật khẩu. {toi.co_pin ? 'Bạn đang có PIN.' : 'Bạn chưa đặt PIN.'}</p>
      <OMk ten="Mật khẩu đang dùng" v={mk} doi={datMk} />
      <O ten="PIN mới, 4 đến 6 số">
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={pin}
          onChange={(e) => datPin(e.target.value.replace(/\D/g, ''))}
        />
      </O>
      <div className="hang-nut">
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !mk || pin.length < 4}
          data-thieu={viSaoMo(!mk && MK_TRUOC, pin.length < 4 && 'PIN phải có từ 4 đến 6 số')}
          onClick={() => luu(pin)}
        >
          Lưu PIN
        </button>
        {toi.co_pin && (
          <button type="button" className="nut" disabled={l.dang || !mk} data-thieu={viSaoMo(!mk && MK_TRUOC)} onClick={() => luu('')}>
            Bỏ PIN
          </button>
        )}
      </div>
    </div>
  );
}

function HaiBuoc() {
  const toi = useToi();
  const { lai } = useContext(ToiCtx);
  const [mk, datMk] = useState('');
  const [ma, datMa] = useState('');
  const [qr, datQr] = useState<{ khoa: string; dia_chi: string } | null>(null);
  const [du, datDu] = useState<string[] | null>(null);
  const l = useLenh();
  if (du)
    return (
      <div className="cot">
        <p>
          <b>Hãy chép các mã dự phòng này ra giấy và cất kỹ.</b> Mỗi mã dùng được một lần khi bạn mất điện thoại. Đóng hộp này là không xem lại được.
        </p>
        <ul className="ma-du-phong">
          {du.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
        <button type="button" className="nut chinh" onClick={() => (datDu(null), void lai())}>
          Tôi đã chép xong
        </button>
      </div>
    );
  if (toi.ma2)
    return (
      <div className="cot">
        <p>Xác thực hai bước đang bật. Còn {toi.con_ma_du_phong} mã dự phòng chưa dùng.</p>
        <OMk ten="Mật khẩu đang dùng" v={mk} doi={datMk} />
        <button
          type="button"
          className="nut nguy"
          disabled={l.dang || !mk}
          data-thieu={viSaoMo(!mk && MK_TRUOC)}
          onClick={() =>
            l.chay(async () => (await gui('/api/toi/ma2/tat', { mat_khau: mk }), await lai(), datMk(''), bao('Đã tắt xác thực hai bước')))
          }
        >
          Tắt xác thực hai bước
        </button>
      </div>
    );
  if (!qr)
    return (
      <div className="cot">
        <p>
          Khi bật, mỗi lần đăng nhập bằng mật khẩu bạn phải gõ thêm mã 6 số trên điện thoại. Người khác biết mật khẩu cũng không vào được. Trước tiên,
          hãy cài ứng dụng Google Authenticator hoặc Microsoft Authenticator trên điện thoại.
        </p>
        <OMk ten="Mật khẩu đang dùng" v={mk} doi={datMk} />
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !mk}
          data-thieu={viSaoMo(!mk && MK_TRUOC)}
          onClick={() => l.chay(async () => (datQr(await gui('/api/toi/ma2/bat-dau', { mat_khau: mk })), datMk('')))}
        >
          Bắt đầu
        </button>
      </div>
    );
  return (
    <div className="cot">
      <ol>
        <li>Mở ứng dụng xác thực trên điện thoại, bấm dấu cộng, chọn quét mã QR.</li>
        <li>Đưa điện thoại vào mã bên dưới.</li>
        <li>Gõ 6 số đang hiện trên điện thoại vào ô cuối.</li>
      </ol>
      <AnhSvg svg={svgQr(qr.dia_chi)} ten="Mã QR để thêm vào ứng dụng xác thực" lop="qr-to" />
      <p className="mo">
        Không quét được thì chọn nhập khóa bằng tay: <code>{qr.khoa.match(/.{1,4}/g)?.join(' ')}</code>
      </p>
      <O ten="Mã 6 số">
        <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={ma} onChange={(e) => datMa(e.target.value.replace(/\D/g, ''))} />
      </O>
      <button
        type="button"
        className="nut chinh"
        disabled={l.dang || ma.length !== 6}
        data-thieu={viSaoMo(ma.length !== 6 && 'Gõ đủ 6 số đang hiện trên điện thoại')}
        onClick={() =>
          l.chay(async () => {
            const r = await gui<{ ma_du_phong: string[] }>('/api/toi/ma2/bat', { ma });
            datQr(null);
            datMa('');
            datDu(r.ma_du_phong);
          })
        }
      >
        Bật xác thực hai bước
      </button>
    </div>
  );
}

interface Phien {
  id: string;
  ip: string;
  tao_luc: string;
  dung_luc: string;
  het_han: string;
  may: string | null;
  nguoi: string;
  la_may_nay: boolean;
}
/** Các máy đang đăng nhập. `tatCa`: mọi người, chỉ chủ cửa hàng xem được. */
export function MayDangNhap({ tatCa, cua }: { tatCa?: boolean; cua?: string }) {
  const { data, loi, lai } = useTai<Phien[]>(`/api/toi/phien${tatCa ? '?tat_ca=1' : ''}`);
  const l = useLenh();
  if (loi) return <p className="loi">{loi}</p>;
  return (
    <Cuon>
      <table>
        <thead>
          <tr>
            {tatCa && <th>Người dùng</th>}
            <th>Máy</th>
            <th>Địa chỉ mạng</th>
            <th>Dùng gần nhất</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {data
            ?.filter((p) => !cua || p.nguoi === cua)
            .map((p) => (
              <tr key={p.id}>
                {tatCa && (
                  <td>
                    <NoiTaiKhoan ten={p.nguoi} />
                  </td>
                )}
                <td>{p.may}</td>
                <td>{p.ip}</td>
                <td>{gio(p.dung_luc)}</td>
                <td>
                  {p.la_may_nay ? (
                    the(['Máy này', 'xanh'])
                  ) : (
                    <button
                      type="button"
                      className="nut"
                      disabled={l.dang}
                      onClick={() => l.chay(async () => (await gui(`/api/toi/phien/${p.id}/dang-xuat`), bao('Đã đăng xuất máy đó'), lai()))}
                    >
                      Đăng xuất máy này
                    </button>
                  )}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </Cuon>
  );
}

const TAB: [string, string][] = [
  ['mat-khau', 'Mật khẩu'],
  ['pin', 'PIN vào nhanh'],
  ['hai-buoc', 'Xác thực hai bước'],
  ['may', 'Máy đang dùng'],
];
export function TaiKhoanCuaToi({ dong, dau = 'mat-khau' }: { dong: () => void; dau?: string }) {
  const [tab, dat] = useState(dau);
  return (
    <Hop ten="Tài khoản của tôi" dong={dong} rong>
      <Tab ds={TAB} dang={tab} doi={dat} />
      {tab === 'mat-khau' && <MatKhau />}
      {tab === 'pin' && <Pin />}
      {tab === 'hai-buoc' && <HaiBuoc />}
      {tab === 'may' && <MayDangNhap />}
    </Hop>
  );
}

/** Bản chạy thật: chủ, quản lý, kế toán phải bật xác thực hai bước rồi mới vào làm. */
export function BatBuocHaiBuoc() {
  return (
    <main className="trang hep">
      <h1>Bật xác thực hai bước</h1>
      <p>Tài khoản của bạn xem và sửa được nhiều dữ liệu quan trọng, nên phải bật xác thực hai bước trước khi làm việc.</p>
      <section className="khoi">
        <HaiBuoc />
      </section>
    </main>
  );
}
