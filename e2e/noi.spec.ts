// Các mục trong app nối với nhau: đứng ở một nơi bấm sang được nơi liên quan, và ghi ở nơi này thì nơi kia có ngay.
import type { Page } from '@playwright/test';
import { expect, goi, soiMan, test, tranNgang, vao } from './giup.ts';
import { bamMo, ban, chonGoiY, ct, hang, hop, khoa, ngay, nguoi, the } from './giup-noi.ts';

test.beforeEach(async ({ page }) => vao(page));

test('hồ sơ khách mở ra hóa đơn, đơn đặt, hàng đã mua, phiếu thu; từ phiếu thu bấm tên khách là về đúng hồ sơ', async ({ page }) => {
  const h = await hang(page, { ten: 'Bình thủy nối', gia_ban: 90_000, ton_dau: 20 });
  const k = await nguoi(page, 'khach', 'Chị Nối Khách');
  const hd = await ban(page, [{ don_vi_id: h.dv, so_luong: 2, don_gia: 90_000 }], { khach_id: k.id, thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 80_000 }] }); // biome-ignore format: gọn
  const dh = await goi(page, 'post', '/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k.id, dong: [{ don_vi_id: h.dv, so_luong: 3, don_gia: 90_000 }] }); // biome-ignore format: gọn
  await page.goto(`/doi-tac/khach?q=${k.ma}`);
  await expect(ct(page).getByText('1 đơn đặt chưa giao xong')).toBeVisible();
  await the(page, 'Hàng đã mua');
  await expect(ct(page).locator('tbody tr', { hasText: h.ten })).toContainText('180.000');
  await the(page, 'Đặt hàng');
  await expect(ct(page).getByRole('button', { name: dh.ma })).toBeVisible();
  await the(page, 'Hóa đơn');
  await ct(page).getByRole('button', { name: hd.ma }).click();
  await expect(hop(page)).toContainText('Khách đang nợ lúc này');
  await bamMo(hop(page).getByRole('button', { name: /^PT/ }));
  await expect(hop(page)).toContainText('Thu 80.000 đ');
  expect(await soiMan(page)).toEqual([]);
  await hop(page).getByRole('link', { name: /Chị Nối Khách/ }).click(); // biome-ignore format: gọn
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/doi-tac/khach\\?q=${k.ma}$`));
  await the(page, 'Phiếu thu chi');
  await expect(ct(page).getByRole('button', { name: /^PT/ })).toHaveCount(1);
});

test('đơn khách thiếu hàng: đặt nhà cung cấp ngay từ đơn, hai phiếu chỉ vào nhau', async ({ page }) => {
  const h = await hang(page, { ten: 'Ghế nối đơn', gia_ban: 300_000, ton_dau: 1 });
  const [k, n] = [await nguoi(page, 'khach', 'Anh Chờ Ghế'), await nguoi(page, 'ncc', 'Xưởng ghế nối')];
  const dh = await goi(page, 'post', '/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k.id, dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 300_000 }] }); // biome-ignore format: gọn
  await page.goto('/phieu/DH');
  await page.locator('tr.bam', { hasText: dh.ma }).click();
  await ct(page).getByRole('link', { name: 'Đặt nhà cung cấp' }).click();
  // Kho còn 1 nên app điền sẵn phần thiếu.
  await expect(page.getByLabel(`Số lượng ${h.ten}`)).toHaveValue('4');
  await chonGoiY(page, 'Tìm nhà cung cấp', 'xuong ghe noi');
  await page.getByRole('button', { name: 'Gửi đơn đặt' }).click();
  await hop(page).getByRole('button', { name: 'Gửi đơn đặt' }).click();
  await expect(page).toHaveURL(/\/phieu\/DN/);
  await page.locator('tr.bam', { hasText: 'Xưởng ghế nối' }).click();
  await ct(page).getByRole('button', { name: dh.ma }).click();
  await expect(hop(page)).toContainText('Đã đặt nhà cung cấp');
  await expect(hop(page).getByRole('button', { name: /^DN/ })).toBeVisible();
  // Đứng ở hàng hóa cũng thấy đủ hai đơn đang chờ.
  await page.goto(`/hang-hoa?q=${h.ma}`);
  await the(page, 'Đơn đang chờ');
  await expect(ct(page).getByRole('button', { name: dh.ma })).toBeVisible();
  await expect(ct(page).getByRole('link', { name: 'Xưởng ghế nối' })).toHaveAttribute('href', new RegExp(n.ma));
});

test('phiếu sửa chữa lấy phụ tùng ở kho: tồn kho giảm, phiếu sửa ghi món đã lấy, phiếu xuất chỉ về phiếu sửa', async ({ page }) => {
  await goi(page, 'put', '/api/thiet-lap', { dung_bao_hanh: true });
  const h = await hang(page, { ten: 'Dây curoa nối', gia_ban: 40_000, ton_dau: 6 });
  const s = await goi(page, 'post', '/api/sua-chua', { ten_hang: 'Máy giặt nối', tinh_trang: 'Không quay', phi: 0 });
  const { ma } = await goi(page, 'get', `/api/sua-chua/${s.id}`);
  await page.goto(`/bao-hanh/sua-chua?q=${ma}`);
  await ct(page).getByRole('link', { name: 'Xuất phụ tùng' }).click();
  await chonGoiY(page, /^Tìm hàng/, 'day curoa noi');
  await page.getByLabel(`Số lượng ${h.ten}`).fill('2');
  await page.getByRole('button', { name: 'Xuất dùng nội bộ' }).click();
  const hoi = hop(page).getByRole('button', { name: /Xuất/ });
  await expect(hoi.or(ct(page).getByText('Phụ tùng đã xuất kho')).first()).toBeVisible();
  if (await hoi.count()) await hoi.last().click();
  await expect(page).toHaveURL(/\/bao-hanh\/sua-chua/);
  await expect(ct(page).locator('tr', { hasText: h.ten })).toContainText('80.000');
  expect(Number((await goi(page, 'get', `/api/hang-hoa/${h.id}`)).ton)).toBe(4);
  await ct(page).getByRole('button', { name: /^XH/ }).click();
  await expect(hop(page)).toContainText('Xuất cho phiếu sửa');
  await bamMo(hop(page).getByRole('button', { name: ma }));
  await expect(hop(page)).toContainText('Phụ tùng đã xuất kho');
});

test('kết ca đếm thiếu: ghi vào sổ quỹ từ ca, mở phiếu, hủy phiếu thì ca trở lại chưa ghi', async ({ page }) => {
  const h = await hang(page, { ten: 'Nến nối ca', gia_ban: 10_000, ton_dau: 50 });
  await goi(page, 'post', '/api/ca', { tien_dau_ca: 100_000 });
  await ban(page, [{ don_vi_id: h.dv, so_luong: 5, don_gia: 10_000 }], { thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 50_000 }] });
  await goi(page, 'post', '/api/ca/ket', { tien_dem: 143_000, ly_do: 'Thối nhầm bài nối' });
  await page.getByRole('button', { name: 'Sổ quỹ', exact: true }).click();
  await page.getByRole('link', { name: 'Kết ca', exact: true }).click();
  const dong = page.locator('tr.bam', { hasText: 'Thối nhầm bài nối' });
  await expect(dong).toContainText('Thiếu 7.000');
  await dong.getByRole('button', { name: 'Ghi vào sổ quỹ' }).click();
  await expect(hop(page)).toContainText('đã tự lập phiếu thu chi cho khoản này rồi, thì đừng ghi');
  await hop(page).getByRole('button', { name: 'Ghi vào sổ quỹ' }).click();
  await dong.getByRole('button', { name: /^PC/ }).click();
  await expect(hop(page)).toContainText('Chi 7.000 đ');
  await expect(hop(page).locator('a[href^="/ket-ca?"][href*="nguoi="][href*="ngay="]')).toBeVisible();
  await hop(page).getByRole('button', { name: 'Hủy phiếu' }).click();
  await hop(page).getByRole('button', { name: 'Hủy phiếu' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(dong.getByRole('button', { name: 'Ghi vào sổ quỹ' })).toBeVisible();
  expect(await soiMan(page)).toEqual([]);
});

test('hóa đơn có combo, khuyến mại, voucher, số máy: bấm mở được từng thứ; hàng đang có khuyến mại thì không xóa được', async ({ page }) => {
  await goi(page, 'put', '/api/thiet-lap', { dung_khuyen_mai: true, dung_serial: true, dung_bao_hanh: true });
  const [ly, may] = [await hang(page, { ten: 'Ly nối', gia_ban: 20_000, ton_dau: 40 }), await hang(page, { ten: 'Quạt nối số máy', gia_ban: 400_000, ton_dau: 0, gia_von_dau: 0, theo_doi: 'serial', bao_hanh: 12 })]; // biome-ignore format: gọn
  const bo = await hang(page, { ten: 'Bộ ly nối', loai: 'combo', gia_ban: 100_000, ton_dau: 0, gia_von_dau: 0, thanh_phan: [{ hang_hoa_id: ly.id, so_luong: 6 }] }); // biome-ignore format: gọn
  const n = await nguoi(page, 'ncc', 'Đại lý quạt nối');
  await goi(page, 'post', '/api/nhap-hang', { khoa_lap: khoa(), ncc_id: n.id, hoan_thanh: true, da_tra: 0, dong: [{ don_vi_id: may.dv, so_luong: 1, don_gia: 250_000, lo: [{ so_lo: 'QUAT-NOI-1', so_luong: 1 }] }] }); // biome-ignore format: gọn
  const [lo] = await goi<{ id: string }[]>(page, 'get', `/api/hang-hoa/${may.id}/lo`);
  await goi(page, 'post', '/api/khuyen-mai', { ten: 'Giảm bộ ly nối', pham_vi: 'hang', hang_hoa_id: bo.id, kieu: 'tien', muc: 4_000, tu_ngay: ngay(), den_ngay: ngay(3) }); // biome-ignore format: gọn
  await goi(page, 'post', '/api/voucher', { so_luong: 1, giam: 10_000, den_ngay: ngay(3), ma: 'NOIVOUCHER' });
  const k = await nguoi(page, 'khach', 'Bác Nối Hóa Đơn');
  const hd = await ban(page, [{ don_vi_id: bo.dv, so_luong: 1, don_gia: 100_000, giam_gia: 4_000 }, { don_vi_id: may.dv, so_luong: 1, don_gia: 400_000, lo: [{ id: lo!.id, so_luong: 1 }] }], { khach_id: k.id, voucher: 'NOIVOUCHER', giam_gia: 10_000 }); // biome-ignore format: gọn
  const moHd = async () => {
    await page.goto('/phieu/HD');
    await page.locator('tr.bam', { hasText: hd.ma }).click();
  };
  await moHd();
  await expect(ct(page).getByRole('link', { name: ly.ten, exact: true })).toHaveAttribute('href', new RegExp(ly.ma));
  await ct(page).getByRole('link', { name: 'NOIVOUCHER' }).click();
  await expect(page.locator('main tbody tr')).toHaveCount(1);
  await expect(page.locator('main tbody')).toContainText(hd.ma);
  await moHd();
  await ct(page).getByRole('link', { name: 'Giảm bộ ly nối' }).click();
  await expect(page.getByRole('heading', { name: 'Khuyến mại', exact: true })).toBeVisible();
  await expect(page.locator('main tbody')).toContainText('Giảm bộ ly nối');
  await moHd();
  await bamMo(ct(page).getByRole('button', { name: 'QUAT-NOI-1' }));
  await expect(hop(page)).toContainText('Đại lý quạt nối');
  await expect(hop(page)).toContainText('Phiếu sửa chữa của máy này');
  // Trên điện thoại chỉ bảng cuộn ngang, tên hộp và nút đóng đứng yên.
  const rong = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await tranNgang(page)).toBe(false);
  await page.setViewportSize(rong);
  await page.keyboard.press('Escape');
  await page.goto(`/hang-hoa?q=${bo.ma}`);
  await the(page, 'Dùng ở đâu');
  await expect(ct(page).getByRole('link', { name: 'Giảm bộ ly nối' })).toBeVisible();
  // Hàng chưa bán lần nào nhưng đang có khuyến mại: bấm Xóa thì app chỉ ra đang vướng ở chương trình nào.
  const thia = await hang(page, { ten: 'Thìa nối', gia_ban: 5_000, ton_dau: 0, gia_von_dau: 0 });
  await goi(page, 'post', '/api/khuyen-mai', { ten: 'Giảm thìa nối', pham_vi: 'hang', hang_hoa_id: thia.id, kieu: 'tien', muc: 1_000, tu_ngay: ngay(), den_ngay: ngay(3) }); // biome-ignore format: gọn
  await page.goto(`/hang-hoa?q=${thia.ma}`);
  await ct(page).getByRole('button', { name: 'Xóa', exact: true }).click();
  await hop(page).getByRole('button', { name: /Xóa/ }).click();
  await expect(page.getByText(/khuyến mại Giảm thìa nối/)).toBeVisible();
});

test('đợt voucher chỉ dùng ở chi nhánh đã xóa: chọn lại nơi dùng rồi mới gia hạn được, không tự thành dùng ở mọi nơi', async ({ page }) => {
  const cn = await goi(page, 'post', '/api/chi-nhanh', { ten: 'Quầy nối tạm' });
  const { id, ma_dot } = await goi(page, 'post', '/api/voucher/dot', { ten: 'Đợt nối cũ', giam: 5_000, tu_ngay: ngay(-5), den_ngay: ngay(-1), so_luong: 1, chi_nhanh_ids: [cn.id] }); // biome-ignore format: gọn
  await goi(page, 'delete', `/api/chi-nhanh/${cn.id}`);
  await page.goto(`/voucher?dot=${ma_dot}`);
  await page.getByRole('button', { name: 'Đợt nối cũ' }).click();
  await expect(hop(page).getByText('Chọn ít nhất một chi nhánh')).toBeVisible();
  await hop(page).getByLabel(/^Đến hết ngày/).fill(ngay(5)); // biome-ignore format: gọn
  const luu = hop(page).getByRole('button', { name: 'Lưu' });
  await expect(luu).toBeDisabled();
  await hop(page).getByLabel('Mọi chi nhánh').check();
  await luu.click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const { dong } = await goi(page, 'get', `/api/voucher/dot?q=${ma_dot}`);
  expect(dong).toMatchObject([{ id, chi_nhanh_ids: null, den_ngay: ngay(5) }]);
});

test('người không được mở thì chỉ thấy chữ, không thấy chỗ bấm; điện thoại không tràn ngang', async ({ page, browser, baseURL }) => {
  const h = await hang(page, { ten: 'Khay nối quyền', gia_ban: 30_000, ton_dau: 10 });
  const n = await nguoi(page, 'ncc', 'Xưởng khay nối');
  const pn = await goi(page, 'post', '/api/nhap-hang', { khoa_lap: khoa(), ncc_id: n.id, hoan_thanh: true, da_tra: 0, dong: [{ don_vi_id: h.dv, so_luong: 4, don_gia: 12_000 }] }); // biome-ignore format: gọn
  const kho = await (await browser.newContext({ baseURL, locale: 'vi-VN', viewport: { width: 390, height: 844 }, extraHTTPHeaders: { 'x-forwarded-for': '10.251.7.7' } })).newPage(); // biome-ignore format: gọn
  await vao(kho, 'thukho');
  await kho.goto(`/hang-hoa?q=${h.ma}`);
  await ct(kho).getByRole('tab', { name: 'Thẻ kho' }).click();
  // Thủ kho lập được phiếu nhập nên mở được phiếu và nhà cung cấp, nhưng không có quyền xem sổ quỹ, khuyến mại.
  await ct(kho).getByRole('button', { name: pn.ma }).click();
  await expect(hop(kho).getByRole('link', { name: 'Xưởng khay nối' })).toBeVisible();
  expect(await tranNgang(kho)).toBe(false);
  await kho.context().close();
  const tn = await (await browser.newContext({ baseURL, locale: 'vi-VN', extraHTTPHeaders: { 'x-forwarded-for': '10.251.7.8' } })).newPage();
  await vao(tn, 'thungan');
  await tn.goto(`/hang-hoa?q=${h.ma}`);
  await ct(tn).getByRole('tab', { name: 'Thẻ kho' }).click();
  const dong = ct(tn).locator('tbody tr', { hasText: pn.ma });
  await expect(dong).toBeVisible();
  await expect(dong.getByRole('button')).toHaveCount(0);
  await expect(dong.getByRole('link')).toHaveCount(0);
  // Khách mua của người bán khác: thu ngân phải biết bảng chỉ tính phiếu của mình, và vì sao mã trong sổ nợ bấm vào mà không xem được.
  const k = await nguoi(page, 'khach', 'Cô Nối Hai Quầy');
  const hd = await ban(page, [{ don_vi_id: h.dv, so_luong: 1, don_gia: 30_000 }], { khach_id: k.id });
  await tn.goto(`/doi-tac/khach?q=${k.ma}`);
  await ct(tn).getByRole('tab', { name: 'Hàng đã mua' }).click();
  await expect(ct(tn).getByText('Chỉ tính phiếu của bạn')).toBeVisible();
  await expect(ct(tn).getByText('Không có phiếu nào của bạn')).toBeVisible();
  await ct(tn).getByRole('tab', { name: 'Nợ cần thu' }).click();
  await ct(tn).getByRole('button', { name: hd.ma }).click();
  await expect(hop(tn)).toContainText('Phiếu này do người khác lập');
  await tn.context().close();
});

test('được xem báo cáo mà không được xem giá nhập: nợ của khách bấm mở được, nợ của nhà cung cấp chỉ là chữ', async ({ page, browser, baseURL }) => {
  const h = await hang(page, { ten: 'Rổ nối nợ', gia_ban: 31_000, ton_dau: 5 });
  const [n, k] = [await nguoi(page, 'ncc', 'Xưởng rổ nối'), await nguoi(page, 'khach', 'Cô Rổ Nối')];
  await goi(page, 'post', '/api/nhap-hang', { khoa_lap: khoa(), ncc_id: n.id, hoan_thanh: true, da_tra: 0, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 11_000 }] }); // biome-ignore format: gọn
  await ban(page, [{ don_vi_id: h.dv, so_luong: 1, don_gia: 31_000 }], { khach_id: k.id });
  const soNut = async (p: Page) => {
    await p.goto('/bao-cao/cong-no');
    await p.getByText('Bộ lọc', { exact: true }).click();
    const dem: number[] = [];
    for (const [loai, nhan, ma, tien] of [
      ['khach', 'Tên, mã khách', k.ma, '31.000'],
      ['ncc', 'Tên, mã nhà cung cấp', n.ma, '22.000'],
    ] as const) {
      await p.getByLabel('Công nợ của').selectOption(loai);
      await p.getByLabel(nhan).fill(ma);
      const dong = p.locator('main tbody tr', { hasText: ma });
      await expect(dong).toContainText(tien);
      dem.push(await dong.getByRole('button', { name: tien }).count());
    }
    return dem;
  };
  // Nợ tăng trong kỳ và nợ cuối kỳ.
  expect(await soNut(page)).toEqual([2, 2]);
  const cn = (await goi(page, 'get', '/api/toi')).chi_nhanh[0].id;
  await goi(page, 'post', '/api/nguoi-dung', { ten_dang_nhap: 'noi-bao-cao', ten: 'Bạn Nối Báo Cáo', mat_khau: 'chaythu123', vai_tro: 'thu_ngan', chi_nhanh: [cn], quyen_them: ['bao_cao.xem'] }); // biome-ignore format: gọn
  const bc = await (await browser.newContext({ baseURL, locale: 'vi-VN', extraHTTPHeaders: { 'x-forwarded-for': '10.251.7.10' } })).newPage();
  await vao(bc, 'noi-bao-cao');
  expect(await soNut(bc)).toEqual([2, 0]);
  await bc.context().close();
});

test('phiếu thu chi: chỉ người hủy được mới thấy nút Hủy phiếu', async ({ page, browser, baseURL }) => {
  const kt = await (await browser.newContext({ baseURL, locale: 'vi-VN', extraHTTPHeaders: { 'x-forwarded-for': '10.251.7.9' } })).newPage();
  await vao(kt, 'ketoan');
  const lap = (p: Page) => goi(p, 'post', '/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien: 1_000, dien_giai: 'Mua dây nối', cho_quy_am: true }); // biome-ignore format: gọn
  const [cuaChu, cuaMinh] = [await lap(page), await lap(kt)];
  await kt.goto('/so-quy');
  for (const [p, so] of [
    [cuaChu, 0],
    [cuaMinh, 1],
  ] as const) {
    // biome-ignore format: gọn
    await kt.locator('tr.bam', { hasText: p.ma }).click();
    await expect(ct(kt).getByText('Mua dây nối')).toBeVisible();
    await expect(ct(kt).getByRole('button', { name: 'In', exact: true })).toBeVisible();
    await expect(ct(kt).getByRole('button', { name: 'Hủy phiếu' })).toHaveCount(so);
    await kt.locator('tr.bam', { hasText: p.ma }).click();
  }
  await kt.context().close();
});
