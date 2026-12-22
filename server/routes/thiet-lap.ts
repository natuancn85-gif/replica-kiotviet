import type { Hono } from 'hono';
import { z } from 'zod';
import { HIEN, LOAI_MAU, type Hien, type MauIn } from '../../shared/mau-in.ts';
import { MOI_QUYEN } from '../../shared/quyen.ts';
import { boDau } from '../../shared/tinh.ts';
import { zTien } from '../chung-tu.ts';
import { Loi, vuong } from '../loi.ts';
import { can, co, docThietLap, nhatKy, tien, type Bien } from '../ngu-canh.ts';
import { body, Loc, locNgay, trang, zId } from './chung.ts';
import { taoMatKhau } from './dang-nhap.ts';

const chu = z.string().trim().max(300);
const zThietLap = z.object({
  ten_cua_hang: chu.min(1, 'Chưa nhập tên cửa hàng'), dia_chi: chu, sdt: chu, loi_cam_on: chu, kho_in: z.enum(['K80', 'A5']), in_tu_dong: z.boolean(), cho_ban_am: z.boolean(), bat_ca: z.boolean(), diem_muc: zTien,
}).partial().strict();
const zMauIn: z.ZodType<MauIn> = z.object({
  kho: z.enum(['K80', 'K58', 'A5', 'A4']), co_chu: z.number().int().min(9).max(18), tieu_de: z.string().trim().max(100), dau: z.string().trim().max(600), cuoi: z.string().trim().max(600), hien: z.array(z.enum(Object.keys(HIEN) as [Hien, ...Hien[]])),
});
const zNd = z.object({
  ten_dang_nhap: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/, 'Tên đăng nhập gồm 3 đến 40 chữ không dấu, số'), ten: chu.min(1, 'Chưa nhập tên'), vai_tro: z.string(),
  chi_nhanh: z.array(zId), hoat_dong: z.boolean().default(true), mat_khau: z.string().min(8, 'Mật khẩu phải từ 8 ký tự').max(200).nullish(),
});

