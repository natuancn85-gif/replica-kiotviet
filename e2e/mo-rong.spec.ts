import type { BrowserContext, Page } from '@playwright/test';
import { batIn, chonKhach, daIn, expect, goi, mayMoi, taoHang, test, them, vao } from './giup.ts';

// Lệnh gửi máy chủ đi qua phần chạy nền của app thì thỉnh thoảng lọt khỏi chỗ giả lập mạng của bài thử.
test.use({ serviceWorkers: 'block' });

test('T033 nhập hàng từ Excel: tải mẫu, báo dòng lỗi, ghi khi file đúng, xuất ra', async ({ page }) => {
  await vao(page);
  await page.goto('/hang-hoa');
  await page.getByRole('button', { name: 'Nhập từ Excel' }).click();
  const [mau] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Tải file mẫu' }).click()]);
  expect(mau.suggestedFilename()).toBe('mau-nhap-hang.xlsx');
  await page
    .getByLabel('Chọn file Excel')
    .setInputFiles({ name: 'mau.xlsx', mimeType: '', buffer: await (await import('node:fs/promises')).readFile(await mau.path()) });
  await expect(page.getByText('Sẽ thêm 1 hàng mới')).toBeVisible();
  const { default: ghi } = await import('write-excel-file/node');
  const file = async (dong: (string | number)[][]) => ({
    name: 'hang.xlsx',
    mimeType: '',
    buffer: await ghi([['Tên hàng', 'Giá bán', 'Tồn kho', 'Nhóm hàng'], ...dong].map((r) => r.map((value) => ({ value })))).toBuffer(),
  });
  await page.getByLabel('Chọn file Excel').setInputFiles(
    await file([
      ['Hàng file một', 'mười nghìn', 5, 'Nhóm file'],
      ['Hàng file hai', 20000, 3, 'Nhóm file'],
    ]),
  );
  await expect(page.getByRole('alert')).toContainText('Có 1 dòng lỗi');
  await expect(page.getByText('Ô Giá bán phải là số')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ghi vào danh mục' })).toBeDisabled();
  await page.getByLabel('Chọn file Excel').setInputFiles(
    await file([
      ['Hàng file một', '10.000', 5, 'Nhóm file'],
      ['Hàng file hai', 20000, 3, 'Nhóm file'],
    ]),
  );
  await page.getByRole('button', { name: 'Ghi vào danh mục' }).click();
  await expect(page.getByText('Đã nhập file: thêm 2 hàng')).toBeVisible();
  await page.getByRole('searchbox').first().fill('hang file');
  await expect(page.locator('tr.bam')).toHaveCount(2);
  const [xuat] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xuất file' }).click()]);
  const { readSheet } = await import('read-excel-file/node');
  const dong = await readSheet(await xuat.path());
  expect(dong).toHaveLength(3);
  expect(dong.flat()).toContain('Hàng file hai');
});

test('T034 in tem mã vạch theo số lượng', async ({ page }) => {
  await batIn(page);
  await vao(page);
  await page.goto('/in-tem');
  await page.getByRole('combobox', { name: 'Tìm hàng để in tem' }).fill('gang tay');
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByLabel('Số tem Găng tay cao su').fill('5');
  await page.getByRole('button', { name: 'In 5 tem' }).click();
  await expect.poll(async () => (await daIn(page)).length).toBe(1);
  expect((await daIn(page))[0]!.match(/8930000000154/g)).toHaveLength(5);
});

test('in tem mở từ trang hàng hóa lúc mạng chậm: món thêm trong lúc chờ không bị mất', async ({ page }) => {
  await vao(page);
  let tha = () => {};
  const cho = new Promise<void>((xong) => (tha = xong));
  await page.route(/\/api\/hang-hoa\/tim\?.*q=MON-CHAM/, async (r) => (await cho, r.continue()));
  await taoHang(page, { ten: 'Món mở chậm', ma: 'MON-CHAM' });
  await page.goto('/in-tem?hang=MON-CHAM');
  await page.getByRole('combobox', { name: 'Tìm hàng để in tem' }).fill('gang tay');
  await page.locator('.goi-y [role=option]').first().click();
  await expect(page.getByLabel('Số tem Găng tay cao su')).toBeVisible();
  tha();
  await expect(page.getByLabel('Số tem Món mở chậm')).toBeVisible();
  await expect(page.getByLabel('Số tem Găng tay cao su')).toBeVisible();
});

test('gõ đường dẫn lạ thì báo không có trang, không hiện trang lỗi', async ({ page }) => {
  await vao(page);
  for (const goc of ['phieu/?', 'phieu/?/lap', 'doi-tac/?', 'nhan-vien/?', 'bao-cao/?', 'phan-tich/?', 'thiet-lap/?', '?'])
    for (const la of ['constructor', 'toString', 'khong-co']) {
      await page.goto(`/${goc.replace('?', la)}`);
      await expect(page.locator('main .loi'), `${goc} ${la}`).toHaveText(/^Không có (trang|báo cáo) này\.$/);
    }
});

test('T035 đặt hàng nhận cọc, giao một phần trừ cọc, kết thúc đơn hoàn cọc', async ({ page }) => {
  await vao(page);
  await page.goto('/ban-hang');
  await chonKhach(page, 'khach mau lan');
  await them(page, 'phan kali');
  await page.getByLabel('Số lượng Phân Kali đỏ').fill('10');
  await page.getByRole('button', { name: 'Đặt hàng, nhận cọc' }).click();
  await page.getByLabel('Tiền cọc').fill('100000');
  await page.getByRole('button', { name: 'Lập đơn đặt hàng' }).click();
  await expect(page.getByText(/Đã lập đơn đặt hàng DH\d+, nhận cọc 100\.000 đ/)).toBeVisible();
  await page.goto('/phieu/DH');
  await page.locator('tr.bam').first().click();
  await page.getByRole('link', { name: 'Giao hàng' }).click();
  await expect(page.getByRole('button', { name: /^Giao DH/ })).toBeVisible();
  await page.getByLabel('Số lượng Phân Kali đỏ').fill('4');
  await expect(page.locator('[data-tong]')).toHaveText('60.000');
  await expect(page.getByText('−60.000')).toBeVisible();
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 60\.000 đ/)).toBeVisible();
  await page.goto('/phieu/DH');
  await page.locator('tr.bam').first().click();
  await expect(page.getByText('Đã giao 4')).toBeVisible();
  await page.getByRole('button', { name: 'Kết thúc đơn' }).click();
  await expect(page.getByText('Trả lại khách 40.000 đ tiền cọc')).toBeVisible();
  await page.locator('dialog').getByRole('button', { name: 'Kết thúc đơn' }).click();
  await expect(page.getByText(/Đã kết thúc DH/)).toBeVisible();
});

