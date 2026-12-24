// Bản 1.6.0: nút Chọn cột ở góc trên, dấu sao, tìm theo từng ô, xuất chi tiết, làm nhiều dòng một lần.
import type { Page } from '@playwright/test';
import { batIn, daIn, expect, goi, taoHang, test, vao } from './giup.ts';

const moi = () => crypto.randomUUID().slice(0, 8);
const khoa = () => crypto.randomUUID();
const lap = (page: Page, duong: string, dv: string, o: object = {}) =>
  goi<{ id: string; ma: string }>(page, 'post', duong, { khoa_lap: khoa(), dong: [{ don_vi_id: dv, so_luong: 1, don_gia: 50_000 }], ...o });
/** Hàng riêng của bài thử, kèm đơn vị cơ bản để lập phiếu. */
const hang = async (page: Page, o: Record<string, unknown> = {}) => {
  const s = moi();
  const { id } = await taoHang(page, { ten: `Hàng thử ${s}`, ma: `T${s}`, ...o });
  const [h] = await goi<{ don_vi_id: string }[]>(page, 'post', '/api/phieu/hang', { hang: [id] });
  return { id, ma: `T${s}`, ten: `Hàng thử ${s}`, dv: h!.don_vi_id };
};
const khach = (page: Page, ten = `Khách thử ${moi()}`) => goi<{ id: string }>(page, 'post', '/api/doi-tac', { loai: 'khach', ten });
const tien = (so: number) => [{ phuong_thuc: 'tien_mat', so_tien: so }];
/** Gõ ô tìm rồi đợi bảng ra đúng kết quả: đánh dấu dòng trước lúc đó thì bảng mới về sẽ bỏ dấu. */
const tim = (page: Page, chu: string) =>
  Promise.all([page.waitForResponse((r) => new URL(r.url()).searchParams.get('q') === chu), page.getByRole('searchbox').first().fill(chu)]);
const o = (page: Page, ten: string) => page.locator('.loc-them').getByRole('searchbox', { name: ten, exact: true });

for (const [may, rong, cao] of [
  ['máy tính', 1280, 800],
  ['điện thoại', 390, 780],
] as const)
  test(`Chọn cột nằm ngay trên đầu bảng, bật tắt được, nhớ lần sau (${may})`, async ({ page }) => {
    await page.setViewportSize({ width: rong, height: cao });
    await vao(page);
    await page.goto('/hang-hoa');
    const bang = page.locator('table').first();
    await expect(bang.locator('tbody tr').first()).toBeVisible();
    const nut = page.locator('.chon-cot > summary');
    const [n, b] = [(await nut.boundingBox())!, (await bang.boundingBox())!];
    expect(n.y + n.height).toBeLessThanOrEqual(b.y + 1);
    await nut.click();
    const khung = page.locator('.chon-cot > div');
    const k = (await khung.boundingBox())!;
    expect(k.x).toBeGreaterThanOrEqual(0);
    expect(k.x + k.width).toBeLessThanOrEqual(rong);
    const cot = (ten: string) => bang.locator('th').filter({ hasText: new RegExp(`^${ten}$`) });
    await expect(cot('Người tạo')).toHaveCount(1);
    await expect(cot('Mã vạch')).toHaveCount(0);
    await khung.getByLabel('Mã vạch', { exact: true }).check();
    await khung.getByLabel('Người tạo', { exact: true }).uncheck();
    await expect(cot('Mã vạch')).toHaveCount(1);
    await expect(cot('Người tạo')).toHaveCount(0);
    await page.reload();
    await expect(cot('Mã vạch')).toHaveCount(1);
    await expect(cot('Người tạo')).toHaveCount(0);
    await nut.click();
    await khung.getByRole('button', { name: 'Về như ban đầu' }).click();
    await expect(cot('Người tạo')).toHaveCount(1);
    await expect(cot('Mã vạch')).toHaveCount(0);
  });

