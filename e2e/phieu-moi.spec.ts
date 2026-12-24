import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ghi from 'write-excel-file/node';
import { expect, goi, taoHang, test, them, vao } from './giup.ts';

test('kiểm kho từ Excel: dòng đúng vào phiếu, dòng lạ báo rõ, lọc hàng lệch', async ({ page }) => {
  const tep = join(mkdtempSync(join(tmpdir(), 'kiem-kho-')), 'kiem.xlsx');
  await ghi([
    [{ value: 'Mã vạch' }, { value: 'Số đếm' }],
    [{ value: '2990000000017' }, { value: 9 }],
    [{ value: '2990000000024' }, { value: 10 }],
    [{ value: 'KHONGCO' }, { value: 5 }],
  ]).toFile(tep);
  await vao(page);
  await taoHang(page, { ten: 'Thùng đếm lệch', ma_vach: '2990000000017' });
  await taoHang(page, { ten: 'Thùng đếm đủ', ma_vach: '2990000000024' });
  await page.goto('/phieu/KK/lap');
  await page.getByRole('button', { name: 'Thêm hàng từ Excel' }).click();
  // Mở cửa sổ chọn tệp rồi bấm Hủy: hộp phải còn nguyên.
  await page.getByLabel('Chọn file Excel').evaluate((e) => e.dispatchEvent(new Event('cancel', { bubbles: true })));
  await page.getByLabel('Chọn file Excel').setInputFiles(tep);
  await expect(page.getByText('Không có hàng đang bán nào mang mã vạch này')).toBeVisible();
  await page.getByRole('button', { name: 'Đưa 2 mặt hàng vào phiếu' }).click();
  await page.getByRole('tab', { name: 'Lệch (1)' }).click();
  await expect(page.getByLabel('Số lượng Thùng đếm lệch')).toHaveValue('9');
  await expect(page.getByLabel('Số lượng Thùng đếm đủ')).toBeHidden();
  await page.getByRole('button', { name: 'Cân bằng kho' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cân bằng kho' }).click();
  await expect(page.getByText(/Đã hoàn thành KK/)).toBeVisible();
});

test('xuất dùng nội bộ có màn riêng, không lẫn vào xuất hủy', async ({ page }) => {
  await vao(page);
  await page.goto('/phieu/XN/lap');
  await them(page, 'gang tay');
  await page.getByLabel(/^Loại xuất/).fill('Làm mẫu');
  await page.getByLabel('Người nhận').fill('Tổ bán hàng');
  await page.getByRole('button', { name: 'Xuất dùng nội bộ' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xuất dùng nội bộ' }).click();
  await expect(page.getByRole('gridcell', { name: 'Tổ bán hàng' })).toBeVisible();
  // Có sẵn một phiếu xuất hủy để biết chắc danh sách đã tải xong rồi mới kết luận là không lẫn.
  const [hang] = await goi(page, 'get', '/api/hang-hoa/tim?q=gang%20tay');
  const xh = await goi(page, 'post', '/api/xuat-huy', { khoa_lap: crypto.randomUUID(), hoan_thanh: true, ly_do: 'Rách bao', dong: [{ don_vi_id: hang.don_vi_id, so_luong: 1 }] }); // biome-ignore format: gọn
  await page.goto('/phieu/XH');
  await expect(page.getByRole('gridcell', { name: xh.ma })).toBeVisible();
  await expect(page.getByRole('gridcell', { name: 'Tổ bán hàng' })).toHaveCount(0);
});

test('nhập hàng có thuế đầu vào và khoản chi phí riêng tên, mở lại phiếu tạm còn nguyên', async ({ page }) => {
  await vao(page);
  await page.goto('/phieu/PN/lap');
  await them(page, 'kali');
  await page.getByText('Thông tin thêm').click();
  await page.getByLabel(/^Ghi thuế GTGT/).check();
  await page.getByLabel('Giá chưa thuế Phân Kali đỏ').fill('10000');
  await page.getByLabel('Thuế GTGT Phân Kali đỏ').selectOption('8');
  await expect(page.getByLabel('Giá nhập Phân Kali đỏ')).toHaveValue('10.800');
  await page.getByLabel('Thêm khoản phí tính vào tiền phải trả').selectOption('khac');
  await page.getByLabel('Tên khoản 1').fill('Phí bến bãi');
  await page.getByLabel('Số tiền Phí bến bãi').fill('5000');
  await expect(page.getByText('15.800').first()).toBeVisible();
  await page.getByRole('button', { name: 'Lưu tạm' }).click();
  await page
    .getByText(/^PN\d+$/)
    .first()
    .click();
  await page.getByRole('link', { name: 'Mở phiếu để làm tiếp' }).click();
  await expect(page.getByLabel('Giá chưa thuế Phân Kali đỏ')).toHaveValue('10.000');
  await expect(page.getByLabel('Tên khoản 1')).toHaveValue('Phí bến bãi');
});