test('T044 đặt hàng nhà cung cấp rồi nhập hàng về theo đơn', async ({ page }) => {
  await vao(page);
  await page.goto('/phieu/DN/lap');
  await page.getByRole('combobox', { name: /Tìm hàng/ }).fill('ong tuoi');
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByLabel(/^Số lượng Ống tưới/).fill('6');
  await page.getByRole('combobox', { name: /nhà cung cấp/i }).fill('a');
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByRole('button', { name: 'Gửi đơn đặt' }).click();
  await page.locator('dialog').getByRole('button', { name: 'Gửi đơn đặt' }).click();
  await expect(page).toHaveURL(/\/phieu\/DN(\?|$)/);
  await page.goto('/phieu/DN');
  await page.locator('tr.bam').first().click();
  await page.getByRole('link', { name: 'Nhập hàng về' }).click();
  await expect(page.getByRole('heading', { name: /theo đơn DN\d+/ })).toBeVisible();
  await expect(page.getByLabel(/^Số lượng Ống tưới/)).toHaveValue('6');
  await page.getByRole('button', { name: 'Nhập hàng', exact: true }).click();
  await page.locator('dialog').getByRole('button', { name: 'Nhập hàng', exact: true }).click();
  await expect(page).toHaveURL(/\/phieu\/PN(\?|$)/);
  await page.goto('/phieu/DN');
  await expect(page.locator('tr.bam').first()).toContainText('Hoàn thành');
});

// Hai kiểu đứt: máy mất mạng hẳn, và cổng HTTPS còn chạy nhưng app đang tắt nên cổng trả lời 502 thay.
const DUT: Record<string, [(c: BrowserContext) => Promise<unknown>, (c: BrowserContext) => Promise<unknown>]> = {
  'mất mạng': [(c) => c.setOffline(true), (c) => c.setOffline(false)],
  'app đang tắt': [(c) => c.route('**/*', (r) => r.fulfill({ status: 502, headers: { 'x-gia-lap': '1' }, body: '' })), (c) => c.unroute('**/*')],
};
test.describe('mở lại app khi không có máy chủ', () => {
  // Không có mạng mà vẫn mở được trang là nhờ phần chạy nền của app.
  test.use({ serviceWorkers: 'allow' });
  for (const [kieu, [dut, noi]] of Object.entries(DUT))
    test(`T039 ${kieu} vẫn tải lại trang, tìm hàng, bán được; có lại thì tự gửi một lần`, async ({ page, context }) => {
      await vao(page);
      await page.goto('/ban-hang');
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
      await expect
        .poll(() =>
          page.evaluate(async () => (await (await caches.open('sq-du-lieu')).keys()).filter((k) => /ban-luu/.test(decodeURIComponent(k.url))).length),
        )
        .toBeGreaterThan(1);
      await expect.poll(() => page.evaluate(async () => !!(await caches.match('/')))).toBe(true);
      await dut(context);
      await page.reload();
      await them(page, 'hat giong ngo');
      await expect(page.locator('[data-tong]')).toHaveText('42.000');
      await page.keyboard.press('F9');
      await expect(page.getByText(/Đang mất mạng\. Đã giữ hóa đơn 42\.000 đ/)).toBeVisible();
      await expect(page.getByRole('button', { name: /1 chờ gửi/ })).toBeVisible();
      await noi(context);
      await expect(page.getByText(/Đã gửi 1 hóa đơn bán lúc mất mạng: HD\d+/)).toBeVisible({ timeout: 25_000 });
      await expect(page.getByRole('button', { name: /chờ gửi/ })).toHaveCount(0);
      await page.goto('/phieu/HD');
      await page.locator('tr.bam').first().click();
      await expect(page.getByText('Bán lúc mất mạng')).toBeVisible();
    });
});

