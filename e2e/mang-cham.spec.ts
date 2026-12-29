// Quầy lúc mạng chậm hoặc mạng treo. Người bán không đứng chờ máy chủ: bấm gì trong lúc đợi cũng không được mất hàng hay tính sai tiền.
import type { Locator, Page, Response } from '@playwright/test';
import { batIn, chonKhach, daIn, expect, goi, taoHang, test, them, vao } from './giup.ts';

// Lệnh gửi máy chủ đi qua phần chạy nền của app thì thỉnh thoảng lọt khỏi chỗ giả lập mạng của bài thử.
test.use({ serviceWorkers: 'block' });

const rieng = (ten: string) => `${ten} ${crypto.randomUUID().slice(0, 6)}`;
const tong = (page: Page) => page.locator('[data-tong]');
const dong = (page: Page, ten: string) => page.locator('.dong', { hasText: ten });
const nutTra = (page: Page) => page.getByRole('button', { name: /^Thanh toán/ });
const HOI_GIA = '**/api/hang-hoa/don-vi';
const KHUYEN_MAI = '**/api/khuyen-mai/dang-chay';
/** Máy chủ làm việc ngay, nhưng câu trả lời chỉ tới máy bán khi gọi hàm trả về. */
async function giuTraLoi(page: Page, url: string | ((u: URL) => boolean), nao: (gui: any) => boolean = () => true) {
  let tha = () => {};
  const cho = new Promise<void>((xong) => (tha = xong));
  await page.route(url, async (r) => {
    const x = await r.fetch();
    if (nao(r.request().postDataJSON())) await cho;
    await r.fulfill({ response: x });
  });
  return () => tha();
}
/** Con trỏ vào ô tìm là lúc quầy bắt đầu nhận phím tắt. Tải lại trang xong bài thử bấm nhanh hơn người vài phần nghìn giây. */
const nhanPhim = (page: Page) => expect(page.getByRole('combobox', { name: /^Tìm hàng/ })).toBeFocused();
/** Thêm món rồi đợi máy chủ trả xong giá của món đó. */
async function themXong(page: Page, ten: string) {
  const gia = page.waitForResponse(HOI_GIA);
  await them(page, ten);
  await gia;
}
/** Một món giá chung 100.000 và các bảng giá riêng của nó. */
async function nhieuGia(page: Page, gia: number[]) {
  const ten = rieng('Món nhiều giá');
  const h = await taoHang(page, { ten, gia_ban: 100_000 });
  const don_vi_id = (await goi(page, 'get', `/api/hang-hoa/${h.id}`)).don_vi_id;
  const bang = [];
  for (const g of gia) {
    const b = { ten: rieng(`Giá ${g}`) };
    const { id } = await goi(page, 'post', '/api/bang-gia', b);
    await goi(page, 'put', `/api/bang-gia/${id}/gia`, { don_vi_id, gia: g });
    bang.push({ ...b, id });
  }
  return { ten, bang };
}

test.beforeEach(async ({ page }) => vao(page));

test('đang ghi hóa đơn mà quét món của khách kế: món đó nằm ở hóa đơn mới, ghi xong vẫn còn', async ({ page }) => {
  const [truoc, sau] = [rieng('Món khách trước'), rieng('Món khách sau')];
  await taoHang(page, { ten: truoc, gia_ban: 10_000 });
  await taoHang(page, { ten: sau, gia_ban: 20_000 });
  await page.goto('/ban-hang');
  await them(page, truoc);
  await expect(tong(page)).toHaveText('10.000');
  const tha = await giuTraLoi(page, '**/api/ban-hang');
  await page.keyboard.press('F9');
  await expect(page.getByRole('button', { name: 'Đang ghi hóa đơn' })).toBeVisible();
  await them(page, sau);
  await expect(dong(page, sau)).toHaveCount(1);
  tha();
  await expect(page.getByText(/Đã bán HD\d+, 10\.000 đ/)).toBeVisible();
  await expect(dong(page, sau)).toHaveCount(1);
  await expect(tong(page)).toHaveText('20.000');
  // Tờ của hóa đơn trước in xong thì nút Thanh toán sáng lại.
  await expect(nutTra(page)).toBeEnabled();
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 20\.000 đ/)).toBeVisible();
});

