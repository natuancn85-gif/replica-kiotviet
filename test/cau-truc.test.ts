// Cấu trúc mã: ranh giới khối (4.8), không vòng phụ thuộc (4.12), cỡ tệp (4.11), không tắt kiểm lén (4.16), nợ kỹ thuật (4.14),
// mọi đường dẫn giao diện gọi có thật ở máy chủ (7.12), chữ trên màn hình là tiếng Việt (5.7).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { Hono } from 'hono';
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';
import { taoApp } from '../server/app.ts';
import { CAU_HINH } from './giup.ts';

const GOC = new URL('..', import.meta.url).pathname;
const doc = (p: string) => readFileSync(join(GOC, p), 'utf8');
const lietKe = (tm: string, hop: RegExp): string[] =>
  readdirSync(join(GOC, tm), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? lietKe(`${tm}/${f.name}`, hop) : hop.test(f.name) ? [`${tm}/${f.name}`] : [])).sort(); // biome-ignore format: gọn
const CHAY = ['server', 'shared', 'web/src'].flatMap((t) => lietKe(t, /\.tsx?$/));
const MOI = [
  ...CHAY,
  ...['test', 'e2e', 'cong-cu'].flatMap((t) => lietKe(t, /\.(tsx?|cjs|mjs|js|py|sh)$/)),
  ...lietKe('server', /\.sql$/),
  ...lietKe('web', /\.(css|html)$/),
];

type Nut = { type: string; start: number; end: number } & Record<string, any>;
const cay = new Map(CHAY.map((p) => [p, parseSync(p, doc(p)).program as unknown as Nut]));
/** Đi qua mọi nút, kèm chuỗi nút cha. */
function di(n: unknown, lam: (n: Nut, cha: Nut[]) => void, cha: Nut[] = []) {
  if (Array.isArray(n)) for (const x of n) di(x, lam, cha);
  else if (n && typeof n === 'object') {
    const x = n as Nut;
    if (typeof x.type === 'string') lam(x, cha);
    const moi = typeof x.type === 'string' ? [...cha, x] : cha;
    for (const [k, v] of Object.entries(x)) if (k !== 'parent' && v && typeof v === 'object') di(v, lam, moi);
  }
}
const dong = (p: string, vt: number) => doc(p).slice(0, vt).split('\n').length;

/** Tệp nhập tệp nào. Nhập kiểu (import type) bị xóa lúc chạy nên không tính là phụ thuộc. */
const nhap = new Map<string, { toi: string; kieu: boolean }[]>();
for (const [p, c] of cay) {
  const ra: { toi: string; kieu: boolean }[] = [];
  di(c, (n) => {
    if (
      !['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression'].includes(n.type) ||
      typeof n.source?.value !== 'string'
    )
      return;
    if (!n.source.value.startsWith('.')) return;
    const kieu = n.importKind === 'type' || (n.specifiers?.length > 0 && n.specifiers.every((s: Nut) => s.importKind === 'type'));
    ra.push({ toi: normalize(join(dirname(p), n.source.value)), kieu });
  });
  nhap.set(p, ra);
}

