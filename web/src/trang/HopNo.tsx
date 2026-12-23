import { useState } from 'react';
import { gui, vnd } from '../api.ts';
import { khoaNgau } from '../khoa.ts';
import { bao, Hop, O, OSo, Tich, useCo, useLenh } from '../ui.tsx';
import { useChi, useTraBang } from './TraBang.tsx';

/** Thu nợ của khách hoặc trả nợ nhà cung cấp. */
export function HopNo({ d, dong, xong }: { d: { id: string; ten: string; no: number; loai: string }; dong: () => void; xong: () => void }) {
  const khach = d.loai === 'khach';
  const duocGiam = useCo()('no.dieu_chinh');
  const [ck, datCk] = useState(0);
  // Chưa ai sửa ô số tiền thì nó luôn là phần nợ còn lại sau chiết khấu.
  const [soTay, dat] = useState<number | null>(null);
  const so = soTay ?? Math.max(d.no - ck, 0);
  const tra = useTraBang('tien_mat');
  const [ghi, datGhi] = useState('');
  const [khoa] = useState(() => khoaNgau());
  const con = d.no - so - ck;
  const [choDu, datChoDu] = useState(false);
  const l = useLenh();
  const chi = useChi<unknown>(() => (bao('Đã ghi thanh toán'), xong()));
  if (chi.hoi) return chi.hoi;
  return (
    <Hop
      ten={`${khach ? 'Thu nợ' : 'Trả nợ'} ${d.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || (!so && !ck) || (con < 0 && !choDu)}
          onClick={() =>
            l.chay(() =>
              chi.ghi((them) =>
                gui(`/api/doi-tac/${d.id}/thanh-toan`, {
                  khoa_lap: khoa,
                  so_tien: so,
                  chiet_khau: ck,
                  ...tra.gui,
                  ghi_chu: ghi,
                  cho_tra_truoc: choDu,
                  ...them,
                }),
              ),
            )
          }
        >
          {khach ? 'Thu tiền' : 'Trả tiền'}
        </button>
      }
    >
      <div className="luoi2">
        <O ten={khach ? 'Số tiền thu' : 'Số tiền trả'}>
          <OSo gt={so} toiDa={1e12} doi={dat} />
        </O>
        {duocGiam && (
          <O ten="Chiết khấu, giảm nợ không qua quỹ">
            <OSo gt={ck} toiDa={Math.max(d.no, 0)} doi={datCk} />
          </O>
        )}
        {tra.o('Phương thức')}
        <O ten="Ghi chú">
          <input value={ghi} onChange={(e) => datGhi(e.target.value)} />
        </O>
      </div>
      <div className="cap">
        <span>Nợ hiện tại</span>
        <b>{vnd(d.no)}</b>
        <span>{con < 0 ? 'Trả trước' : 'Còn lại'}</span>
        <b className={con < 0 ? 'am' : ''}>{vnd(Math.abs(con))}</b>
      </div>
      {con < 0 && <Tich ten="Số tiền lớn hơn nợ. Ghi phần dư là trả trước" co={choDu} doi={datChoDu} />}
    </Hop>
  );
}
