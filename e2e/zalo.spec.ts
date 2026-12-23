// Nhắn Zalo cho khách: chủ nối và bật, người bán ghi khách đồng ý, khách mở trang xem điểm. Máy chủ thử dùng Zalo giả.
import { chonKhach, expect, goi, soiMan, test, tranNgang, vao } from './giup.ts';

test('T073 nối Zalo, chọn mẫu, gửi thử, bật; khách đồng ý ở quầy; khách tự xem điểm', async ({ page, browser }) => {
  await vao(page);
  await page.goto('/thiet-lap/zalo');
  await page.getByLabel('ID ứng dụng (App ID)').fill('123456');
  await page.getByLabel('Khóa bí mật (Secret Key)').fill('khoa-thu');
  await page.getByLabel('Mã làm mới (Refresh Token)').fill('ma-thu');
  await page.getByRole('button', { name: 'Nối với Zalo' }).click();
  await expect(page.getByText('Đã nối, ứng dụng số 123456')).toBeVisible();
  await page.getByLabel('Mã mẫu tin').fill('789');
  await page.getByRole('button', { name: 'Kiểm tra và dùng mẫu này' }).click();
  await expect(page.getByText('Đang dùng mẫu Mẫu cảm ơn chạy thử, 300 đ một tin')).toBeVisible();
  await page.getByLabel('Số điện thoại nhận tin thử').fill('0912345678');
  await page.getByRole('button', { name: 'Gửi thử' }).click();
  await expect(page.getByText('Zalo đã nhận tin thử')).toBeVisible();
  await page.getByRole('button', { name: 'Bật nhắn tin' }).click();
  await page.locator('dialog[open]').getByRole('button', { name: 'Bật nhắn tin' }).click();
  await expect(page.getByText('Đang bật', { exact: true })).toBeVisible();
  expect(await soiMan(page)).toEqual([]);
  // Tải lại trang: khóa đã lưu không hiện lại ở đâu.
  // Đang bật thì các bước cài gập lại, danh sách tin nằm trên.
  await page.reload();
  const noi = page.getByText('Đã nối, ứng dụng số 123456');
  await expect(page.getByText('Cách nối, mẫu tin, mức mỗi ngày, tắt nhắn tin')).toBeVisible();
  await expect(noi).toBeHidden();
  await page.getByText('Cách nối, mẫu tin, mức mỗi ngày, tắt nhắn tin').click();
  await expect(noi).toBeVisible();
  expect(await page.content()).not.toMatch(/khoa-thu|ma-thu|lam-moi-gia/);

  const khach = { ten: 'Khách thử tin nhắn', sdt: '0987000111' };
  await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ...khach });
  await page.goto('/ban-hang');
  await chonKhach(page, khach.sdt);
  const o = page.getByLabel('Khách đồng ý nhận tin Zalo');
  await expect(o).not.toBeChecked();
  await o.click();
  await expect(page.getByText('Đã ghi khách đồng ý')).toBeVisible();
  await expect(o).toBeChecked();

  await page.goto('/thiet-lap/ban-hang');
  await page.getByLabel(/Mỗi bao nhiêu đồng được 1 điểm/).fill('10000');
  await page.getByRole('button', { name: 'Lưu thiết lập' }).click();
  await expect(page.getByText('Đã lưu thiết lập')).toBeVisible();
  await page.goto('/doi-tac/khach');
  await page.getByPlaceholder('Tìm theo tên, mã, số điện thoại').fill(khach.sdt);
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.locator('tr.bam').first().click();
  await page
    .getByRole('tab', { name: 'Tích điểm' })
    .or(page.getByRole('button', { name: 'Tích điểm' }))
    .first()
    .click();
  await page.getByRole('button', { name: 'Mã QR cho khách tự xem điểm' }).click();
  await page.getByRole('button', { name: 'Hiện mã QR' }).click();
  await expect(page.getByAltText('Mã QR mở trang xem điểm')).toBeVisible();
  const duong = await page.locator('dialog[open] p.nho').innerText();
  expect(duong).toMatch(/\/diem\/[\w-]{32}$/);

  // Điện thoại của khách: máy khác, không đăng nhập.
  const may = await browser.newContext({ viewport: { width: 320, height: 568 } });
  const dt = await may.newPage();
  await dt.goto(duong);
  await expect(dt.getByText(/điểm$/)).toBeVisible();
  expect(await tranNgang(dt)).toBe(false);
  expect(await soiMan(dt)).toEqual([]);
  expect(await dt.content()).not.toContain(khach.sdt);
  // Mở trang này ngay trên máy quầy: phần giữ lại để bán lúc mất mạng vẫn phải là vỏ của app.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.goto(duong);
  await expect(page.getByText(/điểm$/)).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(async () => (await (await caches.match('/'))?.text()) ?? '')).toContain('/assets/');
  await may.close();

  // Đổi số điện thoại: ô đồng ý tự bỏ tích và app nhắc hỏi lại.
  await page.goto('/doi-tac/khach');
  await page.getByPlaceholder('Tìm theo tên, mã, số điện thoại').fill(khach.sdt);
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.locator('tr.bam').first().click();
  await expect(o).toBeChecked();
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await page.locator('dialog[open]').getByLabel('Số điện thoại', { exact: true }).fill('0987000112');
  await page.locator('dialog[open]').getByRole('button', { name: 'Lưu', exact: true }).last().click();
  await expect(page.getByText('hãy hỏi lại khách có nhận tin Zalo không')).toBeVisible();
  // Đang tìm theo số cũ nên khách rời danh sách; tìm bằng số mới.
  await page.getByPlaceholder('Tìm theo tên, mã, số điện thoại').fill('0987000112');
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.locator('tr.bam').first().click();
  await expect(o).not.toBeChecked();
});
