// Mỗi tài khoản 2 máy, chủ 7 máy: chủ nối Zalo, nhân viên vào máy mới bằng mã, chủ gỡ máy. Chạy trên một máy chủ riêng có bật giới hạn máy.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { ma2Buoc } from '../server/mat-khau.ts';
import { KHOA_BOT, moZaloGia } from '../test/zalo-gia.ts';
import { expect, goi, mayMoi, soiMan, test, tranNgang, vao } from './giup.ts';

const CONG = Number(process.env.E2E_PORT ?? 3210) + 1;
const GOC = `http://localhost:${CONG}`;
let may: ChildProcess;
let zalo: Awaited<ReturnType<typeof moZaloGia>>;
test.use({ baseURL: GOC });
test.beforeAll(async () => {
  zalo = await moZaloGia();
  may = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, PORT: String(CONG), TIN_PROXY: '1', GIOI_HAN_MAY: '1', GOC_ZALO: zalo.goc, THU_MUC_DU_LIEU: join(mkdtempSync(join(tmpdir(), 'so-quay-')), 'db') }, // biome-ignore format: gọn
    stdio: 'ignore',
  });
  await expect(async () => expect((await fetch(`${GOC}/api/san-sang`)).ok).toBe(true)).toPass({ timeout: 25_000 });
});
test.afterAll(async () => {
  may.kill();
  await zalo.dong();
});

const mayKhac = async (browser: Browser, rong = 390, cao = 844) =>
  (await browser.newContext({ baseURL: GOC, locale: 'vi-VN', viewport: { width: rong, height: cao }, extraHTTPHeaders: { 'x-forwarded-for': mayMoi() } })).newPage(); // biome-ignore format: gọn
const nhap = async (page: Page, ten: string) => {
  await page.goto('/');
  await page.getByLabel('Tên đăng nhập').fill(ten);
  await page.getByLabel('Mật khẩu', { exact: true }).fill('chaythu123');
  await page.getByRole('button', { name: 'Bán hàng' }).click();
};
/** Đợi máy hiện ô gõ mã (lúc đó tin Zalo đã gửi xong), rồi đọc mã trong tin mới nhất của người đó. */
const maZalo = async (page: Page, ten: string) => {
  await expect(page.getByRole('heading', { name: 'Máy này chưa được duyệt' })).toBeVisible();
  const tin = zalo.da.gui.findLast((x) => x.text.includes(`(${ten})`));
  return /Mã: (\d{6})/.exec(tin?.text ?? '')?.[1] ?? 'không có tin';
};
const sach = async (page: Page) => {
  expect(await soiMan(page)).toEqual([]);
  expect(await tranNgang(page)).toBe(false);
};
const chup = (page: Page, ten: string) => (process.env.CHUP ? page.screenshot({ path: `${process.env.CHUP}/${ten}.png` }) : undefined);
const bang = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Máy được dùng' }) });