test('mở hóa đơn mới bằng F1 trong lúc hóa đơn trước đang ghi: hàng vừa quét không bị xóa', async ({ page }) => {
  const [truoc, sau] = [rieng('Món khách trước'), rieng('Món khách sau')];
  await taoHang(page, { ten: truoc, gia_ban: 10_000 });
  await taoHang(page, { ten: sau, gia_ban: 20_000 });
  await page.goto('/ban-hang');
  await them(page, truoc);
  await expect(tong(page)).toHaveText('10.000');
  const tha = await giuTraLoi(page, '**/api/ban-hang');
  await page.keyboard.press('F9');
  await expect(page.getByRole('button', { name: 'Đang ghi hóa đơn' })).toBeVisible();
  await page.keyboard.press('F1');
  await expect(dong(page, truoc)).toHaveCount(0);
  await them(page, sau);
  await expect(tong(page)).toHaveText('20.000');
  tha();
  await expect(page.getByText(/Đã bán HD\d+, 10\.000 đ/)).toBeVisible();
  await expect(dong(page, sau)).toHaveCount(1);
  await expect(tong(page)).toHaveText('20.000');
});

test('hóa đơn trước không ghi được khi người bán đã sang khách kế: báo đúng hóa đơn nào, cả hai giỏ còn nguyên', async ({ page }) => {
  const [truoc, sau] = [rieng('Món khách trước'), rieng('Món khách sau')];
  await taoHang(page, { ten: truoc, gia_ban: 10_000 });
  await taoHang(page, { ten: sau, gia_ban: 20_000 });
  await page.goto('/ban-hang');
  await them(page, truoc);
  let tha = () => {};
  const cho = new Promise<void>((xong) => (tha = xong));
  await page.route('**/api/ban-hang', async (r) => (await cho, r.fulfill({ status: 409, json: { loi: 'Món này vừa hết' } })));
  await page.keyboard.press('F9');
  await expect(page.getByRole('button', { name: 'Đang ghi hóa đơn' })).toBeVisible();
  await page.keyboard.press('F1');
  await them(page, sau);
  tha();
  await expect(page.getByText('Hóa đơn 1 chưa ghi được: Món này vừa hết')).toBeVisible();
  await expect(tong(page)).toHaveText('20.000');
  await page.getByRole('button', { name: 'Hóa đơn 1', exact: true }).click();
  await expect(dong(page, truoc)).toHaveCount(1);
  await expect(tong(page)).toHaveText('10.000');
});

test('quét mã xong bấm F9 ngay khi máy chủ chưa trả lời: đợi món đó vào giỏ rồi mới ghi', async ({ page }) => {
  const ma = `Q${Date.now()}`;
  const [a, b] = [rieng('Món đã quét'), rieng('Món vừa quét')];
  await taoHang(page, { ten: a, gia_ban: 10_000 });
  await taoHang(page, { ten: b, gia_ban: 20_000, ma_vach: ma });
  await page.goto('/ban-hang');
  await themXong(page, a);
  const tha = await giuTraLoi(page, (u) => u.pathname === '/api/hang-hoa/tim' && u.searchParams.get('q') === ma);
  await page.getByRole('combobox', { name: /^Tìm hàng/ }).focus();
  await page.keyboard.type(ma);
  await page.keyboard.press('Enter');
  await page.keyboard.press('F9');
  await expect(page.getByText('Đang tra mã vừa quét')).toBeVisible();
  tha();
  await expect(dong(page, b)).toHaveCount(1);
  await expect(tong(page)).toHaveText('30.000');
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 30\.000 đ/)).toBeVisible();
});

test('chọn khách sỉ rồi bấm F9 ngay: giá sỉ về mới cho ghi', async ({ page }) => {
  const { ten, bang } = await nhieuGia(page, [70_000]);
  const [nhom, khach] = [rieng('Nhóm sỉ'), rieng('Khách sỉ')];
  await goi(page, 'post', '/api/nhom-khach', { ten: nhom, giam: 0, bang_gia_id: bang[0]!.id });
  await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ten: khach, nhom });
  await page.goto('/ban-hang');
  await themXong(page, ten);
  await expect(tong(page)).toHaveText('100.000');
  const tha = await giuTraLoi(page, HOI_GIA);
  await chonKhach(page, khach);
  await page.keyboard.press('F9');
  await expect(page.getByText('Đang lấy giá theo bảng giá vừa chọn')).toBeVisible();
  tha();
  await expect(tong(page)).toHaveText('70.000');
  await expect(page.getByText('Khách phải trả vừa đổi từ 100.000 đ thành 70.000 đ')).toBeVisible();
  await expect(nutTra(page)).toBeEnabled();
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 70\.000 đ/)).toBeVisible();
});

