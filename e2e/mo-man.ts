// Mở một màn rồi đọc mọi chữ đang hiện, để so với bảng trường trong replica/truong.csv.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

export interface Truong {
  man: string;
  /** cot: cột, loc: ô lọc, o và hd: ô nhập, xem: chỗ chỉ đọc, viec: nút. */
  nhom: string;
  ten: string;
  tep: string;
  nhan: string;
  duong_dan: string;
  mo: string;
}
/** Đọc một bảng trong thư mục replica, dòng đầu là tên cột. Ô không được có xuống dòng. */
export function docCsv<T>(tep: string): T[] {
  const [dau, ...dong] = readFileSync(new URL(`../replica/${tep}`, import.meta.url), 'utf8')
    .trim()
    .split('\n');
  const o = (d: string) => [...d.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2] ?? '').replaceAll('""', '"'));
  const cot = o(dau!);
  return dong.map((d) => Object.fromEntries(o(d).map((v, i) => [cot[i]!, v])) as T);
}
export const docBang = () => docCsv<Truong>('truong.csv');

/** Chữ đang hiện, xếp theo thứ người dùng làm được với nó. */
export interface Thay {
  cot: Set<string>;
  o: Set<string>;
  nut: Set<string>;
  chon: Set<string>;
  /** Tên khối, tên mục gập, tên hộp. */
  tieu: Set<string>;
  chu: Set<string>;
}
export const thayRong = (): Thay => ({ cot: new Set(), o: new Set(), nut: new Set(), chon: new Set(), tieu: new Set(), chu: new Set() });

const doc = (page: Page) =>
  page.evaluate(() => {
    const r: Record<string, string[]> = { cot: [], o: [], nut: [], chon: [], tieu: [], chu: [] };
    const gon = (s: string | null | undefined) => (s ?? '').trim().replace(/\s+/g, ' ');
    const them = (k: string, s: string | null | undefined) => gon(s) && r[k]!.push(gon(s));
    const thay = (e: Element) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getClientRects().length > 0;
    const oNhap = (e: HTMLInputElement) => {
      const nhan = e.closest('label');
      them('o', nhan?.querySelector('span')?.textContent ?? nhan?.textContent);
      them('o', e.closest('fieldset')?.querySelector('legend')?.textContent);
      const goi = e.getAttribute('aria-label') ?? '';
      them('o', goi);
      // Nút "Chọn ảnh khách" là ô "Ảnh khách".
      if (e.type === 'file' && goi.startsWith('Chọn ')) them('o', goi[5]!.toUpperCase() + goi.slice(6));
      them('o', e.getAttribute('placeholder'));
    };
    const phan = (e: Element) => {
      if (e.matches('th')) them('cot', e.textContent);
      if (e.matches('h1, h2, h3, legend, summary')) them('tieu', e.textContent);
      if (e.matches('input, select, textarea') && !(e as HTMLInputElement).disabled) oNhap(e as HTMLInputElement);
      if (e.matches('select')) for (const c of (e as HTMLSelectElement).options) them('chon', c.text);
      if (e.matches('button, a, summary, [role=tab]') && !(e as HTMLButtonElement).disabled)
        them('nut', e.getAttribute('aria-label') ?? e.textContent);
      if ([...e.childNodes].some((n) => n.nodeType === 3 && gon(n.textContent))) them('chu', e.textContent);
    };
    // Thanh chuyển trang nằm ngoài <main>; tên màn ở đó không tính là trường của màn đang mở. Màn bán hàng thì không có thanh này.
    const goc =
      [...document.querySelectorAll('dialog[open]')].at(-1) ?? (location.pathname === '/ban-hang' ? document.body : document.querySelector('main')!);
    for (const e of goc.querySelectorAll('*')) {
      // Ô chọn ảnh, chọn file nằm trong suốt dưới nút, nên nhìn thấy nút là dùng được.
      if (e.matches('input[type=file]') ? thay(e.parentElement!) : thay(e)) phan(e);
    }
    return r;
  });
export async function ghiThay(page: Page, t: Thay) {
  for (const [k, ds] of Object.entries(await doc(page))) for (const s of ds) t[k as keyof Thay].add(s);
}

