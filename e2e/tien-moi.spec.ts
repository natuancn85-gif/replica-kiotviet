// Các luồng có ghi tiền, kho, nợ thêm ở 1.5.0: bấm đúng như người dùng trên màn thật, rồi so số ở sổ quỹ, kho, công nợ.
import type { Page } from '@playwright/test';
import { chonKhach, expect, goi, taoHang, test, them, vao } from './giup.ts';

const hop = (page: Page) => page.locator('dialog[open]').last();
const ngay = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const quy = async (page: Page, q = 'tat_ca') => (await goi(page, 'get', `/api/so-quy?quy=${q}&tu=${ngay()}&den=${ngay()}`)).tong.ton as number;
const no = async (page: Page, id: string) => (await goi(page, 'get', `/api/doi-tac/${id}/so-no`)).doi_tac.no as number;
const ton = async (page: Page, id: string) => Number((await goi(page, 'get', `/api/hang-hoa/${id}`)).ton);
const lai = async (page: Page) => goi(page, 'get', `/api/bao-cao/tai-chinh?tu=${ngay()}&den=${ngay()}`);
const nguoi = (page: Page, loai: 'khach' | 'ncc', ten: string, o: object = {}) =>
  goi<{ id: string; ma: string }>(page, 'post', '/api/doi-tac', { loai, ten, ...o });
const bam = (page: Page, ten: string | RegExp) =>
  page
    .getByRole('button', { name: ten, exact: typeof ten === 'string' })
    .last()
    .click();
const bao = (page: Page, cau: string | RegExp) => expect(page.getByText(cau).first()).toBeVisible();
const goiY = (page: Page) => page.locator('.goi-y [role=option]').first().click();
/** Mở phiếu mang mã này ở danh sách. */
const mo = async (page: Page, man: string, ma: string) => {
  await page.goto(`/phieu/${man}`);
  await page.locator('tr.bam').filter({ hasText: ma }).first().click();
};
const huy = async (page: Page) => {
  await bam(page, 'Hủy phiếu');
  await expect(hop(page).getByRole('button', { name: 'Quay lại' })).toBeVisible();
  const lyDo = hop(page).getByLabel(/Lý do/);
  if (await lyDo.count()) await lyDo.fill('Lập nhầm');
  await hop(page)
    .getByRole('button', { name: /^Hủy phiếu/ })
    .click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
};
/** Thanh toán ở quầy, trả về mã hóa đơn máy vừa báo. */
const ban = async (page: Page) => {
  await page.keyboard.press('F9');
  const cau = page.getByText(/Đã bán HD\d+/).first();
  await expect(cau).toBeVisible();
  return /HD\d+/.exec(await cau.innerText())![0];
};
const tong = (page: Page, so: string) => expect(page.locator('[data-tong]')).toHaveText(so);

test.beforeEach(async ({ page }) => vao(page));

