import { useCallback, useEffect, useRef, useState } from 'react';
import type { ThietLap } from '../../server/ngu-canh.ts';
import type { Quyen } from '../../shared/quyen.ts';
import { khoaNgau } from './khoa.ts';
import { nguoiLuu, nho, traLoiKhiMatMang, xoaNho } from './mat-mang.ts';

export type Dong = Record<string, unknown>;
export class LoiApi extends Error {
  constructor(
    public ma: number,
    cau: string,
    /** Số liệu máy chủ gửi kèm để hỏi lại người dùng. */
    public kem?: Dong,
  ) {
    super(cau);
  }
}
/** Lần bấm trước đã vào sổ mà máy chưa nhận được trả lời; lần bấm này gửi số khác. Sổ vẫn là số của lần trước. */
export class DaGhi extends LoiApi {
  constructor(kq: Dong) {
    const ma = kq.ma ?? (kq.ban as { ma?: string } | undefined)?.ma;
    super(
      409,
      `Phiếu này đã được ghi từ lần bấm trước${ma ? `, mã ${ma}` : ''}, theo số lúc đó. Nếu vừa sửa thì hãy mở phiếu đó để xem và chỉnh lại`,
      kq,
    );
  }
}

/** Người mà màn hình đang mở phục vụ. Gửi kèm mọi lệnh, để thẻ khác đổi sang người khác thì máy chủ từ chối, không ghi việc của người này thành của người kia. */
let nguoiLam = '';
/** Hết hạn đăng nhập, màn đang bị che: việc chạy nền (gửi hóa đơn chờ, hỏi lại giá) phải đứng yên tới khi biết ai vừa vào. */
let dangChe = false;
export const layNguoiLam = () => nguoiLam;
export function datNguoiLam(id: string) {
  nguoiLam = id;
  dangChe = false;
}

let chiNhanh = localStorage.getItem('sq.chi_nhanh') ?? '';
export const layChiNhanh = () => chiNhanh;
export function doiChiNhanh(id: string) {
  chiNhanh = id;
  localStorage.setItem('sq.chi_nhanh', id);
}

const CONG_KHAI = new Set([
  '/api/dang-nhap',
  '/api/dang-nhap-pin',
  '/api/may-moi/ma',
  '/api/may-moi/gui-lai',
  '/api/may-nay',
  '/api/quen-mat-khau',
  '/api/dat-lai-mat-khau',
  '/api/dang-xuat',
]);
/**
 * Mạng treo: còn sóng mà không có đường ra thì lệnh gửi đi không bao giờ có trả lời, màn hình đứng ở "Đang ghi". Quá hạn này coi như mất mạng.
 * Ở quầy hạn ngắn để người bán chuyển sang bán lúc mất mạng được ngay; việc khác thì đợi lâu hơn. Lệnh ghi bấm lại vẫn dùng khóa cũ nên không ghi hai lần.
 */
const NGAN = /^\/api\/(toi$|hang-hoa\/(tim|don-vi)|khuyen-mai\/(dang-chay|cua-khach)|chung-tu\/[^/?]+$|mau-in$|tai-khoan-quy$)/;
const hanCho = (url: string) => (url.endsWith('/ban-hang') ? 20_000 : NGAN.test(url) ? 15_000 : 120_000);

/** Câu trả lời lấy từ bản lưu trên máy vì mất mạng: giá, tồn, khuyến mại trong đó có thể đã cũ. */
const banLuu = new WeakSet<object>();
export const laBanLuu = (kq: object | undefined) => !!kq && banLuu.has(kq);

const LECH = 'sq.lech_gio';
let lech = Number(localStorage.getItem(LECH)) || 0;
/**
 * Giờ của máy chủ. Đồng hồ máy bán hay sai vài phút, máy đặt nhầm múi giờ thì sai cả chục tiếng, mà khung giờ khuyến mại, "Hôm nay" và giờ bán
 * lúc mất mạng phải theo giờ của sổ. Độ lệch nhớ trên máy để mở app lúc mất mạng vẫn đúng.
 */
