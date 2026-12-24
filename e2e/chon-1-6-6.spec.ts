// Bốn luật chủ cửa hàng chọn cho bản 1.6.6, bấm trên màn hình như người dùng.
import { batIn, daIn, expect, goi, soiMan, taoHang, test, vao } from './giup.ts';

const rieng = (ten: string) => `${ten} ${crypto.randomUUID().slice(0, 6)}`;
const homNay = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

test('sửa hóa đơn: khuyến mại phần trăm tính lại theo số lượng mới dù chương trình đã hết; mức tự gõ giữ nguyên', async ({ page }) => {
  await vao(page);
  const [ten, ten2] = [rieng('Hàng khuyến mại'), rieng('Hàng giảm tay')];
  const [a, b] = [await taoHang(page, { ten, gia_ban: 100_000, ton_dau: 50 }), await taoHang(page, { ten: ten2, gia_ban: 50_000, ton_dau: 50 })];
  const dv = async (id: string) => (await goi(page, 'get', `/api/hang-hoa/${id}`)).don_vi_id as string;
  const km = { ten: rieng('Giảm 10%'), pham_vi: 'hang', hang_hoa_id: a.id, muc: 10, tu_ngay: homNay(), den_ngay: homNay() };
  const { id } = await goi(page, 'post', '/api/khuyen-mai', km);
  const hd = await goi(page, 'post', '/api/ban-hang', {
    khoa_lap: crypto.randomUUID(),
    thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 227_000 }],
    dong: [
      { don_vi_id: await dv(a.id), so_luong: 2, don_gia: 100_000, giam_gia: 20_000 },
      { don_vi_id: await dv(b.id), so_luong: 1, don_gia: 50_000, giam_gia: 3_000 },
    ],
  });
  await goi(page, 'put', `/api/khuyen-mai/${id}`, { ...km, hoat_dong: false });
  await page.goto(`/ban-hang?sua=${hd.id}`);
  const tong = page.locator('[data-tong]');
  await expect(tong).toHaveText('227.000');
  await page.getByLabel(`Số lượng ${ten}`).fill('5');
  await expect(tong).toHaveText('497.000'); // 500.000 giảm 10%, cộng 50.000 giảm tay 3.000
  await page.getByLabel(`Số lượng ${ten2}`).fill('2');
  await expect(tong).toHaveText('547.000');
  await page.getByLabel('Khách đưa', { exact: true }).fill('547000');
  await page
    .getByRole('button', { name: /^Thanh toán/ })
    .first()
    .click();
  await expect(page.getByText(/Đã bán HD\d+\.01, 547\.000 đ/)).toBeVisible();
});

test('khách gần hết hạn mức: đặt giao có thu hộ thì được, còn nợ thật thì vẫn bị nhắc', async ({ page }) => {
  await vao(page);
  const ten = rieng('Hàng giao');
  const h = await taoHang(page, { ten, gia_ban: 100_000, ton_dau: 50 });
  const { don_vi_id } = await goi(page, 'get', `/api/hang-hoa/${h.id}`);
  const khach = rieng('Khách hạn mức');
  const k = await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ten: khach, no_toi_da: 100_000 });
  const ben = await goi(page, 'post', '/api/doi-tac', { loai: 'giao_hang', ten: rieng('Bên giao') });
  const giao = { doi_tac_id: ben.id, nguoi_nhan: khach, dia_chi: 'Số 1', phi: 0, thu_ho: true };
  const dong = [{ don_vi_id, so_luong: 3, don_gia: 100_000 }];
  const hd = await goi(page, 'post', '/api/ban-hang', { khoa_lap: crypto.randomUUID(), khach_id: k.id, giao, dong });
  await page.goto(`/ban-hang?sua=${hd.id}`);
  const nhac = page.getByText('Khách này được nợ tối đa 100.000 đ');
  await expect(page.locator('[data-tong]')).toHaveText('300.000');
  await expect(page.getByText('Bên giao thu hộ')).toBeVisible();
  await expect(nhac).toHaveCount(0);
  // Đơn 300.000 đang nhờ thu hộ không chiếm hạn mức: mua chịu thêm 100.000 được, 200.000 thì không.
  await page.goto('/ban-hang');
  await page
    .getByRole('button', { name: /Hóa đơn mới|Thêm hóa đơn/ })
    .first()
    .click();
  await page.getByRole('combobox', { name: /^Tìm hàng/ }).fill(ten);
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByRole('combobox', { name: /^Khách lẻ/ }).fill(khach);
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByLabel('Khách đưa', { exact: true }).fill('0');
  await expect(page.locator('[data-tong]')).toHaveText('100.000');
  await expect(nhac).toHaveCount(0);
  await page.getByLabel(`Số lượng ${ten}`).fill('2');
  await expect(nhac).toBeVisible();
});

