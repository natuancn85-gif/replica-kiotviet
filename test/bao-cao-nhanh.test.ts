// Báo cáo và đối soát không đọc cả sổ khi chỉ cần một chi nhánh, một kỳ (migration 0018).
import { afterAll, beforeAll, expect, it } from 'vitest';
import { dung, type May } from './giup.ts';

let m: May;
beforeAll(async () => {
  m = await dung();
});
afterAll(() => m.don());

const keHoach = async (sql: string, ts: unknown[] = []) =>
  (await m.db.q<Record<string, string>>(`explain ${sql}`, ts)).map((d) => Object.values(d)[0]).join('\n');

it('báo cáo bán hàng lọc chi nhánh và ngày ngay từ lúc đọc hóa đơn', async () => {
  const k = await keHoach(`select sum(doanh_thu) from v_ban_hang where chi_nhanh_id = $1 and luc >= now() - interval '1 day'`, [m.a]);
  expect(k).not.toContain('CTE su_kien');
  expect(k).toContain('thoi_gian >=');
  expect(k).toContain('huy_luc >=');
});

it('sổ nợ có chỉ mục theo phiếu thu nợ, trả nợ', async () => {
  const d = await m.db.q<{ indexdef: string }>(`select indexdef from pg_indexes where tablename = 'so_no'`);
  expect(d.some((x) => x.indexdef.includes('(phieu_id)'))).toBe(true);
});