test('vừa mở lại quầy đã bấm F9 mà khuyến mại chưa tải xong: tải xong thì tự ghi tiếp, không phải bấm lại', async ({ page }) => {
  const ten = rieng('Món đã quét');
  const { id } = await taoHang(page, { ten, gia_ban: 10_000, ton_dau: 10 });
  await page.goto('/ban-hang');
  await them(page, ten);
  await expect(tong(page)).toHaveText('10.000');
  const tha = await giuTraLoi(page, KHUYEN_MAI);
  await page.reload();
  await expect(tong(page)).toHaveText('10.000');
  await nhanPhim(page);
  await page.keyboard.press('F9');
  await expect(page.getByText('Đang xem hóa đơn này được khuyến mại gì')).toBeVisible();
  tha();
  await expect(page.getByText(/Đã bán HD\d+, 10\.000 đ/)).toBeVisible();
  await expect(page.getByText('Giỏ hàng trống')).toBeVisible();
  expect(Number((await goi(page, 'get', `/api/hang-hoa/${id}`)).ton)).toBe(9);
});

test('bấm F9 lúc khuyến mại chưa về: món hóa ra đang giảm thì báo số mới, còn đã sửa giỏ thì bỏ lần bấm đó', async ({ page }) => {
  const [giam, them1] = [rieng('Món đang giảm'), rieng('Món thêm sau')];
  const h = await taoHang(page, { ten: giam, gia_ban: 100_000 });
  await taoHang(page, { ten: them1, gia_ban: 20_000 });
  const ngay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  await goi(page, 'post', '/api/khuyen-mai', { ten: rieng('Giảm 10%'), pham_vi: 'hang', hang_hoa_id: h.id, muc: 10, tu_ngay: ngay, den_ngay: ngay });
  let tha = await giuTraLoi(page, KHUYEN_MAI);
  await page.goto('/ban-hang');
  await them(page, giam);
  await expect(tong(page)).toHaveText('100.000');
  await page.keyboard.press('F9');
  await expect(page.getByText('Đang xem hóa đơn này được khuyến mại gì')).toBeVisible();
  tha();
  await expect(page.getByText('Khách phải trả vừa đổi từ 100.000 đ thành 90.000 đ')).toBeVisible();
  await expect(tong(page)).toHaveText('90.000');

  await page.unroute(KHUYEN_MAI);
  tha = await giuTraLoi(page, KHUYEN_MAI);
  await page.reload();
  await nhanPhim(page);
  await page.keyboard.press('F9');
  await expect(page.getByText('Đang xem hóa đơn này được khuyến mại gì')).toBeVisible();
  await them(page, them1);
  await expect(tong(page)).toHaveText('120.000');
  tha();
  await expect(tong(page)).toHaveText('110.000');
  await page.waitForTimeout(300);
  await expect(dong(page, giam)).toHaveCount(1);
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 110\.000 đ/)).toBeVisible();
});

test('hỏi giá đúng lúc mất mạng: vẫn bán được bằng giá lưu trên máy, có mạng thì giỏ theo giá mới và báo cho người bán', async ({ page }) => {
  const { ten, bang } = await nhieuGia(page, [70_000]);
  await page.goto('/ban-hang');
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('sq-du-lieu')).keys()).length)).toBeGreaterThan(5);
  // Bản lưu trên máy ghi 70.000, cửa hàng vừa sửa thành 65.000.
  const { don_vi_id } = (await goi(page, 'get', `/api/hang-hoa/tim?q=${encodeURIComponent(ten)}`))[0];
  await themXong(page, ten);
  await goi(page, 'put', `/api/bang-gia/${bang[0]!.id}/gia`, { don_vi_id, gia: 65_000 });
  await page.route(HOI_GIA, (r) => r.abort('internetdisconnected'));
  await page.getByRole('combobox', { name: 'Bảng giá' }).selectOption({ label: bang[0]!.ten });
  await expect(tong(page)).toHaveText('70.000');
  await expect(nutTra(page)).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Giá bán nay là/ })).toHaveCount(0);
  await page.unroute(HOI_GIA);
  await expect(tong(page)).toHaveText('65.000');
  await expect(page.getByText('Đã có mạng lại. Giá trong giỏ vừa đổi theo giá mới nhất')).toBeVisible();
  await page.keyboard.press('F9');
  await expect(page.getByText(/Đã bán HD\d+, 65\.000 đ/)).toBeVisible();
});

