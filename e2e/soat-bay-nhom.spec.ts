// Các hộp thêm sau đợt soát bảy nhóm: kho đổi lúc kiểm, PIN kèm mã, chọn đúng tài khoản, duyệt hóa đơn mất mạng.
import { randomBytes } from 'node:crypto';
import { ma2Buoc } from '../server/mat-khau.ts';
import { expect, goi, soiMan, taoHang, test, them, vao } from './giup.ts';

const uuid = () => crypto.randomUUID();
const rieng = (s: string) => `${s} ${randomBytes(3).toString('hex')}`;

test('kiểm kho mà có người bán giữa chừng: hỏi từng món đếm trước hay sau, tồn ra đúng số trên kệ', async ({ page }) => {
  await vao(page);
  for (const [chon, dem, con] of [
    ['Đếm sau khi kho thay đổi', '9', 9],
    ['Đếm trước khi kho thay đổi', '10', 9],
  ] as const) {
    const ten = rieng('Món kiểm');
    const { id } = await taoHang(page, { ten });
    const h = await goi(page, 'get', `/api/hang-hoa/${id}`);
    await page.goto('/phieu/KK/lap');
    await them(page, ten);
    await page.getByLabel(`Số lượng ${ten}`).fill(dem);
    await goi(page, 'post', '/api/ban-hang', {
      khoa_lap: uuid(),
      dong: [{ don_vi_id: h.don_vi_id, so_luong: 1, don_gia: 50_000 }],
      thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 50_000 }],
    });
    await page.getByRole('button', { name: 'Cân bằng kho' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cân bằng kho' }).click();
    const hop = page.getByRole('dialog', { name: 'Kho vừa thay đổi trong lúc kiểm' });
    await expect(hop).toContainText('từ 10 thành 9');
    await expect(hop.getByRole('button', { name: 'Tiếp tục cân bằng kho' })).toBeDisabled();
    expect(await soiMan(page)).toEqual([]);
    await hop.getByLabel(chon).check();
    await hop.getByRole('button', { name: 'Tiếp tục cân bằng kho' }).click();
    await expect(page.getByText(/Đã hoàn thành KK\d+/).first()).toBeVisible();
    expect(Number((await goi(page, 'get', `/api/hang-hoa/${id}`)).ton)).toBe(con);
  }
});