test('mua dịch vụ: trả một phần, trả nợ sau, hủy; nợ, quỹ, chi phí đều đúng một lần', async ({ page }) => {
  const n = await nguoi(page, 'ncc', 'Điện lực thử luồng');
  await goi(page, 'post', '/api/so-quy', { khoa_lap: crypto.randomUUID(), chieu: 'thu', so_tien: 5_000_000, dien_giai: 'Vốn', hach_toan: false });
  const [q0, l0] = [await quy(page), (await lai(page)).loi_nhuan];
  await page.goto('/mua-dich-vu');
  await bam(page, 'Lập phiếu');
  await hop(page).getByRole('combobox', { name: 'Loại chi' }).selectOption({ label: 'Điện, nước, mạng' });
  await hop(page).getByRole('combobox', { name: 'Tìm nhà cung cấp' }).fill('dien luc thu luong');
  await goiY(page);
  await hop(page).getByLabel('Cần thanh toán').fill('900000');
  await hop(page).getByLabel('Số tiền thanh toán').fill('300000');
  await expect(hop(page).getByText('Còn phải trả 600.000 đ')).toBeVisible();
  await bam(page, 'Lưu phiếu');
  await bao(page, /Đã lập DV\d+/);
  expect([await no(page, n.id), (await quy(page)) - q0, (await lai(page)).loi_nhuan - l0]).toEqual([600_000, -300_000, -900_000]);
  await page.goto('/doi-tac/nha-cung-cap');
  await page.getByRole('searchbox').fill(n.ma);
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.locator('tr.bam').click();
  await bam(page, 'Trả nợ');
  await hop(page).getByLabel('Số tiền trả').fill('600000');
  await hop(page).locator('.nut.chinh').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect([await no(page, n.id), (await quy(page)) - q0, (await lai(page)).loi_nhuan - l0]).toEqual([0, -900_000, -900_000]);
  await page.goto('/mua-dich-vu');
  await page.locator('tr.bam').filter({ hasText: 'Điện lực thử luồng' }).click();
  await huy(page);
  // Hủy thì 300.000 trả lúc lập quay về quỹ, 600.000 đã trả sau thành tiền trả trước cho nhà cung cấp.
  expect([await no(page, n.id), (await quy(page)) - q0, (await lai(page)).loi_nhuan - l0]).toEqual([-600_000, -600_000, 0]);
});

test('xuất dùng nội bộ trừ kho, vào chi phí theo giá vốn; hủy thì về đủ', async ({ page }) => {
  const h = await taoHang(page, { ten: 'Chổi dùng thử luồng', ton_dau: 10, gia_von_dau: 30_000 });
  const l0 = (await lai(page)).loi_nhuan;
  await page.goto('/phieu/XN/lap');
  await them(page, 'choi dung thu luong');
  await page.getByLabel('Số lượng Chổi dùng thử luồng').fill('3');
  await expect(page.getByText('Còn thiếu: loại xuất.')).toBeVisible();
  await page.getByLabel('Loại xuất').fill('Dùng cho cửa hàng');
  await page.getByLabel('Người nhận').fill('Tổ kho');
  await bam(page, 'Xuất dùng nội bộ');
  await hop(page).getByRole('button', { name: 'Xuất dùng nội bộ' }).click();
  await expect(page).toHaveURL(/\/phieu\/XN(\?|$)/);
  expect([await ton(page, h.id), (await lai(page)).loi_nhuan - l0]).toEqual([7, -90_000]);
  await page.goto('/phieu/XN');
  await page.locator('tr.bam').filter({ hasText: 'Tổ kho' }).first().click();
  await huy(page);
  expect([await ton(page, h.id), (await lai(page)).loi_nhuan - l0]).toEqual([10, 0]);
});

test('chuyển tiền mặt vào ngân hàng: tổng quỹ, lãi lỗ không đổi; hủy một phiếu là hủy cả hai', async ({ page }) => {
  await goi(page, 'post', '/api/so-quy', { khoa_lap: crypto.randomUUID(), chieu: 'thu', so_tien: 2_000_000, dien_giai: 'Vốn', hach_toan: false });
  const [m0, n0, t0, l0] = [await quy(page, 'tien_mat'), await quy(page, 'ngan_hang'), await quy(page), (await lai(page)).loi_nhuan];
  await page.goto('/so-quy');
  await bam(page, 'Chuyển quỹ');
  await hop(page).getByLabel('Từ quỹ').selectOption({ index: 1 });
  const tk = await goi<{ id: string; loai: string }[]>(page, 'get', '/api/tai-khoan-quy');
  await hop(page)
    .getByLabel('Từ quỹ')
    .selectOption(tk.find((k) => k.loai === 'tien_mat')!.id);
  await hop(page)
    .getByLabel('Sang quỹ')
    .selectOption(tk.find((k) => k.loai === 'ngan_hang')!.id);
  await hop(page).getByLabel('Số tiền').fill('700000');
  await hop(page).getByLabel('Ghi chú').fill('Nộp thử luồng');
  await bam(page, 'Chuyển tiền');
  const chi = /PC\d+/.exec(
    await page
      .getByText(/Đã chuyển quỹ, phiếu PC\d+ và PT\d+/)
      .first()
      .innerText(),
  )![0];
  const nay = async () => [await quy(page, 'tien_mat'), await quy(page, 'ngan_hang'), await quy(page), (await lai(page)).loi_nhuan];
  expect(await nay()).toEqual([m0 - 700_000, n0 + 700_000, t0, l0]);
  await page.getByRole('searchbox').fill(chi);
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.locator('tr.bam').click();
  await bam(page, 'Hủy phiếu');
  await hop(page).getByRole('button', { name: /^Hủy/ }).last().click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await nay()).toEqual([m0, n0, t0, l0]);
});

