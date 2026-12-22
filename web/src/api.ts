import { useCallback, useEffect, useRef, useState } from 'react';
import type { Quyen } from '../../shared/quyen.ts';
import { nho, traLoiKhiMatMang } from './mat-mang.ts';

export type Dong = Record<string, any>;
export class LoiApi extends Error {
  constructor(public ma: number, cau: string) {
    super(cau);
  }
}

let chiNhanh = localStorage.getItem('sq.chi_nhanh') ?? '';
export const layChiNhanh = () => chiNhanh;
export function doiChiNhanh(id: string) {
  chiNhanh = id;
  localStorage.setItem('sq.chi_nhanh', id);
}

export async function goi<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, {
      method,
      headers: { 'x-ung-dung': '1', ...(chiNhanh ? { 'x-chi-nhanh': chiNhanh } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    window.dispatchEvent(new CustomEvent('mang', { detail: false }));
    const thay = await traLoiKhiMatMang(chiNhanh, method, url, body).catch(() => undefined);
    if (thay !== undefined) return thay as T;
    throw new LoiApi(0, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại');
  }
  window.dispatchEvent(new CustomEvent('mang', { detail: true }));
  const kq = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/api/dang-nhap' && url !== '/api/toi') window.dispatchEvent(new Event('het-phien'));
  if (!r.ok) throw new LoiApi(r.status, kq.loi ?? 'Có lỗi xảy ra. Hãy thử lại');
  if (method === 'GET') void nho(chiNhanh, url, kq).catch(() => undefined);
  return kq;
}
export const lay = <T = any>(url: string) => goi<T>('GET', url);
export const gui = <T = any>(url: string, b: unknown = {}) => goi<T>('POST', url, b);
export const sua = <T = any>(url: string, b: unknown) => goi<T>('PUT', url, b);

/** Tải dữ liệu theo địa chỉ; đổi địa chỉ thì bỏ kết quả cũ về muộn. */
export function useTai<T = any>(url: string | null) {
  const [t, dat] = useState<{ url?: string | null; data?: T; loi?: string; dang: boolean }>({ dang: !!url });
  const lan = useRef(0);
  const lai = useCallback(() => {
    if (!url) return;
    const n = ++lan.current;
    dat((x) => ({ ...x, dang: true, loi: undefined }));
    lay<T>(url).then((data) => n === lan.current && dat({ url, data, dang: false }), (e) => n === lan.current && dat({ url, loi: e.message, dang: false }));
  }, [url]);
  useEffect(() => {
    lai();
    return () => void lan.current++;
  }, [lai]);
  return { ...t, lai };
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
  thiet_lap: { ten_cua_hang: string; dia_chi: string; sdt: string; loi_cam_on: string; kho_in: 'K80' | 'A5'; in_tu_dong: boolean; cho_ban_am: boolean; bat_ca: boolean; diem_muc: number };
}

export const vnd = (n: number | string | null | undefined) => (n === null || n === undefined ? '' : (Math.round(Number(n)) || 0).toLocaleString('vi-VN'));
export const soLe = (n: number | string | null | undefined) => (n === null || n === undefined ? '' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 3 }));
export const gio = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
export const ngayVN = (lui = 0) => new Date(Date.now() + 7 * 3600_000 - lui * 86400_000).toISOString().slice(0, 10);
export const KY: Record<string, [string, () => [string, string]]> = {
  hom_nay: ['Hôm nay', () => [ngayVN(), ngayVN()]],
  hom_qua: ['Hôm qua', () => [ngayVN(1), ngayVN(1)]],
  bay_ngay: ['7 ngày qua', () => [ngayVN(6), ngayVN()]],
  thang_nay: ['Tháng này', () => [ngayVN().slice(0, 8) + '01', ngayVN()]],
  thang_truoc: ['Tháng trước', () => {
    const [y, m] = ngayVN().split('-').map(Number) as [number, number];
    return [new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10), new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10)];
  }],
  tat_ca: ['Toàn thời gian', () => ['', '']],
};
export const PHUONG_THUC: Record<string, string> = { tien_mat: 'Tiền mặt', chuyen_khoan: 'Chuyển khoản', the: 'Thẻ', vi: 'Ví' };
export const TRANG_THAI: Record<string, [string, string]> = {
  tam: ['Phiếu tạm', 'vang'], hoan_thanh: ['Hoàn thành', 'xanh'], dang_chuyen: ['Đang chuyển', 'vang'], da_nhan: ['Đã nhận', 'xanh'], huy: ['Đã hủy', 'do'], cho: ['Chờ giao', 'vang'], mot_phan: ['Giao một phần', 'vang'],
};
