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
