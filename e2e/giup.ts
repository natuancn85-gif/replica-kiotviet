import { test as goc, expect, type Page } from '@playwright/test';

/** Bài nào cũng hỏng nếu trang báo lỗi trong console hoặc máy chủ trả lỗi 5xx. */
export const test = goc.extend<{ sach: void }>({
  sach: [
    async ({ page }, dung) => {
      const loi: string[] = [];
      page.on('pageerror', (e) => loi.push(e.message));
      page.on('console', (m) => m.type() === 'error' && !/status of 40[01349]|ERR_INTERNET_DISCONNECTED/.test(m.text()) && loi.push(m.text()));
      page.on('response', (r) => r.status() >= 500 && loi.push(`${r.status()} ${r.url()}`));
      await dung();
      expect(loi).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function vao(page: Page, ten = 'chu') {
  await page.goto('/');
  await page.getByLabel('Tên đăng nhập').fill(ten);
  await page.getByLabel('Mật khẩu', { exact: true }).fill('chaythu123');
  await page.getByRole('button', { name: 'Vào quản lý' }).click();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
}
export async function them(page: Page, ten: string) {
  const o = page.getByRole('combobox', { name: /^Tìm hàng/ });
  await o.fill(ten);
  await page.locator('.goi-y [role=option]').first().click();
}
/** Thay lệnh in của trình duyệt để đọc được nội dung sẽ in. */
export const batIn = (page: Page) =>
  page.addInitScript(() => {
    (window as any).daIn = [];
    if (window.top !== window) window.print = () => (window.parent as any).daIn.push(document.body.innerText);
  });
export const chonKhach = async (page: Page, ten: string) => {
  await page.getByRole('combobox', { name: /^Khách lẻ/ }).fill(ten);
  await page.locator('.goi-y [role=option]').first().click();
  await expect(page.getByRole('button', { name: 'Bỏ chọn khách' })).toBeVisible();
};
export const daIn = (page: Page) => page.evaluate(() => (window as any).daIn as string[]);