test('đổi qua lại hai bảng giá, giá của bảng chọn trước về sau cùng: giỏ vẫn theo bảng đang chọn', async ({ page }) => {
  const { ten, bang } = await nhieuGia(page, [70_000, 60_000]);
  await page.goto('/ban-hang');
  await themXong(page, ten);
  const cuaBang = (id: string) => (r: Response) => r.url().endsWith('/don-vi') && r.request().postDataJSON().bang_gia_id === id;
  const tha = await giuTraLoi(page, HOI_GIA, (b) => b.bang_gia_id === bang[0]!.id);
  const veMuon = page.waitForResponse(cuaBang(bang[0]!.id));
  const o = page.getByRole('combobox', { name: 'Bảng giá' });
  await o.selectOption({ label: bang[0]!.ten });
  await o.selectOption({ label: bang[1]!.ten });
  await expect(tong(page)).toHaveText('60.000');
  tha();
  await veMuon;
  await page.waitForTimeout(300);
  await expect(tong(page)).toHaveText('60.000');
  await expect(nutTra(page)).toBeEnabled();
});

test('vừa đổi bảng giá mà lưới hàng còn hiện giá cũ: chưa bấm được, giá mới về mới bấm', async ({ page }) => {
  const nhom = rieng('Nhóm lưới');
  const { id: nhom_id } = await goi(page, 'post', '/api/nhom-hang', { ten: nhom });
  const ten = rieng('Món lưới');
  const h = await taoHang(page, { ten, gia_ban: 100_000, nhom_id });
  const b = { ten: rieng('Giá lưới') };
  const { id } = await goi(page, 'post', '/api/bang-gia', b);
  await goi(page, 'put', `/api/bang-gia/${id}/gia`, { don_vi_id: (await goi(page, 'get', `/api/hang-hoa/${h.id}`)).don_vi_id, gia: 60_000 });
  await page.goto('/ban-hang');
  await page.getByRole('button', { name: 'Lưới hàng' }).click();
  const luoi = page.getByRole('region', { name: 'Lưới hàng' });
  await luoi.getByLabel('Nhóm hàng').selectOption({ label: nhom });
  const o = luoi.getByRole('button', { name: new RegExp(ten) });
  await expect(o).toContainText('100.000');
  const tha = await giuTraLoi(page, (u) => u.searchParams.get('bang_gia') === id);
  await page.getByRole('combobox', { name: 'Bảng giá' }).selectOption({ label: b.ten });
  await expect(o).toBeDisabled();
  tha();
  await expect(o).toContainText('60.000');
  await o.click();
  await expect(tong(page)).toHaveText('60.000');
});

test('vừa đổi sang bảng giá khác mà giá chưa về: chưa có ô để gõ, giá về rồi gõ thì lưu đúng', async ({ page }) => {
  const { ten, bang } = await nhieuGia(page, [70_000, 60_000]);
  await page.goto('/bang-gia');
  const chon = page.getByRole('main').getByRole('combobox', { name: 'Bảng giá', exact: true });
  const o = page.getByLabel(new RegExp(`^Giá ${ten}`));
  await chon.selectOption({ label: bang[0]!.ten });
  await page.getByPlaceholder('Tìm hàng').fill(ten);
  await expect(o).toHaveValue('70.000');
  const tha = await giuTraLoi(page, (u) => u.pathname === '/api/bang-gia/gia' && u.searchParams.get('bang') === bang[1]!.id);
  await chon.selectOption({ label: bang[1]!.ten });
  // Trước bản 1.7.5 ô trống hiện ra ngay, số gõ vào đó mất lặng lẽ khi giá của bảng này về.
  await expect(page.getByRole('row', { name: ten })).toContainText('Đang tải');
  await expect(o).toHaveCount(0);
  tha();
  await expect(o).toHaveValue('60.000');
  await o.fill('55000');
  await o.blur();
  await expect(page.getByText(`Đã lưu giá ${ten}`)).toBeVisible();
  const { dong } = await goi(page, 'get', `/api/bang-gia/gia?bang=${bang[1]!.id}&q=${encodeURIComponent(ten)}`);
  expect(dong[0].gia[bang[1]!.id]).toBe(55_000);
});