test('T040 T041 khuyến mại tự giảm ở quầy, voucher, tích điểm rồi đổi điểm', async ({ page }) => {
  await vao(page);
  await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ten: 'Khách góp điểm riêng' });
  await taoHang(page, { ten: 'Bình tưới riêng', gia_ban: 385_000 });
  await page.goto('/thiet-lap/ban-hang');
  await page.getByLabel(/Mỗi bao nhiêu đồng được 1 điểm/).fill('10000');
  await page.getByRole('button', { name: 'Lưu thiết lập', exact: true }).click();
  await expect(page.getByText(/Đã lưu/)).toBeVisible();
  await page.goto('/khuyen-mai');
  await page.getByRole('button', { name: 'Thêm chương trình' }).click();
  await page.getByRole('textbox', { name: /^Tên chương trình/ }).fill('Giảm bình tưới');
  await page.getByLabel('Áp dụng cho').selectOption('hang');
  await page.getByRole('combobox', { name: 'Tìm hàng' }).fill('binh tuoi rieng');
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByLabel('Giảm (%)').fill('10');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Giảm bình tưới' }).getByText('Đang chạy')).toBeVisible();
  await page.goto('/voucher');
  await page.getByRole('button', { name: 'Tạo voucher' }).click();
  await page.getByLabel('Số lượng mã').fill('1');
  await page.getByLabel('Giảm bao nhiêu tiền').fill('6500');
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Tạo và tải danh sách mã' }).click()]);
  const ma = await page.locator('tbody tr').filter({ hasText: '6.500' }).locator('td b').first().innerText();
  await page.goto('/ban-hang');
  await chonKhach(page, 'góp điểm riêng');
  await them(page, 'binh tuoi rieng');
  await expect(page.locator('[data-tong]')).toHaveText('346.500');
  await page.getByRole('button', { name: 'Nhập mã' }).click();
  await page.getByLabel('Mã voucher').fill(ma);
  await page.getByRole('button', { name: 'Dùng mã này' }).click();
  await expect(page.locator('[data-tong]')).toHaveText('340.000');
  const khach = await page.locator('.tra-tien b').first().innerText();
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 340\.000 đ/)).toBeVisible();
  await page.goto('/voucher');
  await expect(page.getByText('Đã dùng', { exact: true }).last()).toBeVisible();
  await page.goto('/doi-tac/khach');
  await page.getByRole('searchbox').fill(khach);
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.locator('tr.bam').first().click();
  await page.getByRole('tab', { name: 'Tích điểm' }).click();
  await expect(page.getByText('Đang có 34 điểm')).toBeVisible();
  await page.getByRole('button', { name: 'Đổi, cộng, trừ điểm' }).click();
  await page.getByLabel('Số điểm').fill('30');
  await page.getByLabel('Lý do').fill('đổi găng tay');
  await page.locator('dialog').getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByText('Đã ghi điểm')).toBeVisible();
});