const dangGoi = new WeakMap<Page, Set<unknown>>();
/** Chờ mọi lượt gọi máy chủ xong rồi màn vẽ lại. Chờ kiểu networkidle mất thêm nửa giây mỗi bước, đi cả trăm màn thì quá lâu. */
export async function yen(page: Page) {
  let ds = dangGoi.get(page);
  if (!ds) {
    ds = new Set();
    dangGoi.set(page, ds);
    page.on('request', (r) => ds!.add(r));
    page.on('requestfinished', (r) => ds!.delete(r));
    page.on('requestfailed', (r) => ds!.delete(r));
  }
  const het = Date.now() + 8000;
  for (let ranh = 0; ranh < 3 && Date.now() < het; ) {
    await page.evaluate(() => new Promise((xong) => requestAnimationFrame(() => setTimeout(xong, 15))));
    ranh = ds.size ? 0 : ranh + 1;
  }
}
/** Mở mọi mục gập và bật hết các cột đang ẩn. */
export async function moHet(page: Page) {
  // Màn hẹp thì cả khung lọc gập sau một nút.
  const loc = page.locator('.nut-loc[aria-expanded=false]:visible');
  if ((await loc.count()) && !(await page.locator('dialog[open]').count())) await loc.first().click();
  for (let i = 0; i < 4; i++) {
    const so = await page.evaluate(() => {
      const ds = [...document.querySelectorAll<HTMLDetailsElement>('details:not([open], .chon-cot)')].filter((d) => d.checkVisibility());
      for (const d of ds) d.open = true;
      return ds.length;
    });
    if (!so) break;
    await yen(page);
  }
  if (await page.locator('dialog[open]').count()) return;
  for (const h of await page.locator('.chon-cot:visible').all()) {
    await h.locator('summary').click();
    await h.locator('.dong-o').first().waitFor();
    await h.evaluate(async (e) => {
      for (let o = e.querySelector<HTMLInputElement>('.dong-o input:not(:checked)'); o; o = e.querySelector('.dong-o input:not(:checked)')) {
        o.click();
        await new Promise((xong) => requestAnimationFrame(() => setTimeout(xong)));
      }
    });
    await h.locator('summary').click();
  }
}
const moi = (page: Page) => page.locator('dialog[open]').last();

/** Mỗi bước là một câu trong cột `mo`, cách nhau bằng " > ". */
const BUOC: [RegExp, (page: Page, a: string, b: string) => Promise<unknown>][] = [
  [
    /^mọi thời gian$/,
    (page) => page.locator('main label.o').filter({ hasText: /^Thời gian/ }).locator('select').first().selectOption({ label: 'Toàn thời gian' }), // biome-ignore format: gọn
  ],
  [/^nút (.+)$/, async (page, a) => ((await moi(page).count()) ? moi(page) : page.locator('body')).getByRole('button', { name: a, exact: true }).or(((await moi(page).count()) ? moi(page) : page.locator('main')).getByRole('link', { name: a, exact: true })).first().click()], // biome-ignore format: gọn
  [/^tab (.+)$/, (page, a) => page.getByRole('tab', { name: a }).first().click()],
  [/^dòng (.+)$/, (page, a) => page.locator('main tr').filter({ hasText: a }).first().locator('td').first().click()],
  [/^sửa dòng (.+)$/, (page, a) => page.locator('main tr').filter({ hasText: a }).first().getByRole('button', { name: /^Sửa/ }).click()],
  [
    /^tìm hàng (.+)$/,
    async (page, a) => {
      await page
        .getByRole('combobox', { name: /^Tìm hàng/ })
        .last()
        .fill(a);
      await page.locator('.goi-y [role=option]').first().click();
    },
  ],
  [
    /^gõ (.+?) = (.+)$/,
    async (page, a, b) => {
      await ((await moi(page).count()) ? moi(page) : page.locator('main')).getByLabel(a).or(page.getByRole('combobox', { name: a })).first().fill(b); // biome-ignore format: gọn
    },
  ],
  [/^gợi ý$/, (page) => page.locator('.goi-y [role=option]').first().click()],
  [/^xem gợi ý$/, (page) => page.locator('.goi-y [role=option]').first().waitFor()],
  [
    /^chi nhánh (.+)$/,
    async (page, a) => {
      await Promise.all([page.waitForEvent('load'), page.getByLabel('Chi nhánh đang làm').selectOption({ label: a })]);
      await page.locator('main').first().waitFor();
    },
  ],
  [
    /^chọn (.+?) = (.+)$/,
    async (page, a, b) =>
      ((await moi(page).count()) ? moi(page) : page.locator('main')).locator('label.o').filter({ hasText: a }).locator('select').first().selectOption({ label: b }), // biome-ignore format: gọn
  ],
  [/^tích (.+)$/, (page, a) => page.getByLabel(a).first().check()],
];

