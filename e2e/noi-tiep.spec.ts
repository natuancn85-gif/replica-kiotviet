// Đứng ở hồ sơ, ở phiếu thì làm luôn việc tiếp theo: khách, nhà cung cấp, hàng, số tiền đã nằm sẵn ở màn kế, không phải tìm lại.
import { expect, goi, soiMan, test, tranNgang, vao } from './giup.ts';
import { bamMo, ban, ct, hang, hop, khoa, nguoi, the } from './giup-noi.ts';

test.beforeEach(async ({ page }) => vao(page));

test('từ hồ sơ khách sang bán hàng, bán thiếu, rồi thu nợ ngay trên hóa đơn vừa bán', async ({ page }) => {
  const h = await hang(page, { ten: 'Ấm tiếp', gia_ban: 90_000, ton_dau: 20 });
  const k = await nguoi(page, 'khach', 'Cô Tiếp Bán');
  await ban(page, [{ don_vi_id: h.dv, so_luong: 1, don_gia: 90_000 }], { khach_id: k.id });
  await page.goto(`/doi-tac/khach?q=${k.ma}`);
  await ct(page).getByRole('link', { name: 'Bán hàng' }).click();
  // Khách đã chọn sẵn; bấm tên khách ngay ở quầy thì thấy việc còn dở và hàng đã mua của họ.
  await expect(page.getByRole('button', { name: 'Bỏ chọn khách' })).toBeVisible();
  await page.getByRole('button', { name: 'Cô Tiếp Bán' }).click();
  await expect(hop(page)).toContainText('Khách Cô Tiếp Bán');
  await hop(page).getByRole('tab', { name: 'Hàng đã mua' }).click();
  await expect(hop(page).locator('tbody tr', { hasText: h.ten })).toContainText('90.000');
  expect(await soiMan(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('combobox', { name: /^Tìm hàng/ }).fill('am tiep');
  await page.locator('.goi-y [role=option]').first().click();
  await expect(page.locator('.dong')).toHaveCount(1);
  const hd = await ban(page, [{ don_vi_id: h.dv, so_luong: 2, don_gia: 90_000 }], { khach_id: k.id, thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 50_000 }] }); // biome-ignore format: gọn
  // Khách nợ hai hóa đơn, mà đứng ở hóa đơn nào thì số tiền thu điền sẵn là phần thiếu của hóa đơn đó.
  await page.goto('/phieu/HD');
  await page.locator('tr.bam', { hasText: hd.ma }).click();
  await ct(page).getByRole('button', { name: 'Thu nợ' }).click();
  await expect(hop(page).getByLabel('Số tiền thu')).toHaveValue('130.000');
  await expect(hop(page).getByLabel('Ghi chú')).toHaveValue(`Thu nợ ${hd.ma}`);
  await expect(hop(page)).toContainText('220.000');
  await hop(page).getByRole('button', { name: 'Thu tiền' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const { doi_tac, dong } = await goi(page, 'get', `/api/doi-tac/${k.id}/so-no`);
  expect(doi_tac.no).toBe(90_000);
  expect(dong[0]).toMatchObject({ loai: 'thu_no', so_tien: -130_000 });
  // Mã hóa đơn nằm giữa câu ghi chú của phiếu thu cũng bấm mở được.
  await page.goto('/so-quy');
  await page.locator('tr.bam', { hasText: dong[0].ma_phieu }).click();
  await bamMo(ct(page).getByRole('button', { name: hd.ma }));
  await expect(hop(page)).toContainText('Ấm tiếp');
});

test('từ hồ sơ nhà cung cấp sang nhập hàng; nhập xong thì in tem đúng số vừa nhập và trả nợ ngay trên phiếu', async ({ page }) => {
  const h = await hang(page, { ten: 'Đĩa tiếp', gia_ban: 30_000, ton_dau: 0, gia_von_dau: 0 });
  const n = await nguoi(page, 'ncc', 'Lò gốm tiếp');
  await page.goto(`/doi-tac/nha-cung-cap?q=${n.ma}`);
  await ct(page).getByRole('link', { name: 'Đặt hàng nhập' }).click();
  await expect(page).toHaveURL(/\/phieu\/DN\/lap/);
  await expect(page.locator('main')).toContainText('Lò gốm tiếp');
  await page.goto(`/doi-tac/nha-cung-cap?q=${n.ma}`);
  await ct(page).getByRole('link', { name: 'Nhập hàng' }).click();
  await expect(page).toHaveURL(/\/phieu\/PN\/lap/);
  await expect(page.locator('main')).toContainText('Lò gốm tiếp');
  const pn = await goi(page, 'post', '/api/nhap-hang', { khoa_lap: khoa(), ncc_id: n.id, hoan_thanh: true, da_tra: 0, dong: [{ don_vi_id: h.dv, so_luong: 7, don_gia: 12_000 }] }); // biome-ignore format: gọn
  await page.goto('/phieu/PN');
  await page.locator('tr.bam', { hasText: pn.ma }).click();
  await ct(page).getByRole('link', { name: 'In tem mã' }).click();
  await expect(page.locator('main tr', { hasText: h.ten }).getByRole('textbox')).toHaveValue('7');
  await page.goto('/phieu/PN');
  await page.locator('tr.bam', { hasText: pn.ma }).click();
  await ct(page).getByRole('button', { name: 'Trả nợ' }).click();
  await expect(hop(page).getByLabel('Số tiền trả')).toHaveValue('84.000');
  await page.keyboard.press('Escape');
});

test('từ một mặt hàng sang kiểm kho, chuyển, xuất: hàng đã nằm sẵn trong phiếu; bấm thương hiệu thì thấy hàng cùng loại', async ({ page }) => {
  const h = await hang(page, { ten: 'Chổi tiếp', gia_ban: 25_000, ton_dau: 9, thuong_hieu: 'Hiệu Tiếp Nối' });
  await hang(page, { ten: 'Xẻng tiếp', gia_ban: 40_000, ton_dau: 3, thuong_hieu: 'Hiệu Tiếp Nối' });
  for (const [nut, loai] of [
    ['Kiểm kho', 'KK'],
    ['Chuyển hàng', 'CH'],
    ['Xuất hủy', 'XH'],
    ['Nhập hàng', 'PN'],
  ] as const) {
    await page.goto(`/hang-hoa?q=${h.ma}`);
    await ct(page).getByRole('link', { name: nut, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/phieu/${loai}/lap`));
    await expect(page.locator('main')).toContainText(h.ten);
  }
  await page.goto(`/hang-hoa?q=${h.ma}`);
  await ct(page).getByRole('link', { name: 'Hiệu Tiếp Nối' }).click();
  await expect(page.locator('main tr.bam')).toHaveCount(2);
});

test('từ hóa đơn có giao hàng, có bảo hành sang đúng đơn giao và đúng món bảo hành', async ({ page }) => {
  await goi(page, 'put', '/api/thiet-lap', { dung_giao_hang: true, dung_bao_hanh: true });
  const h = await hang(page, { ten: 'Quạt tiếp', gia_ban: 400_000, ton_dau: 4, bao_hanh: 12 });
  const k = await nguoi(page, 'khach', 'Anh Tiếp Giao');
  const hd = await ban(page, [{ don_vi_id: h.dv, so_luong: 1, don_gia: 400_000 }], { khach_id: k.id, giao: { nguoi_nhan: 'Anh Tiếp Giao', sdt: '0900555666', dia_chi: 'Số 5 đường Tiếp' } }); // biome-ignore format: gọn
  const mo = async () => {
    await page.goto('/phieu/HD');
    await page.locator('tr.bam', { hasText: hd.ma }).click();
  };
  await mo();
  await ct(page).getByRole('link', { name: 'Đơn giao' }).click();
  await expect(page).toHaveURL(/\/giao-hang/);
  await expect(page.locator('main tr.bam')).toHaveCount(1);
  await expect(page.locator('main tr.bam')).toContainText(hd.ma);
  await mo();
  await ct(page).getByRole('link', { name: 'Bảo hành, nhận sửa' }).click();
  await expect(page.getByRole('heading', { name: 'Bảo hành, sửa chữa' })).toBeVisible();
  await expect(page.locator('main tbody')).toContainText('Quạt tiếp');
});

test('nhận sửa từ hồ sơ khách, khách lấy máy mà còn thiếu tiền: phần thiếu vào công nợ và vào kết quả kinh doanh', async ({ page }) => {
  await goi(page, 'put', '/api/thiet-lap', { dung_bao_hanh: true });
  const k = await nguoi(page, 'khach', 'Bác Tiếp Sửa');
  await page.goto(`/doi-tac/khach?q=${k.ma}`);
  await ct(page).getByRole('button', { name: 'Nhận sửa chữa' }).click();
  await expect(hop(page)).toContainText('Khách: Bác Tiếp Sửa');
  await hop(page)
    .getByLabel(/^Hàng cần sửa/)
    .fill('Nồi cơm tiếp');
  await hop(page)
    .getByLabel(/^(Khách báo lỗi|Tình trạng)/)
    .fill('Không nóng');
  await hop(page)
    .getByLabel(/^Tiền sửa/)
    .fill('300000');
  await hop(page).getByRole('button', { name: 'Lưu phiếu' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(ct(page)).toContainText('1 món đang sửa');
  await ct(page).getByRole('button', { name: '1 món đang sửa' }).click();
  await bamMo(ct(page).getByRole('button', { name: /^SC/ }).first());
  await hop(page).getByRole('button', { name: 'Sửa xong' }).click();
  await hop(page)
    .getByRole('button', { name: /^Trả khách, thu 300\.000 đ/ })
    .click();
  await hop(page).getByLabel('Khách trả ngay').fill('100000');
  await expect(hop(page)).toContainText('Còn 200.000 đ ghi vào công nợ của Bác Tiếp Sửa');
  expect(await soiMan(page)).toEqual([]);
  await hop(page).getByRole('button', { name: 'Thu 100.000 đ, ghi nợ 200.000 đ và trả hàng' }).click();
  await expect(hop(page)).toContainText('Ghi vào công nợ của khách');
  // Câu báo hiện trên hộp phiếu sửa, mã phiếu thu trong câu đó bấm mở được ngay.
  await bamMo(page.locator('.bao').getByRole('button', { name: /^PT/ }));
  await expect(hop(page)).toContainText('100.000');
  await page.keyboard.press('Escape');
  await hop(page).getByRole('button', { name: 'Thu nợ' }).click();
  await expect(hop(page).getByLabel('Số tiền thu')).toHaveValue('200.000');
  await page.keyboard.press('Escape');
  await page.goto(`/doi-tac/khach?q=${k.ma}`);
  await the(page, 'Nợ cần thu');
  const dong = ct(page).locator('tbody tr', { hasText: 'Tiền sửa chữa' });
  await expect(dong).toContainText('200.000');
  await bamMo(dong.getByRole('button', { name: /^SC/ }));
  await expect(hop(page)).toContainText('Nồi cơm tiếp');
  await page.keyboard.press('Escape');
  // Kết quả kinh doanh: bấm vào số thì thấy đủ hai phần, phần đã thu và phần còn nợ.
  await page.goto('/bao-cao/tai-chinh');
  await page.locator('tr', { hasText: 'Cộng tiền sửa chữa' }).getByRole('button').click();
  await expect(hop(page).locator('tr', { hasText: 'Bác Tiếp Sửa' })).toHaveCount(2);
});

test('bấm đúp nút đổi tình trạng: phiếu sửa và hàng ngừng bán chỉ sang một bước', async ({ page }) => {
  await goi(page, 'put', '/api/thiet-lap', { dung_bao_hanh: true });
  const h = await hang(page, { ten: 'Ấm bấm đúp', gia_ban: 90_000, ton_dau: 2 });
  const { id } = await goi(page, 'post', '/api/sua-chua', { ten_hang: 'Ấm tiếp đúp', tinh_trang: 'Không nóng', phi: 0 });
  const { ma } = await goi(page, 'get', `/api/sua-chua/${id}`);
  /** Bấm hai lần liền vào đúng một chỗ. Lần thứ hai bấm ngay khi nút của bước sau vừa hiện ra ở chỗ đó. */
  const bamDup = async (nut: string, sau: string) => {
    const o = (await ct(page).getByRole('button', { name: nut, exact: true }).boundingBox())!;
    const cho = [o.x + 20, o.y + o.height / 2] as const;
    await page.mouse.click(...cho);
    await expect(ct(page).getByRole('button', { name: sau, exact: true })).toBeVisible();
    await page.mouse.click(...cho);
    await page.waitForTimeout(500);
  };
  await page.goto(`/bao-hanh/sua-chua?q=${ma}`);
  await bamDup('Bắt đầu sửa', 'Về mới nhận');
  expect(await goi(page, 'get', `/api/sua-chua/${id}`)).toMatchObject({ trang_thai: 'dang_sua' });
  await goi(page, 'post', `/api/hang-hoa/${h.id}/trang-thai`, { hoat_dong: false });
  await page.goto(`/hang-hoa?q=${h.ma}&trang_thai=tat_ca`);
  await bamDup('Bán lại', 'Ngừng bán');
  expect(await goi(page, 'get', `/api/hang-hoa/${h.id}`)).toMatchObject({ hoat_dong: true });
});

test('đang trả máy mà máy khác vừa ghi lại tiền sửa: không thu theo số cũ, hộp hiện số mới để xem rồi bấm lại', async ({ page }) => {
  await goi(page, 'put', '/api/thiet-lap', { dung_bao_hanh: true });
  const k = await nguoi(page, 'khach', 'Chú Tiếp Chờ');
  const phieu = { doi_tac_id: k.id, ten_hang: 'Máy bơm tiếp', tinh_trang: 'Kêu to' };
  const { id } = await goi(page, 'post', '/api/sua-chua', { ...phieu, phi: 100_000 });
  await goi(page, 'post', `/api/sua-chua/${id}/trang-thai`, { trang_thai: 'xong' });
  await page.goto('/bao-hanh/sua-chua');
  await page.getByRole('searchbox').fill('Máy bơm tiếp');
  await page.locator('main tr.bam', { hasText: 'Máy bơm tiếp' }).click();
  await ct(page).getByRole('button', { name: 'Trả khách, thu 100.000 đ' }).click();
  await goi(page, 'put', `/api/sua-chua/${id}`, { ...phieu, phi: 150_000 });
  await hop(page).getByRole('button', { name: 'Thu 100.000 đ và trả hàng' }).click();
  await expect(page.locator('.bao')).toContainText('vừa đổi từ 100.000 đ thành 150.000 đ');
  await expect(hop(page).getByLabel('Khách trả ngay')).toHaveValue('150.000');
  // Câu báo nằm trên hộp, đọc rõ và tắt được.
  await page.getByRole('button', { name: 'Tắt câu báo' }).click({ timeout: 5_000 });
  await hop(page).getByRole('button', { name: 'Thu 150.000 đ và trả hàng' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await goi(page, 'get', `/api/sua-chua/${id}`)).toMatchObject({ trang_thai: 'da_tra', phi: 150_000, ghi_no: 0 });
});

test('bảng giá đã ngừng dùng thì bật lại được, giá đã nhập vẫn còn', async ({ page }) => {
  const h = await hang(page, { ten: 'Rổ tiếp', gia_ban: 20_000, ton_dau: 5 });
  const bg = await goi(page, 'post', '/api/bang-gia', { ten: 'Giá tiếp' });
  await goi(page, 'put', `/api/bang-gia/${bg.id}/gia`, { don_vi_id: h.dv, gia: 17_000 });
  await page.goto('/thiet-lap/bang-gia');
  const dong = page.locator('main tr', { hasText: 'Giá tiếp' });
  await dong.getByRole('button', { name: 'Ngừng dùng' }).click();
  await hop(page).getByRole('button', { name: 'Ngừng dùng' }).click();
  await dong.getByRole('button', { name: 'Dùng lại' }).click();
  await expect(dong.getByRole('button', { name: 'Ngừng dùng' })).toBeVisible();
  const { dong: gia } = await goi(page, 'get', `/api/bang-gia/gia?bang=${bg.id}&q=${h.ma}`);
  expect(JSON.stringify(gia)).toContain('17000');
});

test('bấm tên người ở hóa đơn thì thấy người đó là ai và đã lập những phiếu nào; người trùng tên thì chọn được', async ({ page }) => {
  const h = await hang(page, { ten: 'Khăn tiếp', gia_ban: 15_000, ton_dau: 5 });
  for (const t of ['tiep1', 'tiep2']) await goi(page, 'post', '/api/nguoi-dung', { ten_dang_nhap: t, ten: 'Bạn Tiếp Trùng', vai_tro: 'thu_ngan', mat_khau: 'chaythu123', chi_nhanh: [(await goi(page, 'get', '/api/chi-nhanh'))[0].id] }); // biome-ignore format: gọn
  const ds = await goi<{ id: string; ten_dang_nhap: string }[]>(page, 'get', '/api/nguoi-dung');
  const hd = await ban(page, [{ don_vi_id: h.dv, so_luong: 1, don_gia: 15_000 }], { nguoi_ban_id: ds.find((d) => d.ten_dang_nhap === 'tiep2')!.id, thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 15_000 }] }); // biome-ignore format: gọn
  await page.goto('/phieu/HD');
  await page.locator('tr.bam', { hasText: hd.ma }).click();
  await bamMo(ct(page).getByRole('button', { name: 'Bạn Tiếp Trùng' }).first());
  await expect(hop(page)).toContainText('Có 2 người cùng tên này');
  await hop(page).getByRole('tab', { name: /tiep2/ }).click();
  await expect(hop(page).getByRole('button', { name: hd.ma })).toBeVisible();
  const rong = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await tranNgang(page)).toBe(false);
  await page.setViewportSize(rong);
  expect(await soiMan(page)).toEqual([]);
});