test('mạng treo, máy chủ đã ghi mà câu trả lời không về: quá 20 giây thì giữ hóa đơn trên máy rồi tự gửi, không ghi hai lần', async ({ page }) => {
  test.setTimeout(60_000);
  const ten = rieng('Món mạng treo');
  const h = await taoHang(page, { ten, gia_ban: 10_000, ton_dau: 10 });
  await page.goto('/ban-hang');
  await them(page, ten);
  await expect(tong(page)).toHaveText('10.000');
  let lan = 0;
  await page.route('**/api/ban-hang', async (r) => (lan++ ? r.continue() : void (await r.fetch())));
  await page.keyboard.press('F9');
  // Chia từng bước để bài đỏ thì biết ngay hỏng ở đâu: chưa gửi, không thôi đợi, hay không gửi lại.
  await expect.poll(() => lan, 'bấm F9 mà không gửi hóa đơn đi').toBe(1);
  await expect(nutTra(page), 'quá hạn mà vẫn đứng đợi máy chủ').toBeVisible({ timeout: 25_000 });
  await expect.poll(() => lan, 'giữ hóa đơn trên máy rồi mà không tự gửi lại').toBe(2);
  await expect(page.getByText(/Đã gửi 1 hóa đơn bán lúc mất mạng: HD\d+/)).toBeVisible();
  await expect(page.getByText('Giỏ hàng trống')).toBeVisible();
  expect(Number((await goi(page, 'get', `/api/hang-hoa/${h.id}`)).ton)).toBe(9);
});
test('mạng treo lúc tải hóa đơn vừa bán để in: khách sau tính tiền được ngay, hai hóa đơn vẫn in ra đúng thứ tự', async ({ page }) => {
  test.setTimeout(60_000);
  await batIn(page);
  const [truoc, sau] = [rieng('Món khách trước'), rieng('Món khách sau')];
  await taoHang(page, { ten: truoc, gia_ban: 10_000 });
  await taoHang(page, { ten: sau, gia_ban: 20_000 });
  await page.goto('/ban-hang');
  await them(page, truoc);
  await expect(tong(page)).toHaveText('10.000');
  // Lần tải đầu không bao giờ có trả lời, sau đó mạng thông lại.
  let lan = 0;
  await page.route('**/api/chung-tu/*', (r) => (lan++ ? r.continue() : undefined));
  await page.keyboard.press('F9');
  const bao = page.getByText(/Đã bán HD\d+, 10\.000 đ/);
  await expect(bao).toBeVisible();
  const ma = /HD\d+/.exec(await bao.innerText())![0];
  await themXong(page, sau);
  await expect(tong(page)).toHaveText('20.000');
  await expect(nutTra(page), 'còn đợi in hóa đơn trước').toBeEnabled({ timeout: 3000 });
  await nutTra(page).click();
  await expect(page.getByText(/Đã bán HD\d+, 20\.000 đ/)).toBeVisible();
  // Quá 15 giây không tải được thì in bản đang có trên máy, vẫn mang đúng số hóa đơn.
  await expect.poll(async () => (await daIn(page)).length, { timeout: 25_000 }).toBe(2);
  const [to1, to2] = await daIn(page);
  expect(to1).toContain(ma);
  expect(to1).toContain(truoc);
  expect(to2).toContain(sau);
});

