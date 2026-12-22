import { ChevronDown, ChevronUp, Download, Search, X } from 'lucide-react';
import { createContext, Fragment, type InputHTMLAttributes, type ReactNode, useContext, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DongTong } from '../../shared/kieu.ts';
import type { Quyen } from '../../shared/quyen.ts';
import { type Dong, KY, lay, soLe, type Toi, thamSo, useTai, vnd } from './api.ts';
import { taiExcel } from './excel.ts';

export const ToiCtx = createContext<{ toi: Toi; lai: () => Promise<void> }>(null!);
export const useToi = () => useContext(ToiCtx).toi;
export const useCo = () => {
  const t = useToi();
  return (...q: Quyen[]) => q.some((x) => t.quyen.includes(x));
};

// ---------------------------------------------------------------- báo tin
let them: (cau: string, sai?: boolean) => void = () => undefined;
export const bao = (cau: string) => them(cau);
export const baoLoi = (e: unknown) => them((e as Error).message, true);
export function KhungBao() {
  const [ds, dat] = useState<{ id: number; cau: string; sai?: boolean }[]>([]);
  const khung = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let n = 0;
    them = (cau, sai) => {
      const id = ++n;
      dat((x) => [...x.slice(-3), { id, cau, sai }]);
      setTimeout(() => dat((x) => x.filter((y) => y.id !== id)), sai ? 8000 : 4000);
    };
  }, []);
  // popover nằm trên cả hộp thoại đang mở; mở lại để luôn ở trên cùng.
  useEffect(() => {
    const k = khung.current!;
    if (k.matches(':popover-open')) k.hidePopover();
    if (ds.length) k.showPopover();
  }, [ds]);
  return (
    <div className="bao" popover="manual" ref={khung} aria-live="polite">
      {ds.map((d) => (
        <div key={d.id} className={d.sai ? 'sai' : ''} role={d.sai ? 'alert' : 'status'}>
          {d.cau}
        </div>
      ))}
    </div>
  );
}

/** Chạy một lệnh: khóa nút trong lúc chờ, báo lỗi nếu hỏng. */
export function useLenh() {
  const [dang, dat] = useState(false);
  const khoa = useRef(false);
  const chay = async (viec: () => Promise<unknown>) => {
    if (khoa.current) return;
    khoa.current = true;
    dat(true);
    try {
      await viec();
    } catch (e) {
      baoLoi(e);
    } finally {
      khoa.current = false;
      dat(false);
    }
  };
  return { dang, chay };
}

// ---------------------------------------------------------------- hộp thoại
export function Hop({ ten, dong, children, duoi, rong }: { ten: string; dong: () => void; children: ReactNode; duoi?: ReactNode; rong?: boolean }) {
  const r = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = r.current!;
    d.showModal();
    (d.querySelector<HTMLElement>('.than input, .than select, .than textarea') ?? d.querySelector<HTMLElement>('.duoi button'))?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog ref={r} className={rong ? 'rong' : ''} aria-labelledby={id} onCancel={(e) => (e.preventDefault(), dong())}>
      <div className="tren">
        <h2 id={id} style={{ margin: 0 }}>
          {ten}
        </h2>
        <button type="button" className="nut trong day" onClick={dong} aria-label="Đóng">
          <X size={18} />
        </button>
      </div>
      <div className="than">{children}</div>
      {duoi && <div className="duoi">{duoi}</div>}
    </dialog>
  );
}
/** `canLyDo`: bắt ghi lý do, dùng cho việc hủy để sau này còn tra lại. */
export function XacNhan({
  cau,
  nut,
  dong,
  lam,
  canLyDo,
}: {
  cau: string;
  nut: string;
  dong: () => void;
  lam: (lyDo: string) => Promise<unknown>;
  canLyDo?: boolean;
}) {
  const l = useLenh();
  const [lyDo, datLyDo] = useState('');
  return (
    <Hop
      ten="Xác nhận"
      dong={dong}
      duoi={
        <>
          <button type="button" className="nut" onClick={dong}>
            Quay lại
          </button>
          <button
            type="button"
            className="nut nguy"
            disabled={l.dang || (canLyDo && lyDo.trim().length < 3)}
            onClick={() => l.chay(async () => (await lam(lyDo.trim()), dong()))}
          >
            {nut}
          </button>
        </>
      }
    >
      <p>{cau}</p>
      {canLyDo && (
        <O ten="Lý do" bat>
          <input value={lyDo} maxLength={200} placeholder="Ví dụ: khách đổi ý, nhập nhầm số lượng" onChange={(e) => datLyDo(e.target.value)} />
        </O>
      )}
    </Hop>
  );
}

