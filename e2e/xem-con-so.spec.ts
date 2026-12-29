// Số nào trong báo cáo bấm được thì danh sách mở ra phải cộng lại đúng bằng số đó. Tên và mã ở màn nào cũng phải bấm mở được.
import type { Page } from '@playwright/test';
import { dsMan } from './ds-man.ts';
import { gieo } from './gieo-truong.ts';
import { expect, goi, test, vao } from './giup.ts';
import { ban, hang, khoa, ngay, nguoi } from './giup-noi.ts';
import { moHet, yen } from './mo-man.ts';

// Một nút bấm vào mà không mở ra gì thì báo ngay nút đó, không chờ hết giờ của cả bài.
test.use({ actionTimeout: 6000 });

test.beforeEach(async ({ page }) => {
  await vao(page);
  // Mỗi loại phiếu phải có ít nhất một tờ thì báo cáo nào cũng có số mà bấm.
  if (!(await goi(page, 'get', '/api/hang-hoa?q=XOTHU')).dong.length) await gieo(page);
});

const mo = async (page: Page, duong: string) => {
  await page.goto(duong);
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
  await yen(page);
  await moHet(page).catch(() => undefined);
  await yen(page);
};

/** Một con số bấm được trên màn: nằm ở cột nào, dòng nào, và bấm vào thì mở hộp hay sang trang khác. */
interface SoBam {
  chu: string;
  cot: string;
  dong: string;
  toi: string | null;
}
/** Đánh dấu các con số bấm được. Mỗi cột lấy hai dòng đầu và dòng tổng; bảng mỗi dòng một khoản, như kết quả kinh doanh, thì lấy hết. */
const danhDau = (page: Page, hetDong: boolean) =>
  page.evaluate((hetDong) => {
    const dem = new Map<string, number>();
    const ra: SoBam[] = [];
    for (const e of document.querySelectorAll('main :is(td, .the-so, .luoi2, .o-so) :is(button, a[href])')) {
      const chu = (e.textContent ?? '').trim();
      if (!/^[-−]?[\d.]+(,\d+)?( ?đ)?$/.test(chu)) continue;
      const [o, dong, bang] = [e.closest('td'), e.closest('tr'), e.closest('table')];
      const thu = o ? [...dong!.children].indexOf(o) : -1;
      const cot = o ? (bang!.querySelectorAll('thead tr:last-child > *')[thu]?.textContent ?? '') : (e.parentElement!.textContent ?? '');
      const k = `${bang ? [...document.querySelectorAll('table')].indexOf(bang) : ra.length}/${thu}/${dong?.matches('.tong')}`;
      dem.set(k, (dem.get(k) ?? 0) + 1);
      if (!hetDong && dem.get(k)! > 2) continue;
      e.setAttribute('data-so', String(ra.length));
      ra.push({ chu, cot: cot.trim(), dong: (dong?.children[0]?.textContent ?? '').trim(), toi: e.getAttribute('href') });
    }
    return ra;
  }, hetDong);

/** "1.250.000 đ" thành 1250000; dấu trừ bỏ đi vì tiền trả lại hiện là số âm ở bảng, là số dương ở phiếu trả. */
const doSo = (s: string) => {
  const m = /^[-−]?([\d.]+(?:,\d+)?)( ?đ)?$/.exec(s.trim());
  return m && Number(m[1]!.replaceAll('.', '').replace(',', '.'));
};
/** Mọi số cộng lại mà hộp vừa mở có ghi: dòng tổng của từng bảng, các ô ở đầu hộp, câu "cộng lại là", số dòng. Hai bảng cùng cột thì tính cả số cộng của hai bảng. */
const tongTrongHop = (page: Page) =>
  page.evaluate(() => {
    const hop = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (!hop) return null;
    const chu = (e: Element | null) => (e?.textContent ?? '').trim();
    const bang = [...hop.querySelectorAll('table')].map((b) => {
      const dau = [...b.querySelectorAll('thead tr:last-child > *')].map(chu);
      return [...(b.querySelector('tr.tong')?.children ?? [])].map((o, i) => [dau[i]!, chu(o).replace(/^Tổng ([\d.]+) phiếu$/, '$1')]);
    });
    const cau = [...hop.querySelectorAll('.mo')].flatMap((e) => [...(/cộng lại là ([-−\d.]+) đ|^([\d.]+) dòng/.exec(chu(e))?.slice(1) ?? [])]);
    return { bang, le: [...[...hop.querySelectorAll('.the-so b')].map(chu), ...cau.filter(Boolean)] };
  });
