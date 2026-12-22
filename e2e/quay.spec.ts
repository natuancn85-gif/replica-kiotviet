import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { expect, goi, taoHang, test, vao } from './giup.ts';

test('5.1 5.13 bán một đơn phụ tùng chỉ bằng bàn phím, xong dưới 30 giây', async ({ page }) => {
  await vao(page);
  // Hàng riêng của bài này, có mã vạch như phụ tùng thật.
  const ma = `PT${Date.now()}`;
  const bai = ['Bugi xe máy', 'Lốc máy', 'Nhớt hộp số'];
  for (const [i, ten] of bai.entries())
    await taoHang(page, { ma: `${ma}${i}`, ten: `${ten} ${ma}`, gia_ban: 50_000 + i * 10_000, ma_vach: `${ma}${i}V` });
  // Cấm chuột: chạm vào là bài hỏng.
  await page.addInitScript(() => {
    for (const t of ['pointerdown', 'mousedown', 'click'])
      addEventListener(t, (e) => (e as MouseEvent).detail > 0 && console.error(`đã dùng chuột: ${t}`), true);
  });
  await page.goto('/ban-hang');
  const dau = performance.now();
  const go = async (s: string) => {
    await page.keyboard.type(s, { delay: 15 });
    await page.keyboard.press('Enter');
  };
  // Con trỏ nằm sẵn ở ô tìm: quét hai món bằng máy quét, món thứ hai quét hai lần, món thứ ba gõ tên rồi chọn bằng mũi tên.
  await expect(page.getByRole('combobox', { name: /^Tìm hàng/ })).toBeFocused();
  await go(`${ma}0V`);
  await expect(page.locator('.dong')).toHaveCount(1);
  await go(`${ma}1V`);
  await expect(page.locator('.dong')).toHaveCount(2);
  await go(`${ma}1V`);
  await page.keyboard.type(`nhot hop so ${ma}`, { delay: 15 });
  await expect(page.locator('.goi-y [role=option]')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('.dong')).toHaveCount(3);
  await expect(page.locator('[data-tong]')).toHaveText('240.000');
  // F8 vào ô khách đưa, gõ tiền, F9 thanh toán.
  await page.keyboard.press('F8');
  await page.keyboard.type('300000', { delay: 15 });
  await expect(page.locator('[data-thua]')).toHaveText('60.000');
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 240\.000 đ\. Tiền thừa 60\.000 đ/)).toBeVisible();
  await expect(page.getByRole('combobox', { name: /^Tìm hàng/ })).toBeFocused();
  const giay = (performance.now() - dau) / 1000;
  test.info().annotations.push({ type: 'thời gian bán', description: `${giay.toFixed(1)} giây` });
  process.stdout.write(`Bán một đơn 3 món chỉ bằng bàn phím: ${giay.toFixed(1)} giây\n`);
  expect(giay).toBeLessThan(30);
});

const MM = 72 / 25.4;
const GIAY = { K58: [58, null], K80: [80, null], A5: [148, 210], A4: [210, 297] } as const;
/** Trang in thật: lấy đúng tờ giấy app gửi ra máy in, cho trình duyệt dựng thành PDF rồi đo khổ. */
async function toGiay(page: Page, giay: { html: string; css: string }) {
  const to = await page.context().newPage();
  await to.setContent(giay.html);
  await to.addStyleTag({ content: giay.css });
  if (process.env.GIAY) writeFileSync(`${process.env.GIAY}-${Date.now()}.html`, giay.html.replace('</head>', `<style>${giay.css}</style></head>`));
  const pdf = (await to.pdf({ preferCSSPageSize: true })).toString('latin1');
  const [, rong, cao] = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/.exec(pdf)!;
  await to.close();
  return { rong: Number(rong) / MM, cao: Number(cao) / MM, soTrang: pdf.match(/\/Type\s*\/Page\b(?!s)/g)!.length };
}
for (const [kho, [rong, cao]] of Object.entries(GIAY))
  test(`5.6 in hóa đơn đúng khổ ${kho}, đủ chữ số, không bị cắt`, async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).giay = [];
      if (window.top === window) return;
      window.print = () =>
        (window.parent as any).giay.push({
          html: '<!doctype html>' + document.documentElement.outerHTML,
          css: document.adoptedStyleSheets.flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n'),
        });
    });
    await vao(page);
    const mau = await goi(page, 'post', '/api/mau-in', {
      loai: 'HD',
      ten: `Khổ ${kho} ${Date.now()}`,
      mac_dinh: true,
      cau_hinh: { kho, co_chu: 12, tieu_de: '', dau: '', cuoi: '', hien: ['don_gia', 'giam_gia', 'ghi_chu', 'ma_hang', 'bang_chu', 'ma_vach'] },
    });
    try {
      await page.goto('/phieu/HD');
      await page.locator('tr.bam').first().click();
      const tong = await page.locator('[data-tong-phieu]').innerText();
      await page.getByRole('button', { name: 'In', exact: true }).click();
      await expect.poll(() => page.evaluate(() => (window as any).giay.length)).toBe(1);
      const giay = await page.evaluate(() => (window as any).giay[0]);
      const khoGiay = await toGiay(page, giay);
      expect(Math.abs(khoGiay.rong - rong)).toBeLessThan(1);
      // Giấy cuộn: cả hóa đơn nằm trên một tờ dài vừa đủ, không bị cắt sang tờ khác.
      if (!cao) expect(khoGiay.soTrang, `tờ dài ${khoGiay.cao} mm`).toBe(1);
      if (cao) expect(Math.abs(khoGiay.cao - cao)).toBeLessThan(1);
      // Đặt cửa sổ rộng đúng phần in được: chữ và bảng không được dài hơn tờ giấy.
      const to = await page.context().newPage();
      const le = Number(/margin:\s*([\d.]+)mm/.exec(giay.css.match(/@page[^}]*}/)![0])![1]);
      await to.setViewportSize({ width: Math.floor(((rong - 2 * le) / 25.4) * 96), height: 800 });
      await to.setContent(giay.html);
      await to.addStyleTag({ content: giay.css });
      expect(await to.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      expect(await to.locator('body').innerText()).toContain(tong);
      await to.close();
    } finally {
      await page.request.delete(`/api/mau-in/${mau.id}`, { headers: { 'x-ung-dung': '1' } });
    }
  });

test('5.9 mã tải lần đầu không quá 300 KB đã nén, màn ít dùng tải khi mở', async ({ page }) => {
  const ma: Record<string, number> = {};
  page.on('response', (r) => {
    const { pathname } = new URL(r.url());
    if (/\.(js|css)$/.test(pathname) && r.ok()) ma[pathname] = gzipSync(readFileSync(`dist${pathname}`)).length;
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await expect(page.getByLabel('Tên đăng nhập')).toBeVisible();
  const kb = Object.values(ma).reduce((a, b) => a + b, 0) / 1024;
  process.stdout.write(`Mã tải lần đầu: ${kb.toFixed(1)} KB đã nén, ${Object.keys(ma).length} tệp\n`);
  expect(kb).toBeGreaterThan(50);
  expect(kb).toBeLessThan(300);
  const truoc = Object.keys(ma).length;
  await vao(page);
  await page.goto('/thiet-lap');
  await expect(page.getByLabel(/^Tên cửa hàng/)).toBeVisible();
  await expect.poll(() => Object.keys(ma).length).toBeGreaterThan(truoc);
  expect(readFileSync('dist/index.html', 'utf8')).not.toMatch(/<script>|<style>/i);
});
