// Từng trường trong replica/truong.csv phải hiện trên màn thật, và ô nhập phải giữ đúng số sau khi lưu rồi tải lại trang.
import type { Locator, Page } from '@playwright/test';
import { gieo } from './gieo-truong.ts';
import { expect, goi, test, vao } from './giup.ts';
import { docBang, moMan, type Truong, thayTruong, yen } from './mo-man.ts';

// Một bước hỏng thì báo ngay bước đó, không chờ hết giờ của cả bài.
test.use({ actionTimeout: 6000 });
// Lệnh gửi máy chủ đi qua phần chạy nền của app thì thỉnh thoảng lọt khỏi chỗ giả lập mạng của bài thử.
test.use({ serviceWorkers: 'block' });

const BANG = docBang();
const NOI = 'số 9 đường Thử';

/** Khách nợ lâu ngày thì không dựng được, vì phiếu luôn mang giờ lúc lập. Phép tính số ngày đã thử ở test/truong-quay.test.ts. */
const noLauNgay = (page: Page) => page.route('**/api/ban-hang/no-qua-han/*', (r) => r.fulfill({ json: { ngay: 45, tien: 1000 } }));

/** Ô nhập mang đúng tên này, trong hộp đang mở hoặc trên màn. */
const o = async (page: Page, nhan: string): Promise<Locator> => {
  const hop = page.locator('dialog[open]').last();
  const khung = (await hop.count()) ? hop : page.locator('main');
  return khung
    .locator('label')
    .filter({ has: page.locator(':scope > span').getByText(nhan, { exact: true }) })
    .locator('input, select, textarea')
    .or(khung.getByLabel(nhan, { exact: true }))
    .first();
};
type Gt = string | boolean;
const dien = async (page: Page, nhan: string, gt: Gt) => {
  const e = await o(page, nhan);
  if (typeof gt === 'boolean') await e.setChecked(gt);
  else if (await e.evaluate((x) => x.tagName === 'SELECT')) await e.selectOption({ label: gt });
  else await e.fill(gt);
};
const doc = async (page: Page, nhan: string): Promise<Gt> =>
  (await o(page, nhan)).evaluate((e) => {
    if (e instanceof HTMLSelectElement) return e.selectedOptions[0]?.text ?? '';
    const i = e as HTMLInputElement;
    return i.type === 'checkbox' ? i.checked : i.value;
  });
const bam = (page: Page, ten: string | RegExp) =>
  page
    .getByRole('button', { name: ten, exact: typeof ten === 'string' })
    .last()
    .click();

