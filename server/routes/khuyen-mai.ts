import { randomInt } from 'node:crypto';
import type { Hono } from 'hono';
import { z } from 'zod';
import { kmDangChay, zTien } from '../chung-tu.ts';
import type { BangDoiTac } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, motLan, nhatKy, tien } from '../ngu-canh.ts';
import { ghiDiem } from '../so-cai.ts';
import { body, Loc, trang, zId } from './chung.ts';

const zKm = z
  .object({
    ten: z.string().trim().min(1, 'Chưa nhập tên chương trình').max(200),
    pham_vi: z.enum(['hoa_don', 'nhom', 'hang']),
    nhom_id: zId.nullish(),
    hang_hoa_id: zId.nullish(),
    tien_tu: zTien.default(0),
    sl_tu: z.coerce.number().min(0).max(1_000_000).default(0),
    kieu: z.enum(['phan_tram', 'tien']),
    muc: z.coerce.number().positive('Mức giảm phải lớn hơn 0').max(1e11),
    tu_ngay: z.iso.date(),
    den_ngay: z.iso.date(),
    chi_nhanh_id: zId.nullish(),
    hoat_dong: z.boolean().default(true),
  })
  .refine((b) => b.den_ngay >= b.tu_ngay, 'Ngày kết thúc phải sau ngày bắt đầu')
  .refine((b) => b.kieu !== 'phan_tram' || b.muc <= 100, 'Giảm nhiều nhất 100%')
  .refine((b) => b.pham_vi !== 'nhom' || b.nhom_id, 'Chưa chọn nhóm hàng')
  .refine((b) => b.pham_vi !== 'hang' || b.hang_hoa_id, 'Chưa chọn hàng');
// Bỏ chữ dễ đọc nhầm: 0 O 1 I L.
const CHU = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const DA_DUNG = `(select count(*)::int from chung_tu u where u.voucher_id = v.id and u.trang_thai <> 'huy')`;
const ma = (dau: string) => dau + Array.from({ length: 8 }, () => CHU[randomInt(CHU.length)]).join('');

