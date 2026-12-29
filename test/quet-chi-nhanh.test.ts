// 1.35: đứng ở chi nhánh A, gọi mọi đường dẫn bằng mã số của chi nhánh B. Phải bị từ chối và dữ liệu của B không đổi một dòng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONG_KHAI } from '../server/chan.ts';
import { MOI_QUYEN } from '../shared/quyen.ts';
import { dung, type May, type Nguoi } from './giup.ts';
import { type Bo, bo, chuanBi, moiDuong } from './mau-lenh.ts';

let m: May;
let b: Bo;
let n: Record<'quan_ly' | 'chu', Nguoi>;
beforeAll(async () => {
  m = await dung();
  // Người chỉ thuộc chi nhánh A nhưng có mọi quyền, để chỉ còn rào chi nhánh chặn.
  await m.db.q(`update vai_tro set quyen = $1 where ma = 'quan_ly'`, [MOI_QUYEN]);
  b = await bo(m, m.b);
  n = { quan_ly: await m.vao('quanly', m.a), chu: await m.vao('chu', m.a) };
});
afterAll(() => m.don());

/** Danh mục dùng chung cả chuỗi (QĐ-09): sửa ở chi nhánh nào cũng là sửa chung, chỉ chặn bằng quyền. */
const DUNG_CHUNG = /^\S+ \/api\/(hang-hoa|nhom-hang|nhan-hang|bang-gia|khuyen-mai|voucher|hoa-hong|mau-luong(?!\/:id\/ap-lai)|mau-in|tai-khoan-quy|nhom-khach|khoan-phu|loai-thu-chi|nguoi-dung|nguoi(?!-)|vai-tro|chi-nhanh|thiet-lap|tien-ve\/cau-hinh|toi|nhom-ncc|nhom-dieu-kien|doi-mat-khau)\b/; // biome-ignore format: gọn

/** Chủ làm việc ở cả hai chi nhánh, nên hai việc này được chọn chi nhánh ngay trên màn hình. Người chỉ thuộc A thì không. */
const CHU_DUOC = ['POST /api/nhan-vien', 'GET /api/lo/:id/lich-su'];
const boQua = (vai: string, d: string) => vai === 'chu' && CHU_DUOC.includes(d);

/** Mọi dòng thuộc chi nhánh B, tìm bảng và khóa ngoại thẳng từ cơ sở dữ liệu. */
async function anh() {
  const cot = await m.db.q<{ b: string }>(
    `select c.table_name as b from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema = 'public' and c.column_name = 'chi_nhanh_id' and t.table_type = 'BASE TABLE' order by 1`,
  );
  const con = await m.db.q<{ b: string; cot: string; cha: string }>(
    `select k.conrelid::regclass::text as b, a.attname as cot, k.confrelid::regclass::text as cha from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
     where k.contype = 'f' and k.confrelid::regclass::text in ('chung_tu','doi_tac','nhan_vien') order by 1, 2`,
  );
  const ra: Record<string, string> = {};
  for (const { b: bang } of cot) {
    if (['nhat_ky', 'nguoi_dung_chi_nhanh'].includes(bang)) continue;
    ra[bang] = (
      await m.db.q<{ s: string }>(`select coalesce(string_agg(x::text, E'\\n' order by x::text), '') as s from ${bang} x where chi_nhanh_id = $1`, [
        m.b,
      ])
    )[0]!.s;
  }
  for (const { b: bang, cot: c, cha } of con)
    if (bang !== 'nhat_ky')
      ra[`${bang}.${c}`] = (
        await m.db.q<{ s: string }>(`select coalesce(string_agg(x::text, E'\\n' order by x::text), '') as s from ${bang} x where ${c} in (select id from ${cha} where chi_nhanh_id = $1)`, [m.b]) // biome-ignore format: gọn
      )[0]!.s;
  return ra;
}

describe.each(['quan_ly', 'chu'] as const)('người có mọi quyền (%s) đứng ở A', (vai) => {
  it('lệnh ghi bằng mã số của B: bị từ chối, dữ liệu của B giữ nguyên', async () => {
    const lot: string[] = [];
    let so = 0;
    for (const d of moiDuong(m.app)) {
      if (CONG_KHAI[d] || d.startsWith('GET') || DUNG_CHUNG.test(d) || boQua(vai, d)) continue;
      const l = await chuanBi(b, d);
      const truoc = await anh();
      const r = await n[vai].thu(l.method, l.url, l.body);
      const sau = await anh();
      so++;
      const doi = Object.keys(sau).filter((k) => sau[k] !== truoc[k]);
      if (doi.length) lot.push(`${d}: đổi ${doi}`);
      if (d.includes(':id') && r.status === 200) lot.push(`${d}: không bị từ chối`);
    }
    expect(lot).toEqual([]);
    expect(so).toBeGreaterThan(45);
  });

  it('đường xem: không trả về một mã số nào của B', async () => {
    const lot: string[] = [];
    for (const d of moiDuong(m.app)) {
      if (CONG_KHAI[d] || !d.startsWith('GET') || boQua(vai, d)) continue;
      const l = await chuanBi(b, d);
      const r = await n[vai].thu('GET', l.url);
      if (r.status === 500) lot.push(`${d}: 500`);
      const chu = JSON.stringify(r.body);
      const cua = await m.db.q<{ id: string }>(`select id from chung_tu where chi_nhanh_id = $1 union all select id from doi_tac where chi_nhanh_id = $1 union all select id from nhan_vien where chi_nhanh_id = $1 union all select id from phieu_quy where chi_nhanh_id = $1`, [m.b]); // biome-ignore format: gọn
      const co = cua.filter((x) => chu.includes(x.id));
      if (co.length) lot.push(`${d}: lộ ${co.length} mã`);
      if (/:id/.test(d) && !DUNG_CHUNG.test(d) && r.status === 200 && (r.body?.dong?.length ?? 1)) lot.push(`${d}: không bị từ chối`);
    }
    expect(lot).toEqual([]);
  });
});

it('tự khai mình đang ở B: mọi đường dẫn đều 403', async () => {
  const gia = await m.vao('quanly', m.b);
  const lot: string[] = [];
  for (const d of moiDuong(m.app)) {
    if (CONG_KHAI[d] || /\/api\/(toi|doi-mat-khau|dang-xuat)\b/.test(d)) continue;
    const l = await chuanBi(b, d);
    const r = await gia.thu(l.method, l.url, l.body);
    if (r.status !== 403) lot.push(`${d}: ${r.status}`);
  }
  expect(lot).toEqual([]);
});
