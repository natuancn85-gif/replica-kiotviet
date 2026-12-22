import { batIn, expect, goi, test, them, vao } from './giup.ts';

test('T002 T003 T007 T009 bán hàng, khách đưa dư, in hóa đơn, tồn kho giảm', async ({ page }) => {
  await batIn(page);
  await vao(page);
  await page.goto('/ban-hang');
  await them(page, 'phan ure');
  await page.getByLabel('Số lượng Phân Urê 46%').fill('3');
  await expect(page.locator('[data-tong]')).toHaveText('37.500');
  await page.getByLabel('In sau khi bán (F2)').check();
  await page.keyboard.press('F8');
  await page.getByLabel('Khách đưa', { exact: true }).fill('50000');
  await expect(page.locator('[data-thua]')).toHaveText('12.500');
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 37\.500 đ\. Tiền thừa 12\.500 đ/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).daIn.length)).toBe(1);
  const in1 = await page.evaluate(() => (window as any).daIn[0] as string);
  expect(in1).toContain('Phân Urê 46%');
  expect(in1).toContain('37.500');
  expect(in1).toContain('Tiền thừa');
  await expect(page.getByText('Giỏ hàng trống')).toBeVisible();
});

test('T002 quét mã vạch: gõ rồi Enter ngay, quét hai lần thì cộng số lượng', async ({ page }) => {
  await vao(page);
  await page.goto('/ban-hang');
  const o = page.getByRole('combobox', { name: /^Tìm hàng/ });
  await o.pressSequentially('8930000000154');
  await o.press('Enter');
  await expect(page.getByLabel('Số lượng Găng tay cao su')).toHaveValue('1');
  await o.pressSequentially('8930000000154');
  await o.press('Enter');
  await expect(page.getByLabel('Số lượng Găng tay cao su')).toHaveValue('2');
  await o.pressSequentially('99990000');
  await o.press('Enter');
  await expect(page.getByText('Không thấy hàng "99990000"')).toBeVisible();
  // Gõ nhanh rồi Enter mà khớp nhiều hàng thì hiện danh sách để chọn, không tự thêm bừa.
  await o.pressSequentially('hat giong');
  await o.press('Enter');
  await expect(page.locator('.goi-y [role=option]').nth(1)).toBeVisible();
  await expect(page.locator('.dong')).toHaveCount(1);
});