test('phiếu thu ghi tên khách không làm đổi công nợ của khách', async ({ page }) => {
  const k = await nguoi(page, 'khach', 'Khách nộp thử luồng');
  const q0 = await quy(page);
  await page.goto('/so-quy');
  await bam(page, 'Phiếu thu');
  await hop(page).getByLabel('Số tiền').fill('45000');
  await hop(page).getByLabel('Nội dung').fill('Bán vỏ bao thử luồng');
  await hop(page).getByRole('combobox', { name: 'Loại thu' }).selectOption({ label: 'Bán phế liệu, bao bì' });
  await hop(page).getByLabel('Đối tượng nộp').selectOption({ label: 'Khách hàng' });
  await hop(page).getByRole('combobox', { name: 'Tìm khách hàng' }).fill('nop thu luong');
  await goiY(page);
  await bam(page, 'Lưu phiếu');
  await bao(page, /Đã lập PT\d+/);
  expect([(await quy(page)) - q0, await no(page, k.id)]).toEqual([45_000, 0]);
});

test('cấn trừ nợ: hai bên cùng giảm, quỹ không đổi', async ({ page }) => {
  const h = await taoHang(page, { ten: 'Hàng cấn trừ thử luồng' });
  const { don_vi_id } = await goi(page, 'get', `/api/hang-hoa/${h.id}`);
  const [k, n] = [await nguoi(page, 'khach', 'Người hai vai'), await nguoi(page, 'ncc', 'Nguồn hai vai')];
  await goi(page, 'post', `/api/doi-tac/${k.id}/cung-la`, { ncc_id: n.id });
  await goi(page, 'post', '/api/ban-hang', { khoa_lap: crypto.randomUUID(), khach_id: k.id, dong: [{ don_vi_id, so_luong: 2, don_gia: 50_000 }] });
  await goi(page, 'post', '/api/nhap-hang', { cho_quy_am: true, khoa_lap: crypto.randomUUID(), hoan_thanh: true, ncc_id: n.id, dong: [{ don_vi_id, so_luong: 2, don_gia: 30_000 }] }); // biome-ignore format: gọn
  const q0 = await quy(page);
  await page.goto('/doi-tac/khach');
  await page.getByRole('searchbox').fill(k.ma);
  await expect(page.locator('tr.bam')).toHaveCount(1);
  await page.locator('tr.bam').click();
  await bam(page, 'Cấn trừ nợ');
  await expect(hop(page).getByLabel('Số tiền cấn trừ')).toHaveValue('60.000');
  await hop(page).getByLabel('Số tiền cấn trừ').fill('25000');
  await bam(page, 'Cấn trừ');
  await bao(page, 'Đã cấn trừ nợ');
  expect([await no(page, k.id), await no(page, n.id), await quy(page)]).toEqual([75_000, 35_000, q0]);
});

