// Hết hạn đăng nhập giữa chừng: đăng nhập lại là làm tiếp, không mất phiếu đang lập.
import type { Page } from '@playwright/test';
import { expect, goi, taoHang, test, them, vao } from './giup.ts';

const rieng = (ten: string) => `${ten} ${crypto.randomUUID().slice(0, 6)}`;
const lop = (page: Page) => page.getByRole('dialog', { name: 'Đăng nhập lại' });
/** Phiên biến mất như lúc quá 12 giờ. Máy vẫn là máy quen. */
const hetHan = async (page: Page) => {
  for (const name of ['phien', 'lam_moi']) await page.context().clearCookies({ name });
};
async function vaoLai(page: Page, ten: string, nut = 'Quản lý') {
  await expect(lop(page)).toContainText('Đã hết hạn đăng nhập. Đăng nhập lại để làm tiếp, việc đang làm dở vẫn còn.');
  await lop(page).getByLabel('Tên đăng nhập').fill(ten);
  await lop(page).getByLabel('Mật khẩu', { exact: true }).fill('chaythu123');
  await lop(page).getByRole('button', { name: nut }).click();
  await expect(lop(page)).toHaveCount(0);
}

test.beforeEach(async ({ page }) => vao(page));

test('đang lập phiếu thì hết hạn đăng nhập: vào lại phiếu còn nguyên, bấm ghi là xong, chỉ ghi một phiếu', async ({ page }) => {
  const ten = rieng('Món lập dở');
  const h = await taoHang(page, { ten, ton_dau: 10, gia_von_dau: 1000 });
  await page.goto('/phieu/XH/lap');
  await them(page, ten);
  await page.getByLabel(/^Lý do xuất/).fill('Hàng hỏng');
  await page.getByRole('button', { name: 'Xuất hủy', exact: true }).click();
  const ghi = page.locator('dialog[open]:not(.lop-dn)').getByRole('button', { name: 'Xuất hủy' });
  await hetHan(page);
  await ghi.click();
  // Bấm Esc hai lần không được lộ màn bên dưới.
  await expect(lop(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await vaoLai(page, 'chu', 'Bán hàng');
  await expect(page).toHaveURL(/\/phieu\/XH\/lap/);
  await expect(page.getByText(ten).first()).toBeVisible();
  await ghi.click();
  await expect(page).not.toHaveURL(/\/lap$/);
  expect(Number((await goi(page, 'get', `/api/hang-hoa/${h.id}`)).ton)).toBe(9);
});

test('hết hạn đăng nhập lúc đang có hóa đơn ở quầy và hộp đang mở: vào lại còn nguyên món', async ({ page }) => {
  const ten = rieng('Món ở quầy');
  const h = await taoHang(page, { ten, gia_ban: 30_000, ton_dau: 10, gia_von_dau: 1000 });
  await page.goto('/ban-hang');
  await them(page, ten);
  await expect(page.locator('[data-tong]')).toHaveText('30.000');
  await hetHan(page);
  await page.keyboard.press('F9');
  await vaoLai(page, 'chu');
  await expect(page).toHaveURL(/\/ban-hang/);
  await expect(page.locator('[data-tong]')).toHaveText('30.000');
  await page.keyboard.press('F9');
  await expect(page.locator('[data-tong]')).toHaveText('0');
  expect(Number((await goi(page, 'get', `/api/hang-hoa/${h.id}`)).ton)).toBe(9);
});

test('hết hạn đăng nhập rồi người khác vào: không thấy việc dở của người trước', async ({ page }) => {
  const ten = rieng('Món người trước');
  await taoHang(page, { ten });
  await page.goto('/phieu/XH/lap');
  await them(page, ten);
  await hetHan(page);
  await page.getByLabel(/^Lý do xuất/).fill('Hàng hỏng');
  await page.getByRole('button', { name: 'Lưu tạm' }).click();
  await vaoLai(page, 'quanly');
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  await expect(page.getByText(ten)).toHaveCount(0);
});

test('danh sách mở ra lúc đã hết hạn: vào lại thì tự hiện số, không phải tải lại trang', async ({ page }) => {
  await hetHan(page);
  await page.getByRole('button', { name: 'Sổ quỹ' }).click();
  await page
    .getByRole('link', { name: /^Sổ quỹ/ })
    .first()
    .click();
  await vaoLai(page, 'chu');
  await expect(page.getByRole('heading', { name: 'Sổ quỹ' })).toBeVisible();
  await expect(page.locator('main table, main .trong-rong').first()).toBeVisible();
  await expect(page.getByText('Bạn cần đăng nhập')).toHaveCount(0);
});