test('T043 chấm công, đặt mức lương, ứng tiền, chốt rồi trả lương vào sổ quỹ', async ({ page }) => {
  await vao(page);
  const nguoi = 'Nhân viên chấm công';
  const { chi_nhanh } = await goi(page, 'get', '/api/toi');
  await goi(page, 'post', '/api/nhan-vien', { ten: nguoi, chi_nhanh_id: chi_nhanh[0].id });
  // Đủ tiền trong quỹ để ứng và trả, không gặp câu hỏi quỹ âm.
  const von = {
    khoa_lap: crypto.randomUUID(),
    chieu: 'thu',
    so_tien: 1_000_000,
    phuong_thuc: 'tien_mat',
    dien_giai: 'Vốn trả lương',
    hach_toan: false,
  };
  await goi(page, 'post', '/api/so-quy', von);
  await page.goto('/nhan-vien/ho-so');
  await page.locator('tbody tr').filter({ hasText: nguoi }).getByRole('button', { name: 'Mức lương' }).click();
  await page.getByLabel('Cách tính lương chính').selectOption('cong');
  await page.getByLabel('Tiền lương một công').fill('300000');
  await page.locator('dialog').getByRole('button', { name: 'Lưu mức lương' }).click();
  await expect(page.getByText('Đã lưu mức lương')).toBeVisible();
  await page.goto('/nhan-vien/cham-cong');
  const cong = page.locator('.cham tbody tr').filter({ hasText: nguoi });
  await cong.getByRole('button', { name: /ngày 1, nghỉ/ }).click();
  await expect(cong.locator('td').nth(1)).toHaveText('1');
  await expect(page.getByText('Đã lưu', { exact: true })).toBeVisible();
  await page.goto('/nhan-vien/luong');
  const dong = page.locator('tbody tr').filter({ hasText: nguoi });
  await expect(dong.locator('td').nth(2)).toHaveText('300.000');
  await dong.getByRole('button', { name: 'Ứng tiền' }).click();
  await page.getByLabel('Số tiền ứng').fill('100000');
  await page.locator('dialog').getByRole('button', { name: 'Ứng tiền' }).click();
  await expect(dong.locator('td').nth(8)).toHaveText('100.000');
  await dong.getByRole('button', { name: 'Chốt' }).click();
  await page.getByLabel('Thưởng thêm').fill('50000');
  await page.locator('dialog').getByRole('button', { name: 'Chốt lương' }).click();
  await dong.getByRole('button', { name: 'Trả lương' }).click();
  await page.locator('dialog').getByRole('button', { name: 'Trả lương' }).click();
  await expect(dong.getByText('Đã trả')).toBeVisible();
  await page.goto('/so-quy');
  await expect(page.getByText(`Trả lương ${nguoi}`).first()).toBeVisible();
});

test('đông nhân viên thì lịch làm, bảng công, bảng lương có ô tìm; Chọn hết chỉ lấy người đang hiện', async ({ page }) => {
  await vao(page);
  const { chi_nhanh } = await goi(page, 'get', '/api/toi');
  for (let i = 1; i <= 12; i++) await goi(page, 'post', '/api/nhan-vien', { ten: `Tổ ${i % 2 ? 'Sửa' : 'Rửa'} ${i}`, chi_nhanh_id: chi_nhanh[0].id });
  await goi(page, 'post', '/api/ca-truc', {
    ten: 'Ca tìm người',
    bat_dau: '07:00',
    ket_thuc: '17:00',
    cong: 1,
    moi_chi_nhanh: true,
    hoat_dong: true,
  });
  const o = page.getByRole('searchbox', { name: 'Tìm nhân viên' });
  for (const [trang, dong] of [
    ['/nhan-vien/cham-cong', '.cham tbody tr'],
    ['/nhan-vien/luong', 'tbody tr:not(.tong)'],
    ['/nhan-vien/lich', '.lich tbody tr'],
  ] as const) {
    await page.goto(trang);
    await o.fill('to sua');
    await expect(page.locator(dong)).toHaveCount(6);
    await o.fill('khong co ai');
    await expect(page.getByText('Không có nhân viên nào khớp')).toBeVisible();
  }
  await o.fill('');
  await page.getByRole('button', { name: 'Xếp lịch' }).click();
  const hop = page.locator('dialog');
  await hop.getByRole('searchbox', { name: 'Tìm nhân viên' }).fill('to rua');
  await hop.getByRole('button', { name: 'Chọn hết' }).click();
  await expect(hop.getByText('Đã chọn 6 người')).toBeVisible();
  await hop.getByRole('button', { name: 'Xếp lịch' }).click();
  await expect(page.getByText('Đã xếp 6 buổi')).toBeVisible();
});