// ---------------------------------------------------------------- ô nhập
export const O = ({ ten, bat, children }: { ten: string; bat?: boolean; children: ReactNode }) => (
  // biome-ignore lint/a11y/noLabelWithoutControl: ô nhập nằm trong children nên máy không thấy; axe kiểm trên trang thật
  <label className={`o ${bat ? 'bat' : ''}`}>
    <span>{ten}</span>
    {children}
  </label>
);
export const Tich = ({ ten, co, doi, khoa }: { ten: ReactNode; co: boolean; doi: (v: boolean) => void; khoa?: boolean }) => (
  <label className="dong-o">
    <input type="checkbox" checked={co} disabled={khoa} onChange={(e) => doi(e.target.checked)} />
    <span>{ten}</span>
  </label>
);

/** Ô số kiểu Việt Nam: chấm phân nghìn, phẩy số lẻ. `le` là số chữ số lẻ tối đa. */
export function OSo({
  gt,
  doi,
  le = 0,
  toiDa,
  xong,
  ...con
}: { gt: number | null; doi: (n: number) => void; le?: number; toiDa?: number; xong?: () => void } & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange'
>) {
  const hien = (n: number | null) => soLe(n, le);
  const [chu, dat] = useState<string | null>(null);
  return (
    <input
      {...con}
      className={`so ${con.className ?? ''}`}
      inputMode={le ? 'decimal' : 'numeric'}
      autoComplete="off"
      value={chu ?? hien(gt)}
      onFocus={(e) => (e.target.select(), con.onFocus?.(e))}
      onBlur={(e) => (dat(null), con.onBlur?.(e))}
      onKeyDown={(e) => {
        con.onKeyDown?.(e);
        if (e.key === 'Enter' && xong && !e.defaultPrevented) e.preventDefault(), xong();
      }}
      onChange={(e) => {
        const tho = e.target.value.replace(le ? /[^\d,]/g : /\D/g, '');
        const [nguyen = '', ...thap] = tho.split(',');
        let n = Number(`${nguyen || 0}.${thap.join('').slice(0, le) || 0}`);
        if (toiDa !== undefined && n > toiDa) n = toiDa;
        const phan = thap.length ? `,${thap.join('').slice(0, le)}` : '';
        dat(tho === '' ? '' : toiDa !== undefined && n === toiDa ? hien(n) : vnd(nguyen || 0) + phan);
        doi(n);
      }}
    />
  );
}