/** Điền các ô, lưu, tải lại trang, mở lại rồi đọc từng ô. */
interface Bieu {
  man: string;
  duong: string;
  mo: string;
  nut: string | RegExp;
  /** Bước mở lại sau khi tải trang. */
  lai: string;
  o: Record<string, Gt>;
  /** Phiếu đã ghi sổ thì đọc lại ở chi tiết, theo dạng chữ hiện ra. */
  chu?: string[];
  duongLai?: string;
}
const HANG = 'tìm hàng xo nhua thu';
const BIEU: Bieu[] = [
  {
    man: 'Hàng hóa: thêm và sửa',
    duong: '/hang-hoa',
    mo: 'nút Thêm hàng > nút Thêm thuộc tính > gõ Đơn vị cơ bản = chai > nút Thêm đơn vị',
    nut: 'Lưu',
    lai: 'dòng LUU01 > nút Sửa',
    o: {
      'Tên hàng': 'Hàng lưu thử',
      'Mã hàng': 'LUU01',
      'Giá bán': '12.000',
      'Báo khi tồn dưới': '3',
      'Báo khi tồn trên': '90',
      'Thương hiệu': 'Hiệu B',
      'Vị trí để hàng': 'Kệ 7',
      'Thuế suất GTGT': '8%',
      'Trọng lượng, tính bằng gam': '1.250',
      'Tích điểm cho khách': false,
      'Mẫu ghi chú khi bán, đặt hàng': 'Giao giờ hành chính',
      'Bảo hành mấy tháng, để 0 nếu không có': '12',
      'Nhắc bảo trì mỗi mấy tháng': '6',
      'Mô tả': 'Mô tả thử',
      'Tên thuộc tính': 'Cỡ',
      'Giá trị': 'Lớn',
      'Tên đơn vị': 'thùng',
      'Bằng mấy chai': '12',
      'Bán lẻ theo thùng': false,
    },
  },
  {
    man: 'Khách hàng',
    duong: '/doi-tac/khach',
    mo: 'nút Thêm khách hàng',
    nut: 'Lưu',
    lai: 'dòng LUUK1 > nút Sửa',
    o: {
      Tên: 'Khách lưu thử',
      Mã: 'LUUK1',
      'Số điện thoại': '0900222333',
      'Điện thoại 2': '0900222444',
      Email: 'luu@vi-du.test',
      'Ngày sinh': '1988-05-06',
      'Giới tính': 'Nữ',
      Facebook: 'facebook.test/luu',
      'Loại khách': 'Công ty',
      'Tên công ty': 'Công ty lưu thử',
      'Số căn cước': '001099000111',
      'Tỉnh, thành phố': 'Hà Nội',
      'Phường, xã': 'Phường Thử',
      'Ghi chú': 'Ghi chú khách',
      'Nợ tối đa, để 0 nếu không giới hạn': '5.000.000',
      'Tên người mua': 'Người mua thử',
      'Địa chỉ xuất hóa đơn': NOI,
      'Email nhận hóa đơn': 'hd@vi-du.test',
      'Số hộ chiếu': 'B1234567',
      'Số điện thoại xuất hóa đơn': '0900222555',
      'Ngân hàng': 'Ngân hàng thử',
      'Số tài khoản': '00998877',
    },
  },
  {
    man: 'Nhà cung cấp',
    duong: '/doi-tac/nha-cung-cap',
    mo: 'nút Thêm nhà cung cấp',
    nut: 'Lưu',
    lai: 'dòng LUUN1 > nút Sửa',
    o: { Tên: 'Nguồn lưu thử', Mã: 'LUUN1', 'Tỉnh, thành phố': 'Hà Nội', 'Phường, xã': 'Xã Thử', 'Tên công ty': 'Công ty nguồn', 'Số căn cước': '001099000222' }, // biome-ignore format: gọn
  },
  {
    man: 'Nhân viên',
    duong: '/nhan-vien/ho-so',
    mo: 'nút Thêm nhân viên',
    nut: 'Lưu',
    lai: 'sửa dòng LUUV1',
    o: {
      'Tên nhân viên': 'Nhân viên lưu thử',
      'Mã nhân viên': 'LUUV1',
      'Ngày vào làm': '2026-01-05',
      'Mã chấm công': 'CC77',
      'Ngày sinh': '1999-09-09',
      'Giới tính': 'Nam',
      'Địa chỉ': NOI,
      Facebook: 'facebook.test/nv',
      'Số căn cước': '001099000333',
      'Số tài khoản nhận lương': '1122334455',
      'Ngân hàng': 'Ngân hàng lương',
      'Chủ tài khoản': 'NHAN VIEN THU',
    },
  },
  {
    man: 'Khuyến mại',
    duong: '/khuyen-mai',
    mo: 'nút Thêm chương trình',
    nut: 'Lưu',
    lai: 'nút Khuyến mại lưu thử',
    o: {
      'Tên chương trình': 'Khuyến mại lưu thử',
      'Mã chương trình, bỏ trống thì tự đặt': 'LUUKM',
      'Tiền hàng từ': '90.000.000.000',
      'Giảm (%)': '1',
      'Từ giờ': '08:00',
      'Đến giờ': '11:30',
      'Mỗi khách mấy lần, 0 là không giới hạn': '2',
      'Ghi chú': 'Ghi chú khuyến mại',
    },
  },
  {
    man: 'Voucher',
    duong: '/voucher',
    mo: 'tab Đợt phát hành > nút Thêm đợt > chọn Hạn dùng tính theo = Số ngày kể từ ngày phát hành > gõ Số lượng mã của đợt = 4',
    nut: 'Tạo đợt và tải danh sách mã',
    lai: 'tab Đợt phát hành > nút Đợt lưu thử',
    o: {
      'Tên đợt': 'Đợt lưu thử',
      'Mã đợt, bỏ trống thì tự đặt': 'LUUDOT',
      'Giảm bao nhiêu tiền': '2.000',
      'Hiệu lực mấy ngày kể từ ngày phát hành': '20',
      'Cho dùng nhiều voucher trên một hóa đơn': true,
      'Ghi chú': 'Ghi chú đợt',
    },
  },
  {
    man: 'Tài khoản ngân hàng, ví',
    duong: '/thiet-lap/tai-khoan',
    mo: 'nút Thêm tài khoản',
    nut: 'Lưu',
    lai: 'sửa dòng Tài khoản lưu thử',
    o: { 'Tên hiển thị': 'Tài khoản lưu thử', 'Số tài khoản': '77665544', 'Tên chủ tài khoản': 'CHU THU', 'Ghi chú': 'Ghi chú tài khoản' },
  },
  {
    man: 'Thiết lập',
    duong: '/thiet-lap/ban-hang',
    mo: '',
    nut: 'Lưu thiết lập',
    lai: '',
    o: {
      'Báo ở quầy khi khách nợ quá mấy ngày, để 0 thì không báo': '45',
      'Cho đặt hàng khi hết tồn, tính cả số khách khác đã đặt': false,
      'Nhận trả hàng trong bao nhiêu ngày, để 0 thì không giới hạn': '9',
    },
  },
  {
    man: 'Nhập hàng',
    duong: '/phieu/PN/lap',
    mo: HANG,
    nut: 'Lưu tạm',
    duongLai: '/phieu/PN',
    lai: 'mọi thời gian > dòng Phiếu tạm > nút Mở phiếu để làm tiếp',
    o: {
      'Số lượng Xô nhựa thử trường': '7',
      'Thuế GTGT Xô nhựa thử trường': '5%',
      'Giá nhập Xô nhựa thử trường': '31.000',
      'Số hóa đơn của nhà cung cấp': 'LUU-01',
      'Người nhập': 'Thủ kho mẫu',
      'Ghi chú': 'Nhập lưu thử',
    },
  },
  {
    man: 'Đặt hàng nhập',
    duong: '/phieu/DN/lap',
    mo: HANG,
    nut: 'Lưu tạm',
    duongLai: '/phieu/DN',
    lai: 'mọi thời gian > dòng Phiếu tạm > nút Mở phiếu để làm tiếp',
    o: { 'Hẹn giao ngày': '2027-03-04', 'Người đặt': 'Thủ kho mẫu', 'Thuế GTGT Xô nhựa thử trường': '10%', 'Ghi chú': 'Đặt lưu thử' },
  },
  {
    man: 'Kiểm kho',
    duong: '/phieu/KK/lap',
    mo: HANG,
    nut: 'Lưu tạm',
    duongLai: '/phieu/KK',
    lai: 'mọi thời gian > dòng Phiếu tạm > nút Mở phiếu để làm tiếp',
    o: { 'Số lượng Xô nhựa thử trường': '4', 'Người kiểm': 'Thủ kho mẫu', 'Ghi chú': 'Kiểm lưu thử' },
  },
  {
    man: 'Xuất dùng nội bộ',
    duong: '/phieu/XN/lap',
    mo: HANG,
    nut: 'Lưu tạm',
    duongLai: '/phieu/XN',
    lai: 'mọi thời gian > dòng Phiếu tạm > nút Mở phiếu để làm tiếp',
    o: { 'Loại xuất': 'Tặng', 'Người nhận': 'Tổ lưu thử', 'Người xuất': 'Thủ kho mẫu', 'Ghi chú': 'Xuất lưu thử' },
  },
  {
    man: 'Chuyển hàng',
    duong: '/phieu/CH/lap',
    mo: HANG,
    nut: 'Lưu tạm',
    duongLai: '/phieu/CH',
    lai: 'mọi thời gian > dòng Phiếu tạm > nút Mở phiếu để làm tiếp',
    o: { 'Chuyển đến chi nhánh': 'Chi nhánh Ngoại thành', 'Người chuyển': 'Thủ kho mẫu', 'Ghi chú': 'Chuyển lưu thử' },
  },
  {
    man: 'Sổ quỹ',
    duong: '/so-quy',
    mo: 'nút Phiếu thu',
    nut: 'Lưu phiếu',
    lai: 'mọi thời gian > dòng Thu lưu thử',
    o: { 'Số tiền': '50.003.000', 'Nội dung': 'Thu lưu thử', 'Đối tượng nộp': 'Người khác', 'Người nộp': 'Người nộp thử', 'Nhân viên thu': 'Kế toán mẫu', 'Ghi chú': 'Quỹ lưu thử' }, // biome-ignore format: gọn
    chu: ['50.003.000', 'Người nộp thử', 'Kế toán mẫu', 'Quỹ lưu thử'],
  },
  {
    man: 'Mua dịch vụ',
    duong: '/mua-dich-vu',
    mo: 'nút Lập phiếu',
    nut: 'Lưu phiếu',
    lai: 'mọi thời gian > dòng DVLUU',
    o: { 'Loại chi': 'Vận chuyển, bốc vác', 'Số hóa đơn đầu vào': 'DVLUU', 'Đối tượng nhận': 'Người khác', 'Người nhận': 'Bên bốc vác', 'Cần thanh toán': '6.000', 'Số tiền thanh toán': '6.000', 'Người chi': 'Kế toán mẫu', 'Ghi chú': 'Dịch vụ lưu thử' }, // biome-ignore format: gọn
    chu: ['Vận chuyển, bốc vác', 'DVLUU', 'Bên bốc vác', '6.000', 'Kế toán mẫu', 'Dịch vụ lưu thử'],
  },
  {
    man: 'Đặt hàng',
    duong: '/ban-hang',
    mo: `${HANG} > gõ Khách lẻ = thu truong > gợi ý > nút Đặt hàng, nhận cọc > chọn Bên giao hàng = Xe thử trường`,
    nut: 'Lập đơn đặt hàng',
    duongLai: '/phieu/DH',
    lai: 'mọi thời gian > dòng Khách thử trường',
    o: {
      'Tiền cọc': '4.000',
      'Hẹn giao ngày': '2027-02-03',
      'Người nhận': 'Người nhận lưu',
      'Điện thoại người nhận': '0900222666',
      'Địa chỉ giao': NOI,
      'Tỉnh, thành phố': 'Hà Nội',
      'Phường, xã': 'Phường Lưu',
      'Phí cửa hàng trả bên giao': '7.000',
      'Mã vận đơn': 'VDLUU',
      'Dịch vụ giao': 'Giao trong ngày',
      'Người giao': 'Người làm thử trường',
      'Trọng lượng (gam)': '1.500',
      'Khai giá (đồng)': '66.000',
      Dài: '21',
      Rộng: '22',
      Cao: '23',
    },
    chu: ['4.000', '03/02/2027', 'Người nhận lưu', '0900222666', NOI, 'Phường Lưu', 'Hà Nội', 'Xe thử trường', '7.000', 'VDLUU', 'Giao trong ngày', 'Người làm thử trường', '1,5 kg', '66.000', '21 × 22 × 23 cm'], // biome-ignore format: gọn
  },
];

