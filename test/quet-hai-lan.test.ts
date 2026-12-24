// 2.19: gửi THẬT hai lần cùng một lệnh ghi, ở mọi đường dẫn ghi. Lần hai không được báo lỗi và không được ghi thêm dòng nào.
// 3.16: cho cơ sở dữ liệu hỏng ở TỪNG câu lệnh của từng lệnh ghi: hỏng ở đâu cũng phải quay về như chưa làm gì, và làm lại thì được.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { taoApp } from '../server/app.ts';
import { CONG_KHAI } from '../server/chan.ts';
import type { Db, Tx } from '../server/db.ts';
import { CAU_HINH, cookie, dung, khoa, kiemSo, type May, MK, tuMay } from './giup.ts';
import { type Bo, bo, chuanBi, moiDuong } from './mau-lenh.ts';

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

/** Không phải dữ liệu nghiệp vụ: phiên, bộ đếm thử sai, và chính sổ ghi các khóa đã dùng. */
const BO_QUA = ['phien', 'phien_ma_cu', 'chan_thu', 'thiet_bi', 'thiet_bi_nguoi', 'lenh_da_ghi', 'phien_ban_csdl'];
let bang: string[] = [];
async function dauVan() {
  bang = bang.length ? bang : (await m.db.q<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public' order by 1`)).map((r) => r.t).filter((t) => !BO_QUA.includes(t)); // biome-ignore format: gọn
  const r = await m.db.q(bang.map((t) => `select '${t}' as t, count(*)::int as n, coalesce(sum(hashtextextended(x::text, 0)), 0)::text as h from ${t} x`).join(' union all ')); // biome-ignore format: gọn
  return Object.fromEntries(r.map((x) => [x.t, `${x.n} ${x.h}`]));
}
const khac = (a: Record<string, string>, c: Record<string, string>) => Object.keys(c).filter((k) => a[k] !== c[k]);

/** Lệnh đọc dùng POST vì danh sách gửi lên dài. */
const CHI_DOC = ['POST /api/hang-hoa/don-vi', 'POST /api/phieu/hang', 'POST /api/ban-hang/tra-ma'];
/** Lệnh về chính mật khẩu của mình: không đi qua khóa chống lặp vì phải kiểm lại mật khẩu mỗi lần; làm hai lần kết quả vẫn thế. */
const TU_LAP = /^POST \/api\/(doi-mat-khau|toi\/)/;
/** Mã đặt lại mật khẩu, khóa kết nối không được cất lại để trả lần hai. Gửi lại thì sinh mã mới và mã cũ hết hiệu lực. */
const MA_MOT_LAN = ['POST /api/nguoi-dung/:id/ma-dat-lai', 'POST /api/tien-ve/cau-hinh/khoa'];

const vaoMay = async (app: May['app'], n: number) => {
  const r = await app.request('/api/dang-nhap', { method: 'POST', headers: { 'x-ung-dung': '1' }, body: JSON.stringify({ ten_dang_nhap: 'chu', mat_khau: MK }) }, tuMay(`10.9.${n >> 8}.${n & 255}`)); // biome-ignore format: gọn
  return cookie(r);
};

it('gửi hai lần cùng khóa ở mọi đường ghi: lần hai trả đúng kết quả lần đầu, không thêm gì', async () => {
  const lot: string[] = [];
  let so = 0;
  for (const d of moiDuong(m.app)) {
    if (CONG_KHAI[d] || d.startsWith('GET') || CHI_DOC.includes(d) || TU_LAP.test(d)) continue;
    const l = await chuanBi(b, d);
    const ck = await vaoMay(m.app, so);
    const k = khoa();
    const gui = () =>
      m.app.request(l.url, {
        method: l.method,
        headers: { cookie: ck, 'x-ung-dung': '1', 'x-chi-nhanh': b.cn, 'x-khoa-lap': k, 'content-type': 'application/json' },
        body: l.body === undefined ? undefined : JSON.stringify(l.body),
      });
    const mot = await gui();
    const chuMot = await mot.text();
    const truoc = await dauVan();
    const hai = await gui();
    const doi = khac(truoc, await dauVan());
    so++;
    if (mot.status !== 200) lot.push(`${d}: lần một ${mot.status} ${chuMot}`);
    else if (hai.status !== 200) lot.push(`${d}: lần hai ${hai.status} ${await hai.text()}`);
    else if (MA_MOT_LAN.includes(d)) continue;
    else if (doi.length) lot.push(`${d}: ghi thêm ${doi}`);
    else {
      const bo2 = (s: string) => ({ ...JSON.parse(s), da_co: undefined });
      expect(bo2(await hai.text()), d).toEqual(bo2(chuMot));
    }
  }
  expect(lot).toEqual([]);
  expect(so).toBeGreaterThan(75);
});

it('lần đầu đã vào sổ, người dùng sửa số rồi bấm lại cùng phiếu: không ghi thêm và phải nói là đã ghi (da_co)', async () => {
  const lot: string[] = [];
  const da: string[] = [];
  for (const d of moiDuong(m.app)) {
    if (CONG_KHAI[d] || !d.startsWith('POST') || CHI_DOC.includes(d) || TU_LAP.test(d) || d.includes('zalo')) continue;
    const l = await chuanBi(b, d);
    const goc = l.body as Record<string, any> | undefined;
    if (!goc?.khoa_lap && !goc?.ban?.khoa_lap) continue;
    // Mỗi lần gửi một khóa lệnh riêng, đúng như trình duyệt làm khi thân lệnh khác nhau.
    const gui = async (than: unknown) => (await b.chu.thu(l.method, l.url, than)).body;
    const mot = await gui(goc);
    const truoc = await dauVan();
    const hai = await gui({ ...goc, ghi_chu: 'Đã sửa sau khi rớt mạng', ...(goc.so_tien ? { so_tien: goc.so_tien + 1 } : {}) });
    const doi = khac(truoc, await dauVan());
    da.push(d);
    if (mot.loi || mot.da_co) lot.push(`${d}: lần một ${JSON.stringify(mot)}`);
    else if (hai.da_co !== true || hai.ma !== mot.ma) lot.push(`${d}: lần hai ${JSON.stringify(hai)}`);
    else if (doi.length) lot.push(`${d}: ghi thêm ${doi}`);
  }
  expect(lot).toEqual([]);
  expect(da.length).toBeGreaterThan(15);
});

it('hỏng ở từng câu lệnh của mọi lệnh ghi: không để lại gì, làm lại thì được', async () => {
  let dem = 0;
  let hong = Number.POSITIVE_INFINITY;
  const boc = (t: Tx): Tx => ({
    q: (sql, ts) => {
      if (++dem === hong) return Promise.reject(Object.assign(new Error('đứt giữa chừng'), { code: '57P01' }));
      return t.q(sql, ts);
    },
  });
  const db: Db = { ...m.db, tx: (viec) => m.db.tx((t) => viec(boc(t))) };
  const app = taoApp(db, { cauHinh: CAU_HINH });
  const lot: string[] = [];
  let buoc = 0;
  let so = 0;
  for (const d of moiDuong(m.app)) {
    if (CONG_KHAI[d] || d.startsWith('GET') || CHI_DOC.includes(d)) continue;
    hong = Number.POSITIVE_INFINITY;
    const l = await chuanBi(b, d);
    const ck = await vaoMay(m.app, 1000 + so++);
    const gui = () =>
      app.request(l.url, {
        method: l.method,
        headers: { cookie: ck, 'x-ung-dung': '1', 'x-chi-nhanh': b.cn, 'content-type': 'application/json' },
        body: l.body === undefined ? undefined : JSON.stringify(l.body),
      });
    const truoc = await dauVan();
    for (let i = 1; ; i++) {
      dem = 0;
      hong = i;
      const r = await gui();
      if (dem < i) {
        // Đi hết lệnh mà không chạm chỗ hỏng: đây là lần làm lại, phải thành công.
        if (r.status !== 200) lot.push(`${d}: làm lại ${r.status} ${await r.text()}`);
        break;
      }
      buoc++;
      if (r.status !== 500) lot.push(`${d}: hỏng ở câu ${i} mà trả lời ${r.status}`);
      const doi = khac(truoc, await dauVan());
      if (doi.length) {
        lot.push(`${d}: hỏng ở câu ${i} để lại ${doi}`);
        break;
      }
    }
    if (/doi-mat-khau|phien\/:id/.test(d)) b.chu = await m.vao('chu');
    if (d.includes('ma2')) await m.db.q('update nguoi_dung set ma2_bat = false, ma2_khoa = null');
  }
  expect(lot).toEqual([]);
  expect(so).toBeGreaterThan(80);
  expect(buoc).toBeGreaterThan(500);
});
