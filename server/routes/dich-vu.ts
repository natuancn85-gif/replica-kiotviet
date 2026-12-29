import type { Hono } from 'hono';
import { z } from 'zod';
import type { PhieuDichVu } from '../../shared/kieu.ts';
import { boDau } from '../../shared/tinh.ts';
import { CON_NO, COT_DV, canDichVu, muaDichVu, TU_DV, zDichVu } from '../dich-vu.ts';
import { type Bien, co } from '../ngu-canh.ts';
import { cheNguoi } from '../thu-chi.ts';
import { body, type C, Loc, locDuMa, locNgay, sapXep, trang, tuTim, zId } from './chung.ts';

const zLoc = z.object({
  trang_thai: z.enum(['hoan_thanh', 'huy']).optional(),
  loai_chi: zId.optional(),
  doi_tuong: z.enum(['ncc', 'khac']).optional(),
  nguoi_id: zId.optional(),
  con_no: z.enum(['1', '0']).optional(),
});

function loc(c: C) {
  const x = c.get('ctx');
  const b = zLoc.parse(Object.fromEntries(Object.entries(c.req.query()).filter(([, v]) => v !== '')));
  const l = new Loc().them(`c.loai = 'DV' and c.chi_nhanh_id = ?`, x.cn);
  if (!co(x, 'chung_tu.xem_het')) l.them('c.nguoi_tao_id = ?', x.nd.id);
  const q = boDau(c.req.query('q') ?? '').trim();
  const duMa = locDuMa(l, q, 'DV');
  if (!duMa) locNgay(l, c, 'c.thoi_gian');
  if (b.trang_thai) l.them('c.trang_thai = ?', b.trang_thai);
  if (b.loai_chi) l.them('c.loai_thu_chi_id = ?', b.loai_chi);
  if (b.doi_tuong) l.them(`c.doi_tac_id is ${b.doi_tuong === 'ncc' ? 'not null' : 'null'}`);
  if (b.nguoi_id) l.them('c.doi_tac_id = ? or c.nguoi_nop_id = ?', b.nguoi_id, b.nguoi_id);
  if (b.con_no) l.them(`${CON_NO} ${b.con_no === '1' ? '> 0' : '= 0'}`);
  if (q && !duMa) l.them(`bo_dau(concat_ws(' ', c.ma, c.so_ngoai, c.nguoi_nhan, d.ten, d.ma, w.ma, c.ghi_chu)) like all (?::text[])`, tuTim(q));
  return l;
}

export function routeDichVu(app: Hono<Bien>) {
  app.get('/api/dich-vu', async (c) => {
    const x = c.get('ctx');
    canDichVu(x);
    const l = loc(c);
    const sx = sapXep(
      c,
      { ma: 'c.ma', thoi_gian: 'c.thoi_gian', tong: 'c.tong', da_tra: 'c.da_tra', con_no: CON_NO, loai_chi: 'l.ten' },
      'c.thoi_gian desc, c.ma desc',
    );
    const dong = await x.db.q<PhieuDichVu>(`select ${COT_DV} ${l.sql} ${sx} ${trang(c)}`, l.ts);
    // Dòng tổng bỏ qua phiếu đã hủy, như các danh sách chứng từ khác.
    const [s] = await x.db.q<{ tong_so: number; tong: number; da_tra: number; con_no: number }>(
      `select count(*)::int as tong_so, coalesce(sum(c.tong) filter (where c.trang_thai <> 'huy'),0)::bigint as tong, coalesce(sum(c.da_tra) filter (where c.trang_thai <> 'huy'),0)::bigint as da_tra,
        coalesce(sum(${CON_NO}),0)::bigint as con_no ${TU_DV} ${l.sql}`,
      l.ts,
    );
    const { tong_so, ...tong } = s!;
    return c.json({ dong: dong.map((r) => cheNguoi(x, r, r.doi_tuong)), tong_so, tong });
  });
  app.post('/api/dich-vu', async (c) => {
    const x = c.get('ctx');
    canDichVu(x);
    return c.json(await muaDichVu(x, await body(c, zDichVu)));
  });
}