export function useCho<T>(v: T, ms = 220): T {
  const [x, dat] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => dat(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return x;
}
export const OTim = ({ gt, doi, goiY }: { gt: string; doi: (s: string) => void; goiY: string }) => (
  <div className="tim" style={{ flex: '1 1 240px', maxWidth: 420 }}>
    <Search size={16} />
    <input type="search" value={gt} onChange={(e) => doi(e.target.value)} placeholder={goiY} aria-label={goiY} />
  </div>
);

export function ChonKy({
  ky,
  doi,
  macDinh = ['hom_nay', 'hom_qua', 'bay_ngay', 'thang_nay', 'thang_truoc', 'tat_ca'],
}: {
  ky: [string, string];
  doi: (k: [string, string]) => void;
  macDinh?: string[];
}) {
  const dang = macDinh.find((k) => KY[k]![1]().join() === ky.join()) ?? 'tuy_chon';
  return (
    <>
      <O ten="Thời gian">
        <select value={dang} onChange={(e) => e.target.value !== 'tuy_chon' && doi(KY[e.target.value]![1]())}>
          {macDinh.map((k) => (
            <option key={k} value={k}>
              {KY[k]![0]}
            </option>
          ))}
          <option value="tuy_chon">Tùy chọn</option>
        </select>
      </O>
      <O ten="Từ ngày">
        <input type="date" value={ky[0]} max={ky[1] || undefined} onChange={(e) => doi([e.target.value, ky[1]])} />
      </O>
      <O ten="Đến ngày">
        <input type="date" value={ky[1]} min={ky[0] || undefined} onChange={(e) => doi([ky[0], e.target.value])} />
      </O>
    </>
  );
}

// ---------------------------------------------------------------- ô tìm có gợi ý
export function GoiY<T>({
  goiY,
  url,
  ve,
  chon,
  o,
  them: nutThem,
  tuXoa = true,
  nhanh,
  id,
}: {
  goiY: string;
  url: (q: string) => string;
  ve: (r: T) => ReactNode;
  chon: (r: T) => void;
  o?: React.RefObject<HTMLInputElement | null>;
  them?: (q: string) => void;
  tuXoa?: boolean;
  /** Tra ngay khi Enter mà gợi ý chưa về (máy quét gõ rất nhanh). */ nhanh?: boolean;
  id?: string;
}) {
  const ma = useId();
  const [q, datQ] = useState('');
  const [mo, datMo] = useState(false);
  const [i, datI] = useState(0);
  const cho = useCho(q);
  const { data, dang, loi, url: daTai } = useTai<T[] | { dong: T[] }>(mo && cho.trim() ? url(cho.trim()) : null);
  // Chỉ bày kết quả của đúng chữ đang gõ, để không bấm nhầm hàng của lần tìm trước.
  const moi = daTai === url(q.trim());
  const ds = data && moi ? (Array.isArray(data) ? data : data.dong) : [];
  const lay1 = (r: T) => {
    chon(r);
    if (tuXoa) datQ('');
    datMo(false);
    datI(0);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: khung chỉ bắt sự kiện nổi lên từ nút, đường dẫn bên trong; các nút đó đều dùng được bằng bàn phím
    <div className="tim" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && datMo(false)}>
      <Search size={16} />
      <input
        id={id}
        ref={o}
        value={q}
        placeholder={goiY}
        aria-label={goiY}
        autoComplete="off"
        role="combobox"
        aria-expanded={mo && !!q.trim()}
        aria-controls={`${ma}ds`}
        onChange={(e) => (datQ(e.target.value), datMo(true), datI(0))}
        onFocus={() => datMo(true)}
        onKeyDown={async (e) => {
          if (e.key === 'ArrowDown') e.preventDefault(), datI((x) => Math.min(x + 1, ds.length - 1));
          else if (e.key === 'ArrowUp') e.preventDefault(), datI((x) => Math.max(x - 1, 0));
          else if (e.key === 'Escape' && mo && q) e.preventDefault(), e.stopPropagation(), datMo(false);
          else if (e.key === 'Enter' && q.trim()) {
            e.preventDefault();
            if (moi && ds[i]) return lay1(ds[i]);
            if (!nhanh) return;
            const chu = q.trim();
            datQ('');
            datMo(false);
            try {
              const r = await lay<(T & { trung_ma?: boolean })[]>(url(chu));
              // Mã đọc thiếu số có thể khớp nhiều hàng: chỉ tự thêm khi chắc chắn.
              const chac = r[0]?.trung_ma || r.length === 1 ? r[0] : undefined;
              if (chac) lay1(chac);
              else if (!r.length) baoLoi(new Error(`Không thấy hàng "${chu}"`));
              else datQ(chu), datMo(true);
            } catch (x) {
              baoLoi(x);
              datQ(chu);
            }
          }
        }}
      />
      {mo && q.trim() && (
        <div className="goi-y" role="listbox" id={`${ma}ds`} aria-label={goiY}>
          {ds.map((r, k) => (
            <button
              type="button"
              key={k}
              role="option"
              aria-selected={k === i}
              className={k === i ? 'dang' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => lay1(r)}
            >
              {ve(r)}
            </button>
          ))}
          {!ds.length && <div className="trong-rong">{loi ?? (dang || !moi ? 'Đang tìm' : 'Không thấy kết quả')}</div>}
          {nutThem && moi && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => (nutThem(q.trim()), datQ(''), datMo(false))}>
              <b style={{ color: 'var(--accent)' }}>+ Thêm mới "{q.trim()}"</b>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export interface HangTim {
  don_vi_id: string;
  hang_hoa_id: string;
  ma: string;
  ten: string;
  loai: string;
  don_vi: string;
  quy_doi: string;
  gia_ban: number;
  ton: string;
  gia_von?: string;
  trung_ma: boolean;
  theo_doi: string;
  san_xuat: boolean;
  bao_hanh: number;
  co_anh: boolean;
  lo: { id: string; so_lo: string; han_dung: string | null } | null;
}
export const veHang = (h: HangTim) => (
  <>
    <span>
      <b>{h.ten}</b> <span className="the">{h.don_vi}</span>
      <br />
      <span className="mo nho">
        {h.ma}
        {h.lo && ` · ${h.theo_doi === 'serial' ? 'Serial' : 'Lô'} ${h.lo.so_lo}`}
        {h.loai !== 'dich_vu' && ` · Tồn ${soLe(Number(h.ton) / Number(h.quy_doi))}`}
      </span>
    </span>
    <b>{vnd(h.gia_ban)}</b>
  </>
);

// ---------------------------------------------------------------- bảng
export interface Cot<T = Dong> {
  ten: string;
  ve: (r: T) => ReactNode;
  so?: boolean;
  sap?: string;
  tong?: (t: DongTong) => ReactNode;
  csv?: (r: T) => string | number | null | undefined;
}

const oFile = <T,>(c: Cot<T>, r: T) => {
  const v = c.csv ? c.csv(r) : c.ve(r);
  return typeof v === 'number' || typeof v === 'string' ? v : null;
};
export const taiBang = <T,>(ten: string, cot: Cot<T>[], dong: T[]) =>
  taiExcel(
    ten,
    cot.map((c) => c.ten),
    dong.map((r) => cot.map((c) => oFile(c, r))),
  );

export function Bang<T = Dong>({
  url,
  loc,
  cot,
  chiTiet,
  khoa = 'id',
  rong = 'Chưa có dữ liệu',
  file,
  moSan,
  lamMoi = 0,
  toanThoiGian,
}: {
  url: string;
  loc: Record<string, unknown>;
  cot: Cot<T>[];
  chiTiet?: (r: T, lai: () => void) => ReactNode;
  /** Ô dùng làm mã của dòng: phải là chữ hoặc số, không trùng. */
  khoa?: string;
  rong?: string;
  file?: string;
  moSan?: string;
  lamMoi?: number;
  toanThoiGian?: () => void;
}) {
  const [trang, datTrang] = useState(1);
  const [co, datCo] = useState(() => Number(localStorage.getItem('sq.co')) || 15);
  const [sap, datSap] = useState('');
  const [mo, datMo] = useState<string | null>(null);
  const maDong = (r: T) => String((r as Record<string, unknown>)[khoa]);
  const l = thamSo(loc);
  // biome-ignore lint/correctness/useExhaustiveDependencies: đổi bộ lọc thì về trang 1, l là cớ chạy chứ không dùng bên trong
  useEffect(() => (datTrang(1), datMo(null)), [l]);
  const { data, loi, dang, lai } = useTai<{ dong: T[]; tong_so: number; tong?: DongTong }>(`${url}?${l}&co=${co}&trang=${trang}&sap=${sap}`);
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ tải lại khi nơi gọi tăng lamMoi; lai đổi theo địa chỉ thì useTai đã tự tải
  useEffect(() => void (lamMoi && lai()), [lamMoi]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: khoa là hằng của từng bảng
  useEffect(() => {
    if (moSan && data?.dong.length === 1) datMo(maDong(data.dong[0]!));
  }, [data, moSan]);
  const l2 = useLenh();
  const duocXuat = useCo();
  if (loi)
    return (
      <div className="khoi">
        <p className="loi">{loi}</p>
        <button type="button" className="nut" onClick={lai}>
          Tải lại
        </button>
      </div>
    );
  const d = data?.dong ?? [];
  const cuoi = Math.max(1, Math.ceil((data?.tong_so ?? 0) / co));
  return (
    <div className="khoi" style={{ padding: 0 }} aria-busy={dang}>
      <Cuon>
        <table role={chiTiet ? 'treegrid' : undefined}>
          <thead>
            <tr>
              {cot.map((c) => (
                <th
                  key={c.ten}
                  className={c.so ? 'so' : ''}
                  aria-sort={sap.startsWith(`${c.sap}:`) ? (sap.endsWith('desc') ? 'descending' : 'ascending') : undefined}
                >
                  {c.sap ? (
                    <button type="button" onClick={() => datSap(sap === `${c.sap}:desc` ? `${c.sap}:asc` : `${c.sap}:desc`)}>
                      {c.ten}
                      {sap === `${c.sap}:desc` && <ChevronDown size={14} />}
                      {sap === `${c.sap}:asc` && <ChevronUp size={14} />}
                    </button>
                  ) : (
                    c.ten
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.tong && d.length > 0 && cot.some((c) => c.tong) && (
              <tr className="tong">
                {cot.map((c, i) => (
                  <td key={c.ten} className={c.so ? 'so' : ''}>
                    {c.tong ? c.tong(data.tong!) : i === 0 ? 'Tổng' : ''}
                  </td>
                ))}
              </tr>
            )}
            {d.map((r) => (
              <Fragment key={maDong(r)}>
                <tr
                  className={`${chiTiet ? 'bam' : ''} ${mo === maDong(r) ? 'mo-ra' : ''}`}
                  tabIndex={chiTiet ? 0 : undefined}
                  aria-expanded={chiTiet ? mo === maDong(r) : undefined}
                  onClick={() => chiTiet && datMo(mo === maDong(r) ? null : maDong(r))}
                  onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && chiTiet && datMo(mo === maDong(r) ? null : maDong(r))}
                >
                  {cot.map((c) => (
                    <td key={c.ten} className={c.so ? 'so' : ''}>
                      {c.ve(r)}
                    </td>
                  ))}
                </tr>
                {chiTiet && mo === maDong(r) && (
                  <tr>
                    <td className="chi-tiet" colSpan={cot.length}>
                      {chiTiet(r, lai)}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Cuon>
      {!d.length && (
        <div className="trong-rong">
          {dang ? 'Đang tải' : rong}
          {!dang && toanThoiGian && loc.tu ? (
            <p style={{ marginTop: 12 }}>
              <button type="button" className="nut" onClick={toanThoiGian}>
                Tìm toàn thời gian
              </button>
            </p>
          ) : null}
        </div>
      )}
      {data && data.tong_so > 0 && (
        <div className="phan-trang">
          <select
            aria-label="Số dòng mỗi trang"
            value={co}
            onChange={(e) => (datCo(Number(e.target.value)), datTrang(1), localStorage.setItem('sq.co', e.target.value))}
          >
            {[15, 30, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} dòng
              </option>
            ))}
          </select>
          <button type="button" className="nut" disabled={trang <= 1} onClick={() => datTrang(trang - 1)}>
            Trước
          </button>
          <button type="button" className="nut" disabled={trang >= cuoi} onClick={() => datTrang(trang + 1)}>
            Sau
          </button>
          <span className="mo">
            {(trang - 1) * co + 1} – {(trang - 1) * co + d.length} trong {vnd(data.tong_so)}
          </span>
          {file && duocXuat('du_lieu.xuat') && (
            <button
              type="button"
              className="nut day"
              disabled={l2.dang}
              onClick={() => l2.chay(async () => taiBang(file, cot, (await lay<{ dong: T[] }>(`${url}?${l}&co=5000&sap=${sap}`)).dong))}
            >
              <Download size={16} />
              Xuất file
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export const the = ([chu, mau]: [string, string]) => <span className={`the ${mau}`}>{chu}</span>;
export const Tab = ({ ds, dang, doi }: { ds: [string, string][]; dang: string; doi: (k: string) => void }) => (
  <div className="tab" role="tablist">
    {ds.map(([k, t]) => (
      <button type="button" key={k} role="tab" aria-selected={k === dang} onClick={() => doi(k)}>
        {t}
      </button>
    ))}
  </div>
);

/** Khung trang nhiều mục con: danh sách mục bên trái, nội dung bên phải. */
export function MucCon({ goc, ds, dang, children }: { goc: string; ds: [string, [string, string][]][]; dang: string; children: ReactNode }) {
  const di = useNavigate();
  return (
    <div className="co-muc">
      <nav className="khoi muc-con" aria-label="Các mục">
        {ds.map(([nhom, muc]) => (
          <Fragment key={nhom}>
            <b>{nhom}</b>
            {muc.map(([k, t]) => (
              <Link key={k} to={`${goc}/${k}`} aria-current={k === dang ? 'page' : undefined}>
                {t}
              </Link>
            ))}
          </Fragment>
        ))}
      </nav>
      <div className="muc-chon">
        <select aria-label="Chọn mục" value={dang} onChange={(e) => di(`${goc}/${e.target.value}`)}>
          {ds.map(([nhom, muc]) => (
            <optgroup key={nhom} label={nhom}>
              {muc.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="cot" style={{ minWidth: 0 }}>
        {children}
      </div>
    </div>
  );
}

/** Khung cuộn ngang cho bảng rộng. Khi bảng dài hơn màn hình thì dùng phím mũi tên cuộn được, không chỉ vuốt. */
export function Cuon({ ten = 'Bảng, cuộn ngang để xem hết', className = '', ...o }: { ten?: string } & React.HTMLAttributes<HTMLElement>) {
  const r = useRef<HTMLElement>(null);
  const [dai, dat] = useState(false);
  useEffect(() => {
    const e = r.current!;
    const xem = () => dat(e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight);
    const q = new ResizeObserver(xem);
    q.observe(e);
    for (const c of e.children) q.observe(c);
    return () => q.disconnect();
  }, []);
  return <section ref={r} className={`cuon ${className}`} aria-label={ten} {...(dai ? { tabIndex: 0 } : {})} {...o} />;
}
