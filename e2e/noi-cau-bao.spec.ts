// Câu máy trả lời sau một cú bấm: mã phiếu, tên hàng, tên người nằm trong câu cũng bấm mở được, để làm tiếp việc máy vừa nhắc.
import { expect, goi, soiMan, test, vao } from './giup.ts';
import { bamMo, ban, ct, hang, hop, khoa, ngay } from './giup-noi.ts';

test.beforeEach(async ({ page }) => vao(page));

test('máy bảo phải hủy phiếu khác trước thì mở thẳng phiếu đó từ câu báo, hủy xong quay lại hủy tiếp', async ({ page }) => {
  const h = await hang(page, { ten: 'Ly báo', gia_ban: 20_000, ton_dau: 9 });
  const hd = await ban(page, [{ don_vi_id: h.dv, so_luong: 3, don_gia: 20_000 }], { thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 60_000 }] });
  const { dong } = await goi(page, 'get', `/api/chung-tu/${hd.id}`);
  const th = await goi(page, 'post', '/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, cho_quy_am: true, dong: [{ dong_goc_id: dong[0].id, so_luong: 1 }] }); // biome-ignore format: gọn
  await page.goto('/phieu/HD');
  await page.locator('tr.bam', { hasText: hd.ma }).click();
  await ct(page).getByRole('button', { name: 'Hủy phiếu' }).click();
  const huy = async () => {
    await hop(page)
      .getByLabel(/^Lý do/)
      .fill('Lập nhầm bài báo');
    await hop(page).getByRole('button', { name: 'Hủy phiếu' }).click();
  };
  await huy();
  const loi = hop(page).getByRole('alert');
  await expect(loi).toContainText(`${hd.ma} đã có phiếu ${th.ma}. Hủy phiếu đó trước`);
  await bamMo(loi.getByRole('button', { name: th.ma }));
  expect(await soiMan(page)).toEqual([]);
  await hop(page).getByRole('button', { name: 'Hủy phiếu' }).click();
  await huy();
  // Còn hộp phiếu trả và hộp hỏi hủy hóa đơn. Đóng hộp phiếu trả thì về đúng câu hỏi đang dở.
  await expect(page.locator('dialog[open]')).toHaveCount(2);
  await expect(hop(page)).toContainText('Đã hủy');
  await page.keyboard.press('Escape');
  await huy();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  // Câu báo đã xong cũng có mã bấm được.
  const bao = page.locator('.bao').getByRole('status');
  await expect(bao).toHaveText(`Đã hủy ${hd.ma}`);
  await bamMo(bao.getByRole('button', { name: hd.ma }));
  await expect(hop(page)).toContainText('Lập nhầm bài báo');
});

test('làm một việc cho nhiều hàng, hàng nào chưa làm được thì bấm tên mở được hàng đó', async ({ page }) => {
  const h = await hang(page, { ten: 'Tô báo có bán', gia_ban: 10_000, ton_dau: 5 });
  await hang(page, { ten: 'Tô báo trống', gia_ban: 10_000, ton_dau: 0, gia_von_dau: 0 });
  await page.goto('/hang-hoa?q=to bao');
  for (const t of ['Tô báo có bán', 'Tô báo trống']) await page.locator('main tr', { hasText: t }).getByRole('checkbox').first().check();
  await page.getByLabel('Việc khác với hàng đã chọn').selectOption('xoa');
  await hop(page).getByRole('button', { name: 'Xóa', exact: true }).click();
  await expect(hop(page)).toContainText('1 hàng chưa làm được');
  await expect(hop(page)).toContainText('Hàng đã có giao dịch nên không xóa được');
  await hop(page).getByRole('link', { name: 'Tô báo có bán' }).click();
  await expect(page).toHaveURL(new RegExp(`/hang-hoa\\?q=${h.ma}$`));
  await expect(page.locator('main tr.bam')).toHaveCount(1);
  await expect(page.locator('main tr.bam')).toContainText('Tô báo có bán');
  await expect(ct(page)).toBeVisible();
});

