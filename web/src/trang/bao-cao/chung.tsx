// Phần dùng chung của các màn báo cáo: biểu đồ cột, bảng cả kỳ, cột tiền và cột số lượng.
import { Download } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import type { DongTong } from '../../../../shared/kieu.ts';
import { lay, soLe, thamSo, useTai, vnd } from '../../api.ts';
import { baoLoi, type Cot, Cuon, LamMoiCtx, taiBang, useCo, useLenh } from '../../ui.tsx';
import { NoiDoiTac, NoiHang } from '../Noi.tsx';

export type PKy = { ky: [string, string] };
/** Doanh thu của một mốc: giờ là số, ngày là chữ. */
export type Moc = { moc: string | number; doanh_thu: number };

export const ngayNgan = (s: string) =>
  s
    .split('-')
    .reverse()
    .slice(0, s.length > 7 ? 2 : 3)
    .join('/');
/** Biểu đồ cột một dãy số. `ten` là tên của số đang vẽ. `rong`: ít cột mà tên dài, nên cột rộng hơn và bớt tên. */
export function CotDung({ ds, ten = 'doanh thu', rong }: { ds: { nhan: string; gt: number }[]; ten?: string; rong?: boolean }) {
  if (!ds.length) return <div className="trong-rong">Chưa có {ten} trong kỳ này</div>;
  const max = Math.max(...ds.map((d) => Math.abs(d.gt)), 1);
  const nac = Math.ceil(ds.length / (rong ? 6 : 8));
  return (
    <figure style={{ margin: 0 }} aria-label={`Biểu đồ ${ten}, cao nhất ${vnd(max)} đồng`}>
      <div className="mo nho">Cao nhất {vnd(max)} đ</div>
      <div className={`bd ${rong ? 'bd-rong' : ''}`} role="img" aria-label={ds.map((d) => `${d.nhan}: ${vnd(d.gt)}`).join(', ')}>
        {ds.map((d) => (
          <div
            key={d.nhan}
            className={d.gt < 0 ? 'thap' : ''}
            style={{ height: `${Math.max(1.5, (Math.abs(d.gt) / max) * 100)}%` }}
            title={`${d.nhan}: ${vnd(d.gt)} đ`}
          />
        ))}
      </div>
      <div style={{ display: 'flex', gap: 3 }} aria-hidden>
        {ds.map((d, i) => (
          <span
            key={d.nhan}
            className="mo nho"
            style={{ flex: 1, maxWidth: rong ? 96 : 48, minWidth: 4, textAlign: 'center', overflow: 'visible', whiteSpace: 'nowrap' }}
          >
            {i % nac === 0 ? d.nhan : ''}
          </span>
        ))}
      </div>
    </figure>
  );
}
/** Lấp các ngày không bán để trục thời gian đều. */
export function lapMoc(bd: Moc[], tu: string, den: string) {
  const m = new Map(bd.map((b) => [String(b.moc), b.doanh_thu]));
  if (tu === den) {
    const g = bd.map((b) => Number(b.moc));
    if (!g.length) return [];
    return Array.from({ length: Math.max(...g) - Math.min(...g) + 1 }, (_, i) => Math.min(...g) + i).map((h) => ({
      nhan: `${h}h`,
      gt: m.get(String(h)) ?? 0,
    }));
  }
  const kq = [];
  for (let d = new Date(tu); d <= new Date(den) && kq.length < 400; d.setUTCDate(d.getUTCDate() + 1)) {
    const k = d.toISOString().slice(0, 10);
    kq.push({ nhan: ngayNgan(k), gt: m.get(k) ?? 0 });
  }
  return m.size ? kq : [];
}

/** Khoảng ngày của số đang hiện. Vừa đổi kỳ mà số mới chưa về thì khác với kỳ đang chọn. */
export const kyCua = (url?: string | null): [string, string] => {
  const p = new URLSearchParams(url?.split('?')[1]);
  return [p.get('tu') ?? '', p.get('den') ?? ''];
};
export const DangTai = () => (
  <p className="mo" aria-busy="true">
    Đang tải
  </p>
);