export const bayGio = () => Date.now() + lech;
let saiGio = 0;
/** Máy chủ sai giờ bao nhiêu mili giây, âm là chậm, 0 là đúng. */
export const mayChuSaiGio = () => saiGio;
/** Máy chủ ghi giờ vào câu trả lời ở đâu đó giữa lúc gửi và lúc nhận. Độ lệch đang dùng còn nằm trong khoảng đó, hơn kém 2 giây, thì giữ nguyên. */
function soGio(r: Response, luc: number) {
  const chu = Number(r.headers.get('x-gio'));
  if (!chu) return;
  // Ô Date do Cloudflare ghi theo đồng hồ của nó; vào thẳng máy chủ thì nó trùng giờ máy chủ. Không lệnh nào chờ quá 2 phút, nên lệch quá 3 phút
  // là máy chủ sai giờ, hay gặp sau khi mất điện. Lúc đó theo giờ Cloudflare, để hóa đơn bán lúc mất mạng không mang giờ sai.
  const lechDate = chu - Date.parse(r.headers.get('date') ?? '');
  const sai = Math.abs(lechDate) > 180_000 ? lechDate : 0;
  const [it, nhieu] = [chu - sai - Date.now(), chu - sai - luc];
  if (lech <= it - 2000 || lech >= nhieu + 2000) {
    lech = Math.round((it + nhieu) / 2);
    localStorage.setItem(LECH, String(lech));
  }
  if (Math.abs(sai - saiGio) < 60_000) return;
  saiGio = sai;
  window.dispatchEvent(new Event('gio'));
}

/** Lệnh đã gửi mà chưa biết kết quả: gửi lại đúng nội dung đó thì dùng lại khóa cũ, máy chủ sẽ không ghi hai lần. */
const dangCho = new Map<string, string>();

let dangLamMoi: Promise<boolean> | undefined;
const lucLamMoi = () => Number(localStorage.getItem('sq.lam_moi') ?? 0);
/** Đổi mã phiên hết hạn. Mỗi mã làm mới chỉ dùng một lần, nên các thẻ đang mở phải xếp hàng, không cùng gửi một mã. `truoc`: lần đổi gần nhất lúc gửi lệnh bị từ chối. */
export function lamMoi(truoc = lucLamMoi()): Promise<boolean> {
  const doi = async () => {
    // Thẻ khác đã đổi sau khi lệnh này gửi đi: dùng luôn mã đó. Đổi thêm lần nữa sẽ làm hỏng lệnh thẻ kia đang gửi.
    if (lucLamMoi() > truoc) return true;
    const nguoi = await nguoiLuu().catch(() => undefined);
    const r = await fetch('/api/lam-moi', { method: 'POST', headers: { 'x-ung-dung': '1', ...(nguoi ? { 'x-nguoi': nguoi } : {}) } });
    const kq = await r.json().catch(() => ({})); // Đọc hết để trình duyệt trả lại đường truyền.
    // Máy bị gỡ, bị đăng xuất từ xa hay tài khoản bị khóa: không để lại danh sách khách, nợ, giá. Hóa đơn chưa gửi nằm ở chỗ khác, vẫn giữ.
    if (r.status === 401 && kq.xoa_luu) {
      await xoaNho();
      window.dispatchEvent(new Event('bo-may'));
    }
    if (r.ok) localStorage.setItem('sq.lam_moi', String(Date.now()));
    return r.ok;
  };
  dangLamMoi ??= (async () => (navigator.locks ? await navigator.locks.request('sq.lam_moi', doi) : await doi()))().finally(() => {
    dangLamMoi = undefined;
  });
  return dangLamMoi;
}

