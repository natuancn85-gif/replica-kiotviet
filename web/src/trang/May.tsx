// Mỗi tài khoản dùng tối đa 2 máy, chủ cửa hàng 7 máy: mã của máy đang xin vào, danh sách máy được dùng, nối Zalo để nhận mã.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { MayDung, MayXin } from '../../../server/may.ts';
import { gio, gui, lay, useTai } from '../api.ts';
import { bao, Cuon, O, the, useLenh, viSaoMo, XacNhan } from '../ui.tsx';
import { NoiTaiKhoan } from './Noi.tsx';

interface Zalo {
  co: boolean;
  noi: boolean;
  ten: string;
  ma_noi: string;
  loi: string;
}
interface TraVe {
  toi_da: number;
  toi_da_chu: number;
  xin: MayXin[];
  dung: (MayDung & { la_may_nay: boolean })[];
  zalo: Zalo;
}

/** Hiện ở mọi trang của chủ cửa hàng: có máy xin vào là thấy mã ngay. */
export function MaMayMoi() {
  const [ds, dat] = useState<MayXin[]>([]);
  useEffect(() => {
    let con = true;
    const xem = () =>
      document.visibilityState === 'visible' &&
      lay<MayXin[]>('/api/may/xin').then(
        (d) => con && Array.isArray(d) && dat(d),
        () => undefined,
      );
    void xem();
    const hen = setInterval(xem, 10_000);
    document.addEventListener('visibilitychange', xem);
    return () => {
      con = false;
      clearInterval(hen);
      document.removeEventListener('visibilitychange', xem);
    };
  }, []);
  if (!ds.length) return null;
  return (
    <div className="dai-bao ma-may" role="status">
      {ds.map((m) => (
        <p key={m.nguoi + m.thietBi}>
          {m.ten} xin vào trên máy mới ({m.may}). Mã: <b>{m.ma}</b>. Chỉ đọc mã khi đúng là người của cửa hàng.
          {m.du_may && ` Tài khoản này đã đủ ${m.toi_da} máy, hãy gỡ một máy cũ trước.`} <Link to="/thiet-lap/an-ninh">Xem máy</Link>
        </p>
      ))}
    </div>
  );
}

function NoiZalo({ z, lai }: { z: Zalo; lai: () => void }) {
  const [khoa, datKhoa] = useState('');
  const [mk, datMk] = useState('');
  const l = useLenh();
  const lam = (viec: () => Promise<unknown>, cau: string) =>
    l.chay(async () => {
      await viec();
      bao(cau);
      datKhoa('');
      datMk('');
      lai();
    });
  const oMk = (
    <O ten="Mật khẩu đang dùng">
      <input type="password" autoComplete="current-password" value={mk} onChange={(e) => datMk(e.target.value)} />
    </O>
  );
  if (z.noi)
    return (
      <>
        <p>
          Đang gửi mã về Zalo của bạn qua <b>{z.ten || 'bot của cửa hàng'}</b>. Mã cũng luôn hiện trong app.
        </p>
        {z.loi && <p className="loi">Lần gửi gần nhất bị lỗi: {z.loi}. Bấm Gửi thử để kiểm tra lại.</p>}
        <div className="hang-nut">
          <button
            type="button"
            className="nut"
            disabled={l.dang}
            onClick={() => lam(() => gui('/api/toi/zalo/thu', {}), 'Đã gửi tin thử, hãy mở Zalo xem')}
          >
            Gửi thử
          </button>
        </div>
        {oMk}
        <div>
          <button
            type="button"
            className="nut nguy"
            disabled={l.dang || !mk}
            data-thieu={viSaoMo(!mk && 'Gõ mật khẩu của bạn')}
            onClick={() => lam(() => gui('/api/toi/zalo/bo', { mat_khau: mk }), 'Đã bỏ nối Zalo')}
          >
            Bỏ nối Zalo
          </button>
        </div>
      </>
    );
  return (
    <>
      <p>Nối xong thì mã của máy mới được gửi về Zalo của bạn. Chưa nối thì mã vẫn hiện trong app khi bạn đăng nhập.</p>
      {z.co && (
        <div className="cot">
          <p>
            <b>Còn một bước.</b> Mở Zalo, vào khung chat với <b>{z.ten || 'bot vừa tạo'}</b>, nhắn đúng dòng chữ này rồi bấm nút bên dưới:
          </p>
          <p>
            <code className="ma-to">{z.ma_noi}</code>
          </p>
          <div>
            <button
              type="button"
              className="nut chinh"
              disabled={l.dang}
              onClick={() => lam(() => gui('/api/toi/zalo/kiem', {}), 'Đã nối Zalo xong')}
            >
              {l.dang ? 'Đang kiểm tra' : 'Tôi đã nhắn xong'}
            </button>
          </div>
          <p className="mo">Dán nhầm mã? Dán lại ở các ô dưới đây.</p>
        </div>
      )}
      <ol>
        <li>Trong Zalo, tìm và mở tài khoản Zalo Bot Manager, bấm Tạo bot. Tên phải bắt đầu bằng chữ Bot.</li>
        <li>Zalo nhắn lại cho bạn một dòng Bot Token. Chép cả dòng đó.</li>
        <li>Dán vào ô dưới, gõ mật khẩu của bạn, bấm Lưu. Không đưa dòng này cho ai khác.</li>
      </ol>
      <O ten="Bot Token">
        <input type="password" autoComplete="off" value={khoa} onChange={(e) => datKhoa(e.target.value)} />
      </O>
      {oMk}
      <div>
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !khoa.trim() || !mk}
          data-thieu={viSaoMo(!khoa.trim() && 'Dán Bot Token vào ô trên', !mk && 'Gõ mật khẩu của bạn')}
          onClick={() => lam(() => gui('/api/toi/zalo', { khoa_bot: khoa, mat_khau: mk }), 'Đã lưu. Còn bước nhắn tin cho bot')}
        >
          Lưu
        </button>
      </div>
    </>
  );
}

