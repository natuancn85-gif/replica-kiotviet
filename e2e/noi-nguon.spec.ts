// Bấm một con số, một mã thì tới đúng nơi sinh ra nó: ca giữ tiền, hóa đơn tính hoa hồng, hóa đơn thay thế ở phần thuế, người dùng của chi nhánh, khách đồng ý nhận tin Zalo.
import type { Page } from '@playwright/test';
import { expect, goi, soiMan, test, tranNgang, vao } from './giup.ts';
import { ban, ct, hang, hop, khoa, ngay, nguoi } from './giup-noi.ts';

test.beforeEach(async ({ page }) => vao(page));

const THANG = ngay().slice(0, 7);
const tien = (so_tien: number) => ({ thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien }] });
const toi = async (page: Page) => (await goi(page, 'get', '/api/toi')) as { id: string; ten: string; thiet_lap: { dung_thue: boolean }; chi_nhanh: { id: string; ten: string }[] }; // biome-ignore format: gọn

test('phiếu thu tiền mặt: bấm ca giữ tiền thì sang Kết ca, đúng người và đúng ca đang mở; kết rồi thì đúng ca đã kết', async ({ page }) => {
  const h = await hang(page, { ten: 'Đèn ca', gia_ban: 60_000, ton_dau: 9, gia_von_dau: 1_000 });
  const { ten } = await toi(page);
  await goi(page, 'post', '/api/ca', { tien_dau_ca: 0 });
  try {
    const hd = await ban(page, [{ don_vi_id: h.dv, so_luong: 1, don_gia: 60_000 }], tien(60_000));
    const { dong } = await goi(page, 'get', `/api/so-quy?q=${hd.ma}`);
    const moPhieu = async () => {
      await page.goto('/so-quy');
      await page.locator('tr.bam', { hasText: dong[0].ma }).first().click();
      await expect(ct(page)).toContainText('Tiền nằm trong ca');
    };
    await moPhieu();
    expect(await soiMan(page)).toEqual([]);
    await ct(page)
      .getByRole('link', { name: new RegExp(`^Ca của ${ten}, mở lúc .*, chưa kết$`) })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Kết ca' })).toBeVisible();
    await expect(page.locator('tr.bam')).toHaveCount(1);
    await expect(page.locator('tr.bam')).toContainText(ten);
    await expect(page.locator('tr.bam')).toContainText('60.000');
    await goi(page, 'post', '/api/ca/ket', { tien_dem: 60_000 });
    await moPhieu();
    await ct(page)
      .getByRole('link', { name: new RegExp(`^Ca của ${ten}, mở lúc .*, kết lúc `) })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Kết ca' })).toBeVisible();
    // Mở ca đó ra thì thấy lại đúng hóa đơn vừa bán.
    await page.locator('tr.bam').first().click();
    await expect(ct(page)).toContainText(hd.ma);
  } finally {
    await goi(page, 'post', '/api/ca/ket', { tien_dem: 60_000 }).catch(() => undefined);
  }
});

