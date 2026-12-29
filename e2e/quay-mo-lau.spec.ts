// Màn bán hàng mở cả ngày, giỏ để đó rồi mới bán: giá, khuyến mại, bảng giá đổi giữa chừng thì tiền trên màn vẫn phải đúng.
import type { Page } from '@playwright/test';
import { chonKhach, expect, goi, mayMoi, taoHang, test, them, vao } from './giup.ts';

// Lệnh gửi máy chủ đi qua phần chạy nền của app thì thỉnh thoảng lọt khỏi chỗ giả lập mạng của bài thử.
test.use({ serviceWorkers: 'block' });

const rieng = (ten: string) => `${ten} ${crypto.randomUUID().slice(0, 6)}`;
const tong = (page: Page) => page.locator('[data-tong]');
const ngay = (sau: number) => new Date(Date.now() + (7 + 24 * sau) * 3600_000).toISOString().slice(0, 10);
/** Mọi câu trả lời mang giờ sai bấy nhiêu mili giây: `chu` là giờ máy chủ tự ghi, `cf` là giờ Cloudflare ghi vào ô Date. */
const datGio = (page: Page, lech: () => { chu: number; cf: number }) =>
  page.route('**/api/**', async (r) => {
    const response = await r.fetch();
    const { chu, cf } = lech();
    await r.fulfill({
      response,
      headers: { ...response.headers(), 'x-gio': String(Date.now() + chu), date: new Date(Date.now() + cf).toUTCString() },
    });
  });
/** Người khác vừa đổi giá bán ở màn Hàng hóa. */
const doiGia = (page: Page, id: string, ten: string, gia_ban: number) =>
  goi(page, 'put', `/api/hang-hoa/${id}`, {
    ten,
    gia_ban,
    thuong_hieu: '',
    vi_tri: '',
    don_vi: 'cái',
    ma_vach: '',
    ton_min: 0,
    ton_max: 0,
    ton_dau: 0,
    gia_von_dau: 0,
  });

test.beforeEach(async ({ page }) => vao(page));

