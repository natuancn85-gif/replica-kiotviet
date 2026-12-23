import { Download } from 'lucide-react';
import { useState } from 'react';
import type { HangCuaPhieu } from '../../../shared/kieu.ts';
import { gui, soLe } from '../api.ts';
import { docExcel, taiExcel } from '../excel.ts';
import { Cuon, Hop, useLenh } from '../ui.tsx';
import { coTheoDoi, type DongPhieu } from './dong-phieu.ts';
import { COT_KIEM, docDong, ghepHang, type KetQua } from './kiem-excel.ts';

export function KiemExcel({ dong, them }: { dong: () => void; them: (ds: DongPhieu[]) => void }) {
  const [kq, dat] = useState<KetQua | null>(null);
  const [ten, datTen] = useState('');
  const l = useLenh();
  const doc = (f: File | undefined) =>
    f &&
    l.chay(async () => {
      dat(null);
      datTen(f.name);
      const ds = docDong(await docExcel(f));
      const ma = [...new Set(ds.map((d) => (d.ma || d.vach).slice(0, 100)).filter(Boolean))];
      dat(ghepHang(ds, ma.length ? await gui<HangCuaPhieu[]>('/api/phieu/hang', { ma }) : []));
    });
  const theoLo = kq?.duoc.filter(coTheoDoi) ?? [];
  return (
    <Hop
      rong
      ten="Thêm hàng từ Excel"
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={l.dang || !kq?.duoc.length} onClick={() => them(kq!.duoc)}>
          Đưa {kq?.duoc.length ?? 0} mặt hàng vào phiếu
        </button>
      }
    >
      <div className="hang-nut">
        <button
          type="button"
          className="nut"
          onClick={() =>
            l.chay(() =>
              taiExcel('mau-kiem-kho', COT_KIEM, [
                ['HH000001', '', 120],
                ['', '8930000000012', 24.5],
              ]),
            )
          }
        >
          <Download size={16} />
          Tải file mẫu
        </button>
        <label className="nut chinh" style={{ position: 'relative' }}>
          Chọn file Excel
          <input
            type="file"
            accept=".xlsx"
            aria-label="Chọn file Excel"
            style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
            onChange={(e) => {
              doc(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {ten && <span className="mo">{ten}</span>}
      </div>
      <p className="mo">
        Mỗi dòng ghi mã hàng hoặc mã vạch và số đếm được. Ghi mã hàng thì đếm theo đơn vị cơ bản, ghi mã vạch thì đếm theo đơn vị của mã đó. Hàng đã
        có trong phiếu sẽ lấy số trong file.
      </p>
      {l.dang && <p>Đang đọc file</p>}
      {kq && (
        <p>
          <b className="duong">{soLe(kq.duoc.length)} mặt hàng đọc được.</b>
          {theoLo.length > 0 && ` ${theoLo.length} hàng theo lô, serial: mở nút lô ở từng dòng của phiếu để ghi rõ từng lô.`}
        </p>
      )}
      {!!kq?.loi.length && (
        <>
          <p className="loi" role="alert">
            {kq.loi.length} dòng không đưa vào phiếu được:
          </p>
          <Cuon style={{ maxHeight: '40vh' }}>
            <table>
              <thead>
                <tr>
                  <th>Dòng</th>
                  <th>Mã</th>
                  <th>Lý do</th>
                </tr>
              </thead>
              <tbody>
                {kq.loi.map((x) => (
                  <tr key={x.so}>
                    <td>{x.so}</td>
                    <td>{x.ma}</td>
                    <td className="am">{x.loi}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Cuon>
        </>
      )}
    </Hop>
  );
}
