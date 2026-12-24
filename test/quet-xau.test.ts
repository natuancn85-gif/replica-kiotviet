// 7.10 và chống chèn lệnh SQL: nhét dữ liệu xấu vào từng ô của mọi lệnh và mọi tham số xem. Không bao giờ được trả 500, và bảng dữ liệu phải còn nguyên.
import { readdirSync, readFileSync } from 'node:fs';
import { HonoRequest } from 'hono/request';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { CONG_KHAI } from '../server/chan.ts';
import { dung, kiemSo, type May, MK, type Nguoi, tuMay } from './giup.ts';
import { type Bo, bo, chuanBi, moiDuong } from './mau-lenh.ts';

let m: May;
let b: Bo;
let chu: Nguoi;
beforeAll(async () => {
  m = await dung();
  b = await bo(m);
  chu = b.chu;
});
// Bài trước có thể đã gõ sai mật khẩu nhiều lần làm tài khoản bị khóa: bài nào cũng bắt đầu từ tài khoản mở.
beforeEach(() => m.db.q('update nguoi_dung set khoa_den = null, sai_lien_tiep = 0'));
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});

const XAU: unknown[] = [
  null, '', -1, 0, 1.5, 1e308, 2 ** 53, true, [], {}, [null], [{}], "' or 1=1 --", "'; drop table chung_tu; --", '\u0000', '\ud800', '😀'.repeat(300), 'x'.repeat(5000),
  '00000000-0000-0000-0000-000000000000', '2026-02-31', '0001-01-01', '9999-12-31', 'NaN', '__proto__', '%', '\\', '<script>alert(1)</script>',
]; // biome-ignore format: gọn

/** Đường tới từng ô, kể cả ô trong danh sách con. */
function duongO(v: unknown, truoc: (string | number)[] = []): (string | number)[][] {
  if (!v || typeof v !== 'object') return [truoc];
  return [...(truoc.length ? [truoc] : []), ...Object.entries(v).flatMap(([k, x]) => duongO(x, [...truoc, Array.isArray(v) ? Number(k) : k]))];
}
const thay = (goc: unknown, duong: (string | number)[], v: unknown) => {
  const moi = structuredClone(goc) as Record<string | number, unknown>;
  let o = moi;
  for (const k of duong.slice(0, -1)) o = o[k] as Record<string | number, unknown>;
  o[duong.at(-1)!] = v;
  return moi;
};

it('lệnh ghi: từng ô × từng giá trị xấu', async () => {
  const lot: string[] = [];
  let so = 0;
  for (const d of moiDuong(m.app)) {
    if (CONG_KHAI[d] || d.startsWith('GET')) continue;
    // Các lệnh kiểm mật khẩu băm rất chậm và khóa tài khoản sau vài lần sai: thử riêng ở dưới với ít giá trị hơn.
    const cham = /^POST \/api\/(doi-mat-khau|toi\/)/.test(d);
    const l = await chuanBi(b, d);
    const goi = [undefined, null, [], 'chữ', 5, ...duongO(l.body ?? {}).flatMap((o) => (cham ? XAU.slice(0, 3) : XAU).map((v) => (o.length ? thay(l.body, o, v) : v)))]; // biome-ignore format: gọn
    for (const g of goi) {
      const r = await chu.thu(l.method, l.url, g);
      so++;
      if (r.status >= 500 || (r.status >= 400 && typeof r.body?.loi !== 'string')) lot.push(`${d} ${JSON.stringify(g)?.slice(0, 300)}: ${r.status}`);
    }
    if (cham || r401.test(d)) {
      await m.db.q(`update nguoi_dung set khoa_den = null, sai_lien_tiep = 0, ma2_bat = false, ma2_khoa = null where ten_dang_nhap = 'chu'`);
      chu = b.chu = await m.vao('chu');
    }
    if (d.includes('PUT /api/thiet-lap')) await m.db.q('delete from thiet_lap');
  }
  expect(lot).toEqual([]);
  expect(so).toBeGreaterThan(5000);
});
const r401 = /doi-mat-khau|phien\/:id/;