test('chuyển hàng nhận thiếu: phần thiếu về lại kho gửi, hai kho cộng lại không đổi', async ({ page }) => {
  const h = await taoHang(page, { ten: 'Thùng chuyển thử luồng', ton_dau: 20 });
  const [cn1, cn2] = await goi<{ id: string; ten: string }[]>(page, 'get', '/api/chi-nhanh');
  await page.goto('/phieu/CH/lap');
  await page.getByLabel('Chuyển đến chi nhánh').selectOption({ label: cn2!.ten });
  await them(page, 'thung chuyen thu luong');
  await page.getByLabel('Số lượng Thùng chuyển thử luồng').fill('5');
  await bam(page, 'Chuyển hàng');
  await hop(page).getByRole('button', { name: 'Chuyển hàng' }).click();
  await expect(page).toHaveURL(/\/phieu\/CH(\?|$)/);
  expect(await ton(page, h.id)).toBe(15);
  const doi = (ten: string) => Promise.all([page.waitForEvent('load'), page.getByLabel('Chi nhánh đang làm').selectOption({ label: ten })]);
  await doi(cn2!.ten);
  await page.locator('tr.bam').first().click();
  await bam(page, 'Nhận hàng');
  await hop(page).getByLabel('Số thực nhận Thùng chuyển thử luồng').fill('3');
  await hop(page).getByRole('button', { name: 'Nhận hàng' }).click();
  await bao(page, /Đã nhận CH\d+, 1 mặt hàng nhận thiếu/);
  const o = (id: string) =>
    page.request.get(`/api/hang-hoa/${h.id}`, { headers: { 'x-ung-dung': '1', 'x-chi-nhanh': id } }).then(async (r) => Number((await r.json()).ton));
  expect([await o(cn1!.id), await o(cn2!.id)]).toEqual([17, 3]);
  await doi(cn1!.ten);
});

test('nhập hàng nhiều khoản chi phí: nợ nhà cung cấp, giá vốn đều gồm chi phí', async ({ page }) => {
  const h = await taoHang(page, { ten: 'Bao nhập thử luồng', ton_dau: 0, gia_von_dau: 0 });
  const n = await nguoi(page, 'ncc', 'Nguồn nhập thử luồng');
  await page.goto('/phieu/PN/lap');
  await them(page, 'bao nhap thu luong');
  await page.getByLabel('Số lượng Bao nhập thử luồng').fill('10');
  await page.getByLabel('Giá nhập Bao nhập thử luồng').fill('20000');
  await page.getByRole('combobox', { name: /nhà cung cấp/i }).fill('nguon nhap thu luong');
  await goiY(page);
  await page.getByText('Thông tin thêm').click();
  for (const [i, [ten, so]] of [
    ['Phí bến bãi', '5000'],
    ['Phí cân', '15000'],
  ].entries()) {
    await page.getByLabel('Thêm khoản phí tính vào tiền phải trả').selectOption('khac');
    await page.getByLabel(`Tên khoản ${i + 1}`).fill(ten!);
    await page.getByLabel(`Số tiền ${ten}`).fill(so!);
  }
  await bam(page, 'Nhập hàng');
  await hop(page).getByRole('button', { name: 'Nhập hàng', exact: true }).click();
  await expect(page).toHaveURL(/\/phieu\/PN(\?|$)/);
  const r = await goi(page, 'get', `/api/hang-hoa/${h.id}`);
  expect([await no(page, n.id), Number(r.ton), Number(r.gia_von)]).toEqual([220_000, 10, 22_000]);
});

