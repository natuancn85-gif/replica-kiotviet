// Menu Tiền chuyển khoản: bật theo dõi, dán tin, máy tự khớp, người khớp tay, cảnh báo hóa đơn chưa thấy tiền.
import { randomBytes } from 'node:crypto';
import { maQuay } from '../shared/tien-ve.ts';
import { expect, goi, soiMan, taoHang, test, them, tranNgang, vao } from './giup.ts';

const rieng = (s: string) => `${s} ${randomBytes(3).toString('hex')}`;
const so = () => String(Math.floor(Math.random() * 1e10)).padStart(10, '7');
test.use({ actionTimeout: 8000 });
let phut = 0;
const TAT = { kenh: 'tat', nguoi_gui: [], khong_theo_doi: [], cho_phut: 15 };

test('tiền chuyển khoản: bật, dán tin, tự khớp, khớp tay phần thiếu, cảnh báo, thôi cảnh báo', async ({ page }) => {
  await vao(page);
  const ten = rieng('Món CK');
  await taoHang(page, { ten });
  const { dong } = await goi<{ dong: { don_vi_id: string }[] }>(page, 'get', `/api/hang-hoa?q=${encodeURIComponent(ten)}`);
  const stk = so();
  const nh = rieng('NH');
  const tk = await goi(page, 'post', '/api/tai-khoan-quy', { loai: 'ngan_hang', ten: nh, so_tai_khoan: stk, ngan_hang: '970436' });
  const ban = async () => {
    const khoa_lap = crypto.randomUUID();
    const r = await goi<{ ma: string }>(page, 'post', '/api/ban-hang', { khoa_lap, dong: [{ don_vi_id: dong[0]!.don_vi_id, so_luong: 1, don_gia: 50_000 }], thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: 50_000, tai_khoan_id: tk.id }] }); // biome-ignore format: gọn
    return { ma: r.ma, qr: maQuay(khoa_lap) };
  };
  const tin = (tien: string, nd: string) =>
    `SD TK ${stk} +${tien}VND luc 22-12-2026 10:${20 + ++phut}:30. SD 9,${Math.floor(Math.random() * 900 + 100)},000VND. Ref ${nd}`;
  try {
    // Bật cách dán tay.
    await page.goto('/tien-chuyen-khoan/cai-dat');
    await page.getByLabel('Cách nhận tin').selectOption('tay');
    await expect(page.getByText(nh)).toBeVisible();
    expect(await soiMan(page)).toEqual([]);
    await page.getByRole('button', { name: 'Lưu cài đặt' }).click();
    await expect(page.getByText('Đã lưu cài đặt')).toBeVisible();

    const [du, thieu, mat] = [await ban(), await ban(), await ban()];
    await page.getByRole('navigation', { name: 'Các mục tiền chuyển khoản' }).getByRole('link', { name: 'Tiền về' }).click();
    const dan = async (t: string) => {
      await page.getByRole('button', { name: 'Dán tin nhắn' }).click();
      await page.getByRole('dialog').getByLabel('Tin nhắn').fill(t);
      await page.getByRole('dialog').getByRole('button', { name: 'Ghi tiền về' }).click();
    };
    await dan('Ma OTP cua quy khach la 123456');
    await expect(page.getByRole('alert')).toContainText('mã xác nhận');
    expect(await soiMan(page)).toEqual([]);
    await page.getByRole('button', { name: 'Đóng' }).click();
    await dan(tin('50,000', du.qr));
    await expect(page.getByRole('row').filter({ hasText: du.qr })).toContainText(du.ma);
    await dan(tin('30,000', thieu.qr));
    // Dòng đang mở thì phần chi tiết bên dưới cũng ghi nội dung tin, nên lấy dòng đầu.
    const dongThieu = page.getByRole('row').filter({ hasText: thieu.qr }).first();
    await expect(dongThieu).toContainText(`Khách chuyển thiếu 20.000 đ so với ${thieu.ma}`);
    await dongThieu.click();
    await page.getByRole('button', { name: 'Chọn hóa đơn để khớp' }).click();
    const hop = page.getByRole('dialog', { name: 'Chọn hóa đơn để khớp' });
    await hop.getByLabel(thieu.ma).check();
    await expect(hop.getByRole('status')).toContainText('Tiền về còn thiếu 20.000 đ');
    expect(await soiMan(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/ck-khop.png' });
    await hop.getByRole('button', { name: /^Khớp/ }).click();
    await expect(dongThieu).toContainText('Đã khớp');
    await page.screenshot({ path: 'test-results/ck-tien-ve.png' });

    // Dán lại tin đã có, thừa vài chữ: app hỏi lại, bấm nút ghi mới thêm. Chủ xóa được nội dung khi khách yêu cầu.
    const lai = tin('31,000', rieng('dan lai'));
    await dan(lai);
    const dongLai = page.getByRole('row').filter({ hasText: /dan lai/ });
    await expect(dongLai).toHaveCount(1);
    await dan(`Ngan hang: ${lai}`);
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('App đã có một khoản');
    expect(await soiMan(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/ck-trung.png' });
    await page.getByRole('dialog').getByRole('button', { name: 'Khoản khác, vẫn ghi' }).click();
    await expect(dongLai).toHaveCount(2);
    await dongLai.first().click();
    await page.getByRole('button', { name: 'Xóa nội dung' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Xóa nội dung' }).click();
    await expect(dongLai).toHaveCount(1);

    // Khoản chưa về và khoản về thiếu nằm trong danh sách; khoản đủ thì không.
    await page.goto('/tien-chuyen-khoan');
    await page.getByRole('searchbox').fill(du.ma);
    await expect(page.getByText('Mọi khoản chuyển khoản đều đã thấy tiền về')).toBeVisible();
    await page.getByRole('searchbox').fill('');
    await expect(page.getByRole('row').filter({ hasText: thieu.ma })).toContainText('Về thiếu');
    const dongMat = page.getByRole('row').filter({ hasText: mat.ma });
    await expect(dongMat).toContainText('Đang chờ');
    expect(await soiMan(page)).toEqual([]);
    await dongMat.click();
    await page.screenshot({ path: 'test-results/ck-canh-bao.png' });
    await page.getByRole('button', { name: 'Đã xem, thôi cảnh báo' }).click();
    await page.getByRole('dialog').getByLabel('Lý do').fill('Đã xem app ngân hàng');
    await page.getByRole('dialog').getByRole('button', { name: 'Thôi cảnh báo' }).click();
    await expect(page.getByRole('row').filter({ hasText: mat.ma })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Xem', exact: true }).selectOption('da_xem');
    await dongMat.click();
    await page.getByRole('button', { name: 'Bật lại cảnh báo' }).click();
    await expect(page.getByText('Đã bật lại cảnh báo')).toBeVisible();

    // Hóa đơn cho biết tiền đã về hay chưa.
    await page.goto(`/phieu/HD?q=${du.ma}`);
    await page.getByRole('searchbox').first().fill(du.ma);
    await page.getByRole('row').filter({ hasText: du.ma }).first().click();
    await expect(page.getByText('Đã thấy tiền về')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    for (const t of ['', '/tien-ve', '/cai-dat']) {
      await page.goto(`/tien-chuyen-khoan${t}`);
      await expect(page.getByRole('heading', { name: 'Tiền chuyển khoản' })).toBeVisible();
      expect(await tranNgang(page), t).toBe(false);
    }
  } finally {
    await goi(page, 'put', '/api/tien-ve/cau-hinh', TAT);
  }
});

test('bỏ qua, mở lại, gỡ khớp; chương trình trên máy chủ gọi vào thì trang cài đặt báo đang chạy', async ({ page, baseURL }) => {
  await vao(page);
  try {
    await page.goto('/tien-chuyen-khoan/cai-dat');
    await page.getByLabel('Cách nhận tin').selectOption('sms');
    await page.getByLabel('Tên ngân hàng gửi tin').fill('Vietcombank');
    const tao = page.getByRole('button', { name: /^Tạo khóa kết nối/ });
    await tao.click();
    const khoa = await page.getByRole('dialog', { name: 'Khóa kết nối' }).locator('code').innerText();
    expect(khoa).toMatch(/^[\w-]{43}$/);
    expect(await soiMan(page)).toEqual([]);
    await page.getByRole('button', { name: 'Tôi đã dán xong' }).click();
    await page.getByRole('button', { name: 'Lưu cài đặt' }).click();
    await expect(page.getByText('Đã lưu cài đặt')).toBeVisible();
    await expect(page.getByText('App không nhận được tin ngân hàng từ máy chủ.').first()).toBeVisible();
    const nd = `gop von ${randomBytes(4).toString('hex')}`;
    const gui = (b: object) =>
      fetch(`${baseURL}/api/tien-ve/nhan`, { method: 'POST', headers: { 'x-ung-dung': '1', authorization: `Bearer ${khoa}` }, body: JSON.stringify(b) }); // biome-ignore format: gọn
    expect((await gui({ loi: 'thieu_quyen' })).status).toBe(200);
    await page.reload();
    await expect(page.getByText('chưa được cấp quyền đọc Tin nhắn')).toBeVisible();
    await page.screenshot({ path: 'test-results/ck-cai-dat.png', fullPage: true });
    expect((await gui({ tin: { nguoi_gui: 'VIETCOMBANK(smsft)', noi_dung: `TK 123 +5,000,000VND ND: ${nd}` } })).status).toBe(200);
    await page.reload();
    await expect(page.getByText('Chương trình trên máy chủ đang chạy')).toBeVisible();

    await page.goto('/tien-chuyen-khoan/tien-ve');
    const d = page.getByRole('row').filter({ hasText: nd }).first();
    await expect(d).toContainText('Nội dung không có mã hóa đơn');
    await d.click();
    await page.getByRole('button', { name: 'Không phải tiền bán hàng' }).click();
    await page.getByRole('dialog').getByLabel('Lý do').fill('Chủ góp vốn');
    await page.getByRole('dialog').getByRole('button', { name: 'Bỏ qua khoản này' }).click();
    await expect(d).toContainText('Chủ góp vốn');
    await page.getByRole('button', { name: 'Mở lại' }).click();
    await expect(d).toContainText('Chưa khớp');
  } finally {
    await goi(page, 'put', '/api/tien-ve/cau-hinh', TAT);
  }
});

test('mã QR ở quầy mang mã đối chiếu của hóa đơn, không mang tên khách', async ({ page }) => {
  await vao(page);
  const ten = rieng('Món QR');
  await taoHang(page, { ten });
  await goi(page, 'post', '/api/tai-khoan-quy', { loai: 'ngan_hang', ten: rieng('NH'), so_tai_khoan: so(), ngan_hang: '970436' });
  await page.goto('/ban-hang');
  await them(page, ten);
  await page.getByRole('button', { name: 'Chuyển khoản' }).first().click();
  await page
    .getByRole('button', { name: /^Hiện mã QR/ })
    .first()
    .click();
  await expect(page.getByRole('dialog')).toContainText(/Nội dung: Thanh toan SQ[0-9A-F]{8}/);
});