test('hai người cùng kiểm một món: người gửi sau làm đúng câu app chỉ là xong, không mất các dòng đã đếm', async ({ page }) => {
  await vao(page);
  const ten = rieng('Món kiểm đôi');
  const khac = rieng('Món đếm kèm');
  const { id } = await taoHang(page, { ten });
  await taoHang(page, { ten: khac });
  const h = await goi(page, 'get', `/api/hang-hoa/${id}`);
  await page.goto('/phieu/KK/lap');
  for (const x of [khac, ten]) {
    await them(page, x);
    await page.getByLabel(`Số lượng ${x}`).fill('8');
  }
  await goi(page, 'post', '/api/kiem-kho', {
    khoa_lap: uuid(),
    hoan_thanh: true,
    dong: [{ don_vi_id: h.don_vi_id, so_luong: 7, ton_luc_dem: Number(h.ton) }],
  });
  const canBang = async () => {
    await page.getByRole('button', { name: 'Cân bằng kho' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cân bằng kho' }).click();
  };
  await canBang();
  await expect(page.getByRole('dialog')).toContainText(/vừa được kiểm ở phiếu KK\d+\. Hãy bỏ dòng đó, thêm lại rồi đếm lại/);
  await page.getByRole('dialog').getByRole('button', { name: 'Quay lại' }).click();
  await page.getByRole('button', { name: `Bỏ ${ten}` }).click();
  await them(page, ten);
  await page.getByLabel(`Số lượng ${ten}`).fill('7');
  await expect(page.getByLabel(`Số lượng ${khac}`)).toHaveValue('8');
  await canBang();
  await expect(page.getByText(/Đã hoàn thành KK\d+/).first()).toBeVisible();
  expect(Number((await goi(page, 'get', `/api/hang-hoa/${id}`)).ton)).toBe(7);
});

test('gõ lại đúng tên món vừa tìm lúc mạng chậm: đợi số mới, không bày số tồn của lần tìm trước', async ({ page }) => {
  await vao(page);
  const ten = rieng('Món tìm lại');
  const { id } = await taoHang(page, { ten });
  const h = await goi(page, 'get', `/api/hang-hoa/${id}`);
  await page.goto('/phieu/KK/lap');
  await them(page, ten);
  await page.getByLabel(`Số lượng ${ten}`).fill('8');
  await goi(page, 'post', '/api/kiem-kho', {
    khoa_lap: uuid(),
    hoan_thanh: true,
    dong: [{ don_vi_id: h.don_vi_id, so_luong: 7, ton_luc_dem: Number(h.ton) }],
  });
  await page.route('**/api/hang-hoa/tim?*', async (r) => {
    await new Promise((x) => setTimeout(x, 1_000));
    await r.continue();
  });
  await page.getByRole('button', { name: `Bỏ ${ten}` }).click();
  await page.getByRole('combobox', { name: /^Tìm hàng/ }).fill(ten);
  const goiY = page.locator('.goi-y');
  await expect(goiY).toContainText('Đang tìm');
  // Chọn xong gõ lại ngay, nhanh hơn nhịp đợi 220 ms của ô tìm: vẫn phải hỏi lại máy chủ.
  await goiY.getByRole('option').first().click();
  // Kiểm kho chọn món xong thì con trỏ nhảy sang ô số lượng; gõ trước lúc đó là ô tìm tự đóng.
  await expect(page.getByLabel(`Số lượng ${ten}`)).toBeFocused();
  await page.getByRole('combobox', { name: /^Tìm hàng/ }).fill(ten);
  await expect(goiY).toContainText('Đang tìm');
  await goiY.getByRole('option').first().click();
  await page.getByLabel(`Số lượng ${ten}`).fill('7');
  await page.getByRole('button', { name: 'Cân bằng kho' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cân bằng kho' }).click();
  await expect(page.getByText(/Đã hoàn thành KK\d+/).first()).toBeVisible();
});

test.describe('mã màn sau tải chậm', () => {
  // Bộ nhớ đệm của app tự lấy tệp thay trình duyệt thì bài thử không giữ chậm được.
  test.use({ serviceWorkers: 'block' });
  test('lập phiếu xong mà danh sách tải chậm: không ghi được lần hai, vào lại là phiếu trắng', async ({ page }) => {
    await vao(page);
    const ten = rieng('Món xuất một lần');
    await taoHang(page, { ten });
    // Vào thẳng màn lập phiếu nên mã của màn danh sách chưa tải; giữ nó lại như lúc mạng chậm.
    let tha = () => {};
    const doi = new Promise<void>((x) => {
      tha = x;
    });
    await page.goto('/phieu/XN/lap');
    await them(page, ten);
    await page.route('**/assets/Phieu-*.js', async (r) => {
      await doi;
      await r.continue();
    });
    const da_gui: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/api/xuat-huy')) da_gui.push(r.url());
    });
    await page.getByLabel('Loại xuất').fill('Dùng thử');
    const xuat = page.getByRole('button', { name: 'Xuất dùng nội bộ', exact: true });
    await xuat.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Xuất dùng nội bộ' }).click();
    await expect(page.getByText(/Đã hoàn thành XH\d+/).first()).toBeVisible();
    await expect(xuat).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Lưu tạm' })).toBeDisabled();
    await page.evaluate(() => {
      history.pushState({ idx: 9, key: 'vaolai' }, '', '/phieu/XN/lap');
      dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    });
    await expect(page.getByLabel(`Số lượng ${ten}`)).toHaveCount(0);
    tha();
    expect(da_gui).toHaveLength(1);
  });
});

test('rớt mạng lúc phiếu vừa vào sổ, sửa số rồi bấm lại: màn hình nói phiếu đã ghi theo số cũ, không báo đã xong', async ({ page }) => {
  await vao(page);
  /** Máy chủ ghi xong mà máy này không nhận được trả lời, đúng một lần. */
  const rot = async (duong: string) => {
    let con = 1;
    await page.route(duong, async (r) => {
      if (r.request().method() !== 'POST' || con-- <= 0) return r.fallback();
      await r.fetch();
      return r.abort('internetdisconnected');
    });
  };
  const matMang = page.getByText(/Không kết nối được máy chủ/).first();
  const ten = rieng('Món rớt mạng');
  const { id } = await taoHang(page, { ten });
  const ton = async () => Number((await goi(page, 'get', `/api/hang-hoa/${id}`)).ton);
  const dau = await ton();

  await rot('**/api/xuat-huy');
  await page.goto('/phieu/XN/lap');
  await them(page, ten);
  await page.getByLabel('Loại xuất').fill('Dùng thử');
  const xuat = page.getByRole('button', { name: 'Xuất dùng nội bộ', exact: true });
  const chac = page.getByRole('dialog').getByRole('button', { name: 'Xuất dùng nội bộ' });
  await xuat.click();
  await chac.click();
  await expect(matMang).toBeVisible();
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
  await page.getByLabel(`Số lượng ${ten}`).fill('5');
  await xuat.click();
  await chac.click();
  await expect(page.getByText(/Phiếu này đã được ghi từ lần bấm trước, mã XH\d+/).first()).toBeVisible();
  await expect(page.getByText(/Đã hoàn thành/)).toHaveCount(0);
  await expect(page).toHaveURL(/\/phieu\/XN$/);
  expect(await ton()).toBe(dau - 1);

  await rot('**/api/so-quy');
  await page.goto('/so-quy');
  await page.getByRole('button', { name: 'Phiếu thu', exact: true }).click();
  const hop = page.getByRole('dialog');
  await hop.getByLabel('Số tiền').fill('100000');
  await hop.getByLabel('Nội dung').fill('Bán vỏ bao');
  await hop.getByRole('button', { name: 'Lưu phiếu' }).click();
  await expect(matMang).toBeVisible();
  await hop.getByLabel('Số tiền').fill('500000');
  await hop.getByRole('button', { name: 'Lưu phiếu' }).click();
  await expect(page.getByText(/Phiếu này đã được ghi từ lần bấm trước, mã PT\d+/).first()).toBeVisible();
});

test('tài khoản bật hai bước: gõ PIN xong vẫn phải gõ mã; đổi mật khẩu thì PIN mất', async ({ page }) => {
  await vao(page);
  const ten = `pin${randomBytes(4).toString('hex')}`;
  const mk = `mk-${randomBytes(8).toString('hex')}`;
  const cn = (await goi(page, 'get', '/api/toi')).chi_nhanh[0].id;
  await goi(page, 'post', '/api/nguoi-dung', { ten: `Người ${ten}`, ten_dang_nhap: ten, mat_khau: mk, vai_tro: 'thu_ngan', chi_nhanh: [cn] });
  await goi(page, 'post', '/api/dang-xuat', {});
  await goi(page, 'post', '/api/dang-nhap', { ten_dang_nhap: ten, mat_khau: mk });
  await goi(page, 'post', '/api/toi/pin', { mat_khau: mk, pin: '5937' });
  const { khoa } = await goi(page, 'post', '/api/toi/ma2/bat-dau', { mat_khau: mk });
  const buoc = Math.floor(Date.now() / 30_000);
  await goi(page, 'post', '/api/toi/ma2/bat', { ma: ma2Buoc(khoa, buoc - 1) });
  await goi(page, 'post', '/api/dang-xuat', {});
  await page.goto('/');
  await page.getByRole('button', { name: `Người ${ten}` }).click();
  await page.getByLabel('Mã PIN').fill('5937');
  await page.getByRole('button', { name: 'Vào bán hàng' }).click();
  await expect(page.getByRole('heading', { name: 'Xác thực hai bước' })).toBeVisible();
  await page.getByLabel(/^Mã 6 số trong ứng dụng/).fill(ma2Buoc(khoa, buoc));
  await page.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(page.getByText('Giỏ hàng trống')).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: /^Tài khoản / }).click();
  await page.getByRole('button', { name: 'Tài khoản của tôi' }).click();
  await page.getByLabel('Mật khẩu đang dùng').fill(mk);
  await page.getByLabel('Mật khẩu mới, từ 10 ký tự').fill(`${mk}-moi`);
  await page.getByLabel('Gõ lại mật khẩu mới').fill(`${mk}-moi`);
  await page.locator('dialog').getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await expect(page.getByText('Mã PIN cũ đã xóa')).toBeVisible();
});

