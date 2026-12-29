import { ChevronDown, ChevronUp, Columns3, Download, ListFilter, Search, Star, X } from 'lucide-react';
import { createContext, Fragment, type InputHTMLAttributes, type ReactNode, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import type { DongTong } from '../../shared/kieu.ts';
import type { Quyen } from '../../shared/quyen.ts';
import { type Dong, KY, lay, soLe, sua, type Toi, thamSo, useTai, vnd } from './api.ts';
import { taiExcel } from './excel.ts';
import { cacManh } from './tim-ma.ts';

export const ToiCtx = createContext<{ toi: Toi; lai: () => Promise<void> }>(null!);
export const useToi = () => useContext(ToiCtx).toi;
export const useCo = () => {
  const t = useToi();
  return (...q: Quyen[]) => q.some((x) => t.quyen.includes(x));
};

/** Cách tải lại số đang hiện ở bảng, ở trang bên dưới. Hộp chi tiết mở từ đó mà có ghi gì thì đóng hộp xong gọi tới, để số bên dưới không cũ. */
export const LamMoiCtx = createContext<() => void>(() => undefined);

/** Cách vẽ câu máy trả lời: mã phiếu nằm trong câu thì bấm mở được. main.tsx đưa vào, vì tệp vẽ ô bấm nhập tệp này. Chưa đăng nhập thì chỉ là chữ. */
export const VeCauCtx = createContext<(cau: string) => ReactNode>((cau) => cau);
export const CauMay = ({ cau }: { cau: string }) => useContext(VeCauCtx)(cau);
/** Câu báo lỗi hiện ngay tại chỗ đang làm. */
export const CauLoi = ({ cau }: { cau: string }) =>
  cau && (
    <p className="loi" role="alert">
      <CauMay cau={cau} />
    </p>
  );

// ---------------------------------------------------------------- báo tin
/** Câu báo đang nằm trong một hộp. Đường sang trang khác trong câu đó chỉ là chữ, vì sang trang thì mất phần đang nhập ở hộp. */
export const BaoTrongHopCtx = createContext(false);
/** Các hộp đang mở, hộp sau nằm trên hộp trước. */
const hopMo: HTMLElement[] = [];
const hopTren = () => hopMo.at(-1) ?? document.body;
/** Việc vừa xong thì nút ở đúng chỗ đó đã là của hóa đơn sau, của bước sau: đợi thêm một nhịp rồi mới mở khóa, để bấm đúp không chạy luôn việc đó. */
export const quaBamDup = () => new Promise<void>((x) => setTimeout(x, 600));
let vuaBam = { x: 0, y: 0 };
window.addEventListener('pointerdown', (e) => (vuaBam = { x: e.clientX, y: e.clientY }), true);
/** Chắn đúng chỗ vừa bấm một nhịp, để cú thứ hai của bấm đúp không trúng thứ vừa hiện ra ở đó. Hộp hay danh sách gợi ý đóng lại thì chỗ đó là nút của trang
 *  bên dưới, ở điện thoại là nút Thanh toán, nút tăng số lượng. Xóa một món thì là nút xóa của món kế vừa dồn lên. */
export function chanBamDup() {
  const m = document.createElement('div');
  m.className = 'chan-bam';
  m.style.left = `${vuaBam.x}px`;
  m.style.top = `${vuaBam.y}px`;
  // Bấm trúng miếng chắn thì con trỏ vẫn ở ô đang gõ, để quét mã tiếp được ngay.
  m.onmousedown = (e) => e.preventDefault();
  hopTren().append(m);
  setTimeout(() => m.remove(), 400);
}
let them: (cau: string, sai?: boolean) => void = () => undefined;
let boCauLoi: () => void = () => undefined;
let doiChoBao: () => void = () => undefined;
export const bao = (cau: string) => them(cau);
export const baoLoi = (e: unknown) => them((e as Error).message, true);
export function KhungBao() {
  const [ds, dat] = useState<{ id: number; cau: string; sai?: boolean }[]>([]);
  // Câu báo phải nằm trong hộp trên cùng. Trình duyệt khóa mọi thứ ở ngoài hộp đó: để ngoài thì bấm tắt không ăn, mà lại trúng nút đóng hộp ở ngay bên dưới.
  const [cho, datCho] = useState({ noi: document.body as HTMLElement, lan: 0 });
  const khung = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let n = 0;
    them = (cau, sai) => {
      const id = ++n;
      // Câu mới cùng loại thay câu cũ, để không chồng cao che mất nút.
      dat((x) => [...x.filter((y) => !!y.sai !== !!sai), { id, cau, sai }]);
      datCho({ noi: hopTren(), lan: id });
      // Câu có mã phiếu để lâu hơn, cho kịp bấm vào mã.
      setTimeout(() => dat((x) => x.filter((y) => y.id !== id)), sai || cacManh(cau).some((m) => m.ma) ? 8000 : 4000);
    };
    boCauLoi = () => dat((x) => (x.some((y) => y.sai) ? x.filter((y) => !y.sai) : x));
    // Hộp giữ câu báo vừa đóng: dời câu sang hộp bên dưới, hết hộp thì ra trang. Đợi hết lượt vẽ, vì có khi hộp khác mở ra ngay trong lượt đó.
    doiChoBao = () => queueMicrotask(() => datCho((c) => (c.noi.isConnected ? c : { ...c, noi: hopTren() })));
  }, []);
  const trong = !ds.length;
  // popover nằm trên cả hộp thoại đang mở; có câu mới thì mở lại để ở trên cùng.
  // biome-ignore lint/correctness/useExhaustiveDependencies: cho là cớ chạy, mỗi câu mới và mỗi lần dời chỗ là một lượt
  useEffect(() => {
    const k = khung.current!;
    if (k.matches(':popover-open')) k.hidePopover();
    if (!trong && k.isConnected) k.showPopover();
  }, [cho, trong]);
  return createPortal(
    <div className="bao" popover="manual" ref={khung} aria-live="polite">
      <BaoTrongHopCtx.Provider value={cho.noi !== document.body}>
        {ds.map((d) => (
          <div key={d.id} className={d.sai ? 'sai' : ''} role={d.sai ? 'alert' : 'status'}>
            <span>
              <CauMay cau={d.cau} />
            </span>
            <button
              type="button"
              aria-label="Tắt câu báo"
              // Tắt câu báo xong thì con trỏ vẫn ở ô đang gõ, gõ hay quét mã tiếp được ngay.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => dat((x) => x.filter((y) => y.id !== d.id))}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </BaoTrongHopCtx.Provider>
    </div>,
    cho.noi,
  );
}

/** Số lệnh đang chạy. nut-mo.ts xem ở đây để không nhắc còn thiếu khi nút mờ chỉ vì đang ghi. */
export const dangChay = { so: 0 };
/** Chạy một lệnh: khóa nút trong lúc chờ, báo lỗi nếu hỏng. `baoTaiCho`: trả lỗi về để hiện ngay trong hộp đang mở. */
export function useLenh(baoTaiCho = false) {
  const [dang, dat] = useState(false);
  const [loi, datLoi] = useState('');
  const khoa = useRef(false);
  const chay = async (viec: () => Promise<unknown>) => {
    if (khoa.current) return;
    khoa.current = true;
    dangChay.so++;
    dat(true);
    datLoi('');
    boCauLoi();
    try {
      await viec();
    } catch (e) {
      if (baoTaiCho) datLoi((e as Error).message);
      else baoLoi(e);
    } finally {
      khoa.current = false;
      dangChay.so--;
      dat(false);
    }
  };
  return { dang, chay, loi };
}

// ---------------------------------------------------------------- hộp thoại
export function Hop({ ten, dong, children, duoi, rong }: { ten: string; dong: () => void; children: ReactNode; duoi?: ReactNode; rong?: boolean }) {
  const r = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = r.current!;
    d.showModal();
    hopMo.push(d);
    (d.querySelector<HTMLElement>('.than input, .than select, .than textarea') ?? d.querySelector<HTMLElement>('.duoi button'))?.focus();
    return () => {
      hopMo.splice(hopMo.indexOf(d), 1);
      d.close();
      doiChoBao();
      chanBamDup();
    };
  }, []);
  return (
    <dialog
      ref={r}
      className={rong ? 'rong' : ''}
      aria-labelledby={id}
      onCancel={(e) => e.target === e.currentTarget && (e.preventDefault(), dong())}
    >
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
/** Vì sao nút đang mờ, cho `data-thieu` của nút: câu đầu tiên đúng. Ô có dấu sao thì nut-mo.ts tự biết, không cần ghi ở đây. */
export const viSaoMo = (...cau: (string | boolean | null | undefined)[]) => cau.find((x) => typeof x === 'string' && x) as string | undefined;
/** `canLyDo`: bắt ghi lý do, dùng cho việc hủy để sau này còn tra lại. `thuong`: việc làm hằng ngày, nút không tô đỏ như việc hủy, xóa. */
export function XacNhan({
  cau,
  nut,
  dong,
  lam,
  canLyDo,
  thuong,
}: {
  cau: string;
  nut: string;
  dong: () => void;
  lam: (lyDo: string) => Promise<unknown>;
  canLyDo?: boolean;
  thuong?: boolean;
}) {
  const l = useLenh(true);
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
            className={`nut ${thuong ? 'chinh' : 'nguy'}`}
            disabled={l.dang || (canLyDo && lyDo.trim().length < 3)}
            data-thieu={viSaoMo(canLyDo && lyDo.trim().length < 3 && 'Ghi lý do, ít nhất 3 chữ')}
            onClick={() => l.chay(async () => (await lam(lyDo.trim()), dong()))}
          >
            {nut}
          </button>
        </>
      }
    >
      <p>
        <CauMay cau={cau} />
      </p>
      {canLyDo && (
        <O ten="Lý do" bat>
          <input value={lyDo} maxLength={200} placeholder="Ví dụ: khách đổi ý, nhập nhầm số lượng" onChange={(e) => datLyDo(e.target.value)} />
        </O>
      )}
      <CauLoi cau={l.loi} />
    </Hop>
  );
}