test('máy mới phải có mã chủ đọc; đủ 2 máy thì gỡ máy cũ; mã về Zalo; bán lúc mất mạng rồi bị gỡ vẫn gửi được', async ({ page, browser }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await vao(page);

  // Nối Zalo.
  await page.goto('/thiet-lap/an-ninh');
  await page.getByLabel('Bot Token').fill(KHOA_BOT);
  await page.getByLabel('Mật khẩu đang dùng').fill('chaythu123');
  await sach(page);
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  const chu = await page.locator('code.ma-to').innerText();
  await chup(page, '1-noi-zalo');
  zalo.nhan(chu);
  await page.getByRole('button', { name: 'Tôi đã nhắn xong' }).click();
  await expect(page.getByText('Đang gửi mã về Zalo của bạn')).toBeVisible();

  // Điện thoại của nhân viên xin vào.
  const dt = await mayKhac(browser);
  await nhap(dt, 'thungan');
  await expect(dt.getByRole('heading', { name: 'Máy này chưa được duyệt' })).toBeVisible();
  await expect(dt.getByText('vừa được gửi về Zalo')).toBeVisible();
  await sach(dt);
  await chup(dt, '2-may-moi-dien-thoai');
  const ma = await maZalo(dt, 'thungan');
  await dt.getByLabel('Mã chủ cửa hàng đọc cho').fill(ma === '123456' ? '654321' : '123456');
  await dt.getByRole('button', { name: 'Vào máy này' }).click();
  await expect(dt.getByRole('alert')).toContainText('còn 4 lần thử');
  // Mã cũng hiện ngay trên đầu trang của chủ, kể cả ở màn bán hàng.
  for (const t of ['/', '/ban-hang']) {
    await page.goto(t);
    await expect(page.locator('.ma-may')).toContainText(ma);
    await sach(page);
    await chup(page, `3-chu-thay-ma${t.replace('/', '-')}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const t of ['/', '/ban-hang', '/thiet-lap/an-ninh']) {
    await page.goto(t);
    await expect(page.locator('.ma-may')).toContainText(ma);
    await sach(page);
    await chup(page, `4-chu-dien-thoai${t.replaceAll('/', '-')}`);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await dt.getByLabel('Mã chủ cửa hàng đọc cho').fill(ma);
  await dt.getByRole('button', { name: 'Vào máy này' }).click();
  await expect(dt.getByText('Giỏ hàng trống')).toBeVisible();

  // Vào lại trên máy đã duyệt: không hỏi mã.
  await dt.request.post('/api/dang-xuat', { headers: { 'x-ung-dung': '1' }, data: {} });
  await nhap(dt, 'thungan');
  await expect(dt.getByText('Giỏ hàng trống')).toBeVisible();

  // Máy thứ hai vào được, máy thứ ba thì không cho tới khi chủ gỡ một máy.
  const hai = await mayKhac(browser, 1366, 768);
  await nhap(hai, 'thungan');
  await hai.getByLabel('Mã chủ cửa hàng đọc cho').fill(await maZalo(hai, 'thungan'));
  await hai.getByRole('button', { name: 'Vào máy này' }).click();
  await expect(hai.getByText('Giỏ hàng trống')).toBeVisible();
  const ba = await mayKhac(browser);
  await nhap(ba, 'thungan');
  const ma3 = await maZalo(ba, 'thungan');
  await ba.getByLabel('Mã chủ cửa hàng đọc cho').fill(ma3);
  await ba.getByRole('button', { name: 'Vào máy này' }).click();
  await expect(ba.getByRole('alert')).toContainText('đủ 2 máy');
  await chup(ba, '5-du-hai-may');

  // Máy thứ hai bán lúc mất mạng, chưa kịp gửi thì bị gỡ.
  const o = hai.getByRole('combobox', { name: /^Tìm hàng/ });
  await hai.waitForLoadState('networkidle');
  await hai.context().setOffline(true);
  await o.fill('phan ure');
  await hai.locator('.goi-y [role=option]').first().click();
  await hai.keyboard.press('F9');
  await expect(hai.getByRole('button', { name: /1 .*chờ gửi/ })).toBeVisible();
  await page.goto('/thiet-lap/an-ninh');
  await expect(bang(page).getByText('Đã đủ 2 máy')).toBeVisible();
  await sach(page);
  await chup(page, '6-danh-sach-may');
  // Hai máy cùng tên loại, máy vào sau nằm dưới.
  await bang(page).getByRole('row', { name: /Thu ngân mẫu/ }).filter({ has: page.getByRole('button', { name: 'Gỡ máy' }) }).last().getByRole('button', { name: 'Gỡ máy' }).click(); // biome-ignore format: gọn
  await expect(page.locator('dialog')).toContainText('Hóa đơn bán lúc mất mạng');
  await sach(page);
  await chup(page, '7-go-may');
  await page.locator('dialog').getByRole('button', { name: 'Gỡ máy' }).click();
  await expect(page.getByText('Đã gỡ máy')).toBeVisible();
  await ba.getByRole('button', { name: 'Vào máy này' }).click();
  await expect(ba.getByText('Giỏ hàng trống')).toBeVisible();

  // Có mạng lại: máy bị gỡ rơi về màn đăng nhập, hóa đơn vẫn còn. Quản lý vào máy đó gửi được.
  await hai.context().setOffline(false);
  await hai.reload();
  await expect(hai.getByLabel('Tên đăng nhập')).toBeVisible();
  // Tắt mạng mở lại: không còn vào được màn bán hàng bằng dữ liệu đã lưu.
  expect(await hai.evaluate(() => caches.has('sq-du-lieu'))).toBe(false);
  await hai.context().setOffline(true);
  await hai.goto('/ban-hang');
  await expect(hai.getByText('Không kết nối được máy chủ')).toBeVisible();
  await expect(hai.getByText('Giỏ hàng trống')).toBeHidden();
  await hai.context().setOffline(false);
  await nhap(hai, 'quanly');
  await hai.getByLabel('Mã chủ cửa hàng đọc cho').fill(await maZalo(hai, 'quanly'));
  await hai.getByRole('button', { name: 'Vào máy này' }).click();
  await hai.getByRole('button', { name: /1 chờ duyệt/ }).click();
  await expect(hai.locator('dialog')).toContainText('Thu ngân mẫu');
  await chup(hai, '8-hoa-don-con-lai');
  await hai.getByRole('button', { name: 'Duyệt và gửi' }).click();
  await expect(hai.getByText(/Đã duyệt và gửi hóa đơn/)).toBeVisible();

  // Chủ dùng tới 7 máy: duyệt thêm 5 máy bằng mã hiện trong app.
  const them5 = await Promise.all(Array.from({ length: 5 }, () => mayKhac(browser)));
  for (const p of them5) {
    const { nguoi_dung_id } = await goi(p, 'post', '/api/dang-nhap', { ten_dang_nhap: 'chu', mat_khau: 'chaythu123' });
    const [xin] = await goi(page, 'get', '/api/may/xin');
    await goi(p, 'post', '/api/may-moi/ma', { nguoi_dung_id, ma: xin.ma });
  }
  await page.goto('/thiet-lap/an-ninh');
  await expect(bang(page).getByRole('row', { name: /Chủ cửa hàng/ })).toHaveCount(6);
  await sach(page);
  await chup(page, '9-chu-sau-may');

  // Chủ đã bật mã hai bước vào máy mới: chỉ gõ một mã trong ứng dụng xác thực rồi vào thẳng.
  const { khoa } = await goi(page, 'post', '/api/toi/ma2/bat-dau', { mat_khau: 'chaythu123' });
  const buoc = Math.floor(Date.now() / 30_000);
  await goi(page, 'post', '/api/toi/ma2/bat', { ma: ma2Buoc(khoa, buoc - 1) });
  const moi = await mayKhac(browser, 1366, 768);
  await nhap(moi, 'chu');
  await moi.getByLabel(/^Mã 6 số trong ứng dụng/).fill(ma2Buoc(khoa, buoc));
  await moi.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(moi.getByText('Giỏ hàng trống')).toBeVisible();
  // Máy thứ tám của chủ: nói rõ phải gỡ một máy, và xóa mã đã dùng khỏi ô để không bấm lại mã cũ.
  const mayTam = await mayKhac(browser);
  await nhap(mayTam, 'chu');
  await mayTam.getByLabel(/^Mã 6 số trong ứng dụng/).fill(ma2Buoc(khoa, buoc + 1));
  await mayTam.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(mayTam.getByRole('alert')).toContainText('gỡ một máy cũ');
  await expect(mayTam.getByLabel(/^Mã 6 số trong ứng dụng/)).toHaveValue('');
  await sach(mayTam);
  await chup(mayTam, '10-chu-du-bay-may');
  for (const p of [dt, hai, ba, moi, mayTam, ...them5]) await p.context().close();
});
