// Đỡ chờ, đỡ bấm: danh sách ít đổi có sẵn ở ô chọn, mở hóa đơn cũ thì màn nói đang mở, sửa xong còn thiếu tiền thì bấm một nút là đủ, bỏ chốt lương xong thì báo.
import type { Page } from '@playwright/test';
import { expect, goi, soiMan, test, them, tranNgang, vao } from './giup.ts';
import { ban, hang, hop, ngay, nguoi } from './giup-noi.ts';

test.beforeEach(async ({ page }) => vao(page));

/** Đi bằng menu như người dùng: trang không tải lại từ đầu. */
const menu = async (page: Page, nhom: string, muc: string) => {
  const thanh = page.getByRole('navigation', { name: 'Menu chính' });
  await thanh.getByRole('button', { name: nhom, exact: true }).click();
  await thanh.getByRole('link', { name: muc, exact: true }).click();
};

test('mở lại hộp chuyển quỹ thì có sẵn danh sách quỹ, không hỏi lại; vừa thêm tài khoản ở máy này thì hộp có ngay', async ({ page }) => {
  let hoi = 0;
  page.on('request', (r) => void (r.method() === 'GET' && r.url().endsWith('/api/tai-khoan-quy') && hoi++));
  const quy = hop(page).getByLabel('Từ quỹ').locator('option');
  const mo = () => page.getByRole('button', { name: 'Chuyển quỹ' }).click();
  await page.goto('/so-quy');
  await mo();
  await expect(quy).not.toHaveCount(1);
  const co = await quy.count();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await mo();
  await expect(quy).toHaveCount(co);
  expect(hoi).toBe(1);
  await page.keyboard.press('Escape');

  const ten = `NH nhớ ${Date.now() % 100_000}`;
  await page.getByRole('navigation', { name: 'Menu chính' }).getByRole('link', { name: 'Thiết lập', exact: true }).click();
  await page.getByRole('link', { name: 'Tài khoản ngân hàng' }).click();
  await page.getByRole('button', { name: 'Thêm tài khoản' }).click();
  await hop(page).getByLabel('Tên hiển thị').fill(ten);
  await hop(page)
    .getByLabel('Số tài khoản', { exact: true })
    .fill(`8${Date.now() % 100_000_000}`);
  await hop(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('Đã lưu tài khoản')).toBeVisible();
  await menu(page, 'Sổ quỹ', 'Sổ quỹ');
  await mo();
  await expect(quy).toHaveCount(co + 1);
  await expect(quy.filter({ hasText: ten })).toHaveCount(1);
  expect(hoi).toBe(2);
});

