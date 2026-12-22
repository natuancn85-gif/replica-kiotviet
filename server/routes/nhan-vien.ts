import type { Hono } from 'hono';
import { z } from 'zod';
import { phanTram } from '../../shared/tinh.ts';
import { zTien } from '../chung-tu.ts';
import type { Tx } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { can, nhatKy, tien, type Bien, type NguCanh } from '../ngu-canh.ts';
import { ghiQuy } from '../so-cai.ts';
import { body, zId } from './chung.ts';

const zThang = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng chưa đúng').transform((s) => `${s}-01`);
const zPt = z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat');
const VN = `at time zone 'Asia/Ho_Chi_Minh'`;

/** Lương tạm tính của mọi người làm ở chi nhánh trong tháng: công, doanh thu, tạm ứng lấy từ sổ. */
const tamTinh = async (t: Tx, x: NguCanh, thang: string) => (await t.q(
  `select n.id, n.ten, n.luong_cong, n.hoa_hong as pt_hoa_hong,
      coalesce((select sum(cong) from cham_cong c where c.nguoi_dung_id = n.id and c.chi_nhanh_id = $1 and c.ngay >= $2::date and c.ngay < $2::date + interval '1 month'), 0) as cong,
      coalesce((select sum(v.doanh_thu) from v_ban_hang v where v.nguoi_ban_id = n.id and v.chi_nhanh_id = $1 and v.luc >= ($2::date)::timestamp ${VN} and v.luc < ($2::date + interval '1 month') ${VN}), 0)::bigint as doanh_thu,
      coalesce((select sum(p.so_tien) from phieu_quy p where not p.da_huy and p.dao_cua_id is null and p.nhan_vien_id = n.id and p.chi_nhanh_id = $1 and p.loai = 'tam_ung' and p.thoi_gian >= ($2::date)::timestamp ${VN} and p.thoi_gian < ($2::date + interval '1 month') ${VN}), 0)::bigint as tam_ung
     from nguoi_dung n where n.hoat_dong and exists (select 1 from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = $1) order by n.ten`, [x.cn, thang]))
  .map((r) => ({ ...r, hoa_hong: r.doanh_thu > 0 ? phanTram(r.doanh_thu, Number(r.pt_hoa_hong)) : 0 }) as Record<string, any>);
const thucNhan = (r: { cong: string | number; luong_cong: number; hoa_hong: number; tam_ung: number }, thuong: number, phat: number) => Math.round(Number(r.cong) * 100 * r.luong_cong) / 100 + r.hoa_hong + thuong - phat - r.tam_ung;