test('thu khác nhiều khoản khi bán, trả hàng hoàn lại thu khác, không quá số đã thu', async ({ page }) => {
  const h = await taoHang(page, { ten: 'Quạt thu khác', gia_ban: 100_000 });
  const q0 = await quy(page);
  await page.goto('/ban-hang');
  await them(page, 'quat thu khac');
  await page.getByLabel('Số lượng Quạt thu khác').fill('2');
  await bam(page, 'Chọn khoản');
  for (const [i, [ten, so]] of [
    ['Công lắp', '30000'],
    ['Phí thang máy', '12000'],
  ].entries()) {
    await hop(page).getByLabel('Thêm khoản thu khác').selectOption('khac');
    await hop(page)
      .getByLabel(`Tên khoản ${i + 1}`)
      .fill(ten!);
    await hop(page).getByLabel(`Số tiền ${ten}`).fill(so!);
  }
  await hop(page).getByRole('button', { name: 'Áp dụng' }).click();
  await tong(page, '242.000');
  const ma = await ban(page);
  expect((await quy(page)) - q0).toBe(242_000);
  await mo(page, 'HD', ma);
  await expect(page.getByText('Công lắp').first()).toBeVisible();
  await bam(page, 'Trả hàng');
  await hop(page).getByLabel('Số lượng trả Quạt thu khác').fill('1');
  const hoan = hop(page).getByLabel(/^Thu khác hoàn lại, còn hoàn được 42\.000 đ/);
  await hoan.fill('50000');
  await hoan.blur();
  await expect(hoan).toHaveValue('42.000');
  await hoan.fill('12000');
  await hop(page).locator('.nut.chinh').click();
  await bao(page, /TH\d+/);
  expect([(await quy(page)) - q0, await ton(page, h.id)]).toEqual([130_000, 9]);
  await mo(page, 'HD', ma);
  await bam(page, 'Trả hàng');
  await expect(hop(page).getByLabel(/còn hoàn được 30\.000 đ/)).toBeVisible();
});

test('khuyến mại tặng hàng, giảm hàng mua kèm và tặng voucher: gợi ý ở quầy, số tiền và kho đúng', async ({ page }) => {
  const [a, b, c] = [
    await taoHang(page, { ten: 'Sữa tắm luồng', gia_ban: 100_000 }),
    await taoHang(page, { ten: 'Khăn luồng', gia_ban: 20_000 }),
    await taoHang(page, { ten: 'Bàn chải luồng', gia_ban: 30_000 }),
  ];
  await nguoi(page, 'khach', 'Khách quà luồng');
  await goi(page, 'post', '/api/voucher/dot', { ten: 'Quà lần sau luồng', giam: 15_000, tu_ngay: ngay(), den_ngay: ngay(), so_luong: 2 });
  await page.goto('/khuyen-mai');
  const lap = async (ten: string, hinh: string) => {
    await bam(page, 'Thêm chương trình');
    await hop(page).getByLabel('Tên chương trình').fill(ten);
    await hop(page).getByLabel('Hình thức').selectOption({ label: hinh });
  };
  const muaSua = async (sl: string) => {
    await hop(page).getByLabel('Áp dụng cho').selectOption('hang');
    await hop(page).getByRole('combobox', { name: 'Tìm hàng' }).fill('sua tam luong');
    await goiY(page);
    await hop(page).getByLabel('Mua từ số lượng (đơn vị cơ bản)').fill(sl);
  };
  const luu = async () => {
    await hop(page).getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  };
  await lap('Mua 2 tặng khăn luồng', 'Tặng hàng');
  await muaSua('2');
  await hop(page).getByRole('combobox', { name: 'Tìm món để tặng' }).fill('khan luong');
  await goiY(page);
  await luu();
  await lap('Kèm bàn chải luồng', 'Mua hàng này, giảm giá hàng kia');
  await muaSua('1');
  await hop(page).getByRole('combobox', { name: 'Tìm món được giảm' }).fill('ban chai luong');
  await goiY(page);
  await hop(page).getByLabel('Giảm (%)').fill('50');
  await luu();
  await lap('Tặng voucher luồng', 'Tặng voucher');
  await hop(page).getByLabel('Tiền hàng từ').fill('200000');
  await hop(page).getByLabel('Tặng một voucher của đợt').selectOption({ label: 'Quà lần sau luồng' });
  await luu();

  const q0 = await quy(page);
  await page.goto('/ban-hang');
  await chonKhach(page, 'khach qua luong');
  await them(page, 'sua tam luong');
  await page.getByLabel('Số lượng Sữa tắm luồng').fill('2');
  await page.getByRole('button', { name: /^Tặng Khăn luồng/ }).click();
  await page.getByRole('button', { name: /^Thêm Bàn chải luồng/ }).click();
  await expect(page.getByText(/Bán xong khách được tặng voucher Quà lần sau luồng/)).toBeVisible();
  await tong(page, '215.000');
  await page.keyboard.press('F9');
  const cau = await page
    .getByText(/Đã bán HD\d+.*Tặng khách voucher/)
    .first()
    .innerText();
  const [ma, vc] = [/HD\d+/.exec(cau)![0], /voucher (\S+)/.exec(cau)![1]!];
  expect([(await quy(page)) - q0, await ton(page, a.id), await ton(page, b.id), await ton(page, c.id)]).toEqual([215_000, 8, 9, 9]);

  // Nhận trả hàng của hóa đơn này thì màn nhắc voucher đã tặng và món tặng.
  await mo(page, 'HD', ma);
  await bam(page, 'Trả hàng');
  await expect(hop(page).getByText(/Khách được tặng voucher \S+ kèm hóa đơn này/)).toBeVisible();
  await expect(hop(page).getByText(/Hóa đơn này có hàng tặng: Khăn luồng/)).toBeVisible();

  // Khách quay lại dùng voucher vừa được tặng.
  await page.goto('/ban-hang');
  await chonKhach(page, 'khach qua luong');
  await them(page, 'khan luong');
  await bam(page, 'Nhập mã');
  await page.getByLabel('Mã voucher').fill(vc.replace(/\.$/, ''));
  await bam(page, 'Dùng mã này');
  await tong(page, '5.000');
  const ma2 = await ban(page);
  // Voucher đã dùng thì hóa đơn tặng không hủy được, hủy hóa đơn dùng trước rồi mới được.
  await mo(page, 'HD', ma);
  await bam(page, 'Hủy phiếu');
  await hop(page).getByLabel(/Lý do/).fill('Lập nhầm');
  await hop(page).getByRole('button', { name: 'Hủy phiếu' }).click();
  await expect(hop(page).locator('.loi')).toContainText(ma2);
  for (const m of [ma2, ma]) {
    await mo(page, 'HD', m);
    await huy(page);
  }
  expect([(await quy(page)) - q0, await ton(page, a.id), await ton(page, b.id), await ton(page, c.id)]).toEqual([0, 10, 10, 10]);
  for (const k of (await goi(page, 'get', '/api/khuyen-mai')).dong.filter((x: { ten: string }) => x.ten.endsWith('luồng')))
    await goi(page, 'put', `/api/khuyen-mai/${k.id}`, { ...k, muc: Number(k.muc), sl_tu: Number(k.sl_tu), hoat_dong: false });
});

