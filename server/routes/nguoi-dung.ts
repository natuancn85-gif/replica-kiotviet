import type { Hono } from 'hono';
import { z } from 'zod';
import { MOI_QUYEN, type Quyen } from '../../shared/quyen.ts';
import { boDau } from '../../shared/tinh.ts';
import type { Tx } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { can, nhatKy, type Bien, type NguCanh } from '../ngu-canh.ts';
import { layMa } from '../so-cai.ts';
import { body, zId, type C } from './chung.ts';
import { taoMatKhau } from './dang-nhap.ts';

const chu = z.string().trim().max(300);
const zQuyen = z.array(z.enum(MOI_QUYEN)).default([]);
const zGio = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ chưa đúng');
const zNd = z.object({
  ten_dang_nhap: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/, 'Tên đăng nhập gồm 3 đến 40 chữ không dấu, số'), ten: chu.min(1, 'Chưa nhập tên'), vai_tro: z.string(),
  // Mỗi chi nhánh có thể có vai trò riêng; trống là theo vai trò chung.
  chi_nhanh: z.array(z.union([zId.transform((id) => ({ id, vai_tro: null as string | null })), z.object({ id: zId, vai_tro: z.string().nullable() })])),
  hoat_dong: z.boolean().default(true), mat_khau: z.string().min(8, 'Mật khẩu phải từ 8 ký tự').max(200).nullish(), sdt: chu.default(''), email: chu.default(''), quyen_them: zQuyen, quyen_bot: zQuyen,
  gio_vao: z.record(z.string().regex(/^[0-6]$/), z.tuple([zGio, zGio]).refine(([a, b]) => a < b, 'Giờ kết thúc phải sau giờ bắt đầu')).nullish(), tao_nhan_vien: z.boolean().default(false),
});

/** Quyền thật của một người ở mọi chi nhánh, để không ai sửa được người có quyền cao hơn mình. */
const quyenCua = async (t: Tx, id: string): Promise<{ vai_tro: string; quyen: string[]; chi_nhanh: string[] } | undefined> => (await t.q<any>(
  `select n.vai_tro, array(select distinct q from (select unnest(v.quyen) q union select unnest(n.quyen_them) union select unnest(r.quyen) from nguoi_dung_chi_nhanh k join vai_tro r on r.ma = k.vai_tro where k.nguoi_dung_id = n.id) s) as quyen,
      array(select k.chi_nhanh_id::text from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id) as chi_nhanh from nguoi_dung n join vai_tro v on v.ma = n.vai_tro where n.id = $1`, [id]))[0];
/** Chi nhánh mà người này được quản lý người dùng. */
const cnQuanLy = (x: NguCanh) => x.nd.chiNhanh.filter((k) => k.quyen?.includes('thiet_lap.sua')).map((k) => k.id);

async function canSua(t: Tx, x: NguCanh, id: string) {
  await t.q('select 1 from nguoi_dung where id = $1 for update', [id]);
  const cu = await quyenCua(t, id);
  if (!cu) throw new Loi(404, 'Không thấy người dùng');
  if (x.nd.vaiTro === 'chu') return cu;
  if (cu.vai_tro === 'chu' || cu.quyen.some((q) => !x.nd.quyen.has(q))) throw new Loi(403, 'Không sửa được người có quyền cao hơn bạn');
  const duoc = cnQuanLy(x);
  if (cu.chi_nhanh.some((k) => !duoc.includes(k))) throw new Loi(403, 'Người này làm ở chi nhánh bạn không quản lý');
  return cu;
}

