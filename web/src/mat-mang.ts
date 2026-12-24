// Bán khi mất mạng: giữ sẵn danh mục để tra, và hàng đợi các hóa đơn chưa gửi được.
import { useEffect, useState } from 'react';
import type { DoiTac, HangTim } from '../../shared/kieu.ts';
import { boDau } from '../../shared/tinh.ts';
import type { Dong } from './api.ts';

/** Hàng và khách trong bản lưu: chỉ có những ô cần để bán. */
type HangLuu = Omit<HangTim, 'san_xuat' | 'gia_von' | 'lo' | 'trung_ma' | 'tong_so'>;
type KhachLuu = Pick<DoiTac, 'id' | 'ma' | 'ten' | 'sdt' | 'no' | 'diem' | 'nhom' | 'no_toi_da' | 'nhom_giam' | 'nhom_bang_gia' | 'cho_thu_ho'>;

const KHO = 'sq-du-lieu';
const NHO = new Set([
  '/api/toi',
  '/api/bang-gia',
  '/api/nguoi-dung/ten',
  '/api/tai-khoan-quy',
  '/api/nhom-hang',
  '/api/khuyen-mai/dang-chay',
  '/api/mau-in',
  '/api/khoan-phu?dang_dung=1&loai=thu_khac',
]);
const DM_HANG = '/api/ban-luu/hang';
const DM_KHACH = '/api/ban-luu/khach';
const DM_GIA = '/api/ban-luu/gia';
const khoa = (cn: string, url: string) => `/nho/${url === '/api/toi' ? 'chung' : cn}/${encodeURIComponent(url)}`;
const co = () => 'caches' in window;

export async function nho(cn: string, url: string, kq: unknown) {
  if (co() && (NHO.has(url) || [DM_HANG, DM_KHACH, DM_GIA].includes(url)))
    await (await caches.open(KHO)).put(khoa(cn, url), new Response(JSON.stringify(kq)));
}
/** Đọc mà không mở kho: mở là tạo lại kho rỗng sau khi đã xóa. */
const doc = async <T>(cn: string, url: string): Promise<T | undefined> => (await caches.match(khoa(cn, url), { cacheName: KHO }))?.json();
/** Người dùng app trên máy này lần cuối, theo bản lưu để mở app lúc mất mạng. */
export const nguoiLuu = async () => (co() ? (await doc<{ id?: string }>('', '/api/toi'))?.id : undefined);
/** Bản lưu danh mục hàng còn trên máy không. Trình duyệt tự dọn, hay máy bị đăng xuất từ xa thì mất. */
export const conDanhMuc = async (cn: string) => co() && !!(await caches.match(khoa(cn, DM_HANG), { cacheName: KHO }));
export const xoaNho = async () => void (co() && (await caches.delete(KHO)));

const khop = (chu: string, q: string) =>
  boDau(q)
    .split(' ')
    .filter(Boolean)
    .every((t) => chu.includes(t));
/** Nhóm này và mọi nhóm con đã lưu, như cách máy chủ lọc. */
async function cayNhom(cn: string, id: string): Promise<Set<string>> {
  const ds = (await doc<{ id: string; cha_id: string | null }[]>(cn, '/api/nhom-hang')) ?? [];
  const cay = new Set([id]);
  for (let truoc = 0; truoc !== cay.size; ) {
    truoc = cay.size;
    for (const n of ds) if (n.cha_id && cay.has(n.cha_id)) cay.add(n.id);
  }
  return cay;
}
/** Trả lời thay máy chủ khi mất mạng. undefined: việc này phải có mạng. */
export async function traLoiKhiMatMang(cn: string, method: string, url: string, body: unknown): Promise<unknown> {
  if (!co()) return undefined;
  const u = new URL(url, location.origin);
  const t = u.searchParams;
  const dm = async (bg: string | null) => {
    const ds = await doc<HangLuu[]>(cn, DM_HANG);
    if (!bg) return ds;
    // Chưa có bản lưu của bảng giá này thì coi như chưa có danh mục, đừng lặng lẽ bán theo giá chung.
    const gia = (await doc<{ id: string; gia: Record<string, number> }[]>(cn, DM_GIA))?.find((b) => b.id === bg)?.gia;
    return gia && ds?.map((h) => ({ ...h, gia_ban: gia[h.don_vi_id] ?? h.gia_ban }));
  };
  if (method === 'GET' && NHO.has(url)) return doc(cn, url);
  if (method === 'GET' && u.pathname === '/api/hang-hoa/tim') {
    const q = (t.get('q') ?? '').trim();
    const nhom = t.get('nhom') ? await cayNhom(cn, t.get('nhom')!) : null;
    const ds = (await dm(t.get('bang_gia')))
      ?.map((h) => ({ ...h, trung_ma: !!q && [h.ma_vach, h.ma].some((m) => m?.toLowerCase() === q.toLowerCase()) }))
      .filter((h) => (!q || h.trung_ma || khop(boDau(`${h.ten} ${h.ma}`), q)) && (!nhom || nhom.has(h.nhom_id ?? '')))
      .sort((a, b) => Number(b.trung_ma) - Number(a.trung_ma));
    const n = Number(t.get('co') ?? 15);
    const dau = (Number(t.get('trang') ?? 1) - 1) * n;
    return ds?.slice(dau, dau + n).map((h) => ({ ...h, tong_so: ds.length }));
  }
  if (method === 'POST' && u.pathname === '/api/hang-hoa/don-vi') {
    const b = body as { hang: string[]; bang_gia_id: string | null };
    return (await dm(b.bang_gia_id))?.filter((h) => b.hang.includes(h.hang_hoa_id));
  }
  if (method === 'GET' && u.pathname === '/api/doi-tac' && t.get('loai') === 'khach' && t.get('co') === '10') {
    const ds = await doc<{ dong: KhachLuu[] }>(cn, DM_KHACH);
    return ds && { dong: ds.dong.filter((k) => khop(boDau(`${k.ten} ${k.ma} ${k.sdt}`), t.get('q') ?? '')).slice(0, 10) };
  }
  return undefined;
}
export const DANH_MUC = [DM_HANG, DM_GIA, DM_KHACH];

