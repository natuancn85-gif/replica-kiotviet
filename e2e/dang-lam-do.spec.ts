// Việc đang làm dở: bấm nhầm một cái, hay có người khác vừa sửa cùng chỗ, thì không được mất.
import type { Page } from '@playwright/test';
import { batIn, daIn, expect, goi, taoHang, test, them, vao } from './giup.ts';

// Lệnh gửi máy chủ đi qua phần chạy nền của app thì thỉnh thoảng lọt khỏi chỗ giả lập mạng của bài thử.
test.use({ serviceWorkers: 'block' });

const rieng = (ten: string) => `${ten} ${crypto.randomUUID().slice(0, 6)}`;
const hop = (page: Page) => page.locator('dialog[open]');
const chiNhanh = (page: Page) => page.getByLabel('Chi nhánh đang làm');
/** Bán một hóa đơn lúc quầy không gửi được lên máy chủ: hóa đơn nằm lại trên máy. */
async function banChuaGui(page: Page) {
  const ten = rieng('Món chờ gửi');
  await taoHang(page, { ten, gia_ban: 30_000 });
  await page.route('**/api/ban-hang', (r) => r.abort('internetdisconnected'));
  await page.goto('/ban-hang');
  await them(page, ten);
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đang mất mạng\. Đã giữ hóa đơn 30\.000 đ/)).toBeVisible();
}

test.beforeEach(async ({ page }) => vao(page));

test('lập phiếu dở mà bấm sang trang khác hoặc đổi chi nhánh: hỏi trước, bấm Quay lại thì phiếu còn nguyên', async ({ page }) => {
  const trinhDuyetHoi: string[] = [];
  page.on('dialog', (d) => (trinhDuyetHoi.push(d.type()), d.accept()));
  const ten = rieng('Món đang đếm');
  await taoHang(page, { ten });
  await page.goto('/phieu/XH/lap');
  const di = {
    'đường dẫn trong trang': () => page.getByRole('link', { name: 'Quay lại danh sách' }).click(),
    'nút Bán hàng': () => page.getByRole('link', { name: 'Bán hàng', exact: true }).click(),
    'ô chi nhánh': () => chiNhanh(page).selectOption({ label: 'Chi nhánh Ngoại thành' }),
  };
  await them(page, ten);
  for (const [cach, bam] of Object.entries(di)) {
    await bam();
    await expect(hop(page), cach).toContainText('Phiếu này chưa được ghi');
    await hop(page).getByRole('button', { name: 'Quay lại' }).click();
    await expect(hop(page)).toHaveCount(0);
    await expect(page.locator('tbody').getByText(ten)).toBeVisible();
    await expect(chiNhanh(page).locator('option:checked')).toHaveText('Chi nhánh Trung tâm');
    expect(new URL(page.url()).pathname).toBe('/phieu/XH/lap');
  }
  // Đã đồng ý bỏ thì đi luôn, trình duyệt không hỏi thêm lần nữa.
  await di['ô chi nhánh']();
  await hop(page).getByRole('button', { name: 'Rời trang, không lưu' }).click();
  await expect(chiNhanh(page).locator('option:checked')).toHaveText('Chi nhánh Ngoại thành');
  expect(trinhDuyetHoi).toEqual([]);
});

