import { existsSync } from 'node:fs';

// Độ phủ giao diện (7.13): tính trên MỌI tệp trong web/src, tệp chưa được mở cũng tính là chưa phủ.
// Bộ tiêu chí đòi từ 45%; ngưỡng đặt sát số đang đạt để không tụt. Ngưỡng chỉ được tăng, không được hạ.
export const NGUONG_PHU = 75;

const tepCua = (p: string) => `web/src/${p.split(/(?:^|\/)src\//).at(-1)}`;

export const cauHinhPhu = {
  name: 'Độ phủ giao diện Sổ Quầy',
  outputDir: 'coverage/giao-dien',
  reports: ['json-summary', 'console-summary'] as ['json-summary', 'console-summary'],
  entryFilter: (e: { url: string }) => e.url.includes('/assets/'),
  sourceFilter: (p: string) => /(^|\/)src\//.test(p) && !/node_modules/.test(p) && existsSync(tepCua(p)),
  sourcePath: tepCua,
  all: { dir: ['web/src'], filter: (p: string) => /\.tsx?$/.test(p) },
  cleanCache: false,
};
