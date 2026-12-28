// Ca bán hàng: mở ca, kết ca, danh sách ca, ghi tiền thừa thiếu vào sổ quỹ.
import type { Hono } from 'hono';
import { z } from 'zod';
import type { CaBan } from '../../shared/kieu-noi.ts';
import { CA_CHUA_GHI, CA_LECH, CA_MO_LAU, COT_CA, ghiLechCa, PHAI_CO, xemMoiCa } from '../ca.ts';
import { zTien } from '../chung-tu.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, co, motLan, nhatKy, tien } from '../ngu-canh.ts';
import { body, Loc, locNgay, sapXep, trang, zId } from './chung.ts';

const TRANG_THAI = {
  dang_mo: 'a.ket_luc is null',
  da_ket: 'a.ket_luc is not null',
  lech: CA_LECH,
  chua_ghi: CA_CHUA_GHI,
  mo_lau: CA_MO_LAU,
};

export function routeCa(app: Hono<Bien>) {
  app.get('/api/ca', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const [dang] = await x.db.q(
      `select a.*, ${PHAI_CO} as tien_phai_co from ca_lam a where a.chi_nhanh_id = $1 and a.nguoi_dung_id = $2 and a.ket_luc is null`,
      [x.cn, x.nd.id],
    );
    const dong = await x.db.q(
      `select a.*, n.ten as nguoi from ca_lam a join nguoi_dung n on n.id = a.nguoi_dung_id where a.chi_nhanh_id = $1 and a.ket_luc is not null and ($2 or a.nguoi_dung_id = $3) order by a.mo_luc desc limit 200`,
      [x.cn, xemMoiCa(x), x.nd.id],
    );
    return c.json({ dang: dang ?? null, dong });
  });
  /** Ca đang mở tính vào hôm nay, ca đã kết tính theo lúc kết. */
  app.get('/api/ca/danh-sach', async (c) => {
    const x = c.get('ctx');
    if (!xemMoiCa(x) && !co(x, 'ban.tao')) throw new Loi(403, 'Bạn không có quyền xem ca bán hàng');
    const l = new Loc().them('a.chi_nhanh_id = ?', x.cn);
    if (!xemMoiCa(x)) l.them('a.nguoi_dung_id = ?', x.nd.id);
    const tt = z.enum(Object.keys(TRANG_THAI) as (keyof typeof TRANG_THAI)[]).optional();
    const trangThai = tt.parse(c.req.query('trang_thai') || undefined);
    if (trangThai) l.them(TRANG_THAI[trangThai]);
    if (c.req.query('nguoi')) l.them('a.nguoi_dung_id = ?', zId.parse(c.req.query('nguoi')));
    locNgay(l, c, 'coalesce(a.ket_luc, now())');
    const theo = sapXep(
      c,
      { mo_luc: 'a.mo_luc', ket_luc: 'a.ket_luc', lech: 'a.tien_dem - a.tien_phai_co' },
      'a.ket_luc desc nulls first, a.mo_luc desc, a.id',
    );
    const dong = await x.db.q<CaBan>(`select ${COT_CA} from ca_lam a ${l.sql} ${theo} ${trang(c)}`, l.ts);
    const [n] = await x.db.q<{ n: number; lech: number }>(
      `select count(*)::int as n, coalesce(sum(a.tien_dem - a.tien_phai_co), 0)::bigint as lech from ca_lam a ${l.sql}`,
      l.ts,
    );
    return c.json({ dong, tong_so: n!.n, tong: { lech: n!.lech } });
  });
  app.post('/api/ca', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const b = await body(c, z.object({ tien_dau_ca: zTien }));
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('insert into ca_lam (chi_nhanh_id, nguoi_dung_id, tien_dau_ca) values ($1,$2,$3) on conflict do nothing returning id', [
          x.cn,
          x.nd.id,
          b.tien_dau_ca,
        ]);
        if (!r) throw vuong('Bạn đang có ca chưa kết');
        await nhatKy(t, x, 'ca', `Mở ca, tiền đầu ca ${tien(b.tien_dau_ca)}`);
        return r;
      }),
    );
  });
  app.post('/api/ca/ket', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const b = await body(c, z.object({ tien_dem: zTien, ly_do: z.string().trim().max(300).default('') }));
    return c.json(
      await motLan(x, async (t) => {
        // Khóa ca trước rồi mới cộng tiền: phiếu hủy đang ghi dở của người khác phải vào sổ xong đã.
        const [dang] = await t.q<{ id: string }>(
          'select id from ca_lam where chi_nhanh_id = $1 and nguoi_dung_id = $2 and ket_luc is null for update',
          [x.cn, x.nd.id],
        );
        if (!dang) throw vuong('Bạn chưa mở ca');
        const [a] = await t.q<{ phai_co: number }>(`select ${PHAI_CO} as phai_co from ca_lam a where a.id = $1`, [dang.id]);
        const lech = b.tien_dem - a!.phai_co;
        if (lech && !b.ly_do) throw vuong(`Lệch ${tien(lech)}. Hãy ghi lý do rồi kết ca`);
        await t.q('update ca_lam set ket_luc = now(), tien_phai_co = $2, tien_dem = $3, ly_do = $4 where id = $1', [
          dang.id,
          a!.phai_co,
          b.tien_dem,
          b.ly_do,
        ]);
        await nhatKy(t, x, 'ca', `Kết ca, đếm ${tien(b.tien_dem)}${lech ? `, lệch ${tien(lech)}: ${b.ly_do}` : ''}`);
        return { lech };
      }),
    );
  });
  app.post('/api/ca/:id/ghi-lech', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const id = zId.parse(c.req.param('id'));
    return c.json(await motLan(x, (t) => ghiLechCa(t, x, id)));
  });
}
