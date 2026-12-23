// Đọc danh sách hàng từ tệp Excel để đưa vào giỏ hàng đang bán.
import type { HangTim } from '../../../shared/kieu.ts';
import { tienDong } from '../../../shared/tinh.ts';
import { docSo, gon, thuong } from './kiem-excel.ts';

export const COT_BAN = ['Mã hàng', 'Mã vạch', 'Số lượng', 'Đơn giá', 'Giảm giá', 'Ghi chú'];
/** Ô trống là undefined, ô ghi sai là null. */
export interface DongBan {
  so: number;
  ma: string;
  vach: string;
  sl: number | null;
  gia: number | null | undefined;
  giam: number | null | undefined;
  ghi: string;
}
export interface MonVao {
  r: HangTim;
  sl: number;
  gia?: number;
  giam?: number;
  ghiChu?: string;
}
export interface KetQuaBan {
  duoc: MonVao[];
  loi: { so: number; ma: string; loi: string }[];
}

/** Tiền đồng: ô kiểu số, hoặc chữ như 12000 hay 12.000. */
function docTien(v: unknown): number | null | undefined {
  if (!gon(v)) return undefined;
  const n = typeof v === 'number' ? v : /^\d+$|^\d{1,3}(\.\d{3})+$/.test(gon(v)) ? Number(gon(v).replaceAll('.', '')) : -1;
  return Number.isInteger(n) && n >= 0 && n <= 1e10 ? n : null;
}
export function docBan(o: unknown[][]): DongBan[] {
  const dau = (o[0] ?? []).map(thuong);
  const [ma, vach, sl, gia, giam, ghi] = COT_BAN.map((t) => dau.indexOf(thuong(t))) as [number, number, number, number, number, number];
  if (sl < 0 || (ma < 0 && vach < 0))
    throw new Error('Dòng đầu của file phải có cột "Số lượng" và cột "Mã hàng" hoặc "Mã vạch". Hãy tải file mẫu về rồi điền vào');
  const ds = o
    .slice(1)
    .map((d, i) => ({
      so: i + 2,
      ma: gon(d[ma]),
      vach: gon(d[vach]),
      sl: docSo(d[sl]),
      gia: docTien(d[gia]),
      giam: docTien(d[giam]),
      ghi: gon(d[ghi]),
    }))
    .filter((_, i) => o[i + 1]!.some((v) => gon(v)));
  if (!ds.length) throw new Error('File không có dòng hàng nào');
  if (ds.length > 1000) throw new Error('Một hóa đơn nhận nhiều nhất 1.000 dòng. Hãy chia file ra nhiều hóa đơn');
  return ds;
}

/** Lý do dòng này không vào giỏ được, hoặc trống. */
function loiDong(x: DongBan, h: HangTim | undefined, duocGiam: boolean): string {
  if (!x.ma && !x.vach) return 'Chưa có mã hàng hoặc mã vạch';
  if (!h) return x.ma ? 'Không có hàng đang bán nào mang mã này' : 'Không có hàng đang bán nào mang mã vạch này';
  if (!h.ban_duoc) return `${h.ten} không bán ở quầy này theo ${h.don_vi}`;
  if (!x.sl) return 'Số lượng phải là số lớn hơn 0, tối đa 3 số lẻ';
  if (x.gia === null) return 'Đơn giá phải là số nguyên từ 0 trở lên';
  if (x.giam === null) return 'Giảm giá phải là số nguyên từ 0 trở lên';
  if (!duocGiam && x.gia !== undefined && x.gia !== h.gia_ban) return 'Bạn không có quyền sửa giá bán. Hãy để trống ô Đơn giá';
  if (!duocGiam && x.giam) return 'Bạn không có quyền giảm giá. Hãy để trống ô Giảm giá';
  if ((x.giam ?? 0) > tienDong(x.sl, x.gia ?? h.gia_ban)) return 'Giảm giá lớn hơn tiền của dòng';
  if (x.ghi.length > 500) return 'Ghi chú dài quá 500 chữ';
  return '';
}
/** Ghép từng dòng của tệp với hàng tìm được. Mã hàng là đơn vị cơ bản, mã vạch là đúng đơn vị của mã đó. */
export function ghepBan(ds: DongBan[], hang: HangTim[], duocGiam: boolean): KetQuaBan {
  const kq: KetQuaBan = { duoc: [], loi: [] };
  for (const x of ds) {
    const r = x.ma ? hang.find((k) => k.la_goc && thuong(k.ma) === thuong(x.ma)) : hang.find((k) => x.vach && thuong(k.ma_vach) === thuong(x.vach));
    const loi = loiDong(x, r, duocGiam);
    if (loi || !r) kq.loi.push({ so: x.so, ma: x.ma || x.vach, loi });
    else kq.duoc.push({ r, sl: x.sl!, gia: x.gia ?? undefined, giam: x.giam ?? undefined, ghiChu: x.ghi || undefined });
  }
  return kq;
}