test('hai tài khoản ngân hàng: thu nợ vào đúng tài khoản đã chọn, hoàn cọc ra khỏi tài khoản đã nhận', async ({ page }) => {
  await vao(page);
  const nh = async (ten: string) =>
    (await goi(page, 'post', '/api/tai-khoan-quy', { loai: 'ngan_hang', ten, so_tai_khoan: '0123456789', ngan_hang: '970436' })).id as string;
  const [a, z] = [rieng('AA'), rieng('ZZ')];
  await nh(a);
  const idZ = await nh(z);
  const h = await goi(page, 'get', `/api/hang-hoa/${(await taoHang(page, { ten: rieng('Món cọc') })).id}`);
  const ten = rieng('Khách cọc');
  const k = await goi(page, 'post', '/api/doi-tac', { loai: 'khach', ten });
  const dong = [{ don_vi_id: h.don_vi_id, so_luong: 1, don_gia: 50_000 }];
  await goi(page, 'post', '/api/ban-hang', { khoa_lap: uuid(), khach_id: k.id, dong });
  await page.goto('/doi-tac/khach');
  await page.getByRole('searchbox').first().fill(ten);
  // Đợi lọc xong: kết quả lọc về sau lúc bấm sẽ đóng phần chi tiết vừa mở.
  await expect(page.getByText('1 – 1 trong 1', { exact: true })).toBeVisible();
  await page.locator('tr.bam', { hasText: ten }).click();
  await page.getByRole('button', { name: 'Thu nợ' }).click();
  const hop = page.getByRole('dialog');
  await hop.getByLabel('Phương thức').selectOption('chuyen_khoan');
  await hop.getByLabel('Tài khoản').selectOption(idZ);
  await hop.getByRole('button', { name: 'Thu tiền' }).click();
  await expect(page.getByText('Đã ghi thanh toán')).toBeVisible();
  const so = async () =>
    ((await goi(page, 'get', '/api/so-quy?quy=ngan_hang&co=200')).dong as any[]).filter((p) => p.tai_khoan === z).map((p) => [p.chieu, p.so_tien]);
  expect(await so()).toEqual([['thu', 50_000]]);

  const d = await goi(page, 'post', '/api/dat-hang', {
    khoa_lap: uuid(),
    doi_tac_id: k.id,
    coc: 20_000,
    phuong_thuc: 'chuyen_khoan',
    tai_khoan_id: idZ,
    dong,
  });
  await page.goto('/phieu/DH');
  await page.getByRole('searchbox').first().fill(d.ma);
  await page.locator('tr.bam', { hasText: d.ma }).click();
  await page.getByRole('button', { name: 'Kết thúc đơn' }).click();
  await expect(hop.getByLabel('Trả tiền cọc bằng')).toHaveValue('chuyen_khoan');
  await expect(hop.getByLabel('Tài khoản')).toHaveValue(idZ);
  await hop.getByRole('button', { name: 'Kết thúc đơn' }).click();
  await expect(page.getByText(`Đã kết thúc ${d.ma}`)).toBeVisible();
  expect((await so()).sort()).toEqual([
    ['chi', 20_000],
    ['thu', 20_000],
    ['thu', 50_000],
  ]);
});

