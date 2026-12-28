import type { Hono } from 'hono';
import { z } from 'zod';
import { HAN_CHO, huyVoucher, maNgau, phatHanhDot, suaDot, taoDot, themMa, zDau, zDotMoi, zDotSua, zPhatHanh, zThemMa } from '../dot-voucher.ts';
import {
  CAU_TANG_HET,
  COT_VOUCHER,
  LAN_DUNG,
  nhomCua,
  phieuVoucher,
  tangHetHieuLuc,
  VOUCHER_CON,
  VOUCHER_HET_LUOT,
  type VoucherDung,
  vuongDot,
} from '../khuyen-mai-ban.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, motLan, nhatKy, tien } from '../ngu-canh.ts';
import { zTien } from '../phieu-chung.ts';
import { body, type C, Loc, locNgay, sapXep, trang, zId } from './chung.ts';

const NAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;
const TINH_TRANG: Record<string, string> = {
  con: VOUCHER_CON,
  da_dung: VOUCHER_HET_LUOT,
  chua_phat: `v.dot_id is not null and v.phat_hanh_luc is null and ${VOUCHER_CON}`,
  da_phat: `v.phat_hanh_luc is not null and ${VOUCHER_CON}`,
  het_han: `v.den_ngay < ${NAY} and v.chung_tu_id is null`,
  da_huy: 'not v.hoat_dong and v.chung_tu_id is null',
};

/** Danh sách mã. Khách và hóa đơn của chi nhánh khác chỉ cho biết là đã phát hành, đã dùng, không cho biết là ai. */
async function danhSach(c: C) {
  const x = c.get('ctx');
  can(x, 'khuyen_mai.sua');
  const l = new Loc();
  l.them('?::uuid is not null', x.cn); // luôn là tham số $1
  const q = (c.req.query('q') ?? '').trim();
  if (q) l.them('v.ma ilike ? or v.dot ilike ? or o.ma ilike ?', ...Array(3).fill(`%${q.replace(/[\\%_]/g, '\\$&')}%`));
  const tt = c.req.query('trang_thai') ?? '';
  if (Object.hasOwn(TINH_TRANG, tt)) l.them(TINH_TRANG[tt]!);
  if (c.req.query('dot')) l.them('v.dot_id = ?', zId.parse(c.req.query('dot')));
  if (c.req.query('khach')) l.them('v.khach_id = ? and k.chi_nhanh_id = $1', zId.parse(c.req.query('khach')));
  locNgay(l, c, 'v.phat_hanh_luc');
  const tu = `from voucher v left join dot_voucher o on o.id = v.dot_id left join chung_tu h on h.id = v.chung_tu_id left join doi_tac k on k.id = v.khach_id left join chung_tu g on g.id = v.tang_cho_id left join nguoi_dung u on u.id = o.nguoi_tao_id ${l.sql}`;
  const sx = sapXep(
    c,
    {
      ma: 'v.ma',
      giam: 'v.giam',
      don_tu: 'v.don_tu',
      den_ngay: 'v.den_ngay',
      tu_ngay: 'v.tu_ngay',
      phat_hanh_luc: 'v.phat_hanh_luc',
      gia_ban: 'v.gia_ban',
    },
    'v.tao_luc desc, v.ma',
  );
  const dong = await x.db.q(
    `select v.id, v.ma, v.dot, v.dot_id, v.kieu, v.giam, v.giam_toi_da, v.don_tu, v.so_lan, v.hoat_dong, v.tao_luc, v.tu_ngay::text, nullif(v.den_ngay::text, '${HAN_CHO}') as den_ngay, v.phat_hanh_luc, v.gia_ban, ${LAN_DUNG} as da_dung,
        o.ma as ma_dot, coalesce(o.hieu_luc_ngay, 0) as hieu_luc_ngay, coalesce(o.ghi_chu, '') as ghi_chu, case when o.id is null then null else o.hoat_dong end as dot_chay, u.ten as nguoi_tao,
        v.chung_tu_id is not null as da_het, case when h.chi_nhanh_id = $1 then h.id end as chung_tu_id, case when h.chi_nhanh_id = $1 then h.ma end as ma_hoa_don, h.thoi_gian as dung_luc,
        case when k.chi_nhanh_id = $1 then k.ten end as nguoi_mua, case when k.chi_nhanh_id = $1 then k.ma end as nguoi_mua_ma, v.khach_id is not null as co_khach,
        case when g.chi_nhanh_id = $1 then g.ma end as tang_kem, case when g.chi_nhanh_id = $1 then g.id end as tang_cho_id,
        (select json_build_object('id', p.id, 'ma', p.ma) from phieu_quy p where p.id = v.phieu_id and p.chi_nhanh_id = $1) as phieu_ban,
        exists (select 1 from chung_tu r where r.goc_id = g.id and r.loai = 'TH' and r.trang_thai <> 'huy') as kem_da_tra,
        v.phieu_id is not null as da_ban, v.den_ngay < ${NAY} as het_han
      ${tu} ${sx} ${trang(c)}`,
    l.ts,
  );
  const [s] = await x.db.q<{ tong_so: number; gia_ban: number }>(
    `select count(*)::int as tong_so, coalesce(sum(v.gia_ban) filter (where v.hoat_dong), 0)::bigint as gia_ban ${tu}`,
    l.ts,
  );
  return c.json({ dong, tong_so: s!.tong_so, tong: { gia_ban: s!.gia_ban } });
}