test('đánh dấu sao một hàng rồi chỉ xem hàng có sao; mở lại vẫn còn', async ({ page }) => {
  await vao(page);
  const h = await hang(page);
  await page.goto('/hang-hoa');
  await tim(page, h.ma);
  const dong = page.locator('tr.bam');
  await expect(dong).toHaveCount(1);
  const sao = dong.getByRole('button', { name: /dấu sao/ });
  await expect(sao).toHaveAttribute('aria-pressed', 'false');
  await sao.click();
  await expect(sao).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await page.getByLabel('Chỉ xem dòng có dấu sao').check();
  await expect(page.locator('tr.bam', { hasText: h.ma })).toHaveCount(1);
  await tim(page, h.ma);
  await sao.click();
  await expect(sao).toHaveAttribute('aria-pressed', 'false');
});

test('tìm theo từng ô: ghi chú, tên hàng, khách; xóa các ô thì ra lại hết', async ({ page }) => {
  await vao(page);
  const h = await hang(page);
  const k = await khach(page);
  const ghi = `giao cổng sau ${moi()}`;
  const co = await lap(page, '/api/ban-hang', h.dv, { khach_id: k.id, ghi_chu: ghi, thanh_toan: tien(50_000) });
  await lap(page, '/api/ban-hang', h.dv, { thanh_toan: tien(50_000) });
  await page.goto('/phieu/HD');
  await page.getByText('Tìm theo từng ô').click();
  const dong = page.locator('tr.bam');
  await o(page, 'Mã, tên hàng').fill(h.ten);
  await expect(dong).toHaveCount(2);
  await o(page, 'Ghi chú của phiếu').fill(ghi);
  await expect(dong).toHaveCount(1);
  await expect(dong).toContainText(co.ma);
  await expect(page.getByText('đang tìm 2 ô')).toBeVisible();
  await o(page, 'Ghi chú của phiếu').fill('');
  await o(page, 'Mã, tên, điện thoại khách').fill('không có khách này');
  await expect(dong).toHaveCount(0);
  await page.getByRole('button', { name: 'Xóa các ô tìm' }).click();
  await expect(o(page, 'Mã, tên hàng')).toHaveValue('');
  await expect(dong.first()).toBeVisible();
});

test('sổ quỹ đang tìm theo từng ô: bấm Bỏ lọc thì các ô đó cũng trống, sổ hiện lại đủ', async ({ page }) => {
  await vao(page);
  await page.goto('/so-quy');
  await page.getByText('Tìm theo từng ô').click();
  await o(page, 'Mã phiếu').fill('không có phiếu này');
  await expect(page.getByText('Đang lọc một phần của sổ')).toBeVisible();
  await page.getByRole('button', { name: 'Bỏ lọc' }).click();
  await expect(o(page, 'Mã phiếu')).toHaveValue('');
  await expect(page.getByText('Đang lọc một phần của sổ')).toHaveCount(0);
});

test('xuất chi tiết: mỗi món một dòng, theo đúng ô lọc', async ({ page }) => {
  await vao(page);
  const [a, b] = [await hang(page), await hang(page)];
  const ghi = `xuất ${moi()}`;
  const hd = await goi<{ ma: string }>(page, 'post', '/api/ban-hang', {
    khoa_lap: khoa(),
    ghi_chu: ghi,
    dong: [
      { don_vi_id: a.dv, so_luong: 2, don_gia: 50_000 },
      { don_vi_id: b.dv, so_luong: 1, don_gia: 30_000, giam_gia: 5000 },
    ],
    thanh_toan: tien(125_000),
  });
  await page.goto('/phieu/HD');
  await page.getByText('Tìm theo từng ô').click();
  await o(page, 'Ghi chú của phiếu').fill(ghi);
  await expect(page.locator('tr.bam')).toHaveCount(1);
  const [tep] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xuất chi tiết' }).click()]);
  const { readSheet } = await import('read-excel-file/node');
  const [dau, ...dong] = await readSheet(await tep.path());
  const cot = (ten: string) => dong.map((d) => d[dau!.indexOf(ten)]);
  expect(cot('Mã phiếu')).toEqual([hd.ma, hd.ma]);
  expect(cot('Mã hàng').sort()).toEqual([a.ma, b.ma].sort());
  expect(cot('Số lượng').sort()).toEqual([1, 2]);
  expect(cot('Thành tiền').reduce((t: number, x) => t + Number(x), 0)).toBe(125_000);
});