/** Đợi `viec` tới hạn thì thôi, nhưng không cắt ngang: đổi mã phiên mà bỏ giữa chừng thì máy chủ đã đổi còn trình duyệt giữ mã cũ, thành bị đăng xuất. */
const kipHan = <T>(viec: Promise<T>, han?: AbortSignal) =>
  han ? Promise.race([viec, new Promise<never>((_, loi) => han.addEventListener('abort', () => loi(han.reason)))]) : viec;

/** Ô nào khác lúc biểu mẫu vừa mở. Gửi kèm để máy chủ chỉ ghi các ô đó, không đè mất phần người khác vừa sửa ở ô khác. */
export const oVuaDoi = (lucMo: object, nay: object) =>
  Object.entries(nay).flatMap(([k, v]) => (JSON.stringify(v) === JSON.stringify((lucMo as Dong)[k]) ? [] : [k]));

/**
 * Danh mục ít ai sửa (người dùng, quỹ, nhóm, bảng giá, mẫu in) mà màn nào, hộp nào cũng cần để hiện tên. Nhớ lại nửa phút để ô chọn có ngay, máy chủ
 * khỏi trả lời đi trả lời lại. Thẻ này ghi việc gì thì bỏ hết, nên vừa sửa là thấy; máy khác sửa thì chậm nhất nửa phút sau mở lại sẽ thấy.
 */
const GIU_DANH_MUC = 30_000;
const danhMuc = new Map<string, { luc: number; cho: Promise<unknown>; kq?: unknown }>();
const conMoi = (url: string | null) => {
  const d = danhMuc.get(url ?? '');
  return d && performance.now() - d.luc < GIU_DANH_MUC ? d : undefined;
};
/** Bán xong là in ngay bằng mẫu in và tài khoản vừa dùng, không hỏi lại. Hai đường kia gửi bằng POST nhưng chỉ đọc. */
const KHONG_SUA_DANH_MUC = new Set(['/api/ban-hang', '/api/hang-hoa/don-vi', '/api/phieu/hang']);