/** Bảng hiện hết các dòng của kỳ, có dòng tổng ở đầu, in ra được đủ. `xuat` là cách lấy đủ dòng khi ghi ra file, không có thì ghi những dòng đang hiện. */
export function BangTinh<T extends { ten?: string; ma?: string; id?: string | null }>({
  cot,
  d,
  loi,
  cu,
  file,
  xuat,
  rong = 'Không có số liệu trong kỳ',
}: {
  cot: Cot<T>[];
  d?: { dong: T[]; tong: DongTong; tong_so?: number };
  loi?: string;
  /** Số đang hiện là của kỳ trước. */
  cu: boolean;
  file: string;
  xuat?: () => Promise<T[]>;
  rong?: string;
}) {
  const { chay, dang } = useLenh();
  if (loi) return <p className="loi">{loi}</p>;
  if (!d) return <DangTai />;
  const lop = `khoi ${cu ? 'so-cu' : ''}`;
  if (!d.dong.length)
    return (
      <div className={`${lop} trong-rong`} aria-busy={cu}>
        {rong}
      </div>
    );
  const hien = cot.filter((c) => !c.an);
  const conNua = (d.tong_so ?? 0) - d.dong.length;
  return (
    <div className={lop} style={{ padding: 0 }} aria-busy={cu}>
      <Cuon>
        <table className="the-dt du-ten">
          <thead>
            <tr>
              {hien.map((c) => (
                <th key={c.ten} className={c.so ? 'so' : ''}>
                  {c.ten}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="tong">
              {hien.map((c, i) => (
                <td key={c.ten} className={c.so ? 'so' : 'ca-dong'} data-ten={c.ten}>
                  {c.tong ? c.tong(d.tong) : i ? '' : 'Tổng'}
                </td>
              ))}
            </tr>
            {d.dong.map((r, i) => (
              <tr key={r.id ?? `${r.ma ?? r.ten}${i}`}>
                {hien.map((c) => (
                  <td key={c.ten} className={c.so ? 'so' : 'ca-dong'} data-ten={c.ten}>
                    {c.ve(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      <div className="phan-trang">
        <span className="mo">
          {conNua > 0 ? `Đang hiện ${vnd(d.dong.length)} trong ${vnd(d.tong_so)} dòng. Xuất file để có đủ` : `${vnd(d.dong.length)} dòng`}
        </span>
        <button
          type="button"
          className="nut day khong-in"
          disabled={cu || dang}
          onClick={() => chay(async () => taiBang(file, cot, xuat ? await xuat() : d.dong))}
        >
          <Download size={16} />
          Xuất file
        </button>
      </div>
    </div>
  );
}

type CaKy<T> = { dong: T[]; tong: DongTong; tong_so: number };
/** Màn chỉ kéo về chừng này dòng để xem và in; nhiều hơn thì xuất file. */
const TOI_DA = 1000;
const MOT_LAN = 200;
/** Danh sách của kỳ, hiện hết trên một trang để in ra được đủ. Mỗi lần hỏi máy chủ 200 dòng. */
export function BangCaKy<T extends { id: string }>({
  url,
  loc,
  cot,
  file,
  tren,
}: {
  url: string;
  loc: Record<string, unknown>;
  cot: Cot<T>[];
  file: string;
  /** Phần đứng trên bảng, vẽ từ câu trả lời của máy chủ. */
  tren?: (d: CaKy<T> & Record<string, unknown>) => ReactNode;
}) {
  const goc = `${url}?${thamSo(loc)}`;
  const { data, loi, cu, lai, url: daTai } = useTai<CaKy<T> & Record<string, unknown>>(`${goc}&co=${MOT_LAN}`);
  const [them, datThem] = useState<{ goc: string; dong: T[] }>({ goc: '', dong: [] });
  const dung = data && daTai === `${goc}&co=${MOT_LAN}` ? data : undefined;
  useEffect(() => {
    if (!dung || dung.tong_so <= MOT_LAN) return;
    let con = true;
    void (async () => {
      const dong: T[] = [];
      for (let p = 2; (p - 1) * MOT_LAN < Math.min(dung.tong_so, TOI_DA); p++) {
        const r = await lay<CaKy<T>>(`${goc}&co=${MOT_LAN}&trang=${p}`);
        if (!con) return;
        dong.push(...r.dong);
      }
      datThem({ goc, dong });
    })().catch(baoLoi);
    return () => {
      con = false;
    };
  }, [dung, goc]);
  const co = useCo();
  if (loi) return <p className="loi">{loi}</p>;
  if (!data) return <DangTai />;
  const du = them.goc === goc ? [...data.dong, ...them.dong] : data.dong;
  // Đang kéo tiếp các dòng sau thì cả khối mang aria-busy, nút In chờ tới khi đủ.
  const dangKeo = !dung || (dung.tong_so > MOT_LAN && them.goc !== goc);
  return (
    <LamMoiCtx.Provider value={lai}>
      {tren?.(data)}
      <BangTinh<T>
        cot={cot}
        d={{ ...data, dong: du }}
        cu={cu || dangKeo}
        file={file}
        xuat={
          co('du_lieu.xuat')
            ? async () => {
                const het: T[] = [];
                for (let p = 1; ; p++) {
                  const r = await lay<CaKy<T>>(`${goc}&co=5000&trang=${p}`);
                  het.push(...r.dong);
                  if (r.dong.length < 5000) return het;
                }
              }
            : undefined
        }
      />
    </LamMoiCtx.Provider>
  );
}
/** Dãy ô số lớn ở đầu báo cáo. */
export const TheSo = ({ ds }: { ds: [string, ReactNode][] }) => (
  <div className="the-so">
    {ds.map(([t, n]) => (
      <div key={t} className="khoi">
        <span className="mo">{t}</span>
        <b>{n}</b>
      </div>
    ))}
  </div>
);

/** Dòng có ô số tên K; ô bị giấu thì không có. */
export type CoO<K extends string> = { [P in K]?: number | string | null };
export const tien = <K extends string>(ten: string, k: K): Cot<CoO<K>> => ({
  ten,
  so: true,
  ve: (r) => vnd(r[k]),
  tong: (t) => vnd(t[k]),
  csv: (r) => r[k],
});
/** Mã hàng và tên người bấm vào thì mở đúng hồ sơ đó. File xuất ra vẫn ghi chữ. */
export const cotMaHang = (o: { an?: boolean } = {}): Cot<{ ma?: string | null }> => ({
  ten: 'Mã hàng',
  ve: (r) => <NoiHang ma={r.ma} ten={r.ma} />,
  csv: (r) => r.ma,
  ...o,
});
export const cotTenHang = (o: Partial<Cot<{ ma?: string | null; ten: string }>> = {}): Cot<{ ma?: string | null; ten: string }> => ({
  ten: 'Tên hàng',
  ve: (r) => <NoiHang ma={r.ma} ten={r.ten} />,
  csv: (r) => r.ten,
  ...o,
});
export const cotNguoi = <T,>(ten: string, loai: string, doc: (r: T) => { ma?: string | null; ten: string }, o: Partial<Cot<T>> = {}): Cot<T> => ({
  ten,
  ve: (r) => <NoiDoiTac loai={loai} ma={doc(r).ma} ten={doc(r).ten} />,
  csv: (r) => doc(r).ten,
  ...o,
});
export const luong = <K extends string>(ten: string, k: K): Cot<CoO<K>> => ({
  ten,
  so: true,
  ve: (r) => soLe(r[k]),
  tong: (t) => soLe(t[k]),
  csv: (r) => Number(r[k]),
});