test('phiếu lương: bấm các hóa đơn thì ra đúng những hóa đơn đã tính doanh thu cho người đó', async ({ page }) => {
  const h = await hang(page, { ten: 'Quạt lương', gia_ban: 80_000, ton_dau: 9, gia_von_dau: 1_000 });
  const { chi_nhanh } = await toi(page);
  const ten = `Cô Hoa Hồng ${Date.now() % 100_000}`;
  await goi(page, 'post', '/api/nguoi-dung', { ten_dang_nhap: `hh${Date.now() % 1_000_000}`, ten, vai_tro: 'thu_ngan', mat_khau: 'matkhau-thu-1', chi_nhanh: [{ id: chi_nhanh[0]!.id, vai_tro: null }] }); // biome-ignore format: gọn
  const u = ((await goi(page, 'get', '/api/nguoi-dung')) as { id: string; ten: string }[]).find((n) => n.ten === ten)!;
  const nv = await goi(page, 'post', '/api/nhan-vien', { ten, chi_nhanh_id: chi_nhanh[0]!.id, nguoi_dung_id: u.id });
  await goi(page, 'put', `/api/nhan-vien/${nv.id}/muc`, { loai_luong: 'thang', muc_luong: 0, hoa_hong: 10 });
  const dong = (so_luong: number) => [{ don_vi_id: h.dv, so_luong, don_gia: 80_000 }];
  const a = await ban(page, dong(3), { ...tien(240_000), nguoi_ban_id: u.id });
  const b = await ban(page, dong(1), { ...tien(80_000), nguoi_ban_id: u.id });
  const goc = (await goi(page, 'get', `/api/chung-tu/${a.id}`)).dong[0].id;
  const th = await goi(page, 'post', '/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: a.id, dong: [{ dong_goc_id: goc, so_luong: 1 }] });
  await page.goto(`/nhan-vien/luong?thang=${THANG}`);
  await page.locator('tr', { hasText: ten }).getByRole('button', { name: 'Phiếu lương' }).click();
  // 4 cái bán ra trừ 1 cái trả lại.
  await expect(hop(page)).toContainText('Doanh thu 240.000 đ là tiền của các hóa đơn, trừ các phiếu khách trả trong tháng.');
  expect(await soiMan(page)).toEqual([]);
  expect(await tranNgang(page)).toBe(false);
  await hop(page).getByRole('button', { name: 'các hóa đơn' }).click();
  // Hai hóa đơn và một dòng tổng.
  await expect(hop(page).locator('tbody tr')).toHaveCount(3);
  for (const ma of [a.ma, b.ma]) await expect(hop(page)).toContainText(ma);
  await expect(hop(page).locator('tbody tr', { hasText: '320.000' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await hop(page).getByRole('button', { name: 'các phiếu khách trả' }).click();
  await expect(hop(page).locator('tbody tr', { hasText: th.ma })).toHaveCount(1);
  await expect(hop(page).locator('tbody tr')).toHaveCount(2);
});

test('thuế: Tổng quan nhắc hóa đơn phải điều chỉnh, bấm vào thì ghi số ngay được, cho cả hóa đơn đã sửa lẫn hóa đơn hủy hẳn', async ({ page }) => {
  const { thiet_lap } = await toi(page);
  await goi(page, 'put', '/api/thiet-lap', { dung_thue: true });
  try {
    const h = await hang(page, { ten: 'Bàn thuế', gia_ban: 200_000, ton_dau: 9, gia_von_dau: 1_000, thue: '10' });
    const k = await nguoi(page, 'khach', 'Công ty Bàn Thuế', { ma_so_thue: '0101234567' });
    const dong = [{ don_vi_id: h.dv, so_luong: 1, don_gia: 200_000 }];
    const lap = async (so: string) => {
      const hd = await ban(page, dong, { ...tien(200_000), khach_id: k.id });
      await goi(page, 'put', `/api/thue/hoa-don/${hd.id}`, { ky_hieu: '1C26TWB', so, ngay: ngay() });
      return hd;
    };
    const [suaDi, huyDi] = [await lap('7001'), await lap('7002')];
    const moi = await ban(page, [{ ...dong[0], so_luong: 2 }], { ...tien(400_000), khach_id: k.id, thay_cho_id: suaDi.id });
    await goi(page, 'post', `/api/chung-tu/${huyDi.id}/huy`, { ly_do: 'Khách đổi ý' });
    const { canh_bao } = await goi(page, 'get', `/api/bao-cao/tong-quan?tu=${ngay()}&den=${ngay()}`);
    await page.goto('/');
    const nhac = page.locator('li', { hasText: 'Hóa đơn thuế phải điều chỉnh, chưa ghi số' });
    await expect(nhac.locator('b')).toHaveText(String(canh_bao.thue_dieu_chinh));
    await nhac.getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Báo cáo thuế' })).toBeVisible();
    // Phần phải làm nằm trên cùng, đủ số dòng đã nhắc.
    const khoi = page.locator('section', { has: page.getByRole('heading', { name: 'Phải lập hóa đơn điều chỉnh' }) });
    await expect(page.locator('main section h2').first()).toHaveText('Phải lập hóa đơn điều chỉnh');
    await expect(khoi.locator('tbody tr')).toHaveCount(canh_bao.thue_dieu_chinh);
    const dongCua = (ma: string) => khoi.locator('tbody tr', { has: page.locator('td:first-child', { hasText: new RegExp(`^${ma}$`) }) });
    await expect(dongCua(suaDi.ma)).toContainText(`Thay bằng ${moi.ma}`);
    await expect(dongCua(suaDi.ma)).toContainText('Hóa đơn thay chưa có số');
    await expect(dongCua(huyDi.ma)).toContainText('Chưa lập');
    expect(await soiMan(page)).toEqual([]);
    expect(await tranNgang(page)).toBe(false);
    const ghi = async (ma: string, ten: string, so: string) => {
      await dongCua(ma).getByRole('button', { name: 'Ghi số' }).click();
      await expect(hop(page)).toContainText(ten);
      await hop(page).getByLabel('Ký hiệu, ví dụ 1C26TAA').fill('1c26twb');
      await hop(page).getByLabel('Số hóa đơn').fill(so);
      await hop(page).getByRole('button', { name: 'Lưu' }).click();
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      await expect(dongCua(ma)).toHaveCount(0);
    };
    await ghi(suaDi.ma, `Số hóa đơn điện tử của ${moi.ma}`, '7003');
    await ghi(huyDi.ma, `Số hóa đơn điều chỉnh sau khi hủy ${huyDi.ma}`, '7004');
    // Bỏ tích thì thấy lại cả những dòng đã xong, kèm số vừa ghi.
    await khoi.getByRole('checkbox', { name: 'Chỉ hiện dòng chưa ghi số' }).click();
    await expect(dongCua(suaDi.ma)).toContainText('1C26TWB số 7003');
    await expect(dongCua(huyDi.ma)).toContainText('1C26TWB số 7004');
    // Ở phiếu, số hóa đơn điện tử bấm được sang bảng kê đúng ngày bán.
    await dongCua(huyDi.ma).getByRole('button', { name: huyDi.ma }).first().click();
    await expect(hop(page)).toContainText('Hóa đơn điều chỉnh sau khi hủy');
    await hop(page).getByRole('link', { name: 'Ký hiệu 1C26TWB, số 7002' }).click();
    await expect(page).toHaveURL(new RegExp(`/bao-cao/thue\\?tu=${ngay()}&den=${ngay()}`));
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator('main tbody tr', { hasText: huyDi.ma }).first()).toContainText('Công ty Bàn Thuế');
    await page.goto('/');
    await expect(page.locator('main')).toContainText('Cần để ý');
    await expect(nhac).toHaveCount(0);
  } finally {
    await goi(page, 'put', '/api/thiet-lap', { dung_thue: thiet_lap.dung_thue });
  }
});

test('thuế trên phiếu nhập: bấm tiền thuế thì sang bảng kê mua vào đúng ngày đó, mở lại được phiếu; tiền chưa có trong bảng thì trang nói rõ và mở ra được', async ({
  page,
}) => {
  const { thiet_lap } = await goi(page, 'get', '/api/toi');
  await goi(page, 'put', '/api/thiet-lap', { dung_thue: true });
  try {
    const h = await hang(page, { ten: 'Đèn mua có thuế', gia_ban: 90_000, ton_dau: 0, gia_von_dau: 0 });
    const n = await nguoi(page, 'ncc', 'Công ty Đèn Thuế');
    const pn = await goi(page, 'post', '/api/nhap-hang', { khoa_lap: khoa(), ncc_id: n.id, hoan_thanh: true, da_tra: 0, so_ngoai: 'K26TDB 88', dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 55_000, thue: '10' }] }); // biome-ignore format: gọn
    // Phiếu mua dịch vụ, phiếu sửa không ghi thuế suất nên không có dòng nào trong bảng.
    const phi = (await goi<{ id: string; chieu: string; hach_toan: boolean }[]>(page, 'get', '/api/loai-thu-chi')).find(
      (l) => l.chieu === 'chi' && l.hach_toan,
    )!;
    const dv = await goi(page, 'post', '/api/dich-vu', {
      khoa_lap: khoa(),
      hoan_thanh: true,
      loai_thu_chi_id: phi.id,
      nguoi_id: n.id,
      tong: 33_000,
      da_tra: 0,
    });
    const sc = await goi(page, 'post', '/api/sua-chua', { ten_hang: 'Quạt thuế', tinh_trang: 'Kêu to', phi: 44_000 });
    const { ma_phieu } = await goi(page, 'post', `/api/sua-chua/${sc.id}/trang-thai`, { trang_thai: 'da_tra' });
    await page.goto(`/phieu/PN?q=${pn.ma}`);
    await page.locator('main tr.bam', { hasText: pn.ma }).first().click();
    await page.locator('main').getByRole('link', { name: '10.000', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/bao-cao/thue\\?xem=mua&tu=${ngay()}&den=${ngay()}`));
    await expect(page.getByRole('tab', { name: 'Mua vào' })).toHaveAttribute('aria-selected', 'true');
    const dong = page.locator('main tbody tr', { hasText: pn.ma });
    await expect(dong).toContainText('K26TDB 88');
    await expect(dong.locator('td[data-ten="Tiền thuế"]')).toHaveText('10.000');
    await expect(dong.locator('td[data-ten="Chưa thuế"]')).toHaveText('100.000');
    expect(await soiMan(page)).toEqual([]);
    expect(await tranNgang(page)).toBe(false);
    await dong.getByRole('button', { name: pn.ma }).click();
    await expect(hop(page)).toContainText('Đèn mua có thuế');
    await page.keyboard.press('Escape');
    const chuaCo = async (ten: string, ma: string) => {
      await page.locator('main p', { hasText: 'Bảng này chưa có' }).filter({ hasText: ten }).getByRole('button').click();
      await expect(hop(page)).toContainText(ma);
      expect(await tranNgang(page)).toBe(false);
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    };
    await chuaCo('mua dịch vụ', dv.ma);
    // Bán ra và mua vào cùng một kỳ đang chọn; phần hóa đơn điều chỉnh chỉ thuộc về bán ra.
    await expect(page.getByRole('heading', { name: 'Phải lập hóa đơn điều chỉnh' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Bán ra' }).click();
    await expect(page.getByRole('heading', { name: 'Phải lập hóa đơn điều chỉnh' })).toBeVisible();
    await expect(page.locator('main tbody tr', { hasText: pn.ma })).toHaveCount(0);
    await chuaCo('tiền sửa chữa', ma_phieu);
  } finally {
    await goi(page, 'put', '/api/thiet-lap', { dung_thue: thiet_lap.dung_thue });
  }
});

test('chi nhánh: bấm số người dùng thì ra đúng chừng ấy người; Zalo: bấm số khách đồng ý thì ra đúng những khách đó', async ({ page }) => {
  await page.goto('/thiet-lap/chi-nhanh');
  const o = page.locator('main td[data-ten="Người dùng"]').first();
  const so = Number(await o.innerText());
  await o.getByRole('link').click();
  await expect(page).toHaveURL(/\/thiet-lap\/nguoi-dung\?chi_nhanh=/);
  await expect(page.locator('main tbody tr')).toHaveCount(so);
  const k = await nguoi(page, 'khach', 'Chị Đồng Ý');
  await goi(page, 'put', `/api/zalo/khach/${k.id}/dong-y`, { dong_y: true });
  await page.goto('/thiet-lap/zalo');
  const noi = page.locator('main').getByRole('link', { name: /^\d+ khách$/ });
  const soKhach = Number((await noi.innerText()).split(' ')[0]);
  await noi.click();
  await expect(page).toHaveURL(/\/doi-tac\/khach\?zalo=co/);
  await expect(page.locator('main tr.bam')).toHaveCount(soKhach);
  await expect(page.locator('main tr.bam', { hasText: 'Chị Đồng Ý' })).toHaveCount(1);
  await expect(page.getByLabel('Tin Zalo cảm ơn')).toHaveValue('co');
  expect(await soiMan(page)).toEqual([]);
});