test('phiếu tạm mở ra chưa sửa gì thì rời đi không hỏi, sửa rồi mới hỏi', async ({ page }) => {
  const ten = rieng('Món phiếu tạm');
  await taoHang(page, { ten });
  await page.goto('/phieu/XH/lap');
  await them(page, ten);
  await page.getByRole('combobox', { name: 'Lý do xuất' }).fill('Hỏng');
  await page.getByRole('button', { name: 'Lưu tạm' }).click();
  const cau = page.getByText(/Đã lưu tạm XH\d+/);
  await expect(cau).toBeVisible();
  const ma = /XH\d+/.exec(await cau.innerText())![0];
  const moLai = async () => {
    await page.goto('/phieu/XH');
    await page.locator('tr.bam').filter({ hasText: ma }).first().click();
    await page.getByRole('link', { name: 'Mở phiếu để làm tiếp' }).click();
    await expect(page.locator('tbody').getByText(ten)).toBeVisible();
  };
  const veDanhSach = page.getByRole('link', { name: 'Quay lại danh sách' });
  await moLai();
  await veDanhSach.click();
  await expect(page).toHaveURL(/\/phieu\/XH$/);
  await moLai();
  await page.getByLabel(`Số lượng ${ten}`).fill('3');
  await veDanhSach.click();
  await expect(hop(page)).toContainText('Phiếu này chưa được ghi');
});

test('còn hóa đơn bán lúc mất mạng nằm trên máy thì chưa cho đăng xuất ở trang quản lý; gửi xong thì đăng xuất được', async ({ page }) => {
  await banChuaGui(page);
  await page.getByRole('button', { name: 'Mở menu' }).click();
  await page.getByRole('link', { name: 'Trang quản lý' }).click();
  await page.getByRole('button', { name: /^Tài khoản / }).click();
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page.getByText('Còn 1 hóa đơn bán lúc mất mạng chưa gửi lên máy chủ')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  await page.unroute('**/api/ban-hang');
  await page.getByRole('link', { name: 'Bán hàng', exact: true }).click();
  await expect(page.getByText(/Đã gửi 1 hóa đơn bán lúc mất mạng: HD\d+/)).toBeVisible();
  await page.getByRole('button', { name: 'Mở menu' }).click();
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page).toHaveURL(/dang-nhap/);
});

test('hóa đơn chờ gửi của chi nhánh khác: đứng ở chi nhánh nào cũng thấy nhắc, sang đúng chi nhánh đã bán thì máy tự gửi', async ({ page }) => {
  await banChuaGui(page);
  const cn = page.getByLabel('Chi nhánh', { exact: true });
  await cn.selectOption({ label: 'Chi nhánh Ngoại thành' });
  await page.getByRole('button', { name: '1 chờ gửi ở chi nhánh khác' }).click();
  await expect(cn.locator('option:checked')).toHaveText('Chi nhánh Ngoại thành');
  await expect(hop(page).getByRole('alert')).toContainText('Còn 1 hóa đơn bán ở Chi nhánh Trung tâm chưa gửi');
  await page.keyboard.press('Escape');
  await page.unroute('**/api/ban-hang');
  await cn.selectOption({ label: 'Chi nhánh Trung tâm' });
  await expect(page.getByText(/Đã gửi 1 hóa đơn bán lúc mất mạng: HD\d+/)).toBeVisible();
  await expect(page.getByRole('button', { name: /chờ gửi/ })).toHaveCount(0);
});

test('kết ca khi máy còn hóa đơn chưa gửi: hộp Ca làm việc nhắc trước, vì tiền phải có đang thiếu hóa đơn đó', async ({ page }) => {
  await goi(page, 'post', '/api/ca', { tien_dau_ca: 0 });
  try {
    await banChuaGui(page);
    await page.getByRole('button', { name: 'Mở menu' }).click();
    await page.getByRole('button', { name: 'Ca làm việc' }).click();
    await expect(hop(page).getByRole('alert')).toContainText('Máy này còn 1 hóa đơn bán lúc mất mạng chưa gửi lên');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /1 chờ gửi/ }).click();
    const guiNgay = hop(page).getByRole('button', { name: 'Gửi ngay' });
    await expect(guiNgay).toBeVisible();
    await page.unroute('**/api/ban-hang');
    // Thấy có mạng là máy tự gửi, có khi trước cả lúc bấm. Ai gửi cũng được, miễn là gửi xong.
    await guiNgay.click({ timeout: 2_000 }).catch(() => {});
    await expect(hop(page)).toContainText('Không có hóa đơn nào chờ gửi');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Mở menu' }).click();
    await page.getByRole('button', { name: 'Ca làm việc' }).click();
    await expect(hop(page)).toContainText('30.000');
    await expect(hop(page).getByRole('alert')).toHaveCount(0);
  } finally {
    await goi(page, 'post', '/api/ca/ket', { tien_dem: 30_000, ly_do: 'Bài thử' });
  }
});