describe('4.8 ranh giới giữa các khối', () => {
  const khoi = (p: string) =>
    p.startsWith('server/routes/') ? 'duong' : p.startsWith('server/') ? 'server' : p.startsWith('shared/') ? 'shared' : 'web';
  it('shared không nhập ai; giao diện chỉ nhập shared, và chỉ lấy kiểu của máy chủ; máy chủ không nhập giao diện', () => {
    const xau: string[] = [];
    for (const [p, ds] of nhap)
      for (const { toi, kieu } of ds) {
        const [a, b] = [khoi(p), khoi(toi)];
        const duoc = a === b || b === 'shared' || (a === 'web' && kieu) || (a === 'duong' && b === 'server') || (a === 'server' && b === 'duong' && /server\/(app|du-lieu-mau)\.ts/.test(p)); // biome-ignore format: gọn
        if (!duoc || (a === 'shared' && b !== 'shared')) xau.push(`${p} nhập ${toi}`);
      }
    expect(xau).toEqual([]);
  });
  it('các tệp đường dẫn không gọi chéo nhau, chỉ dùng chung.ts', () => {
    const xau = [...nhap].filter(([p]) => khoi(p) === 'duong').flatMap(([p, ds]) => ds.filter((d) => khoi(d.toi) === 'duong' && !d.toi.endsWith('/chung.ts')).map((d) => `${p} nhập ${d.toi}`)); // biome-ignore format: gọn
    expect(xau).toEqual([]);
  });
  it('4.1 ba sổ chỉ được ghi ở server/so-cai.ts, sổ lô ở server/lo.ts', () => {
    const NOI: Record<string, string> = { the_kho: 'server/so-cai.ts', so_no: 'server/so-cai.ts', phieu_quy: 'server/so-cai.ts', so_diem: 'server/so-cai.ts', the_lo: 'server/lo.ts' }; // biome-ignore format: gọn
    const thay: string[] = [];
    for (const p of CHAY) for (const [, b] of doc(p).matchAll(/insert into (the_kho|so_no|phieu_quy|so_diem|the_lo)\b/g)) thay.push(`${b} ở ${p}`);
    expect([...new Set(thay)].sort()).toEqual(Object.entries(NOI).map(([b, p]) => `${b} ở ${p}`).sort()); // biome-ignore format: gọn
  });
  it('giao diện không tự viết công thức tiền: chia, nhân có làm tròn chỉ nằm trong shared', () => {
    const xau: string[] = [];
    for (const p of CHAY.filter((x) => x.startsWith('web/')))
      di(cay.get(p), (n) => {
        if (n.type === 'CallExpression' && n.callee?.object?.name === 'Math' && ['round', 'ceil', 'floor'].includes(n.callee.property?.name)) {
          const chu = doc(p).slice(n.start, n.end);
          if (/gia|tien|tong|giam|thue|no\b|thu\b|chi\b/i.test(chu) && !/tong_so|trang|co\b|phut|ngay/i.test(chu))
            xau.push(`${p}:${dong(p, n.start)} ${chu}`);
        }
      });
    expect(xau).toEqual([]);
  });
});

it('4.12 không có vòng phụ thuộc giữa các tệp', () => {
  const vong: string[] = [];
  const xong = new Set<string>();
  const di2 = (p: string, duong: string[]) => {
    const i = duong.indexOf(p);
    if (i >= 0) return void vong.push([...duong.slice(i), p].join(' > '));
    if (xong.has(p)) return;
    for (const d of nhap.get(p) ?? []) if (!d.kieu) di2(d.toi, [...duong, p]);
    xong.add(p);
  };
  for (const p of nhap.keys()) di2(p, []);
  expect(vong).toEqual([]);
});

it('4.11 không tệp mã nào quá 1.500 dòng', () => {
  expect(MOI.map((p) => [p, doc(p).split('\n').length] as const).filter(([, n]) => n > 1500)).toEqual([]);
});