test('đợt voucher: bán thu tiền vào quỹ, gộp hai mã ở một hóa đơn, hủy thì trả lại tiền và mã', async ({ page }) => {
  await taoHang(page, { ten: 'Nồi voucher luồng', gia_ban: 100_000 });
  const q0 = await quy(page);
  await page.goto('/voucher');
  await page.getByRole('tab', { name: 'Đợt phát hành' }).click();
  await bam(page, 'Thêm đợt');
  await hop(page).getByLabel('Tên đợt').fill('Đợt bán luồng');
  await hop(page).getByLabel('Số lượng mã của đợt').fill('3');
  await hop(page).getByLabel('Giảm bao nhiêu tiền').fill('60000');
  await hop(page).getByText('Thông tin thêm: hàng phải mua').click();
  await hop(page).getByLabel('Cho dùng nhiều voucher trên một hóa đơn').check();
  await Promise.all([page.waitForEvent('download'), bam(page, 'Tạo đợt và tải danh sách mã')]);
  await page.locator('main tr').filter({ hasText: 'Đợt bán luồng' }).getByRole('button', { name: 'Phát hành' }).click();
  await hop(page).getByLabel('Phát hành bằng cách').selectOption('1');
  await hop(page)
    .getByLabel(/^Số lượng, còn 3 mã/)
    .fill('2');
  await hop(page).getByLabel('Giá bán một voucher').fill('50000');
  await bam(page, 'Bán, thu 100.000 đ');
  await expect(hop(page).getByText('Đọc hoặc nhắn mã cho khách')).toBeVisible();
  const ma = await hop(page).locator('.ds-voucher b').allInnerTexts();
  expect(ma).toHaveLength(2);
  await bam(page, 'Xong');
  expect((await quy(page)) - q0).toBe(100_000);
  const l0 = await lai(page);
  await page.goto('/ban-hang');
  await them(page, 'noi voucher luong');
  await bam(page, 'Nhập mã');
  await page.getByLabel('Mã voucher').fill(ma[0]!);
  await bam(page, 'Dùng mã này');
  await tong(page, '40.000');
  await bam(page, 'Thêm voucher khác');
  await page.getByLabel('Mã voucher').fill(ma[1]!);
  await bam(page, 'Dùng mã này');
  await tong(page, '0');
  const hd = await ban(page);
  expect([(await quy(page)) - q0, (await lai(page)).loi_nhuan - l0.loi_nhuan]).toEqual([100_000, -30_000]);
  await mo(page, 'HD', hd);
  await huy(page);
  // Hai mã dùng lại được, rồi hủy lần bán voucher thì tiền ra khỏi quỹ.
  for (const m of ma) expect((await goi(page, 'get', `/api/voucher?q=${m}`)).dong[0].ma_hoa_don).toBeNull();
  await page.goto('/voucher');
  await page.getByRole('searchbox').fill(ma[0]!);
  await expect(page.locator('main tbody tr')).toHaveCount(1);
  await bam(page, 'Hủy mã');
  await hop(page).getByRole('button', { name: /^Hủy/ }).last().click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await quy(page)).toBe(q0);
});