test('quầy mở qua nửa đêm: chương trình khuyến mại hết hạn hôm qua thôi không trừ nữa', async ({ page }) => {
  const ten = rieng('Món giảm nốt hôm nay');
  const h = await taoHang(page, { ten, gia_ban: 100_000 });
  await goi(page, 'post', '/api/khuyen-mai', {
    ten: rieng('Giảm nốt hôm nay'),
    pham_vi: 'hang',
    hang_hoa_id: h.id,
    muc: 10,
    tu_ngay: ngay(0),
    den_ngay: ngay(0),
  });
  await page.clock.install({ time: new Date() });
  await page.goto('/ban-hang');
  await them(page, ten);
  await expect(tong(page)).toHaveText('90.000');
  const taiLai = page.waitForRequest('**/api/khuyen-mai/dang-chay');
  // Máy chủ cũng sang ngày mai, nếu không màn hình theo giờ máy chủ mà quay lại hôm nay.
  await datGio(page, () => ({ chu: 24 * 3600_000, cf: 24 * 3600_000 }));
  await page.clock.fastForward(24 * 3600_000);
  await page.clock.runFor(31_000);
  await expect(tong(page)).toHaveText('100.000');
  // Chủ có thể vừa bật chương trình mới cho ngày hôm nay, nên phải hỏi lại máy chủ.
  await taiLai;
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('không tải được danh sách khuyến mại thì báo rõ, bấm Tải lại là hóa đơn được giảm', async ({ page }) => {
  const ten = rieng('Món đang giảm');
  const h = await taoHang(page, { ten, gia_ban: 100_000 });
  await goi(page, 'post', '/api/khuyen-mai', {
    ten: rieng('Đang giảm'),
    pham_vi: 'hang',
    hang_hoa_id: h.id,
    muc: 10,
    tu_ngay: ngay(0),
    den_ngay: ngay(0),
  });
  await page.route('**/api/khuyen-mai/dang-chay', (r) => r.fulfill({ status: 404, json: { loi: 'Chưa lấy được' } }));
  await page.goto('/ban-hang');
  await them(page, ten);
  const cau = page.getByText('Chưa tải được danh sách khuyến mại nên hóa đơn này chưa được giảm gì');
  await expect(cau).toBeVisible();
  await expect(tong(page)).toHaveText('100.000');
  await page.unroute('**/api/khuyen-mai/dang-chay');
  await page.getByRole('button', { name: 'Tải lại' }).click();
  await expect(tong(page)).toHaveText('90.000');
  await expect(cau).toHaveCount(0);
});

test('giá bán đổi khi món đã nằm trong giỏ: thu ngân thấy giá mới, bấm lấy giá mới rồi bán được', async ({ page, browser, baseURL }) => {
  const ten = rieng('Món đổi giá');
  const h = await taoHang(page, { ten, gia_ban: 100_000 });
  const noi = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': mayMoi() } });
  const quay = await noi.newPage();
  await vao(quay, 'thungan');
  await quay.goto('/ban-hang');
  await them(quay, ten);
  await expect(tong(quay)).toHaveText('100.000');
  await doiGia(page, h.id, ten, 120_000);
  await quay.keyboard.press('F9');
  await expect(quay.getByText(new RegExp(`${ten}.*120\\.000`)).first()).toBeVisible();
  await quay.getByRole('button', { name: 'Giá bán nay là 120.000. Bấm để lấy giá này' }).click();
  await expect(tong(quay)).toHaveText('120.000');
  await quay.keyboard.press('F9');
  await expect(quay.getByText(/Đã bán HD\d+, 120\.000 đ/)).toBeVisible();
  await noi.close();
});

test('bỏ khách sỉ hoặc đổi sang khách thường thì giá trong giỏ về giá trước đó', async ({ page }) => {
  const ten = rieng('Món hai giá');
  const h = await taoHang(page, { ten, gia_ban: 100_000 });
  const { id: bang_gia_id } = await goi(page, 'post', '/api/bang-gia', { ten: rieng('Giá sỉ') });
  await goi(page, 'put', `/api/bang-gia/${bang_gia_id}/gia`, { don_vi_id: (await goi(page, 'get', `/api/hang-hoa/${h.id}`)).don_vi_id, gia: 70_000 });
  const [nhom, si, thuong] = [rieng('Nhóm sỉ'), rieng('Khách sỉ'), rieng('Khách thường')];
  await goi(page, 'post', '/api/nhom-khach', { ten: nhom, giam: 0, bang_gia_id });
  await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ten: si, nhom });
  await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ten: thuong });
  await page.goto('/ban-hang');
  await them(page, ten);
  await expect(tong(page)).toHaveText('100.000');
  const boKhach = page.getByRole('button', { name: 'Bỏ chọn khách' });
  await chonKhach(page, si);
  await expect(tong(page)).toHaveText('70.000');
  await boKhach.click();
  await expect(tong(page)).toHaveText('100.000');
  await chonKhach(page, si);
  await expect(tong(page)).toHaveText('70.000');
  await page.keyboard.press('F4');
  await chonKhach(page, thuong);
  await expect(tong(page)).toHaveText('100.000');
  await expect(page.getByRole('combobox', { name: 'Bảng giá' }).locator('option:checked')).toHaveText('Giá chung');
});

test('giảm theo phần trăm hoặc gõ giá bán thì đi theo số lượng và đơn giá; giảm cả dòng thì đứng yên', async ({ page }) => {
  const ten = rieng('Món giảm tay');
  await taoHang(page, { ten, gia_ban: 100_000, ton_dau: 50 });
  await page.goto('/ban-hang');
  await them(page, ten);
  const sl = page.getByLabel(`Số lượng ${ten}`);
  const go = async (o: string, so: string) => {
    await page.getByRole('button', { name: `Giá ${ten}` }).click();
    await page.getByLabel(o).fill(so);
    await page.getByRole('button', { name: 'Áp dụng' }).click();
  };
  await go('Hoặc giảm (%)', '10');
  await expect(tong(page)).toHaveText('90.000');
  await sl.fill('3');
  await expect(tong(page)).toHaveText('270.000');
  await go('Đơn giá', '50000');
  await expect(tong(page)).toHaveText('135.000');
  await go('Đơn giá', '100000');
  await go('Hoặc gõ thẳng giá bán sau giảm', '80000');
  await expect(tong(page)).toHaveText('240.000');
  await sl.fill('1');
  await expect(tong(page)).toHaveText('80.000');
  await go('Giảm cả dòng (đồng)', '5000');
  await expect(tong(page)).toHaveText('95.000');
  await sl.fill('2');
  await expect(tong(page)).toHaveText('195.000');
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 195\.000 đ/)).toBeVisible();
});