const khop = (so: string, h: NonNullable<Awaited<ReturnType<typeof tongTrongHop>>>) => {
  const o = h.bang.flat().flatMap(([cot, s]) => (doSo(s!) === null ? [] : [[cot, doSo(s!)!] as const]));
  const gop = new Map<string | undefined, number>();
  for (const [cot, s] of o) gop.set(cot, (gop.get(cot) ?? 0) + s);
  return [...o.map(([, s]) => s), ...gop.values(), ...h.le.map(doSo)].some((s) => s !== null && Math.abs(s - doSo(so)!) < 0.005);
};

const NGAY = `tu=${ngay()}&den=${ngay()}`;
const BAO_CAO = [
  ...['cuoi-ngay', 'ban-hang', 'hang-hoa', 'dat-hang', 'khach-hang', 'nha-cung-cap', 'nhan-vien', 'kho', 'cong-no', 'tai-chinh'].map((t) => `/bao-cao/${t}?${NGAY}`), // biome-ignore format: gọn
  ...['thang', 'hang', 'nhom', 'nhan_vien', 'khach', 'kenh', 'chi_nhanh', 'giam_gia', 'tra_hang'].map((t) => `/bao-cao/ban-hang?theo=${t}&${NGAY}`), // biome-ignore format: gọn
  ...['chi-tiet', 'xuat-huy', 'nhan-vien', 'khach', 'ncc'].map((t) => `/bao-cao/hang-hoa?xem=${t}&${NGAY}`),
  '/',
  '/phan-tich/kinh-doanh',
  '/phan-tich/hang-hoa',
  '/phan-tich/khach-hang',
];

