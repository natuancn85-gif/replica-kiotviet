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

export const CACH_CHIA = ['tuoi', 'gioi_tinh', 'tinh_thanh'] as const;
type CachChia = (typeof CACH_CHIA)[number];
/** Tỉnh mua nhiều nhất đứng trước. */
const xepTinh = (a: NhomKhachMua, b: NhomKhachMua) => b.tien - a.tien || b.so - a.so || (a.ten < b.ten ? -1 : 1);

/** Mỗi khách thuộc dòng nào ở từng cách chia. Số khách của một dòng và danh sách mở ra từ dòng đó cùng lấy ở đây nên luôn khớp nhau. */
export function xepKhach<T extends OChiaKhach>(ds: T[]): (T & { thuoc: Record<CachChia, string> })[] {
  const tuoi = (n: number | null) => (n === null || n < 0 ? CHUA_RO : TUOI.find(([, den]) => n < den)![0]);
  // Cùng một tỉnh mà gõ hoa, thường khác nhau thì là một: lấy cách viết gặp đầu tiên, nên nơi gọi phải đưa khách theo một thứ tự cố định.
  const viet = new Map<string, string>();
  const tinh = (s: string) => {
    const t = s.trim();
    if (!t) return CHUA_RO;
    const khoa = t.normalize('NFC').toLowerCase();
    if (!viet.has(khoa)) viet.set(khoa, t);
    return viet.get(khoa)!;
  };
  const theoTinh = gop(ds, (k) => tinh(k.khu_vuc)).filter((o) => o.ten !== CHUA_RO);
  const khac = new Set(
    theoTinh
      .sort(xepTinh)
      .slice(SO_TINH)
      .map((o) => o.ten),
  );
  return ds.map((k) => {
    const t = tinh(k.khu_vuc);
    return { ...k, thuoc: { tuoi: tuoi(k.tuoi), gioi_tinh: GIOI[k.gioi_tinh] ?? CHUA_RO, tinh_thanh: khac.has(t) ? TINH_KHAC : t } };
  });
}
/** Cộng một cách chia bất kỳ thì ra đúng số khách và số tiền của cả kỳ. */
export function chiaKhach(ds: ReturnType<typeof xepKhach>): Record<CachChia, NhomKhachMua[]> {
  const theo = (o: CachChia) => gop(ds, (k) => k.thuoc[o]);
  const tinh = theo('tinh_thanh');
  const cuoi = [TINH_KHAC, CHUA_RO];
  return {
    tuoi: theoThuTu(
      theo('tuoi'),
      TUOI.map(([t]) => t),
    ),
    gioi_tinh: theoThuTu(theo('gioi_tinh'), Object.values(GIOI)),
    tinh_thanh: [...tinh.filter((o) => !cuoi.includes(o.ten)).sort(xepTinh), ...cuoi.flatMap((t) => tinh.find((o) => o.ten === t) ?? [])],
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