test('nút Bớt với hàng cân: nửa cân vẫn là nửa cân, 4,1 bớt một còn đúng 3,1', async ({ page }) => {
  const ten = rieng('Món cân');
  await taoHang(page, { ten, gia_ban: 10_000, ton_dau: 50 });
  await page.goto('/ban-hang');
  await them(page, ten);
  const sl = page.getByLabel(`Số lượng ${ten}`);
  await sl.fill('0,5');
  await expect(tong(page)).toHaveText('5.000');
  await page.getByRole('button', { name: `Bớt ${ten}` }).click();
  await expect(sl).toHaveValue('0,5');
  await sl.fill('4,1');
  await page.getByRole('button', { name: `Bớt ${ten}` }).click();
  await expect(sl).toHaveValue('3,1');
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 31\.000 đ/)).toBeVisible();
});

test('đồng hồ của máy nhanh một ngày: khuyến mại hôm nay vẫn được trừ, bán lúc mất mạng xong có mạng lại là gửi được', async ({ page, context }) => {
  const ten = rieng('Món giảm hôm nay');
  const h = await taoHang(page, { ten, gia_ban: 100_000 });
  await goi(page, 'post', '/api/khuyen-mai', {
    ten: rieng('Chỉ hôm nay'),
    pham_vi: 'hang',
    hang_hoa_id: h.id,
    muc: 10,
    tu_ngay: ngay(0),
    den_ngay: ngay(0),
  });
  await page.clock.install({ time: Date.now() + 24 * 3600_000 });
  await page.goto('/ban-hang');
  await them(page, ten);
  await expect(tong(page)).toHaveText('90.000');
  await context.setOffline(true);
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đang mất mạng\. Đã giữ hóa đơn 90\.000 đ/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/Đã gửi 1 hóa đơn bán lúc mất mạng: HD\d+/)).toBeVisible();
});

test('đồng hồ của máy chậm một ngày: khuyến mại bắt đầu hôm nay được trừ, danh sách hóa đơn có hóa đơn vừa bán', async ({ page }) => {
  const ten = rieng('Món mới giảm');
  const h = await taoHang(page, { ten, gia_ban: 100_000 });
  await goi(page, 'post', '/api/khuyen-mai', {
    ten: rieng('Từ hôm nay'),
    pham_vi: 'hang',
    hang_hoa_id: h.id,
    muc: 10,
    tu_ngay: ngay(0),
    den_ngay: ngay(1),
  });
  await page.clock.install({ time: Date.now() - 24 * 3600_000 });
  await page.goto('/ban-hang');
  await them(page, ten);
  await expect(tong(page)).toHaveText('90.000');
  await page.keyboard.press('F9');
  const bao = page.getByText(/Đã bán HD\d+, 90\.000 đ/);
  await expect(bao).toBeVisible();
  const ma = /HD\d+/.exec(await bao.innerText())![0];
  await page.goto('/phieu/HD');
  await expect(page.locator('tr.bam', { hasText: ma })).toBeVisible();
});

test('máy chủ chậm hai ngày rưỡi sau khi mất điện: màn đăng nhập và quầy đều báo, chỉnh xong thì hết', async ({ page, browser }) => {
  let cham = 60 * 3600_000;
  const bao = (p: Page) => p.getByRole('alert').filter({ hasText: /^Đồng hồ máy chủ đang chậm 2 ngày 12 giờ, .* trên máy chủ rồi mới lập phiếu\.$/ });
  const la = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const cua = await la.newPage();
  await datGio(cua, () => ({ chu: -cham, cf: 0 }));
  await cua.goto('/');
  await expect(bao(cua)).toBeVisible();
  await expect(cua.getByRole('button', { name: 'Quản lý' })).toBeInViewport();
  cham = 4 * 60_000;
  await cua.reload();
  await expect(cua.getByText(/^Đồng hồ máy chủ đang chậm 4 phút, .* Hãy chỉnh lại giờ trên máy chủ\.$/)).toBeVisible();
  await cua.unrouteAll({ behavior: 'ignoreErrors' });
  await la.close();
  cham = 60 * 3600_000;

  const ten = rieng('Món lúc sai giờ');
  await taoHang(page, { ten, gia_ban: 20_000 });
  await datGio(page, () => ({ chu: -cham, cf: 0 }));
  await page.goto('/ban-hang');
  await expect(bao(page)).toBeVisible();
  await them(page, ten);
  await expect(page.getByRole('button', { name: /^Thanh toán/ })).toBeInViewport({ ratio: 1 });
  cham = 0;
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 20\.000 đ/)).toBeVisible();
  await expect(bao(page)).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});
