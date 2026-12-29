import type { Hono } from 'hono';
import { z } from 'zod';
import { HINH_THUC } from '../../shared/khuyen-mai.ts';
import { zTien } from '../chung-tu.ts';
import { coDu } from '../dang-dung.ts';
import type { BangDoiTac, Tx } from '../db.ts';
import { maMoi } from '../dot-voucher.ts';
import { giamTuTinh, khachDuoc, kmCuaHoaDon, kmDangChay } from '../khuyen-mai-ban.ts';
import { Loi, sai, vuong } from '../loi.ts';
import { type Bien, can, motLan, nhatKy } from '../ngu-canh.ts';
import { le3 } from '../phieu-chung.ts';
import { ghiDiem } from '../so-cai.ts';
import { body, Loc, sapXep, trang, zId } from './chung.ts';

const NAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;
const TINH_TRANG: Record<string, string> = {
  chay: `k.hoat_dong and ${NAY} between k.tu_ngay and k.den_ngay`,
  chua_toi: `k.hoat_dong and k.tu_ngay > ${NAY}`,
  het_han: `k.hoat_dong and k.den_ngay < ${NAY}`,
  dung: 'not k.hoat_dong',
};

const zMuc = z.coerce.number().min(0, 'Mức giảm phải lớn hơn 0').max(1e11);
const zBac = z.object({
  tien_tu: zTien.default(0),
  sl_tu: z.coerce.number().min(0).max(1_000_000).default(0),
  kieu: z.enum(['phan_tram', 'tien']).default('phan_tram'),
  muc: zMuc.default(0),
  qua: z.array(zId).max(50, 'Mỗi mức chọn nhiều nhất 50 món').default([]),
  so_luong: z.coerce.number().positive('Số lượng phải lớn hơn 0').max(10_000).refine(le3, 'Số lượng tối đa 3 số lẻ').default(1),
  lap: z.boolean().default(false),
  dot_id: zId.nullish(),
});
const zGio = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ phải ghi như 08:30')
  .nullish();
const zSo = (tu: number, den: number) =>
  z
    .array(z.number().int().min(tu).max(den))
    .max(den - tu + 1)
    .default([]);
const zKm = z
  .object({
    ma: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_.-]{0,30}$/, 'Mã chỉ gồm chữ không dấu, số và dấu gạch')
      .default(''),
    ten: z.string().trim().min(1, 'Chưa nhập tên chương trình').max(200),
    pham_vi: z.enum(['hoa_don', 'nhom', 'hang']),
    nhom_id: zId.nullish(),
    hang_hoa_id: zId.nullish(),
    tien_tu: zTien.default(0),
    sl_tu: z.coerce.number().min(0).max(1_000_000).default(0),
    kieu: z.enum(['phan_tram', 'tien']).default('phan_tram'),
    muc: zMuc.default(0),
    tu_ngay: z.iso.date(),
    den_ngay: z.iso.date(),
    chi_nhanh_id: zId.nullish(),
    hoat_dong: z.boolean().default(true),
    hinh_thuc: z.enum(['giam', 'tang_hang', 'giam_hang', 'tang_voucher']).default('giam'),
    bac: z.array(zBac).max(10, 'Nhiều nhất 10 mức').default([]),
    kem_tien_tu: zTien.default(0),
    thang: zSo(1, 12),
    ngay: zSo(1, 31),
    thu: zSo(0, 6),
    gio_tu: zGio,
    gio_den: zGio,
    sinh_nhat: z.enum(['', 'ngay', 'tuan', 'thang']).default(''),
    so_lan_khach: z.number().int().min(0).max(1000).default(0),
    nhom_khach: z.array(z.string().trim().min(1).max(100)).max(100).default([]),
    nguoi_ban_ids: z.array(zId).max(200).default([]),
    ghi_chu: z.string().trim().max(500).default(''),
  })
  .refine((b) => b.den_ngay >= b.tu_ngay, 'Ngày kết thúc phải sau ngày bắt đầu')
  .refine((b) => b.kieu !== 'phan_tram' || b.muc <= 100, 'Giảm nhiều nhất 100%')
  .refine((b) => b.pham_vi !== 'nhom' || b.nhom_id, 'Chưa chọn nhóm hàng')
  .refine((b) => b.pham_vi !== 'hang' || b.hang_hoa_id, 'Chưa chọn hàng')
  .refine((b) => !!b.gio_tu === !!b.gio_den, 'Khung giờ phải có cả giờ bắt đầu và giờ kết thúc')
  .refine((b) => b.hinh_thuc === 'giam' || b.bac.length, 'Chưa nhập điều kiện và phần được hưởng')
  .refine((b) => b.hinh_thuc !== 'giam' || b.bac.length || b.muc > 0, 'Mức giảm phải lớn hơn 0');