test('T045 tạo mẫu in A4 có chữ ký, in hóa đơn theo mẫu mới', async ({ page }) => {
  await batIn(page);
  await vao(page);
  await page.goto('/thiet-lap');
  await page.getByRole('navigation', { name: 'Các mục' }).getByRole('link', { name: 'Mẫu in' }).click();
  await page.getByRole('button', { name: 'Thêm mẫu in' }).click();
  await page.getByLabel('Tên mẫu').fill('Hóa đơn giao xa');
  await page.getByLabel('Khổ giấy').selectOption('A4');
  await page.getByLabel('Tiêu đề phiếu').fill('PHIẾU GIAO HÀNG');
  await page.getByLabel('Dòng chữ cuối phiếu').fill('<b>Đổi trả trong 3 ngày</b>');
  await page.getByLabel('Chỗ ký tên').check();
  await page.getByLabel('Số tiền bằng chữ').check();
  await page.locator('dialog').getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByText('Đã lưu mẫu in')).toBeVisible();
  await page.goto('/phieu/HD');
  await page.locator('tr.bam').first().click();
  await page.getByRole('button', { name: 'In', exact: true }).click();
  await expect.poll(async () => (await daIn(page)).length).toBe(1);
  const [ban] = await daIn(page);
  expect(ban).toContain('PHIẾU GIAO HÀNG');
  expect(ban).toContain('Bằng chữ:');
  expect(ban).toContain('Ký, ghi rõ họ tên');
  expect(ban).toContain('<b>Đổi trả trong 3 ngày</b>');
});

test('T037 báo cáo cuối ngày đông khách: hiện trước 100 phiếu, bấm thì ra đủ, in thì luôn đủ', async ({ page }) => {
  await vao(page);
  let n = 1000;
  await page.route(/\/api\/bao-cao\/cuoi-ngay/, async (r) => {
    const tra = await r.fetch();
    const d = await tra.json();
    d.phieu = Array.from({ length: n }, (_, i) => ({
      id: crypto.randomUUID(),
      loai: 'HD',
      ma: `HDDONG${i}`,
      thoi_gian: new Date().toISOString(),
      trang_thai: 'hoan_thanh',
      tong: 1000,
      da_tra: 1000,
      doi_tac: null,
    }));
    await r.fulfill({ response: tra, json: d });
  });
  const dong = page.locator('tbody tr').filter({ hasText: 'HDDONG' });
  await page.goto('/bao-cao/cuoi-ngay');
  await expect(dong).toHaveCount(100);
  await page.getByRole('button', { name: 'Hiện thêm 900 dòng' }).click();
  await expect(dong).toHaveCount(1000);
  await expect(page.getByText('Chỉ liệt kê 1.000 dòng đầu')).toBeVisible();
  n = 130;
  await page.reload();
  await expect(dong).toHaveCount(100);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(dong).toHaveCount(130);
  await expect(page.getByText('Chỉ liệt kê')).toHaveCount(0);
});

test('T043 thêm nhân viên khi đang ở chi nhánh thứ hai thì hồ sơ nằm ở chi nhánh đó', async ({ page }) => {
  await vao(page);
  // Dùng chi nhánh mẫu có sẵn: thêm chi nhánh thứ ba thì phiếu chuyển hàng không còn tự điền nơi nhận, làm sai bài ở tệp khác.
  const id = ((await goi(page, 'get', '/api/chi-nhanh')) as { id: string }[])[1]!.id;
  await page.evaluate((cn) => localStorage.setItem('sq.chi_nhanh', cn), id);
  await page.goto('/nhan-vien/ho-so');
  await page.getByRole('button', { name: 'Thêm nhân viên' }).click();
  await expect(page.locator('dialog').getByLabel('Chi nhánh trả lương')).toHaveValue(id);
  await page.getByLabel('Tên nhân viên').fill('Người ở kho hai');
  await page.locator('dialog').getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.locator('tbody tr').filter({ hasText: 'Người ở kho hai' })).toBeVisible();
});

test('hai người cùng mở trang Cách bán hàng: người lưu sau không đè ô của người lưu trước', async ({ page }) => {
  await vao(page);
  await page.goto('/thiet-lap/ban-hang');
  const nhac = page.getByLabel('Báo trước khi lô hàng hết hạn mấy ngày');
  await expect(nhac).toBeVisible();
  // Người khác vừa đổi hai ô trong lúc trang này đang mở.
  const { thiet_lap: cu } = await (await page.request.get('/api/toi', { headers: { 'x-ung-dung': '1' } })).json();
  await goi(page, 'put', '/api/thiet-lap', { han_tra_ngay: 17 });
  await nhac.fill('45');
  await page.getByRole('button', { name: 'Lưu thiết lập', exact: true }).click();
  await expect(page.getByText('Đã lưu thiết lập')).toBeVisible();
  await expect(page.getByLabel(/Nhận trả hàng trong bao nhiêu ngày/)).toHaveValue('17');
  const { thiet_lap: moi } = await (await page.request.get('/api/toi', { headers: { 'x-ung-dung': '1' } })).json();
  expect([moi.han_tra_ngay, moi.nhac_han_ngay]).toEqual([17, 45]);
  await goi(page, 'put', '/api/thiet-lap', { han_tra_ngay: cu.han_tra_ngay, nhac_han_ngay: cu.nhac_han_ngay });
});

