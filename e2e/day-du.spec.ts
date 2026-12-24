// Các tính năng thêm ở lượt rà toàn bộ: mỗi bài đi hết một việc như người bán hàng làm.
import type { Page } from '@playwright/test';
import { batIn, chonKhach, daIn, expect, goi, test, them, vao } from './giup.ts';

// Lệnh gửi máy chủ đi qua phần chạy nền của app thì thỉnh thoảng lọt khỏi chỗ giả lập mạng của bài thử.
test.use({ serviceWorkers: 'block' });

const tim = async (page: Page, ten: string) => {
  await page.getByRole('combobox', { name: /Tìm hàng/ }).fill(ten);
  await page.locator('.goi-y [role=option]').first().click();
};
const dong1 = (page: Page) => page.locator('tr.bam').first();
const hop = (page: Page) => page.locator('dialog[open]');
const ton = async (page: Page, ma: string) => {
  const [r] = await page.evaluate((m) => fetch(`/api/hang-hoa/tim?q=${m}`).then((x) => x.json()), ma);
  return Number(r.ton);
};

test('T062 T063 T067 nhập hàng theo lô và serial, quét serial để bán, tra bảo hành, nhận sửa rồi thu tiền', async ({ page }) => {
  await vao(page);
  await page.goto('/phieu/PN/lap');
  await tim(page, 'may phun thuoc');
  await page.getByRole('button', { name: 'Serial của Máy phun thuốc 20 lít' }).click();
  await page.getByLabel('Quét hoặc gõ serial').fill('SN2001 SN2002 SN2001');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Bỏ qua 1 serial đã có')).toBeVisible();
  await page.getByRole('button', { name: 'Xong, tổng 2 cái' }).click();
  await expect(page.getByLabel('Số lượng Máy phun thuốc 20 lít')).toHaveValue('2');
  await tim(page, 'thuoc tru benh theo lo');
  await page.getByRole('button', { name: 'Lô của Thuốc trừ bệnh theo lô 500ml' }).click();
  await page.getByLabel('Số lô 1').fill('L2701');
  await page.getByLabel('Hạn dùng lô 1').fill('2028-01-31');
  await page.getByLabel('Số lượng lô 1').fill('12');
  await page.getByRole('button', { name: 'Xong, tổng 12 chai' }).click();
  await page.getByRole('combobox', { name: /nhà cung cấp/i }).fill('a');
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByRole('button', { name: 'Nhập hàng', exact: true }).click();
  await hop(page).getByRole('button', { name: 'Nhập hàng', exact: true }).click();
  await expect(page).toHaveURL(/\/phieu\/PN(\?|$)/);
  await page.goto('/lo');
  await expect(page.getByText('L2701')).toBeVisible();

  await page.goto('/ban-hang');
  await chonKhach(page, 'a');
  await them(page, 'SN2001');
  await expect(page.getByRole('button', { name: 'Serial của Máy phun thuốc 20 lít' })).toHaveText('SN2001');
  await page.getByRole('button', { name: 'Thêm Máy phun thuốc 20 lít' }).click();
  await page.keyboard.press('F9');
  await expect(page.getByText('cần chọn đủ 2 serial, mới chọn 1')).toBeVisible();
  await page.getByRole('button', { name: 'Serial của Máy phun thuốc 20 lít' }).click();
  await page.getByLabel('Chọn SN2002').check();
  await hop(page).getByRole('button', { name: /^Xong/ }).click();
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 4\.700\.000 đ/)).toBeVisible();

  await page.goto('/bao-hanh');
  await page.getByRole('searchbox').fill('SN2002');
  await expect(page.locator('tbody tr').filter({ hasText: 'SN2002' })).toHaveCount(1);
  await expect(page.locator('tbody tr').first()).toContainText('Còn 36');
  await page.locator('tbody tr').first().getByRole('button', { name: 'Nhận sửa' }).click();
  await page.getByLabel('Khách báo lỗi gì').fill('Không lên nguồn');
  await page.getByLabel('Tiền sửa thu khách').fill('80000');
  await page.getByRole('button', { name: 'Lưu phiếu' }).click();
  await expect(page).toHaveURL(/sua-chua/);
  // Ô tìm nằm ngoài Bộ lọc, màn hẹp cũng thấy.
  await page.getByRole('searchbox').fill('không có phiếu này');
  await expect(page.getByText('Chưa có phiếu sửa chữa nào')).toBeVisible();
  await page.getByRole('searchbox').fill('SN2002');
  await dong1(page).click();
  await page.getByRole('button', { name: 'Sửa xong' }).click();
  await expect(page.getByText('Sửa xong, chờ lấy').last()).toBeVisible();
  await dong1(page)
    .click()
    .catch(() => undefined);
  if (!(await page.getByRole('button', { name: /Trả khách, thu/ }).isVisible())) await dong1(page).click();
  await page.getByRole('button', { name: /Trả khách, thu 80\.000/ }).click();
  await page.getByRole('button', { name: 'Thu 80.000 đ và trả hàng' }).click();
  await page.goto('/so-quy');
  await expect(page.getByRole('gridcell', { name: 'Tiền sửa chữa', exact: true }).first()).toBeVisible();
});