export function routeNhanVien(app: Hono<Bien>) {
  app.use('/api/nhan-vien/*', async (c, next) => {
    can(c.get('ctx'), 'luong.xem');
    await next();
  });
  const canNguoi = async (t: Tx, x: NguCanh, id: string) => {
    const [n] = await t.q('select n.id, n.ten from nguoi_dung n join nguoi_dung_chi_nhanh k on k.nguoi_dung_id = n.id and k.chi_nhanh_id = $2 where n.id = $1', [id, x.cn]);
    if (!n) throw new Loi(404, 'Người này không làm ở chi nhánh này');
    return n;
  };

  app.get('/api/nhan-vien/cham-cong', async (c) => {
    const x = c.get('ctx');
    const thang = zThang.parse(c.req.query('thang'));
    const nguoi = await x.db.q('select n.id, n.ten from nguoi_dung n join nguoi_dung_chi_nhanh k on k.nguoi_dung_id = n.id and k.chi_nhanh_id = $1 where n.hoat_dong order by n.ten', [x.cn]);
    const cong = await x.db.q(`select nguoi_dung_id, ngay::text, cong from cham_cong where chi_nhanh_id = $1 and ngay >= $2::date and ngay < $2::date + interval '1 month'`, [x.cn, thang]);
    return c.json({ nguoi, cong });
  });
  app.put('/api/nhan-vien/cham-cong', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ nguoi_dung_id: zId, ngay: z.iso.date(), cong: z.coerce.number().min(0).max(3) }));
    await x.db.tx(async (t) => {
      const n = await canNguoi(t, x, b.nguoi_dung_id);
      if ((await t.q(`select 1 from bang_luong where nguoi_dung_id = $1 and chi_nhanh_id = $2 and thang = date_trunc('month', $3::date)`, [b.nguoi_dung_id, x.cn, b.ngay])).length) throw vuong(`Lương tháng này của ${n.ten} đã chốt. Bỏ chốt rồi mới sửa công`);
      if (b.cong) await t.q('insert into cham_cong values ($1,$2,$3,$4) on conflict (chi_nhanh_id, nguoi_dung_id, ngay) do update set cong = excluded.cong', [x.cn, b.nguoi_dung_id, b.ngay, b.cong]);
      else await t.q('delete from cham_cong where chi_nhanh_id = $1 and nguoi_dung_id = $2 and ngay = $3', [x.cn, b.nguoi_dung_id, b.ngay]);
      await nhatKy(t, x, 'cham_cong', `Chấm công ${n.ten} ngày ${b.ngay.split('-').reverse().join('/')}: ${b.cong}`);
    });
    return c.json({ ok: true });
  });
  app.put('/api/nhan-vien/:id/muc', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ luong_cong: zTien, hoa_hong: z.coerce.number().min(0).max(100) }));
    const n = await canNguoi(x.db, x, zId.parse(c.req.param('id')));
    await x.db.q('update nguoi_dung set luong_cong = $2, hoa_hong = $3 where id = $1', [n.id, b.luong_cong, b.hoa_hong]);
    await nhatKy(x.db, x, 'luong', `Đặt mức lương ${n.ten}: ${tien(b.luong_cong)} một công, hoa hồng ${b.hoa_hong}%`);
    return c.json({ ok: true });
  });
  app.post('/api/nhan-vien/:id/tam-ung', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ khoa_lap: zId, so_tien: zTien.min(1, 'Chưa nhập số tiền'), phuong_thuc: zPt, ghi_chu: z.string().trim().max(300).default('') }));
    return c.json(await x.db.tx(async (t) => {
      await t.q('select pg_advisory_xact_lock(hashtextextended($1, 0))', [b.khoa_lap]);
      const [cu] = await t.q('select id, ma from phieu_quy where khoa_lap = $1', [b.khoa_lap]);
      if (cu) return cu;
      const n = await canNguoi(t, x, zId.parse(c.req.param('id')));
      if ((await t.q(`select 1 from bang_luong where nguoi_dung_id = $1 and chi_nhanh_id = $2 and thang = date_trunc('month', now() ${VN})::date`, [n.id, x.cn])).length) throw vuong(`Lương tháng này của ${n.ten} đã chốt nên không ứng thêm được`);
      const p = await ghiQuy(t, { khoaLap: b.khoa_lap, chiNhanh: x.cn, chieu: 'chi', soTien: b.so_tien, loai: 'tam_ung', phuongThuc: b.phuong_thuc, dienGiai: b.ghi_chu || `Tạm ứng lương ${n.ten}`, nguoi: n.ten, nhanVien: n.id, hachToan: true, nguoiTao: x.nd.id });
      await nhatKy(t, x, 'luong', `Tạm ứng ${n.ten} ${tien(b.so_tien)}, phiếu ${p.ma}`);
      return p;
    }));
  });

  app.get('/api/nhan-vien/luong', async (c) => {
    const x = c.get('ctx');
    const thang = zThang.parse(c.req.query('thang'));
    const chot = new Map((await x.db.q(`select b.*, n.ten, p.ma as ma_phieu, p.da_huy from bang_luong b join nguoi_dung n on n.id = b.nguoi_dung_id left join phieu_quy p on p.id = b.phieu_id where b.chi_nhanh_id = $1 and b.thang = $2`, [x.cn, thang])).map((r) => [r.nguoi_dung_id as string, r]));
    const tinh = await tamTinh(x.db, x, thang);
    const roi = [...chot.values()].filter((r) => !tinh.some((n) => n.id === r.nguoi_dung_id)).map((r) => ({ id: r.nguoi_dung_id, ten: r.ten }));
    return c.json([...tinh, ...roi].map((n: Record<string, any>) => {
      const k = chot.get(n.id);
      if (!k) return { ...n, thuong: 0, phat: 0, thuc_nhan: thucNhan(n as never, 0, 0), trang_thai: 'tam_tinh' };
      return { ...n, ...k, id: n.id, trang_thai: k.phieu_id && !k.da_huy ? 'da_tra' : 'da_chot' };
    }));
  });
  app.post('/api/nhan-vien/:id/chot-luong', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ thang: zThang, thuong: zTien.default(0), phat: zTien.default(0) }));
    return c.json(await x.db.tx(async (t) => {
      const n = await canNguoi(t, x, zId.parse(c.req.param('id')));
      const r = (await tamTinh(t, x, b.thang)).find((k) => k.id === n.id);
      if (!r) throw new Loi(404, 'Không thấy nhân viên này');
      const nhan = Math.round(thucNhan(r as never, b.thuong, b.phat));
      if (nhan < 0) throw vuong(`Tạm ứng và phạt lớn hơn lương ${tien(-nhan)}. Hãy sửa lại trước khi chốt`);
      const [k] = await t.q(`insert into bang_luong (chi_nhanh_id, nguoi_dung_id, thang, cong, luong_cong, doanh_thu, hoa_hong, thuong, phat, tam_ung, thuc_nhan) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict (chi_nhanh_id, nguoi_dung_id, thang) do nothing returning id`,
        [x.cn, n.id, b.thang, r.cong, r.luong_cong, r.doanh_thu, r.hoa_hong, b.thuong, b.phat, r.tam_ung, nhan]);
      if (!k) throw vuong(`Lương tháng này của ${n.ten} đã chốt rồi`);
      await nhatKy(t, x, 'luong', `Chốt lương ${n.ten} tháng ${b.thang.slice(5, 7)}/${b.thang.slice(0, 4)}: ${tien(nhan)}`);
      return { thuc_nhan: nhan };
    }));
  });
  /** Bỏ chốt khi chưa trả; trả lương sinh phiếu chi. */
  const khoaLuong = async (t: Tx, x: NguCanh, id: string, thang: string) => {
    const [k] = await t.q(`select b.*, n.ten from bang_luong b join nguoi_dung n on n.id = b.nguoi_dung_id where b.chi_nhanh_id = $1 and b.nguoi_dung_id = $2 and b.thang = $3 for update of b`, [x.cn, id, thang]);
    if (!k) throw vuong('Lương tháng này chưa chốt');
    if (k.phieu_id && !(await t.q('select da_huy from phieu_quy where id = $1', [k.phieu_id]))[0]!.da_huy) throw vuong(`Lương tháng này của ${k.ten} đã trả rồi`);
    return k;
  };
  app.post('/api/nhan-vien/:id/bo-chot', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ thang: zThang }));
    await x.db.tx(async (t) => {
      const k = await khoaLuong(t, x, zId.parse(c.req.param('id')), b.thang);
      await t.q('delete from bang_luong where id = $1', [k.id]);
      await nhatKy(t, x, 'luong', `Bỏ chốt lương ${k.ten}`);
    });
    return c.json({ ok: true });
  });
  app.post('/api/nhan-vien/:id/tra-luong', async (c) => {
    const x = c.get('ctx');
    const b = await body(c, z.object({ thang: zThang, phuong_thuc: zPt }));
    return c.json(await x.db.tx(async (t) => {
      const k = await khoaLuong(t, x, zId.parse(c.req.param('id')), b.thang);
      if (!k.thuc_nhan) throw vuong('Không còn tiền lương phải trả');
      const p = await ghiQuy(t, { chiNhanh: x.cn, chieu: 'chi', soTien: k.thuc_nhan, loai: 'luong', phuongThuc: b.phuong_thuc, dienGiai: `Trả lương ${k.ten} tháng ${b.thang.slice(5, 7)}/${b.thang.slice(0, 4)}`, nguoi: k.ten, nhanVien: k.nguoi_dung_id, hachToan: true, nguoiTao: x.nd.id });
      await t.q('update bang_luong set phieu_id = $2 where id = $1', [k.id, p.id]);
      await nhatKy(t, x, 'luong', `Trả lương ${k.ten} ${tien(k.thuc_nhan)}, phiếu ${p.ma}`);
      return p;
    }));
  });
}
