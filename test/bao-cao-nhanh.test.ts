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

it('danh sách phiếu và sổ quỹ không nối thêm bảng chỉ để hiện tên', async () => {
  // Từ khoảng sáu bảng trở lên, máy mất nhiều giờ xếp thứ tự nối hơn cả giờ đọc dữ liệu. Tên thì tra riêng bằng tenNguoi.
  const chu = await m.vao('chu');
  const goc = m.db.q;
  const cau: string[] = [];
  m.db.q = (s, t) => {
    cau.push(s);
    return goc.call(m.db, s, t) as Promise<never[]>;
  };
  try {
    for (const u of ['/api/chung-tu?loai=HD', '/api/chung-tu?loai=CH', '/api/chung-tu-dong?loai=HD', '/api/so-quy']) await chu.get(u);
  } finally {
    m.db.q = goc;
  }
  /** Bỏ các câu con trong ngoặc, chỉ đếm bảng nối ở câu ngoài. */
  const soNoi = (s: string) => {
    let truoc = '';
    let x = s;
    while (x !== truoc) [truoc, x] = [x, x.replace(/\([^()]*\)/g, '')];
    return x.split(' join ').length - 1;
  };
  const ds = cau.filter((s) => /from (chung_tu c|phieu_quy p) (left )?join/.test(s));
  expect(ds.length).toBeGreaterThanOrEqual(8);
  expect(ds.filter((s) => soNoi(s) > 6)).toEqual([]);
});