test('T046 T064 tạo combo, bán combo trừ kho từng hàng; sản xuất trừ nguyên liệu', async ({ page }) => {
  await vao(page);
  await page.goto('/hang-hoa');
  await page.getByRole('button', { name: 'Thêm hàng' }).click();
  await page.getByLabel(/^Tên hàng/).fill('Bộ quà tết');
  await page.getByText('Thêm thông tin').click();
  await hop(page).getByLabel(/^Loại/).selectOption('combo');
  await hop(page).getByLabel('Giá bán').first().fill('100000');
  for (const q of ['gang tay', 'phan kali']) {
    await hop(page).getByRole('combobox', { name: 'Tìm hàng để thêm vào' }).fill(q);
    await hop(page).locator('.goi-y [role=option]').first().click();
  }
  await page.getByLabel(/^Số lượng Găng tay/).fill('2');
  await hop(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(hop(page)).toHaveCount(0);
  const [g, k] = [await ton(page, 'gang tay'), await ton(page, 'phan kali')];
  await page.goto('/ban-hang');
  await them(page, 'bo qua tet');
  await page.getByLabel('Số lượng Bộ quà tết').fill('3');
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 300\.000 đ/)).toBeVisible();
  expect([await ton(page, 'gang tay'), await ton(page, 'phan kali')]).toEqual([g - 6, k - 3]);

  const [tr, u] = [await ton(page, 'TRON01'), await ton(page, 'phan ure')];
  await page.goto('/phieu/SX/lap');
  await tim(page, 'phan tron san');
  await page.getByLabel('Số lượng Phân trộn sẵn').fill('10');
  await expect(page.getByRole('heading', { name: 'Nguyên liệu sẽ trừ' })).toBeVisible();
  await page.getByRole('button', { name: 'Sản xuất', exact: true }).last().click();
  await hop(page).getByRole('button', { name: 'Sản xuất', exact: true }).click();
  await expect(page).toHaveURL(/\/phieu\/SX(\?|$)/);
  expect(await ton(page, 'TRON01')).toBe(tr + 10);
  expect(await ton(page, 'phan ure')).toBeLessThan(u);
});

test('T065 đổi hàng một bước: trả món cũ, lấy món mới, thu phần chênh', async ({ page }) => {
  await batIn(page);
  await vao(page);
  await page.goto('/ban-hang');
  await them(page, 'gang tay');
  await page.getByLabel(/^Số lượng Găng tay/).fill('3');
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 54\.000 đ/)).toBeVisible();
  await page.goto('/phieu/HD');
  await dong1(page).click();
  await page.getByRole('link', { name: 'Đổi hàng' }).click();
  await expect(page.getByRole('heading', { name: /Khách trả lại, theo HD/ })).toBeVisible();
  await them(page, 'hat giong ngo');
  await page.keyboard.press('F9');
  await expect(page.getByText('Chưa gõ số lượng hàng khách trả lại')).toBeVisible();
  await page.getByLabel(/^Trả lại Găng tay/).fill('1');
  await expect(page.getByText('Khách trả thêm')).toBeVisible();
  await expect(page.locator('[data-chenh]')).toHaveText('24.000');
  await page.getByRole('button', { name: 'Đổi hàng (F9)' }).click();
  await expect(page.getByText(/Đã đổi hàng: nhận lại TH\d+, bán HD\d+\. Khách trả thêm 24\.000 đ/)).toBeVisible();
  await expect.poll(async () => (await daIn(page)).length).toBeGreaterThanOrEqual(2);
  await page.goto('/phieu/HD');
  await dong1(page).click();
  await expect(page.getByText('Đổi hàng cùng')).toBeVisible();
});