/** Bóp màn đang mở về cỡ điện thoại rồi trả lại. Hộp có thanh cuộn riêng nên phải đo cả hộp. */
async function tranHep(page: Page): Promise<boolean> {
  const cu = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 800 });
  const tran = await page.evaluate(async () => {
    await new Promise((xong) => requestAnimationFrame(() => setTimeout(xong, 30)));
    return [document.documentElement, ...document.querySelectorAll('dialog[open], dialog[open] > *')].some((e) => e.scrollWidth > e.clientWidth + 1);
  });
  await page.setViewportSize(cu);
  return tran;
}

async function luuVaXem(page: Page, b: Bieu, sai: string[]) {
  await moMan(page, b.duong, b.mo);
  for (const [nhan, gt] of Object.entries(b.o)) await dien(page, nhan, gt);
  if (await tranHep(page)) sai.push(`${b.man}: tràn ngang ở màn 390px`);
  await bam(page, b.nut);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await yen(page);
  await page.reload();
  await moMan(page, b.duongLai ?? b.duong, b.lai);
  if (b.chu) {
    // Số tiền của phiếu quỹ nằm ngay ở dòng, không lặp lại trong phần mở ra.
    const chu = (await page.locator('tr:has(+ tr td.chi-tiet), td.chi-tiet').allInnerTexts()).join(' ');
    for (const c of b.chu) if (!chu.includes(c)) sai.push(`${b.man}: chi tiết không còn "${c}"`);
    return;
  }
  for (const [nhan, gt] of Object.entries(b.o)) {
    const nay = await doc(page, nhan).catch(() => 'không thấy ô');
    if (nay !== gt) sai.push(`${b.man}, ${nhan}: nhập "${gt}", mở lại thấy "${nay}"`);
  }
}