/** Chuyển màn ngay trong trang, nhanh gấp mấy lần tải lại. Đi qua trang đầu trước để màn cũ đóng hẳn, hộp và ô đang gõ không còn. */
async function toiMan(page: Page, duongDan: string) {
  const di = (u: string) =>
    page.evaluate((u) => {
      history.pushState(null, '', u);
      dispatchEvent(new PopStateEvent('popstate'));
    }, u);
  await di('/');
  await yen(page);
  const doiCn = await page.evaluate(() => {
    // Hóa đơn đang bán dở và chi nhánh chọn ở lần mở trước nằm trong máy, bỏ đi để lần nào cũng bắt đầu như nhau.
    const cu = localStorage.getItem('sq.chi_nhanh') !== sessionStorage.getItem('thu.chi_nhanh');
    for (const k of Object.keys(localStorage)) if (k.startsWith('sq.nhap.')) localStorage.removeItem(k);
    if (cu && sessionStorage.getItem('thu.chi_nhanh')) localStorage.setItem('sq.chi_nhanh', sessionStorage.getItem('thu.chi_nhanh')!);
    else sessionStorage.setItem('thu.chi_nhanh', localStorage.getItem('sq.chi_nhanh') ?? '');
    return cu;
  });
  await (doiCn ? page.goto(duongDan) : di(duongDan));
  await page.locator('main').first().waitFor();
  await yen(page);
}

/** Mở màn theo cột `duong_dan`, `mo`; gom chữ hiện ra ở từng bước. */
export async function moMan(page: Page, duongDan: string, mo: string): Promise<Thay> {
  const t = thayRong();
  await toiMan(page, duongDan);
  await moHet(page);
  await ghiThay(page, t);
  for (const b of mo.split(' > ').filter(Boolean)) {
    const [mau, lam] = BUOC.find(([m]) => m.test(b)) ?? [];
    if (!mau || !lam) throw new Error(`Không hiểu bước "${b}" ở cột mo của replica/truong.csv`);
    const [, a = '', c = ''] = mau.exec(b)!;
    await lam(page, a, c);
    await yen(page);
    await moHet(page);
    await ghiThay(page, t);
  }
  return t;
}

/** Nhãn có chữ đi kèm, như "Đúng giờ 3" hay "Chưa kiểm (1)", vẫn là nhãn đó. */
const co = (ds: Set<string>, nhan: string) => ds.has(nhan) || [...ds].some((s) => s.startsWith(`${nhan} `));
/** Trường phải hiện đúng kiểu: cột là đầu cột, ô nhập phải gõ hay chọn được, không chỉ là chữ nằm đâu đó. */
const KIEU: Record<string, (keyof Thay)[]> = {
  cot: ['cot'],
  loc: ['o', 'nut', 'chon', 'cot', 'tieu'],
  o: ['o', 'nut', 'cot', 'chon', 'tieu'],
  hd: ['o'],
  viec: ['nut', 'tieu'],
  xem: ['cot', 'o', 'nut', 'tieu', 'chu'],
};
export const thayTruong = (t: Thay, r: Truong) =>
  KIEU[r.nhom]!.some((k) => co(t[k], r.nhan)) || (r.nhom === 'xem' && [...t.chu].some((s) => s.includes(r.nhan)));
