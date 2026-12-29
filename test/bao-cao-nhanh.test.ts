// Báo cáo và đối soát không đọc cả sổ khi chỉ cần một chi nhánh, một kỳ (migration 0018), hay chỉ cần vài dòng (migration 0025).
import { afterAll, beforeAll, expect, it } from 'vitest';
import { dung, khoa, type May, taoHang, tm } from './giup.ts';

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

it('bảo hành và phiếu có hàng theo lô tìm trong sổ lô bằng chỉ mục, không đọc hết sổ cho từng dòng', async () => {
  const chu = await m.vao('chu');
  const h = await taoHang(chu, 'Máy bơm có số', { gia_ban: 90_000, theo_doi: 'serial', bao_hanh: 12 });
  await chu.post('/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000, lo: [{ so_lo: 'BOM-1', so_luong: 1 }] }], da_tra: 1000, cho_quy_am: true }); // biome-ignore format: gọn
  const [lo] = await chu.get(`/api/hang-hoa/${h.id}/lo`);
  const hd = await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 90_000, lo: [{ id: lo.id, so_luong: 1 }] }], thanh_toan: tm(90_000) }); // biome-ignore format: gọn
  const goc = m.db.q;
  const cau: [string, unknown[]][] = [];
  m.db.q = (s, t) => {
    if (s.includes('the_lo')) cau.push([s, [...(t ?? [])]]);
    return goc.call(m.db, s, t) as Promise<never[]>;
  };
  try {
    expect((await chu.get('/api/bao-hanh')).dong[0]).toMatchObject({ ma: hd.ma, serial: 'BOM-1' });
    expect((await chu.get(`/api/chung-tu/${hd.id}`)).dong[0].lo_con).toMatchObject([{ so_lo: 'BOM-1', so_luong: 1 }]);
  } finally {
    m.db.q = goc;
  }
  expect(cau.length).toBeGreaterThanOrEqual(2);
  for (const [s, ts] of cau) {
    // Bảng ở máy thử có vài dòng nên đọc hết lúc nào cũng rẻ hơn. Cấm đọc hết thì mới thấy câu viết có dùng được chỉ mục hay không.
    const k = await m.db.tx(async (t) => {
      await t.q('set local enable_seqscan = off');
      return (await t.q<Record<string, string>>(`explain ${s}`, ts)).map((d) => Object.values(d)[0]).join('\n');
    });
    expect(k, s).toContain('Index Cond: (dong_id = ANY');
    expect(k, s).toContain('Index Cond: (dong_goc_id =');
  }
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
