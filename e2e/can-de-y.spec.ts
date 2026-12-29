// Mục Cần để ý ở Tổng quan: bấm dòng nào cũng ra đúng số dòng, đúng số tiền vừa đọc. Con số và danh sách do hai câu hỏi khác nhau đếm nên dễ lệch.
import type { Page } from '@playwright/test';
import { expect, goi, test, vao } from './giup.ts';
import { ban, hang, khoa, ngay, nguoi } from './giup-noi.ts';

test.beforeEach(async ({ page }) => vao(page));

/** Gọi máy chủ như đang đứng ở chi nhánh khác. */
const o = (page: Page, cn: string) => async (duong: string, than: object) => {
  const r = await page.request.post(duong, { headers: { 'x-ung-dung': '1', 'x-chi-nhanh': cn }, data: than });
  if (!r.ok()) throw new Error(`${duong}: ${r.status()} ${await r.text()}`);
  return r.json();
};
const thang = (lui: number) => {
  const d = new Date(`${ngay().slice(0, 7)}-15T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - lui);
  return d.toISOString().slice(0, 7);
};

test('mỗi dòng ở Cần để ý mở ra đúng những phiếu đã đếm', async ({ page }) => {
  test.setTimeout(90_000);
  const so = Date.now() % 1_000_000;
  const a = (await goi(page, 'get', '/api/toi')).chi_nhanh[0].id as string;
  await goi(page, 'post', '/api/chi-nhanh', { ten: `Kho nhì ${so}` });
  const b = ((await goi(page, 'get', '/api/toi')).chi_nhanh as { id: string; ten: string }[]).find((c) => c.ten === `Kho nhì ${so}`)!.id;
  const [oA, oB] = [o(page, a), o(page, b)];

  const muc = page.locator('.khoi', { has: page.getByRole('heading', { name: 'Cần để ý' }) }).locator('li');
  const doc = async () => {
    await page.goto('/');
    await expect(muc.first()).toBeVisible();
    return muc.evaluateAll((ds) => ds.map((e) => [e.querySelector('a')!.textContent!, e.querySelector('b')!.textContent!] as const));
  };
  const truoc = Object.fromEntries(await doc());

  await hang(page, { ten: `Sắp hết ${so}`, ton_dau: 1, ton_min: 5 });
  const h = await hang(page, { ten: `Đủ hàng ${so}`, ton_dau: 100 });
  // Hai phiếu gửi đi, một phiếu gửi về: ở đây chỉ một phiếu là chờ mình nhận.
  const gui = (tu: typeof oA, den: string, so_luong: number) => tu('/api/chuyen-hang', { khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: den, dong: [{ don_vi_id: h.dv, so_luong }] }); // biome-ignore format: gọn
  const di = await gui(oA, b, 10);
  await oB(`/api/chuyen-hang/${di.id}/nhan`, { dong: [] });
  for (const [tu, den] of [[oA, b], [oA, b], [oB, a]] as const) await gui(tu, den, 2); // biome-ignore format: gọn
  // Lô quá hạn, lô sắp hết hạn và lô còn dài hạn, cùng một món.
  const l = await hang(page, { ten: `Theo lô ${so}`, theo_doi: 'lo', ton_dau: 0, gia_von_dau: 0 });
  const lo = [['QUA', -3], ['GAN', 5], ['XA', 200]].map(([ten, n]) => ({ so_lo: `${ten}${so}`, han_dung: ngay(Number(n)), so_luong: 2 })); // biome-ignore format: gọn
  await oA('/api/nhap-hang', {
    khoa_lap: khoa(),
    hoan_thanh: true,
    da_tra: 6_000,
    cho_quy_am: true,
    dong: [{ don_vi_id: l.dv, so_luong: 6, don_gia: 1_000, lo }],
  });
  const k = await nguoi(page, 'khach', `Khách để ý ${so}`);
  const mot = [{ don_vi_id: h.dv, so_luong: 1, don_gia: 50_000 }];
  await ban(page, mot, { khach_id: k.id });
  await ban(page, mot, { khach_id: k.id, giao: { nguoi_nhan: 'Cô Để Ý', sdt: '0900111222', dia_chi: 'Số 1' } });
  await oA('/api/sua-chua', { doi_tac_id: k.id, ten_hang: 'Quạt đứng', tinh_trang: 'Không quay', phi: 0 });
  await oA('/api/ca', { tien_dau_ca: 100_000 });
  await oA('/api/ca/ket', { tien_dem: 90_000, ly_do: 'Thử lệch' });
  // Lương đã chốt chưa trả ở hai tháng: hai người tháng trước, một người tháng này. Bảng lương mở theo tháng nên chỉ đếm tháng cũ nhất.
  for (const [i, lui] of [
    [1, 1],
    [2, 1],
    [3, 0],
  ] as const) {
    const nv = await oA('/api/nhan-vien', { ten: `Người để ý ${i} ${so}`, chi_nhanh_id: a });
    await goi(page, 'put', `/api/nhan-vien/${nv.id}/muc`, { muc_luong: 200_000, loai_luong: 'cong' });
    await goi(page, 'put', '/api/nhan-vien/cham-cong', { nhan_vien_id: nv.id, ngay: `${thang(lui)}-01`, loai: 'lam', cong: 1 });
    await oA(`/api/nhan-vien/${nv.id}/chot-luong`, { thang: thang(lui) });
  }

  const ds = await doc();
  const ten = ds.map(([t]) => t);
  const thangCu = thang(1).split('-').reverse().join('/');
  for (const t of ['Hàng sắp hết', 'Phiếu chuyển chờ nhận', 'Lô hết hạn hoặc sắp hết hạn', 'Đơn đang chờ giao', 'Máy đang sửa cho khách', 'Khách đang nợ', 'Ca đếm lệch tiền, chưa ghi sổ quỹ', `Nhân viên chưa nhận đủ lương tháng ${thangCu}`]) expect(ten).toContain(t); // biome-ignore format: gọn
  const nay = Object.fromEntries(ds);
  const them = (t: string) => Number(nay[t]) - Number(truoc[t] ?? 0);
  expect([them('Phiếu chuyển chờ nhận'), them('Lô hết hạn hoặc sắp hết hạn'), nay[`Nhân viên chưa nhận đủ lương tháng ${thangCu}`]]).toEqual([
    1,
    2,
    '2',
  ]);
  for (const [t, n] of ds) {
    await doc();
    await muc.getByRole('link', { name: t, exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tổng quan' })).toHaveCount(0);
    if (n === '0' || n === '0 đ') continue;
    const trang = page.locator('main');
    if (n.endsWith('đ')) await expect(trang, t).toContainText(n.replace(' đ', ''));
    else if (t.startsWith('Nhân viên')) await expect(trang.getByRole('button', { name: 'Trả lương' }), t).toHaveCount(Number(n));
    else await expect(trang.locator('.dau-bang').getByText(`${n} dòng`, { exact: true }), t).toBeVisible();
  }
});