export async function goi<T = Dong>(method: string, url: string, body?: unknown): Promise<T> {
  if (method === 'GET' || KHONG_SUA_DANH_MUC.has(url)) return goi1<T>(method, url, body);
  // Bỏ cả lúc gửi lẫn lúc xong: danh mục hỏi giữa chừng có thể còn là bản trước khi sửa.
  danhMuc.clear();
  return goi1<T>(method, url, body).finally(() => danhMuc.clear());
}
/** Câu trả lời muộn của người trước không được che màn của người vừa vào. */
function baoHetPhien(nguoi: string) {
  if (nguoi !== nguoiLam) return;
  dangChe = !!nguoi;
  window.dispatchEvent(new Event('het-phien'));
}
async function goi1<T>(method: string, url: string, body?: unknown): Promise<T> {
  const rieng = !CONG_KHAI.has(url) && url !== '/api/toi';
  if (dangChe && rieng) throw new LoiApi(401, 'Bạn cần đăng nhập');
  const nguoi = rieng ? nguoiLam : '';
  const chu = body === undefined ? undefined : JSON.stringify(body);
  const lenh = method === 'GET' ? '' : `${chiNhanh} ${method} ${url} ${chu ?? ''}`;
  const khoa = lenh && (dangCho.get(lenh) ?? khoaNgau());
  if (khoa) dangCho.set(lenh, khoa);
  const gui1 = async (han?: AbortSignal) => {
    const luc = Date.now();
    const r = await fetch(url, {
      method,
      signal: han,
      headers: {
        'x-ung-dung': '1',
        ...(khoa ? { 'x-khoa-lap': khoa } : {}),
        ...(chiNhanh ? { 'x-chi-nhanh': chiNhanh } : {}),
        ...(nguoi ? { 'x-nguoi-lam': nguoi } : {}),
        ...(chu === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: chu,
    });
    soGio(r, luc);
    return r;
  };
  let r: Response;
  let kq: Dong & { loi?: string };
  // Máy chủ báo xong mà thân trả lời không về hết (mạng đứt giữa chừng) thì phải coi như mất mạng. Coi là rỗng thì màn hình hỏng,
  // bản lưu để bán lúc mất mạng thành rỗng, và lệnh ghi mất khóa nên bấm lại là ghi hai lần.
  const doc = (x: Response) => x.json().catch((e) => (x.ok ? Promise.reject(e) : {}));
  const thu = async () => {
    const han = AbortSignal.timeout?.(hanCho(url)); // Safari cũ chưa có thì đợi như trước.
    let truoc = lucLamMoi();
    let r = await gui1(han);
    // Lệnh gửi lại có thể trúng đúng lúc thẻ khác đổi mã, nên thử thêm vài lần trước khi coi là hết phiên.
    for (let lan = 0; lan < 3 && r.status === 401 && !CONG_KHAI.has(url) && (await kipHan(lamMoi(truoc), han)); lan++) {
      truoc = lucLamMoi();
      r = await gui1(han);
    }
    // Cổng HTTPS còn chạy mà app đang tắt: cổng tự trả lời thay. Với người bán thì cũng như mất mạng.
    if (r.status >= 502 && r.status <= 504 && !r.headers.get('content-type')?.includes('json')) throw new Error('app đang tắt');
    return [r, (await doc(r)) as Dong & { loi?: string }] as const;
  };
  const bat = Date.now();
  // Tra đơn vị gửi bằng POST vì danh sách hàng dài, nhưng chỉ đọc.
  const chiDoc = method === 'GET' || url === '/api/hang-hoa/don-vi';
  try {
    [r, kq] = await thu().catch(async (e) => {
      // Mạng chớp một cái khi đang đọc: gọi lại một lần rồi mới dùng bản lưu trên máy, vì giá trong bản lưu có thể đã cũ.
      if (!chiDoc || !navigator.onLine || Date.now() - bat > 3000) throw e;
      await new Promise((x) => setTimeout(x, 300));
      return thu();
    });
  } catch {
    window.dispatchEvent(new CustomEvent('mang', { detail: false }));
    const thay = await traLoiKhiMatMang(chiNhanh, method, url, body).catch(() => undefined);
    if (thay !== undefined) {
      if (thay && typeof thay === 'object') banLuu.add(thay);
      return thay as T;
    }
    throw new LoiApi(0, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại');
  }
  window.dispatchEvent(new CustomEvent('mang', { detail: true }));
  // Máy chủ đã trả lời dứt khoát thì bỏ khóa. Lỗi 5xx có thể là đã ghi rồi mới đứt, nên giữ khóa cho lần gửi lại.
  if (r.status < 500) dangCho.delete(lenh);
  if (r.status === 401 && rieng) baoHetPhien(nguoi);
  if (!r.ok) throw new LoiApi(r.status, kq.loi ?? 'Có lỗi xảy ra. Hãy thử lại', kq);
  if (method === 'GET') void nho(chiNhanh, url, kq).catch(() => undefined);
  // Lần bấm trước đã vào sổ rồi mạng mới đứt, sau đó người dùng sửa số và bấm lại: sổ giữ số cũ, đừng để màn hình báo đã ghi số mới.
  // Bán hàng tự xử lý vì còn phải in và mở hóa đơn mới.
  if (kq.da_co === true && !url.endsWith('/ban-hang') && /"khoa_lap":/.test(chu ?? '')) throw new DaGhi(kq);
  return kq as T;
}
export const lay = <T = Dong>(url: string) => goi<T>('GET', url);
export const gui = <T = Dong>(url: string, b: unknown = {}) => goi<T>('POST', url, b);
export const bo = <T = Dong>(url: string) => goi<T>('DELETE', url);
export const sua = <T = Dong>(url: string, b: unknown) => goi<T>('PUT', url, b);

/** Tải dữ liệu theo địa chỉ; đổi địa chỉ thì bỏ kết quả cũ về muộn. */
export function useTai<T = Dong>(url: string | null) {
  const [t, dat] = useState<{ url?: string | null; data?: T; loi?: string; dang: boolean }>({ dang: !!url });
  const lan = useRef(0);
  const lai = useCallback(() => {
    // Không còn hỏi địa chỉ nào: số đang giữ không được coi là mới nữa, hỏi lại đúng địa chỉ cũ vẫn phải đợi trả lời.
    if (!url) return dat((x) => (x.url || x.loi || x.dang ? { data: x.data, dang: false } : x));
    const n = ++lan.current;
    dat((x) => ({ ...x, dang: true, loi: undefined }));
    lay<T>(url).then(
      (data) => n === lan.current && dat({ url, data, dang: false }),
      (e) => n === lan.current && dat({ url, loi: e.message, dang: false }),
    );
  }, [url]);
  useEffect(() => {
    lai();
    return () => void lan.current++;
  }, [lai]);
  // Hỏi hỏng vì hết hạn đăng nhập: vào lại thì tự hỏi lại, khỏi để màn hình đứng ở câu báo lỗi.
  const hong = !!t.loi;
  useEffect(() => {
    if (!hong) return;
    addEventListener('vao-lai', lai);
    return () => removeEventListener('vao-lai', lai);
  }, [hong, lai]);
  // `cu`: số đang hiện là của địa chỉ trước, ví dụ vừa đổi kỳ báo cáo mà mạng chậm. Nơi dùng phải làm mờ đi.
  return { ...t, cu: t.dang && !!t.data && t.url !== url, lai };
}

/** Hỏi một danh mục ít đổi. Nhiều nơi cùng hỏi một lúc thì chỉ gửi một lệnh. */
export function layDanhMuc<T>(url: string): Promise<T> {
  const co = conMoi(url);
  if (co) return co.cho as Promise<T>;
  const moi: { luc: number; cho: Promise<T>; kq?: T } = { luc: performance.now(), cho: lay<T>(url) };
  danhMuc.set(url, moi);
  const quen = () => void (danhMuc.get(url) === moi && danhMuc.delete(url));
  // Hỏi hỏng, hay mạng đứt phải dùng bản lưu trên máy, thì lần sau hỏi lại ngay.
  moi.cho.then((kq) => {
    if (laBanLuu(kq as object)) quen();
    else moi.kq = kq;
  }, quen);
  return moi.cho;
}
/** Danh mục cho ô chọn, ô lọc. Màn dùng để sửa chính danh mục đó thì dùng `useTai`, vì cần số mới nhất và cần tải lại sau khi lưu. */
export function useDanhMuc<T>(url: string | null): T | undefined {
  const [t, dat] = useState(() => ({ url, kq: conMoi(url)?.kq as T | undefined }));
  useEffect(() => {
    let con = true;
    if (url)
      layDanhMuc<T>(url).then(
        (kq) => con && dat((x) => (x.url === url && x.kq === kq ? x : { url, kq })),
        () => undefined,
      );
    return () => {
      con = false;
    };
  }, [url]);
  return t.url === url ? t.kq : undefined;
}

export const thamSo = (o: Record<string, unknown>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== '' && v !== null && v !== undefined && v !== false) p.set(k, String(v));
  return p.toString();
};

export interface Toi {
  id: string;
  ten: string;
  ten_dang_nhap: string;
  vai_tro: string;
  quyen: Quyen[];
  chi_nhanh: { id: string; ten: string }[];
  thiet_lap: ThietLap;
  can_ma2: boolean;
  ma2: boolean;
  nen_ma2: boolean;
  co_pin: boolean;
  con_ma_du_phong: number;
  bao_an_ninh: number;
  chay_thu: boolean;
  /** Đang nhận mật khẩu 123456 và không hỏi mã 6 số, chỉ mở trong mạng nhà. */
  che_do_thu: 'nha' | 'mo' | null;
}

export const vnd = (n: number | string | null | undefined) =>
  n === null || n === undefined ? '' : (Math.round(Number(n)) || 0).toLocaleString('vi-VN');
export const soLe = (n: number | string | null | undefined, le = 3) =>
  n === null || n === undefined ? '' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: le });