// ---------------------------------------------------------------- ô nhập
export const O = ({ ten, bat, lop = '', children }: { ten: string; bat?: boolean; lop?: string; children: ReactNode }) => (
  // biome-ignore lint/a11y/noLabelWithoutControl: ô nhập nằm trong children nên máy không thấy; axe kiểm trên trang thật
  <label className={`o ${bat ? 'bat' : ''} ${lop}`}>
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

/**
 * Bàn phím không để tiếng Việt chỉ có dấu chấm, nên ở ô có số lẻ, dấu chấm người dùng vừa gõ là dấu phẩy số lẻ.
 * Dấu chấm phân nghìn do máy tự chèn thì không đi qua đây. Dán cả số vào: 1.500 là một nghìn rưỡi, 2.5 là hai phẩy năm.
 */
function chamThanhPhay(e: React.ChangeEvent<HTMLInputElement>) {
  const { value: v, selectionStart: o } = e.target;
  if (v.includes(',')) return v;
  const go = (e.nativeEvent as InputEvent).data ?? '';
  if (go.endsWith('.') && o && v[o - 1] === '.') return `${v.slice(0, o - 1)},${v.slice(o)}`;
  const caSo = go.length > 1 || (e.nativeEvent as InputEvent).inputType === 'insertFromPaste';
  return caSo && /^\d+\.\d+$/.test(v) && !/^\d{1,3}\.\d{3}$/.test(v) ? v.replace('.', ',') : v;
}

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
        const tho = (le ? chamThanhPhay(e) : e.target.value).replace(le ? /[^\d,]/g : /\D/g, '');
        const [nguyen = '', ...thap] = tho.split(',');
        let n = Number(`${nguyen || 0}.${thap.join('').slice(0, le) || 0}`);
        if (toiDa !== undefined && n > toiDa) {
          // Mức trần của ô, không phải số còn lại hay số phải trả: phải nói, nếu không người gõ tưởng số mình gõ đã được nhận.
          if (toiDa >= 1e6) baoLoi(new Error(`Ô này nhận nhiều nhất ${soLe(toiDa, le)}. Hãy xem lại số vừa gõ`));
          n = toiDa;
        }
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
  ten = 'Thời gian',
  ky,
  doi,
  macDinh = ['hom_nay', 'hom_qua', 'bay_ngay', 'thang_nay', 'thang_truoc', 'tat_ca'],
}: {
  ten?: string;
  ky: [string, string];
  doi: (k: [string, string]) => void;
  macDinh?: string[];
}) {
  const [tuChon, datTuChon] = useState(false);
  const dang = tuChon ? 'tuy_chon' : (macDinh.find((k) => KY[k]![1]().join() === ky.join()) ?? 'tuy_chon');
  // Màn hẹp chỉ hiện hai ô ngày khi chọn Tùy chọn, để danh sách không bị đẩy xuống sâu.
  const lop = `o-ngay ${dang === 'tuy_chon' ? 'mo' : ''}`;
  return (
    <>
      <O ten={ten}>
        <select
          value={dang}
          onChange={(e) => (datTuChon(e.target.value === 'tuy_chon'), e.target.value !== 'tuy_chon' && doi(KY[e.target.value]![1]()))}
        >
          {macDinh.map((k) => (
            <option key={k} value={k}>
              {KY[k]![0]}
            </option>
          ))}
          <option value="tuy_chon">Tùy chọn</option>
        </select>
      </O>
      <O ten="Từ ngày" lop={lop}>
        <input type="date" value={ky[0]} max={ky[1] || undefined} onChange={(e) => doi([e.target.value, ky[1]])} />
      </O>
      <O ten="Đến ngày" lop={lop}>
        <input type="date" value={ky[1]} min={ky[0] || undefined} onChange={(e) => doi([ky[0], e.target.value])} />
      </O>
    </>
  );
}

