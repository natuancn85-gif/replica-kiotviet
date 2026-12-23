// Số liệu hàng cho màn lập phiếu mua và phiếu kho: tồn hai nơi, giá vốn, giá bán, thương hiệu; tra mã từ tệp Excel.
import type { Hono } from 'hono';
import { z } from 'zod';
import { Loi } from '../loi.ts';
import { type Bien, can, co } from '../ngu-canh.ts';
import { body, zId } from './chung.ts';

const QUYEN = ['nhap.tao', 'kho.kiem', 'kho.chuyen', 'kho.xuat_huy', 'kho.san_xuat'] as const;
const zTraCuu = z.object({
  hang: z.array(zId).max(1000).default([]),
  /** Mã hàng hoặc mã vạch. Mã hàng ra đơn vị cơ bản, mã vạch ra đúng đơn vị của mã đó. */
  ma: z.array(z.string().trim().min(1).max(100)).max(1000).default([]),
  chi_nhanh_den_id: zId.nullish(),
});

export function routePhieuHang(app: Hono<Bien>) {
  app.post('/api/phieu/hang', async (c) => {
    const x = c.get('ctx');
    if (!QUYEN.some((q) => co(x, q))) throw new Loi(403, 'Bạn không có quyền lập phiếu nhập hoặc phiếu kho');
    const b = await body(c, zTraCuu);
    // Ai xem được danh sách hàng thì xem được tồn mọi chi nhánh, cùng luật với màn chi tiết hàng hóa.
    if (b.chi_nhanh_den_id) can(x, 'hang.xem', 'Bạn không có quyền xem tồn kho của chi nhánh khác');
    const dong = await x.db.q<{ gia_von?: string; ton_den?: string }>(
      `select d.id as don_vi_id, d.hang_hoa_id, h.ma, h.ten, d.ma_vach, h.loai, h.theo_doi, d.ten as don_vi, d.quy_doi, d.la_goc, d.gia_ban, h.thue, h.thuong_hieu, h.anh <> '' as co_anh, (extract(epoch from h.sua_luc) * 1000)::bigint as anh_ban,
              (select v.ten from don_vi_tinh v where v.hang_hoa_id = h.id and v.la_goc) as don_vi_goc,
              coalesce(k.so_luong, 0) as ton, coalesce(k.gia_von, 0) as gia_von, coalesce(q.so_luong, 0) as ton_den
         from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id
         left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 left join ton_kho q on q.hang_hoa_id = h.id and q.chi_nhanh_id = $4::uuid
        where d.hoat_dong and (h.id = any($2::uuid[]) or (h.hoat_dong and (lower(d.ma_vach) = any($3::text[]) or (d.la_goc and lower(h.ma) = any($3::text[])))))
        order by h.ten_tim, h.id, d.quy_doi`,
      [x.cn, b.hang, b.ma.map((m) => m.toLowerCase()), b.chi_nhanh_den_id ?? null],
    );
    const von = co(x, 'gia_von.xem');
    return c.json(dong.map(({ gia_von, ton_den, ...d }) => ({ ...d, ...(von ? { gia_von } : {}), ...(b.chi_nhanh_den_id ? { ton_den } : {}) })));
  });
}