describe('4.16 không tắt kiểm lén', () => {
  // Ghép chữ để chính tệp này không bị soi là đang tắt kiểm.
  const TAT = new RegExp(`(biome-${'ignore'}(-all|-start)?|@ts-${'(ignore|expect-error|nocheck)'}|eslint-${'disable'}|v8 ${'ignore'}|istanbul ${'ignore'}|shellcheck ${'disable'}|Stryker ${'disable'}|nosec)(.*)`); // biome-ignore format: gọn
  const lyDo = (chu: string) => /(:| -- | # ?)\s*[^:]{10,}$/.test(chu.replace(/\*\/\s*\}?\s*$/, '').trim());
  it('mọi chỗ tắt đều kèm lý do đủ dài', () => {
    const xau: string[] = [];
    for (const p of [...MOI, 'vite.config.ts', 'vitest.config.ts', 'playwright.config.ts'])
      doc(p)
        .split('\n')
        .forEach((d, i) => {
          const m = TAT.exec(d);
          if (m && !/format: gọn/.test(d) && !lyDo(m[0]) && !(p === 'test/cau-truc.test.ts' && d.includes('RegExp('))) xau.push(`${p}:${i + 1} ${m[0]}`);
        }); // biome-ignore format: gọn
    expect(xau).toEqual([]);
  });
  it('không bài thử nào bị bỏ qua, tạm hoãn hay chạy riêng', () => {
    const xau: string[] = [];
    for (const p of [...lietKe('test', /\.test\.ts$/), ...lietKe('e2e', /\.spec\.ts$/)])
      doc(p)
        .split('\n')
        .forEach((d, i) => {
          if (/\b(it|test|describe)\.(skip|todo|only|fixme|fails)\b/.test(d) && !d.includes('test(d)')) xau.push(`${p}:${i + 1}`);
          // Bỏ qua có điều kiện chỉ được dùng khi thiếu PostgreSQL thật; trên GitHub luôn có.
          if (/\.skipIf\(/.test(d) && !/skipIf\(!process\.env\.TEST_DATABASE_URL\)/.test(d) && !d.includes('test(d)')) xau.push(`${p}:${i + 1}`);
        });
    expect(xau).toEqual([]);
  });
  it('mỗi luật bị tắt trong biome.jsonc có lời giải thích ở dòng ngay trên', () => {
    const ds = doc('biome.jsonc').split('\n');
    ds.forEach((d, i) => {
      if (/: "off"/.test(d) && !/bài thử/i.test(ds.slice(0, i).reverse().find((x) => x.includes('//')) ?? '')) expect(ds[i - 1], d).toMatch(/\/\/ .{20,}/); // biome-ignore format: gọn
    });
  });
});

it('4.14 hàm vượt ngưỡng độ rối đều nằm trong danh sách nợ kỹ thuật, và danh sách không có tên thừa', () => {
  const thay: string[] = [];
  for (const p of CHAY) {
    const ds = doc(p).split('\n');
    ds.forEach((d, i) => {
      if (!d.includes('noExcessiveCognitiveComplexity')) return;
      // Tên hàm: ở dòng dưới, không có thì ở khai báo gần nhất phía trên.
      const ten = (x: string) =>
        /app\.(\w+)\('([^']+)'/.exec(x)?.slice(1).join(' ') ??
        /function\s+(\w+)/.exec(x)?.[1] ??
        /const (\w+) = (?:async )?(?:\([^)]*\)|\w+) =>/.exec(x)?.[1];
      let t = ten(ds[i + 1]!);
      for (let j = i - 1; !t && j >= 0; j--) t = ten(ds[j]!);
      thay.push(`${p} ${t}`);
    });
  }
  const so = [...doc('docs/no-ky-thuat.md').matchAll(/^\| `([^`]+)` \| `([^`]+)` \|/gm)].map((x) => `${x[1]} ${x[2]}`);
  expect(so.sort()).toEqual(thay.sort());
});

