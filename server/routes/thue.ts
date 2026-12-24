// Thuế GTGT đầu ra: bảng kê theo thuế suất, số hóa đơn điện tử, danh sách phải lập hóa đơn điều chỉnh.
import type { Hono } from 'hono';
import { z } from 'zod';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, motLan, nhatKy } from '../ngu-canh.ts';
import { body, Loc, locNgay, zId } from './chung.ts';

/** Bảng kê từng hóa đơn hiện và xuất tối đa chừng này dòng. Quá thì phải nói ra, không để người nộp thuế tưởng là đã đủ. */
const TRAN = 20_000;
/** Đọc dư một dòng để biết còn nữa hay không. */
const DOC_DU = TRAN + 1;

export function routeThue(app: Hono<Bien>) {
  /** Mỗi dòng: một chứng từ, một thuế suất. Hủy thì trừ lại ở ngày hủy, giống báo cáo bán hàng nên tổng luôn khớp doanh thu. */
  app.get('/api/thue/bang-ke', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const l = new Loc().them('v.chi_nhanh_id = ?', x.cn);
    z.iso.date().parse(c.req.query('tu'));
    z.iso.date().parse(c.req.query('den'));
    locNgay(l, c, 'v.luc');
    const TIEN = 'sum(v.doanh_thu)::bigint as tong, sum(v.tien_thue)::bigint as thue, (sum(v.doanh_thu) - sum(v.tien_thue))::bigint as chua_thue';
    const dong = await x.db.q(
      `select c.id, c.ma, c.loai, c.trang_thai, v.luc, v.luc = c.huy_luc as la_huy, v.thue as thue_suat, d.ten as khach, d.ma_so_thue, e.ky_hieu, e.so, e.ngay::text as ngay_hd, ${TIEN}
         from v_ban_hang v join chung_tu c on c.id = v.chung_tu_id left join doi_tac d on d.id = c.doi_tac_id left join hoa_don_dien_tu e on e.chung_tu_id = c.id
         ${l.sql} group by c.id, v.luc, v.thue, d.id, e.chung_tu_id order by v.luc, c.ma, v.thue limit ${DOC_DU}`,
      l.ts,
    );
    const theo = await x.db.q(`select v.thue as thue_suat, ${TIEN} from v_ban_hang v ${l.sql} group by 1 order by 1`, l.ts);
    const [t] = await x.db.q(
      `select coalesce(sum(v.doanh_thu), 0)::bigint as tong, coalesce(sum(v.tien_thue), 0)::bigint as thue, coalesce(sum(v.doanh_thu) - sum(v.tien_thue), 0)::bigint as chua_thue from v_ban_hang v ${l.sql}`,
      l.ts,
    );
    return c.json({ dong: dong.slice(0, TRAN), con_nua: dong.length > TRAN, theo_thue_suat: theo, tong: t });
  });

  /** Hóa đơn điện tử đã phát hành mà sau đó khách trả hàng hoặc hóa đơn bị hủy: phải lập hóa đơn điều chỉnh, ghi kèm số hóa đơn gốc.
   * Phiếu trả đã lập hóa đơn điều chỉnh rồi lại bị hủy cũng vậy: hóa đơn điều chỉnh đó đang trừ thuế của một lần trả không còn nữa. */
  app.get('/api/thue/dieu-chinh', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    return c.json(
      await x.db.q(
        `select t.id, t.ma, t.loai, t.trang_thai, case when t.trang_thai = 'huy' then t.huy_luc else t.thoi_gian end as thoi_gian, h.ma as ma_goc, e.ky_hieu as ky_hieu_goc, e.so as so_goc, e.ngay::text as ngay_goc, d.ten as khach, t.tien_hang as tong, t.tien_thue as thue, m.ky_hieu, m.so, m.ngay::text as ngay_hd
          from chung_tu t join chung_tu h on h.id = case when t.loai = 'TH' then t.goc_id else t.id end join hoa_don_dien_tu e on e.chung_tu_id = h.id left join hoa_don_dien_tu m on m.chung_tu_id = t.id and t.loai = 'TH' left join doi_tac d on d.id = t.doi_tac_id
         where t.chi_nhanh_id = $1 and ((t.loai = 'TH' and (t.trang_thai = 'hoan_thanh' or m.so is not null)) or (t.loai = 'HD' and t.trang_thai = 'huy')) order by 5 desc limit 1000`,
        [x.cn],
      ),
    );
  });

  /** Ghi số hóa đơn đã phát hành trên phần mềm của nhà cung cấp hóa đơn điện tử. */
  app.put('/api/thue/hoa-don/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thue.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(
      c,
      z.object({
        ky_hieu: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[0-9A-Z/]{6,12}$/, 'Ký hiệu hóa đơn gồm 6 đến 12 chữ và số, ví dụ 1C26TAA'),
        so: z
          .string()
          .trim()
          .regex(/^\d{1,8}$/, 'Số hóa đơn gồm 1 đến 8 chữ số'),
        ngay: z.iso.date(),
      }),
    );
    await motLan(x, async (t) => {
      const [ct] = await t.q<{ ma: string; loai: string; trang_thai: string; chi_nhanh_id: string }>(
        'select ma, loai, trang_thai, chi_nhanh_id from chung_tu where id = $1 for update',
        [id],
      );
      if (!ct || ct.chi_nhanh_id !== x.cn || !['HD', 'TH'].includes(ct.loai)) throw new Loi(404, 'Không thấy hóa đơn ở chi nhánh này');
      if (ct.trang_thai !== 'hoan_thanh') throw vuong('Hóa đơn đã hủy nên không ghi số hóa đơn điện tử được');
      const [cu] = await t.q('select ky_hieu, so from hoa_don_dien_tu where chung_tu_id = $1', [id]);
      const [trung] = await t.q(
        'select c.ma from hoa_don_dien_tu e join chung_tu c on c.id = e.chung_tu_id where e.ky_hieu = $1 and e.so = $2 and e.chung_tu_id <> $3',
        [b.ky_hieu, b.so, id],
      );
      if (trung) throw vuong(`Số hóa đơn này đã ghi cho ${trung.ma}`);
      await t.q(
        'insert into hoa_don_dien_tu (chung_tu_id, ky_hieu, so, ngay, nguoi_tao_id) values ($1,$2,$3,$4,$5) on conflict (chung_tu_id) do update set ky_hieu = excluded.ky_hieu, so = excluded.so, ngay = excluded.ngay, nguoi_tao_id = excluded.nguoi_tao_id, tao_luc = now()',
        [id, b.ky_hieu, b.so, b.ngay, x.nd.id],
      );
      await nhatKy(
        t,
        x,
        'thue',
        `${cu ? `Sửa số hóa đơn điện tử của ${ct.ma} từ ${cu.ky_hieu} số ${cu.so} thành` : `Ghi hóa đơn điện tử cho ${ct.ma}:`} ${b.ky_hieu} số ${b.so}`,
        id,
      );
    });
    return c.json({ ok: true });
  });
}