/** Danh sách đợt, kèm số mã đã tạo, đã phát hành, đã dùng và còn lại. */
async function danhSachDot(c: C) {
  const x = c.get('ctx');
  can(x, 'khuyen_mai.sua');
  const l = new Loc();
  const q = (c.req.query('q') ?? '').trim();
  if (q) l.them('o.ma ilike ? or o.ten ilike ?', ...Array(2).fill(`%${q.replace(/[\\%_]/g, '\\$&')}%`));
  const tt = c.req.query('trang_thai');
  if (tt === 'chay') l.them(`o.hoat_dong and coalesce(o.den_ngay >= ${NAY}, true)`);
  if (tt === 'ngung') l.them('not o.hoat_dong');
  if (tt === 'het_han') l.them(`o.den_ngay < ${NAY}`);
  const dem = (dk: string) => `(select count(*)::int from voucher v where v.dot_id = o.id${dk})`;
  const dong = await x.db.q(
    `select o.*, o.tu_ngay::text, o.den_ngay::text, u.ten as nguoi_tao, coalesce(o.den_ngay < ${NAY}, false) as het_han,
        ${dem('')} as so_luong, ${dem(' and (v.phat_hanh_luc is not null or v.chung_tu_id is not null)')} as da_phat, ${dem(' and v.chung_tu_id is not null')} as da_dung,
        ${dem(` and v.hoat_dong and v.chung_tu_id is null and v.phat_hanh_luc is null and v.den_ngay >= ${NAY}`)} as con_lai,
        (select coalesce(json_agg(json_build_object('id', h.id, 'ma', h.ma, 'ten', h.ten) order by h.ten), '[]') from hang_hoa h where h.id = any(o.hang_ids)) as hang,
        (select coalesce(json_agg(json_build_object('id', n.id, 'ten', n.ten) order by n.ten), '[]') from nhom_hang n where n.id = any(o.nhom_ids)) as nhom
      from dot_voucher o left join nguoi_dung u on u.id = o.nguoi_tao_id ${l.sql}
      ${sapXep(c, { ma: 'o.ma', ten: 'o.ten', giam: 'o.giam', tu_ngay: 'o.tu_ngay', den_ngay: 'o.den_ngay' }, 'o.tao_luc desc, o.id')} ${trang(c)}`,
    l.ts,
  );
  return c.json({ dong, tong_so: (await x.db.q(`select count(*)::int as n from dot_voucher o ${l.sql}`, l.ts))[0]!.n });
}

export function routeVoucher(app: Hono<Bien>) {
  app.get('/api/voucher', danhSach);
  app.get('/api/voucher/dot', danhSachDot);
  /** Tra ở quầy: báo lý do nếu không dùng được. */
  app.get('/api/voucher/tra', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const [v] = await x.db.q<VoucherDung & { da_dung: number }>(
      `select ${COT_VOUCHER}, ${LAN_DUNG} as da_dung from voucher v left join dot_voucher o on o.id = v.dot_id where lower(v.ma) = lower($1)`,
      [(c.req.query('ma') ?? '').trim()],
    );
    if (!v?.hoat_dong) throw new Loi(404, 'Không có voucher này');
    if (v.chung_tu_id || (v.so_lan && v.da_dung >= v.so_lan)) throw vuong(v.so_lan === 1 ? 'Voucher này đã dùng rồi' : 'Mã này đã hết lượt dùng');
    if (v.het_han) throw vuong('Voucher này đã hết hạn');
    const khach = c.req.query('khach');
    const [k] = khach
      ? await x.db.q<{ nhom: string; nhom_phu: string[] }>(
          `select nhom, nhom_phu from doi_tac where id = $1 and loai = 'khach' and chi_nhanh_id = $2`,
          [zId.parse(khach), x.cn],
        )
      : [];
    const cau = vuongDot(v, x.cn, nhomCua(k));
    if (cau) throw vuong(cau);
    if (await tangHetHieuLuc(x.db, v)) throw vuong(CAU_TANG_HET(v.ma));
    return c.json(await phieuVoucher(x.db, v));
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
          dau: zDau,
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
    const ds = b.ma ? [b.ma] : maNgau(b.dau, b.so_luong);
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
  app.post('/api/voucher/dot', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(c, zDotMoi);
    return c.json(await motLan(x, (t) => taoDot(t, x, b)));
  });
  app.put('/api/voucher/dot/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(c, zDotSua);
    return c.json(await motLan(x, (t) => suaDot(t, x, zId.parse(c.req.param('id')), b)));
  });
  app.post('/api/voucher/dot/:id/them-ma', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(c, zThemMa);
    return c.json(await motLan(x, (t) => themMa(t, x, zId.parse(c.req.param('id')), b)));
  });
  app.post('/api/voucher/phat-hanh', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(c, zPhatHanh);
    return c.json(await motLan(x, (t) => phatHanhDot(t, x, b)));
  });
  app.post('/api/voucher/:id/huy', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    return c.json(await motLan(x, (t) => huyVoucher(t, x, zId.parse(c.req.param('id')))));
  });
}
