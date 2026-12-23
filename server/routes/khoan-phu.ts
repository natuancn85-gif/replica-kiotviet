// Danh mục khoản thu khác lúc bán và chi phí nhập hàng. Phiếu chép tên và số tiền lúc lập, nên sửa danh mục không đổi phiếu cũ.
import type { Hono } from 'hono';
import { z } from 'zod';
import { Loi } from '../loi.ts';
import { type Bien, can, motLan, nhatKy } from '../ngu-canh.ts';
import { body, Loc, zId } from './chung.ts';

const zLoai = z.enum(['thu_khac', 'chi_phi_ncc', 'chi_phi_khac']);
const TEN_LOAI = { thu_khac: 'khoản thu khác', chi_phi_ncc: 'chi phí trả nhà cung cấp', chi_phi_khac: 'chi phí nhập khác' };
const zKhoan = z
  .object({
    loai: zLoai,
    ma: z.string().trim().max(30).default(''),
    ten: z.string().trim().min(1, 'Chưa nhập tên khoản').max(100),
    kieu: z.enum(['tien', 'phan_tram']).default('tien'),
    muc: z.number().min(0).max(1_000_000_000_000).multipleOf(0.01, 'Mức chỉ được tối đa 2 số lẻ').default(0),
    tu_dong: z.boolean().default(false),
    hoat_dong: z.boolean().default(true),
  })
  .refine((k) => k.kieu !== 'phan_tram' || k.muc <= 100, 'Phần trăm không được quá 100')
  .refine((k) => k.kieu !== 'tien' || Number.isInteger(k.muc), 'Số tiền phải là số nguyên');
const COT = ['loai', 'ma', 'ten', 'kieu', 'muc', 'tu_dong', 'hoat_dong'] as const;

export function routeKhoanPhu(app: Hono<Bien>) {
  app.get('/api/khoan-phu', async (c) => {
    const l = new Loc();
    if (c.req.query('loai')) l.them('loai = ?', zLoai.parse(c.req.query('loai')));
    if (c.req.query('dang_dung')) l.them('hoat_dong');
    return c.json(await c.get('ctx').db.q(`select id, ${COT.join(', ')} from khoan_phu ${l.sql} order by loai, ten`, l.ts));
  });
  app.post('/api/khoan-phu', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zKhoan);
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q<{ id: string }>(
          `insert into khoan_phu (${COT.join(', ')}) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
          COT.map((k) => b[k]),
        );
        await nhatKy(t, x, 'thiet_lap', `Thêm ${TEN_LOAI[b.loai]} ${b.ten}`);
        return r!;
      }),
    );
  });
  app.put('/api/khoan-phu/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, zKhoan);
    await motLan(x, async (t) => {
      const [cu] = await t.q<{ ten: string }>('select ten from khoan_phu where id = $1 for update', [id]);
      if (!cu) throw new Loi(404, 'Không thấy khoản này');
      await t.q(`update khoan_phu set ${COT.map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1`, [id, ...COT.map((k) => b[k])]);
      await nhatKy(t, x, 'thiet_lap', `Sửa ${TEN_LOAI[b.loai]} ${cu.ten}${cu.ten === b.ten ? '' : ` thành ${b.ten}`}`);
    });
    return c.json({ ok: true });
  });
  app.delete('/api/khoan-phu/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const id = zId.parse(c.req.param('id'));
    await motLan(x, async (t) => {
      const [r] = await t.q<{ ten: string }>('delete from khoan_phu where id = $1 returning ten', [id]);
      if (!r) throw new Loi(404, 'Không thấy khoản này');
      await nhatKy(t, x, 'thiet_lap', `Xóa khoản ${r.ten}`);
    });
    return c.json({ ok: true });
  });
}
