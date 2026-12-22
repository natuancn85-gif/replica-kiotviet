import { dsMan } from './ds-man.ts';
import { expect, goi, khoiBiAn, soiMan, test, them, tranNgang, vao } from './giup.ts';

const KHO: [number, number][] = [
  [1440, 900],
  [390, 844],
  [320, 568],
];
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
    try {
      for (const t of dsMan()) {
        await page.goto(t);
        await page.waitForLoadState('networkidle');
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
