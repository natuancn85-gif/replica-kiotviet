// 7.10: bài quet-xau.test.ts phá những ô có trong lệnh mẫu. Bài này đọc lược đồ của máy chủ để phá nốt những ô mà lệnh mẫu không gửi:
// ô không bắt buộc, ô của tính năng ít dùng, ô nằm sâu trong danh sách con. Thêm ô mới vào lược đồ thì tự được thử.
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { CONG_KHAI } from '../server/chan.ts';
import { dung, khoa, kiemSo, type May } from './giup.ts';
import { batDau, daDung, dat, type LuocDo, mau, moiO } from './luoc-do.ts';
import { type Bo, bo, chuanBi, moiDuong } from './mau-lenh.ts';

vi.mock('../server/routes/chung.ts', async (that) => {
  const goc = await that<any>();
  const { nho } = await import('./luoc-do.ts');
  return { ...goc, body: (c: any, s: any) => (nho(s), goc.body(c, s)) };
});

let m: May;
let b: Bo;
beforeAll(async () => {
  m = await dung();
  b = await bo(m);
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});

/** Giá trị xấu theo kiểu của ô. Thêm một giá trị lành: ô ít dùng cũng phải đi hết đường của nó mà không hỏng. */
const xauTheoO = (s: LuocDo): unknown[] => {
  const theo: Record<string, unknown[]> = {
    string: [
      '',
      '\u0000',
      '\ud800',
      'x'.repeat(5000),
      "'; drop table chung_tu; --",
      '2026-02-31',
      '0001-01-01',
      '00000000-0000-0000-0000-000000000000',
    ],
    number: [-1, 0, 1.5, 1e308, 2 ** 53, 'NaN'],
    array: [[], [null], {}, 'x'],
    object: [{}, [], 'x'],
  };
  return [null, ...(theo[s.def.type] ?? ['__proto__', 0, {}]), mau(s)];
};
it('7.10: lệnh ghi: mọi ô trong lược đồ mà lệnh mẫu không gửi, giá trị xấu theo kiểu của ô', async () => {
  const lot: string[] = [];
  let o = 0;
  for (const d of moiDuong(m.app).filter((x) => !CONG_KHAI[x] && !x.startsWith('GET') && !/doi-mat-khau|\/api\/toi\//.test(x))) {
    batDau('');
    const l0 = await chuanBi(b, d);
    batDau(d);
    await b.chu.thu(l0.method, l0.url, l0.body);
    batDau('');
    const l = await chuanBi(b, d);
    for (const s of daDung.get(d) ?? [])
      for (const { duong, s: kieu } of moiO(s).filter((x) => x.duong.reduce((v: any, k) => v?.[k], l.body) === undefined)) {
        o++;
        for (const v of xauTheoO(kieu)) {
          const than = dat(l.body, s, duong, v) as Record<string, unknown>;
          if ('khoa_lap' in than) than.khoa_lap = khoa();
          const r = await b.chu.thu(l.method, l.url, than);
          if (r.status >= 500 || (r.status >= 400 && typeof r.body?.loi !== 'string'))
            lot.push(`${d} ${duong.join('.')} = ${JSON.stringify(v)?.slice(0, 60)}: ${r.status}`);
        }
      }
    if (d.includes('PUT /api/thiet-lap')) await m.db.q('delete from thiet_lap');
  }
  if (process.env.IN_SO_O) console.log(`${o} ô ngoài lệnh mẫu`);
  expect(lot).toEqual([]);
  expect(o).toBeGreaterThan(500);
}, 300_000);