export function routeKhuyenMai(app: Hono<Bien>) {
  app.get('/api/khuyen-mai/dang-chay', async (c) => c.json(await kmDangChay(c.get('ctx').db, c.get('ctx').cn)));
  app.get('/api/khuyen-mai', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    return c.json(
      await x.db.q(`select k.*, k.tu_ngay::text, k.den_ngay::text, n.ten as nhom, h.ten as hang, cn.ten as chi_nhanh, (now() at time zone 'Asia/Ho_Chi_Minh')::date > k.den_ngay as het_han, (now() at time zone 'Asia/Ho_Chi_Minh')::date < k.tu_ngay as chua_toi
        from khuyen_mai k left join nhom_hang n on n.id = k.nhom_id left join hang_hoa h on h.id = k.hang_hoa_id left join chi_nhanh cn on cn.id = k.chi_nhanh_id order by k.tao_luc desc limit 500`),
    );
  });
  const luu = async (c: Parameters<typeof body>[0], id: string | null) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(c, zKm);
    const o = {
      ten: b.ten,
      pham_vi: b.pham_vi,
      nhom_id: b.pham_vi === 'nhom' ? b.nhom_id : null,
      hang_hoa_id: b.pham_vi === 'hang' ? b.hang_hoa_id : null,
      tien_tu: b.pham_vi === 'hoa_don' ? b.tien_tu : 0,
      sl_tu: b.pham_vi === 'hoa_don' ? 0 : b.sl_tu,
      kieu: b.kieu,
      muc: b.muc,
      tu_ngay: b.tu_ngay,
      den_ngay: b.den_ngay,
      chi_nhanh_id: b.chi_nhanh_id ?? null,
      hoat_dong: b.hoat_dong,
    };
    const k = Object.keys(o);
    const v = Object.values(o);
    return motLan(x, async (t) => {
      const [r] = id
        ? await t.q(`update khuyen_mai set ${k.map((n, i) => `${n} = $${i + 2}`).join(', ')} where id = $1 returning id`, [id, ...v])
        : await t.q(`insert into khuyen_mai (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, v);
      if (!r) throw new Loi(404, 'Không thấy chương trình này');
      await nhatKy(t, x, 'khuyen_mai', `${id ? 'Sửa' : 'Thêm'} khuyến mại ${b.ten}${b.hoat_dong ? '' : ', đã dừng'}`);
      return r;
    });
  };
  app.post('/api/khuyen-mai', async (c) => c.json(await luu(c, null)));
  app.put('/api/khuyen-mai/:id', async (c) => c.json(await luu(c, zId.parse(c.req.param('id')))));

  app.get('/api/voucher', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const l = new Loc();
    const tt = c.req.query('trang_thai');
    if (c.req.query('q')) l.them('v.ma ilike ? or v.dot ilike ?', `%${c.req.query('q')}%`, `%${c.req.query('q')}%`);
    if (tt === 'con')
      l.them(
        `v.chung_tu_id is null and (v.so_lan = 0 or v.so_lan > ${DA_DUNG}) and v.hoat_dong and v.den_ngay >= (now() at time zone 'Asia/Ho_Chi_Minh')::date`,
      );
    if (tt === 'da_dung') l.them(`v.chung_tu_id is not null or (v.so_lan > 1 and v.so_lan <= ${DA_DUNG})`);
    const tu = `from voucher v left join chung_tu h on h.id = v.chung_tu_id ${l.sql}`;
    const dong = await x.db.q(
      `select v.*, v.den_ngay::text, ${DA_DUNG} as da_dung, h.ma as ma_hoa_don, v.den_ngay < (now() at time zone 'Asia/Ho_Chi_Minh')::date as het_han ${tu} order by v.tao_luc desc, v.ma ${trang(c)}`,
      l.ts,
    );
    return c.json({ dong, tong_so: (await x.db.q(`select count(*)::int as n ${tu}`, l.ts))[0]!.n });
  });
  /** Tra ở quầy: báo lý do nếu không dùng được. */
  app.get('/api/voucher/tra', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const [v] = await x.db.q<{
      ma: string;
      giam: number;
      kieu: string;
      giam_toi_da: number;
      so_lan: number;
      da_dung: number;
      don_tu: number;
      chung_tu_id: string | null;
      hoat_dong: boolean;
      het_han: boolean;
    }>(
      `select v.ma, v.giam, v.kieu, v.giam_toi_da, v.so_lan, ${DA_DUNG} as da_dung, v.don_tu, v.chung_tu_id, v.hoat_dong, den_ngay < (now() at time zone 'Asia/Ho_Chi_Minh')::date as het_han from voucher v where lower(v.ma) = lower($1)`,
      [(c.req.query('ma') ?? '').trim()],
    );
    if (!v?.hoat_dong) throw new Loi(404, 'Không có voucher này');
    if (v.chung_tu_id || (v.so_lan && v.da_dung >= v.so_lan)) throw vuong(v.so_lan === 1 ? 'Voucher này đã dùng rồi' : 'Mã này đã hết lượt dùng');
    if (v.het_han) throw vuong('Voucher này đã hết hạn');
    return c.json({ ma: v.ma, giam: v.giam, kieu: v.kieu, giam_toi_da: v.giam_toi_da, don_tu: v.don_tu });
  });
  app.post('/api/voucher', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(
      c,
      z
        .object({
          dot: z.string().trim().max(100).default(''),
          so_luong: z.number().int().min(1).max(500),
          dau: z
            .string()
            .trim()
            .toUpperCase()
            .regex(/^[A-Z0-9]{0,10}$/, 'Phần đầu mã chỉ gồm chữ không dấu và số')
            .default(''),
          giam: zTien.min(1, 'Chưa nhập số tiền giảm'),
          don_tu: zTien.default(0),
          den_ngay: z.iso.date(),
          kieu: z.enum(['tien', 'phan_tram']).default('tien'),
          giam_toi_da: zTien.default(0),
          so_lan: z.number().int().min(0).max(1_000_000).default(1),
          ma: z
            .string()
            .trim()
            .toUpperCase()
            .regex(/^[A-Z0-9]{0,30}$/, 'Mã chỉ gồm chữ không dấu và số')
            .default(''),
        })
        .refine((v) => v.kieu === 'tien' || v.giam <= 100, 'Giảm nhiều nhất 100%')
        .refine((v) => !v.ma || v.so_luong === 1, 'Tự đặt mã thì chỉ tạo một mã'),
    );
    const ds = b.ma ? [b.ma] : Array.from({ length: b.so_luong }, () => ma(b.dau));
    return c.json(
      await motLan(x, async (t) => {
        await t.q(
          'insert into voucher (ma, dot, giam, don_tu, den_ngay, kieu, giam_toi_da, so_lan) select m, $2, $3, $4, $5, $6, $7, $8 from unnest($1::text[]) m',
          [ds, b.dot, b.giam, b.don_tu, b.den_ngay, b.kieu, b.giam_toi_da, b.so_lan],
        );
        await nhatKy(
          t,
          x,
          'khuyen_mai',
          `Tạo ${b.so_luong} ${b.so_lan === 1 ? 'voucher' : 'coupon'} giảm ${b.kieu === 'tien' ? tien(b.giam) : `${b.giam}%`}`,
        );
        return { ma: ds };
      }),
    );
  });
  app.post('/api/voucher/:id/huy', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    return c.json(
      await motLan(x, async (t) => {
        const [v] = await t.q<{ ma: string }>('update voucher set hoat_dong = false where id = $1 and chung_tu_id is null returning ma', [
          zId.parse(c.req.param('id')),
        ]);
        if (!v) throw vuong('Voucher đã dùng nên không hủy được');
        await nhatKy(t, x, 'khuyen_mai', `Hủy voucher ${v.ma}`);
        return { ok: true };
      }),
    );
  });

  // ---------------------------------------------------------------- điểm
  app.get('/api/doi-tac/:id/so-diem', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const id = zId.parse(c.req.param('id'));
    if (!(await x.db.q(`select 1 from doi_tac where id = $1 and chi_nhanh_id = $2 and loai = 'khach'`, [id, x.cn])).length)
      throw new Loi(404, 'Không thấy khách ở chi nhánh này');
    const tu = `from so_diem s join doi_tac d on d.id = s.doi_tac_id and d.chi_nhanh_id = $2 left join chung_tu c on c.id = s.chung_tu_id where s.doi_tac_id = $1`;
    return c.json({
      dong: await x.db.q(`select s.*, c.ma ${tu} order by s.stt desc ${trang(c)}`, [id, x.cn]),
      tong_so: (await x.db.q(`select count(*)::int as n ${tu}`, [id, x.cn]))[0]!.n,
    });
  });
  app.post('/api/doi-tac/:id/diem', async (c) => {
    const x = c.get('ctx');
    can(x, 'khach.no');
    const b = await body(
      c,
      z.object({
        diem: z.number().int().min(-1e9).max(1e9),
        diem_cu: z.number().int(),
        ghi_chu: z.string().trim().min(1, 'Phải ghi lý do').max(300),
      }),
    );
    return c.json(
      await motLan(x, async (t) => {
        const [d] = await t.q<BangDoiTac>(`select * from doi_tac where id = $1 and loai = 'khach' and chi_nhanh_id = $2 for update`, [
          zId.parse(c.req.param('id')),
          x.cn,
        ]);
        if (!d) throw new Loi(404, 'Không thấy khách ở chi nhánh này');
        if (b.diem > 0) can(x, 'no.dieu_chinh', 'Bạn chỉ được trừ điểm khi khách đổi quà. Cộng điểm cần người quản lý');
        if (d.diem !== b.diem_cu) throw vuong('Điểm vừa thay đổi. Hãy mở lại rồi sửa');
        if (b.diem < 0 && d.diem + b.diem < 0) throw vuong(`Khách chỉ có ${d.diem} điểm`);
        await ghiDiem(t, { khach: d.id, diem: b.diem, ghiChu: b.ghi_chu });
        await nhatKy(t, x, 'diem', `${b.diem < 0 ? 'Trừ' : 'Cộng'} ${Math.abs(b.diem)} điểm của ${d.ma}: ${b.ghi_chu}`);
        return { diem: d.diem + b.diem };
      }),
    );
  });
}
