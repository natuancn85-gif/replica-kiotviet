// Thuế GTGT: bảng kê bán ra và mua vào theo thuế suất, số hóa đơn điện tử, danh sách phải lập hóa đơn điều chỉnh.
import type { Hono } from 'hono';
import { z } from 'zod';
import { canGiaNhap, dauNgay, hetNgay, tienDichVu, tienSua, trongKy } from '../bao-cao.ts';
import { CHUA_DIEU_CHINH, PHAI_DIEU_CHINH, TU_DIEU_CHINH } from '../canh-bao.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, motLan, nhatKy } from '../ngu-canh.ts';
import { body, docKy, Loc, locKy, locNgay, zId } from './chung.ts';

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
    const { tu, den } = docKy(c);
    locNgay(l, c, 'v.luc');
    const TIEN = 'sum(v.doanh_thu)::bigint as tong, sum(v.tien_thue)::bigint as thue, (sum(v.doanh_thu) - sum(v.tien_thue))::bigint as chua_thue';
    const dong = await x.db.q(
      `select c.id, c.ma, c.loai, c.trang_thai, v.luc, v.luc = c.huy_luc as la_huy, v.thue as thue_suat, d.ten as khach, d.ma as khach_ma, d.ma_so_thue, e.ky_hieu, e.so, e.ngay::text as ngay_hd, e.huy_ky_hieu, e.huy_so, ${TIEN}
         from v_ban_hang v join chung_tu c on c.id = v.chung_tu_id left join doi_tac d on d.id = c.doi_tac_id left join hoa_don_dien_tu e on e.chung_tu_id = c.id
         ${l.sql} group by c.id, v.luc, v.thue, d.id, e.chung_tu_id order by v.luc, c.ma, v.thue limit ${DOC_DU}`,
      l.ts,
    );
    const theo = await x.db.q(`select v.thue as thue_suat, ${TIEN} from v_ban_hang v ${l.sql} group by 1 order by 1`, l.ts);
    const [t] = await x.db.q(
      `select coalesce(sum(v.doanh_thu), 0)::bigint as tong, coalesce(sum(v.tien_thue), 0)::bigint as thue, coalesce(sum(v.doanh_thu) - sum(v.tien_thue), 0)::bigint as chua_thue from v_ban_hang v ${l.sql}`,
      l.ts,
    );
    return c.json({
      dong: dong.slice(0, TRAN),
      con_nua: dong.length > TRAN,
      theo_thue_suat: theo,
      tong: t,
      // Phiếu sửa không ghi thuế suất nên không có dòng nào ở trên. Phải nói ra, không để người nộp thuế tưởng là đã đủ.
      ngoai: await tienSua(x.db, x.cn, tu, den),
    });
  });

  /**
   * Thuế đầu vào: hàng có ghi thuế suất trên phiếu nhập, trừ hàng đã trả nhà cung cấp. Mỗi dòng: một phiếu, một thuế suất.
   * Kỳ tính như báo cáo nhập hàng: phiếu bị hủy thì trừ lại ở ngày hủy, phiếu tạm bị bỏ chưa vào kho nên không tính.
   */
  app.get('/api/thue/mua-vao', async (c) => {
    const x = c.get('ctx');
    canGiaNhap(x);
    const { tu, den } = docKy(c);
    const [TU, DEN] = [dauNgay(2), hetNgay(3)];
    const l = locKy(x.cn, tu, den)
      .them(`c.chi_nhanh_id = $1 and c.loai in ('PN','TN') and c.trang_thai in ('hoan_thanh','huy') and ${trongKy(TU, DEN)}`)
      .them(`v.luc >= ${TU} and v.luc < ${DEN} and y.thue <> ''`)
      .them(`(c.trang_thai <> 'huy' or exists (select 1 from the_kho k where k.chung_tu_id = c.id))`);
    const TU_MUA = `from chung_tu c join chung_tu_dong y on y.chung_tu_id = c.id
      cross join lateral (values (c.thoi_gian, false, 1), (c.huy_luc, true, -1)) as v(luc, la_huy, lan)`;
    const dau = `v.lan * case c.loai when 'PN' then 1 else -1 end`;
    const TIEN = `sum(${dau} * (y.thanh_tien - y.giam_phan_bo))::bigint as tong, sum(${dau} * y.tien_thue)::bigint as thue,
      sum(${dau} * (y.thanh_tien - y.giam_phan_bo - y.tien_thue))::bigint as chua_thue`;
    const dong = await x.db.q(
      `select c.id, c.ma, c.loai, v.luc, v.la_huy, y.thue as thue_suat, c.so_ngoai, d.ten as ncc, d.ma as ncc_ma, d.ma_so_thue, ${TIEN}
         ${TU_MUA} left join doi_tac d on d.id = c.doi_tac_id ${l.sql}
        group by c.id, v.luc, v.la_huy, y.thue, d.id order by v.luc, c.ma, y.thue limit ${DOC_DU}`,
      l.ts,
    );
    const theo = await x.db.q<{ thue_suat: string; tong: number; thue: number; chua_thue: number }>(
      `select y.thue as thue_suat, ${TIEN} ${TU_MUA} ${l.sql} group by 1 order by 1`,
      l.ts,
    );
    const cong = (k: 'tong' | 'thue' | 'chua_thue') => theo.reduce((a, r) => a + r[k], 0);
    return c.json({
      dong: dong.slice(0, TRAN),
      con_nua: dong.length > TRAN,
      theo_thue_suat: theo,
      tong: { tong: cong('tong'), thue: cong('thue'), chua_thue: cong('chua_thue') },
      // Phiếu mua dịch vụ cũng không ghi thuế suất.
      ngoai: await tienDichVu(x.db, x.cn, tu, den),
    });
  });

  /** Hóa đơn điện tử phải điều chỉnh hoặc thay thế, kèm số hóa đơn gốc. `chua=1`: chỉ những dòng chưa có số, bằng đúng con số nhắc ở Tổng quan. */
  app.get('/api/thue/dieu-chinh', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const l = new Loc().them('t.chi_nhanh_id = ?', x.cn).them(PHAI_DIEU_CHINH);
    if (c.req.query('chua') === '1') l.them(CHUA_DIEU_CHINH);
    return c.json(
      await x.db.q(
        `select t.id, t.ma, t.loai, t.trang_thai, case when t.trang_thai = 'huy' then t.huy_luc else t.thoi_gian end as thoi_gian, h.id as goc_id, h.ma as ma_goc, d.ma as khach_ma, d.ten as khach,
            e.ky_hieu as ky_hieu_goc, e.so as so_goc, e.ngay::text as ngay_goc, t.tien_hang as tong, t.tien_thue as thue, m.ky_hieu, m.so, m.ngay::text as ngay_hd,
            coalesce(m.huy_ky_hieu, case when t.loai = 'HD' then e.huy_ky_hieu end) as huy_ky_hieu, coalesce(m.huy_so, case when t.loai = 'HD' then e.huy_so end) as huy_so,
            coalesce(m.huy_ngay, case when t.loai = 'HD' then e.huy_ngay end)::text as huy_ngay,
            case when y.id is not null then json_build_object('id', y.id, 'ma', y.ma, 'trang_thai', y.trang_thai, 'ky_hieu', y.ky_hieu, 'so', y.so, 'ngay_hd', y.ngay) end as thay, ${CHUA_DIEU_CHINH} as chua
          ${TU_DIEU_CHINH} left join doi_tac d on d.id = t.doi_tac_id ${l.sql} order by 5 desc limit 1000`,
        l.ts,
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
        /** Số của hóa đơn điều chỉnh lập sau khi phiếu bị hủy. Màn hình phải nói rõ, để người đang sửa số của phiếu vừa bị máy khác hủy không ghi nhầm vào đây. */
        sau_huy: z.boolean().default(false),
      }),
    );
    await motLan(x, async (t) => {
      const [ct] = await t.q<{ ma: string; loai: string; trang_thai: string; chi_nhanh_id: string }>(
        'select ma, loai, trang_thai, chi_nhanh_id from chung_tu where id = $1 for update',
        [id],
      );
      if (!ct || ct.chi_nhanh_id !== x.cn || !['HD', 'TH'].includes(ct.loai)) throw new Loi(404, 'Không thấy hóa đơn ở chi nhánh này');
      const [cu] = await t.q<{ ky_hieu: string; so: string; huy_ky_hieu: string | null; huy_so: string | null }>(
        'select ky_hieu, so, huy_ky_hieu, huy_so from hoa_don_dien_tu where chung_tu_id = $1',
        [id],
      );
      const huy = b.sau_huy;
      if (!huy && ct.trang_thai !== 'hoan_thanh') throw vuong('Hóa đơn đã hủy nên không ghi số hóa đơn điện tử được');
      if (huy && (!cu || ct.trang_thai !== 'huy')) throw vuong(`${ct.ma} chưa hủy, hoặc chưa có số hóa đơn điện tử nên không phải điều chỉnh`);
      // Số ghi cho phiếu và số ghi sau khi hủy nằm ở hai cột, nên khóa theo số để hai máy không cùng ghi một số vào hai nơi.
      await t.q('select pg_advisory_xact_lock(hashtextextended($1, 5))', [`${b.ky_hieu} ${b.so}`]);
      const [trung] = await t.q(
        `select c.ma from hoa_don_dien_tu e join chung_tu c on c.id = e.chung_tu_id
          where (e.ky_hieu = $1 and e.so = $2 and (e.chung_tu_id <> $3 or $4)) or (e.huy_ky_hieu = $1 and e.huy_so = $2 and (e.chung_tu_id <> $3 or not $4))`,
        [b.ky_hieu, b.so, id, huy],
      );
      if (trung) throw vuong(`Số hóa đơn này đã ghi cho ${trung.ma}`);
      const [ten, kyHieuCu, soCu] = huy ? ['hóa đơn điều chỉnh sau khi hủy', cu?.huy_ky_hieu, cu?.huy_so] : ['hóa đơn điện tử', cu?.ky_hieu, cu?.so];
      if (huy)
        await t.q('update hoa_don_dien_tu set huy_ky_hieu = $2, huy_so = $3, huy_ngay = $4 where chung_tu_id = $1', [id, b.ky_hieu, b.so, b.ngay]);
      else
        await t.q(
          'insert into hoa_don_dien_tu (chung_tu_id, ky_hieu, so, ngay, nguoi_tao_id) values ($1,$2,$3,$4,$5) on conflict (chung_tu_id) do update set ky_hieu = excluded.ky_hieu, so = excluded.so, ngay = excluded.ngay, nguoi_tao_id = excluded.nguoi_tao_id, tao_luc = now()',
          [id, b.ky_hieu, b.so, b.ngay, x.nd.id],
        );
      await nhatKy(
        t,
        x,
        'thue',
        `${soCu ? `Sửa số ${ten} của ${ct.ma} từ ${kyHieuCu} số ${soCu} thành` : `Ghi ${ten} cho ${ct.ma}:`} ${b.ky_hieu} số ${b.so}`,
        id,
      );
    });
    return c.json({ ok: true });
  });
}