/** Khung bộ lọc. Màn hẹp thì gập lại thành một nút, ghi luôn đang lọc gì để không ai tưởng là thiếu dữ liệu. */
export function BoLoc({ children }: { children: ReactNode }) {
  const [mo, datMo] = useState(false);
  const [tom, datTom] = useState('');
  const r = useRef<HTMLElement>(null);
  // Ô lọc nằm trong children nên lần vẽ nào cũng phải đọc lại.
  useEffect(() => {
    datTom(
      [...r.current!.querySelectorAll('select')]
        .filter((e) => e.value && e.value !== 'tat_ca')
        .map((e) => e.selectedOptions[0]?.text)
        .join(', '),
    );
  });
  return (
    <aside className={`khoi loc ${mo ? 'mo' : ''}`} ref={r}>
      <button type="button" className="nut nut-loc" aria-expanded={mo} onClick={() => datMo(!mo)}>
        <ListFilter size={16} />
        <span>Bộ lọc{tom && !mo && <span className="mo">: {tom}</span>}</span>
        {mo ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {children}
    </aside>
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
  dangTra,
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
  /** Đếm số mã đã quét mà chưa có trả lời, để nơi dùng biết giỏ hàng còn thiếu món. */ dangTra?: React.RefObject<number>;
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
  const traMa = async (chu: string) => {
    datQ('');
    datMo(false);
    if (dangTra) dangTra.current++;
    try {
      const r = await lay<(T & { trung_ma?: boolean })[]>(url(chu));
      // Mã đọc thiếu số có thể khớp nhiều hàng: chỉ tự thêm khi chắc chắn.
      const chac = r[0]?.trung_ma || r.length === 1 ? r[0] : undefined;
      // Trong lúc tra, máy quét có thể đang gõ mã kế tiếp: không được xóa hay đè lên ô.
      if (chac) chon(chac);
      else if (!r.length) baoLoi(new Error(`Không thấy hàng "${chu}"`));
      else datQ((x) => x || chu), datMo(true);
    } catch (x) {
      baoLoi(x);
      datQ((y) => y || chu);
    } finally {
      if (dangTra) dangTra.current--;
    }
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
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') e.preventDefault(), datI((x) => Math.min(x + 1, ds.length - 1));
          else if (e.key === 'ArrowUp') e.preventDefault(), datI((x) => Math.max(x - 1, 0));
          else if (e.key === 'Escape' && mo && q) e.preventDefault(), e.stopPropagation(), datMo(false);
          else if (e.key === 'Enter' && q.trim()) {
            e.preventDefault();
            if (moi && ds[i]) lay1(ds[i]);
            else if (nhanh) void traMa(q.trim());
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
              onClick={() => (lay1(r), chanBamDup())}
            >
              {ve(r)}
            </button>
          ))}
          {!ds.length && <div className="trong-rong">{loi ?? (dang || !moi ? 'Đang tìm' : 'Không thấy kết quả')}</div>}
          {nutThem && moi && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => (nutThem(q.trim()), datQ(''), datMo(false), chanBamDup())}>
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
  don_vi_goc: string;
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
  /** Cột phụ: không hiện sẵn, người dùng bật ở nút Chọn cột. File xuất ra luôn có đủ mọi cột. */
  an?: boolean;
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

/** Máy chủ đưa mỗi lần tối đa 5.000 dòng: lấy đủ mọi phần để ghi ra một file. */
export async function layHet<T>(url: string): Promise<T[]> {
  const het: T[] = [];
  for (let p = 1; ; p++) {
    const { dong, tong_so } = await lay<{ dong: T[]; tong_so: number }>(`${url}&co=5000&trang=${p}`);
    het.push(...dong);
    if (dong.length < 5000 || het.length >= tong_so) return het;
  }
}

/** Cột đang hiện của một bảng, nhớ riêng trên từng máy. */
export function useChonCot<T>(ten: string, cot: Cot<T>[]) {
  const khoa = `sq.cot.${ten}`;
  const [chon, dat] = useState<Record<string, boolean>>(() => JSON.parse(localStorage.getItem(khoa) ?? '{}'));
  // Đóng thì không vẽ các ô: tên cột trùng tên ô trong form, máy đọc màn hình sẽ đọc hai lần.
  const [mo, datMo] = useState(false);
  const r = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!mo) return;
    const f = (e: PointerEvent) => !r.current?.contains(e.target as Node) && r.current?.removeAttribute('open');
    document.addEventListener('pointerdown', f);
    return () => document.removeEventListener('pointerdown', f);
  }, [mo]);
  const hien = (c: Cot<T>, i: number) => i === 0 || (chon[c.ten] ?? !c.an);
  const luu = (m: Record<string, boolean>) => (dat(m), localStorage.setItem(khoa, JSON.stringify(m)));
  const dang = cot.filter(hien);
  return {
    cot: dang,
    chon: (
      <details
        className="chon-cot"
        ref={r}
        onToggle={(e) => datMo(e.currentTarget.open)}
        onKeyDown={(e) => e.key === 'Escape' && (e.currentTarget.removeAttribute('open'), e.currentTarget.querySelector('summary')?.focus())}
      >
        <summary className="nut">
          <Columns3 size={16} />
          Chọn cột
        </summary>
        {mo && (
          <div className="khoi">
            <p className="mo">
              Đánh dấu cột muốn hiện. Đang hiện {dang.length} trong {cot.length} cột
            </p>
            <div className="cac-cot">
              {cot.map((c, i) => (
                <Tich key={c.ten} ten={c.ten} co={hien(c, i)} khoa={i === 0} doi={(v) => luu({ ...chon, [c.ten]: v })} />
              ))}
            </div>
            <div className="hang-nut">
              <button type="button" className="nut" onClick={() => luu(Object.fromEntries(cot.map((c) => [c.ten, true])))}>
                Hiện hết
              </button>
              <button type="button" className="nut" onClick={() => luu({})}>
                Về như ban đầu
              </button>
            </div>
          </div>
        )}
      </details>
    ),
  };
}