test('ra vào quầy liên tục không tải lại cả danh mục, tải lại trang thì có', async ({ page }) => {
  await vao(page);
  let lan = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/api/ban-luu/hang')) lan++;
  });
  const oTim = page.getByRole('combobox', { name: /^Tìm hàng/ });
  const vaoQuay = () => page.getByRole('link', { name: 'Bán hàng', exact: true }).first().click();
  await vaoQuay();
  await expect.poll(() => lan).toBe(1);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  await vaoQuay();
  await expect(oTim).toBeVisible();
  await page.waitForTimeout(800);
  expect(lan).toBe(1);
  // Bản lưu trên máy đã mất (bị đăng xuất từ xa, trình duyệt dọn): phải nạp lại ngay, nếu không thì mất mạng là không bán được.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  await page.evaluate(() => caches.delete('sq-du-lieu'));
  await vaoQuay();
  await expect.poll(() => lan).toBe(2);
  await page.reload();
  await expect.poll(() => lan).toBe(3);
});

test('một màn bị lỗi: menu vẫn dùng được, sang màn khác là chạy tiếp, lỗi được gửi về máy chủ', async ({ browser, baseURL }) => {
  // Trang riêng, vì khung thử coi mọi lỗi trong console là hỏng, mà bài này cố ý làm lỗi.
  const page = await (await browser.newContext({ baseURL, locale: 'vi-VN', extraHTTPHeaders: { 'x-forwarded-for': mayMoi() } })).newPage();
  await vao(page);
  // Máy chủ trả dữ liệu hỏng cho riêng danh sách khách.
  await page.route('**/api/doi-tac?*', (r) => r.fulfill({ json: { dong: [null], tong_so: 1, tong: {} } }));
  const bao = page.waitForRequest((r) => r.url().endsWith('/api/loi-man'));
  await page.goto('/doi-tac/khach');
  await expect(page.getByRole('heading', { name: 'Trang này vừa gặp lỗi' })).toBeVisible();
  const than = (await bao).postDataJSON();
  expect(than.man).toBe('/doi-tac/khach');
  expect(than.loi).not.toBe('');
  await page.unroute('**/api/doi-tac?*');
  await page.getByRole('button', { name: 'Sổ quỹ', exact: true }).click();
  await page.getByRole('link', { name: 'Sổ quỹ', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sổ quỹ' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trang này vừa gặp lỗi' })).toHaveCount(0);
  await page.context().close();
});

test('mạng đứt giữa lúc nhận trả lời: đọc thì tự gọi lại, ghi thì báo lỗi và bấm lại không ghi hai lần', async ({ page }) => {
  await vao(page);
  // Mã 200 nhưng thân bị cắt cụt, một lần cho mỗi đường.
  const cat = async (duong: string, method: string) => {
    let con = 1;
    await page.route(duong, async (r) => {
      if (r.request().method() !== method || con-- <= 0) return r.fallback();
      const that = await r.fetch();
      const chu = await that.text();
      return r.fulfill({ status: that.status(), contentType: 'application/json', body: chu.slice(0, chu.length >> 1) });
    });
  };
  await cat('**/api/doi-tac?*', 'GET');
  await page.goto('/doi-tac/khach');
  await expect(page.getByRole('button', { name: 'Thêm khách hàng' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trang này vừa gặp lỗi' })).toHaveCount(0);
  await expect(page.locator('tbody tr').first()).toBeVisible();

  await cat('**/api/doi-tac', 'POST');
  await page.getByRole('button', { name: 'Thêm khách hàng' }).click();
  const hop = page.locator('dialog[open]');
  await hop.getByLabel('Tên', { exact: true }).fill('Khách mạng chập chờn');
  await hop.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText(/Không kết nối được máy chủ/).first()).toBeVisible();
  await hop.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(hop).toHaveCount(0);
  const { dong } = await goi(page, 'get', `/api/doi-tac?loai=khach&q=${encodeURIComponent('Khách mạng chập chờn')}`);
  expect(dong).toHaveLength(1);
});

const danhMucDaLuu = (page: Page) =>
  page.evaluate(async () => {
    const co = (await (await caches.open('sq-du-lieu')).keys()).map((k) => decodeURIComponent(k.url));
    return ['hang', 'gia', 'khach'].every((x) => co.some((u) => u.endsWith(`/api/ban-luu/${x}`)));
  });

test('nhiều bảng giá vẫn chỉ tải danh mục một lần; mất mạng thì bán đúng giá của bảng đang chọn', async ({ page, context }) => {
  await vao(page);
  await taoHang(page, { ten: 'Hàng có giá riêng', gia_ban: 50_000 });
  await taoHang(page, { ten: 'Hàng theo giá chung', gia_ban: 7_000 });
  const [h] = await goi(page, 'get', `/api/hang-hoa/tim?q=${encodeURIComponent('Hàng có giá riêng')}`);
  for (const [ten, gia] of [
    ['Giá đại lý xa', 41_000],
    ['Giá thợ quen', 43_500],
  ]) {
    const { id } = await goi(page, 'post', '/api/bang-gia', { ten });
    await goi(page, 'put', `/api/bang-gia/${id}/gia`, { don_vi_id: h.don_vi_id, gia });
  }
  const tai: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/ban-luu/')) tai.push(new URL(r.url()).pathname + new URL(r.url()).search);
  });
  await page.goto('/ban-hang');
  await expect.poll(() => danhMucDaLuu(page)).toBe(true);
  expect(tai.sort()).toEqual(['/api/ban-luu/gia', '/api/ban-luu/hang', '/api/ban-luu/khach']);
  await context.setOffline(true);
  await page.getByRole('combobox', { name: 'Bảng giá' }).selectOption({ label: 'Giá thợ quen' });
  await them(page, 'Hàng có giá riêng');
  await them(page, 'Hàng theo giá chung');
  await expect(page.locator('[data-tong]')).toHaveText('50.500');
  await page.getByRole('combobox', { name: 'Bảng giá' }).selectOption({ label: 'Giá đại lý xa' });
  await expect(page.locator('[data-tong]')).toHaveText('48.000');
  // Chưa có bản lưu giá riêng thì không lặng lẽ bán theo giá chung: đổi bảng giá bị báo, tổng giữ nguyên.
  await page.evaluate(async () => {
    const kho = await caches.open('sq-du-lieu');
    for (const k of await kho.keys()) if (decodeURIComponent(k.url).endsWith('/api/ban-luu/gia')) await kho.delete(k);
  });
  await page.getByRole('combobox', { name: 'Bảng giá' }).selectOption({ label: 'Giá thợ quen' });
  await expect(page.getByText(/Không kết nối được máy chủ|mất mạng/i).first()).toBeVisible();
  await expect(page.locator('[data-tong]')).toHaveText('48.000');
  await context.setOffline(false);
});

