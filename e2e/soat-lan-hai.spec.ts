// Các hộp hỏi lại ở bản 1.0.2: mở ca trước khi bán, chi quá quỹ, hàng giao bị hoàn, khai tồn đầu theo quyền.
import { randomBytes } from 'node:crypto';
import { expect, goi, soiMan, taoHang, test, them, vao } from './giup.ts';

const uuid = () => crypto.randomUUID();
const rieng = (s: string) => `${s} ${randomBytes(3).toString('hex')}`;

test('bật dùng ca: bấm thanh toán khi chưa mở ca thì hộp Ca làm việc hiện ra, mở ca xong bán tiếp được giỏ cũ', async ({ page }) => {
  await vao(page);
  const ten = rieng('Món ca');
  await taoHang(page, { ten });
  await goi(page, 'put', '/api/thiet-lap', { bat_ca: true, xac_nhan_ban: true });
  try {
    await page.goto('/ban-hang');
    await them(page, ten);
    await page.keyboard.press('F9');
    await page.getByRole('button', { name: 'Đúng, ghi hóa đơn' }).click();
    const hop = page.getByRole('dialog', { name: 'Ca làm việc' });
    await expect(hop).toContainText('Bạn chưa mở ca');
    expect(await soiMan(page)).toEqual([]);
    await hop.getByLabel('Tiền có sẵn trong két').fill('200000');
    await hop.getByRole('button', { name: 'Mở ca' }).click();
    await expect(hop.getByText('Tiền mặt phải có')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(hop).toHaveCount(0);
    await page.keyboard.press('F9');
    await page.getByRole('button', { name: 'Đúng, ghi hóa đơn' }).click();
    await expect(page.getByText(/Đã bán HD\d+, 50\.000 đ/)).toBeVisible();
    await goi(page, 'post', '/api/ca/ket', { tien_dem: 250_000 });
  } finally {
    await goi(page, 'put', '/api/thiet-lap', { bat_ca: false, xac_nhan_ban: false });
  }
});

test('chi quá số trong quỹ: hỏi lại, quay lại thì còn nguyên phiếu đang gõ, vẫn chi thì tổng quan báo quỹ âm', async ({ page }) => {
  await vao(page);
  const nh = rieng('NH');
  const { id } = await goi(page, 'post', '/api/tai-khoan-quy', { loai: 'ngan_hang', ten: nh, so_tai_khoan: '0123456789', ngan_hang: '970436' });
  await page.goto('/so-quy');
  await page.getByRole('button', { name: /chi$/ }).click();
  const hop = page.getByRole('dialog');
  await hop.getByLabel(/^Số tiền/).fill('70000');
  await hop.getByLabel(/^Nội dung/).fill('Mua bao bì');
  await hop.getByLabel('Phương thức').selectOption('chuyen_khoan');
  await hop.getByLabel('Tài khoản').selectOption(id);
  await hop.getByRole('button', { name: 'Lưu phiếu' }).click();
  await expect(hop).toContainText(`Quỹ ${nh} theo sổ chỉ còn 0 đ. Chi 70.000 đ thì quỹ sẽ âm 70.000 đ`);
  expect(await soiMan(page)).toEqual([]);
  await hop.getByRole('button', { name: 'Quay lại' }).click();
  await expect(hop.getByLabel(/^Nội dung/)).toHaveValue('Mua bao bì');
  await expect(hop.getByLabel('Tài khoản')).toHaveValue(id);
  await hop.getByRole('button', { name: 'Lưu phiếu' }).click();
  await hop.getByRole('button', { name: 'Vẫn chi' }).click();
  await expect(page.getByText(/Đã lập PC\d+/)).toBeVisible();
  await expect(hop).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByRole('listitem').filter({ hasText: `Quỹ ${nh} đang âm` })).toContainText('-70.000 đ');
});

