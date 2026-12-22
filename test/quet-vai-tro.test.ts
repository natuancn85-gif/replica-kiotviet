// 1.34: mọi đường dẫn × mọi vai trò có sẵn, so với bảng quyền đã duyệt (test/bang-quyen.txt).
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { CONG_KHAI } from '../server/chan.ts';
import { dung, type May, type Nguoi } from './giup.ts';
import { type Bo, bo, chuanBi, moiDuong } from './mau-lenh.ts';

const TEP = new URL('./bang-quyen.txt', import.meta.url);
const VAI = { chu: 'chu', quan_ly: 'quanly', thu_ngan: 'thungan', ke_toan: 'ketoan', kho: 'thukho' };
let m: May;
let b: Bo;
let coSan: string[];
beforeAll(async () => {
  m = await dung();
  b = await bo(m);
  coSan = (await m.db.q<{ ma: string }>('select ma from vai_tro order by ma')).map((r) => r.ma);
});
afterAll(() => m.don());

it('đường dẫn nào cũng có trong bảng quyền, và bảng đủ mọi vai trò có sẵn', async () => {
  expect(coSan).toEqual(Object.keys(VAI).sort());
});

it('mọi đường dẫn × mọi vai trò: đúng như bảng quyền', async () => {
  const may = Object.fromEntries(await Promise.all(Object.entries(VAI).map(async ([v, ten]) => [v, await m.vao(ten)]))) as Record<string, Nguoi>;
  const ra: string[] = [];
  const la: string[] = [];
  for (const d of moiDuong(m.app)) {
    if (CONG_KHAI[d]) continue;
    const duoc: string[] = [];
    for (const v of Object.keys(VAI)) {
      b.ai = VAI[v as keyof typeof VAI];
      const l = await chuanBi(b, d);
      const r = await may[v]!.thu(l.method, l.url, l.body);
      if (r.status === 200) duoc.push(v);
      else if (r.status !== 403) la.push(`${d} ${v}: ${r.status} ${JSON.stringify(r.body)}`);
      // Đổi mật khẩu, đăng xuất máy khác làm rơi phiên đang thử: vào lại.
      if (/doi-mat-khau|phien\/:id/.test(d)) {
        b.chu = await m.vao('chu');
        may[v] = await m.vao(VAI[v as keyof typeof VAI]);
      }
      if (d.includes('ma2') && r.status === 200) await m.db.q('update nguoi_dung set ma2_bat = false, ma2_khoa = null');
    }
    ra.push(`${d}: ${duoc.join(' ') || 'không ai'}`);
  }
  expect(la).toEqual([]);
  const chu = `${ra.join('\n')}\n`;
  if (process.env.GHI_BANG_QUYEN) writeFileSync(TEP, chu);
  expect(chu).toBe(readFileSync(TEP, 'utf8'));
});

it('chưa đăng nhập: chỉ các đường công khai trả lời, còn lại 401', async () => {
  const khac: string[] = [];
  for (const d of moiDuong(m.app)) {
    const [method, path] = d.split(' ') as [string, string];
    const r = await m.app.request(path.replace(/:id(\{.*\}$)?/, crypto.randomUUID()).replace(':ma', 'chu'), {
      method,
      headers: { 'x-ung-dung': '1', 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : '{}',
    });
    if (!CONG_KHAI[d] && r.status !== 401) khac.push(`${d}: ${r.status}`);
  }
  expect(khac).toEqual([]);
  // Công khai mà không còn tồn tại thì phải bỏ khỏi danh sách.
  expect(Object.keys(CONG_KHAI).filter((d) => !moiDuong(m.app).includes(d))).toEqual([]);
});
