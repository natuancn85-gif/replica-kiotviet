import { randomBytes } from 'node:crypto';
import type { Page } from '@playwright/test';
import { ma2Buoc } from '../server/mat-khau.ts';
import { expect, goi, mayMoi, soiMan, test, tranNgang, vao } from './giup.ts';

const nhapMk = async (page: Page, ten: string, mk: string) => {
  await page.getByLabel('Tên đăng nhập').fill(ten);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(mk);
  await page.getByRole('button', { name: 'Quản lý' }).click();
};
const moTaiKhoan = async (page: Page, tab: string) => {
  await page.getByRole('button', { name: /^Tài khoản / }).click();
  await page.getByRole('button', { name: 'Tài khoản của tôi' }).click();
  await page
    .locator('dialog')
    .getByRole('button', { name: tab })
    .or(page.locator('dialog').getByRole('tab', { name: tab }))
    .click();
};
/** Người dùng riêng cho từng bài, để bài này khóa hay đổi mật khẩu không ảnh hưởng bài khác. */
async function taoNguoi(page: Page) {
  const ten = `thu${randomBytes(4).toString('hex')}`;
  const mk = `mk-${randomBytes(8).toString('hex')}`;
  await vao(page);
  await goi(page, 'post', '/api/nguoi-dung', {
    ten: `Người ${ten}`,
    ten_dang_nhap: ten,
    mat_khau: mk,
    vai_tro: 'quan_ly',
    chi_nhanh: (await goi(page, 'get', '/api/toi')).chi_nhanh.map((c: { id: string }) => ({ id: c.id, vai_tro: null })),
  });
  await goi(page, 'post', '/api/dang-xuat', {});
  await page.goto('/');
  return { ten, mk };
}
const sach = async (page: Page) => {
  expect(await soiMan(page)).toEqual([]);
  expect(await tranNgang(page)).toBe(false);
};

test('1.2 máy đã đăng nhập thì lần sau vào bằng PIN; PIN sai nhiều lần phải quay về mật khẩu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { ten, mk } = await taoNguoi(page);
  await nhapMk(page, ten, mk);
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  await moTaiKhoan(page, 'PIN vào nhanh');
  await sach(page);
  await page.getByLabel('Mật khẩu đang dùng').fill(mk);
  await page.getByLabel('PIN mới, 4 đến 6 số').fill('5937');
  await page.getByRole('button', { name: 'Lưu PIN' }).click();
  await expect(page.getByText('Đã đặt PIN')).toBeVisible();
  await goi(page, 'post', '/api/dang-xuat', {});
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Chọn người bán' })).toBeVisible();
  await sach(page);
  await page.getByRole('button', { name: `Người ${ten}` }).click();
  await sach(page);
  await page.getByLabel('Mã PIN').fill('5937');
  await page.getByRole('button', { name: 'Vào bán hàng' }).click();
  await expect(page.getByText('Giỏ hàng trống')).toBeVisible();
  await goi(page, 'post', '/api/dang-xuat', {});
  await page.goto('/');
  await page.getByRole('button', { name: `Người ${ten}` }).click();
  for (let i = 0; i < 5; i++) {
    await page.getByLabel('Mã PIN').fill('0000');
    const tra = page.waitForResponse('**/api/dang-nhap-pin');
    await page.getByRole('button', { name: 'Vào bán hàng' }).click();
    await tra;
  }
  await page.getByLabel('Mã PIN').fill('5937');
  await page.getByRole('button', { name: 'Vào bán hàng' }).click();
  await expect(page.getByRole('alert')).toContainText('mật khẩu');
  await page.getByRole('button', { name: 'Đăng nhập bằng mật khẩu' }).click();
  await nhapMk(page, ten, mk);
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
});