test('hàng giao bị hoàn: để xử lý sau thì được nhắc ở tổng quan, bấm hàng về đủ thì kho cộng lại và khách hết nợ', async ({ page }) => {
  await vao(page);
  const { id } = await taoHang(page, { ten: rieng('Món hoàn') });
  const h = await goi(page, 'get', `/api/hang-hoa/${id}`);
  const k = await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ten: rieng('Khách hoàn') });
  const lap = async () => {
    const hd = await goi(page, 'post', '/api/ban-hang', {
      khoa_lap: uuid(),
      khach_id: k.id,
      dong: [{ don_vi_id: h.don_vi_id, so_luong: 1, don_gia: 50_000 }],
      thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 20_000 }],
      giao: { nguoi_nhan: 'Bà Ba', dia_chi: 'Ấp 1' },
    });
    await goi(page, 'post', `/api/giao-hang/${hd.id}/trang-thai`, { trang_thai: 'dang_hoan' });
    return hd.ma as string;
  };
  const con = async () => [
    Number((await goi(page, 'get', `/api/hang-hoa/${id}`)).ton),
    (await goi(page, 'get', `/api/doi-tac/${k.id}/so-no`)).doi_tac.no,
  ];
  const hop = page.getByRole('dialog');
  const mo = async (ma: string) => {
    // Danh sách nạp lại sau khi gõ thì dòng đang mở bị đóng, nên đợi lọc xong rồi mới bấm.
    const loc = page.waitForResponse((r) => r.url().includes(`q=${ma}`));
    await page.getByRole('searchbox').first().fill(ma);
    await loc;
    await expect(page.locator('tr.bam')).toHaveCount(1);
    await page.locator('tr.bam', { hasText: ma }).click();
  };

  const mot = await lap();
  await page.goto('/giao-hang');
  await mo(mot);
  await page.getByRole('button', { name: 'Đã nhận lại hàng' }).click();
  await expect(hop).toContainText('Khách đã trả 20.000 đ, app ghi phiếu chi trả lại');
  expect(await soiMan(page)).toEqual([]);
  await hop.getByRole('button', { name: 'Thiếu hoặc hỏng, xử lý sau' }).click();
  await expect(page.getByText(`${mot}: đã hoàn`)).toBeVisible();
  expect(await con()).toEqual([9, 30_000]);
  await page.goto('/');
  await page.getByRole('link', { name: 'Hàng bị hoàn, chưa cộng lại kho' }).click();
  await expect(page.getByLabel('Tình trạng')).toHaveValue('cho_xu_ly');
  await mo(mot);
  await page.getByRole('button', { name: 'Hàng về đủ, cộng lại kho' }).click();
  await expect(hop.getByRole('button', { name: 'Thiếu hoặc hỏng, xử lý sau' })).toHaveCount(0);
  await hop.getByRole('button', { name: 'Về đủ, hủy hóa đơn' }).click();
  await expect(page.getByText(`Đã hủy ${mot}, hàng đã cộng lại kho`)).toBeVisible();
  expect(await con()).toEqual([10, 0]);

  const hai = await lap();
  await page.goto('/giao-hang');
  await mo(hai);
  await page.getByRole('button', { name: 'Đã nhận lại hàng' }).click();
  await hop.getByRole('button', { name: 'Về đủ, hủy hóa đơn' }).click();
  await expect(page.getByText(`Đã hủy ${hai}, hàng đã cộng lại kho`)).toBeVisible();
  expect(await con()).toEqual([10, 0]);
});

test('người chỉ được sửa hàng thì không thấy ô tồn đầu, giá vốn đầu', async ({ page }) => {
  await vao(page);
  const ten = `hang${randomBytes(4).toString('hex')}`;
  const mk = `mk-${randomBytes(8).toString('hex')}`;
  const cn = (await goi(page, 'get', '/api/toi')).chi_nhanh[0].id;
  await goi(page, 'post', '/api/nguoi-dung', {
    ten,
    ten_dang_nhap: ten,
    mat_khau: mk,
    vai_tro: 'thu_ngan',
    chi_nhanh: [cn],
    quyen_them: ['hang.xem', 'hang.sua'],
  });
  const mo = async () => {
    await page.goto('/hang-hoa');
    await page.getByRole('button', { name: 'Thêm hàng' }).click();
    await expect(page.getByLabel(/^Tên hàng/)).toBeVisible();
  };
  await mo();
  await expect(page.getByLabel('Tồn kho ban đầu')).toBeVisible();
  await goi(page, 'post', '/api/dang-xuat', {});
  await goi(page, 'post', '/api/dang-nhap', { ten_dang_nhap: ten, mat_khau: mk });
  await mo();
  await expect(page.getByLabel('Tồn kho ban đầu')).toHaveCount(0);
  await expect(page.getByLabel('Giá vốn ban đầu')).toHaveCount(0);
});

test('laptop màn thấp: nút Thanh toán luôn thấy; gõ khách ngay sau khi bán thì gợi ý không biến mất', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 620 });
  await vao(page);
  const ten = rieng('Món màn thấp');
  await taoHang(page, { ten });
  const khach = rieng('Khách gõ nhanh');
  await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ten: khach });
  await page.goto('/ban-hang');
  await them(page, ten);
  const nut = page.getByRole('complementary', { name: 'Thanh toán' }).getByRole('button', { name: /^Thanh toán/ });
  await expect(nut).toBeInViewport({ ratio: 1 });
  expect(await soiMan(page)).toEqual([]);
  await nut.click();
  await expect(page.getByText(/Đã bán HD\d+/)).toBeVisible();
  await page.getByRole('combobox', { name: /Tìm khách/ }).fill(khach);
  await page.waitForTimeout(1500);
  await expect(page.getByRole('option', { name: khach })).toBeVisible();
});

