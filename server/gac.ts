// Người gác chạy riêng khỏi app: app ngừng trả lời 3 phút liền, hoặc quá 14 giờ chưa có bản sao lưu tốt, thì gửi cảnh báo.
import { readFileSync } from 'node:fs';
import { docGac } from './cau-hinh.ts';
import { ghiMay } from './ghi-may.ts';

export interface TinhTrang {
  hong: number;
  daBao: Set<string>;
}
/** Một lượt gác. Mỗi chuyện chỉ báo một lần, hết hỏng thì báo đã lại bình thường. */
export function xet(t: TinhTrang, song: boolean, saoLuuCuoi: number | null, nay = Date.now()): string[] {
  t.hong = song ? 0 : t.hong + 1;
  const bao: string[] = [];
  const doi = (ma: string, hong: boolean, khiHong: string, khiTot: string) => {
    if (hong && !t.daBao.has(ma)) {
      t.daBao.add(ma);
      bao.push(khiHong);
    } else if (!hong && t.daBao.delete(ma)) bao.push(khiTot);
  };
  if (song || t.hong >= 3)
    doi('app', !song, 'Sổ Quầy ngừng trả lời 3 phút liền. Xem sổ tay sự cố, mục App không vào được', 'Sổ Quầy đã chạy lại bình thường');
  if (saoLuuCuoi !== null)
    doi(
      'sao_luu',
      nay - saoLuuCuoi > 14 * 3600_000,
      'Quá 14 giờ chưa có bản sao lưu tốt. Xem sổ tay sự cố, mục Sao lưu hỏng',
      'Sao lưu đã chạy lại bình thường',
    );
  return bao;
}
/** Giờ của bản sao lưu tốt gần nhất trong nhật ký; giờ trong tệp là giờ Việt Nam. Chưa có tệp thì trả null để không báo oan lúc mới cài. */
export function saoLuuCuoi(chu: string): number | null {
  const d = chu
    .split('\n')
    .filter((x) => / \| sao_luu \| .* \| tot \|/.test(x))
    .at(-1);
  return d ? Date.parse(`${d.slice(0, 19)}+07:00`) : null;
}

if (process.argv[1]?.endsWith('gac.ts')) {
  const c = docGac();
  const t: TinhTrang = { hong: 0, daBao: new Set() };
  const luot = async () => {
    const song = await fetch(c.app, { signal: AbortSignal.timeout(10_000) }).then(
      (r) => r.ok,
      () => false,
    );
    let cuoi: number | null = null;
    try {
      cuoi = saoLuuCuoi(readFileSync(c.saoLuu, 'utf8'));
    } catch {
      // Chưa có bản sao lưu nào: máy vừa cài.
    }
    for (const cau of xet(t, song, cuoi)) {
      ghiMay('canh_bao', 'gac', { cau });
      if (c.canhBaoUrl)
        await fetch(c.canhBaoUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: cau }),
          signal: AbortSignal.timeout(10_000),
        }).catch(() => ghiMay('loi', 'gui_canh_bao'));
    }
  };
  setInterval(() => void luot(), 60_000);
  void luot();
}