for (const kieu of ['bấm đúp F9', 'giữ phím F9', 'bấm đúp nút Thanh toán'])
  test(`${kieu} lúc còn hóa đơn của khách khác đang chờ: chỉ ghi hóa đơn đang bán`, async ({ page }) => {
    const [cho, ban] = [rieng('Món đang chờ'), rieng('Món đang bán')];
    const h = await taoHang(page, { ten: cho, gia_ban: 10_000, ton_dau: 10 });
    await taoHang(page, { ten: ban, gia_ban: 20_000 });
    await page.goto('/ban-hang');
    await page.getByLabel('In sau khi bán (F2)').uncheck();
    await themXong(page, cho);
    await page.keyboard.press('F1');
    await themXong(page, ban);
    await expect(tong(page)).toHaveText('20.000');
    // Lần bấm thứ hai rơi đúng lúc câu "Đã bán" vừa hiện, khi màn đã sang hóa đơn đang chờ.
    await page.evaluate((nut) => {
      const xem = new MutationObserver(() => {
        if (!document.querySelector('.bao')?.textContent.includes('Đã bán HD')) return;
        xem.disconnect();
        if (nut) document.querySelector<HTMLElement>('.tra-tien .nut.tra')!.click();
        else window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F9' }));
      });
      xem.observe(document.body, { childList: true, subtree: true, characterData: true });
    }, kieu.includes('nút'));
    await page.keyboard.down('F9');
    await expect(page.getByText(/Đã bán HD\d+, 20\.000 đ/)).toBeVisible();
    await expect(tong(page)).toHaveText('10.000');
    await page.waitForTimeout(800);
    if (kieu.startsWith('giữ')) await page.keyboard.down('F9');
    await page.keyboard.up('F9');
    await page.waitForTimeout(300);
    expect(Number((await goi(page, 'get', `/api/hang-hoa/${h.id}`)).ton)).toBe(10);
    // Tới lượt khách đó thì bấm là ghi như thường.
    await page.keyboard.press('F9');
    await expect(page.getByText(/Đã bán HD\d+, 10\.000 đ/)).toBeVisible();
  });

test('bán bằng điện thoại, chạm hai lần nút của hộp Giao hàng: hộp đóng, chưa ghi hóa đơn', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const [ten, khach] = [rieng('Món giao'), rieng('Khách giao')];
  const h = await taoHang(page, { ten, gia_ban: 50_000 });
  await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ten: khach, dia_chi: '12 Đường Thử' });
  await page.goto('/ban-hang');
  await themXong(page, ten);
  await chonKhach(page, khach);
  await page.getByRole('button', { name: 'Giao hàng tận nơi' }).click();
  // Bấm theo vị trí như ngón tay: nút của hộp nằm đúng trên nút Thanh toán của trang.
  const giua = async (nut: Locator) => {
    const b = (await nut.boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const nut = await giua(page.getByRole('dialog').getByRole('button', { name: 'Dùng thông tin này' }));
  const duoi = (await nutTra(page).boundingBox())!;
  expect(nut.y, 'hai nút không còn đè nhau thì bài này không thử được gì').toBeGreaterThan(duoi.y);
  await page.mouse.click(nut.x, nut.y);
  await page.waitForTimeout(200);
  await page.mouse.click(nut.x, nut.y);
  await expect(page.getByText(`Giao cho ${khach}`)).toBeVisible();
  await page.waitForTimeout(500);
  expect(Number((await goi(page, 'get', `/api/hang-hoa/${h.id}`)).ton)).toBe(10);
  // Hết nhịp đó thì chạm là ghi như thường.
  await page.mouse.click(nut.x, nut.y);
  await expect(page.getByText(/Đã bán HD\d+, 50\.000 đ/)).toBeVisible();
});

test('bán bằng điện thoại, chạm hai lần vào tên hàng trong danh sách gợi ý: món khác trong giỏ giữ nguyên số lượng', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const goc = rieng('Món gợi ý');
  await page.goto('/ban-hang');
  for (const i of [1, 2, 3, 4]) {
    await taoHang(page, { ten: `${goc} số ${i}`, gia_ban: i * 10_000 });
    await themXong(page, `${goc} số ${i}`);
  }
  const soLuong = () => page.getByLabel(/^Số lượng /).evaluateAll((ds) => ds.map((o) => (o as HTMLInputElement).value));
  await expect.poll(soLuong).toEqual(['1', '1', '1', '1']);
  await page.getByRole('combobox', { name: /^Tìm hàng/ }).fill(goc);
  await expect(page.locator('.goi-y [role=option]')).toHaveCount(4);
  // Chỗ nút tăng số lượng của một món trong giỏ nằm ngay dưới một dòng gợi ý.
  const cho = await page.evaluate(() => {
    const giua = (e: Element) => e.getBoundingClientRect();
    const muc = [...document.querySelectorAll('.goi-y [role=option]')].map(giua);
    for (const nut of document.querySelectorAll('.dong button[aria-label^="Thêm "]')) {
      const r = giua(nut);
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      if (muc.some((m) => x > m.left && x < m.right && y > m.top && y < m.bottom)) return { x, y };
    }
    return null;
  });
  expect(cho, 'danh sách gợi ý không còn đè lên giỏ hàng thì bài này không thử được gì').not.toBeNull();
  await page.mouse.click(cho!.x, cho!.y);
  await expect(page.locator('.goi-y')).toHaveCount(0);
  await page.waitForTimeout(150);
  await page.mouse.click(cho!.x, cho!.y);
  await page.waitForTimeout(500);
  expect((await soLuong()).sort()).toEqual(['1', '1', '1', '2']);
  // Con trỏ vẫn ở ô tìm để quét món kế.
  await nhanPhim(page);
});