// ---------------------------------------------------------------- hàng đợi
export interface Cho {
  khoa: string;
  body: Dong;
  hd: unknown;
  tong: number;
  luc: string;
  loi?: string;
}
const doi = () => window.dispatchEvent(new Event('cho-gui'));
export const docCho = (k: string): Cho[] => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? '[]') as Cho[];
  } catch {
    return [];
  }
};
const ghiCho = (k: string, ds: Cho[]) => (localStorage.setItem(k, JSON.stringify(ds)), doi());
export const themCho = (k: string, c: Cho) => ghiCho(k, [...docCho(k).filter((x) => x.khoa !== c.khoa), c]);
export const boCho = (k: string, khoa: string) =>
  ghiCho(
    k,
    docCho(k).filter((x) => x.khoa !== khoa),
  );

/** Hóa đơn bán lúc mất mạng của người này còn nằm trên máy: mỗi chi nhánh còn bao nhiêu. */
export const choTheoCN = (toi: string): [string, number][] =>
  Object.keys(localStorage)
    .filter((k) => k.startsWith(`sq.cho.${toi}.`))
    .map((k): [string, number] => [k.slice(`sq.cho.${toi}.`.length), docCho(k).length])
    .filter(([, so]) => so > 0);
/** Cộng mọi chi nhánh. `tru`: không đếm chi nhánh này. */
export const demCho = (toi: string, tru?: string) => choTheoCN(toi).reduce((a, [cn, so]) => (cn === tru ? a : a + so), 0);

/** Hóa đơn còn nằm lại của người bán khác trên cùng máy, cùng chi nhánh: máy chủ đòi người có quyền duyệt, hoặc người bán không còn vào được máy này. */
export interface ChoDuyet extends Cho {
  kho: string;
  nguoi: string;
}
export const docChoDuyet = (toi: string, cn: string): ChoDuyet[] =>
  Object.keys(localStorage)
    .map((kho) => ({ kho, m: /^sq\.cho\.([^.]+)\.(.+)$/.exec(kho) }))
    .filter(({ m }) => m && m[1] !== toi && m[2] === cn)
    .flatMap(({ kho, m }) =>
      docCho(kho).map((c) => ({ ...c, loi: c.loi ?? 'Người bán đăng xuất hoặc bị gỡ khỏi máy này trước khi hóa đơn gửi xong', kho, nguoi: m![1]! })),
    );

let dangGui = false;
/** Gửi lần lượt. Mất mạng tiếp thì dừng; máy chủ từ chối thì ghi lý do vào hóa đơn đó và gửi hóa đơn sau. */
export async function guiCho(k: string, gui: (b: Dong) => Promise<{ ma: string }>): Promise<string[]> {
  if (dangGui) return [];
  dangGui = true;
  const xong: string[] = [];
  try {
    for (const c of docCho(k)) {
      try {
        xong.push((await gui(c.body)).ma);
        boCho(k, c.khoa);
      } catch (e) {
        const ma = (e as { ma?: number }).ma ?? 0;
        // 429: máy chủ bảo gửi chậm lại, không phải chê hóa đơn này. Đợi lượt sau gửi tiếp.
        if (!ma || ma === 401 || ma === 429 || ma >= 500) break;
        ghiCho(
          k,
          docCho(k).map((x) => (x.khoa === c.khoa ? { ...x, loi: (e as Error).message } : x)),
        );
      }
    }
  } finally {
    dangGui = false;
  }
  return xong;
}
export function useCho1(k: string) {
  const [ds, dat] = useState(() => docCho(k));
  useEffect(() => {
    const f = () => dat(docCho(k));
    f();
    addEventListener('cho-gui', f);
    addEventListener('storage', f);
    return () => (removeEventListener('cho-gui', f), removeEventListener('storage', f));
  }, [k]);
  return ds;
}
export function useMang() {
  const [co_, dat] = useState(navigator.onLine);
  useEffect(() => {
    const f = () => dat(navigator.onLine);
    const g = (e: Event) => dat((e as CustomEvent<boolean>).detail);
    addEventListener('online', f);
    addEventListener('offline', f);
    addEventListener('mang', g);
    return () => (removeEventListener('online', f), removeEventListener('offline', f), removeEventListener('mang', g));
  }, []);
  return co_;
}
