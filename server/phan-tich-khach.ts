// Chia khách đã mua trong kỳ theo độ tuổi, giới tính, tỉnh thành; và những khách nợ lâu nhất.
import type { KhachNoLau, NhomKhachMua } from '../shared/kieu.ts';
import { cotTinh } from './loc-ho-so.ts';
import { co, type NguCanh } from './ngu-canh.ts';

export const CHUA_RO = 'Chưa rõ';
const TINH_KHAC = 'Các tỉnh khác';
/** Số tỉnh hiện riêng, mua nhiều nhất trước. Phần còn lại gộp một dòng. */
const SO_TINH = 10;
const TUOI: [string, number][] = [
  ['Dưới 18', 18],
  ['18 đến 24', 25],
  ['25 đến 34', 35],
  ['35 đến 44', 45],
  ['45 đến 54', 55],
  ['Từ 55', 1e9],
];
const GIOI: Record<string, string> = { nam: 'Nam', nu: 'Nữ' };

export interface OChiaKhach {
  mua: number;
  tuoi: number | null;
  gioi_tinh: string;
  khu_vuc: string;
}
function gop<T extends { mua: number }>(ds: T[], ten: (k: T) => string): NhomKhachMua[] {
  const m = new Map<string, NhomKhachMua>();
  for (const k of ds) {
    const t = ten(k);
    const o = m.get(t) ?? { ten: t, so: 0, tien: 0 };
    m.set(t, { ten: t, so: o.so + 1, tien: o.tien + k.mua });
  }
  return [...m.values()];
}
/** Đủ mọi nhóm theo thứ tự cho sẵn, nhóm trống là 0; chỉ dòng Chưa rõ mới bỏ khi không có ai. */
const theoThuTu = (ds: NhomKhachMua[], ten: string[]) =>
  [...ten, CHUA_RO].flatMap((t) => ds.find((o) => o.ten === t) ?? (t === CHUA_RO ? [] : [{ ten: t, so: 0, tien: 0 }]));

/** Cộng một cách chia bất kỳ thì ra đúng số khách và số tiền của cả kỳ. */
export function chiaKhach(ds: OChiaKhach[]): { tuoi: NhomKhachMua[]; gioi_tinh: NhomKhachMua[]; tinh_thanh: NhomKhachMua[] } {
  const tuoi = (n: number | null) => (n === null || n < 0 ? CHUA_RO : TUOI.find(([, den]) => n < den)![0]);
  // Cùng một tỉnh mà gõ hoa, thường khác nhau thì là một: lấy cách viết gặp đầu tiên.
  const viet = new Map<string, string>();
  const tinh = (s: string) => {
    const t = s.trim();
    if (!t) return CHUA_RO;
    const khoa = t.normalize('NFC').toLowerCase();
    if (!viet.has(khoa)) viet.set(khoa, t);
    return viet.get(khoa)!;
  };
  const theoTinh = gop(ds, (k) => tinh(k.khu_vuc));
  const co = theoTinh.filter((o) => o.ten !== CHUA_RO).sort((a, b) => b.tien - a.tien || b.so - a.so || (a.ten < b.ten ? -1 : 1));
  const khac = co.slice(SO_TINH).reduce((a, o) => ({ ten: TINH_KHAC, so: a.so + o.so, tien: a.tien + o.tien }), { ten: TINH_KHAC, so: 0, tien: 0 });
  return {
    tuoi: theoThuTu(
      gop(ds, (k) => tuoi(k.tuoi)),
      TUOI.map(([t]) => t),
    ),
    gioi_tinh: theoThuTu(
      gop(ds, (k) => GIOI[k.gioi_tinh] ?? CHUA_RO),
      Object.values(GIOI),
    ),
    tinh_thanh: [...co.slice(0, SO_TINH), ...(khac.so ? [khac] : []), ...theoTinh.filter((o) => o.ten === CHUA_RO)],
  };
}

/** Mười khách nợ lâu nhất, tuổi nợ tính như danh sách khách. Người không được xem nợ khách thì không có. */
export async function noLauNhat(x: NguCanh): Promise<KhachNoLau[] | null> {
  if (!co(x, 'khach.no')) return null;
  const cot = cotTinh('khach');
  return x.db.q<KhachNoLau>(
    `select d.id, d.ma, d.ten, d.no, ${cot.so_ngay_no} as so_ngay_no, ${cot.gd_cuoi} as gd_cuoi from doi_tac d
      where d.loai = 'khach' and d.chi_nhanh_id = $1 and d.no > 0 order by so_ngay_no desc nulls last, d.no desc, d.ma limit 10`,
    [x.cn],
  );
}
