// Chạy sau `DO_PHU=1 npx playwright test`: cộng độ phủ của mọi bài, dưới ngưỡng thì báo đỏ.
import { readdirSync } from 'node:fs';
import MCR from 'monocart-coverage-reports';
import { cauHinhPhu, NGUONG_PHU } from './do-phu.ts';

const tep = (d: string): number =>
  readdirSync(d, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? tep(`${d}/${f.name}`) : /\.tsx?$/.test(f.name) ? 1 : 0), 0);
const kq = await MCR(cauHinhPhu).generate();
const dong = Number(kq?.summary.lines?.pct ?? 0);
const cau = Number(kq?.summary.statements?.pct ?? 0);
const soTep = kq?.files.length ?? 0;
const can = tep('web/src');
process.stdout.write(`Độ phủ giao diện: dòng ${dong}%, câu lệnh ${cau}%, ${soTep}/${can} tệp, ngưỡng ${NGUONG_PHU}%\n`);
if (soTep < can || Math.min(dong, cau) < NGUONG_PHU) process.exitCode = 1;