test('mở hóa đơn cũ để sửa lúc mạng chậm thì màn bán nói đang mở; thêm số lượng thì một nút thu thêm cho đủ', async ({ page }) => {
  const so = Date.now() % 1_000_000;
  const h = await hang(page, { ten: `Xô thu thêm ${so}`, gia_ban: 50_000, ton_dau: 20 });
  const hd = await ban(page, [{ don_vi_id: h.dv, so_luong: 1, don_gia: 50_000 }], { thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: 50_000 }] });
  let tha = () => {};
  const cho = new Promise<void>((r) => {
    tha = r;
  });
  await page.route(`**/api/chung-tu/${hd.id}`, async (r) => (await cho, r.continue()));
  await page.goto(`/ban-hang?sua=${hd.id}`);
  const dang = page.getByText('Đang mở phiếu, đợi một chút');
  await expect(dang).toBeVisible();
  await expect(page.getByText('Giỏ hàng trống')).toHaveCount(0);
  expect(await soiMan(page)).toEqual([]);
  tha();
  await expect(page.locator('[data-tong]')).toHaveText('50.000');
  await expect(dang).toHaveCount(0);
  const them = page.getByRole('button', { name: /^Khách trả thêm/ });
  await expect(them).toHaveCount(0);
  await page.getByLabel(`Số lượng ${h.ten}`).fill('3');
  // Nút phải thấy ngay, không cuộn mới có: Playwright tự cuộn khi bấm nên phải hỏi riêng chỗ này.
  const thayNgay = () =>
    them.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [768, 1024],
    [1024, 700],
    [1366, 657],
    [1920, 1080],
    [1280, 720],
  ] as const) {
    // biome-ignore format: gọn
    await page.setViewportSize({ width, height });
    await expect(them).toHaveText('Khách trả thêm 100.000 đ cho đủ');
    await expect.poll(thayNgay, `màn ${width}x${height}`).toBe(true);
    if (width < 400) expect([await soiMan(page), await tranNgang(page)]).toEqual([[], false]);
  }
  await them.dblclick();
  await expect(page.getByLabel('Khách đưa', { exact: true })).toHaveValue('150.000');
  await expect(them).toHaveCount(0);
  await page
    .getByRole('button', { name: /^Thanh toán/ })
    .first()
    .click();
  await expect(page.getByText(`Đã bán ${hd.ma}.01, 150.000 đ`)).toBeVisible();
  const quy = (await goi<{ dong: { ma: string; so_tien: number; chieu: string; phuong_thuc: string }[] }>(page, 'get', `/api/so-quy?quy=tat_ca&q=${hd.ma}.01`)).dong; // biome-ignore format: gọn
  expect(quy.map((q) => [q.chieu, q.phuong_thuc, Number(q.so_tien)])).toEqual([['thu', 'chuyen_khoan', 150_000]]);
});

test('bấm nút trên màn bán khi đơn đặt chưa mở xong: hộp Giao hàng tự điền theo đơn, hộp khác thì đóng, không ghi nhầm sang đơn', async ({
  page,
}) => {
  const so = Date.now() % 1_000_000;
  const h = await hang(page, { ten: `Thùng giao ${so}`, gia_ban: 50_000, ton_dau: 20 });
  const cu = await hang(page, { ten: `Món khách trước ${so}`, gia_ban: 30_000, ton_dau: 20 });
  const k = await nguoi(page, 'khach', `Khách đặt giao ${so}`);
  const ben = await nguoi(page, 'giao_hang', `Xe ôm ${so}`);
  const giao_dat = { nguoi_nhan: 'Chị Mẫu', dia_chi: '9 Ngõ Thử', doi_tac_id: ben.id, phi: 15_000, ma_van_don: `VD${so}` };
  const don = await goi<{ id: string; ma: string }>(page, 'post', '/api/dat-hang', {
    khoa_lap: crypto.randomUUID(),
    doi_tac_id: k.id,
    giao_dat,
    dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 50_000 }],
  });
  await page.goto('/ban-hang');
  await them(page, cu.ten);
  await expect(page.locator('[data-tong]')).toHaveText('30.000');
  let cho = Promise.resolve();
  await page.route(`**/api/chung-tu/${don.id}`, async (r) => (await cho, r.continue()));
  const mo = async (nut: () => Promise<void>, ten: string) => {
    let tha = () => {};
    cho = new Promise<void>((x) => {
      tha = x;
    });
    await page.goto(`/ban-hang?don=${don.id}`);
    await expect(page.getByText('Đang mở phiếu, đợi một chút')).toBeVisible();
    await nut();
    await expect(page.getByRole('dialog', { name: ten })).toBeVisible();
    tha();
    await expect(page.locator('[data-tong]')).toHaveText('100.000');
  };
  // Nút của hộp Giao hàng nằm ngay chỗ người ta định bấm tiếp sau khi bấm Giao hàng ở đơn.
  await mo(() => page.getByRole('button', { name: 'Giao hàng tận nơi' }).click(), 'Giao hàng');
  await expect(hop(page).getByLabel('Người nhận', { exact: true })).toHaveValue('Chị Mẫu');
  await expect(hop(page).getByLabel('Bên giao hàng')).toHaveValue(ben.id);
  await expect(hop(page).getByLabel('Mã vận đơn')).toHaveValue(`VD${so}`);
  await expect(hop(page).getByLabel('Phí cửa hàng trả bên giao')).toHaveValue('15.000');
  await page.keyboard.press('Escape');

  // Hộp Giảm giá mở cho hóa đơn trước: đơn về thì hộp đóng, đơn không bị giảm theo.
  await mo(() => page.keyboard.press('F6'), 'Giảm giá hóa đơn');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.getByText(`Đang giao hàng cho đơn ${don.ma}`)).toBeVisible();
});