test('số trong báo cáo bằng đúng tổng các phiếu bấm ra, kể cả hóa đơn hủy trong ngày và hóa đơn hôm qua hủy hôm nay', async ({ page }) => {
  test.setTimeout(400_000);
  const h = await hang(page, { ten: 'Giỏ số bấm', gia_ban: 70_000, ton_dau: 30, thuong_hieu: 'Hiệu số bấm' });
  // Bảy cái giá 100.000 đồng: giá vốn lẻ, để lộ chỗ làm tròn từng dòng rồi mới cộng.
  const n = await nguoi(page, 'ncc', 'Nguồn số bấm');
  await goi(page, 'post', '/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, ncc_id: n.id, chi_phi: 100_000, dong: [{ don_vi_id: h.dv, so_luong: 7, don_gia: 0 }] }); // biome-ignore format: gọn
  const k = await nguoi(page, 'khach', 'Khách số bấm');
  const dong = (so_luong: number) => [{ don_vi_id: h.dv, so_luong, don_gia: 70_000 }];
  const huy = async (o: object) => goi(page, 'post', `/api/chung-tu/${(await ban(page, dong(2), { khach_id: k.id, ...o })).id}/huy`, { khoa_lap: khoa(), ly_do: 'Bấm nhầm' }); // biome-ignore format: gọn
  await ban(page, dong(3), { khach_id: k.id, giam_gia: 9_999, thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 50_000 }] });
  await huy({});
  // Phiếu có hai món, có giảm giá cả phiếu: bấm số của riêng một món thì hộp phải cộng ra phần của món đó, không phải tiền cả phiếu.
  const nhom = await goi<{ id: string }>(page, 'post', '/api/nhom-hang', { ten: 'Nhóm số bấm' });
  const h2 = await hang(page, { ten: 'Quả số bấm', gia_ban: 30_000, ton_dau: 40, nhom_id: nhom.id, thuong_hieu: 'Hiệu số bấm khác' });
  const hai = await ban(page, [...dong(2), { don_vi_id: h2.dv, so_luong: 3, don_gia: 30_000 }], { khach_id: k.id, giam_gia: 13_000 });
  const goc = (await goi<{ dong: { id: string }[] }>(page, 'get', `/api/chung-tu/${hai.id}`)).dong;
  await goi(page, 'post', '/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hai.id, dong: goc.map((d) => ({ dong_goc_id: d.id, so_luong: 1 })) });
  await goi(page, 'post', '/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, ncc_id: n.id, giam_gia: 7_000, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 41_000 }, { don_vi_id: h2.dv, so_luong: 5, don_gia: 17_000 }] }); // biome-ignore format: gọn
  // Hóa đơn bán lúc rớt mạng hôm qua, hủy hôm nay: ở kỳ hôm nay nó làm giảm doanh thu.
  await huy({ mat_mang_luc: new Date(Date.now() - 86_400_000).toISOString() });
  const sai: string[] = [];
  let soBam = 0;
  for (const d of BAO_CAO) {
    await mo(page, d);
    for (const [i, s] of (await danhDau(page, d.includes('tai-chinh'))).entries()) {
      soBam++;
      const o = `${d.replace(NGAY, '')} dòng "${s.dong}" cột "${s.cot}" số ${s.chu}`;
      if (s.toi) {
        // Mở xong phải đóng ngay: trang nằm sau trang khác thì trình duyệt ngừng vẽ, chờ mãi không xong.
        const phu = await page.context().newPage();
        await phu.goto(s.toi);
        await phu.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
        await yen(phu);
        const so = s.chu.replace(/^[-−]| ?đ$/g, '');
        if (!(await phu.locator('main').innerText()).split(/[\s−-]+/).includes(so)) sai.push(`${o}: sang trang ${s.toi} không thấy số đó`);
        await phu.close();
        continue;
      }
      try {
        await page.locator(`[data-so="${i}"]`).click();
        await page.locator('dialog[open]').waitFor({ timeout: 6000 });
      } catch (e) {
        sai.push(`${o}: ${String(e).slice(0, 300)}`);
        break;
      }
      await yen(page);
      const tong = await tongTrongHop(page);
      if (!tong || !khop(s.chu, tong)) sai.push(`${o}: hộp mở ra ghi ${JSON.stringify(tong)}`);
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    }
  }
  process.stdout.write(`Đã bấm ${soBam} con số\n`);
  expect(sai).toEqual([]);
  // Đếm lúc bảng chưa hiện thì bài xanh mà chẳng bấm gì.
  expect(soBam).toBeGreaterThan(90);
});

/** Thứ mà thấy tên ở đâu cũng phải bấm mở được, kèm mã: phiếu ghi mã hàng bấm được rồi thì tên hàng nằm cạnh để chữ thường. */
const canNoi = async (page: Page) => {
  type Thu = { ten: string; ma?: string; loai?: string };
  const lay = async (url: string) => {
    const r = await goi<Thu[] | { dong: Thu[] }>(page, 'get', url);
    return Array.isArray(r) ? r : r.dong;
  };
  const cac = await Promise.all(
    [
      ...['khach', 'ncc', 'giao_hang'].map((l) => `/api/doi-tac?co=5000&loai=${l}`),
      '/api/nhan-vien?co=5000',
      '/api/hang-hoa?co=5000',
      '/api/nguoi-dung/ten',
      '/api/bang-gia',
      '/api/voucher/dot',
      '/api/khuyen-mai',
    ].map(lay),
  );
  // Quỹ "Tiền mặt", "Ví điện tử" trùng tên cách trả tiền; tài khoản đặt tên như vai trò thì không biết chữ trên màn là người hay vai trò.
  const quy = (await lay('/api/tai-khoan-quy')).filter((q) => q.loai === 'ngan_hang');
  const vai = new Set((await lay('/api/vai-tro')).map((v) => v.ten));
  const ds = new Map<string, string[]>();
  for (const { ten, ma } of [...cac.flat(), ...quy]) if (!vai.has(ten)) ds.set(ten.trim(), [...(ds.get(ten.trim()) ?? []), ...(ma ? [ma] : [])]);
  return [...ds];
};
/** Chỗ có tên hoặc có mã phiếu mà ngay đó không bấm mở được thứ ấy. `minh`: chữ trên dòng đang đứng xem, không cần bấm sang chính nó. */
const chuaNoi = (page: Page, ds: [string, string[]][], minh: string) =>
  page.evaluate(
    ([ds, minh]) => {
      const MA = /\b(?:HD|DH|DN|PN|TN|TH|KK|XH|XN|CH|SX|DV|PT|PC|SC)\d{6}(?:[.-]\d+)?\b/g;
      const co = new Map(ds);
      const goc = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('main')!;
      const chu = (e: Element | null | undefined) => (e?.textContent ?? '').trim().replace(/\s+/g, ' ');
      const noi = (e: Element, khung: Element) => {
        const o = e.closest('td');
        if (o && o.colSpan < 2) return `cột ${chu(o.closest('table')!.querySelectorAll('thead tr:last-child > *')[o.cellIndex])}`;
        return chu(e.closest('.luoi2 > div')?.querySelector('span')) || chu(khung).slice(0, 80);
      };
      // Dòng bấm mở được thì phần mở ra mới là chỗ bấm sang nơi khác.
      const BO = 'a[href], button, summary, option, label, legend, h1, h2, th, [role=tab], [role=option], tr.bam';
      const ra = new Set<string>();
      const w = document.createTreeWalker(goc, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const e = n.parentElement!;
        const s = chu(e.childNodes.length === 1 ? e : null) || (n.textContent ?? '').trim();
        const thu = [...(co.has(s) ? [s] : []), ...(s.match(MA) ?? [])].filter((t) => !minh.includes(t));
        if (!thu.length || e.closest(BO) || !e.checkVisibility({ visibilityProperty: true })) continue;
        const khung = e.closest('tr, li, p, .luoi2 > div, .hang-nut') ?? e.parentElement!;
        const bam = [...khung.querySelectorAll('a[href], button')].map(chu);
        for (const t of thu) if (![t, ...(co.get(t) ?? [])].some((x) => bam.some((b) => b.includes(x)))) ra.add(`${noi(e, khung)}: ${t}`);
      }
      return [...ra];
    },
    [ds, minh] as const,
  );
/** Tên nằm ở chính danh sách của nó: các nút sửa, khóa, xem sổ đứng cùng dòng, bấm vào tên không còn gì để mở. */
const CUA_MINH = ['/thiet-lap/tai-khoan: cột Tên:'];

test('tên khách, tên hàng, tên người và mã phiếu ở mọi màn đều bấm mở được', async ({ page }) => {
  test.setTimeout(600_000);
  const ds = await canNoi(page);
  const sai = new Set<string>();
  let soDong = 0;
  for (const d of dsMan()) {
    await mo(page, d);
    const duong = new URL(page.url()).pathname;
    const soi = async (cho: string, minh = '') => {
      for (const s of await chuaNoi(page, ds, minh)) sai.add(`${cho}: ${s}`);
    };
    await soi(d);
    for (let i = 0; i < Math.min(await page.locator('main tr.bam').count(), 3); i++) {
      const dong = page.locator('main tr.bam').nth(i);
      const minh = (await dong.locator('td').allInnerTexts()).slice(0, 3).join(' ');
      await dong.locator('td').nth(1).click();
      await yen(page);
      soDong++;
      // Có danh sách bấm vào dòng là sang màn khác; màn đó đã nằm trong danh sách màn phải đi.
      if (new URL(page.url()).pathname !== duong) {
        await mo(page, d);
        continue;
      }
      const hop = page.locator('dialog[open]').last();
      const the = ((await hop.count()) ? hop : page.locator('main tr:not(.bam) > td[colspan]')).getByRole('tab');
      for (let t = 0; t < Math.max(await the.count(), 1); t++) {
        const ten = (await the.count()) ? `, thẻ ${await the.nth(t).innerText()}` : '';
        if (ten) await the.nth(t).click();
        await yen(page);
        await soi(`${d} mở dòng${ten}`, minh);
      }
      if (await hop.count()) await page.keyboard.press('Escape');
      else await dong.locator('td').nth(1).click();
      await yen(page);
    }
  }
  process.stdout.write(`Đã dò ${ds.length} tên, mở ${soDong} dòng\n`);
  expect([...sai].filter((s) => !CUA_MINH.some((c) => s.startsWith(c)))).toEqual([]);
  expect(soDong).toBeGreaterThan(25);
});
