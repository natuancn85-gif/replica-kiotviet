// Sinh tài liệu đường dẫn máy chủ từ mã nguồn: `npx tsx cong-cu/duong-dan.ts` ghi lại docs/duong-dan.md.
// Bài thử test/tai-lieu.test.ts so tệp đó với bản vừa sinh, lệch là đỏ.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseSync } from 'vite';

// biome-ignore lint/suspicious/noExplicitAny: cây cú pháp có hàng trăm loại nút, công cụ này chỉ đọc vài trường
type Nut = any;
const GOC = new URL('..', import.meta.url).pathname;
const doc = (p: string) => readFileSync(GOC + p, 'utf8');

function di(n: Nut, lam: (n: Nut) => void) {
  if (!n || typeof n !== 'object') return;
  if (typeof n.type === 'string') lam(n);
  for (const v of Object.values(n)) if (v && typeof v === 'object') di(v, lam);
}

interface Khai {
  chu: string;
  nut: Nut;
}
/** Mọi hằng và hàm khai ở cấp ngoài cùng của máy chủ, để tra kiểu dữ liệu gửi lên. */
function gomKhai(tep: string[]) {
  const khai = new Map<string, Khai>();
  for (const p of tep) {
    const s = doc(p);
    di(parseSync(p, s).program, (n) => {
      if (n.type === 'VariableDeclarator' && n.init && n.id.name)
        khai.set(`${p}:${n.id.name}`, { chu: s.slice(n.init.start, n.init.end), nut: n.init });
      if (n.type === 'FunctionDeclaration') khai.set(`${p}:${n.id.name}`, { chu: s.slice(n.start, n.end), nut: n });
    });
  }
  return khai;
}

const gon = (s: string) =>
  s
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/,\s*([}\])])/g, '$1')
    .replace(/[\\|]/g, '\\$&')
    .trim();

const chuoi = (x: Nut) => (x?.type === 'Literal' ? String(x.value) : null);
/** Tham số trên địa chỉ và kiểu dữ liệu thân mà một đường dẫn đọc, kể cả đọc nhờ hàm giúp việc. */
function soiHam(p: string, s: string, goc: Nut, tim: (p: string, ten: string) => Khai | undefined) {
  const loc = new Set<string>();
  const than: string[] = [];
  const xem = new Set<string>();
  const soi = (m: Nut) => {
    if (m.type !== 'CallExpression') return;
    const [mot, kieu] = m.arguments;
    const ten = m.callee.name;
    if (m.callee.property?.name === 'query' && chuoi(mot)) loc.add(chuoi(mot)!);
    if (ten === 'body' && kieu) than.push(gon((kieu.type === 'Identifier' && tim(p, kieu.name)?.chu) || s.slice(kieu.start, kieu.end)));
    if (!ten || ten === 'body' || xem.has(ten) || !m.arguments.some((a: Nut) => a.name === 'c')) return;
    // Theo vào hàm giúp việc có nhận `c`, vì phần lọc hay nằm trong đó.
    xem.add(ten);
    di(tim(p, ten)?.nut, soi);
  };
  di(goc, soi);
  return { loc, than };
}

export function sinhTaiLieu(): string {
  const duong = readdirSync(`${GOC}server/routes`)
    .filter((f) => f.endsWith('.ts') && f !== 'chung.ts')
    .sort()
    .map((f) => `server/routes/${f}`);
  const khac = [
    'server/routes/chung.ts',
    'server/app.ts',
    'server/ngu-canh.ts',
    'server/chung-tu.ts',
    'server/phieu-chung.ts',
    'server/phieu-kho.ts',
    'server/lo.ts',
    'server/dich-vu.ts',
    'server/thu-chi.ts',
    'server/ho-so.ts',
    'server/loc-ho-so.ts',
  ];
  const khai = gomKhai([...duong, ...khac]);
  const tim = (p: string, ten: string) => khai.get(`${p}:${ten}`) ?? khac.map((k) => khai.get(`${k}:${ten}`)).find(Boolean);
  const quyen = new Map(
    doc('test/bang-quyen.txt')
      .split('\n')
      .filter(Boolean)
      .map((d) => [d.slice(0, d.indexOf(': ')), d.slice(d.indexOf(': ') + 2)] as const),
  );
  const ra = [
    '# Đường dẫn của máy chủ',
    '',
    'Tệp này do `npx tsx cong-cu/duong-dan.ts` sinh từ mã nguồn, đừng sửa tay. Kiểm tra tự động báo đỏ khi tệp lệch với mã.',
    '',
    '- Mọi đường dẫn cần phiên đăng nhập, trừ nơi ghi "không cần đăng nhập".',
    '- Lệnh ghi phải có tiêu đề `x-ung-dung: 1`; lệnh nên kèm `x-khoa-lap` để gửi lại không ghi hai lần. Chi nhánh đang làm nằm ở tiêu đề `x-chi-nhanh`. Câu trả lời nào cũng kèm `x-gio`, giờ của máy chủ tính bằng mili giây.',
    '- Cột "Ai dùng được" lấy từ `test/bang-quyen.txt`, là kết quả gọi thật bằng từng vai trò mặc định.',
    '- Phần thân viết theo cú pháp zod: `.optional()` là không bắt buộc, `.nullable()` là được để trống.',
    '',
  ];
  let so = 0;
  for (const p of [...duong, 'server/app.ts']) {
    const s = doc(p);
    const dong: string[] = [];
    di(parseSync(p, s).program, (n) => {
      const cach = n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.property.name;
      const url = n.arguments?.[0]?.value;
      if (!['get', 'post', 'put', 'delete', 'patch'].includes(cach) || typeof url !== 'string' || !url.startsWith('/api/')) return;
      so++;
      const { loc, than } = soiHam(p, s, n.arguments.slice(1), tim);
      const khoa = `${cach.toUpperCase()} ${url}`;
      const ai = quyen.get(khoa) ?? 'không cần đăng nhập';
      dong.push(`### \`${khoa}\``, '', `- Ai dùng được: ${ai}`);
      if (loc.size) dong.push(`- Tham số trên địa chỉ: ${[...loc].map((x) => `\`${x}\``).join(', ')}`);
      for (const t of new Set(than)) dong.push(`- Thân: \`${t.replaceAll('`', "'")}\``);
      dong.push('');
    });
    if (dong.length) ra.push(`## ${p}`, '', ...dong);
  }
  ra.splice(8, 0, '', `Tổng cộng ${so} đường dẫn.`);
  ra.push('## Kiểu dùng chung', '', '| Tên | Ở tệp | Nội dung |', '|---|---|---|');
  for (const [k, v] of [...khai].sort(([a], [b]) => a.localeCompare(b, 'en'))) {
    const [tep, ten] = k.split(':') as [string, string];
    if (/^z[A-Z]/.test(ten)) ra.push(`| \`${ten}\` | ${tep} | \`${gon(v.chu).replaceAll('`', "'")}\` |`);
  }
  ra.push('');
  return ra.join('\n');
}

if (process.argv[1]?.endsWith('duong-dan.ts')) writeFileSync(`${GOC}docs/duong-dan.md`, sinhTaiLieu());