test('T066 giao tận nơi cho khách lẻ, chưa chọn khách vẫn mở được', async ({ page }) => {
  await vao(page);
  await page.goto('/ban-hang');
  await them(page, 'gang tay');
  await page.getByRole('button', { name: 'Giao hàng tận nơi' }).click();
  await expect(page.getByRole('button', { name: 'Dùng thông tin này' })).toBeDisabled();
  await page.getByLabel('Người nhận', { exact: true }).fill('Khách mẫu');
  await page.getByLabel('Địa chỉ giao').fill('Thôn Mẫu, xã Mẫu');
  await page.getByRole('button', { name: 'Dùng thông tin này' }).click();
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+/)).toBeVisible();
  await page.goto('/giao-hang');
  await expect(dong1(page)).toContainText('Khách mẫu');
});

test('T066 bán giao tận nơi có thu hộ, giao xong thì bên giao nợ tiền, rồi quyết toán', async ({ page }) => {
  await vao(page);
  await page.goto('/ban-hang');
  await chonKhach(page, 'b');
  await them(page, 'hat giong ngo');
  await page.getByRole('button', { name: 'Giao hàng tận nơi' }).click();
  await page.getByLabel('Địa chỉ giao').fill('Thôn Mẫu, xã Mẫu');
  await page.getByLabel('Bên giao hàng').selectOption({ label: 'Xe ôm mẫu' });
  await page.getByLabel('Phí cửa hàng trả bên giao').fill('15000');
  await page.getByLabel(/Nhờ bên giao thu hộ/).check();
  await page.getByRole('button', { name: 'Dùng thông tin này' }).click();
  await expect(page.locator('[data-thua]')).toHaveText('42.000');
  await page.keyboard.press('F9');
  await expect(page.getByText(/Bên giao thu hộ 42\.000 đ/)).toBeVisible();
  await page.goto('/giao-hang');
  await dong1(page).click();
  await page.getByRole('button', { name: 'Đã giao xong' }).click();
  await hop(page).getByRole('button', { name: 'Đã giao xong' }).click();
  await expect(page.getByText(/: đã giao/)).toBeVisible();
  await page.goto('/doi-tac/giao-hang');
  // Tìm đúng bên giao của bài này: các kịch bản khác cũng thêm bên giao vào cùng cửa hàng.
  const ben = page.locator('tr.bam', { hasText: 'Xe ôm mẫu' });
  await expect(ben).toContainText('-27.000');
  await ben.click();
  await page.getByRole('button', { name: 'Quyết toán' }).click();
  await expect(page.getByText('đang giữ 27.000 đ tiền thu hộ')).toBeVisible();
  await hop(page).getByRole('button', { name: 'Nhận tiền' }).click();
  await expect(page.getByText('Đã ghi quyết toán')).toBeVisible();
  await expect(ben).not.toContainText('27.000');
});