type Km = z.infer<typeof zKm>;

type Muc = Km['bac'][number];
/** Mức này còn thiếu hay sai gì với hình thức đang chọn; trống là đúng. `nguong` là số tiền hoặc số lượng phải đạt. */
function saiMuc(hinhThuc: Km['hinh_thuc'], m: Muc, nguong: number, truoc: number | undefined): string {
  if (truoc !== undefined && nguong <= truoc) return 'điều kiện phải cao hơn mức trước';
  if (hinhThuc === 'tang_voucher') return m.dot_id ? '' : 'chưa chọn đợt voucher để tặng';
  if (hinhThuc !== 'tang_hang') {
    if (!m.muc) return 'chưa nhập mức giảm';
    if (m.kieu === 'phan_tram' && m.muc > 100) return 'giảm nhiều nhất 100%';
    if (hinhThuc === 'giam') return '';
  }
  if (!m.qua.length) return `chưa chọn hàng được ${hinhThuc === 'tang_hang' ? 'tặng' : 'giảm'}`;
  return m.lap && !nguong ? 'muốn tính theo từng lần đủ điều kiện thì điều kiện phải lớn hơn 0' : '';
}
/** Giữ đúng các ô có nghĩa với hình thức đang chọn, và bắt các mức phải tăng dần. */
function chuanBac(b: Km) {
  const hd = b.pham_vi === 'hoa_don';
  const giam = b.hinh_thuc === 'giam' || b.hinh_thuc === 'giam_hang';
  const mon = b.hinh_thuc === 'tang_hang' || b.hinh_thuc === 'giam_hang';
  const nguong = b.bac.map((m) => (hd ? m.tien_tu : m.sl_tu));
  return b.bac.map((m, i) => {
    const cau = saiMuc(b.hinh_thuc, m, nguong[i]!, nguong[i - 1]);
    if (cau) throw sai(b.bac.length > 1 ? `Mức ${i + 1}: ${cau}` : cau[0]!.toUpperCase() + cau.slice(1));
    return {
      tien_tu: hd ? m.tien_tu : 0,
      sl_tu: hd ? 0 : m.sl_tu,
      ...(giam ? { kieu: m.kieu, muc: m.muc } : {}),
      ...(mon ? { qua: [...new Set(m.qua)], so_luong: m.so_luong, lap: m.lap } : {}),
      ...(b.hinh_thuc === 'tang_voucher' ? { dot_id: m.dot_id! } : {}),
    };
  });
}

/** Tên các món được tặng, được giảm và tên đợt voucher của chương trình `k`, để màn hình khỏi phải hỏi lại từng món. */
const COT_MON = `(select coalesce(json_agg(json_build_object('don_vi_id', d.id, 'hang_hoa_id', h.id, 'ma', h.ma, 'ten', h.ten, 'don_vi', d.ten, 'con_ban', h.hoat_dong and d.hoat_dong) order by h.ten), '[]') from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id
    where d.id in (select x::uuid from jsonb_array_elements(k.bac) m, jsonb_array_elements_text(coalesce(m->'qua', '[]')) x)) as mon,
  (select coalesce(json_agg(json_build_object('id', o.id, 'ma', o.ma, 'ten', o.ten)), '[]') from dot_voucher o where o.id in (select (m->>'dot_id')::uuid from jsonb_array_elements(k.bac) m)) as dot`;