/** Mức giảm của một voucher, viết thành chữ. */
export const giamVoucher = (v: { kieu: string; giam: number; giam_toi_da: number }) =>
  v.kieu === 'tien' ? vnd(v.giam) : `${v.giam}%${v.giam_toi_da ? `, tối đa ${vnd(v.giam_toi_da)}` : ''}`;
export const gio = (s: string | null | undefined) =>
  s
    ? new Date(s).toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';
/** Ngày cuối của tháng `t`, dạng 2026-12. */
export const cuoiThang = (t: string) => new Date(Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)), 0)).toISOString().slice(0, 10);
/** Ngày ở Việt Nam của một thời điểm. */
export const ngayCua = (luc: string) => new Date(Date.parse(luc) + 7 * 3600_000).toISOString().slice(0, 10);
export const ngayVN = (lui = 0) => new Date(bayGio() + 7 * 3600_000 - lui * 86400_000).toISOString().slice(0, 10);
export const KY: Record<string, [string, () => [string, string]]> = {
  hom_nay: ['Hôm nay', () => [ngayVN(), ngayVN()]],
  hom_qua: ['Hôm qua', () => [ngayVN(1), ngayVN(1)]],
  bay_ngay: ['7 ngày qua', () => [ngayVN(6), ngayVN()]],
  ba_muoi_ngay: ['30 ngày qua', () => [ngayVN(29), ngayVN()]],
  thang_nay: ['Tháng này', () => [`${ngayVN().slice(0, 8)}01`, ngayVN()]],
  nam_nay: ['Năm nay', () => [`${ngayVN().slice(0, 4)}-01-01`, ngayVN()]],
  thang_truoc: [
    'Tháng trước',
    () => {
      const [y, m] = ngayVN().split('-').map(Number) as [number, number];
      return [new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10), new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10)];
    },
  ],
  tat_ca: ['Toàn thời gian', () => ['', '']],
};
/** Khoảng ngày viết vào đường dẫn sang trang khác, để trang đó mở ra đúng khoảng đang xem. */
export const kyVaoDuong = ([tu, den]: [string, string]) => (tu || den ? { tu, den } : { ky: 'tat_ca' });
/** Khoảng ngày đọc từ đường dẫn. Đường dẫn không ghi thì lấy khoảng `macDinh`. */
export const kyTuDuong = (ts: URLSearchParams, macDinh: string): [string, string] => {
  const [tu, den] = ['tu', 'den'].map((k) => (/^\d{4}-\d{2}-\d{2}$/.test(ts.get(k) ?? '') ? ts.get(k)! : ''));
  return tu || den ? [tu!, den!] : KY[ts.get('ky') === 'tat_ca' ? 'tat_ca' : macDinh]![1]();
};
export const PHUONG_THUC: Record<string, string> = { tien_mat: 'Tiền mặt', chuyen_khoan: 'Chuyển khoản', the: 'Thẻ', vi: 'Ví' };
export const TRANG_THAI: Record<string, [string, string]> = {
  tam: ['Phiếu tạm', 'vang'],
  hoan_thanh: ['Hoàn thành', 'xanh'],
  dang_chuyen: ['Đang chuyển', 'vang'],
  da_nhan: ['Đã nhận', 'xanh'],
  huy: ['Đã hủy', 'do'],
  cho: ['Chờ giao', 'vang'],
  mot_phan: ['Giao một phần', 'vang'],
};
/** Loại phiếu thu chi, dùng chung cho sổ quỹ và báo cáo cuối ngày. */
export const LOAI_QUY: Record<string, string> = {
  ban_hang: 'Tiền bán hàng',
  tra_hang: 'Hoàn tiền trả hàng',
  nhap_hang: 'Trả tiền nhập hàng',
  tra_nhap: 'Nhà cung cấp hoàn tiền',
  chi_phi_nhap: 'Chi phí nhập trả bên khác',
  mua_dich_vu: 'Trả tiền dịch vụ',
  thu_no: 'Thu nợ khách',
  tra_no: 'Trả nợ nhà cung cấp',
  dat_coc: 'Đặt cọc',
  thu_ho: 'Bên giao hàng nộp tiền thu hộ',
  phi_giao: 'Trả phí giao hàng',
  sua_chua: 'Tiền sửa chữa',
  tam_ung: 'Tạm ứng lương',
  luong: 'Trả lương',
  chuyen_quy: 'Chuyển tiền giữa các quỹ',
  ban_voucher: 'Bán voucher',
  lech_ca: 'Tiền thừa, thiếu khi kết ca',
  khac: 'Thu chi khác',
};
/** Kết quả của một tin Zalo cảm ơn khách. */
export const TT_TIN: Record<string, [string, string]> = {
  cho: ['Đang chờ', 'vang'],
  dang_gui: ['Đang gửi', 'vang'],
  da_gui: ['Zalo đã nhận', 'xanh'],
  khong_ro: ['Không rõ khách nhận chưa', 'vang'],
  bo: ['Không gửi', ''],
  loi: ['Zalo không nhận', 'do'],
};
/** Việc sinh ra một dòng nợ. */
/** Loại dòng thẻ kho. */
export const LOAI_KHO: Record<string, string> = {
  dau_ky: 'Tồn đầu',
  ban: 'Bán hàng',
  tra_hang: 'Khách trả',
  nhap: 'Nhập hàng',
  tra_nhap: 'Trả hàng nhập',
  kiem_kho: 'Kiểm kho',
  chuyen_di: 'Chuyển đi',
  chuyen_den: 'Chuyển đến',
  san_xuat: 'Sản xuất',
  xuat_huy: 'Xuất hủy',
  huy: 'Hủy phiếu',
};
export const LOAI_NO: Record<string, string> = {
  ban_hang: 'Bán hàng',
  tra_hang: 'Trả hàng',
  nhap_hang: 'Nhập hàng',
  tra_nhap: 'Trả hàng nhập',
  mua_dich_vu: 'Mua dịch vụ',
  sua_chua: 'Tiền sửa chữa',
  thu_no: 'Thu nợ',
  tra_no: 'Trả nợ',
  dieu_chinh: 'Điều chỉnh',
  chiet_khau: 'Chiết khấu',
  thu_ho: 'Thu hộ',
  phi_giao: 'Phí giao hàng',
  can_tru: 'Cấn trừ nợ',
  huy: 'Hủy',
};
export const DOI_TUONG: Record<string, string> = {
  khach: 'Khách hàng',
  ncc: 'Nhà cung cấp',
  giao_hang: 'Bên giao hàng',
  nhan_vien: 'Nhân viên',
  khac: 'Người khác',
};
export const TT_GIAO: Record<string, [string, string]> = {
  cho_giao: ['Chờ giao', 'vang'],
  dang_giao: ['Đang giao', 'vang'],
  da_giao: ['Đã giao', 'xanh'],
  dang_hoan: ['Đang chuyển hoàn', 'do'],
  da_hoan: ['Đã hoàn', 'do'],
  huy: ['Đã hủy', 'do'],
};
export const TT_SUA: Record<string, [string, string]> = {
  tiep_nhan: ['Mới nhận', 'vang'],
  dang_sua: ['Đang sửa', 'vang'],
  xong: ['Sửa xong, chờ lấy', 'xanh'],
  da_tra: ['Đã trả khách', ''],
  huy: ['Đã hủy', 'do'],
};
export const THUE_SUAT: Record<string, string> = { KCT: 'Không chịu thuế', '0': '0%', '5': '5%', '8': '8%', '10': '10%' };