test.beforeEach(async ({ page }) => {
  await vao(page);
  // Một lần gieo dùng chung cho cả tệp. Bài nào chạy riêng cũng tự có dữ liệu.
  if (!(await goi<{ dong: unknown[] }>(page, 'get', '/api/hang-hoa?q=XOTHU')).dong.length) {
    await gieo(page);
    await page.reload();
    await yen(page);
  }
});

test('mọi trường trong bảng đều hiện trên màn thật, màn 390px không tràn ngang', async ({ page }) => {
  test.setTimeout(170_000);
  await noLauNgay(page);
  await page.goto('/');
  const thieu: string[] = [];
  const tran: string[] = [];
  const man = new Map<string, Truong[]>();
  for (const r of BANG) man.set(`${r.duong_dan} ${r.mo}`, [...(man.get(`${r.duong_dan} ${r.mo}`) ?? []), r]);
  for (const ds of man.values()) {
    const { duong_dan, mo } = ds[0]!;
    const t = await moMan(page, duong_dan, mo).catch((e: Error) => e.message.split('\n')[0]!);
    if (typeof t === 'string') thieu.push(`Không mở được ${duong_dan}, bước "${mo}": ${t}`);
    else for (const r of ds) if (!thayTruong(t, r)) thieu.push(`${r.man}, ${r.ten}: không thấy "${r.nhan}" ở ${duong_dan}, bước "${mo}"`);
    if (await tranHep(page)) tran.push(`${duong_dan}, bước "${mo}"`);
  }
  expect.soft(tran).toEqual([]);
  expect(thieu).toEqual([]);
});