test('hóa đơn cũ mở không được thì báo lỗi, màn bán trở lại như thường', async ({ page }) => {
  await page.goto(`/ban-hang?sua=${crypto.randomUUID()}`);
  await expect(page.locator('.bao')).toContainText('Không thấy chứng từ');
  await expect(page.getByText('Giỏ hàng trống')).toBeVisible();
  await expect(page.getByText('Đang mở phiếu, đợi một chút')).toHaveCount(0);
});

test('khách có tên thì để nợ cũng được, nút thu thêm chỉ mời chứ không tự ghi đã thu', async ({ page }) => {
  const so = Date.now() % 1_000_000;
  const h = await hang(page, { ten: `Gáo để nợ ${so}`, gia_ban: 20_000, ton_dau: 20 });
  const k = await nguoi(page, 'khach', `Khách để nợ ${so}`);
  const hd = await ban(page, [{ don_vi_id: h.dv, so_luong: 1, don_gia: 20_000 }], {
    khach_id: k.id,
    thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 20_000 }],
  });
  await page.goto(`/ban-hang?sua=${hd.id}`);
  await expect(page.locator('[data-tong]')).toHaveText('20.000');
  await page.getByLabel(`Số lượng ${h.ten}`).fill('2');
  await expect(page.getByRole('button', { name: 'Khách trả thêm 20.000 đ cho đủ' })).toBeVisible();
  await page
    .getByRole('button', { name: /^Thanh toán/ })
    .first()
    .click();
  await expect(page.getByText(`Đã bán ${hd.ma}.01, 40.000 đ. Còn nợ 20.000 đ`)).toBeVisible();
});

test('bảng lương: bỏ chốt xong thì báo; xem tháng khác thì nói vì sao không có nút ứng tiền', async ({ page }) => {
  const so = Date.now() % 1_000_000;
  const { chi_nhanh } = await goi<{ chi_nhanh: { id: string }[] }>(page, 'get', '/api/toi');
  const nv = await goi<{ id: string }>(page, 'post', '/api/nhan-vien', { ten: `Thợ chốt ${so}`, chi_nhanh_id: chi_nhanh[0]!.id });
  const thang = ngay().slice(0, 7);
  await goi(page, 'post', `/api/nhan-vien/${nv.id}/chot-luong`, { thang, thuong: 0, phat: 0 });
  await page.goto('/nhan-vien/luong');
  const dong = page.locator('main tbody tr', { hasText: `Thợ chốt ${so}` });
  await dong.getByRole('button', { name: 'Bỏ chốt' }).click();
  await hop(page).getByRole('button', { name: 'Bỏ chốt' }).click();
  await expect(page.getByText(`Đã bỏ chốt lương của Thợ chốt ${so}`)).toBeVisible();
  await expect(dong.getByRole('button', { name: 'Ứng tiền' })).toBeVisible();
  const nhac = page.getByText('muốn ứng tiền thì chọn lại tháng này');
  await expect(nhac).toHaveCount(0);
  await page.getByLabel('Tháng', { exact: true }).fill(ngay(-40).slice(0, 7));
  await expect(nhac).toBeVisible();
  await expect(dong.getByRole('button', { name: 'Ứng tiền' })).toHaveCount(0);
});
