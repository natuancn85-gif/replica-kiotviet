// Màn đang lọc sẵn một phần mà tìm không thấy thì có nút tìm ở cả phần còn lại; thêm hàng trùng tên thì được nhắc; bảng kê thuế dài thì chia trang.
import { expect, goi, soiMan, test, tranNgang, vao } from './giup.ts';
import { hang, hop, khoa, ngay, nguoi } from './giup-noi.ts';

test.beforeEach(async ({ page }) => vao(page));

const tim = (page: Parameters<typeof vao>[0], chu: string) => page.locator('main').getByRole('searchbox').first().fill(chu);
const dong = (page: Parameters<typeof vao>[0]) => page.locator('main tr.bam');

test('Sổ quỹ: phiếu nằm ở tài khoản ngân hàng, tìm khi đang xem Tiền mặt thì có nút tìm ở mọi quỹ', async ({ page }) => {
  const nh = await goi<{ id: string }>(page, 'post', '/api/tai-khoan-quy', { loai: 'ngan_hang', ten: `NH tìm ${Date.now() % 100_000}`, so_tai_khoan: `9${Date.now() % 100_000_000}`, ngan_hang: '970436' }); // biome-ignore format: gọn
  const p = await goi<{ ma: string }>(page, 'post', '/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 12_000, dien_giai: 'Thu thử tìm', phuong_thuc: 'chuyen_khoan', tai_khoan_id: nh.id }); // biome-ignore format: gọn
  await page.goto('/so-quy');
  await tim(page, p.ma);
  const nut = page.getByRole('button', { name: 'Tìm ở mọi quỹ' });
  await expect(nut).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tìm toàn thời gian' })).toBeVisible();
  expect(await soiMan(page)).toEqual([]);
  await nut.click();
  await expect(dong(page)).toHaveCount(1);
  await expect(dong(page)).toContainText(p.ma);
  await expect(page.getByRole('combobox', { name: 'Quỹ', exact: true })).toHaveValue('tat_ca');
  // Mã không có ở đâu cả thì hết chỗ để tìm rộng hơn, không mời bấm nữa.
  await tim(page, `${p.ma}999`);
  await expect(page.locator('.trong-rong')).toBeVisible();
  await expect(nut).toHaveCount(0);
});

test('danh sách Hóa đơn đang xem kỳ khác: gõ đủ mã thì hóa đơn hiện ra và mở sẵn, trả hàng được ngay', async ({ page }) => {
  const so = Date.now() % 1_000_000;
  const h = await hang(page, { ten: `Ấm tìm mã ${so}`, gia_ban: 20_000, ton_dau: 5 });
  const hd = await goi<{ ma: string }>(page, 'post', '/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 20_000 }], thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 20_000 }] }); // biome-ignore format: gọn
  await page.goto('/phieu/HD');
  await page.getByLabel('Từ ngày').fill('2020-01-01');
  await page.getByLabel('Đến ngày').fill('2020-01-31');
  await expect(page.locator('.trong-rong')).toBeVisible();
  await tim(page, hd.ma.slice(0, -1));
  await expect(page.getByRole('button', { name: 'Tìm toàn thời gian' })).toBeVisible();
  await tim(page, hd.ma);
  await expect(dong(page)).toHaveCount(1);
  await page.locator('main .chi-tiet').getByRole('button', { name: 'Trả hàng', exact: true }).click();
  await expect(page.getByRole('heading', { name: `Trả hàng theo ${hd.ma}` })).toBeVisible();
});

test('hàng ngừng bán, khách ngừng giao dịch, nhân viên đã nghỉ: tìm không thấy thì bấm một nút là thấy', async ({ page }) => {
  const so = Date.now() % 1_000_000;
  const h = await hang(page, { ten: `Ấm ngừng ${so}`, gia_ban: 5_000 });
  await goi(page, 'post', '/api/hang-hoa/nhieu', { hang: [h.id], viec: 'ngung' });
  const k = await nguoi(page, 'khach', `Khách ngừng ${so}`);
  await goi(page, 'put', `/api/doi-tac/${k.id}`, { loai: 'khach', ten: `Khách ngừng ${so}`, hoat_dong: false });
  const cn = ((await goi(page, 'get', '/api/toi')) as { chi_nhanh: { id: string }[] }).chi_nhanh[0]!.id;
  await goi(page, 'post', '/api/nhan-vien', { ten: `Người nghỉ ${so}`, chi_nhanh_id: cn, hoat_dong: false });
  for (const [duong, chu, nut] of [
    ['/hang-hoa', `Ấm ngừng ${so}`, 'Tìm cả hàng đã ngừng bán'],
    ['/doi-tac/khach', `Khách ngừng ${so}`, 'Tìm cả khách hàng đã ngừng'],
    ['/nhan-vien/ho-so', `Người nghỉ ${so}`, 'Tìm cả người đã nghỉ'],
  ] as const) {
    await page.goto(duong);
    // Chưa gõ gì thì không mời.
    await expect(dong(page).first()).toBeVisible();
    await expect(page.getByRole('button', { name: nut })).toHaveCount(0);
    await tim(page, chu);
    await page.getByRole('button', { name: nut }).click();
    await expect(dong(page)).toHaveCount(1);
    await expect(dong(page)).toContainText(chu);
  }
});

test('thêm hàng trùng tên thì nhắc món đang có, vẫn lưu được; sửa chính nó hay thêm màu khác của cùng mẫu thì không nhắc', async ({ page }) => {
  const so = Date.now() % 1_000_000;
  const ten = `Nồi Đất ${so}`;
  const h = await hang(page, { ten, gia_ban: 5_000 });
  const nhac = hop(page).getByText(`Đã có ${h.ma} cùng tên này`);
  await page.goto('/hang-hoa');
  await page.getByRole('button', { name: 'Thêm hàng', exact: true }).click();
  await hop(page).getByLabel('Tên hàng').fill(`noi dat ${so}`);
  await expect(nhac).toBeVisible();
  expect([await soiMan(page), await tranNgang(page)]).toEqual([[], false]);
  await hop(page).getByLabel('Tên hàng').fill(`noi dat ${so} to`);
  await expect(nhac).toHaveCount(0);
  await hop(page).getByLabel('Tên hàng').fill(ten);
  await expect(nhac).toBeVisible();
  await hop(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const hai = (await goi(page, 'get', `/api/hang-hoa?trung_ten=${encodeURIComponent(ten)}`)).dong as { id: string; ma: string }[];
  expect(hai.length).toBe(2);
  await goi(page, 'post', '/api/hang-hoa/nhieu', { hang: [hai.find((x) => x.id !== h.id)!.id], viec: 'xoa' });

  await page.goto(`/hang-hoa?q=${h.ma}`);
  await page.locator('main .chi-tiet').getByRole('button', { name: 'Sửa', exact: true }).click();
  await expect(hop(page).getByLabel('Tên hàng')).toHaveValue(ten);
  const hoi = page.waitForResponse((r) => r.url().includes('trung_ten='));
  await hop(page).getByLabel('Tên hàng').fill(`${ten} `);
  await hop(page).getByLabel('Tên hàng').fill(ten.toUpperCase());
  await hoi;
  await expect(nhac).toHaveCount(0);
  await hop(page).getByRole('button', { name: 'Đóng' }).first().click();

  await page.locator('main .chi-tiet').getByRole('button', { name: 'Sao chép' }).click();
  const cung = hop(page).getByLabel('Là một màu, cỡ, kiểu khác của cùng mẫu hàng');
  await expect(hop(page).getByLabel('Tên hàng')).toHaveValue(ten);
  await cung.setChecked(false);
  await expect(nhac).toBeVisible();
  await cung.setChecked(true);
  await expect(nhac).toHaveCount(0);

  // Thêm nhanh ở quầy cũng nhắc. Món đang ngừng bán thì nói luôn, vì ở quầy tìm không ra món ấy.
  await goi(page, 'post', '/api/hang-hoa/nhieu', { hang: [h.id], viec: 'ngung' });
  await page.goto('/ban-hang');
  await page.getByRole('button', { name: 'Mở menu' }).click();
  await page.getByRole('button', { name: 'Thêm hàng mới' }).click();
  await hop(page).getByLabel('Tên hàng').fill(ten);
  await expect(hop(page).getByText(`Đã có ${h.ma} cùng tên này, đang ngừng bán`)).toBeVisible();
});

test('bảng kê thuế 2.300 dòng: mỗi trang 1.000 dòng, xuất file đủ hết, đổi kỳ thì về trang đầu', async ({ page }) => {
  const ke = (n: number, dau: string) => ({
    dong: Array.from({ length: n }, (_, i) => ({ id: `${dau}${i}`, ma: `${dau}${String(i + 1).padStart(6, '0')}`, loai: 'HD', luc: `${ngay()}T03:00:00.000Z`, la_huy: false, thue_suat: '10', ma_so_thue: null, ky_hieu: null, so: null, ngay_hd: null, trang_thai: 'hoan_thanh', khach: null, khach_ma: null, huy_ky_hieu: null, huy_so: null, tong: 110, thue: 10, chua_thue: 100 })), // biome-ignore format: gọn
    con_nua: false,
    theo_thue_suat: [{ thue_suat: '10', tong: 110 * n, thue: 10 * n, chua_thue: 100 * n }],
    tong: { tong: 110 * n, thue: 10 * n, chua_thue: 100 * n },
    ngoai: 0,
  });
  let dau = 'HD';
  await page.route('**/api/thue/bang-ke?*', (r) => r.fulfill({ json: ke(2300, dau) }));
  await page.goto(`/bao-cao/thue?tu=${ngay()}&den=${ngay()}`);
  const bang = page.locator('section', { has: page.getByRole('heading', { name: 'Từng hóa đơn', exact: false }) });
  const trang = bang.locator('.phan-trang');
  await expect(trang).toContainText('1 – 1.000 trong 2.300');
  await expect(bang.locator('tbody tr')).toHaveCount(1000);
  await expect(trang.getByRole('button', { name: 'Trước' })).toBeDisabled();
  await trang.getByRole('button', { name: 'Sau' }).click();
  await trang.getByRole('button', { name: 'Sau' }).click();
  await expect(trang).toContainText('2.001 – 2.300 trong 2.300');
  await expect(bang.locator('tbody tr')).toHaveCount(300);
  await expect(bang.locator('tbody tr').last()).toContainText('HD002300');
  await expect(trang.getByRole('button', { name: 'Sau' })).toBeDisabled();
  const [tep] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xuất file' }).first().click()]);
  const { readSheet } = await import('read-excel-file/node');
  const [, ...dongTep] = await readSheet(await tep.path());
  expect([dongTep.length, dongTep[0]![0], dongTep.at(-1)![0]]).toEqual([2300, 'HD000001', 'HD002300']);
  dau = 'TH';
  await page.getByRole('combobox', { name: 'Thời gian', exact: true }).first().selectOption('hom_qua');
  await expect(trang).toContainText('1 – 1.000 trong 2.300');
  await expect(bang.locator('tbody tr').first()).toContainText('TH000001');
});