test('T003 T004 T006 T008 giảm giá, đổi đơn vị, nhiều tab, F5 không mất hóa đơn', async ({ page }) => {
  await vao(page);
  await page.goto('/ban-hang');
  await them(page, 'npk');
  await page.getByLabel('Đơn vị của Phân NPK 16-16-8').selectOption({ label: 'Bao 50kg' });
  await expect(page.locator('[data-tong]')).toHaveText('780.000');
  await page.keyboard.press('F6');
  await page.getByRole('button', { name: 'Phần trăm' }).click();
  await page.getByLabel('Giảm (%)').fill('10');
  await page.getByRole('button', { name: 'Áp dụng' }).click();
  await expect(page.locator('[data-tong]')).toHaveText('702.000');
  await page.keyboard.press('F1');
  await expect(page.getByRole('button', { name: 'Hóa đơn 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await page.getByRole('button', { name: 'Hóa đơn 1', exact: true }).click();
  await expect(page.locator('[data-tong]')).toHaveText('702.000');
});

test('T005 T007 T010 T020 T021 bán nợ cho khách mới, trả một phần hàng, thu nợ', async ({ page }) => {
  await vao(page);
  await page.goto('/ban-hang');
  await them(page, 'cuoc can go');
  await page.getByLabel('Khách đưa', { exact: true }).fill('0');
  await page.keyboard.press('F9');
  await expect(page.getByText('Khách lẻ phải trả đủ tiền')).toBeVisible();
  await page.getByRole('combobox', { name: /^Khách lẻ/ }).fill('Khách e2e');
  await page.getByRole('button', { name: /Thêm mới "Khách e2e"/ }).click();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bỏ chọn khách' })).toBeVisible();
  await page.getByLabel('Số lượng Cuốc cán gỗ').fill('2');
  await page.keyboard.press('F9');
  const tin = page.getByText(/Đã bán HD\d+, 190\.000 đ\. Còn nợ 190\.000 đ/);
  await expect(tin).toBeVisible();
  const ma = (await tin.innerText()).match(/HD\d+/)![0];
  await page.goto('/phieu/HD');
  await page.getByRole('searchbox', { name: /Tìm mã phiếu/ }).fill(ma);
  await page.getByRole('button', { name: 'Trả hàng', exact: true }).click();
  await page.getByLabel('Số lượng trả Cuốc cán gỗ').fill('1');
  await page.getByRole('button', { name: 'Nhận trả hàng' }).click();
  await expect(page.getByText(/Đã lập phiếu TH\d+/)).toBeVisible();
  await page.goto('/doi-tac/khach');
  await page.getByRole('searchbox').fill('khach e2e');
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.getByRole('gridcell', { name: 'Khách e2e' }).click();
  await page.getByRole('button', { name: 'Thu nợ' }).click();
  await expect(page.getByLabel('Số tiền thu')).toHaveValue('95.000');
  await page.getByRole('button', { name: 'Thu tiền' }).click();
  await expect(page.getByText('Đã ghi thanh toán')).toBeVisible();
  await page.getByRole('tab', { name: 'Nợ cần thu' }).click();
  await expect(page.locator('.chi-tiet tbody tr')).toHaveCount(3);
});

test('T011 sửa hóa đơn đã bán thay hóa đơn cũ, rồi hủy', async ({ page }) => {
  await vao(page);
  await page.goto('/ban-hang');
  await them(page, 'ong tuoi');
  await page.keyboard.press('F9');
  const tin = page.getByText(/Đã bán HD\d+/);
  const ma = (await tin.innerText()).match(/HD\d+/)![0];
  await page.goto('/phieu/HD');
  await page.getByRole('searchbox', { name: /Tìm mã phiếu/ }).fill(ma);
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await page.getByRole('button', { name: 'Mở để sửa' }).click();
  await page.getByLabel('Số lượng Ống tưới 20m').fill('2');
  await page.getByRole('button', { name: '330.000' }).click();
  await page.keyboard.press('F9');
  await expect(page.getByText(`Đã bán ${ma}.01, 330.000 đ`)).toBeVisible();
  await page.goto('/phieu/HD');
  await page.getByRole('searchbox', { name: /Tìm mã phiếu/ }).fill(`${ma}.01`);
  await page.getByRole('button', { name: 'Hủy phiếu' }).click();
  await page.getByLabel('Lý do').fill('khách đổi ý');
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy phiếu' }).click();
  await expect(page.getByText(`Đã hủy ${ma}.01`)).toBeVisible();
  await expect(page.locator('tr.bam').getByText('Đã hủy')).toBeVisible();
});

test('T012 T013 T014 thêm hàng có đơn vị quy đổi, bán theo bao, xem thẻ kho', async ({ page }) => {
  await vao(page);
  await page.goto('/hang-hoa');
  await page.getByRole('button', { name: 'Thêm hàng' }).click();
  await page.getByLabel('Tên hàng').fill('Cám e2e');
  await page.getByLabel('Đơn vị cơ bản').fill('kg');
  await page.getByLabel('Giá bán').fill('10000');
  await page.getByLabel('Tồn kho ban đầu').fill('100');
  await page.getByRole('button', { name: 'Thêm đơn vị' }).click();
  await page.getByLabel('Tên đơn vị').fill('Bao');
  await page.getByLabel('Bằng mấy kg').fill('25');
  await page.getByLabel('Giá bán').last().fill('240000');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('Đã thêm Cám e2e')).toBeVisible();
  await page.goto('/ban-hang');
  await page.getByRole('combobox', { name: /^Tìm hàng/ }).fill('cam e2e');
  await page.getByRole('option', { name: /Bao/ }).click();
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 240\.000/)).toBeVisible();
  await page.goto('/hang-hoa');
  await page.getByRole('searchbox').fill('cam e2e');
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.getByRole('gridcell', { name: 'Cám e2e' }).click();
  await page.getByRole('tab', { name: 'Thẻ kho' }).click();
  await expect(page.locator('.chi-tiet tbody tr').first()).toContainText('-25');
  await expect(page.locator('.chi-tiet tbody tr').first()).toContainText('75');
});

