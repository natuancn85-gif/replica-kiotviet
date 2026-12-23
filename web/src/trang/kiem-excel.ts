// Đọc số đếm từ tệp Excel rồi ghép với hàng của phiếu kiểm kho.
import type { HangCuaPhieu } from '../../../shared/kieu.ts';
import { type DongPhieu, tuHang } from './dong-phieu.ts';

export const COT_KIEM = ['Mã hàng', 'Mã vạch', 'Số đếm'];
export const gon = (s: unknown) =>
  String(s ?? '')
    .normalize('NFC')
    .trim();
export const thuong = (s: unknown) => gon(s).toLowerCase();
export interface DongTep {
  so: number;
  ma: string;
  vach: string;
  dem: number | null;
}
export interface KetQua {
  duoc: DongPhieu[];
  loi: { so: number; ma: string; loi: string }[];
}

/** Ô kiểu số, hoặc chữ viết số thường như 12 hay 12,5. Chữ có dấu chấm thì không đoán là nghìn hay số lẻ. */
export function docSo(v: unknown): number | null {
  const n = typeof v === 'number' ? v : /^\d+(,\d{1,3})?$/.test(gon(v)) ? Number(gon(v).replace(',', '.')) : -1;
  return n >= 0 && n <= 1e6 && Number.isInteger(Number((n * 1000).toPrecision(12))) ? n : null;
}
export function docDong(o: unknown[][]): DongTep[] {
  const dau = (o[0] ?? []).map(thuong);
  const [ma, vach, dem] = COT_KIEM.map((t) => dau.indexOf(thuong(t))) as [number, number, number];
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