async function kiemThamChieu(t: Tx, b: Km) {
  await coDu(
    t,
    'don_vi_tinh',
    'id',
    b.bac.flatMap((m) => (b.hinh_thuc === 'tang_hang' || b.hinh_thuc === 'giam_hang' ? m.qua : [])),
    'Có hàng tặng, hàng giảm không còn trong danh mục',
  );
  await coDu(
    t,
    'dot_voucher',
    'id',
    b.bac.flatMap((m) => (b.hinh_thuc === 'tang_voucher' && m.dot_id ? [m.dot_id] : [])),
    'Không thấy đợt voucher đã chọn',
  );
  await coDu(t, 'nhom_khach', 'ten', b.nhom_khach, 'Có nhóm khách không còn trong danh sách');
  await coDu(t, 'nguoi_dung', 'id', b.nguoi_ban_ids, 'Có người bán không còn trong danh sách');
}

export function routeKhuyenMai(app: Hono<Bien>) {
  app.get('/api/khuyen-mai/dang-chay', async (c) => {
    const x = c.get('ctx');
    const ds = await kmDangChay(x.db, x.cn);
    if (!ds.some((k) => k.bac.length)) return c.json(ds);
    const ten = await x.db.q<{ id: string }>(`select k.id, ${COT_MON} from khuyen_mai k where k.id = any($1::uuid[])`, [ds.map((k) => k.id)]);
    return c.json(ds.map((k) => ({ ...k, ...ten.find((r) => r.id === k.id) })));
  });
  /** Khách đang chọn ở quầy được hưởng chương trình nào trong số chỉ dành cho một số khách. Không trả về ngày sinh hay số lần đã mua. */
  app.get('/api/khuyen-mai/cua-khach', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const khach = c.req.query('khach') ? zId.parse(c.req.query('khach')) : null;
    const sua = c.req.query('sua') ? zId.parse(c.req.query('sua')) : null;
    if (sua && !(await x.db.q('select 1 from chung_tu where id = $1 and chi_nhanh_id = $2', [sua, x.cn])).length)
      throw new Loi(404, 'Không thấy chứng từ ở chi nhánh này');
    return c.json({
      duoc: [...(await khachDuoc(x.db, x.cn, khach, await kmDangChay(x.db, x.cn), { bo: sua }))],
      giu: sua ? await kmCuaHoaDon(x.db, sua) : [],
      tu_tinh: sua ? await giamTuTinh(x.db, x, sua) : null,
    });
  });
  app.get('/api/khuyen-mai', async (c) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const l = new Loc().them('?::uuid is not null', x.cn); // luôn là tham số $1
    const q = (c.req.query('q') ?? '').trim();
    if (q) l.them('k.ma ilike ? or k.ten ilike ? or k.ghi_chu ilike ?', ...Array(3).fill(`%${q.replace(/[\\%_]/g, '\\$&')}%`));
    const tt = c.req.query('trang_thai') ?? '';
    if (Object.hasOwn(TINH_TRANG, tt)) l.them(TINH_TRANG[tt]!);
    const ht = c.req.query('hinh_thuc') ?? '';
    if (Object.hasOwn(HINH_THUC, ht)) l.them('k.hinh_thuc = ?', ht);
    return c.json({
      dong: await x.db.q(
        `select k.*, k.tu_ngay::text, k.den_ngay::text, to_char(k.gio_tu, 'HH24:MI') as gio_tu, to_char(k.gio_den, 'HH24:MI') as gio_den, n.ten as nhom, h.ten as hang, h.ma as hang_ma, cn.ten as chi_nhanh, u.ten as nguoi_tao,
          (select coalesce(json_agg(json_build_object('id', b.id, 'ten', b.ten) order by b.ten), '[]') from nguoi_dung b where b.id = any(k.nguoi_ban_ids)) as nguoi_ban, ${COT_MON},
          ${NAY} > k.den_ngay as het_han, ${NAY} < k.tu_ngay as chua_toi, coalesce(a.so, 0) as so_hoa_don, coalesce(a.giam, 0) as da_giam
        from khuyen_mai k left join lateral (select count(*)::int as so, sum(m.giam)::bigint as giam from chung_tu_khuyen_mai m join chung_tu d on d.id = m.chung_tu_id
            where m.khuyen_mai_id = k.id and d.chi_nhanh_id = $1 and d.trang_thai <> 'huy') a on true
           left join nhom_hang n on n.id = k.nhom_id left join hang_hoa h on h.id = k.hang_hoa_id left join chi_nhanh cn on cn.id = k.chi_nhanh_id left join nguoi_dung u on u.id = k.nguoi_tao_id ${l.sql}
        ${sapXep(c, { ma: 'k.ma', ten: 'k.ten', tu_ngay: 'k.tu_ngay' }, 'k.tao_luc desc, k.id')} ${trang(c)}`,
        l.ts,
      ),
      tong_so: (await x.db.q(`select count(*)::int as n from khuyen_mai k ${l.sql}`, l.ts))[0]!.n,
    });
  });
  const luu = async (c: Parameters<typeof body>[0], id: string | null) => {
    const x = c.get('ctx');
    can(x, 'khuyen_mai.sua');
    const b = await body(c, zKm);
    const bac = chuanBac(b);
    const dau = bac[0];
    const motMuc = b.hinh_thuc === 'giam' && bac.length === 1;
    const o = {
      ten: b.ten,
      pham_vi: b.pham_vi,
      nhom_id: b.pham_vi === 'nhom' ? b.nhom_id : null,
      hang_hoa_id: b.pham_vi === 'hang' ? b.hang_hoa_id : null,
      tien_tu: b.pham_vi === 'hoa_don' ? (dau?.tien_tu ?? b.tien_tu) : 0,
      sl_tu: b.pham_vi === 'hoa_don' ? 0 : (dau?.sl_tu ?? b.sl_tu),
      // Tặng hàng, tặng voucher không có mức giảm: hai cột này chỉ để đủ dữ liệu.
      kieu: dau ? (dau.kieu ?? 'phan_tram') : b.kieu,
      muc: dau ? (dau.muc ?? 100) : b.muc,
      tu_ngay: b.tu_ngay,
      den_ngay: b.den_ngay,
      chi_nhanh_id: b.chi_nhanh_id ?? null,
      hoat_dong: b.hoat_dong,
      hinh_thuc: b.hinh_thuc,
      bac: JSON.stringify(motMuc ? [] : bac),
      kem_tien_tu: b.pham_vi === 'hoa_don' ? 0 : b.kem_tien_tu,
      thang: b.thang,
      ngay: b.ngay,
      thu: b.thu,
      gio_tu: b.gio_tu ?? null,
      gio_den: b.gio_den ?? null,
      sinh_nhat: b.sinh_nhat,
      so_lan_khach: b.so_lan_khach,
      nhom_khach: b.nhom_khach,
      nguoi_ban_ids: b.nguoi_ban_ids,
      ghi_chu: b.ghi_chu,
    };
    return motLan(x, async (t) => {
      await kiemThamChieu(t, b);
      const [cu] = id ? await t.q<{ ma: string | null }>('select ma from khuyen_mai where id = $1 for update', [id]) : [];
      if (id && !cu) throw new Loi(404, 'Không thấy chương trình này');
      const day = { ...o, ma: b.ma || cu?.ma || (await maMoi(t, 'KM', 'khuyen_mai')), ...(id ? {} : { nguoi_tao_id: x.nd.id }) };
      const k = Object.keys(day);
      const v = Object.values(day);
      const [r] = id
        ? await t.q(`update khuyen_mai set ${k.map((n, i) => `${n} = $${i + 2}`).join(', ')} where id = $1 returning id`, [id, ...v])
        : await t.q(`insert into khuyen_mai (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, v);
      await nhatKy(t, x, 'khuyen_mai', `${id ? 'Sửa' : 'Thêm'} khuyến mại ${day.ma} ${b.ten}${b.hoat_dong ? '' : ', đã dừng'}`);
      return r;
    });
  };
  app.post('/api/khuyen-mai', async (c) => c.json(await luu(c, null)));
  app.put('/api/khuyen-mai/:id', async (c) => c.json(await luu(c, zId.parse(c.req.param('id')))));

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