test('T015 T022 nhập hàng: lưu tạm, mở lại, hoàn thành, nợ nhà cung cấp', async ({ page }) => {
  await vao(page);
  await goi(page, 'post', '/api/doi-tac', { loai: 'ncc', ten: 'Kho vật tư e2e' });
  await page.goto('/phieu/PN/lap');
  await them(page, 'bình phun');
  await page.getByLabel('Số lượng Bình phun thuốc 16 lít').fill('4');
  await page.getByLabel('Giá nhập Bình phun thuốc 16 lít').fill('300000');
  await page.getByRole('combobox', { name: 'Tìm nhà cung cấp' }).fill('vật tư e2e');
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByRole('button', { name: 'Lưu tạm' }).click();
  await expect(page.getByText(/Đã lưu tạm PN\d+/)).toBeVisible();
  await page.getByRole('gridcell', { name: 'Phiếu tạm' }).first().click();
  await page.getByRole('link', { name: 'Mở phiếu để làm tiếp' }).click();
  await page.getByLabel('Trả ngay').fill('200000');
  await page.getByRole('button', { name: 'Nhập hàng', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Nhập hàng' }).click();
  await expect(page.getByText(/Đã hoàn thành PN\d+/)).toBeVisible();
  await page.goto('/doi-tac/nha-cung-cap');
  await expect(page.getByRole('row', { name: /Kho vật tư e2e/ })).toContainText('1.000.000');
});

test('T017 T018 T029 kiểm kho và chuyển hàng giữa hai chi nhánh', async ({ page }) => {
  await vao(page);
  await page.goto('/phieu/KK/lap');
  await them(page, 'cà chua');
  await page.getByLabel('Số lượng Hạt giống cà chua').fill('6');
  await expect(page.getByText('-2', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cân bằng kho' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cân bằng kho' }).click();
  await expect(page.getByText(/Đã hoàn thành KK\d+/)).toBeVisible();
  await page.goto('/phieu/CH/lap');
  await them(page, 'cà chua');
  await page.getByLabel('Số lượng Hạt giống cà chua').fill('4');
  await page.getByLabel('Chuyển đến chi nhánh').selectOption({ label: 'Chi nhánh Ngoại thành' });
  await page.getByRole('button', { name: 'Chuyển hàng', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Chuyển hàng' }).click();
  await expect(page.getByText(/Đã hoàn thành CH\d+/)).toBeVisible();
  await Promise.all([page.waitForEvent('load'), page.getByLabel('Chi nhánh đang làm').selectOption({ label: 'Chi nhánh Ngoại thành' })]);
  await page.goto('/phieu/CH?tt=dang_chuyen');
  await page.getByRole('gridcell', { name: 'Đang chuyển' }).first().click();
  await page.getByRole('button', { name: 'Nhận hàng' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Nhận hàng' }).click();
  await expect(page.getByText(/Đã nhận CH\d+/)).toBeVisible();
  await page.goto('/hang-hoa');
  await page.getByRole('searchbox').fill('ca chua');
  await expect(page.getByRole('row', { name: /Hạt giống cà chua/ })).toContainText('4');
});

test('T023 T024 T026 T037 phiếu chi vào sổ quỹ và báo cáo cuối ngày', async ({ page }) => {
  await vao(page);
  await page.goto('/so-quy');
  await page.getByRole('button', { name: 'Phiếu chi' }).click();
  await page.getByLabel('Số tiền').fill('123000');
  await page.getByLabel('Nội dung').fill('Tiền điện e2e');
  await page.getByRole('button', { name: 'Lưu phiếu' }).click();
  await expect(page.getByRole('row', { name: /Tiền điện e2e/ })).toContainText('123.000');
  await page.goto('/bao-cao/cuoi-ngay');
  await expect(page.getByText('Thu chi khác')).toBeVisible();
  await page.goto('/bao-cao/tai-chinh');
  await expect(page.getByRole('row', { name: /Trừ chi phí trong sổ quỹ/ })).toContainText('-123.000');
});

test('T001 T031 thu ngân không thấy phần không được phép', async ({ page }) => {
  await vao(page, 'thungan');
  await expect(page.getByRole('button', { name: 'Mua hàng' })).toHaveCount(0);
  await expect(page.getByText('Lợi nhuận gộp')).toHaveCount(0);
  await page.goto('/thiet-lap');
  await expect(page.getByText('Bạn không có quyền xem trang này')).toBeVisible();
});

const TRANG = [
  '/lo',
  '/giao-hang',
  '/doi-tac/giao-hang',
  '/bao-hanh',
  '/bao-hanh/sua-chua',
  '/nhom-khach',
  '/phan-tich/kinh-doanh',
  '/phan-tich/hang-hoa',
  '/phan-tich/khach-hang',
  '/phieu/SX',
  '/phieu/SX/lap',
  '/nhan-vien/ho-so',
  '/nhan-vien/lich',
  '/nhan-vien/ca',
  '/nhan-vien/hoa-hong',
  '/thiet-lap/tinh-nang',
  '/thiet-lap/chi-nhanh',
  '/thiet-lap/khoa-so',
  '/thiet-lap/nguoi-dung',
  '/thiet-lap/vai-tro',
  '/thiet-lap/nhat-ky',
  '/thiet-lap/ban-hang',
  '/thiet-lap/tai-khoan',
  '/thiet-lap/cham-cong',
  '/in-tem',
  '/khuyen-mai',
  '/voucher',
  '/nhan-vien/cham-cong',
  '/nhan-vien/luong',
  '/phieu/DH',
  '/phieu/DN',
  '/phieu/DN/lap',
  '/',
  '/hang-hoa',
  '/bang-gia',
  '/phieu/HD',
  '/phieu/TH',
  '/phieu/PN',
  '/phieu/PN/lap',
  '/phieu/KK/lap',
  '/doi-tac/khach',
  '/doi-tac/nha-cung-cap',
  '/so-quy',
  '/bao-cao/cuoi-ngay',
  '/bao-cao/ban-hang',
  '/bao-cao/kho',
  '/bao-cao/cong-no',
  '/bao-cao/tai-chinh',
  '/thiet-lap',
  '/thiet-lap/nguoi-dung',
  '/thiet-lap/vai-tro',
  '/thiet-lap/chi-nhanh',
  '/thiet-lap/nhat-ky',
  '/ban-hang',
];
for (const rong of [1440, 390]) {
  test(`T025 T027 T028 T030 mọi trang mở được, không tràn ngang ở ${rong}px`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: rong, height: rong === 390 ? 844 : 900 });
    await vao(page);
    const tran: string[] = [];
    for (const t of TRANG) {
      await page.goto(t);
      await page.waitForLoadState('networkidle');
      if (t === '/ban-hang') {
        await them(page, 'phan ure');
        await them(page, 'găng tay');
        await page.waitForTimeout(400);
      }
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) tran.push(t);
      if (await page.locator('.loi').count()) tran.push(`${t} có lỗi: ${await page.locator('.loi').first().innerText()}`);
      if (process.env.ANH)
        await page.screenshot({
          path: `${process.env.ANH}/${rong}-${t === '/' ? 'tong-quan' : t.slice(1).replaceAll('/', '-')}.png`,
          fullPage: rong === 390 && t !== '/ban-hang',
        });
    }
    expect(tran).toEqual([]);
  });
}