test('từ ca làm việc xem ai làm ca đó; chấm công cả tuần bỏ qua ai thì bấm tên mở hồ sơ', async ({ page }) => {
  const chi_nhanh_id = (await goi(page, 'get', '/api/chi-nhanh'))[0].id;
  const nv = await goi<{ id: string }>(page, 'post', '/api/nhan-vien', { ten: 'Chú Báo Ca', chi_nhanh_id });
  const ca = await goi<{ id: string }>(page, 'post', '/api/ca-truc', { ten: 'Ca báo sáng', bat_dau: '07:00', ket_thuc: '11:00', cong: 0.5 });
  const sau = await goi<{ id: string }>(page, 'post', '/api/nhan-vien', { ten: 'Chú Báo Sau', chi_nhanh_id });
  await goi(page, 'post', '/api/nhan-vien', { ten: 'Chú Báo Nghỉ', chi_nhanh_id });
  await goi(page, 'put', '/api/nhan-vien/cham-cong', { nhan_vien_id: nv.id, ngay: ngay(), loai: 'lam', cong: 1 });
  await goi(page, 'post', '/api/lich-lam', { nhan_vien: [nv.id], ca_id: ca.id, ngay: [ngay()] });
  // Người mới xếp cho tuần sau, chưa tới ngày, thì mở tuần đó cũng phải thấy.
  await goi(page, 'post', '/api/lich-lam', { nhan_vien: [sau.id], ca_id: ca.id, ngay: [ngay(7)] });
  await page.goto('/nhan-vien/ca');
  await page.locator('main tr', { hasText: 'Ca báo sáng' }).getByRole('link', { name: 'Xem ai làm ca này' }).click();
  await expect(page.getByLabel('Ca làm việc')).toHaveValue(ca.id);
  const bang = page.locator('main table.lich tbody');
  await expect(bang).toContainText('Chú Báo Ca');
  await expect(bang).not.toContainText('Chú Báo Nghỉ');
  await page.getByRole('button', { name: 'Tuần sau' }).click();
  await expect(bang).toContainText('Chú Báo Sau');
  await expect(bang).not.toContainText('Chú Báo Ca');
  await page.getByRole('button', { name: 'Tuần trước' }).click();
  await expect(bang).toContainText('Chú Báo Ca');
  await page.getByLabel('Ca làm việc').selectOption('');
  await expect(bang).toContainText('Chú Báo Nghỉ');
  await page.getByRole('button', { name: 'Chấm đủ công cả tuần' }).click();
  const cau = page.getByText('Đã bỏ qua vì ngày đó đã chấm công rồi');
  await expect(cau).toContainText('Chú Báo Ca 1 buổi');
  expect(await soiMan(page)).toEqual([]);
  await cau.getByRole('link', { name: 'Chú Báo Ca' }).click();
  await expect(page).toHaveURL(/\/nhan-vien\/ho-so\?q=NV/);
  await expect(page.locator('main')).toContainText('Chú Báo Ca');
});

test('từ danh sách người dùng xem riêng máy và báo động của một người', async ({ page }) => {
  const [t] = await goi<{ ten: string }[]>(page, 'get', '/api/nguoi-dung').then((ds) => ds.filter((d) => /Chủ/.test(d.ten)));
  await page.goto('/thiet-lap/nguoi-dung');
  await page.locator('main tr', { hasText: t!.ten }).getByRole('link', { name: 'Máy đang dùng' }).click();
  await expect(page.getByText(`Đang xem riêng máy và báo động của ${t!.ten}`)).toBeVisible();
  await page.getByRole('link', { name: 'Xem của mọi người' }).click();
  await expect(page.getByText('Đang xem riêng máy')).toHaveCount(0);
  expect(await soiMan(page)).toEqual([]);
});

