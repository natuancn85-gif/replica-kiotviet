// Đưa số đếm từ tệp Excel vào phiếu kiểm kho.
import { Download } from 'lucide-react';
import { useState } from 'react';
import type { HangCuaPhieu } from '../../../shared/kieu.ts';
import { gui, soLe } from '../api.ts';
import { docExcel, taiExcel } from '../excel.ts';
import { Cuon, Hop, useLenh } from '../ui.tsx';
import { coTheoDoi, type DongPhieu, tuHang } from './dong-phieu.ts';

const COT = ['Mã hàng', 'Mã vạch', 'Số đếm'];
const gon = (s: unknown) =>
  String(s ?? '')
    .normalize('NFC')
    .trim();
const thuong = (s: unknown) => gon(s).toLowerCase();
interface DongTep {
  so: number;
  ma: string;
  vach: string;
  dem: number | null;
}
interface KetQua {
  duoc: DongPhieu[];
  loi: { so: number; ma: string; loi: string }[];
}

/** Ô kiểu số, hoặc chữ viết số thường như 12 hay 12,5. Chữ có dấu chấm thì không đoán là nghìn hay số lẻ. */
function docSo(v: unknown): number | null {
  const n = typeof v === 'number' ? v : /^\d+(,\d{1,3})?$/.test(gon(v)) ? Number(gon(v).replace(',', '.')) : -1;
  return n >= 0 && n <= 1e6 && Number.isInteger(Number((n * 1000).toPrecision(12))) ? n : null;
}
function docDong(o: unknown[][]): DongTep[] {
  const dau = (o[0] ?? []).map(thuong);
  const [ma, vach, dem] = COT.map((t) => dau.indexOf(thuong(t))) as [number, number, number];
  if (dem < 0 || (ma < 0 && vach < 0))
    throw new Error('Dòng đầu của file phải có cột "Số đếm" và cột "Mã hàng" hoặc "Mã vạch". Hãy tải file mẫu về rồi điền vào');
  const ds = o
    .slice(1)
    .map((d, i) => ({ so: i + 2, ma: gon(d[ma]), vach: gon(d[vach]), dem: docSo(d[dem]) }))
    .filter((_, i) => o[i + 1]!.some((v) => gon(v)));
  if (!ds.length) throw new Error('File không có dòng hàng nào');
  if (ds.length > 1000) throw new Error('Một phiếu nhận nhiều nhất 1.000 dòng. Hãy chia file ra nhiều phiếu');
  return ds;
}

/** Ghép từng dòng của tệp với hàng tìm được. Mã hàng là đơn vị cơ bản, mã vạch là đúng đơn vị của mã đó. */
export function ghepHang(ds: DongTep[], hang: HangCuaPhieu[]): KetQua {
  const loi: KetQua['loi'] = [];
  const duoc = new Map<string, { so: number; d: DongPhieu }>();
  for (const x of ds) {
    const sai = (cau: string) => loi.push({ so: x.so, ma: x.ma || x.vach, loi: cau });
    if (!x.ma && !x.vach) sai('Chưa có mã hàng hoặc mã vạch');
    else if (x.dem === null) sai('Số đếm phải là số từ 0 trở lên, tối đa 3 số lẻ');
    else {
      const h = x.ma ? hang.find((k) => k.la_goc && thuong(k.ma) === thuong(x.ma)) : hang.find((k) => thuong(k.ma_vach) === thuong(x.vach));
      const cu = h && duoc.get(h.hang_hoa_id);
      if (!h) sai(x.ma ? 'Không có hàng đang bán nào mang mã này' : 'Không có hàng đang bán nào mang mã vạch này');
      else if (h.loai !== 'hang') sai(`${h.ten} là dịch vụ hoặc combo, không có tồn kho để kiểm`);
      else if (cu) sai(`${h.ten} đã có ở dòng ${cu.so}. Hãy gộp về một dòng`);
      else duoc.set(h.hang_hoa_id, { so: x.so, d: tuHang(h, x.dem) });
    }
  }
  return { duoc: [...duoc.values()].map((x) => x.d), loi };
}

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
              taiExcel('mau-kiem-kho', COT, [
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