for (const [man, duong, chuNut, soMon] of [
  ['giỏ hàng ở quầy', '/ban-hang', 'Xóa', 3],
  ['phiếu nhập', '/phieu/PN/lap', 'Bỏ', 3],
  // Đủ nhiều món thì hộp mới cao kịch màn: bớt một dòng mà hộp không thấp đi, dòng kế dồn lên đúng chỗ vừa bấm.
  ['phiếu trả nhanh', '/phieu/TH', 'Bỏ', 8],
] as const)
  test(`bấm đúp nút xóa một món ở ${man}: món kế dồn lên vẫn còn`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 620 });
    await page.goto(duong);
    if (duong === '/phieu/TH') await page.getByRole('button', { name: 'Trả hàng không cần hóa đơn' }).click();
    const goc = rieng('Món xóa');
    const nut = page.getByRole('button', { name: new RegExp(`^${chuNut} ${goc}`) });
    for (let i = 1; i <= soMon; i++) {
      await taoHang(page, { ten: `${goc} số ${i}` });
      await them(page, `${goc} số ${i}`);
      await expect(nut).toHaveCount(i);
    }
    const o = (await nut.first().boundingBox())!;
    const bam = () => page.mouse.click(o.x + o.width / 2, o.y + o.height / 2);
    await bam();
    await expect(nut).toHaveCount(soMon - 1);
    await page.waitForTimeout(100);
    await bam();
    await page.waitForTimeout(500);
    await expect(nut).toHaveCount(soMon - 1);
    // Hết nhịp đó thì bấm đúng chỗ đó là xóa món kế như thường.
    await bam();
    await expect(nut).toHaveCount(soMon - 2);
  });

test('sửa hóa đơn, máy chủ đã ghi mà mạng đứt: dặn xem danh sách Hóa đơn trước khi lập lại, bấm lại thì không ghi hai lần', async ({ page }) => {
  const ten = rieng('Món sửa dở');
  const h = await taoHang(page, { ten, gia_ban: 10_000, ton_dau: 10 });
  const cu = await goi(page, 'post', '/api/ban-hang', {
    khoa_lap: crypto.randomUUID(),
    dong: [{ don_vi_id: (await goi(page, 'get', `/api/hang-hoa/${h.id}`)).don_vi_id, so_luong: 1, don_gia: 10_000 }],
    thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 10_000 }],
  });
  await page.goto(`/ban-hang?sua=${cu.id}`);
  await expect(page.getByText(`Đang sửa ${cu.ma}`)).toBeVisible();
  await them(page, ten);
  await expect(tong(page)).toHaveText('20.000');
  await page.getByLabel('Khách đưa', { exact: true }).fill('20000');
  let lan = 0;
  await page.route('**/api/ban-hang', async (r) => (lan++ ? r.continue() : (await r.fetch(), await r.abort('internetdisconnected'))));
  await nutTra(page).click();
  await expect(page.getByText(/Muốn lập lại từ đầu thì xem danh sách Hóa đơn trước, vì hóa đơn này có thể đã vào sổ/)).toBeVisible();
  await expect(dong(page, ten)).toHaveCount(2);
  await nutTra(page).click();
  await expect(page.getByText(`Đã bán ${cu.ma}.01, 20.000 đ`)).toBeVisible();
  // Hóa đơn cũ hủy, hóa đơn mới bán 2 cái: chỉ một lần.
  expect(Number((await goi(page, 'get', `/api/hang-hoa/${h.id}`)).ton)).toBe(8);
});
