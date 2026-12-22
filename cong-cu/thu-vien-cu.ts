// 4.6: thư viện dùng trực tiếp mà đã có bản mới hơn cùng số chính quá 90 ngày thì đỏ, để không ai quên cập nhật.
// Chạy trong CI mỗi lần đẩy mã. Cách sửa khi đỏ: `npm update`, chạy lại bài thử, đẩy lên.
import { readFileSync } from 'node:fs';

const HAN_NGAY = 90;
const goi = JSON.parse(readFileSync('package.json', 'utf8')) as Record<'dependencies' | 'devDependencies', Record<string, string>>;
const khoa = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { version: string }> };
const so = (v: string) => v.split('.').map(Number) as [number, number, number];
const moiHon = (a: string, b: string) => {
  const [x, y] = [so(a), so(b)];
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i]! > y[i]!;
};

const cu: string[] = [];
const ds = Object.keys({ ...goi.dependencies, ...goi.devDependencies });
for (const ten of ds) {
  const dang = khoa.packages[`node_modules/${ten}`]!.version;
  const r = await fetch(`https://registry.npmjs.org/${ten}`);
  if (!r.ok) throw new Error(`Không hỏi được npm về ${ten}: ${r.status}`);
  const { time, versions } = (await r.json()) as { time: Record<string, string>; versions: Record<string, { deprecated?: string }> };
  const lau = Object.keys(versions).filter(
    (v) =>
      /^\d+\.\d+\.\d+$/.test(v) &&
      !versions[v]!.deprecated &&
      so(v)[0] === so(dang)[0] &&
      moiHon(v, dang) &&
      Date.now() - Date.parse(time[v]!) > HAN_NGAY * 86400_000,
  );
  if (lau.length) cu.push(`${ten} đang ${dang}, đã có ${lau.sort((a, b) => (moiHon(a, b) ? 1 : -1)).at(-1)}`);
}
if (cu.length) {
  console.error(`Thư viện để cũ quá ${HAN_NGAY} ngày:\n${cu.join('\n')}`);
  process.exit(1);
}
console.log(`${ds.length} thư viện dùng trực tiếp, không cái nào để cũ quá ${HAN_NGAY} ngày.`);
