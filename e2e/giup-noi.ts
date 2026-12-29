// Chỗ dùng chung của các bài thử liên kết: phần đang mở, dựng khách, hàng, hóa đơn riêng cho từng bài, và bấm mở hộp.
import type { Locator, Page } from '@playwright/test';
import { expect, goi, taoHang } from './giup.ts';

export const hop = (page: Page) => page.locator('dialog[open]').last();
export const ct = (page: Page) => page.locator('main .chi-tiet-gon').last();
export const khoa = () => crypto.randomUUID();
export const ngay = (them = 0) => new Date(Date.now() + 7 * 3_600_000 + them * 86_400_000).toISOString().slice(0, 10);
export const nguoi = (page: Page, loai: 'khach' | 'ncc' | 'giao_hang', ten: string, o: object = {}) =>
  goi<{ id: string; ma: string }>(page, 'post', '/api/doi-tac', { loai, ten, ...o });
/** Hàng riêng của bài, kèm mã và đơn vị để lập phiếu. */
export const hang = async (page: Page, o: Record<string, unknown>) => {
  const { id } = await taoHang(page, o);
  const h = await goi(page, 'get', `/api/hang-hoa/${id}`);
  return { id, ma: h.ma as string, ten: h.ten as string, dv: h.don_vi_id as string };
};
export const ban = (page: Page, dong: object[], o: object = {}) =>
  goi<{ id: string; ma: string }>(page, 'post', '/api/ban-hang', { khoa_lap: khoa(), khach_id: null, thanh_toan: [], dong, ...o });
export const the = (page: Page, ten: string | RegExp) => ct(page).getByRole('tab', { name: ten }).click();
export const chonGoiY = async (page: Page, o: string | RegExp, chu: string) => {
  await page.getByRole('combobox', { name: o }).fill(chu);
  await page.locator('.goi-y [role=option]').first().click();
};
/** Bấm mã thì hộp phải hiện ngay ở khung hình kế tiếp. Hiện chậm thì người dùng kịp bấm nút khác, hộp đến sau sẽ đè lên hộp đang mở. */
export const bamMo = async (nut: Locator) => {
  await expect(nut).toBeVisible();
  const them = await nut.evaluate(async (e) => {
    const so = () => document.querySelectorAll('dialog[open]').length;
    const truoc = so();
    (e as HTMLElement).click();
    for (let i = 0; i < 2; i++) await new Promise((xong) => requestAnimationFrame(xong));
    return so() - truoc;
  });
  expect(them).toBe(1);
};