test('hai người cùng mở một món hoặc một khách để sửa: người lưu sau không đè ô người trước vừa đổi', async ({ page }) => {
  const ten = rieng('Món hai người sửa');
  const h = await taoHang(page, { ten, gia_ban: 100_000 });
  await page.goto('/hang-hoa');
  await page.getByRole('searchbox').first().fill(ten);
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.locator('tr.bam').click();
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await expect(hop(page).getByLabel('Tên hàng')).toHaveValue(ten);
  const hang = { ten, don_vi: 'cái', thuong_hieu: '', vi_tri: '', ma_vach: '', ton_min: 0, ton_max: 0, ton_dau: 0, gia_von_dau: 0 };
  await goi(page, 'put', `/api/hang-hoa/${h.id}`, { ...hang, gia_ban: 120_000 });
  await hop(page).getByLabel('Tên hàng').fill(`${ten} loại mới`);
  await hop(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('Đã lưu', { exact: true })).toBeVisible();
  const nay = await goi(page, 'get', `/api/hang-hoa/${h.id}`);
  expect([nay.ten, nay.gia_ban]).toEqual([`${ten} loại mới`, 120_000]);

  const khach = { loai: 'khach', ten: rieng('Khách hai người sửa'), dia_chi: 'Số 1', no_toi_da: 1_000_000 };
  const k = await goi(page, 'post', '/api/doi-tac', khach);
  await page.goto('/doi-tac/khach');
  await page.getByRole('searchbox').first().fill(khach.ten);
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.getByRole('gridcell', { name: khach.ten }).click();
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await goi(page, 'put', `/api/doi-tac/${k.id}`, { ...khach, no_toi_da: 5_000_000 });
  await hop(page).getByLabel('Địa chỉ', { exact: true }).fill('Số 2');
  await hop(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(hop(page)).toHaveCount(0);
  const { doi_tac } = await goi(page, 'get', `/api/doi-tac/${k.id}/so-no`);
  expect([doi_tac.dia_chi, doi_tac.no_toi_da]).toEqual(['Số 2', 5_000_000]);
});

test('in lại hóa đơn cũ khi khách đã trả hết: giấy ghi rõ đó là số nợ lúc mua', async ({ page }) => {
  await batIn(page);
  const h = await taoHang(page, { ten: rieng('Món mua nợ'), gia_ban: 100_000 });
  const don_vi_id = (await goi(page, 'get', `/api/hang-hoa/${h.id}`)).don_vi_id;
  const k = await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ten: rieng('Khách mua nợ') });
  const hd = await goi(page, 'post', '/api/ban-hang', {
    khoa_lap: crypto.randomUUID(),
    khach_id: k.id,
    dong: [{ don_vi_id, so_luong: 1, don_gia: 100_000 }],
  });
  const inLai = async () => {
    await page.goto(`/phieu/HD?q=${hd.ma}`);
    await page.locator('tr.bam').filter({ hasText: hd.ma }).first().click();
    await page.getByRole('button', { name: 'In', exact: true }).click();
    await expect.poll(async () => (await daIn(page)).length).toBe(1);
    return (await daIn(page))[0]!;
  };
  expect(await inLai()).toMatch(/Còn nợ\s+100\.000/);
  await goi(page, 'post', `/api/doi-tac/${k.id}/thanh-toan`, { khoa_lap: crypto.randomUUID(), so_tien: 100_000, phuong_thuc: 'tien_mat' });
  expect(await inLai()).toMatch(/Còn nợ lúc mua\s+100\.000/);
});