test('gộp hai đơn đặt của một khách: đơn mới giữ đủ hàng và tiền cọc', async ({ page }) => {
  await vao(page);
  const h = await hang(page);
  const k = await khach(page);
  const [a, b] = [
    await lap(page, '/api/dat-hang', h.dv, { doi_tac_id: k.id, coc: 20_000 }),
    await lap(page, '/api/dat-hang', h.dv, { doi_tac_id: k.id, coc: 10_000, giao_dat: { dia_chi: 'Ngõ Một' } }),
  ];
  await page.goto('/phieu/DH');
  await tim(page, h.ten);
  await expect(page.locator('tr.bam')).toHaveCount(2);
  await page.getByLabel(`Chọn ${a.ma}`).check();
  await expect(page.getByRole('button', { name: 'Gộp đơn' })).toBeDisabled();
  await page.getByLabel(`Chọn ${b.ma}`).check();
  await page.getByRole('button', { name: 'Gộp đơn' }).click();
  await expect(page.locator('dialog')).toContainText('tiền cọc 30.000 đ');
  await expect(page.locator('dialog')).toContainText('Có đơn chưa ghi nơi giao');
  await page.locator('dialog').getByRole('button', { name: 'Gộp đơn' }).click();
  await expect(page.getByText(/Đã gộp thành đơn DH\d+/)).toBeVisible();
  const { dong } = await goi<{ dong: { ma: string; tong: number; da_tra: number; trang_thai: string }[] }>(
    page,
    'get',
    `/api/chung-tu?loai=DH&tim_hang=${encodeURIComponent(h.ten)}`,
  );
  expect(dong.filter((d) => d.trang_thai === 'huy').map((d) => d.ma)).toEqual(expect.arrayContaining([a.ma, b.ma]));
  expect(dong.filter((d) => d.trang_thai !== 'huy')).toMatchObject([{ tong: 100_000, da_tra: 30_000 }]);
});

test('in nhiều hóa đơn một lần, mỗi hóa đơn một tờ', async ({ page }) => {
  await batIn(page);
  await vao(page);
  const h = await hang(page);
  const ds = [];
  for (let i = 0; i < 3; i++) ds.push(await lap(page, '/api/ban-hang', h.dv, { thanh_toan: tien(50_000) }));
  await page.goto('/phieu/HD');
  await tim(page, h.ten);
  await expect(page.locator('tr.bam')).toHaveCount(3);
  await page.getByLabel('Chọn cả trang', { exact: true }).check();
  // Ghi lại số tờ và chỗ ngắt trang ngay lúc in, vì khung in bị bỏ đi sau đó.
  await page.evaluate(() => {
    new MutationObserver(() => {
      const f = document.querySelector('iframe[aria-hidden=true]') as HTMLIFrameElement | null;
      f?.addEventListener('load', () =>
        setTimeout(() => {
          const d = f.contentDocument;
          if (d) (window as any).ngat = [...d.querySelectorAll('.to')].map((e) => d.defaultView!.getComputedStyle(e).breakBefore);
        }),
      );
    }).observe(document.body, { childList: true });
  });
  await page.getByRole('button', { name: 'In 3 phiếu' }).click();
  await expect.poll(async () => (await daIn(page)).length).toBe(1);
  const giay = (await daIn(page))[0]!;
  for (const d of ds) expect(giay.split(d.ma).length - 1, d.ma).toBeGreaterThanOrEqual(1);
  await expect.poll(() => page.evaluate(() => (window as any).ngat)).toEqual(['auto', 'page', 'page']);
});

