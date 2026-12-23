// Danh sách mọi màn, đọc từ chính mã giao diện. Thêm màn mới là bài thử tự đi qua màn đó; thêm kiểu đường dẫn lạ thì bài thử đỏ.
import { readFileSync } from 'node:fs';

const doc = (f: string) => readFileSync(new URL(`../web/src/${f}`, import.meta.url), 'utf8');
/** Các cặp ['ma-tab', 'Tên tab' ...] trong một đoạn mã. */
const tab = (f: string, tu: string, den: string) => {
  const s = doc(f);
  const a = s.indexOf(tu);
  const b = s.indexOf(den, a);
  if (a < 0 || b < 0) throw new Error(`Không thấy danh sách mục trong ${f}, hãy sửa e2e/ds-man.ts`);
  const ds = [...s.slice(a, b).matchAll(/\['([a-z0-9-]+)', '/g)].map((m) => m[1]!);
  if (ds.length < 2) throw new Error(`Danh sách mục trong ${f} rỗng, hãy sửa e2e/ds-man.ts`);
  return ds;
};
const LOAI = [...doc('trang/ChiTietPhieu.tsx').matchAll(/^ {2}([A-Z]{2}): (\{[\s\S]*?\}),$/gm)].map((m) => ({
  ma: m[1]!,
  lap: m[2]!.includes('lap:'),
}));
/** Đường dẫn chỉ để chuyển tiếp sang màn khác thì không phải một màn. */
const CHUYEN = [...doc('main.tsx').matchAll(/\bpath="([^"]+)" element=\{<Navigate/g)].map((m) => `/${m[1]!.replace(/^\//, '')}`);
const THAM_SO: Record<string, () => string[]> = {
  'phieu/:loai': () => LOAI.map((l) => l.ma),
  'phieu/:loai/lap': () => LOAI.filter((l) => l.lap && l.ma !== 'TH').map((l) => l.ma),
  // Phiếu trả hàng lập ngay trong hóa đơn gốc, không có màn lập riêng (LapPhieu.tsx chặn sẵn).
  'doi-tac/:loai': () => ['khach', ...[...doc('trang/DoiTac.tsx').matchAll(/'?([a-z-]+)'?: '(?:ncc|giao_hang)'/g)].map((m) => m[1]!)],
  'bao-hanh/:tab?': () => ['', ...[...doc('trang/BaoHanh.tsx').matchAll(/useParams\(\)\.tab === '([a-z-]+)'/g)].map((m) => m[1]!)],
  'thiet-lap/:tab?': () => ['', ...tab('trang/ThietLap.tsx', "['cua-hang'", 'export default function ThietLap')],
  'nhan-vien/:tab': () => tab('trang/NhanVien.tsx', "['ho-so'", "tab === 'ho-so' ?"),
  'phan-tich/:ten': () => tab('trang/PhanTich.tsx', "['kinh-doanh'", '];'),
  'tien-chuyen-khoan/:tab?': () => ['', ...tab('trang/TienChuyenKhoan.tsx', "['canh-bao'", 'const Trang')],
  'bao-cao/:ten': () => tab('trang/BaoCao.tsx', "['cuoi-ngay'", '];'),
};

export function dsMan(): string[] {
  const duong = [...doc('main.tsx').matchAll(/\bpath="([^"]+)"/g)].map((m) => m[1]!.replace(/^\//, '')).filter((d) => d !== '*' && d !== 'dang-nhap');
  const ra = ['/'];
  for (const d of duong) {
    if (!d.includes(':')) ra.push(`/${d}`);
    else if (!THAM_SO[d]) throw new Error(`Đường dẫn ${d} chưa có trong e2e/ds-man.ts`);
    else for (const v of THAM_SO[d]!()) ra.push(`/${d.replace(/:[a-z]+\??/, v)}`.replace(/\/$/, ''));
  }
  return [...new Set(ra)].filter((d) => !CHUYEN.includes(d));
}