test('mạng chớp một cái lúc đang tìm hàng: giá lấy lại từ máy chủ, không lấy bản lưu đã cũ', async ({ page }) => {
  await vao(page);
  await taoHang(page, { ten: 'Hàng đổi giá sỉ', gia_ban: 69_500 });
  const [h] = await goi(page, 'get', `/api/hang-hoa/tim?q=${encodeURIComponent('Hàng đổi giá sỉ')}`);
  const { id } = await goi(page, 'post', '/api/bang-gia', { ten: 'Giá sỉ mạng chớp' });
  await page.goto('/ban-hang');
  // Quầy đã giữ bản lưu của danh mục và các bảng giá, trong đó còn giá cũ.
  await expect.poll(() => danhMucDaLuu(page)).toBe(true);
  await goi(page, 'put', `/api/bang-gia/${id}/gia`, { don_vi_id: h.don_vi_id, gia: 66_000 });
  let dut = 0;
  await page.route('**/api/hang-hoa/tim?*', (r) => (dut++ ? r.fallback() : r.abort('internetdisconnected')));
  await page.getByRole('combobox', { name: 'Bảng giá' }).selectOption({ label: 'Giá sỉ mạng chớp' });
  await them(page, 'Hàng đổi giá sỉ');
  await expect(page.locator('[data-tong]')).toHaveText('66.000');
  expect(dut).toBeGreaterThan(1);

  // Đổi về giá chung rồi quay lại đúng lúc mạng chớp: hàng trong giỏ cũng phải theo giá mới.
  await page.getByRole('combobox', { name: 'Bảng giá' }).selectOption({ label: 'Giá chung' });
  await expect(page.locator('[data-tong]')).toHaveText('69.500');
  let lan = 0;
  await page.route('**/api/hang-hoa/don-vi', (r) => (lan++ < 2 ? r.abort('internetdisconnected') : r.fallback()));
  await page.getByRole('combobox', { name: 'Bảng giá' }).selectOption({ label: 'Giá sỉ mạng chớp' });
  await expect(page.locator('[data-tong]')).toHaveText('66.000');
});

