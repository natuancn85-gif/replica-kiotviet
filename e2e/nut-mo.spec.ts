// Bấm vào nút đang mờ thì app nói vì sao, thay vì im lặng. Màn nào, hộp nào cũng vậy: xem-nut.spec.ts đi soát hết.
import type { Locator, Page } from '@playwright/test';
import { expect, test, them, vao } from './giup.ts';
import { ban, hang, hop } from './giup-noi.ts';

/** Playwright không chịu bấm nút mờ, nên bấm bằng tọa độ như tay người. */
const giua = async (n: Locator) => {
  const r = (await n.boundingBox())!;
  return [r.x + r.width / 2, r.y + r.height / 2] as const;
};
const bam = async (page: Page, n: Locator) => page.mouse.click(...(await giua(n)));
const loi = (page: Page) => page.locator('.bao [role=alert]');
const tatLoi = async (page: Page) => {
  await loi(page).getByRole('button', { name: 'Tắt câu báo' }).click();
  await expect(loi(page)).toHaveCount(0);
};

test('thêm hàng: bấm Lưu khi chưa gõ gì thì nói còn thiếu ô nào và đưa con trỏ tới đó, tắt câu báo vẫn gõ tiếp được; đang lưu mà bấm thêm lần nữa thì im', async ({
  page,
}) => {
  await vao(page);
  await page.goto('/hang-hoa');
  await page.getByRole('button', { name: 'Thêm hàng', exact: true }).click();
  const h = hop(page);
  const luu = h.getByRole('button', { name: 'Lưu', exact: true });
  await h.getByLabel('Đơn vị cơ bản', { exact: true }).fill('');
  await bam(page, luu);
  await expect(loi(page)).toContainText('Còn thiếu: Tên hàng, Đơn vị cơ bản');
  await expect(h.getByLabel('Tên hàng', { exact: true })).toBeFocused();
  await tatLoi(page);
  await page.keyboard.type(`Ấm nút mờ ${Date.now() % 1_000_000}`);
  await bam(page, h.getByRole('button', { name: 'Lưu và thêm tiếp' }));
  await expect(loi(page)).toContainText('Còn thiếu: Đơn vị cơ bản');
  await expect(h.getByLabel('Đơn vị cơ bản', { exact: true })).toBeFocused();
  await page.keyboard.type('cái');
  await page.route('**/api/hang-hoa', async (r) => {
    await new Promise((xong) => setTimeout(xong, 800));
    await r.continue();
  });
  await expect(luu).toBeEnabled();
  await bam(page, luu);
  await expect(luu).toBeDisabled();
  await bam(page, luu);
  await expect(page.getByText(/^Đã thêm Ấm nút mờ/)).toBeVisible();
  await expect(loi(page)).toHaveCount(0);
});

test('thêm khách: gõ Enter khi chưa có tên thì cũng nói còn thiếu tên và đưa con trỏ tới đó; gõ tên rồi Enter thì lưu', async ({ page }) => {
  await vao(page);
  await page.goto('/doi-tac/khach');
  await page.getByRole('button', { name: 'Thêm khách hàng' }).click();
  const o = (ten: string) => hop(page).getByLabel(ten, { exact: true });
  await o('Địa chỉ').fill('Ngõ Enter');
  await page.keyboard.press('Enter');
  await expect(loi(page)).toContainText('Còn thiếu: Tên');
  await expect(o('Tên')).toBeFocused();
  const ten = `Khách Enter ${Date.now() % 1_000_000}`;
  await page.keyboard.type(ten);
  await page.keyboard.press('Enter');
  await expect(hop(page)).toHaveCount(0);
  await expect(page.getByRole('gridcell', { name: ten })).toBeVisible();
});

test('hủy phiếu mà chưa ghi lý do, trả hàng mà chưa gõ số: bấm nút thì nói phải làm gì', async ({ page }) => {
  await vao(page);
  const h = await hang(page, { ten: `Ấm chờ hủy ${Date.now() % 1_000_000}`, gia_ban: 20_000, ton_dau: 5 });
  const hd = await ban(page, [{ don_vi_id: h.dv, so_luong: 1, don_gia: 20_000 }], { thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 20_000 }] });
  await page.goto(`/phieu/HD?q=${hd.ma}`);
  await page.locator('tr.bam').filter({ hasText: hd.ma }).first().click();
  const ct = page.locator('main .chi-tiet');
  await ct.getByRole('button', { name: 'Trả hàng', exact: true }).click();
  await bam(page, hop(page).getByRole('button', { name: 'Nhận trả hàng' }));
  await expect(loi(page)).toContainText('Gõ số lượng trả ở ít nhất một món');
  await hop(page).getByRole('button', { name: 'Đóng', exact: true }).click();
  await ct.getByRole('button', { name: /^Hủy/ }).click();
  await bam(page, hop(page).locator('.duoi .nut.nguy'));
  await expect(loi(page)).toContainText('Còn thiếu: Lý do. Ghi lý do, ít nhất 3 chữ');
  await expect(hop(page).getByLabel('Lý do')).toBeFocused();
});

test.describe('điện thoại', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('giỏ hàng trống mà chạm Thanh toán thì nói phải thêm hàng; có hàng rồi thì hết', async ({ page }) => {
    await vao(page);
    await page.goto('/ban-hang');
    const tra = page.getByRole('button', { name: /^Thanh toán/ });
    await expect(tra).toBeDisabled();
    await page.touchscreen.tap(...(await giua(tra)));
    await expect(loi(page)).toContainText('Giỏ hàng đang trống. Hãy thêm hàng trước');
    await them(page, 'phan ure');
    await expect(tra).toBeEnabled();
  });
});