test('T068 T069 T070 T071 mã QR chuyển khoản, nhóm khách giảm giá, coupon, trả bằng điểm', async ({ page }) => {
  test.setTimeout(60_000);
  await batIn(page);
  await vao(page);
  await page.goto('/thiet-lap/ban-hang');
  await page.getByLabel(/Mỗi bao nhiêu đồng được 1 điểm/).fill('1000');
  await page.getByLabel(/Một điểm trả được bao nhiêu đồng/).fill('100');
  await page.getByRole('button', { name: 'Lưu thiết lập', exact: true }).click();
  await expect(page.getByText(/Đã lưu/)).toBeVisible();
  await page.goto('/nhom-khach');
  await page.getByRole('button', { name: 'Thêm nhóm' }).click();
  await page.getByLabel(/^Tên nhóm/).fill('Đại lý');
  await page.getByLabel('Giảm giá (%)').fill('10');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('Đã lưu nhóm khách')).toBeVisible();
  await page.goto('/voucher');
  await page.getByRole('button', { name: 'Tạo voucher' }).click();
  await page.getByLabel('Kiểu mã').selectOption({ index: 1 });
  await page.getByLabel(/^Mã, chữ không dấu/).fill('tet2027');
  await page.getByLabel('Giảm theo').selectOption('phan_tram');
  await page.getByLabel(/^Giảm bao nhiêu phần trăm/).fill('5');
  await page.getByRole('button', { name: 'Tạo mã' }).click();
  await expect(page.getByText('Đã tạo mã TET2027')).toBeVisible();
  await page.goto('/thiet-lap/tai-khoan');
  await page.getByRole('button', { name: 'Thêm tài khoản' }).click();
  await page.getByLabel('Tên hiển thị').fill('VCB chạy thử');
  await page
    .getByLabel(/^Ngân hàng/)
    .last()
    .selectOption({ label: 'Vietcombank' });
  await page.getByLabel(/^Số tài khoản/).fill('0123456789');
  await hop(page)
    .getByRole('button', { name: /Lưu|Thêm/ })
    .click();
  await expect(page.getByText('0123456789')).toBeVisible();

  await page.goto('/ban-hang');
  await page.getByRole('combobox', { name: /^Khách lẻ/ }).fill('Khách nhóm');
  await page.getByRole('button', { name: /Thêm mới/ }).click();
  await page.getByLabel('Nhóm', { exact: true }).fill('Đại lý');
  await hop(page).getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByRole('button', { name: 'Bỏ chọn khách' })).toBeVisible();
  await them(page, 'hat giong ngo');
  await page.getByLabel(/^Số lượng Hạt giống ngô/).fill('10');
  await expect(page.locator('[data-tong]')).toHaveText('378.000');
  await page.getByRole('button', { name: 'Nhập mã' }).click();
  await page.getByLabel('Mã voucher').fill('tet2027');
  await page.getByRole('button', { name: 'Dùng mã này' }).click();
  await expect(page.locator('[data-tong]')).toHaveText('357.000');
  await page.getByRole('button', { name: 'Chuyển khoản' }).click();
  await page.getByRole('button', { name: 'Hiện mã QR 357.000 đ' }).click();
  await expect(page.getByAltText(/Mã QR chuyển 357\.000 đồng vào tài khoản 0123456789/)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 357\.000 đ/)).toBeVisible();

  await chonKhach(page, 'khach nhom');
  await them(page, 'gang tay');
  await page.getByLabel('Điểm dùng để trả').fill('50');
  await expect(page.locator('[data-tong]')).toHaveText('11.200');
  await page.getByLabel(/^Khách đưa/).fill('0');
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 11\.200 đ/)).toBeVisible();
  await expect.poll(async () => (await daIn(page)).at(-1) ?? '').toContain('Quét mã để chuyển 11.200 đ');
});