test('mở quầy ở hai thẻ thì mỗi thẻ một giỏ riêng, đóng thẻ còn dở thì giỏ không mất', async ({ page }) => {
  await vao(page);
  const ma = `HT${Date.now()}`;
  await taoHang(page, { ma: `${ma}A`, ten: `Khách một ${ma}`, gia_ban: 10_000 });
  await taoHang(page, { ma: `${ma}B`, ten: `Khách hai ${ma}`, gia_ban: 20_000 });
  const them = async (p: Page, m: string) => {
    await p.getByRole('combobox', { name: /^Tìm hàng/ }).fill(m);
    await p.locator('.goi-y [role=option]').first().click();
  };
  const ban = async (p: Page) => {
    // Con trỏ vào ô tìm là lúc quầy bắt đầu nhận phím tắt; bài thử bấm nhanh hơn người, vài phần nghìn giây sau khi giỏ hiện.
    await expect(p.getByRole('combobox', { name: /^Tìm hàng/ })).toBeFocused();
    await p.keyboard.press('F9');
    await expect(p.getByText(/Đã bán HD\d+/).first()).toBeVisible();
  };
  await page.goto('/ban-hang');
  await them(page, `${ma}A`);
  await expect(page.locator('.dong')).toHaveCount(1);

  const hai = await page.context().newPage();
  await hai.goto('/ban-hang');
  await expect(hai.getByText('Giỏ hàng trống')).toBeVisible();
  await them(hai, `${ma}B`);
  await expect(hai.locator('[data-tong]')).toHaveText('20.000');
  // Tải lại từng thẻ vẫn về đúng giỏ của thẻ đó.
  await page.reload();
  await expect(page.locator('[data-tong]')).toHaveText('10.000');
  await hai.reload();
  await expect(hai.locator('[data-tong]')).toHaveText('20.000');
  await ban(hai);
  await ban(page);
  for (const [m, tong] of [
    [`${ma}A`, 10_000],
    [`${ma}B`, 20_000],
  ] as const) {
    const r = await goi<{ dong: { tong: number }[] }>(page, 'get', `/api/chung-tu?loai=HD&q=${m}`);
    expect(r.dong.map((x) => Number(x.tong))).toEqual([tong]);
  }

  // Thẻ hai đóng lúc giỏ còn hàng: thẻ một mở lại quầy thì nhận giỏ đó.
  await them(hai, `${ma}B`);
  await expect(hai.locator('[data-tong]')).toHaveText('20.000');
  await hai.close();
  await page.reload();
  await expect(page.locator('[data-tong]')).toHaveText('20.000');
  await page.getByRole('button', { name: `Xóa Khách hai ${ma}` }).click();
});

test('mở lại trình duyệt: hai thẻ quầy lên lệch nhau vẫn về đúng giỏ của mình; nhiều thẻ mở cùng lúc thì giỏ bỏ lại chỉ về một thẻ', async ({
  page,
}) => {
  await vao(page);
  const ma = `HL${Date.now()}`;
  await taoHang(page, { ma: `${ma}A`, ten: `Khách một ${ma}`, gia_ban: 10_000 });
  await taoHang(page, { ma: `${ma}B`, ten: `Khách hai ${ma}`, gia_ban: 20_000 });
  const hai = await page.context().newPage();
  for (const [p, m, tong] of [
    [page, `${ma}A`, '10.000'],
    [hai, `${ma}B`, '20.000'],
  ] as const) {
    await p.goto('/ban-hang');
    await p.getByRole('combobox', { name: /^Tìm hàng/ }).fill(m);
    await p.locator('.goi-y [role=option]').first().click();
    await expect(p.locator('[data-tong]')).toHaveText(tong);
  }
  // Cả hai thẻ tắt rồi lên lại, thẻ hai chậm hơn: thẻ một không được lấy mất giỏ của thẻ hai.
  await page.goto('about:blank');
  await hai.goto('about:blank');
  await page.goto('/ban-hang');
  await hai.goto('/ban-hang');
  await expect(page.locator('[data-tong]')).toHaveText('10.000');
  await expect(hai.locator('[data-tong]')).toHaveText('20.000');
  await expect(page.locator('.dong')).toHaveCount(1);

  // Cả hai đóng hẳn khi giỏ còn hàng, rồi tám thẻ mới cùng mở: mỗi giỏ về đúng một thẻ.
  const ctx = page.context();
  const tam = await Promise.all(Array.from({ length: 8 }, () => ctx.newPage()));
  await hai.close();
  await page.goto('about:blank');
  await Promise.all(tam.map((p) => p.goto('/ban-hang')));
  for (const p of tam) await expect(p.getByRole('combobox', { name: /^Tìm hàng/ })).toBeVisible({ timeout: 15_000 });
  const gio = await tam[0]!.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('sq.nhap.'))
      .flatMap((k) => JSON.parse(localStorage.getItem(k) ?? '[]') as { khoa_lap?: string; dong?: unknown[] }[])
      .filter((h) => h.dong?.length)
      .map((h) => JSON.stringify(h.dong)),
  );
  expect(gio.filter((g) => g.includes(ma)).length).toBe(2);
  expect(new Set(gio).size).toBe(gio.length);
});