type May = Pick<MayDung, 'nguoi' | 'thietBi' | 'ten' | 'may'>;
/** `cua`: chỉ hiện máy của người này. */
export function MayDuocDung({ cua }: { cua: string }) {
  const { data, loi, lai } = useTai<TraVe>('/api/may');
  const [go, datGo] = useState<(May & { xin?: boolean }) | null>(null);
  const l = useLenh();
  useEffect(() => {
    const hen = setInterval(lai, 15_000);
    return () => clearInterval(hen);
  }, [lai]);
  if (loi && !data) return <p className="loi">{loi}</p>;
  if (!data) return null;
  const [xin, dung] = [data.xin.filter((m) => !cua || m.ten === cua), data.dung.filter((m) => !cua || m.ten === cua)];
  const nut = (m: May, chu: string, xin = false) => (
    <button type="button" className="nut" disabled={l.dang} onClick={() => datGo({ ...m, xin })}>
      {chu}
    </button>
  );
  return (
    <>
      <section className="khoi cot">
        <h2>Máy được dùng</h2>
        {data.toi_da ? (
          <p className="mo">
            Tài khoản chủ cửa hàng vào được trên tối đa {data.toi_da_chu} máy. Mỗi tài khoản khác tối đa {data.toi_da} máy, thường là một máy ở công
            ty và một điện thoại; máy lạ phải gõ mã mà bạn đọc cho. Đổi máy khi đã đủ thì gỡ máy cũ ở đây trước.
          </p>
        ) : (
          <p className="mo">Bản chạy thử không giới hạn số máy.</p>
        )}
        {xin.length > 0 && (
          <Cuon>
            <table className="the-dt nhan-2">
              <thead>
                <tr>
                  <th>Đang xin vào</th>
                  <th>Máy</th>
                  <th>Lúc</th>
                  <th>Mã đọc cho nhân viên</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {xin.map((m) => (
                  <tr key={m.nguoi + m.thietBi}>
                    <td className="ca-dong">
                      <b>
                        <NoiTaiKhoan ten={m.ten} />
                      </b>
                    </td>
                    <td data-ten="Máy">{m.may}</td>
                    <td data-ten="Lúc">{gio(m.xin_luc)}</td>
                    <td className="ca-dong" data-ten="Mã đọc cho nhân viên">
                      <b className="ma-to">{m.ma}</b>
                      {m.du_may && <div className="loi">Đã đủ {m.toi_da} máy, gỡ một máy trước</div>}
                    </td>
                    <td className="ca-dong">{nut(m, 'Từ chối', true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Cuon>
        )}
        <Cuon>
          <table className="the-dt nhan-2">
            <thead>
              <tr>
                <th>Người dùng</th>
                <th>Máy</th>
                <th>Dùng gần nhất</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {dung.map((m) => (
                <tr key={m.nguoi + m.thietBi}>
                  <td data-ten="Người dùng">
                    <NoiTaiKhoan ten={m.ten} />
                  </td>
                  <td data-ten="Máy">{m.may}</td>
                  <td data-ten="Dùng gần nhất">{gio(m.dung_luc)}</td>
                  <td className="canh-phai">{m.la_may_nay ? the(['Máy này', 'xanh']) : nut(m, 'Gỡ máy')}</td>
                </tr>
              ))}
              {!dung.length && (
                <tr>
                  <td className="ca-dong" colSpan={4}>
                    Chưa có máy nào
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Cuon>
      </section>
      <section className="khoi cot">
        <h2>Nhận mã qua Zalo</h2>
        <NoiZalo z={data.zalo} lai={lai} />
      </section>
      {go && (
        <XacNhan
          cau={
            go.xin
              ? `Máy ${go.may} sẽ không vào được tài khoản của ${go.ten}. Nếu không phải người của cửa hàng, hãy đổi mật khẩu của tài khoản đó.`
              : `${go.ten} sẽ bị đăng xuất ngay trên máy ${go.may}. Muốn dùng lại máy đó thì phải xin mã mới. Hóa đơn bán lúc mất mạng chưa gửi vẫn nằm trên máy đó, quản lý đăng nhập ở đó, mở Bán hàng là gửi được.`
          }
          nut={go.xin ? 'Từ chối' : 'Gỡ máy'}
          dong={() => datGo(null)}
          lam={async () => {
            await gui('/api/may/go', { nguoi: go.nguoi, thietBi: go.thietBi });
            bao(go.xin ? 'Đã từ chối máy đó' : 'Đã gỡ máy');
            lai();
          }}
        />
      )}
    </>
  );
}