test('đơn đặt: không trừ kho khi đặt, tắt đặt quá tồn thì chặn', async ({ page }) => {
  const h = await taoHang(page, { ten: 'Máy đặt luồng', ton_dau: 4 });
  await nguoi(page, 'khach', 'Khách đặt luồng');
  const { thiet_lap } = await goi(page, 'get', '/api/toi');
  await goi(page, 'put', '/api/thiet-lap', { dat_het_ton: false });
  await page.goto('/ban-hang');
  await chonKhach(page, 'khach dat luong');
  await them(page, 'may dat luong');
  await page.getByLabel('Số lượng Máy đặt luồng').fill('5');
  await bam(page, 'Đặt hàng, nhận cọc');
  await expect(hop(page).locator('.loi')).toContainText('Máy đặt luồng chỉ còn đặt được 4 cái');
  await expect(hop(page).getByRole('button', { name: 'Lập đơn đặt hàng' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByLabel('Số lượng Máy đặt luồng').fill('4');
  await bam(page, 'Đặt hàng, nhận cọc');
  await bam(page, 'Lập đơn đặt hàng');
  await bao(page, /Đã lập đơn đặt hàng DH\d+/);
  expect(await ton(page, h.id)).toBe(4);
  await goi(page, 'put', '/api/thiet-lap', { dat_het_ton: thiet_lap.dat_het_ton });
});

test('đổi người bán và ghi chú của hóa đơn đã bán: tiền, kho giữ nguyên', async ({ page }) => {
  const h = await taoHang(page, { ten: 'Ấm đổi người luồng' });
  await page.goto('/ban-hang');
  await them(page, 'am doi nguoi luong');
  const ma = await ban(page);
  const q0 = await quy(page);
  await mo(page, 'HD', ma);
  await bam(page, 'Sửa ghi chú, người bán');
  await hop(page).getByLabel('Người bán').selectOption({ label: 'Thu ngân mẫu' });
  await hop(page).getByLabel('Ghi chú').fill('Đổi người luồng');
  await bam(page, 'Lưu');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.getByText('Đổi người luồng').first()).toBeVisible();
  await expect(page.locator('td.chi-tiet').getByText('Thu ngân mẫu').first()).toBeVisible();
  expect([await quy(page), await ton(page, h.id)]).toEqual([q0, 9]);
});

test('hàng tắt tích điểm thì không cộng điểm, hàng tắt bán trực tiếp thì quầy không tìm thấy', async ({ page }) => {
  const [a, b] = [
    await taoHang(page, { ten: 'Bột có điểm luồng', gia_ban: 100_000 }),
    await taoHang(page, { ten: 'Bột không điểm luồng', gia_ban: 100_000 }),
  ];
  const k = await nguoi(page, 'khach', 'Khách điểm luồng');
  const { thiet_lap } = await goi(page, 'get', '/api/toi');
  await goi(page, 'put', '/api/thiet-lap', { diem_muc: 10_000 });
  const tat = async (id: string, nhan: string) => {
    const { ma } = await goi(page, 'get', `/api/hang-hoa/${id}`);
    await page.goto('/hang-hoa');
    await page.getByRole('searchbox').fill(ma);
    await expect(page.locator('tr.bam')).toHaveCount(1);
    await page.locator('tr.bam').click();
    await page.getByRole('button', { name: 'Sửa', exact: true }).click();
    await hop(page).getByText('Thêm thông tin').click();
    await hop(page).getByLabel(nhan, { exact: true }).uncheck();
    await hop(page).getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  };
  await tat(b.id, 'Tích điểm cho khách');
  await page.goto('/ban-hang');
  await chonKhach(page, 'khach diem luong');
  await them(page, 'bot co diem luong');
  await them(page, 'bot khong diem luong');
  await tong(page, '200.000');
  await ban(page);
  expect((await goi(page, 'get', `/api/doi-tac/${k.id}/so-no`)).doi_tac.diem).toBe(10);
  await tat(a.id, 'Bán trực tiếp');
  await page.goto('/ban-hang');
  const o = page.getByRole('combobox', { name: /^Tìm hàng/ });
  await o.fill('bot khong diem luong');
  await expect(page.locator('.goi-y [role=option]').filter({ hasText: 'Bột không điểm luồng' })).toBeVisible();
  await o.fill('bot co diem luong');
  await expect(page.locator('.goi-y [role=option]').filter({ hasText: 'Bột có điểm luồng' })).toHaveCount(0);
  await goi(page, 'put', '/api/thiet-lap', { diem_muc: thiet_lap.diem_muc });
});

test('đổi giá hàng loạt: xem trước rồi mới ghi, đúng công thức, hóa đơn cũ giữ giá cũ', async ({ page }) => {
  const h = await taoHang(page, { ten: 'Ly đổi giá luồng', gia_ban: 48_000 });
  await goi(page, 'post', '/api/bang-gia', { ten: 'Giá sỉ luồng' });
  await page.goto('/ban-hang');
  await them(page, 'ly doi gia luong');
  const ma = await ban(page);
  await page.goto('/bang-gia');
  await page.getByLabel('Bảng giá', { exact: true }).selectOption({ label: 'Giá sỉ luồng' });
  await page.getByRole('searchbox').fill('ly doi gia luong');
  await expect(page.locator('main tbody tr')).toHaveCount(1);
  await bam(page, 'Đổi giá hàng loạt');
  await hop(page).getByLabel('Đổi giá của').selectOption({ label: 'Giá sỉ luồng' });
  await hop(page).getByLabel('Tăng hay giảm').selectOption('-1');
  await hop(page).getByLabel('Mức').fill('10');
  await hop(page).getByLabel('Làm tròn').selectOption('1000');
  await bam(page, 'Xem trước');
  await expect(hop(page).getByText('43.000')).toBeVisible();
  await bam(page, 'Ghi 1 giá mới');
  await bao(page, 'Đã đổi giá 1 dòng');
  await page.goto('/ban-hang');
  await page.getByRole('combobox', { name: 'Bảng giá' }).selectOption({ label: 'Giá sỉ luồng' });
  await them(page, 'ly doi gia luong');
  await tong(page, '43.000');
  await mo(page, 'HD', ma);
  await expect(page.locator('td.chi-tiet')).toContainText('48.000');
  expect(Number((await goi(page, 'get', `/api/hang-hoa/${h.id}`)).gia_ban)).toBe(48_000);
});