export function routeNguoiDung(app: Hono<Bien>) {
  app.get('/api/nguoi-dung/ten', async (c) => {
    const x = c.get('ctx');
    return c.json(await x.db.q(`select n.id, n.ten from nguoi_dung n where n.hoat_dong and (n.vai_tro = 'chu' or exists (select 1 from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = $1)) order by n.ten`, [x.cn]));
  });
  app.get('/api/nguoi-dung', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    return c.json(await x.db.q(`select n.id, n.ten_dang_nhap, n.ten, n.vai_tro, v.ten as ten_vai_tro, n.hoat_dong, n.sdt, n.email, n.quyen_them, n.quyen_bot, n.gio_vao,
        coalesce((select json_agg(json_build_object('id', k.chi_nhanh_id, 'vai_tro', k.vai_tro)) from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id), '[]') as chi_nhanh,
        (select max(k.thoi_gian) from nhat_ky k where k.nguoi_dung_id = n.id) as lan_cuoi from nguoi_dung n join vai_tro v on v.ma = n.vai_tro order by n.tao_luc`));
  });
  const luuNguoi = async (c: C, id: string | null) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zNd);
    const laChu = x.nd.vaiTro === 'chu';
    if (!id && !b.mat_khau) throw new Loi(400, 'Chưa nhập mật khẩu');
    if (b.vai_tro !== 'chu' && !b.chi_nhanh.length) throw new Loi(400, 'Chưa chọn chi nhánh làm việc');
    if (new Set(b.chi_nhanh.map((k) => k.id)).size !== b.chi_nhanh.length) throw new Loi(400, 'Một chi nhánh bị chọn hai lần');
    if (b.chi_nhanh.some((k) => k.vai_tro === 'chu')) throw new Loi(400, 'Vai trò Chủ cửa hàng áp dụng cho mọi chi nhánh, hãy chọn ở ô Vai trò chung');
    const mk = b.mat_khau ? await taoMatKhau(b.mat_khau) : null;
    return x.db.tx(async (t) => {
      const vt = new Map((await t.q('select * from vai_tro')).map((v) => [v.ma as string, v]));
      const dung = [b.vai_tro, ...b.chi_nhanh.map((k) => k.vai_tro).filter((v): v is string => !!v)];
      if (dung.some((v) => !vt.has(v))) throw new Loi(400, 'Vai trò không hợp lệ');
      // Không ai cấp được quyền, chi nhánh mà chính mình không có.
      if (!laChu) {
        const cap = [...dung.flatMap((v) => vt.get(v)!.quyen as string[]), ...b.quyen_them];
        if (b.vai_tro === 'chu' || cap.some((q) => !x.nd.quyen.has(q))) throw new Loi(403, 'Không cấp được vai trò cao hơn vai trò của bạn');
        const duoc = cnQuanLy(x);
        if (b.chi_nhanh.some((k) => !duoc.includes(k.id))) throw new Loi(403, 'Không gán được chi nhánh bạn không quản lý');
      }
      const o = { ten_dang_nhap: b.ten_dang_nhap, ten: b.ten, vai_tro: b.vai_tro, hoat_dong: b.hoat_dong, sdt: b.sdt, email: b.email, quyen_them: b.vai_tro === 'chu' ? [] : b.quyen_them, quyen_bot: b.vai_tro === 'chu' ? [] : b.quyen_bot, gio_vao: b.gio_vao && b.vai_tro !== 'chu' ? JSON.stringify(b.gio_vao) : null };
      const k = Object.keys(o);
      let nid = id;
      if (id) {
        const cu = await canSua(t, x, id);
        const [truoc] = await t.q('select quyen_them, quyen_bot from nguoi_dung where id = $1', [id]);
        if (id === x.nd.id && (!b.hoat_dong || b.vai_tro !== cu.vai_tro || (!laChu && (o.quyen_them.join() !== truoc!.quyen_them.join() || o.quyen_bot.join() !== truoc!.quyen_bot.join())))) throw vuong('Không tự khóa hoặc đổi vai trò của chính mình');
        await t.q(`update nguoi_dung set ${k.map((n, i) => `${n} = $${i + 3}`).join(', ')}, mat_khau = coalesce($2, mat_khau) where id = $1`, [id, mk, ...Object.values(o)]);
        await t.q('delete from nguoi_dung_chi_nhanh where nguoi_dung_id = $1', [id]);
        if (mk || !b.hoat_dong) await t.q('delete from phien where nguoi_dung_id = $1', [id]);
      } else nid = (await t.q(`insert into nguoi_dung (mat_khau, ${k.join(', ')}) values ($1, ${k.map((_, i) => `$${i + 2}`).join(', ')}) returning id`, [mk, ...Object.values(o)]))[0]!.id;
      for (const n of b.chi_nhanh) await t.q('insert into nguoi_dung_chi_nhanh (nguoi_dung_id, chi_nhanh_id, vai_tro) values ($1,$2,$3)', [nid, n.id, n.vai_tro === b.vai_tro ? null : n.vai_tro]);
      if (!id && b.tao_nhan_vien) {
        const cn = b.chi_nhanh[0]?.id ?? x.cn;
        const [n] = await t.q('insert into nhan_vien (ma, ten, sdt, email, chi_nhanh_id, nguoi_dung_id) values ($1,$2,$3,$4,$5,$6) returning id', [await layMa(t, 'NV'), b.ten, b.sdt, b.email, cn, nid]);
        for (const i of new Set([cn, ...b.chi_nhanh.map((k) => k.id)])) await t.q('insert into nhan_vien_chi_nhanh values ($1,$2)', [n!.id, i]);
      }
      await nhatKy(t, x, 'nguoi_dung', `${id ? 'Sửa' : 'Thêm'} người dùng ${b.ten_dang_nhap} (${vt.get(b.vai_tro)!.ten})${id && mk ? ', đặt lại mật khẩu' : ''}${b.hoat_dong ? '' : ', ngừng hoạt động'}`);
      return { id: nid };
    });
  };
  app.post('/api/nguoi-dung', async (c) => c.json(await luuNguoi(c, null)));
  app.put('/api/nguoi-dung/:id', async (c) => c.json(await luuNguoi(c, zId.parse(c.req.param('id')))));
  // Chỉ xóa được người chưa làm gì; đã có thao tác thì phải giữ lại để tra lịch sử.
  app.delete('/api/nguoi-dung/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const id = zId.parse(c.req.param('id'));
    if (id === x.nd.id) throw vuong('Không tự xóa tài khoản của chính mình');
    await x.db.tx(async (t) => {
      await canSua(t, x, id);
      if ((await t.q('select 1 from nhat_ky where nguoi_dung_id = $1 limit 1', [id])).length) throw vuong('Người này đã dùng phần mềm nên phải giữ lại để tra lịch sử. Hãy bỏ dấu Được đăng nhập');
      const [n] = await t.q('delete from nguoi_dung where id = $1 returning ten_dang_nhap', [id]);
      await nhatKy(t, x, 'nguoi_dung', `Xóa người dùng ${n!.ten_dang_nhap}`);
    });
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- vai trò
  const canChu = (x: NguCanh) => {
    if (x.nd.vaiTro !== 'chu') throw new Loi(403, 'Chỉ chủ cửa hàng sửa được quyền của vai trò');
  };
  app.get('/api/vai-tro', async (c) => {
    can(c.get('ctx'), 'thiet_lap.sua');
    return c.json(await c.get('ctx').db.q(`select v.*, (select count(distinct n.id)::int from nguoi_dung n left join nguoi_dung_chi_nhanh k on k.nguoi_dung_id = n.id where n.vai_tro = v.ma or k.vai_tro = v.ma) as so_nguoi from vai_tro v order by ma = 'chu' desc, ten`));
  });
  const zTen = z.string().trim().min(1, 'Chưa nhập tên vai trò').max(60);
  app.post('/api/vai-tro', async (c) => {
    const x = c.get('ctx');
    canChu(x);
    const b = await body(c, z.object({ ten: zTen, tu: z.string().nullish() }));
    return c.json(await x.db.tx(async (t) => {
      const quyen = b.tu ? (await t.q<{ quyen: Quyen[] }>('select quyen from vai_tro where ma = $1', [b.tu]))[0]?.quyen : [];
      if (!quyen) throw new Loi(404, 'Không thấy vai trò để sao chép');
      const goc = boDau(b.ten).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'vai_tro';
      const ma = (await t.q('select 1 from vai_tro where ma = $1', [goc])).length ? `${goc}_${Date.now().toString(36)}` : goc;
      await t.q('insert into vai_tro (ma, ten, quyen) values ($1,$2,$3)', [ma, b.ten, quyen]);
      await nhatKy(t, x, 'nguoi_dung', `Thêm vai trò ${b.ten}`);
      return { ma };
    }));
  });
  app.put('/api/vai-tro/:ma', async (c) => {
    const x = c.get('ctx');
    canChu(x);
    const ma = c.req.param('ma');
    const b = await body(c, z.object({ quyen: z.array(z.enum(MOI_QUYEN)).optional(), ten: zTen.optional() }));
    if (ma === 'chu' && b.quyen) throw vuong('Vai trò Chủ cửa hàng luôn có đủ quyền');
    const [r] = await x.db.q('update vai_tro set quyen = coalesce($2, quyen), ten = coalesce($3, ten) where ma = $1 returning ten', [ma, b.quyen ?? null, b.ten ?? null]);
    if (!r) throw new Loi(404, 'Không thấy vai trò');
    await nhatKy(x.db, x, 'nguoi_dung', b.quyen ? `Đổi quyền vai trò ${r.ten}` : `Đổi tên vai trò thành ${r.ten}`);
    return c.json({ ok: true });
  });
  app.delete('/api/vai-tro/:ma', async (c) => {
    const x = c.get('ctx');
    canChu(x);
    const ma = c.req.param('ma');
    if (['chu', 'quan_ly', 'thu_ngan', 'kho'].includes(ma)) throw vuong('Đây là vai trò có sẵn nên không xóa được');
    await x.db.tx(async (t) => {
      if ((await t.q('select 1 from nguoi_dung where vai_tro = $1 union all select 1 from nguoi_dung_chi_nhanh where vai_tro = $1 limit 1', [ma])).length) throw vuong('Vai trò này đang có người dùng. Hãy chuyển họ sang vai trò khác trước');
      const [r] = await t.q('delete from vai_tro where ma = $1 returning ten', [ma]);
      if (!r) throw new Loi(404, 'Không thấy vai trò');
      await nhatKy(t, x, 'nguoi_dung', `Xóa vai trò ${r.ten}`);
    });
    return c.json({ ok: true });
  });
}