test('1.5 bật xác thực hai bước trên màn hình, đăng nhập lại phải có mã, mã dự phòng dùng được một lần', async ({ page }) => {
  const { ten, mk } = await taoNguoi(page);
  await nhapMk(page, ten, mk);
  await moTaiKhoan(page, 'Xác thực hai bước');
  await page.getByLabel('Mật khẩu đang dùng').fill(mk);
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page.getByRole('img', { name: /Mã QR/ })).toBeVisible();
  await sach(page);
  const khoa = (await page.locator('dialog code').innerText()).replaceAll(' ', '');
  await page.getByLabel('Mã 6 số').fill(ma2Buoc(khoa));
  await page.getByRole('button', { name: 'Bật xác thực hai bước' }).click();
  await expect(page.locator('.ma-du-phong li').first()).toBeVisible();
  const duPhong = await page.locator('.ma-du-phong li').allInnerTexts();
  expect(duPhong.length).toBeGreaterThan(4);
  await sach(page);
  await page.getByRole('button', { name: 'Tôi đã chép xong' }).click();
  for (const [ma, duoc] of [
    [duPhong[0]!, true],
    [duPhong[0]!, false],
  ] as const) {
    await goi(page, 'post', '/api/dang-xuat', {});
    await page.goto('/');
    await nhapMk(page, ten, mk);
    await expect(page.getByRole('heading', { name: 'Xác thực hai bước' })).toBeVisible();
    await sach(page);
    await page.getByLabel(/^Mã 6 số trong ứng dụng/).fill(ma);
    await page.getByRole('button', { name: 'Xác nhận' }).click();
    if (duoc) await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
    else await expect(page.getByRole('alert')).toBeVisible();
  }
});

test('1.6 quên mật khẩu: báo chủ, chủ tạo mã, đặt mật khẩu mới bằng mã', async ({ page, browser, baseURL }) => {
  const { ten } = await taoNguoi(page);
  await page.getByRole('button', { name: 'Quên mật khẩu?' }).click();
  await page.getByLabel('Tên đăng nhập').fill(ten);
  await sach(page);
  await page.getByRole('button', { name: 'Báo chủ cửa hàng' }).click();
  await expect(page.getByRole('heading', { name: 'Đặt lại mật khẩu' })).toBeVisible();
  await sach(page);
  const chu = await (await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': mayMoi() } })).newPage();
  await vao(chu);
  const id = (await goi<{ id: string; ten_dang_nhap: string }[]>(chu, 'get', '/api/nguoi-dung')).find((n) => n.ten_dang_nhap === ten)!.id;
  const { ma } = await goi<{ ma: string }>(chu, 'post', `/api/nguoi-dung/${id}/ma-dat-lai`, {});
  await chu.context().close();
  const moi = `moi-${randomBytes(8).toString('hex')}`;
  await page.getByLabel('Tên đăng nhập').fill(ten);
  await page.getByLabel('Mã chủ cửa hàng đưa').fill(ma);
  await page.getByLabel('Mật khẩu mới, từ 10 ký tự').fill(moi);
  await page.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await expect(page.getByText('Đã đổi mật khẩu')).toBeVisible();
  await nhapMk(page, ten, moi);
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
});

test('1.20 mã đăng nhập không đọc được từ trang, kể cả khi giữ đăng nhập 30 ngày', async ({ page, context }) => {
  await page.goto('/');
  await sach(page);
  await page.getByLabel('Duy trì đăng nhập').check();
  await nhapMk(page, 'chu', 'chaythu123');
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  for (const t of ['/ban-hang', '/hang-hoa', '/thiet-lap/an-ninh']) {
    await page.goto(t);
    await page.waitForLoadState('networkidle');
  }
  const biMat = await context.cookies();
  expect(biMat.length).toBeGreaterThan(0);
  for (const c of biMat) expect(c, c.name).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
  const doc = await page.evaluate(async () => {
    const kho: string[] = [document.cookie, JSON.stringify(localStorage), JSON.stringify(sessionStorage)];
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((r) => Object.assign(indexedDB.open(name!), { onsuccess: (e: any) => r(e.target.result) }));
      for (const b of db.objectStoreNames)
        kho.push(
          await new Promise((r) =>
            Object.assign(db.transaction(b).objectStore(b).getAll(), { onsuccess: (e: any) => r(JSON.stringify(e.target.result)) }),
          ),
        );
      db.close();
    }
    return kho;
  });
  expect(doc[0]).toBe('');
  for (const c of biMat) for (const k of doc) expect(k.includes(c.value), `${c.name} nằm trong kho của trang`).toBe(false);
});