test('đổi người bán nhiều hóa đơn, giao nhiều khách cho một người phụ trách', async ({ page }) => {
  await vao(page);
  const h = await hang(page);
  const nhom = `Khách ${moi()}`;
  const [a, b] = [await khach(page, `${nhom} một`), await khach(page, `${nhom} hai`)];
  for (const k of [a, b]) await lap(page, '/api/ban-hang', h.dv, { khach_id: k.id, thanh_toan: tien(50_000) });
  await page.goto('/phieu/HD');
  await tim(page, h.ten);
  await expect(page.locator('tr.bam')).toHaveCount(2);
  for (const x of await page.locator('tbody').getByRole('checkbox').all()) await x.check();
  await page.getByRole('button', { name: 'Đổi người bán' }).click();
  const hop = page.locator('dialog');
  await expect(hop.getByRole('button', { name: 'Lưu' })).toBeDisabled();
  await expect(hop.getByLabel('Người bán mới').locator('option')).not.toHaveCount(1);
  const ten = (await hop.getByLabel('Người bán mới').locator('option').last().textContent())!;
  await hop.getByLabel('Người bán mới').selectOption({ label: ten });
  await hop.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByText('Đã đổi người bán của 2 hóa đơn')).toBeVisible();
  const r = await goi<{ dong: { nguoi_ban: string }[] }>(page, 'get', `/api/chung-tu?loai=HD&tim_hang=${encodeURIComponent(h.ten)}`);
  expect(new Set(r.dong.map((d) => d.nguoi_ban))).toEqual(new Set([ten]));

  await page.goto('/doi-tac/khach');
  await tim(page, nhom);
  await expect(page.locator('tr.bam')).toHaveCount(2);
  for (const x of await page.locator('tbody').getByRole('checkbox').all()) await x.check();
  await page.getByRole('button', { name: 'Đổi người phụ trách' }).click();
  await hop.getByLabel('Người phụ trách').selectOption({ label: ten });
  await hop.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByText('Đã đổi người phụ trách của 2 khách')).toBeVisible();
});

test('chọn nhiều hàng rồi sang in tem, nhập hàng, đặt hàng nhà cung cấp', async ({ page }) => {
  await vao(page);
  const s = moi();
  const ds = [await hang(page, { ten: `Món một ${s}` }), await hang(page, { ten: `Món hai ${s}` })];
  const chon = async () => {
    await page.goto('/hang-hoa');
    await tim(page, s);
    await expect(page.locator('tr.bam')).toHaveCount(2);
    for (const h of ds) await page.getByLabel(`Chọn ${h.ma}`).check();
  };
  await chon();
  await page.getByRole('button', { name: 'In tem mã' }).click();
  await expect(page.getByLabel(`Số tem Món một ${s}`)).toHaveValue('1');
  await expect(page.getByLabel(`Số tem Món hai ${s}`)).toHaveValue('1');
  for (const [nut, dau] of [
    ['Nhập hàng', 'Lập phiếu nhập hàng'],
    ['Đặt hàng nhập', /đặt hàng/i],
  ] as const) {
    await chon();
    await page.getByRole('button', { name: nut, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(dau);
    await expect(page.locator('main tbody tr', { hasText: s })).toHaveCount(2);
  }
  await page.goto('/hang-hoa');
  await tim(page, ds[0]!.ma);
  await page.locator('tr.bam', { hasText: ds[0]!.ma }).click();
  await page.getByRole('link', { name: 'Nhập hàng', exact: true }).last().click();
  await expect(page.locator('main tbody tr', { hasText: `Món một ${s}` })).toHaveCount(1);
});
