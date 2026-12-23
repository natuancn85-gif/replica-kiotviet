import type { Hono } from 'hono';
import { z } from 'zod';
import { HIEN, type Hien, LOAI_MAU, type MauIn } from '../../shared/mau-in.ts';
import { boDau } from '../../shared/tinh.ts';
import { zTien } from '../chung-tu.ts';
import type { Dong } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, co, docThietLap, motLan, nhatKy, O_BAT_BUOC, type ThietLap, tien } from '../ngu-canh.ts';
import { chuThietLap, TEN_THIET_LAP } from '../ten-thiet-lap.ts';
import { body, Loc, locNgay, trang, tuTim, zId } from './chung.ts';

const chu = z.string().trim().max(300);
const zThietLap = z
  .object({
    ten_cua_hang: chu.min(1, 'Chưa nhập tên cửa hàng'),
    dia_chi: chu,
    sdt: chu,
    loi_cam_on: chu,
    kho_in: z.enum(['K80', 'A5']),
    in_tu_dong: z.boolean(),
    cho_ban_am: z.boolean(),
    bat_ca: z.boolean(),
    diem_muc: zTien,
    diem_gia: zTien,
    xac_nhan_ban: z.boolean(),
    han_tra_ngay: z.number().int().min(0).max(3650),
    nhac_han_ngay: z.number().int().min(0).max(3650),
    in_qr: z.boolean(),
    kenh_ban: z
      .array(z.string().trim().min(1, 'Tên kênh bán đang trống').max(40))
      .min(1, 'Cần ít nhất một kênh bán')
      .max(30)
      .refine((x) => new Set(x.map((k) => k.toLowerCase())).size === x.length, 'Tên kênh bán bị trùng'),
    khach_bat_buoc: z.array(z.enum(O_BAT_BUOC)).max(O_BAT_BUOC.length),
    no_canh_bao_ngay: z.number().int().min(0).max(3650),
    dat_het_ton: z.boolean(),
    dung_dat_hang: z.boolean(),
    dung_giao_hang: z.boolean(),
    dung_khuyen_mai: z.boolean(),
    dung_lo: z.boolean(),
    dung_serial: z.boolean(),
    dung_san_xuat: z.boolean(),
    dung_bao_hanh: z.boolean(),
    dung_nhan_vien: z.boolean(),
    dung_thue: z.boolean(),
    muon_tu: z.number().int().min(0).max(240),
    som_tu: z.number().int().min(0).max(240),
    them_tu: z.number().int().min(0).max(240),
    gio_chuan: z.number().min(1).max(24),
    cong_chuan: z.number().min(0).max(31),
    ngay_le: z.array(z.object({ ngay: z.iso.date(), ten: chu.min(1, 'Chưa nhập tên ngày lễ'), he_so: z.number().min(1).max(5) })).max(100),
  })
  .partial()
  .strict();
const zMauIn: z.ZodType<MauIn> = z.object({
  kho: z.enum(['K80', 'K58', 'A5', 'A4']),
  co_chu: z.number().int().min(9).max(18),
  tieu_de: z.string().trim().max(100),
  dau: z.string().trim().max(600),
  cuoi: z.string().trim().max(600),
  hien: z.array(z.enum(Object.keys(HIEN) as [Hien, ...Hien[]])),
});
/** Chữ không dấu của một cột, để gõ "khoa so" cũng ra "Khóa sổ". */
const MO_TA_KHONG_DAU = `lower(translate(regexp_replace(normalize(k.mo_ta, NFD), '[\\u0300-\\u036f]', '', 'g'), 'đĐ', 'dd'))`;

