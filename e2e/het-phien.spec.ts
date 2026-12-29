// Hết hạn đăng nhập giữa chừng: đăng nhập lại là làm tiếp, không mất phiếu đang lập.
import type { Browser, Page } from '@playwright/test';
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
  await expect(page.getByLabel(/^Lý do xuất/)).toHaveCount(0);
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

test('hóa đơn bán lúc mất mạng của người trước vẫn đợi đúng người đó khi thẻ khác đã đổi sang người khác', async ({ page, context }) => {
  const ten = rieng('Món chờ gửi');
  const h = await taoHang(page, { ten, gia_ban: 30_000, ton_dau: 10, gia_von_dau: 1000 });
  await page.goto('/ban-hang');
  await them(page, ten);
  await expect(page.locator('[data-tong]')).toHaveText('30.000');
  await context.route('**/api/ban-hang', (r) => r.abort('internetdisconnected'));
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã giữ hóa đơn 30\.000 đ/)).toBeVisible();
  // Thẻ kia đổi hẳn sang người khác, thẻ này chưa hay biết gì.
  await hetHan(page);
  const the2 = await context.newPage();
  await vao(the2, 'thungan');
  await context.unroute('**/api/ban-hang');
  await page.evaluate(() => dispatchEvent(new CustomEvent('mang', { detail: true })));
  await expect(lop(page)).toBeVisible({ timeout: 25_000 });
  const cho = () =>
    page.evaluate(() => Object.keys(localStorage).flatMap((k) => (k.startsWith('sq.cho.') ? JSON.parse(localStorage[k]) : [])).length);
  expect(await cho()).toBe(1);
  await vaoLai(page, 'chu');
  await expect.poll(cho).toBe(0);
  const p = (await goi(page, 'get', `/api/hang-hoa/${h.id}/the-kho?co=5`)).dong[0];
  expect((await goi(page, 'get', `/api/chung-tu/${p.chung_tu_id}`)).nguoi_ban).toBe('Chủ cửa hàng');
});

/** Một quản lý riêng cho bài thử, vì bài sửa quyền của người đó. */
async function quanLyRieng(page: Page, chi_nhanh: { id: string; vai_tro: null }[]) {
  const ten = `ql${crypto.randomUUID().slice(0, 6)}`;
  const n = { ten, ten_dang_nhap: ten, vai_tro: 'quan_ly', chi_nhanh, hoat_dong: true, mat_khau: 'chaythu123', sdt: '', email: '', quyen_them: [], quyen_bot: [], gio_vao: null, tao_nhan_vien: false }; // biome-ignore format: gọn
  const { id } = await goi(page, 'post', '/api/nguoi-dung', n);
  return { ten, sua: (o: object) => goi(page, 'put', `/api/nguoi-dung/${id}`, { ...n, mat_khau: null, ...o }) };
}
/** Mở máy khác cho người đó, lập dở một phiếu rồi hết hạn đăng nhập. */
async function lapDoRoiHetHan(page: Page, browser: Browser, ten: string, chiNhanh?: string) {
  const mon = rieng('Món lập dở');
  await taoHang(page, { ten: mon });
  const p = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
  await vao(p, ten);
  if (chiNhanh) await p.evaluate((x) => localStorage.setItem('sq.chi_nhanh', x), chiNhanh);
  await p.goto('/phieu/XH/lap');
  await them(p, mon);
  await p.getByLabel(/^Lý do xuất/).fill('Hàng hỏng');
  await hetHan(p);
  await p.getByRole('button', { name: 'Lưu tạm' }).click();
  await expect(lop(p)).toBeVisible();
  return p;
}

test('tài khoản bị khóa trong lúc màn đang bị che: đăng nhập bị từ chối thì màn cũ gỡ hẳn', async ({ page, browser }) => {
  const [cn] = (await goi(page, 'get', '/api/toi')).chi_nhanh;
  const n = await quanLyRieng(page, [{ id: cn.id, vai_tro: null }]);
  const p = await lapDoRoiHetHan(page, browser, n.ten);
  await n.sua({ hoat_dong: false });
  await lop(p).getByLabel('Tên đăng nhập').fill(n.ten);
  await lop(p).getByLabel('Mật khẩu', { exact: true }).fill('chaythu123');
  await lop(p).getByRole('button', { name: 'Quản lý' }).click();
  await expect(p.getByLabel(/^Lý do xuất/)).toHaveCount(0);
  await expect(p.getByLabel('Tên đăng nhập')).toBeVisible();
  await p.context().close();
});

test('bị bớt chi nhánh trong lúc hết hạn: phiếu lập cho chi nhánh cũ không nằm lại để ghi nhầm sang chi nhánh khác', async ({ page, browser }) => {
  const [a, b] = (await goi(page, 'get', '/api/toi')).chi_nhanh;
  const n = await quanLyRieng(
    page,
    [a, b].map((x) => ({ id: x.id, vai_tro: null })),
  );
  const p = await lapDoRoiHetHan(page, browser, n.ten, b.id);
  await n.sua({ chi_nhanh: [{ id: a.id, vai_tro: null }] });
  await vaoLai(p, n.ten);
  await expect(p.getByLabel(/^Lý do xuất/)).toHaveValue('');
  await p.context().close();
});
