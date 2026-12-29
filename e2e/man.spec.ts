import { dsMan } from './ds-man.ts';
import { expect, goi, khoiBiAn, soiMan, test, them, tranNgang, vao } from './giup.ts';

const KHO: [number, number][] = [
  [1440, 900],
  [390, 844],
  [320, 568],
];
const NGAY = 86400_000;
/** Có ngày nằm quá xa phía sau: chỉ có thể lấy từ đồng hồ của máy đang đi trước 400 ngày, vì không ô nào của app tự điền quá hai tháng tới. */
const ngayCuaMay = (s: string) => (s.match(/20\d\d-\d\d-\d\d/g) ?? []).some((d) => Date.parse(d) > Date.now() + 60 * NGAY);
// 5.10, 5.11, 5.12: danh sách màn đọc từ mã giao diện, màn nào cũng phải mở được, không cuộn ngang, 0 lỗi dễ tiếp cận.
for (const [rong, cao] of KHO)
  test(`T025 T027 T028 T030 mọi màn mở được, không tràn ngang, dễ tiếp cận ở ${rong} × ${cao}`, async ({ page }) => {
    test.setTimeout(900_000);
    await page.setViewportSize({ width: rong, height: cao });
    await vao(page);
    const { thiet_lap: cu } = await goi(page, 'get', '/api/toi');
    // Bật hết tính năng để không màn nào bị ẩn.
    const bat = Object.fromEntries(
      Object.keys(cu)
        .filter((k) => k.startsWith('dung_'))
        .map((k) => [k, true]),
    );
    await goi(page, 'put', '/api/thiet-lap', { ...cu, ...bat });
    const hong: string[] = [];
    // Lượt hẹp nhất đi bằng máy đặt sai ngày: màn nào còn hỏi đồng hồ của máy thay cho giờ máy chủ thì lộ ngay trong lệnh gọi hoặc ô ngày.
    const saiNgay = rong === 320;
    if (saiNgay) {
      await page.clock.install({ time: Date.now() + 400 * NGAY });
      page.on('request', (r) => ngayCuaMay(r.url()) && hong.push(`${new URL(page.url()).pathname} hỏi theo ngày của máy: ${r.url()}`));
    }
    try {
      for (const t of dsMan()) {
        await page.goto(t);
        await page.waitForLoadState('networkidle');
        if (saiNgay)
          for (const o of await page.locator('input').evaluateAll((ds) => (ds as HTMLInputElement[]).flatMap((e) => [e.value, e.max, e.min])))
            if (ngayCuaMay(o)) hong.push(`${t} có ô ngày theo đồng hồ của máy: ${o}`);
        if (new URL(page.url()).pathname !== t) hong.push(`${t} bị chuyển sang ${page.url()}`);
        if (t === '/ban-hang') {
          await them(page, 'phan ure');
          await them(page, 'găng tay');
          await expect(page.locator('.dong')).toHaveCount(2);
        }
        if (await tranNgang(page)) hong.push(`${t} tràn ngang`);
        for (const k of await khoiBiAn(page)) hong.push(`${t} có khối không nhìn thấy: ${k}`);
        if (await page.locator('.loi').count()) hong.push(`${t} báo lỗi: ${await page.locator('.loi').first().innerText()}`);
        for (const l of await soiMan(page)) hong.push(`${t} ${l}`);
        if (process.env.ANH)
          await page.screenshot({
            path: `${process.env.ANH}/${rong}-${t === '/' ? 'tong-quan' : t.slice(1).replaceAll('/', '-')}.png`,
            fullPage: rong < 400 && t !== '/ban-hang',
          });
      }
    } finally {
      await goi(page, 'put', '/api/thiet-lap', cu);
    }
    expect(hong).toEqual([]);
  });