/** Nút sao ở đầu dòng. Dấu sao là của riêng người đang dùng, người khác không thấy. */
function NutSao({ loai, id, ten, co }: { loai: LoaiSao; id: string; ten: string; co: boolean }) {
  const [sao, dat] = useState(co);
  useEffect(() => dat(co), [co]);
  const l = useLenh();
  return (
    <button
      type="button"
      className={`nut-sao ${sao ? 'co' : ''}`}
      aria-pressed={sao}
      aria-label={`Đánh dấu sao ${ten}`}
      title={sao ? 'Bỏ dấu sao' : 'Đánh dấu sao để dễ tìm lại'}
      disabled={l.dang}
      onClick={() => l.chay(async () => (await sua('/api/dau-sao', { loai, id, co: !sao }), dat(!sao)))}
    >
      <Star size={16} />
    </button>
  );
}
type LoaiSao = 'hang' | 'phieu' | 'quy';

export function Bang<T = Dong>({
  url,
  loc,
  cot: moiCot,
  chiTiet,
  khoa = 'id',
  rong = 'Chưa có dữ liệu',
  file,
  tenCot,
  moSan,
  lamMoi = 0,
  toanThoiGian,
  moRong,
  chonDong,
  sao,
  nutThem,
}: {
  url: string;
  loc: Record<string, unknown>;
  cot: Cot<T>[];
  chiTiet?: (r: T, lai: () => void) => ReactNode;
  /** Ô dùng làm mã của dòng: phải là chữ hoặc số, không trùng. */
  khoa?: string;
  rong?: string;
  file?: string;
  /** Tên để nhớ các cột đã chọn, khi tên file hay địa chỉ đổi theo từng món. */
  tenCot?: string;
  /** Chữ đang tìm: chỉ còn một dòng, hoặc có dòng mang đúng mã này, thì mở luôn chi tiết của dòng đó. */
  moSan?: string;
  lamMoi?: number;
  toanThoiGian?: () => void;
  /** Màn đang lọc sẵn một phần, như chỉ quỹ tiền mặt hay chỉ hàng đang bán. Tìm không thấy thì hiện nút này để tìm ở cả phần còn lại. */
  moRong?: [ten: string, lam: () => void] | false;
  /** Cho đánh dấu nhiều dòng để làm cùng một việc. `nhan` là tên ngắn của dòng cho máy đọc màn hình; `lam` vẽ các nút, nhận những dòng đang chọn. */
  chonDong?: { nhan: (r: T) => string; lam: (ds: T[], boChon: () => void) => ReactNode };
  /** Có nút sao ở đầu mỗi dòng; máy chủ gửi kèm ô `sao`. */
  sao?: { loai: LoaiSao; nhan: (r: T) => string };
  /** Nút thêm cạnh nút Xuất file, nhận tham số lọc đang dùng. */
  nutThem?: (loc: string, tongSo: number) => ReactNode;
}) {
  const { cot, chon } = useChonCot(tenCot ?? file ?? url.split('?')[0]!, moiCot);
  const [trang, datTrang] = useState(1);
  const [co, datCo] = useState(() => Number(localStorage.getItem('sq.co')) || 15);
  const [sap, datSap] = useState('');
  const [mo, datMo] = useState<string | null>(null);
  // Giữ cả dòng chứ không chỉ mã: sang trang khác vẫn còn những dòng đã đánh dấu ở trang trước.
  const [danhDau, datDanhDau] = useState<Map<string, T>>(new Map());
  const lucMo = useRef(0);
  const lucTuMo = useRef(0);
  const qCu = useRef(loc.q);
  const daMoSan = useRef<string | undefined>(undefined);
  const batTat = (r: T) => {
    // Kết quả vừa hiện, bảng tự mở đúng dòng người dùng đang bấm: giữ nguyên, đừng để cú bấm ấy đóng lại.
    if (mo === maDong(r) && Date.now() - lucTuMo.current < 600) return;
    lucMo.current = Date.now();
    datMo(mo === maDong(r) ? null : maDong(r));
  };
  const maDong = (r: T) => String((r as Record<string, unknown>)[khoa]);
  const l = thamSo(loc);
  // biome-ignore lint/correctness/useExhaustiveDependencies: đổi bộ lọc thì về trang 1, l là cớ chạy chứ không dùng bên trong
  useEffect(() => {
    datTrang(1);
    datDanhDau((m) => (m.size ? new Map() : m));
    // Ô tìm trễ một nhịp mới đổi bộ lọc: vừa gõ xong bấm luôn vào dòng thì đừng đóng mất phiếu người dùng vừa mở.
    const doTim = qCu.current !== loc.q && Date.now() - lucMo.current < 350;
    qCu.current = loc.q;
    daMoSan.current = undefined;
    if (!doTim) datMo(null);
  }, [l]);
  const duong = `${url}?${l}&co=${co}&trang=${trang}&sap=${sap}`;
  const { data, loi, dang, cu, lai, url: daTai } = useTai<{ dong: T[]; tong_so: number; tong?: DongTong }>(duong);
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ tải lại khi nơi gọi tăng lamMoi; lai đổi theo địa chỉ thì useTai đã tự tải
  useEffect(() => void (lamMoi && lai()), [lamMoi]);
  // Mỗi lần tìm chỉ tự mở một lần: người dùng đã đóng, hoặc đã mở dòng khác, thì lần tải lại sau không giành mở nữa.
  const dung = daTai === duong;
  // biome-ignore lint/correctness/useExhaustiveDependencies: khoa là hằng của từng bảng
  useEffect(() => {
    if (!moSan || !data || !dung || daMoSan.current === moSan) return;
    const r = data.dong.length === 1 ? data.dong[0] : data.dong.find((d) => (d as { ma?: unknown }).ma === moSan);
    if (!r) return;
    daMoSan.current = moSan;
    lucTuMo.current = Date.now();
    datMo(maDong(r));
  }, [data, dung, moSan]);
  const l2 = useLenh();
  const duocXuat = useCo();
  const ngoai = useContext(LamMoiCtx);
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
  const caTrang = d.length > 0 && d.every((r) => danhDau.has(maDong(r)));
  const dau = (ds: T[], co: boolean) =>
    datDanhDau((m) => {
      const moi = new Map(m);
      for (const r of ds) co ? moi.set(maDong(r), r) : moi.delete(maDong(r));
      return moi;
    });
  const cuoi = Math.max(1, Math.ceil((data?.tong_so ?? 0) / co));
  const chonDuoc = moiCot.length > 3;
  const dauO = !!chonDong || !!sao;
  const bang = (
    <div className={`khoi ${cu ? 'so-cu' : ''}`} style={{ padding: 0 }} aria-busy={dang}>
      {data && chonDuoc && (
        <div className="dau-bang">
          <span className="mo">{data.tong_so > 0 && `${vnd(data.tong_so)} dòng`}</span>
          {chon}
          {data.tong_so > 0 && nutThem?.(l, data.tong_so)}
          {file && data.tong_so > 0 && duocXuat('du_lieu.xuat') && (
            <button
              type="button"
              className="nut"
              disabled={l2.dang}
              onClick={() => l2.chay(async () => taiBang(file, moiCot, await layHet<T>(`${url}?${l}&sap=${sap}`)))}
            >
              <Download size={16} />
              Xuất file
            </button>
          )}
        </div>
      )}
      {d.length > 1 && cot.some((c) => c.sap) && (
        <label className="sap-dt">
          <span className="mo">Sắp theo</span>
          <select value={sap} onChange={(e) => datSap(e.target.value)}>
            <option value="">Mặc định</option>
            {cot
              .filter((c) => c.sap)
              .flatMap((c) =>
                [
                  ['desc', c.so ? 'nhiều trước' : 'cuối trước'],
                  ['asc', c.so ? 'ít trước' : 'đầu trước'],
                ].map(([k, t]) => (
                  <option key={c.sap + k!} value={`${c.sap}:${k}`}>
                    {c.ten}, {t}
                  </option>
                )),
              )}
          </select>
        </label>
      )}
      {chonDong && danhDau.size > 0 && (
        <div className="chon-nhieu">
          <b>Đã chọn {vnd(danhDau.size)}</b>
          {chonDong.lam([...danhDau.values()], () => datDanhDau(new Map()))}
          {!caTrang && (
            <button type="button" className="nut trong" onClick={() => dau(d, true)}>
              Chọn cả trang này
            </button>
          )}
          <button type="button" className="nut trong" onClick={() => datDanhDau(new Map())}>
            Bỏ chọn
          </button>
        </div>
      )}
      <Cuon>
        <table className="the-dt" role={chiTiet ? 'treegrid' : undefined}>
          <thead>
            <tr>
              {cot.map((c, i) => (
                <th
                  key={c.ten}
                  className={c.so ? 'so' : ''}
                  aria-sort={sap.startsWith(`${c.sap}:`) ? (sap.endsWith('desc') ? 'descending' : 'ascending') : undefined}
                >
                  {i === 0 && chonDong && (
                    <label className="o-chon">
                      <input type="checkbox" aria-label="Chọn cả trang" checked={caTrang} onChange={(e) => dau(d, e.target.checked)} />
                    </label>
                  )}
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
                  <td key={c.ten} className={c.so ? 'so' : ''} data-ten={c.ten}>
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
                  // Bấm ô đánh dấu, nút sao thì chỉ đánh dấu, không mở chi tiết.
                  onClick={(e) => chiTiet && !(e.target as Element).closest('.o-chon, .nut-sao') && batTat(r)}
                  onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && chiTiet && batTat(r)}
                >
                  {cot.map((c, i) => (
                    <td key={c.ten} className={c.so ? 'so' : i === 0 && dauO ? 'co-chon' : ''} data-ten={c.ten}>
                      {i === 0 && chonDong && (
                        <label className="o-chon">
                          <input
                            type="checkbox"
                            aria-label={`Chọn ${chonDong.nhan(r)}`}
                            checked={danhDau.has(maDong(r))}
                            onChange={(e) => dau([r], e.target.checked)}
                          />
                        </label>
                      )}
                      {i === 0 && sao && <NutSao loai={sao.loai} id={maDong(r)} ten={sao.nhan(r)} co={!!(r as { sao?: boolean }).sao} />}
                      {c.ve(r)}
                    </td>
                  ))}
                </tr>
                {chiTiet && mo === maDong(r) && (
                  <tr>
                    <td className="chi-tiet" colSpan={cot.length}>
                      <div className="chi-tiet-gon">{chiTiet(r, lai)}</div>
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
          {!dang && (moRong || (toanThoiGian && loc.tu)) ? (
            <p className="hang-nut" style={{ marginTop: 12, justifyContent: 'center' }}>
              {moRong && (
                <button type="button" className="nut" onClick={moRong[1]}>
                  {moRong[0]}
                </button>
              )}
              {toanThoiGian && loc.tu ? (
                <button type="button" className="nut" onClick={toanThoiGian}>
                  Tìm toàn thời gian
                </button>
              ) : null}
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
        </div>
      )}
    </div>
  );
  return <LamMoiCtx.Provider value={() => (lai(), ngoai())}>{bang}</LamMoiCtx.Provider>;
}

export const the = ([chu, mau]: [string, string]) => <span className={`the ${mau}`}>{chu}</span>;
export function Tab({ ds, dang, doi }: { ds: [string, string][]; dang: string; doi: (k: string) => void }) {
  const r = useRef<HTMLDivElement>(null);
  // Màn hẹp: kéo mục đang mở vào giữa, không thì người dùng không biết mình đang ở mục nào.
  // biome-ignore lint/correctness/useExhaustiveDependencies: đổi mục mới phải kéo lại
  useEffect(() => {
    const e = r.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (e) r.current!.scrollLeft = e.offsetLeft - r.current!.offsetLeft - (r.current!.clientWidth - e.offsetWidth) / 2;
  }, [dang]);
  return (
    <div className="tab" role="tablist" ref={r}>
      {ds.map(([k, t]) => (
        <button type="button" key={k} role="tab" aria-selected={k === dang} onClick={() => doi(k)}>
          {t}
        </button>
      ))}
    </div>
  );
}

/** Việc `lam` sẽ bỏ trang đang xem. Trang đó còn thay đổi chưa lưu thì giữ lại để hỏi (useGiuTrang), người dùng đồng ý mới làm. */
export async function xinRoi(lam: () => unknown) {
  if (dispatchEvent(new CustomEvent('roi-trang', { cancelable: true, detail: lam }))) await lam();
}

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
        <select aria-label="Chọn mục" value={dang} onChange={(e) => void xinRoi(() => di(`${goc}/${e.target.value}`))}>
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