it('mã số trên đường dẫn và tham số xem bị phá', async () => {
  // Tên mọi tham số mà máy chủ có đọc, lấy thẳng từ mã nguồn.
  const nguon = readdirSync('server/routes').map((f) => readFileSync(`server/routes/${f}`, 'utf8')).join(''); // biome-ignore format: gọn
  const TS = [...new Set([...nguon.matchAll(/req\.query\('(\w+)'\)/g)].map((x) => x[1]!))];
  expect(TS.length).toBeGreaterThan(15);
  const V = ['', '-1', '1e99', '1e999', 'Infinity', 'NaN', "'; drop table chung_tu; --", '%00', '%F0%28', 'x'.repeat(3000), '2026-02-31', 'a:b:c', '__proto__:desc', ',,,', '{}']; // biome-ignore format: gọn
  const lot: string[] = [];
  // Tham số nào đường này thật sự đọc thì thử đủ mọi giá trị; tham số nó không đụng tới thì hai giá trị là đủ.
  const doc = new Set<string>();
  const goc = HonoRequest.prototype.query;
  const rinh = vi.spyOn(HonoRequest.prototype, 'query').mockImplementation(function (this: HonoRequest, ten?: string) {
    if (ten) doc.add(ten);
    else for (const t of TS) doc.add(t);
    return (goc as (t?: string) => never).call(this, ten);
  } as never);
  let day = 0;
  for (const d of moiDuong(m.app)) {
    if (CONG_KHAI[d]) continue;
    const l = await chuanBi(b, d);
    const [, khuon] = d.split(' ') as [string, string];
    if (/:(id|ma)/.test(khuon))
      for (const v of ['x', '%00', '%27%3B--', '..%2F..%2Fetc', '0', '00000000-0000-0000-0000-000000000000', '%F0%28']) {
        const r = await chu.thu(l.method, khuon.replace(/:(id|ma)(\{.*\}$)?/, v), l.body);
        if (r.status >= 500 || r.status === 200) lot.push(`${d} mã số ${v}: ${r.status}`);
      }
    if (l.method !== 'GET') continue;
    doc.clear();
    const thu = async (t: string, v: string) => {
      const u = new URL(l.url, 'http://x');
      const goc = `${u.pathname}?${[...u.searchParams].filter(([k]) => k !== t).map(([k, x]) => `${k}=${x}`).join('&')}&${t}=${v.startsWith('%') ? v : encodeURIComponent(v)}`; // biome-ignore format: gọn
      const r = await chu.thu('GET', goc);
      if (r.status >= 500) lot.push(`${goc.slice(0, 200)}: ${r.status}`);
    };
    await Promise.all(TS.flatMap((t) => V.slice(0, 2).map((v) => thu(t, v))));
    const can = TS.filter((t) => doc.has(t));
    day += can.length;
    await Promise.all(can.flatMap((t) => V.slice(2).map((v) => thu(t, v))));
  }
  rinh.mockRestore();
  expect(day).toBeGreaterThan(150);
  expect(lot).toEqual([]);
  expect((await m.db.q('select count(*)::int as n from chung_tu'))[0]!.n).toBeGreaterThan(0);
}, 240_000); // bài nặng nhất: máy chậm có đo độ phủ từng quá 120 giây

it('đường công khai: dữ liệu xấu, quá lớn, không phải JSON', async () => {
  const lot: string[] = [];
  let ip = 0;
  for (const d of Object.keys(CONG_KHAI)) {
    const [method, url] = d.split(' ') as [string, string];
    const mau = { ten_dang_nhap: 'chu', mat_khau: MK, nguoi_dung_id: crypto.randomUUID(), pin: '123456', ma: 'AAAA', moi: 'x' };
    const goi = method === 'GET' ? [undefined] : ['{', 'null', '[]', '""', 'x'.repeat(9000), ...duongO(mau).filter((o) => o.length).flatMap((o) => XAU.map((v) => JSON.stringify(thay(mau, o, v))))]; // biome-ignore format: gọn
    for (const g of goi) {
      const r = await m.app.request(url, { method, headers: { 'x-ung-dung': '1', cookie: 'phien=x%00y; lam_moi=\'; thiet_bi=%F0' }, body: g }, tuMay(`10.${++ip >> 8}.${ip & 255}.9`)); // biome-ignore format: gọn
      const chuTra = await r.text();
      if (r.status >= 500) lot.push(`${d} ${g?.slice(0, 80)}: ${r.status}`);
      if (/select |insert |at .*\.ts|node_modules|argon2/i.test(chuTra)) lot.push(`${d}: lộ chi tiết bên trong: ${chuTra.slice(0, 100)}`);
    }
  }
  expect(lot).toEqual([]);
});