export function routeThietLap(app: Hono<Bien>) {
  app.put('/api/thiet-lap', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zThietLap);
    await motLan(x, async (t) => {
      const cu = await docThietLap(t);
      for (const [k, v] of Object.entries(b))
        await t.q('insert into thiet_lap (khoa, gia_tri) values ($1, $2::jsonb) on conflict (khoa) do update set gia_tri = excluded.gia_tri', [
          k,
          JSON.stringify(v),
        ]);
      const doi = (Object.entries(b) as [keyof ThietLap, never][])
        .map(([k, v]) => [TEN_THIET_LAP[k], chuThietLap(k, cu[k]), chuThietLap(k, v)])
        .filter(([, truoc, sau]) => truoc !== sau)
        .map(([ten, truoc, sau]) => `${ten}: ${truoc} thành ${sau}`);
      if (doi.length) await nhatKy(t, x, 'thiet_lap', `Đổi thiết lập. ${doi.join('; ')}`);
    });
    return c.json(await docThietLap(x.db));
  });

  app.get('/api/chi-nhanh', async (c) => {
    const x = c.get('ctx');
    // Đếm giống danh sách chọn người: chủ cửa hàng làm ở mọi chi nhánh.
    const DEM = co(x, 'thiet_lap.sua')
      ? `, (select count(*)::int from nguoi_dung n where n.hoat_dong and (n.vai_tro = 'chu' or exists (select 1 from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = c.id))) as so_nguoi_dung`
      : '';
    return c.json(
      await x.db.q(`select c.id, c.ten, c.dia_chi, c.sdt, c.hoat_dong, c.khoa_so::text${DEM} from chi_nhanh c order by c.tao_luc, c.ten`),
    );
  });
  const zCn = z.object({
    ten: chu.min(1, 'Chưa nhập tên chi nhánh'),
    dia_chi: chu.default(''),
    sdt: chu.default(''),
    hoat_dong: z.boolean().default(true),
  });
  app.post('/api/chi-nhanh', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zCn);
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('insert into chi_nhanh (ten, dia_chi, sdt) values ($1,$2,$3) returning id', [b.ten, b.dia_chi, b.sdt]);
        await nhatKy(t, x, 'thiet_lap', `Thêm chi nhánh ${b.ten}`);
        return r;
      }),
    );
  });
  app.put('/api/chi-nhanh/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, zCn);
    if (!x.nd.chiNhanh.some((k) => k.id === id && k.quyen?.includes('thiet_lap.sua'))) {
      if (x.nd.vaiTro !== 'chu') throw new Loi(403, 'Bạn không quản lý chi nhánh này');
    }
    if (!b.hoat_dong && id === x.cn) throw vuong('Đang làm việc ở chi nhánh này nên không ngừng được');
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('update chi_nhanh set ten=$2, dia_chi=$3, sdt=$4, hoat_dong=$5 where id=$1 returning id', [
          id,
          b.ten,
          b.dia_chi,
          b.sdt,
          b.hoat_dong,
        ]);
        if (!r) throw new Loi(404, 'Không thấy chi nhánh');
        await nhatKy(t, x, 'thiet_lap', `Sửa chi nhánh ${b.ten}`);
        return { ok: true };
      }),
    );
  });

  app.delete('/api/chi-nhanh/:id', async (c) => {
    const x = c.get('ctx');
    if (x.nd.vaiTro !== 'chu') throw new Loi(403, 'Chỉ chủ cửa hàng xóa được chi nhánh');
    const id = zId.parse(c.req.param('id'));
    if (id === x.cn) throw vuong('Đang làm việc ở chi nhánh này nên không xóa được');
    await motLan(x, async (t) => {
      const [r] = await t.q('delete from chi_nhanh where id = $1 returning ten', [id]);
      if (!r) throw new Loi(404, 'Không thấy chi nhánh');
      await nhatKy(t, x, 'thiet_lap', `Xóa chi nhánh ${r.ten}`);
    });
    return c.json({ ok: true });
  });

  /** Khóa sổ: chứng từ, phiếu quỹ, chấm công đến hết ngày này không hủy, không sửa được nữa. */
  app.put('/api/chi-nhanh/:id/khoa-so', async (c) => {
    const x = c.get('ctx');
    if (x.nd.vaiTro !== 'chu') throw new Loi(403, 'Chỉ chủ cửa hàng khóa và mở sổ được');
    const b = await body(c, z.object({ den_ngay: z.iso.date().nullable() }));
    return c.json(
      await motLan(x, async (t) => {
        if (b.den_ngay && !(await t.q(`select 1 where $1::date < (now() at time zone 'Asia/Ho_Chi_Minh')::date`, [b.den_ngay])).length)
          throw vuong('Chỉ khóa được các ngày trước hôm nay');
        const [cu] = await t.q(`select ten, to_char(khoa_so, 'DD/MM/YYYY') as khoa from chi_nhanh where id = $1 for update`, [
          zId.parse(c.req.param('id')),
        ]);
        if (!cu) throw new Loi(404, 'Không thấy chi nhánh');
        await t.q('update chi_nhanh set khoa_so = $2 where id = $1', [c.req.param('id'), b.den_ngay]);
        await nhatKy(
          t,
          x,
          'khoa_so',
          `${b.den_ngay ? `Khóa sổ ${cu.ten} đến hết ${b.den_ngay.split('-').reverse().join('/')}` : `Mở khóa sổ ${cu.ten}`}${cu.khoa ? `, trước đó khóa đến ${cu.khoa}` : ''}`,
        );
        return { ok: true };
      }),
    );
  });

  app.get('/api/nhat-ky', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const l = new Loc();
    if (c.req.query('tat_ca'))
      l.them(
        'k.chi_nhanh_id = any(?::uuid[]) or k.chi_nhanh_id is null',
        x.nd.chiNhanh.filter((n) => n.quyen?.includes('thiet_lap.sua')).map((n) => n.id),
      );
    else l.them('k.chi_nhanh_id = ? or k.chi_nhanh_id is null', x.cn);
    if (c.req.query('viec')) l.them('k.viec = any(?::text[])', c.req.query('viec')!.split(','));
    locNgay(l, c, 'k.thoi_gian');
    const q = boDau(c.req.query('q') ?? '');
    if (c.req.query('nguoi')) l.them('k.nguoi_dung_id = ?', zId.parse(c.req.query('nguoi')));
    // Tên khách, nhà cung cấp không nằm trong nhật ký (nhật ký không xóa được, còn khách có quyền yêu cầu xóa tên), nên tìm ở hồ sơ.
    if (q)
      l.them(
        `${MO_TA_KHONG_DAU} like all(?::text[]) or (k.viec = 'doi_tac' and exists (select 1 from doi_tac d where d.ten_tim like all(?::text[]) and k.mo_ta ~ ('^(Thêm|Sửa) ') and strpos(replace(k.mo_ta, '. ', '  ') || ' ', ' ' || d.ma || ' ') > 0))`,
        tuTim(q),
        tuTim(q),
      );
    const tu = 'from nhat_ky k left join nguoi_dung n on n.id = k.nguoi_dung_id left join chi_nhanh cn on cn.id = k.chi_nhanh_id';
    const dong = await x.db.q(
      `select k.stt, k.viec, k.mo_ta, k.thoi_gian, k.chung_tu_id, n.ten as nguoi, cn.ten as chi_nhanh ${tu} ${l.sql} order by k.stt desc ${trang(c)}`,
      l.ts,
    );
    const [s] = await x.db.q(`select count(*)::int as n ${tu} ${l.sql}`, l.ts);
    const maDt = (r: Dong) =>
      r.viec === 'doi_tac' ? (/^(?:Thêm|Sửa) (?:khách hàng|nhà cung cấp|đối tác giao hàng) (.+?)(?=\. |$)/.exec(r.mo_ta as string)?.[1] ?? '') : '';
    const ten = new Map(
      (await x.db.q<{ ma: string; ten: string }>('select ma, ten from doi_tac where ma = any($1::text[])', [dong.map(maDt).filter(Boolean)])).map(
        (d) => [d.ma, d.ten],
      ),
    );
    return c.json({
      dong: dong.map((r) => (ten.has(maDt(r)) ? { ...r, mo_ta: (r.mo_ta as string).replace(maDt(r), () => `${maDt(r)} ${ten.get(maDt(r))}`) } : r)),
      tong_so: s!.n,
    });
  });

  // ---------------------------------------------------------------- mẫu in
  app.get('/api/mau-in', async (c) => c.json(await c.get('ctx').db.q('select * from mau_in order by loai, mac_dinh desc, ten')));
  const luuMau = async (c: Parameters<typeof body>[0], id: string | null) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, z.object({ loai: z.enum(LOAI_MAU), ten: chu.min(1, 'Chưa nhập tên mẫu'), mac_dinh: z.boolean(), cau_hinh: zMauIn }));
    return motLan(x, async (t) => {
      if (b.mac_dinh) await t.q('update mau_in set mac_dinh = false where loai = $1 and id is distinct from $2::uuid', [b.loai, id]);
      const [r] = id
        ? await t.q('update mau_in set ten = $2, mac_dinh = $3, cau_hinh = $4::jsonb where id = $1 and loai = $5 returning id', [
            id,
            b.ten,
            b.mac_dinh,
            JSON.stringify(b.cau_hinh),
            b.loai,
          ])
        : await t.q('insert into mau_in (loai, ten, mac_dinh, cau_hinh) values ($1,$2,$3,$4::jsonb) returning id', [
            b.loai,
            b.ten,
            b.mac_dinh,
            JSON.stringify(b.cau_hinh),
          ]);
      if (!r) throw new Loi(404, 'Không thấy mẫu in');
      await nhatKy(t, x, 'mau_in', `${id ? 'Sửa' : 'Thêm'} mẫu in ${b.ten}`);
      return r;
    });
  };
  app.post('/api/mau-in', async (c) => c.json(await luuMau(c, null)));
  app.put('/api/mau-in/:id', async (c) => c.json(await luuMau(c, zId.parse(c.req.param('id')))));
  app.delete('/api/mau-in/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('delete from mau_in where id = $1 returning ten', [zId.parse(c.req.param('id'))]);
        if (!r) throw new Loi(404, 'Không thấy mẫu in');
        await nhatKy(t, x, 'mau_in', `Xóa mẫu in ${r.ten}`);
        return { ok: true };
      }),
    );
  });

  // ---------------------------------------------------------------- ca làm việc
  // Phiếu hủy, sửa do người khác lập vẫn tính vào ca đang giữ tiền (ca_cua_id).
  const PHAI_CO = `(select a.tien_dau_ca + coalesce(sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end),0) from phieu_quy p
      where p.chi_nhanh_id = a.chi_nhanh_id and coalesce(p.ca_cua_id, p.nguoi_tao_id) = a.nguoi_dung_id and p.phuong_thuc = 'tien_mat' and p.thoi_gian >= a.mo_luc)::bigint`;
  app.get('/api/ca', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const [dang] = await x.db.q(
      `select a.*, ${PHAI_CO} as tien_phai_co from ca_lam a where a.chi_nhanh_id = $1 and a.nguoi_dung_id = $2 and a.ket_luc is null`,
      [x.cn, x.nd.id],
    );
    const dong = await x.db.q(
      `select a.*, n.ten as nguoi from ca_lam a join nguoi_dung n on n.id = a.nguoi_dung_id where a.chi_nhanh_id = $1 and a.ket_luc is not null and ($2 or a.nguoi_dung_id = $3) order by a.mo_luc desc limit 200`,
      [x.cn, co(x, 'bao_cao.xem'), x.nd.id],
    );
    return c.json({ dang: dang ?? null, dong });
  });
  app.post('/api/ca', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const b = await body(c, z.object({ tien_dau_ca: zTien }));
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('insert into ca_lam (chi_nhanh_id, nguoi_dung_id, tien_dau_ca) values ($1,$2,$3) on conflict do nothing returning id', [
          x.cn,
          x.nd.id,
          b.tien_dau_ca,
        ]);
        if (!r) throw vuong('Bạn đang có ca chưa kết');
        await nhatKy(t, x, 'ca', `Mở ca, tiền đầu ca ${tien(b.tien_dau_ca)}`);
        return r;
      }),
    );
  });
  app.post('/api/ca/ket', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const b = await body(c, z.object({ tien_dem: zTien, ly_do: chu.default('') }));
    return c.json(
      await motLan(x, async (t) => {
        // Khóa ca trước rồi mới cộng tiền: phiếu hủy đang ghi dở của người khác phải vào sổ xong đã.
        const [dang] = await t.q<{ id: string }>(
          'select id from ca_lam where chi_nhanh_id = $1 and nguoi_dung_id = $2 and ket_luc is null for update',
          [x.cn, x.nd.id],
        );
        if (!dang) throw vuong('Bạn chưa mở ca');
        const [a] = await t.q<{ phai_co: number }>(`select ${PHAI_CO} as phai_co from ca_lam a where a.id = $1`, [dang.id]);
        const lech = b.tien_dem - a!.phai_co;
        if (lech && !b.ly_do) throw vuong(`Lệch ${tien(lech)}. Hãy ghi lý do rồi kết ca`);
        await t.q('update ca_lam set ket_luc = now(), tien_phai_co = $2, tien_dem = $3, ly_do = $4 where id = $1', [
          dang.id,
          a!.phai_co,
          b.tien_dem,
          b.ly_do,
        ]);
        await nhatKy(t, x, 'ca', `Kết ca, đếm ${tien(b.tien_dem)}${lech ? `, lệch ${tien(lech)}: ${b.ly_do}` : ''}`);
        return { lech };
      }),
    );
  });
}