test('T051 T052 T053 T055 vai trò riêng, khóa sổ, tắt tính năng thì ẩn menu, lịch sử thao tác', async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000);
  await vao(page);
  await page.goto('/thiet-lap/vai-tro');
  await page.getByRole('button', { name: 'Thêm vai trò' }).click();
  await page.getByLabel(/^Tên vai trò/).fill('Phụ kho');
  await page.getByLabel(/^Lấy sẵn quyền từ/).selectOption('');
  await hop(page)
    .getByRole('button', { name: /Lưu|Thêm/ })
    .click();
  await expect(page.locator('tbody b', { hasText: 'Phụ kho' })).toBeVisible();
  await page.getByLabel('Phụ kho: Xem danh sách hàng').check();
  // Chưa lưu mà bấm sang mục khác thì hỏi, quay lại thì dấu vừa đánh còn nguyên.
  await page.getByRole('link', { name: 'Chi nhánh', exact: true }).click();
  await expect(hop(page).getByText(/chưa được lưu/)).toBeVisible();
  await hop(page).getByRole('button', { name: 'Quay lại' }).click();
  await expect(page.getByLabel('Phụ kho: Xem danh sách hàng')).toBeChecked();
  await page.getByRole('button', { name: 'Lưu quyền' }).click();
  await expect(page.getByText(/Đã lưu quyền/)).toBeVisible();
  await page.goto('/thiet-lap/nguoi-dung');
  await page.getByRole('button', { name: 'Thêm người dùng' }).click();
  await page
    .getByLabel(/^Tên người dùng|^Họ tên|^Tên hiển thị|^Tên \*?$|^Tên$/)
    .first()
    .fill('Người phụ kho');
  await page.getByLabel(/^Tên đăng nhập/).fill('phukho');
  await page.getByLabel(/^Mật khẩu/).fill('chaythu123');
  await page.getByLabel('Vai trò chung').selectOption({ label: 'Phụ kho' });
  const gio = page.getByLabel('Chỉ cho vào phần mềm trong khung giờ đặt trước');
  await gio.check();
  await page.getByLabel('Thứ hai từ').fill('05:30');
  await page.getByLabel('Thứ hai đến').fill('23:00');
  await page.getByRole('button', { name: 'Áp dụng giờ này cho mọi ngày có đánh dấu' }).click();
  await expect(page.getByLabel('Thứ bảy từ')).toHaveValue('05:30');
  await expect(page.getByLabel('Thứ bảy đến')).toHaveValue('23:00');
  await expect(page.getByLabel('Chủ nhật từ')).toHaveCount(0);
  await gio.uncheck();
  await hop(page).getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByRole('cell', { name: 'phukho', exact: true })).toBeVisible();
  const p2 = await (await browser.newContext({ baseURL })).newPage();
  await vao(p2, 'phukho');
  await expect(p2.getByRole('link', { name: 'Bán hàng', exact: true })).toHaveCount(0);
  await p2.getByRole('button', { name: 'Hàng hóa' }).click();
  await expect(p2.getByRole('link', { name: 'Danh sách hàng' })).toBeVisible();
  await expect(p2.getByRole('link', { name: 'Kiểm kho' })).toHaveCount(0);
  await p2.context().close();

  await page.goto('/thiet-lap/khoa-so');
  const nay = await page.evaluate(() => new Date(Date.now() - 17 * 3600_000).toISOString().slice(0, 10));
  await page.locator('tbody tr').first().locator('input[type=date]').fill(nay);
  await page.locator('tbody tr').first().getByRole('button', { name: /Khóa/ }).click();
  await expect(page.getByText(/Đã khóa sổ/)).toBeVisible();
  await page.goto('/thiet-lap/tinh-nang');
  await page.getByLabel(/^Giao hàng/).uncheck();
  await page.getByRole('button', { name: 'Lưu thiết lập' }).click();
  await expect(page.getByText(/Đã lưu/)).toBeVisible();
  await page.goto('/thiet-lap/nhat-ky');
  await expect(page.getByText(/Đã khóa sổ|Khóa sổ/).last()).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'Đơn hàng' }).click();
  await expect(page.getByRole('link', { name: 'Trả hàng' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Giao hàng', exact: true })).toHaveCount(0);
  // Trả lại như cũ để bài khác không bị khóa sổ hay thiếu tính năng.
  const { thiet_lap, chi_nhanh } = await goi(page, 'get', '/api/toi');
  await goi(page, 'put', '/api/thiet-lap', { ...thiet_lap, dung_giao_hang: true });
  for (const c of chi_nhanh) await goi(page, 'put', `/api/chi-nhanh/${c.id}/khoa-so`, { den_ngay: null });
});

test('mạng chậm: form Sửa hàng đợi đủ dữ liệu mới cho nhập, nên không mất phần vừa nhập', async ({ page }) => {
  await vao(page);
  await page.goto('/hang-hoa');
  await page.getByRole('searchbox').first().fill('gang tay');
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await dong1(page).click();
  await expect(page.locator('td.chi-tiet').getByRole('button', { name: 'Sửa', exact: true })).toBeVisible();
  let tha = () => {};
  const cho = new Promise<void>((xong) => (tha = xong));
  await page.route(/\/api\/hang-hoa\/[0-9a-f-]{36}$/, async (r) => (await cho, r.continue()));
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await expect(hop(page)).toBeVisible();
  await expect(hop(page).getByText('Đang tải')).toBeVisible();
  await expect(hop(page).locator('input, select, textarea')).toHaveCount(0);
  tha();
  await expect(hop(page).getByLabel('Tên hàng')).toHaveValue(/Găng tay/);
  await expect(hop(page).getByLabel('Tên hàng')).toBeFocused();
});

test('T056 thêm ảnh hàng, ảnh hiện ở danh sách và lưới bán', async ({ page }) => {
  await vao(page);
  await page.goto('/hang-hoa');
  await page.getByRole('searchbox').first().fill('gang tay');
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await dong1(page).click();
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  const anh = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.getByLabel('Chọn ảnh hàng').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: anh });
  await expect(hop(page).getByRole('img', { name: /Ảnh Găng tay/ })).toBeVisible();
  await hop(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(hop(page)).toHaveCount(0);
  await expect
    .poll(() =>
      page
        .locator('tr.bam img')
        .first()
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.goto('/ban-hang');
  await page.getByRole('button', { name: 'Lưới hàng' }).click();
  await expect.poll(() => page.locator('.o-hang img').count()).toBeGreaterThan(0);
});