test('ô nhập giữ đúng số sau khi lưu và tải lại trang', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 800 });
  expect(BIEU.reduce((a, b) => a + Object.keys(b.o).length, 0)).toBeGreaterThan(100);
  const sai: string[] = [];
  for (const b of BIEU) await luuVaXem(page, b, sai).catch((e: Error) => sai.push(`${b.man}: ${e.message.slice(0, 300)}`));
  expect(sai).toEqual([]);
});

test('màn 1366: phần mở ra của phiếu vừa khung dù bật hết cột, Tiền thừa không bị nút Thanh toán che', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await moMan(page, '/phieu/HD', 'mọi thời gian > dòng Khách thử trường');
  const [khung, trong] = await page
    .locator('td.chi-tiet')
    .evaluate((e) => [
      e.closest('.cuon')!.getBoundingClientRect().right,
      Math.max(...[...e.querySelectorAll('td, th, button, dd')].map((x) => x.getBoundingClientRect().right)),
    ]);
  expect(trong).toBeLessThanOrEqual(khung!);
  await moMan(page, '/ban-hang', HANG);
  const thua = page.locator('[data-thua]');
  expect(
    await thua.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return document.elementFromPoint(r.right - 2, r.bottom - 2) === e;
    }),
  ).toBe(true);
});
