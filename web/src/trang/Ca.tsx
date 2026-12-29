import { useState } from 'react';
import { gio, gui, useTai, vnd } from '../api.ts';
import { demCho } from '../mat-mang.ts';
import { bao, Cuon, Hop, O, OSo, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { KhungBam, LinkNoi, NoiNguoi } from './Noi.tsx';

interface CaDang {
  id: string;
  mo_luc: string;
  tien_dau_ca: number;
  tien_phai_co: number;
}
interface CaDaKet extends CaDang {
  ket_luc: string;
  tien_dem: number;
  ly_do: string;
  nguoi: string;
}

interface SoCa {
  dang: CaDang | null;
  dong: CaDaKet[];
}

/** Hộp ca ở quầy chỉ bày từng này ca đã kết. */
const GAN_DAY = 20;
export const chuLech = (n: number) => (n ? `${n > 0 ? 'Thừa' : 'Thiếu'} ${vnd(Math.abs(n))}` : 'Không lệch');

/** Ghi tiền thừa, thiếu của một ca đã kết thành phiếu thu, chi. Người gọi tự kiểm quyền lập phiếu thu chi. */
export function NutGhiLech({ id, nguoi, lech, xong }: { id: string; nguoi: string; lech: number; xong: () => void }) {
  const [hoi, dat] = useState(false);
  const so = `${vnd(Math.abs(lech))} đ`;
  return (
    <KhungBam>
      <button type="button" className="nut" onClick={() => dat(true)}>
        Ghi vào sổ quỹ
      </button>
      {hoi && (
        <XacNhan
          thuong
          cau={`Ca của ${nguoi} ${lech > 0 ? 'thừa' : 'thiếu'} ${so}. App ghi một phiếu ${lech > 0 ? 'thu' : 'chi'} ${so} để tiền mặt trên sổ bằng tiền trong két, và tính vào kết quả kinh doanh. Nếu do đếm nhầm, hoặc đã tự lập phiếu thu chi cho khoản này rồi, thì đừng ghi: ghi nữa là tính hai lần.`}
          nut="Ghi vào sổ quỹ"
          dong={() => dat(false)}
          lam={async () => {
            const p = await gui<{ ma: string }>(`/api/ca/${id}/ghi-lech`);
            bao(`Đã ghi phiếu ${p.ma}`);
            xong();
          }}
        />
      )}
    </KhungBam>
  );
}

export function HopCa({ dong }: { dong: () => void }) {
  const { data, loi, lai } = useTai<SoCa>('/api/ca');
  const [so, dat] = useState(0);
  // Chưa đếm thì để trống, không coi là đếm được 0 đồng.
  const [daDem, datDaDem] = useState(false);
  const [lyDo, datLyDo] = useState('');
  const [vuaKet, datVuaKet] = useState('');
  // Phiếu vừa ghi tiền lệch của ca này rồi thì không mời ghi nữa.
  const [daGhi, datDaGhi] = useState('');
  const co = useCo();
  const ghiQuy = co('quy.lap');
  const l = useLenh();
  const chuaGui = demCho(useToi().id);
  const c = data?.dang;
  // Số lấy từ sổ ca của máy chủ: trong lúc đếm có thể vừa có thêm hóa đơn.
  const xong = data?.dong.find((x) => x.id === vuaKet);
  const lech = c && daDem ? so - c.tien_phai_co : 0;
  const ket = async () => {
    await gui('/api/ca/ket', { tien_dem: so, ly_do: lyDo });
    bao('Đã kết ca');
    datVuaKet(c!.id);
    dat(0);
    datDaDem(false);
    datLyDo('');
    lai();
  };
  return (
    <Hop ten="Ca làm việc" dong={dong} rong={!!data?.dong.length}>
      {loi && <p className="loi">{loi}</p>}
      {xong && (
        <section className="khoi cot" aria-label="Ca vừa kết">
          <h2>Ca vừa kết</h2>
          <div className="cap">
            <span>Tiền đầu ca</span>
            <b>{vnd(xong.tien_dau_ca)}</b>
            <span>Tiền mặt phải có</span>
            <b>{vnd(xong.tien_phai_co)}</b>
            <span>Tiền đếm được</span>
            <b>{vnd(xong.tien_dem)}</b>
            <span>Lệch</span>
            <b className={xong.tien_dem === xong.tien_phai_co ? 'duong' : 'am'}>{chuLech(xong.tien_dem - xong.tien_phai_co)}</b>
          </div>
          {xong.ly_do && (
            <p>
              Lý do: <CauCoMa cau={xong.ly_do} />
            </p>
          )}
          {xong.tien_dem !== xong.tien_phai_co && (
            <p className="mo">
              {daGhi === xong.id
                ? 'Tiền lệch của ca này đã ghi vào sổ quỹ.'
                : ghiQuy
                  ? 'Tiền mặt trên sổ quỹ đang khác tiền trong két. Đếm lại vẫn lệch thì bấm Ghi vào sổ quỹ.'
                  : 'Tiền mặt trên sổ quỹ đang khác tiền trong két. Người quản lý ghi phần lệch này ở menu Sổ quỹ, mục Kết ca.'}
            </p>
          )}
          <div className="hang-nut">
            {xong.tien_dem !== xong.tien_phai_co && ghiQuy && daGhi !== xong.id && (
              <NutGhiLech id={xong.id} nguoi={xong.nguoi} lech={xong.tien_dem - xong.tien_phai_co} xong={() => datDaGhi(xong.id)} />
            )}
            <button type="button" className="nut chinh" onClick={dong}>
              Xong
            </button>
            <button type="button" className="nut" onClick={() => datVuaKet('')}>
              Mở ca mới
            </button>
          </div>
        </section>
      )}
      {data && !c && !xong && (
        <>
          <p className="mo">Bạn chưa mở ca. Đếm tiền trong két rồi mở ca để cuối ca so được tiền.</p>
          <O ten="Tiền có sẵn trong két">
            <OSo gt={so} doi={dat} />
          </O>
          <button
            type="button"
            className="nut chinh"
            disabled={l.dang}
            onClick={() => l.chay(async () => (await gui('/api/ca', { tien_dau_ca: so }), bao('Đã mở ca'), dat(0), lai()))}
          >
            Mở ca
          </button>
        </>
      )}
      {c && (
        <>
          <div className="cap">
            <span>Mở lúc</span>
            <b>{gio(c.mo_luc)}</b>
            <span>Tiền đầu ca</span>
            <b>{vnd(c.tien_dau_ca)}</b>
            <span>Tiền mặt phải có</span>
            <b>{vnd(c.tien_phai_co)}</b>
          </div>
          {chuaGui > 0 && (
            <p className="loi" role="alert">
              Máy này còn {chuaGui} hóa đơn bán lúc mất mạng chưa gửi lên, nên tiền của các hóa đơn đó chưa nằm trong Tiền mặt phải có. Hãy gửi xong
              rồi mới kết ca, nếu không ca này sẽ thừa tiền và ca sau thiếu tiền.
            </p>
          )}
          <O ten="Tiền đếm được" bat>
            <OSo data-nhan-0 gt={daDem ? so : null} doi={dat} onInput={(e) => datDaDem(/\d/.test(e.currentTarget.value))} />
          </O>
          {daDem && (
            <div className="cap">
              <span>Lệch</span>
              <b className={lech ? 'am' : 'duong'}>{chuLech(lech)}</b>
            </div>
          )}
          {lech !== 0 && (
            <O ten="Lý do lệch" bat>
              <input value={lyDo} onChange={(e) => datLyDo(e.target.value)} />
            </O>
          )}
          <button type="button" className="nut chinh" disabled={l.dang || !daDem || (lech !== 0 && !lyDo.trim())} onClick={() => l.chay(ket)}>
            Kết ca
          </button>
        </>
      )}
      {!!data?.dong.length && (
        <Cuon>
          <table className="the-dt du-ten">
            <thead>
              <tr>
                <th>Người</th>
                <th>Mở ca</th>
                <th>Kết ca</th>
                <th className="so">Phải có</th>
                <th className="so">Đếm</th>
                <th className="so">Lệch</th>
              </tr>
            </thead>
            <tbody>
              {data.dong.slice(0, GAN_DAY).map((r) => (
                <tr key={r.id}>
                  <td className="ca-dong" data-ten="Người">
                    <NoiNguoi ten={r.nguoi} />
                  </td>
                  <td data-ten="Mở ca">{gio(r.mo_luc)}</td>
                  <td data-ten="Kết ca">{gio(r.ket_luc)}</td>
                  <td className="so" data-ten="Phải có">
                    {vnd(r.tien_phai_co)}
                  </td>
                  <td className="so" data-ten="Đếm">
                    {vnd(r.tien_dem)}
                  </td>
                  <td className="ca-dong so" data-ten="Lệch">
                    <span className={r.tien_dem !== r.tien_phai_co ? 'am' : ''}>{vnd(r.tien_dem - r.tien_phai_co)}</span>
                    {r.ly_do && (
                      <div className="mo nho">
                        <CauCoMa cau={r.ly_do} />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cuon>
      )}
      {(data?.dong.length ?? 0) > GAN_DAY && (
        <p className="mo">
          Trên đây là {GAN_DAY} ca kết gần nhất. {co('bao_cao.xem') && <LinkNoi toi="/ket-ca">Xem mọi ca</LinkNoi>}
        </p>
      )}
    </Hop>
  );
}
