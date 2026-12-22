import { useState } from 'react';
import { gio, gui, useTai, vnd } from '../api.ts';
import { bao, Cuon, Hop, O, OSo, useLenh } from '../ui.tsx';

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

export function HopCa({ dong }: { dong: () => void }) {
  const { data, loi, lai } = useTai<{ dang: CaDang | null; dong: CaDaKet[] }>('/api/ca');
  const [so, dat] = useState(0);
  const [lyDo, datLyDo] = useState('');
  const l = useLenh();
  const c = data?.dang;
  const lech = c ? so - c.tien_phai_co : 0;
  return (
    <Hop ten="Ca làm việc" dong={dong}>
      {loi && <p className="loi">{loi}</p>}
      {data && !c && (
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
          <O ten="Tiền đếm được">
            <OSo gt={so} doi={dat} />
          </O>
          <div className="cap">
            <span>Lệch</span>
            <b className={lech ? 'am' : 'duong'}>{vnd(lech)}</b>
          </div>
          {lech !== 0 && (
            <O ten="Lý do lệch" bat>
              <input value={lyDo} onChange={(e) => datLyDo(e.target.value)} />
            </O>
          )}
          <button
            type="button"
            className="nut chinh"
            disabled={l.dang || (lech !== 0 && !lyDo.trim())}
            onClick={() =>
              l.chay(async () => (await gui('/api/ca/ket', { tien_dem: so, ly_do: lyDo }), bao('Đã kết ca'), dat(0), datLyDo(''), lai()))
            }
          >
            Kết ca
          </button>
        </>
      )}
      {!!data?.dong.length && (
        <Cuon>
          <table>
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
              {data.dong.slice(0, 20).map((r) => (
                <tr key={r.id}>
                  <td>{r.nguoi}</td>
                  <td>{gio(r.mo_luc)}</td>
                  <td>{gio(r.ket_luc)}</td>
                  <td className="so">{vnd(r.tien_phai_co)}</td>
                  <td className="so">{vnd(r.tien_dem)}</td>
                  <td className={`so ${r.tien_dem !== r.tien_phai_co ? 'am' : ''}`} title={r.ly_do}>
                    {vnd(r.tien_dem - r.tien_phai_co)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cuon>
      )}
    </Hop>
  );
}
