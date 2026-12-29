import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test as goc, type Page } from '@playwright/test';
import { cauHinhPhu } from './do-phu.ts';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
/** Kiểm dễ tiếp cận (WCAG 2.1 AA) màn đang mở, trả về từng lỗi nặng kèm chỗ hỏng. */
export async function soiMan(page: Page): Promise<string[]> {
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(readFileSync(AXE, 'utf8'));
  return page.evaluate(async () => {
    const r = await (window as any).axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'], resultTypes: ['violations'] });
    return r.violations.map((v: any) => `${v.id} (${v.impact}) ${v.nodes.length} chỗ: ${v.nodes[0].html.slice(0, 160)}`);
  });
}
/** Trang hoặc hộp đang mở rộng hơn màn hình, nên phải kéo ngang cả tiêu đề lẫn nút đóng. Bảng rộng thì chỉ được cuộn trong khung của nó. */
export const tranNgang = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('dialog[open]')].some((d) => d.scrollWidth > d.clientWidth),
  );
/** Khối nội dung có trong trang mà mắt không thấy. Menu con được thay bằng ô chọn ở màn hẹp, mục đang gập thì bấm tên mục là mở, nên không tính. */
export const khoiBiAn = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('main .khoi, main table, main form')]
      .filter((e) => !e.checkVisibility() && !e.closest('.muc-con, details:not([open]), dialog'))
      .map((e) => `${e.tagName.toLowerCase()}.${e.className} "${(e.textContent ?? '').slice(0, 40)}"`),
  );

let soMay = 0;
export const mayMoi = () => `10.${process.pid % 250}.${Math.floor(++soMay / 250)}.${(soMay % 250) + 1}`;

/** Bật bằng DO_PHU=1: ghi lại dòng mã giao diện nào đã chạy, cộng lại ở e2e/tong-ket-phu.ts. */
const DO_PHU = !!process.env.DO_PHU;
/** Rời trang là trình duyệt quên mã đã chạy, nên phải chốt số trước mỗi lần chuyển hay tải lại trang. */
async function doPhu(page: Page) {
  const { default: MCR } = await import('monocart-coverage-reports');
  const ds: unknown[] = [];
  const chot = async () => void ds.push(...(await page.coverage.stopJSCoverage()));
  const mo = () => page.coverage.startJSCoverage({ resetOnNavigation: false });
  await mo();
  for (const ten of ['goto', 'reload'] as const) {
    const goc = page[ten].bind(page) as (...a: unknown[]) => Promise<never>;
    page[ten] = async (...a: unknown[]) => {
      await chot();
      await mo();
      return goc(...a);
    };
  }
  return async () => {
    await chot();
    await MCR(cauHinhPhu).add(ds as Parameters<ReturnType<typeof MCR>['add']>[0]);
  };
}

/** Bài nào cũng hỏng nếu trang báo lỗi trong console hoặc máy chủ trả lỗi 5xx. */
// biome-ignore lint/suspicious/noConfusingVoidType: kiểu Playwright yêu cầu cho khung thử không trả giá trị
export const test = goc.extend<{ sach: void }>({
  // Mỗi bài là một máy ở một đường mạng khác nhau, như nhiều cửa hàng; nếu không, luật chặn dò mật khẩu sẽ chặn cả bộ thử.
  extraHTTPHeaders: async ({ locale }, dung) => dung({ 'x-forwarded-for': mayMoi(), 'accept-language': locale ?? 'vi-VN' }),
  sach: [
    async ({ page }, dung) => {
      const loi: string[] = [];
      page.on('pageerror', (e) => loi.push(e.message));
      page.on('console', (m) => m.type() === 'error' && !/status of (40[01349]|502)|ERR_INTERNET_DISCONNECTED/.test(m.text()) && loi.push(m.text()));
      page.on('response', (r) => r.status() >= 500 && !r.headers()['x-gia-lap'] && loi.push(`${r.status()} ${r.url()}`));
      // Trình duyệt không màn hình không in ra gì, nhưng lệnh in vẫn dừng trang một nhịp: bài thử bấm đúng lúc đó là cú bấm bị bỏ rơi.
      await page.addInitScript(() => {
        if (window.top !== window) window.print = () => undefined;
      });
      const chot = DO_PHU ? await doPhu(page) : undefined;
      await dung();
      await chot?.();
      expect(loi).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function vao(page: Page, ten = 'chu') {
  await page.goto('/');
  await page.getByLabel('Tên đăng nhập').fill(ten);
  await page.getByLabel('Mật khẩu', { exact: true }).fill('chaythu123');
  await page.getByRole('button', { name: 'Quản lý' }).click();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
}
/** Gọi thẳng máy chủ bằng phiên của trang, để dựng dữ liệu riêng cho từng bài thử, không dùng chung với bài khác. */
export async function goi<T = any>(page: Page, cach: 'get' | 'post' | 'put' | 'delete', url: string, data?: unknown): Promise<T> {
  const r = await page.request[cach](url, { headers: { 'x-ung-dung': '1' }, ...(data === undefined ? {} : { data }) });
  if (!r.ok()) throw new Error(`${cach} ${url}: ${r.status()} ${await r.text()}`);
  return r.json();
}
export async function them(page: Page, ten: string) {
  const o = page.getByRole('combobox', { name: /^Tìm hàng/ });
  await o.fill(ten);
  await page.locator('.goi-y [role=option]').first().click();
}
/** Thay lệnh in của trình duyệt để đọc được nội dung sẽ in. */
export const batIn = (page: Page) =>
  page.addInitScript(() => {
    (window as any).daIn = [];
    // biome-ignore lint/performance/useDomNodeTextContent: cần đúng chữ người dùng nhìn thấy trên giấy in
    if (window.top !== window) window.print = () => (window.parent as any).daIn.push(document.body.innerText);
  });
export const chonKhach = async (page: Page, ten: string) => {
  await page.getByRole('combobox', { name: /^Khách lẻ/ }).fill(ten);
  await page.locator('.goi-y [role=option]').first().click();
  await expect(page.getByRole('button', { name: 'Bỏ chọn khách' })).toBeVisible();
};
export const daIn = (page: Page) => page.evaluate(() => (window as any).daIn as string[]);
/** Hàng riêng của một bài thử, để bài khác bán hay đặt khuyến mại không làm lệch số. */
export const taoHang = (page: Page, o: Record<string, unknown>) =>
  goi<{ id: string }>(page, 'post', '/api/hang-hoa', {
    thuong_hieu: '',
    vi_tri: '',
    don_vi: 'cái',
    gia_ban: 50_000,
    ma_vach: '',
    ton_min: 0,
    ton_max: 0,
    ton_dau: 10,
    gia_von_dau: 30_000,
    ...o,
  });
