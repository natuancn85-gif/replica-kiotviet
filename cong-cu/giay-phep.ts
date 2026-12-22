// 1.28: sinh danh mục thư viện (SBOM, CycloneDX) và chặn thư viện chạy thật có giấy phép buộc mở mã.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

type Phep = { license?: { id?: string; name?: string }; expression?: string };
const chu = execFileSync('npm', ['sbom', '--omit=dev', '--sbom-format=cyclonedx'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const { components: ds } = JSON.parse(chu) as { components: { name: string; version: string; licenses?: Phep[] }[] };
mkdirSync('reports', { recursive: true });
writeFileSync('reports/sbom.json', chu);

/** "MIT OR GPL-2.0" chọn được MIT nên dùng được; "MIT AND GPL-2.0" thì không. */
export const buocMo = (p: string) => p.split(/\s+OR\s+/i).every((x) => /\b(A?GPL|SSPL|LGPL|EUPL|OSL)\b/i.test(x));
const cua = (c: (typeof ds)[number]) => (c.licenses ?? []).map((l) => l.expression ?? l.license?.id ?? l.license?.name ?? '').filter(Boolean);
const chan = ds.filter((c) => !cua(c).length || cua(c).some(buocMo));
process.stdout.write(`${ds.length} thư viện chạy thật, danh mục ở reports/sbom.json\n`);
for (const c of chan) process.stdout.write(`KHÔNG ĐƯỢC DÙNG ${c.name}@${c.version}: ${cua(c).join(', ') || 'không ghi giấy phép'}\n`);
process.exitCode = chan.length ? 1 : 0;