test('nhập hàng còn nợ mà chưa chọn nhà cung cấp thì được báo ngay trên phiếu, trả đủ thì nhập được', async ({ page }) => {
  await vao(page);
  const ten = rieng('Hàng nhập');
  await taoHang(page, { ten });
  await page.goto('/phieu/PN/lap');
  await page.getByRole('combobox', { name: /^Tìm hàng/ }).fill(ten);
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByLabel(`Giá nhập ${ten}`).fill('10000');
  const nut = page.getByRole('button', { name: 'Nhập hàng', exact: true });
  await expect(page.getByText('Còn nợ tiền hàng thì phải chọn nhà cung cấp')).toBeVisible();
  await expect(nut).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Lưu tạm' })).toBeEnabled();
  await page.getByRole('button', { name: 'Trả đủ' }).click();
  await expect(nut).toBeEnabled();
});

test('sửa hóa đơn có voucher thì voucher còn trên màn, không biến thành giảm tay', async ({ page }) => {
  await vao(page);
  const { id } = await taoHang(page, { ten: rieng('Hàng voucher'), gia_ban: 200_000 });
  const h = await goi(page, 'get', `/api/hang-hoa/${id}`);
  const dau = `S${randomBytes(3).toString('hex')}`.toUpperCase();
  await goi(page, 'post', '/api/voucher', { so_luong: 1, dau, giam: 20_000, don_tu: 0, den_ngay: '2099-12-31' });
  const ma = (await goi(page, 'get', `/api/voucher?q=${dau}`)).dong[0].ma;
  const hd = await goi(page, 'post', '/api/ban-hang', {
    khoa_lap: crypto.randomUUID(),
    giam_gia: 20_000,
    voucher: ma,
    thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 180_000 }],
    dong: [{ don_vi_id: h.don_vi_id, so_luong: 1, don_gia: 200_000 }],
  });
  await page.goto(`/ban-hang?sua=${hd.id}`);
  await expect(page.getByText(`${ma}, giảm 20.000`)).toBeVisible();
  await expect(page.locator('[data-tong]')).toHaveText('180.000');
  await expect(page.getByText(/Giữ mức giảm/)).toHaveCount(0);
  await page.goto(`/ban-hang?chep=${hd.id}`);
  await expect(page.locator('[data-tong]')).toHaveText('200.000');
});

test('gõ liền tay: phiếu mở ra là gõ được, lưu và thêm tiếp về ô tên, Enter lưu hộp ngắn, giá sỉ Enter xuống dòng', async ({ page }) => {
  await vao(page);
  await page.goto('/phieu/KK/lap');
  await expect(page.getByRole('combobox', { name: /^Tìm hàng/ })).toBeFocused();
  await page.goto('/hang-hoa');
  await page.getByRole('button', { name: 'Thêm hàng' }).click();
  const hai = rieng('Gõ liền');
  const si = rieng('Sỉ');
  for (const so of [1, 2]) {
    await expect(page.getByLabel(/^Tên hàng/)).toBeFocused();
    await page.keyboard.type(`${hai} ${so}`);
    await page.getByLabel(/^Đơn vị cơ bản/).fill('cái');
    await page.getByRole('button', { name: 'Lưu và thêm tiếp' }).click();
    await expect(page.getByText(`Đã thêm ${hai} ${so}`)).toBeVisible();
  }
  await page.goto('/bang-gia');
  await page.getByRole('button', { name: 'Thêm bảng giá' }).click();
  await page.getByLabel('Tên bảng giá').fill(si);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByPlaceholder('Tìm hàng').fill(hai);
  const o = (so: number) => page.getByLabel(`Giá ${hai} ${so} cái`);
  await expect(o(2)).toBeVisible();
  await o(1).click();
  await page.keyboard.type('1000');
  await page.keyboard.press('Enter');
  await expect(o(2)).toBeFocused();
  await page.keyboard.type('2000');
  await page.keyboard.press('Enter');
  await expect(page.getByText(`Đã lưu giá ${hai} 2`)).toBeVisible();
  await page.reload();
  await page.getByLabel('Bảng giá').selectOption({ label: si });
  await page.getByPlaceholder('Tìm hàng').fill(hai);
  await expect(o(1)).toHaveValue('1.000');
  await expect(o(2)).toHaveValue('2.000');
});

