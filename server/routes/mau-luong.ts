// Mẫu lương: mức lương đặt sẵn để chép vào hồ sơ nhân viên. Sửa mẫu không tự đổi lương của ai.
import type { Hono } from 'hono';
import { z } from 'zod';
import type { MauLuong } from '../../shared/kieu.ts';
import { chu } from '../ho-so.ts';
import { Loi } from '../loi.ts';
import { type Bien, can, motLan, nhatKy } from '../ngu-canh.ts';
import { ghiMuc, kiemBangHh, MUC_NV, O_CN, taMuc, zMuc } from '../nhan-su.ts';
import { body, type C, zId } from './chung.ts';

const zMau = z.object({ ten: chu(100).min(1, 'Chưa nhập tên mẫu lương'), ghi_chu: chu(300).default(''), muc: zMuc });

export function routeMauLuong(app: Hono<Bien>) {
  app.get('/api/mau-luong', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    return c.json(
      await x.db.q<MauLuong>(
        `select m.id, m.ten, m.muc, m.ghi_chu, b.ten as bang_hoa_hong, d.so_nguoi, d.so_lech, d.so_noi_khac from mau_luong m
           left join bang_hoa_hong b on b.id = (m.muc ->> 'bang_hoa_hong_id')::uuid
           cross join lateral (select count(*) filter (where o)::int as so_nguoi, count(*) filter (where o and muc is distinct from m.muc)::int as so_lech, count(*) filter (where not o)::int as so_noi_khac
             from (select ${O_CN} as o, ${MUC_NV} as muc from nhan_vien n where n.mau_luong_id = m.id and n.hoat_dong) v) d
          order by m.ten`,
        [x.cn],
      ),
    );
  });
  const luu = async (c: C, id: string | null) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(c, zMau);
    return motLan(x, async (t) => {
      await kiemBangHh(t, b.muc.bang_hoa_hong_id);
      const v = [b.ten, JSON.stringify(b.muc), b.ghi_chu];
      const [r] = id
        ? await t.q('update mau_luong set ten = $2, muc = $3::jsonb, ghi_chu = $4 where id = $1 returning id', [id, ...v])
        : await t.q('insert into mau_luong (ten, muc, ghi_chu) values ($1, $2::jsonb, $3) returning id', v);
      if (!r) throw new Loi(404, 'Không thấy mẫu lương');
      await nhatKy(t, x, 'luong', `${id ? 'Sửa' : 'Thêm'} mẫu lương ${b.ten}: ${taMuc(b.muc)}`);
      return r;
    });
  };
  app.post('/api/mau-luong', async (c) => c.json(await luu(c, null)));
  app.put('/api/mau-luong/:id', async (c) => c.json(await luu(c, zId.parse(c.req.param('id')))));
  app.delete('/api/mau-luong/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const id = zId.parse(c.req.param('id'));
    await motLan(x, async (t) => {
      const [r] = await t.q('delete from mau_luong where id = $1 returning ten', [id]);
      if (!r) throw new Loi(404, 'Không thấy mẫu lương');
      await nhatKy(t, x, 'luong', `Xóa mẫu lương ${r.ten}`);
    });
    return c.json({ ok: true });
  });
  /** Chép lại mẫu cho mọi người đang làm ở chi nhánh này theo mẫu. Bảng lương đã chốt là dòng riêng nên không đổi. */
  app.post('/api/mau-luong/:id/ap-lai', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const id = zId.parse(c.req.param('id'));
    return c.json(
      await motLan(x, async (t) => {
        const [m] = await t.q<{ ten: string; muc: unknown }>('select ten, muc from mau_luong where id = $1 for share', [id]);
        if (!m) throw new Loi(404, 'Không thấy mẫu lương');
        const muc = zMuc.parse(m.muc);
        await kiemBangHh(t, muc.bang_hoa_hong_id);
        const nv = await t.q<{ id: string; ten: string }>(
          `select n.id, n.ten from nhan_vien n where ${O_CN} and n.mau_luong_id = $2 and n.hoat_dong and ${MUC_NV} is distinct from $3::jsonb order by n.id for update of n`,
          [x.cn, id, JSON.stringify(muc)],
        );
        if (!nv.length) throw new Loi(400, 'Không có ai ở chi nhánh này đang khác mẫu');
        await ghiMuc(
          t,
          nv.map((n) => n.id),
          muc,
        );
        await nhatKy(t, x, 'luong', `Áp lại mẫu lương ${m.ten} cho ${nv.map((n) => n.ten).join(', ')}: ${taMuc(muc)}`);
        return { doi: nv.map((n) => n.ten) };
      }),
    );
  });
}
