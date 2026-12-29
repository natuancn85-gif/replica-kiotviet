// Mỗi đường nối giữa hai bảng phải xem được trên màn hình từ cả hai đầu, hoặc ghi rõ vì sao không cần. Danh sách: replica/lien-ket.csv.
// Thêm bảng, thêm cột trỏ sang bảng khác mà quên nối thì bài này đỏ và nói rõ đường nào còn thiếu.
import { existsSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { docCsv } from '../e2e/mo-man.ts';
import { dung, type May } from './giup.ts';

/**
 * `xuoi`: chỗ đứng ở dòng này mở được thứ nó trỏ tới. `nguoc`: chỗ đứng ở thứ đó thấy các dòng trỏ vào nó.
 * Mỗi chỗ ghi `tệp:khúc mã`. Tệp không có thư mục thì nằm ở web/src/trang. `ghi_chu`: lý do khi một đầu để trống.
 */
interface DuongNoi {
  duong_noi: string;
  toi: string;
  khi_xoa: string;
  xuoi: string;
  nguoc: string;
  ghi_chu: string;
}
const DS = docCsv<DuongNoi>('lien-ket.csv');
/** Việc cơ sở dữ liệu làm khi dòng được trỏ tới bị xóa. */
const LUAT: Record<string, string> = { r: 'giữ lại', a: 'giữ lại', c: 'xóa theo', n: 'bỏ trống' };
const coKhoa = (d: DuongNoi) => Object.values(LUAT).includes(d.khi_xoa);

let m: May;
beforeAll(async () => {
  m = await dung();
});
afterAll(() => m.don());

it('mọi khóa ngoại đều có trong danh sách, đúng nơi trỏ tới, đúng việc xảy ra khi xóa', async () => {
  const that = await m.db.q<{ ten: string; toi: string; luat: string }>(
    `select c.conrelid::regclass || '.' || (select string_agg(a.attname, '+' order by k.o) from unnest(c.conkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n) as ten,
        c.confrelid::regclass::text as toi, c.confdeltype::text as luat from pg_constraint c where c.contype = 'f'`,
  );
  expect(DS.filter(coKhoa).map((d) => `${d.duong_noi} tới ${d.toi}, ${d.khi_xoa}`).sort()).toEqual(that.map((k) => `${k.ten} tới ${k.toi}, ${LUAT[k.luat]}`).sort()); // biome-ignore format: gọn
});

it('mọi cột giữ mã hoặc danh sách mà cơ sở dữ liệu không tự canh đều đã khai', async () => {
  const cot = await m.db.q<{ ten: string; kieu: string; khoa: boolean }>(
    `select c.table_name || '.' || c.column_name as ten, c.udt_name as kieu,
        exists (select 1 from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any(k.conkey)
          where k.contype = 'f' and k.conrelid = c.table_name::regclass and a.attname = c.column_name) as khoa
       from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
      where c.table_schema = 'public' and t.table_type = 'BASE TABLE'`,
  );
  const khai = new Set(DS.filter((d) => !coKhoa(d)).map((d) => d.duong_noi));
  const canKhai = cot.filter((c) => !c.khoa && !c.ten.endsWith('.id') && ['uuid', '_uuid', '_text', 'json', 'jsonb'].includes(c.kieu));
  expect(canKhai.map((c) => c.ten).filter((t) => !khai.has(t))).toEqual([]);
  // Cột đã bỏ khỏi cơ sở dữ liệu, hoặc đã có khóa ngoại, thì cũng phải sửa danh sách.
  const that = new Set(cot.filter((c) => !c.khoa).map((c) => c.ten));
  expect([...khai].filter((t) => !that.has(t))).toEqual([]);
  expect(DS.length).toBe(new Set(DS.map((d) => d.duong_noi)).size);
});

it('đầu nào không xem được trên màn hình thì có lý do', () => {
  expect(DS.filter((d) => (!d.xuoi || !d.nguoc) && d.ghi_chu.length < 10).map((d) => d.duong_noi)).toEqual([]);
});

it('chỗ xem đã ghi trong danh sách vẫn còn trong mã', () => {
  const tep = new Map<string, string>();
  const doc = (t: string) => {
    const p = t.includes('/') ? t : `web/src/trang/${t}`;
    if (!tep.has(p)) tep.set(p, existsSync(p) ? readFileSync(p, 'utf8') : '');
    return tep.get(p)!;
  };
  const mat = DS.flatMap((d) =>
    [d.xuoi, d.nguoc, coKhoa(d) ? '' : d.khi_xoa].filter(Boolean).flatMap((o) => {
      const i = o.indexOf(':');
      const khuc = o.slice(i + 1);
      // Khúc quá ngắn thì chỗ nào cũng có, coi như chưa ghi.
      return khuc.length >= 5 && doc(o.slice(0, i)).includes(khuc) ? [] : [`${d.duong_noi}: không còn "${khuc}" trong ${o.slice(0, i)}`];
    }),
  );
  expect(mat).toEqual([]);
});
