import { Printer, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { Hang, HangCuaPhieu, PhieuDayDu } from '../../../shared/kieu.ts';
import { svgMaVach } from '../../../shared/ma-vach.ts';
import { XemGiay } from '../anh-svg.tsx';
import { gui, lay, thamSo, vnd } from '../api.ts';
import { an, inPhieu } from '../in.ts';
import { baoLoi, Cuon, GoiY, type HangTim, O, OSo, Tich, useToi, veHang } from '../ui.tsx';

/** Khổ giấy: rộng, cao trang; số tem một hàng; cỡ tem; lề. Đơn vị mm. */
const KHO: Record<string, { ten: string; trang: string; cot: number; rong: number; cao: number; le: string; ho: number }> = {
  c2: { ten: 'Giấy cuộn, 2 tem một hàng (35 × 22 mm)', trang: '72mm 22mm', cot: 2, rong: 35, cao: 22, le: '0', ho: 2 },
  c3: { ten: 'Giấy cuộn, 3 tem một hàng (35 × 22 mm)', trang: '109mm 22mm', cot: 3, rong: 35, cao: 22, le: '0', ho: 2 },
  c1: { ten: 'Giấy cuộn, 1 tem một hàng (50 × 30 mm)', trang: '50mm 30mm', cot: 1, rong: 50, cao: 30, le: '0', ho: 0 },
  a4: { ten: 'Giấy A4 đề can, 65 tem (38 × 21 mm)', trang: 'A4', cot: 5, rong: 38, cao: 21.2, le: '10.7mm 5mm', ho: 2.5 },
};
type HangTem = Pick<HangTim, 'don_vi_id' | 'ma' | 'ten' | 'don_vi' | 'gia_ban'> & { ma_vach?: string | null };
interface Tem {
  h: HangTem;
  so: number;
}
/** Hàng của một phiếu nhập, mỗi món đủ số tem dán cho số vừa nhập. Hàng cân lẻ thì làm tròn lên. */
async function temCuaPhieu(id: string): Promise<Tem[]> {
  const { dong } = await lay<PhieuDayDu>(`/api/chung-tu/${id}`);
  const hang = await gui<HangCuaPhieu[]>('/api/phieu/hang', { hang: [...new Set(dong.map((d) => d.hang_hoa_id))] });
  const so = new Map<string, number>();
  for (const d of dong) so.set(d.don_vi_id, (so.get(d.don_vi_id) ?? 0) + Number(d.so_luong));
  return hang.flatMap((h) => {
    const n = so.get(h.don_vi_id);
    return n ? [{ h, so: Math.min(1000, Math.ceil(n)) }] : [];
  });
}
/** Phần của một mặt hàng cần để in tem, khi mang nhiều hàng từ trang Hàng hóa sang. */
export const choTem = ({ don_vi_id, ma, ten, don_vi, gia_ban, ma_vach }: Hang): HangTem => ({ don_vi_id, ma, ten, don_vi, gia_ban, ma_vach });
interface Hien {
  ten: boolean;
  gia: boolean;
  cua_hang: boolean;
}

function trangTem(ds: Tem[], k: string, hien: Hien, cuaHang: string) {
  const g = KHO[k]!;
  const tem = ds.flatMap(({ h, so }) => {
    const m = h.ma_vach || h.ma;
    const o = `<div class="t">${hien.cua_hang ? `<i>${an(cuaHang)}</i>` : ''}${hien.ten ? `<b>${an(h.ten)}</b>` : ''}<div class="v">${svgMaVach(m)}</div><span>${an(m)}</span>${hien.gia ? `<strong>${vnd(h.gia_ban)} đ/${an(h.don_vi)}</strong>` : ''}</div>`;
    return Array<string>(so).fill(o);
  });
  const moi = k === 'a4' ? 65 : g.cot;
  const trang = Array.from({ length: Math.ceil(tem.length / moi) }, (_, i) => `<section>${tem.slice(i * moi, (i + 1) * moi).join('')}</section>`);
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Tem mã vạch</title><style>@page { size: ${g.trang}; margin: 0; } * { box-sizing: border-box; } body { margin: 0; font: 7pt/1.15 'Be Vietnam Pro', Arial, sans-serif; color: #000; }
    section { display: grid; grid-template-columns: repeat(${g.cot}, ${g.rong}mm); grid-auto-rows: ${g.cao}mm; column-gap: ${g.ho}mm; padding: ${g.le}; break-after: page; } section:last-child { break-after: auto; }
    .t { padding: 1mm; overflow: hidden; display: flex; flex-direction: column; align-items: center; text-align: center; } .t b { font-weight: 600; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; flex: none; } .t i { font-style: normal; font-size: 6pt; white-space: nowrap; } .v { flex: 1; min-height: 5mm; width: 100%; } .v svg { display: block; } .t strong { font-size: 8.5pt; }</style></head><body>${trang.join('')}</body></html>`;
}

export function InTem() {
  const toi = useToi();
  const [ts] = useSearchParams();
  const mang = (useLocation().state as { hang?: HangTem[] } | null)?.hang;
  const [ds, dat] = useState<Tem[]>(() => (mang ?? []).map((h) => ({ h, so: 1 })));
  const [kho, datKho] = useState(() => (KHO[localStorage.getItem('sq.tem') ?? ''] ? localStorage.getItem('sq.tem')! : 'c2'));
  const [hien, datHien] = useState<Hien>({ ten: true, gia: true, cua_hang: false });
  const them = (h: HangTim) =>
    dat((x) =>
      x.some((t) => t.h.don_vi_id === h.don_vi_id)
        ? x.map((t) => (t.h.don_vi_id === h.don_vi_id ? { ...t, so: t.so + 1 } : t))
        : [...x, { h, so: 1 }],
    );
  const san = ts.get('hang');
  useEffect(() => {
    if (san)
      lay<HangTim[]>(`/api/hang-hoa/tim?${thamSo({ q: san })}`).then((r) => {
        const h = r[0];
        // Mạng chậm thì có thể đã thêm món khác trong lúc chờ: giữ các món đó.
        if (h) dat((x) => (x.some((t) => t.h.don_vi_id === h.don_vi_id) ? x : [{ h, so: 1 }, ...x]));
      }, baoLoi);
  }, [san]);
  const phieu = ts.get('phieu');
  useEffect(() => {
    if (phieu) temCuaPhieu(phieu).then((r) => dat((x) => [...r.filter((t) => !x.some((y) => y.h.don_vi_id === t.h.don_vi_id)), ...x]), baoLoi);
  }, [phieu]);
  const tong = ds.reduce((a, t) => a + t.so, 0);
  const g = KHO[kho]!;
  return (
    <main className="trang">
      <div className="tua">
        <h1>In tem mã vạch</h1>
      </div>
      <div className="phieu">
        <div className="khoi">
          <GoiY<HangTim> goiY="Tìm hàng để in tem" url={(q) => `/api/hang-hoa/tim?${thamSo({ q })}`} ve={veHang} chon={them} nhanh />
          {ds.length > 0 && (
            <Cuon style={{ marginTop: 12 }}>
              <table className="the-dt the-lap">
                <thead>
                  <tr>
                    <th>Mã in trên tem</th>
                    <th>Tên hàng</th>
                    <th>Đơn vị</th>
                    <th className="so">Giá</th>
                    <th className="so">Số tem</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {ds.map((t) => (
                    <tr key={t.h.don_vi_id}>
                      <td data-ten="Mã in trên tem">{t.h.ma_vach || t.h.ma}</td>
                      <td className="ca-dong">{t.h.ten}</td>
                      <td className="an-dt">{t.h.don_vi}</td>
                      <td className="so" data-ten={`Giá (${t.h.don_vi})`}>
                        {vnd(t.h.gia_ban)}
                      </td>
                      <td className="so nhap-dt" data-ten="Số tem">
                        <OSo
                          aria-label={`Số tem ${t.h.ten}`}
                          className="o-hep"
                          gt={t.so}
                          toiDa={1000}
                          doi={(so) => dat((x) => x.map((y) => (y.h.don_vi_id === t.h.don_vi_id ? { ...y, so } : y)))}
                        />
                      </td>
                      <td className="xoa-dt">
                        <button
                          type="button"
                          className="nut trong"
                          aria-label={`Bỏ ${t.h.ten}`}
                          onClick={() => dat((x) => x.filter((y) => y.h.don_vi_id !== t.h.don_vi_id))}
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Cuon>
          )}
          {!ds.length && <div className="trong-rong">Chưa chọn hàng nào. Hàng chưa có mã vạch thì tem in mã hàng, máy quét vẫn đọc được.</div>}
        </div>
        <div className="khoi cot">
          <O ten="Khổ tem">
            <select value={kho} onChange={(e) => (datKho(e.target.value), localStorage.setItem('sq.tem', e.target.value))}>
              {Object.entries(KHO).map(([k, x]) => (
                <option key={k} value={k}>
                  {x.ten}
                </option>
              ))}
            </select>
          </O>
          <Tich ten="In tên hàng" co={hien.ten} doi={(ten) => datHien({ ...hien, ten })} />
          <Tich ten="In giá bán" co={hien.gia} doi={(gia) => datHien({ ...hien, gia })} />
          <Tich ten="In tên cửa hàng" co={hien.cua_hang} doi={(cua_hang) => datHien({ ...hien, cua_hang })} />
          {ds[0] && (
            <div>
              <p className="mo">Tem mẫu, đúng tỉ lệ</p>
              <XemGiay
                title="Xem trước tem"
                style={{ border: '1px solid var(--border)', width: `${g.rong}mm`, height: `${g.cao}mm`, background: '#fff', display: 'block' }}
                html={trangTem([{ h: ds[0].h, so: 1 }], kho, hien, toi.thiet_lap.ten_cua_hang).replace(`padding: ${g.le}`, 'padding: 0')}
              />
            </div>
          )}
          <button
            type="button"
            className="nut chinh"
            disabled={!tong || tong > 5000}
            data-thieu={tong ? 'Mỗi lần in nhiều nhất 5.000 tem' : 'Chưa có tem nào. Hãy tìm hàng rồi gõ số tem cần in'}
            onClick={() => void inPhieu(trangTem(ds, kho, hien, toi.thiet_lap.ten_cua_hang)).catch(baoLoi)}
          >
            <Printer size={16} />
            In {vnd(tong)} tem
          </button>
          <p className="mo nho">Trong hộp in của trình duyệt, chọn đúng máy in tem, đặt Lề là Không có và Tỷ lệ là 100.</p>
        </div>
      </div>
    </main>
  );
}