test('hộp xác nhận báo lỗi ngay trong hộp; chia hai cách trả thì cách thứ hai tự nhận phần còn lại', async ({ page }) => {
  await vao(page);
  const ten = rieng('Hàng chia tiền');
  await taoHang(page, { ten, gia_ban: 100_000 });
  await page.goto('/phieu/XH/lap');
  await page.getByRole('combobox', { name: /^Tìm hàng/ }).fill(ten);
  await page.locator('.goi-y [role=option]').first().click();
  await page.getByLabel(`Số lượng ${ten}`).fill('99999');
  await page.getByLabel(/^Lý do xuất/).fill('Hàng hỏng');
  await page.getByRole('button', { name: 'Xuất hủy', exact: true }).click();
  const hop = page.getByRole('dialog');
  await hop.getByRole('button', { name: 'Xuất hủy' }).click();
  await expect(hop.getByRole('alert')).toContainText(ten);
  await hop.getByRole('button', { name: 'Quay lại' }).click();
  page.on('dialog', (d) => void d.accept());
  await page.goto('/ban-hang');
  await them(page, ten);
  await page.getByRole('button', { name: 'Chia nhiều phương thức' }).click();
  const dua = page.getByLabel('Khách đưa');
  await dua.first().fill('30000');
  await expect(dua.nth(1)).toHaveValue('70.000');
  await dua.nth(1).fill('50000');
  await dua.first().fill('60000');
  await expect(dua.nth(1)).toHaveValue('50.000');
});

test('đối soát lệch hơn 100 chỗ: hiện đủ số chỗ lệch và nói rõ đang xem 100 chỗ lệch nhiều nhất', async ({ page }) => {
  await vao(page);
  await page.route('**/api/doi-soat?**', async (r) => {
    const d = await (await r.fetch()).json();
    const lech = Array.from({ length: 100 }, (_, i) => ({ ten: `KH${9000 - i}`, so_sach: String(2000 - i), chung_tu: '0' }));
    d.muc = d.muc.map((m: { ma: string }) => (m.ma === 'diem' ? { ...m, so_lech: 1234, lech } : m));
    await r.fulfill({ json: d });
  });
  await page.goto('/bao-cao/doi-soat');
  await expect(page.getByText('Lệch 1.234 chỗ')).toBeVisible();
  await expect(page.getByText('(hiện 100 chỗ lệch nhiều nhất)')).toBeVisible();
  await expect(page.locator('main li').first()).toHaveText('KH9000: sổ 2.000, chứng từ 0');
});

test('hàng có hơn 300 lô: hộp chọn lô nói rõ đang xem 300 lô, gõ số lô thì lấy được lô nằm ngoài', async ({ page }) => {
  await vao(page);
  const ten = rieng('Món nhiều lô');
  const { id } = await taoHang(page, { ten, theo_doi: 'lo' });
  const dv = (await goi(page, 'get', `/api/hang-hoa/${id}`)).don_vi_id;
  const lo = Array.from({ length: 305 }, (_, i) => ({
    so_lo: `L${1000 + i}`,
    han_dung: new Date(Date.now() + (100 + i) * 86_400_000).toISOString().slice(0, 10),
    so_luong: 1,
  }));
  const nhap = { khoa_lap: uuid(), hoan_thanh: true, cho_quy_am: true, da_tra: 305_000, dong: [{ don_vi_id: dv, so_luong: 305, don_gia: 1000, lo }] };
  await goi(page, 'post', '/api/nhap-hang', nhap);
  await page.goto('/ban-hang');
  await them(page, ten);
  await page.getByRole('button', { name: `Lô của ${ten}` }).click();
  const hop = page.getByRole('dialog', { name: /^Chọn lô/ });
  await expect(hop).toContainText('Đang hiện 300 trong 305 lô. Gõ số lô vào ô tìm ở trên để thấy lô khác.');
  await expect(hop.getByLabel('Lấy từ lô L1304')).toHaveCount(0);
  expect(await soiMan(page)).toEqual([]);
  await hop.getByLabel('Quét hoặc tìm').fill('l1304');
  await expect(hop.getByText('Đang hiện 300')).toHaveCount(0);
  await hop.getByLabel('Lấy từ lô L1304').fill('1');
  await hop.getByRole('button', { name: /^Xong, tổng 1 / }).click();
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+/)).toBeVisible();
  const con: { so_lo: string }[] = await goi(page, 'get', `/api/hang-hoa/${id}/lo`);
  expect(con.map((l) => l.so_lo)).toEqual(lo.slice(0, 304).map((l) => l.so_lo));
});