test.describe('thêm người dùng', () => {
  // Lệnh gửi máy chủ đi qua phần chạy nền của app thì thỉnh thoảng lọt khỏi chỗ giả lập mạng của bài thử.
  test.use({ serviceWorkers: 'block' });
  test('bấm Thêm khi danh sách chi nhánh chưa về: vẫn chọn sẵn chi nhánh đang đứng; bỏ hết chi nhánh thì nói vì sao chưa lưu được', async ({
    page,
  }) => {
    await vao(page);
    const [noi] = (await goi<{ chi_nhanh: { id: string; ten: string }[] }>(page, 'get', '/api/toi')).chi_nhanh;
    let tha = () => {};
    const cho = new Promise<void>((r) => (tha = r));
    // Chi nhánh mở đầu tiên của cửa hàng nay đã ngừng: người mới không được lặng lẽ vào chi nhánh đó.
    const ngung = { id: crypto.randomUUID(), ten: 'Chi nhánh đã ngừng', hoat_dong: false };
    await page.route('**/api/chi-nhanh', async (r) => {
      const ds = await (await r.fetch()).json();
      await cho;
      await r.fulfill({ json: [ngung, ...ds] });
    });
    await page.goto('/thiet-lap/nguoi-dung');
    await page.getByRole('button', { name: 'Thêm người dùng' }).click();
    const h = page.locator('dialog[open]');
    await expect(h).toHaveCount(0);
    tha();
    const o = h.getByRole('checkbox', { name: noi!.ten, exact: true });
    await expect(o).toBeChecked();
    await expect(h.getByText(ngung.ten)).toHaveCount(0);
    const ten = `moi${randomBytes(4).toString('hex')}`;
    await h.getByLabel('Tên người dùng').fill(`Người ${ten}`);
    await h.getByLabel('Tên đăng nhập').fill(ten);
    const mk = h.getByLabel(/^Mật khẩu/);
    const luu = h.getByRole('button', { name: 'Lưu', exact: true });
    await mk.fill('123456');
    await expect(luu).toBeDisabled();
    await mk.fill(`mk-${randomBytes(8).toString('hex')}`);
    await expect(luu).toBeEnabled();
    await o.uncheck();
    await expect(h.getByText('Chưa chọn chi nhánh nào')).toBeVisible();
    await expect(luu).toBeDisabled();
    await sach(page);
    await o.check();
    const gui = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/nguoi-dung'));
    await luu.click();
    expect((await gui).postDataJSON().chi_nhanh).toEqual([{ id: noi!.id, vai_tro: null }]);
    await expect(page.getByText('Đã lưu người dùng')).toBeVisible();
  });
  test('đang ở chế độ thử thì đặt được mật khẩu 123456 cho người mới, và ô mật khẩu nói rõ', async ({ page }) => {
    await vao(page);
    await page.route('**/api/toi', async (r) => r.fulfill({ json: { ...(await (await r.fetch()).json()), che_do_thu: 'nha' } }));
    await page.goto('/thiet-lap/nguoi-dung');
    await page.getByRole('button', { name: 'Thêm người dùng' }).click();
    const h = page.locator('dialog[open]');
    await h.getByLabel('Tên người dùng').fill('Người thử');
    await h.getByLabel('Tên đăng nhập').fill('nguoithu');
    await h.getByLabel('Mật khẩu, từ 10 ký tự, hoặc 123456 trong lúc thử').fill('123456');
    await expect(h.getByRole('button', { name: 'Lưu', exact: true })).toBeEnabled();
  });
});