export function routeThietLap(app: Hono<Bien>) {
  app.put('/api/thiet-lap', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zThietLap);
    await x.db.tx(async (t) => {
      const cu = await docThietLap(t);
      for (const [k, v] of Object.entries(b)) await t.q('insert into thiet_lap (khoa, gia_tri) values ($1, $2::jsonb) on conflict (khoa) do update set gia_tri = excluded.gia_tri', [k, JSON.stringify(v)]);
      const doi = Object.entries(b).filter(([k, v]) => cu[k as keyof typeof cu] !== v).map(([k, v]) => `${k}: ${cu[k as keyof typeof cu]} thành ${v}`);
      if (doi.length) await nhatKy(t, x, 'thiet_lap', `Đổi thiết lập ${doi.join('; ')}`);
    });
    return c.json(await docThietLap(x.db));
  });

  app.get('/api/chi-nhanh', async (c) => c.json(await c.get('ctx').db.q('select id, ten, dia_chi, sdt, hoat_dong from chi_nhanh order by tao_luc, ten')));
  const zCn = z.object({ ten: chu.min(1, 'Chưa nhập tên chi nhánh'), dia_chi: chu.default(''), sdt: chu.default(''), hoat_dong: z.boolean().default(true) });
  app.post('/api/chi-nhanh', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zCn);
    const [r] = await x.db.q('insert into chi_nhanh (ten, dia_chi, sdt) values ($1,$2,$3) returning id', [b.ten, b.dia_chi, b.sdt]);
    await nhatKy(x.db, x, 'thiet_lap', `Thêm chi nhánh ${b.ten}`);
    return c.json(r);
  });
  app.put('/api/chi-nhanh/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, zCn);
    if (!b.hoat_dong && id === x.cn) throw vuong('Đang làm việc ở chi nhánh này nên không ngừng được');
    await x.db.q('update chi_nhanh set ten=$2, dia_chi=$3, sdt=$4, hoat_dong=$5 where id=$1', [id, b.ten, b.dia_chi, b.sdt, b.hoat_dong]);
    await nhatKy(x.db, x, 'thiet_lap', `Sửa chi nhánh ${b.ten}`);
    return c.json({ ok: true });
  });

  app.get('/api/nguoi-dung/ten', async (c) => {
    const x = c.get('ctx');
    return c.json(await x.db.q(`select n.id, n.ten from nguoi_dung n where n.hoat_dong and (n.vai_tro = 'chu' or exists (select 1 from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = $1)) order by n.ten`, [x.cn]));
  });
  app.get('/api/nguoi-dung', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    return c.json(await x.db.q(`select n.id, n.ten_dang_nhap, n.ten, n.vai_tro, v.ten as ten_vai_tro, n.hoat_dong,
        coalesce((select json_agg(k.chi_nhanh_id) from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id), '[]') as chi_nhanh from nguoi_dung n join vai_tro v on v.ma = n.vai_tro order by n.tao_luc`));
  });
  const luuNguoi = async (c: Parameters<typeof body>[0], id: string | null) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zNd);
    const chu_ = x.nd.vaiTro === 'chu';
    if (!id && !b.mat_khau) throw new Loi(400, 'Chưa nhập mật khẩu');
    if (b.vai_tro !== 'chu' && !b.chi_nhanh.length) throw new Loi(400, 'Chưa chọn chi nhánh làm việc');
    const mk = b.mat_khau ? await taoMatKhau(b.mat_khau) : null;
    return x.db.tx(async (t) => {
      const [vt] = await t.q('select * from vai_tro where ma = $1', [b.vai_tro]);
      if (!vt) throw new Loi(400, 'Vai trò không hợp lệ');
      // Không ai cấp được quyền, chi nhánh mà chính mình không có.
      if (!chu_) {
        if (b.vai_tro === 'chu' || vt.quyen.some((q: string) => !x.nd.quyen.has(q))) throw new Loi(403, 'Không cấp được vai trò cao hơn vai trò của bạn');
        if (b.chi_nhanh.some((i) => !x.nd.chiNhanh.some((k) => k.id === i))) throw new Loi(403, 'Không gán được chi nhánh bạn không quản lý');
      }
      let nid = id;
      if (id) {
        const [cu] = await t.q('select n.*, v.quyen from nguoi_dung n join vai_tro v on v.ma = n.vai_tro where n.id = $1 for update of n', [id]);
        if (!cu) throw new Loi(404, 'Không thấy người dùng');
        if (!chu_ && (cu.vai_tro === 'chu' || cu.quyen.some((q: string) => !x.nd.quyen.has(q)))) throw new Loi(403, 'Không sửa được người có quyền cao hơn bạn');
        if (!chu_ && (await t.q('select 1 from nguoi_dung_chi_nhanh where nguoi_dung_id = $1 and not chi_nhanh_id = any($2::uuid[])', [id, x.nd.chiNhanh.map((k) => k.id)])).length) throw new Loi(403, 'Người này làm ở chi nhánh bạn không quản lý');
        if (id === x.nd.id && (!b.hoat_dong || b.vai_tro !== cu.vai_tro)) throw vuong('Không tự khóa hoặc đổi vai trò của chính mình');
        await t.q('update nguoi_dung set ten_dang_nhap=$2, ten=$3, vai_tro=$4, hoat_dong=$5, mat_khau=coalesce($6, mat_khau) where id=$1', [id, b.ten_dang_nhap, b.ten, b.vai_tro, b.hoat_dong, mk]);
        await t.q('delete from nguoi_dung_chi_nhanh where nguoi_dung_id = $1', [id]);
        if (mk || !b.hoat_dong) await t.q('delete from phien where nguoi_dung_id = $1', [id]);
      } else {
        nid = (await t.q('insert into nguoi_dung (ten_dang_nhap, ten, vai_tro, mat_khau) values ($1,$2,$3,$4) returning id', [b.ten_dang_nhap, b.ten, b.vai_tro, mk]))[0]!.id;
      }
      for (const k of b.chi_nhanh) await t.q('insert into nguoi_dung_chi_nhanh values ($1,$2)', [nid, k]);
      await nhatKy(t, x, 'nguoi_dung', `${id ? 'Sửa' : 'Thêm'} người dùng ${b.ten_dang_nhap} (${vt.ten})${id && mk ? ', đặt lại mật khẩu' : ''}${b.hoat_dong ? '' : ', ngừng hoạt động'}`);
      return { id: nid };
    });
  };
  app.post('/api/nguoi-dung', async (c) => c.json(await luuNguoi(c, null)));
  app.put('/api/nguoi-dung/:id', async (c) => c.json(await luuNguoi(c, zId.parse(c.req.param('id')))));

  app.get('/api/vai-tro', async (c) => {
    can(c.get('ctx'), 'thiet_lap.sua');
    return c.json(await c.get('ctx').db.q(`select * from vai_tro order by ma = 'chu' desc, ten`));
  });
  app.put('/api/vai-tro/:ma', async (c) => {
    const x = c.get('ctx');
    if (x.nd.vaiTro !== 'chu') throw new Loi(403, 'Chỉ chủ cửa hàng sửa được quyền của vai trò');
    if (c.req.param('ma') === 'chu') throw vuong('Vai trò Chủ cửa hàng luôn có đủ quyền');
    const b = await body(c, z.object({ quyen: z.array(z.enum(MOI_QUYEN)) }));
    const [r] = await x.db.q('update vai_tro set quyen = $2 where ma = $1 returning ten', [c.req.param('ma'), b.quyen]);
    if (!r) throw new Loi(404, 'Không thấy vai trò');
    await nhatKy(x.db, x, 'nguoi_dung', `Đổi quyền vai trò ${r.ten}`);
    return c.json({ ok: true });
  });

  app.get('/api/nhat-ky', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const l = new Loc().them('k.chi_nhanh_id = ? or k.chi_nhanh_id is null', x.cn);
    locNgay(l, c, 'k.thoi_gian');
    const q = boDau(c.req.query('q') ?? '');
    if (c.req.query('nguoi')) l.them('k.nguoi_dung_id = ?', c.req.query('nguoi'));
    if (q) l.them('lower(k.mo_ta) like ?', `%${(c.req.query('q') ?? '').toLowerCase().trim()}%`);
    const tu = 'from nhat_ky k left join nguoi_dung n on n.id = k.nguoi_dung_id';
    const dong = await x.db.q(`select k.stt, k.viec, k.mo_ta, k.thoi_gian, k.chung_tu_id, n.ten as nguoi ${tu} ${l.sql} order by k.stt desc ${trang(c)}`, l.ts);
    const [s] = await x.db.q(`select count(*)::int as n ${tu} ${l.sql}`, l.ts);
    return c.json({ dong, tong_so: s!.n });
  });

  // ---------------------------------------------------------------- mẫu in
  app.get('/api/mau-in', async (c) => c.json(await c.get('ctx').db.q('select * from mau_in order by loai, mac_dinh desc, ten')));
  const luuMau = async (c: Parameters<typeof body>[0], id: string | null) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, z.object({ loai: z.enum(LOAI_MAU), ten: chu.min(1, 'Chưa nhập tên mẫu'), mac_dinh: z.boolean(), cau_hinh: zMauIn }));
    return x.db.tx(async (t) => {
      if (b.mac_dinh) await t.q('update mau_in set mac_dinh = false where loai = $1 and id is distinct from $2::uuid', [b.loai, id]);
      const [r] = id ? await t.q('update mau_in set ten = $2, mac_dinh = $3, cau_hinh = $4::jsonb where id = $1 and loai = $5 returning id', [id, b.ten, b.mac_dinh, JSON.stringify(b.cau_hinh), b.loai])
        : await t.q('insert into mau_in (loai, ten, mac_dinh, cau_hinh) values ($1,$2,$3,$4::jsonb) returning id', [b.loai, b.ten, b.mac_dinh, JSON.stringify(b.cau_hinh)]);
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
    const [r] = await x.db.q('delete from mau_in where id = $1 returning ten', [zId.parse(c.req.param('id'))]);
    if (!r) throw new Loi(404, 'Không thấy mẫu in');
    await nhatKy(x.db, x, 'mau_in', `Xóa mẫu in ${r.ten}`);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- ca làm việc
  const PHAI_CO = `(select a.tien_dau_ca + coalesce(sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end),0) from phieu_quy p
      where p.chi_nhanh_id = a.chi_nhanh_id and p.nguoi_tao_id = a.nguoi_dung_id and p.phuong_thuc = 'tien_mat' and p.thoi_gian >= a.mo_luc)::bigint`;
  app.get('/api/ca', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const [dang] = await x.db.q(`select a.*, ${PHAI_CO} as tien_phai_co from ca_lam a where a.chi_nhanh_id = $1 and a.nguoi_dung_id = $2 and a.ket_luc is null`, [x.cn, x.nd.id]);
    const dong = await x.db.q(`select a.*, n.ten as nguoi from ca_lam a join nguoi_dung n on n.id = a.nguoi_dung_id where a.chi_nhanh_id = $1 and a.ket_luc is not null and ($2 or a.nguoi_dung_id = $3) order by a.mo_luc desc limit 200`, [x.cn, co(x, 'bao_cao.xem'), x.nd.id]);
    return c.json({ dang: dang ?? null, dong });
  });
  app.post('/api/ca', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const b = await body(c, z.object({ tien_dau_ca: zTien }));
    const [r] = await x.db.q('insert into ca_lam (chi_nhanh_id, nguoi_dung_id, tien_dau_ca) values ($1,$2,$3) on conflict do nothing returning id', [x.cn, x.nd.id, b.tien_dau_ca]);
    if (!r) throw vuong('Bạn đang có ca chưa kết');
    await nhatKy(x.db, x, 'ca', `Mở ca, tiền đầu ca ${tien(b.tien_dau_ca)}`);
    return c.json(r);
  });
  app.post('/api/ca/ket', async (c) => {
    const x = c.get('ctx');
    can(x, 'ban.tao');
    const b = await body(c, z.object({ tien_dem: zTien, ly_do: chu.default('') }));
    return c.json(await x.db.tx(async (t) => {
      const [a] = await t.q(`select a.*, ${PHAI_CO} as phai_co from ca_lam a where a.chi_nhanh_id = $1 and a.nguoi_dung_id = $2 and a.ket_luc is null for update`, [x.cn, x.nd.id]);
      if (!a) throw vuong('Bạn chưa mở ca');
      const lech = b.tien_dem - a.phai_co;
      if (lech && !b.ly_do) throw vuong(`Lệch ${tien(lech)}. Hãy ghi lý do rồi kết ca`);
      await t.q('update ca_lam set ket_luc = now(), tien_phai_co = $2, tien_dem = $3, ly_do = $4 where id = $1', [a.id, a.phai_co, b.tien_dem, b.ly_do]);
      await nhatKy(t, x, 'ca', `Kết ca, đếm ${tien(b.tien_dem)}${lech ? `, lệch ${tien(lech)}: ${b.ly_do}` : ''}`);
      return { lech };
    }));
  });
}
