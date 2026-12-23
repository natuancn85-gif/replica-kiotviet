// Việc riêng của màn hình bán hàng: tra hàng loạt mã để đưa vào giỏ, và báo khách nợ quá hạn.
import type { Hono } from 'hono';
import { z } from 'zod';
import { BAN_DUOC, COT_DAT, DON_MO, TON } from '../hang.ts';
import { noQuaHan } from '../loc-ho-so.ts';
import { Loi } from '../loi.ts';
import { type Bien, can, co, docThietLap } from '../ngu-canh.ts';
import { body, zId } from './chung.ts';

const zTraMa = z.object({
  ma: z.array(z.string().trim().min(1).max(100)).max(1000, 'Mỗi lần tối đa 1.000 mã').default([]),
  hang: z.array(zId).max(1000).default([]),
  bang_gia_id: zId.nullish(),
});

export function routeQuay(app: Hono<Bien>) {
  // Tra đúng mã hàng hoặc mã vạch, nhiều mã một lần. Hàng không bán được ở quầy vẫn trả về, có cờ ban_duoc để màn hình nói rõ lý do.
  app.post('/api/ban-hang/tra-ma', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const b = await body(c, zTraMa);
    return c.json(
      await x.db.q(
        `select d.id as don_vi_id, h.id as hang_hoa_id, h.nhom_id, h.ma, h.ten, h.loai, h.theo_doi, h.san_xuat, h.bao_hanh, h.thue, h.anh <> '' as co_anh, d.ten as don_vi, d.quy_doi, d.la_goc,
                (select v.ten from don_vi_tinh v where v.hang_hoa_id = h.id and v.la_goc) as don_vi_goc, coalesce(g.gia, d.gia_ban) as gia_ban, d.ma_vach,
                h.thuoc_tinh, h.mau_ghi_chu, h.tich_diem, ${BAN_DUOC} as ban_duoc, ${COT_DAT}, ${TON} as ton, null as lo, true as trung_ma
           from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1
           left join bang_gia_dong g on g.don_vi_id = d.id and g.bang_gia_id = $4::uuid left join ${DON_MO} o on o.hang_hoa_id = h.id
          where h.hoat_dong and d.hoat_dong and (h.id = any($2::uuid[]) or lower(d.ma_vach) = any($3::text[]) or (d.la_goc and lower(h.ma) = any($3::text[])))
          order by h.ten_tim, h.id, d.quy_doi`,
        [x.cn, b.hang, b.ma.map((m) => m.toLowerCase()), b.bang_gia_id ?? null],
      ),
    );
  });

  // Báo ở quầy khi khách có khoản nợ quá số ngày đã đặt. Người không được xem công nợ thì chỉ biết là có, không biết bao nhiêu tiền.
  app.get('/api/ban-hang/no-qua-han/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const id = zId.parse(c.req.param('id'));
    const { no_canh_bao_ngay } = await docThietLap(x.db);
    const r = await noQuaHan(x.db, x, id, no_canh_bao_ngay);
    if (!r) throw new Loi(404, 'Không thấy khách này ở chi nhánh');
    if (!no_canh_bao_ngay || !r.ngay) return c.json({ ngay: 0 });
    return c.json(co(x, 'khach.no') || co(x, 'khach.sua') ? r : { ngay: r.ngay });
  });
}