test('hóa đơn mất mạng bị giữ lại của người bán khác: người quản lý thấy lý do và duyệt trên cùng máy', async ({ page }) => {
  await vao(page);
  const toi = await goi(page, 'get', '/api/toi');
  const nguoi = ((await goi(page, 'get', '/api/nguoi-dung/ten')) as { id: string; ten: string }[]).find((n) => n.id !== toi.id)!;
  const h = await goi(page, 'get', `/api/hang-hoa/${(await taoHang(page, { ten: rieng('Món duyệt') })).id}`);
  const luc = new Date(Date.now() - 60_000).toISOString();
  const kl = uuid();
  const body = {
    khoa_lap: kl,
    mat_mang_luc: luc,
    dong: [{ don_vi_id: h.don_vi_id, so_luong: 1, don_gia: 45_000 }],
    thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 45_000 }],
  };
  await page.evaluate(
    ([k, v]) => localStorage.setItem(k!, v!),
    [
      `sq.cho.${nguoi.id}.${toi.chi_nhanh[0].id}`,
      JSON.stringify([{ khoa: kl, body, hd: {}, tong: 45_000, luc, loi: 'Hóa đơn này cần quản lý duyệt: giá khác' }]),
    ],
  );
  await page.goto('/ban-hang');
  await page.getByRole('button', { name: /1 chờ duyệt/ }).click();
  const hop = page.getByRole('dialog', { name: 'Hóa đơn chờ gửi' });
  await expect(hop).toContainText(`Người bán: ${nguoi.ten}`);
  await expect(hop).toContainText('cần quản lý duyệt');
  expect(await soiMan(page)).toEqual([]);
  await hop.getByRole('button', { name: 'Duyệt và gửi' }).click();
  await expect(page.getByText(/Đã duyệt và gửi hóa đơn HD\d+/)).toBeVisible();
  await expect(hop.getByRole('button', { name: 'Duyệt và gửi' })).toHaveCount(0);
  await page.goto('/thiet-lap/an-ninh');
  await expect(page.getByText('Bán lúc mất mạng').first()).toBeVisible();
});