test('đang nhập dở mà máy báo lỗi: tắt được câu báo ngay trên hộp, bấm hai lần liền cũng không mất phần đang gõ', async ({ page }) => {
  const h = await hang(page, { ten: 'Chén báo', gia_ban: 10_000, ton_dau: 1 });
  for (const man of [
    { width: 1366, height: 700 },
    { width: 390, height: 700 },
  ]) {
    await page.setViewportSize(man);
    await page.goto('/hang-hoa');
    await page.getByRole('button', { name: 'Thêm hàng' }).click();
    const o = hop(page);
    await o.getByLabel(/^Tên hàng/).fill('Chén đang gõ');
    await o.getByText('Thêm thông tin').click();
    await o
      .getByLabel(/^Mã hàng/)
      .first()
      .fill(h.ma);
    await o.getByRole('button', { name: 'Lưu', exact: true }).click();
    const bao = page.locator('.bao').getByRole('alert');
    await expect(bao).toContainText(`Mã hàng đã có: ${h.ma}`);
    // Mở mã này là sang trang khác, bỏ mất phần đang gõ, nên lúc này nó chỉ là chữ.
    await expect(bao.getByRole('link')).toHaveCount(0);
    expect(await soiMan(page)).toEqual([]);
    // Bấm theo vị trí như người dùng bấm: trên điện thoại câu báo nằm đè lên nút đóng hộp.
    await o.evaluate((d) => d.scrollTo(0, 0));
    const nut = (await bao.getByRole('button', { name: 'Tắt câu báo' }).boundingBox())!;
    await page.mouse.dblclick(nut.x + nut.width / 2, nut.y + nut.height / 2);
    // Để yên thì câu báo cũng tự tắt sau 8 giây, nên chỉ đợi ngắn.
    await expect(bao).toHaveCount(0, { timeout: 2_000 });
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await expect(o.getByLabel(/^Tên hàng/)).toHaveValue('Chén đang gõ');
  }
});

test('ngừng bán một món còn nằm trong combo và khuyến mại: máy nói rõ ở đâu, bấm mã là mở', async ({ page }) => {
  const ly = await hang(page, { ten: 'Ly lẻ báo', gia_ban: 10_000, ton_dau: 5 });
  const bo = await hang(page, { ten: 'Bộ ly báo', loai: 'combo', gia_ban: 18_000, ton_dau: 0, gia_von_dau: 0, thanh_phan: [{ hang_hoa_id: ly.id, so_luong: 2 }] }); // biome-ignore format: gọn
  // Chưa tới ngày chạy nên không đụng tới hóa đơn của bài khác, nhưng vẫn tính là nơi đang dùng.
  await goi(page, 'post', '/api/khuyen-mai', { ma: 'KMBAO1', ten: 'Tặng ly', pham_vi: 'hoa_don', hinh_thuc: 'tang_hang', tu_ngay: ngay(3), den_ngay: ngay(5), bac: [{ tien_tu: 900_000, qua: [ly.dv] }] }); // biome-ignore format: gọn
  const roi = await hang(page, { ten: 'Ly rời báo', gia_ban: 10_000, ton_dau: 5 });
  const ngung = async (h: { ma: string }) => {
    await page.goto(`/hang-hoa?q=${h.ma}`);
    await ct(page).getByRole('button', { name: 'Ngừng bán' }).click();
  };
  const bao = page.locator('.bao').getByRole('status');
  await ngung(roi);
  await expect(bao).toHaveText('Đã ngừng bán');
  await ngung(ly);
  await expect(bao).toHaveText(`Đã ngừng bán. Món này còn nằm trong combo ${bo.ma}, khuyến mại KMBAO1. Bấm vào mã để mở`);
  await expect(bao.getByRole('link', { name: 'KMBAO1' })).toBeVisible();
  await bao.getByRole('link', { name: bo.ma }).click();
  await expect(page).toHaveURL(new RegExp(`/hang-hoa\\?q=${bo.ma}$`));
  await expect(ct(page)).toContainText('Ly lẻ báo');
});