test('nhập hàng trả quá số trong quỹ: app hỏi lại, bấm Vẫn chi thì ghi đúng một phiếu', async ({ page }) => {
  await vao(page);
  const ten = rieng('Hàng nhập quá quỹ');
  await taoHang(page, { ten });
  await page.goto('/phieu/PN/lap');
  await page.getByRole('combobox', { name: /^Tìm hàng/ }).fill(ten);
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByLabel(`Giá nhập ${ten}`).fill('900000000');
  await page.getByRole('button', { name: 'Trả đủ' }).click();
  const nhap = page.getByRole('button', { name: 'Nhập hàng', exact: true });
  const hoi = page.locator('dialog').getByText(/theo sổ chỉ còn .* thì quỹ sẽ âm/);
  const lap = async () => {
    await nhap.click();
    await page.locator('dialog').getByRole('button', { name: 'Nhập hàng', exact: true }).click();
    await expect(hoi).toBeVisible();
  };
  const dem = async () => (await goi(page, 'get', '/api/chung-tu?loai=PN')).tong_so as number;
  const truoc = await dem();
  await lap();
  await page.getByRole('button', { name: 'Quay lại' }).click();
  await expect(hoi).toHaveCount(0);
  await expect(page.getByLabel(`Giá nhập ${ten}`)).toHaveValue('900.000.000');
  expect(await dem()).toBe(truoc);
  await lap();
  await page.getByRole('button', { name: 'Vẫn chi' }).click();
  await expect(page.getByText(/Đã hoàn thành PN\d+/)).toBeVisible();
  await expect(page).toHaveURL(/\/phieu\/PN$/);
  expect(await dem()).toBe(truoc + 1);
  await expect(page.locator('dialog')).toHaveCount(0);
  await goi(page, 'post', '/api/so-quy', { khoa_lap: crypto.randomUUID(), chieu: 'thu', so_tien: 900_000_000, dien_giai: 'Thu bù bài thử' });
});

test('phiếu lương ghi số giờ và cách tính tiền làm thêm, trên màn và trên giấy', async ({ page }) => {
  await batIn(page);
  await vao(page);
  const { chi_nhanh } = await goi(page, 'get', '/api/toi');
  const ten = rieng('Người làm thêm');
  const { id } = await goi(page, 'post', '/api/nhan-vien', { ten, chi_nhanh_id: chi_nhanh[0].id });
  await goi(page, 'put', `/api/nhan-vien/${id}/muc`, { loai_luong: 'cong', muc_luong: 240_000, he_so_them: 150 });
  await goi(page, 'put', '/api/nhan-vien/cham-cong', { nhan_vien_id: id, ngay: homNay(), loai: 'lam', ca_id: null, vao: '08:00', ra: '17:30' });
  await page.goto('/nhan-vien/luong');
  await page
    .locator('tbody tr')
    .filter({ hasText: ten })
    .getByRole('button', { name: /[Pp]hiếu lương/ })
    .click();
  const hop = page.locator('dialog');
  const cau = [
    'Lương làm thêm (1 giờ 30 phút)',
    'Một giờ thường: 240.000 đ : 8 giờ = 30.000 đ',
    '1 giờ 30 phút làm thêm ngày thường: 90 phút : 60 × 30.000 đ × 150%',
  ];
  for (const c of cau) await expect(hop.getByText(c)).toBeVisible();
  await expect(hop.getByText('67.500', { exact: true })).toBeVisible();
  expect(await soiMan(page)).toEqual([]);
  await hop.getByRole('button', { name: 'In phiếu lương' }).click();
  await expect.poll(async () => (await daIn(page)).length).toBe(1);
  for (const c of cau) expect((await daIn(page))[0]).toContain(c);
});
