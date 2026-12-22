// 7.11: đọc báo cáo thử đột biến, tệp nào dưới 80% thì báo đỏ. Chạy sau `npm run dot-bien`.
import { readFileSync } from 'node:fs';

const NGUONG = 80;
let hong = false;
for (const tep of ['reports/dot-bien.json', 'reports/dot-bien-so-cai.json']) {
  const b: { files: Record<string, { mutants: { status: string }[] }> } = JSON.parse(readFileSync(tep, 'utf8'));
  for (const [ten, f] of Object.entries(b.files)) {
    const dem = (...tt: string[]) => f.mutants.filter((m) => tt.includes(m.status)).length;
    const bat = dem('Killed', 'Timeout');
    const tong = bat + dem('Survived', 'NoCoverage');
    const pt = tong ? (bat / tong) * 100 : 0;
    if (pt < NGUONG) hong = true;
    process.stdout.write(`${pt < NGUONG ? 'HỎNG' : 'đạt '} ${ten}: bắt ${bat}/${tong} (${pt.toFixed(1)}%)\n`);
  }
}
process.exitCode = hong ? 1 : 0;
