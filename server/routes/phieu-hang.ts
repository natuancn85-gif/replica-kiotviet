// Số liệu hàng cho màn lập phiếu mua và phiếu kho: tồn hai nơi, khách đang đặt, giá vốn, giá bán, giá nhập lần trước; tra mã từ tệp Excel.
import type { Hono } from 'hono';
import { z } from 'zod';
import { COT_DAT, DON_MO, giaTrongPhieu, phieuNhapCuoi } from '../hang.ts';
import { Loi } from '../loi.ts';
import { type Bien, can, co } from '../ngu-canh.ts';
import { body, zId } from './chung.ts';

const QUYEN = ['nhap.tao', 'kho.kiem', 'kho.chuyen', 'kho.xuat_huy', 'kho.san_xuat'] as const;
const zTraCuu = z.object({
  hang: z.array(zId).max(1000).default([]),
  /** Mã hàng hoặc mã vạch. Mã hàng ra đơn vị cơ bản, mã vạch ra đúng đơn vị của mã đó. */
  ma: z.array(z.string().trim().min(1).max(100)).max(1000).default([]),
  chi_nhanh_den_id: zId.nullish(),
  /** Nhà cung cấp đang chọn trên phiếu, để tra lần trước nhập của đúng người này bao nhiêu. */
  ncc_id: zId.nullish(),
});
const LAN_NHAP = `json_build_object('phieu_id', c.id, 'ma', c.ma, 'luc', c.thoi_gian, 'ncc', n.ten, 'gia', ${giaTrongPhieu('h.id', 'c.id')})`;
/** Lần nhập gần nhất của mỗi hàng, mã phiếu lấy từ `phieu`. Cần `h` là hàng. */
const lanNhap = (phieu: string) => `(select ${LAN_NHAP} from chung_tu c left join doi_tac n on n.id = c.doi_tac_id where c.id = ${phieu})`;
/** Phiếu nhập gần nhất của nhà cung cấp $5 cho từng hàng. Đi từ phiếu của nhà cung cấp, vì một hàng bán chạy có hàng chục nghìn dòng bán. */
const CUA_NCC = `(select distinct on (y.hang_hoa_id) y.hang_hoa_id, c.id from chung_tu c join chung_tu_dong y on y.chung_tu_id = c.id
   where c.doi_tac_id = $5 and c.loai = 'PN' and c.trang_thai = 'hoan_thanh' and c.chi_nhanh_id = $1 order by y.hang_hoa_id, c.thoi_gian desc, c.ma desc)`;

export function routePhieuHang(app: Hono<Bien>) {
  app.post('/api/phieu/hang', async (c) => {
    const x = c.get('ctx');
    if (!QUYEN.some((q) => co(x, q))) throw new Loi(403, 'Bạn không có quyền lập phiếu nhập hoặc phiếu kho');
    const b = await body(c, zTraCuu);
    // Ai xem được danh sách hàng thì xem được tồn mọi chi nhánh, cùng luật với màn chi tiết hàng hóa.
    if (b.chi_nhanh_den_id) can(x, 'hang.xem', 'Bạn không có quyền xem tồn kho của chi nhánh khác');
    // Giá nhập là giá trên phiếu nhập: ai mở được mọi phiếu nhập hoặc xem được giá vốn thì mới thấy.
    const coGia = co(x, 'nhap.tao') && (co(x, 'chung_tu.xem_het') || co(x, 'gia_von.xem'));
    const ncc = coGia && b.ncc_id;
    const dong = await x.db.q<{ gia_von?: string; ton_den?: string }>(
      `select d.id as don_vi_id, d.hang_hoa_id, h.ma, h.ten, d.ma_vach, h.loai, h.theo_doi, d.ten as don_vi, d.quy_doi, d.la_goc, d.gia_ban, h.thue, h.thuong_hieu, h.anh <> '' as co_anh, (extract(epoch from h.sua_luc) * 1000)::bigint as anh_ban,
              (select v.ten from don_vi_tinh v where v.hang_hoa_id = h.id and v.la_goc) as don_vi_goc,
              coalesce(k.so_luong, 0) as ton, coalesce(k.gia_von, 0) as gia_von, coalesce(q.so_luong, 0) as ton_den, ${COT_DAT}
              ${coGia ? `, ${lanNhap(phieuNhapCuoi('h.id'))} as nhap_cuoi` : ''} ${ncc ? `, ${lanNhap('m.id')} as ncc_cuoi` : ''}
         from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id
         left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 left join ton_kho q on q.hang_hoa_id = h.id and q.chi_nhanh_id = $4::uuid
         left join ${DON_MO} o on o.hang_hoa_id = h.id ${ncc ? `left join ${CUA_NCC} m on m.hang_hoa_id = h.id` : ''}
        where d.hoat_dong and (h.id = any($2::uuid[]) or (h.hoat_dong and (lower(d.ma_vach) = any($3::text[]) or (d.la_goc and lower(h.ma) = any($3::text[])))))
        order by h.ten_tim, h.id, d.quy_doi`,
      [x.cn, b.hang, b.ma.map((m) => m.toLowerCase()), b.chi_nhanh_den_id ?? null, ...(ncc ? [ncc] : [])],
    );
    const von = co(x, 'gia_von.xem');
    return c.json(dong.map(({ gia_von, ton_den, ...d }) => ({ ...d, ...(von ? { gia_von } : {}), ...(b.chi_nhanh_den_id ? { ton_den } : {}) })));
  });
}