describe('7.12 giao diện gọi đúng đường dẫn, đúng phương thức', () => {
  const CACH: Record<string, string> = { gui: 'POST', sua: 'PUT', bo: 'DELETE', lay: 'GET', useTai: 'GET', layDanhMuc: 'GET', useDanhMuc: 'GET' };
  const goi: { cach: string; url: string; cho: string }[] = [];
  /** Chuỗi hoặc mẫu chuỗi thành một địa chỉ thử; chỗ chèn biến thay bằng một mã số. */
  const chu = (n: Nut) =>
    n.type === 'Literal' && typeof n.value === 'string'
      ? n.value
      : n.type === 'TemplateLiteral'
        ? n.quasis.map((q: Nut) => q.value.cooked).join('§')
        : null;
  /** Mọi chuỗi có thể ra từ một biểu thức chọn: `sửa ? 'PUT' : 'POST'`. */
  const tatCa = (n?: Nut, khong = '?'): string[] =>
    !n ? [khong] : n.type === 'ConditionalExpression' ? [...tatCa(n.consequent), ...tatCa(n.alternate)] : [chu(n) ?? khong];
  for (const p of CHAY.filter((x) => x.startsWith('web/')))
    di(cay.get(p), (n, cha) => {
      const s = chu(n);
      if (!s?.startsWith('/api/') || s === '/api/') return;
      // Không nằm trong lệnh gọi nào thì là địa chỉ để tải (ảnh, bảng), tức là GET.
      const g = [...cha]
        .reverse()
        .find((c) => c.type === 'CallExpression' && (CACH[c.callee?.name] || c.callee?.name === 'goi' || c.callee?.name === 'fetch'));
      const doiSo = g?.arguments.findIndex((x: Nut) => x.start <= n.start && n.end <= x.end) ?? -1;
      let cach = ['GET'];
      if (g?.callee.name === 'goi' && doiSo === 1) cach = tatCa(g.arguments[0]);
      else if (g?.callee.name === 'fetch' && doiSo === 0)
        cach = tatCa(g.arguments[1]?.properties?.find((x: Nut) => x.key?.name === 'method')?.value, 'GET');
      else if (g && doiSo === 0) cach = [CACH[g.callee.name]!];
      else if (cha.at(-1)?.id?.name === 'goc')
        return; // phần đầu chung, đã kê ở GHEP
      // Danh sách tên đường công khai chỉ để so, không phải lệnh gọi.
      else if (cha.some((c) => c.type === 'NewExpression' && c.callee?.name === 'Set')) return;
      for (const c of cach) goi.push({ cach: c, url: s, cho: `${p}:${dong(p, n.start)}` });
    });
  /** Trang phân tích ghép tên báo cáo vào địa chỉ. */
  const BAO_CAO = ['kinh-doanh', 'hang-hoa', 'khach-hang'];
  const MA = '00000000-0000-4000-8000-000000000000';
  const app = taoApp({ q: async () => [], tx: async () => undefined as never, dong: async () => undefined }, { cauHinh: CAU_HINH });
  const co = (cach: string, url: string) => {
    const duong = url.split('?')[0]!.replace(/§/g, MA);
    return app.routes.filter((r) => r.method === cach && r.path.startsWith('/api/')).some((r) => new Hono().on(cach, r.path, (c) => c.text('')).router.match(cach, duong)[0].length > 0); // biome-ignore format: gọn
  };
  it('mỗi địa chỉ trong mã giao diện đều có ở máy chủ', () => {
    expect(goi.length).toBeGreaterThan(120);
    // Mẫu chọn "có mã thì sửa, không thì thêm": phần đuôi `/mã` nằm trong biến nên thử cả hai dạng.
    const dung = (g: (typeof goi)[number]) => [g.url, g.url.replace(/§$/, ''), g.url.replace(/([^/])§$/, '$1/§'), ...BAO_CAO.map((x) => g.url.replace('§', x))].some((u) => co(g.cach, u)); // biome-ignore format: gọn
    expect(goi.filter((g) => !dung(g)).map((g) => `${g.cach} ${g.url.replaceAll('§', '…')} (${g.cho})`)).toEqual([]); // biome-ignore format: gọn
  });
  it('bộ soi bắt được địa chỉ sai và sai phương thức', () => {
    expect(co('GET', '/api/hang-hoa')).toBe(true);
    expect(co('PUT', `/api/doi-tac/${MA}`)).toBe(true);
    expect(co('PUT', '/api/hang-hoa')).toBe(false);
    expect(co('GET', '/api/khong-co')).toBe(false);
  });
  it('lệnh ghi có địa chỉ ghép từ biến phải đi qua các tên đã biết', () => {
    const la: string[] = [];
    for (const p of CHAY.filter((x) => x.startsWith('web/src/trang/')))
      di(cay.get(p), (n) => {
        if (
          n.type !== 'CallExpression' ||
          !['gui', 'sua', 'bo'].includes(n.callee?.name) ||
          !n.arguments.length ||
          (n.callee.name === 'sua' && n.arguments[0].type === 'Identifier')
        )
          return;
        if (!/\/api\//.test(doc(p).slice(n.arguments[0].start, n.arguments[0].end)))
          la.push(`${p} ${doc(p).slice(n.arguments[0].start, n.arguments[0].end)}`);
      });
    // Hộp dùng chung nhận địa chỉ từ nơi gọi; địa chỉ đó vẫn là chuỗi '/api/…' trong mã nên đã được soi ở trên.
    expect([...new Set(la)].sort()).toEqual(GHEP);
  });
});
const GHEP: string[] = [
  // biome-ignore-start lint/suspicious/noTemplateCurlyInString: đây là chữ trích từ mã giao diện, không phải mẫu chuỗi
  // Địa chỉ gốc `goc` khai ngay trên, máy chủ có đủ ba đường tam-ung, chot-luong, tra-luong; test/mau-lenh.ts gọi cả ba.
  'web/src/trang/Luong.tsx `${goc}/chot-luong`',
  'web/src/trang/Luong.tsx `${goc}/tam-ung`',
  'web/src/trang/Luong.tsx `${goc}/tra-luong`',
  // biome-ignore-end lint/suspicious/noTemplateCurlyInString: hết phần trích
];

describe('5.7 chữ trên màn hình', () => {
  const thay: { chu: string; cho: string }[] = [];
  for (const p of CHAY.filter((x) => x.endsWith('.tsx')))
    di(cay.get(p), (n) => {
      if (n.type === 'JSXText' && n.value.trim()) thay.push({ chu: n.value.trim(), cho: `${p}:${dong(p, n.start)}` });
      if (n.type === 'JSXAttribute' && ['title', 'placeholder', 'aria-label', 'nhan', 'ten', 'alt'].includes(n.name?.name) && typeof n.value?.value === 'string') thay.push({ chu: n.value.value, cho: `${p}:${dong(p, n.start)}` }); // biome-ignore format: gọn
      if (n.type === 'Literal' && typeof n.value === 'string' && /^[A-ZĐ][a-zà-ỹ]+ [a-zà-ỹ]/.test(n.value))
        thay.push({ chu: n.value, cho: `${p}:${dong(p, n.start)}` });
    });
  it('không lẫn tiếng Anh', () => {
    expect(thay.length).toBeGreaterThan(800);
    const ANH = /\b(save|cancel|delete|loading|error|submit|search|close|open|edit|update|add|new|total|discount|customer|product|invoice|order|price|quantity|login|logout|username|setting|report|please|success|failed|warning|yes|no data|back|next|print|import|export|filter|sort|all|none|select|upload|download|staff|branch|stock|cash|change|payment|return|user|password|email|online|offline|reset|refresh|dashboard|item|list|name|date|time|amount|status|note)\b/i; // biome-ignore format: gọn
    const DUOC = /^(Email|email|Online)$/;
    // "Refresh Token" là chữ in trên trang của Zalo, người nối phải thấy đúng chữ đó mới tìm ra ô cần chép.
    expect(
      thay
        .filter((t) => ANH.test(t.chu.replace(/\b(email|voucher|coupon|combo|serial|website|refresh token)\b/gi, '')) && !DUOC.test(t.chu))
        .map((t) => `${t.chu} (${t.cho})`),
    ).toEqual([]);
  });
  it('không dùng dấu ba chấm lửng, dấu gạch dài, chấm than; không viết hoa cả câu', () => {
    expect(thay.filter((t) => /[!…—]|\.\.\./.test(t.chu)).map((t) => `${t.chu} (${t.cho})`)).toEqual([]);
  });
  it('giờ và ngày hôm nay hỏi bayGio, ngayVN, không hỏi thẳng đồng hồ của máy bán', () => {
    const noi = CHAY.filter((p) => p.startsWith('web/')).flatMap((p) =>
      [...doc(p).matchAll(/new Date\((Date\.now\(\).*)?\)/g)].map((x) => `${p}:${dong(p, x.index)}`),
    );
    expect(noi).toEqual([]);
  });
  it('số tiền chỉ được đổi ra chữ ở một chỗ', () => {
    const noi = CHAY.filter((p) => p.startsWith('web/')).flatMap((p) =>
      [...doc(p).matchAll(/toLocaleString|Intl\.NumberFormat/g)].map((x) => `${p}:${dong(p, x.index)}`),
    );
    expect(noi.filter((x) => !x.startsWith('web/src/api.ts'))).toEqual([]);
  });
});
