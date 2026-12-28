import type { Hono } from 'hono';
import { z } from 'zod';
import { MOI_QUYEN, QUYEN, type Quyen } from '../../shared/quyen.ts';
import { boDau } from '../../shared/tinh.ts';
import { SAI_TOI_DA, suKien } from '../an-ninh.ts';
import type { CauHinh } from '../cau-hinh.ts';
import { canTranhChu } from '../che-do-thu.ts';
import { soatXoaNguoiDung } from '../dang-dung.ts';
import type { Tx } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { bamMa, kiemMatKhau, maNgan, taoMatKhau } from '../mat-khau.ts';
import { boMayThua } from '../may.ts';
import { type Bien, can, motLan, type NguCanh, nhatKy } from '../ngu-canh.ts';
import { layMa } from '../so-cai.ts';
import { body, type C, zId } from './chung.ts';

const chu = z.string().trim().max(300);
const zQuyen = z.array(z.enum(MOI_QUYEN)).default([]);
const zGio = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ chưa đúng');
const zNd = z.object({
  ten_dang_nhap: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,40}$/, 'Tên đăng nhập gồm 3 đến 40 chữ không dấu, số'),
  ten: chu.min(1, 'Chưa nhập tên'),
  vai_tro: z.string(),
  // Mỗi chi nhánh có thể có vai trò riêng; trống là theo vai trò chung.
  chi_nhanh: z.array(
    z.union([zId.transform((id) => ({ id, vai_tro: null as string | null })), z.object({ id: zId, vai_tro: z.string().nullable() })]),
  ),
  hoat_dong: z.boolean().default(true),
  mat_khau: z.string().max(200).nullish(),
  sdt: chu.default(''),
  email: chu.default(''),
  quyen_them: zQuyen,
  quyen_bot: zQuyen,
  gio_vao: z
    .record(
      z.string().regex(/^[0-6]$/),
      z.tuple([zGio, zGio]).refine(([a, b]) => a < b, 'Giờ kết thúc phải sau giờ bắt đầu'),
    )
    .nullish(),
  tao_nhan_vien: z.boolean().default(false),
});

/** Quyền thật của một người, từng chi nhánh một, để không ai sửa được người có quyền cao hơn mình. */
interface QuyenTungNoi {
  vai_tro: string;
  chi_nhanh: { id: string; vai_tro: string | null; quyen: string[] }[];
}
const quyenCua = async (t: Tx, id: string): Promise<QuyenTungNoi | undefined> => {
  const [n] = await t.q<{ vai_tro: string }>('select vai_tro from nguoi_dung where id = $1', [id]);
  return (
    n && {
      vai_tro: n.vai_tro,
      chi_nhanh: await t.q<QuyenTungNoi['chi_nhanh'][number]>(
        `select k.chi_nhanh_id as id, k.vai_tro, array(select unnest(v.quyen) union select unnest(n.quyen_them) except select unnest(n.quyen_bot)) as quyen
          from nguoi_dung_chi_nhanh k join nguoi_dung n on n.id = k.nguoi_dung_id join vai_tro v on v.ma = coalesce(k.vai_tro, n.vai_tro) where k.nguoi_dung_id = $1`,
        [id],
      ),
    }
  );
};
/** Chi nhánh mà người này được quản lý người dùng. */
const cnQuanLy = (x: NguCanh) => x.nd.chiNhanh.filter((k) => k.quyen?.includes('thiet_lap.sua')).map((k) => k.id);
/** Có quyền nào mà chính người đang thao tác không có ở chi nhánh đó. */
const vuotQuyen = (x: NguCanh, cn: string, quyen: string[]) => {
  const cua = x.nd.chiNhanh.find((k) => k.id === cn)?.quyen ?? [];
  return quyen.some((q) => !cua.includes(q));
};

async function canSua(t: Tx, x: NguCanh, id: string, hoSoMinh = false) {
  await t.q('select 1 from nguoi_dung where id = $1 for update', [id]);
  const cu = await quyenCua(t, id);
  if (!cu) throw new Loi(404, 'Không thấy người dùng');
  if (x.nd.vaiTro === 'chu' || (hoSoMinh && id === x.nd.id)) return cu;
  const duoc = cnQuanLy(x);
  if (cu.vai_tro !== 'chu' && cu.chi_nhanh.some((k) => !duoc.includes(k.id))) throw new Loi(403, 'Người này làm ở chi nhánh bạn không quản lý');
  if (cu.vai_tro === 'chu' || cu.chi_nhanh.some((k) => vuotQuyen(x, k.id, k.quyen))) throw new Loi(403, 'Không sửa được người có quyền cao hơn bạn');
  return cu;
}

/** Những ô quyết định một người được làm gì, ở đâu, lúc nào. Không ai tự đổi được các ô này của mình, trừ chủ cửa hàng. */
const phanQuyen = (o: {
  quyen_them: string[];
  quyen_bot: string[];
  gio_vao: Record<string, unknown> | null | undefined;
  chi_nhanh: { id: string; vai_tro: string | null }[];
}) =>
  JSON.stringify([
    [...o.quyen_them].sort(),
    [...o.quyen_bot].sort(),
    Object.entries(o.gio_vao ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    o.chi_nhanh.map((k) => `${k.id} ${k.vai_tro ?? ''}`).sort(),
  ]);

export function routeNguoiDung(app: Hono<Bien>, ch: CauHinh) {
  const suaDuoc: typeof canSua = async (...o) => {
    const cu = await canSua(...o);
    canTranhChu(ch.cheDoThu, cu.vai_tro);
    return cu;
  };
  app.get('/api/nguoi-dung/ten', async (c) => {
    const x = c.get('ctx');
    return c.json(
      await x.db.q(
        `select n.id, n.ten from nguoi_dung n where n.hoat_dong and (n.vai_tro = 'chu' or exists (select 1 from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = $1)) order by n.ten`,
        [x.cn],
      ),
    );
  });
  app.get('/api/nguoi-dung', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    return c.json(
      await x.db.q(
        `select n.id, n.ten_dang_nhap, n.ten, n.vai_tro, v.ten as ten_vai_tro, n.hoat_dong, n.sdt, n.email, n.quyen_them, n.quyen_bot, n.gio_vao, n.ma2_bat, n.pin is not null as co_pin,
        coalesce((select json_agg(json_build_object('id', k.chi_nhanh_id, 'vai_tro', k.vai_tro)) from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id), '[]') as chi_nhanh,
        (select json_build_object('id', h.id, 'ma', h.ma, 'ten', h.ten, 'o_day', exists (select 1 from nhan_vien_chi_nhanh k where k.nhan_vien_id = h.id and k.chi_nhanh_id = $1)) from nhan_vien h where h.nguoi_dung_id = n.id) as ho_so,
        (select max(k.thoi_gian) from nhat_ky k where k.nguoi_dung_id = n.id) as lan_cuoi from nguoi_dung n join vai_tro v on v.ma = n.vai_tro order by n.tao_luc`,
        [x.cn],
      ),
    );
  });
  const luuNguoi = async (c: C, id: string | null) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zNd);
    const laChu = x.nd.vaiTro === 'chu';
    if (!id && !b.mat_khau) throw new Loi(400, 'Chưa nhập mật khẩu');
    // Ở mục Tài khoản của tôi có hỏi mật khẩu đang dùng, để người ngồi nhờ máy không đổi được.
    if (id === x.nd.id && b.mat_khau) throw vuong('Đổi mật khẩu của mình ở mục Tài khoản của tôi');
    if (b.vai_tro !== 'chu' && !b.chi_nhanh.length) throw new Loi(400, 'Chưa chọn chi nhánh làm việc');
    if (new Set(b.chi_nhanh.map((k) => k.id)).size !== b.chi_nhanh.length) throw new Loi(400, 'Một chi nhánh bị chọn hai lần');
    if (b.chi_nhanh.some((k) => k.vai_tro === 'chu'))
      throw new Loi(400, 'Vai trò Chủ cửa hàng áp dụng cho mọi chi nhánh, hãy chọn ở ô Vai trò chung');
    canTranhChu(ch.cheDoThu, b.vai_tro);
    if (b.mat_khau) kiemMatKhau(b.mat_khau, b.ten_dang_nhap, !!ch.cheDoThu);
    const mk = b.mat_khau ? await taoMatKhau(b.mat_khau) : null;
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: một giao dịch gồm các bước kiểm rồi ghi nối tiếp; các nhánh là luật nghiệp vụ, tách ra sẽ phải chuyền cả chục biến
    return motLan(x, async (t) => {
      const vt = new Map((await t.q<{ ma: string; ten: string; quyen: string[] }>('select * from vai_tro')).map((v) => [v.ma, v]));
      const dung = [b.vai_tro, ...b.chi_nhanh.map((k) => k.vai_tro).filter((v): v is string => !!v)];
      if (dung.some((v) => !vt.has(v))) throw new Loi(400, 'Vai trò không hợp lệ');
      // Không ai cấp được quyền, chi nhánh mà chính mình không có.
      // Hồ sơ của chính mình thì xét riêng ở dưới: các ô phân quyền phải giữ nguyên.
      if (!laChu && id !== x.nd.id) {
        const sauBot = (quyen: string[]) => [...quyen, ...b.quyen_them].filter((q) => !(b.quyen_bot as string[]).includes(q));
        const cap = sauBot(dung.flatMap((v) => vt.get(v)!.quyen));
        if (b.vai_tro === 'chu' || cap.some((q) => !x.nd.quyen.has(q))) throw new Loi(403, 'Không cấp được vai trò cao hơn vai trò của bạn');
        const duoc = cnQuanLy(x);
        if (b.chi_nhanh.some((k) => !duoc.includes(k.id))) throw new Loi(403, 'Không gán được chi nhánh bạn không quản lý');
        if (b.chi_nhanh.some((k) => vuotQuyen(x, k.id, sauBot(vt.get(k.vai_tro ?? b.vai_tro)!.quyen))))
          throw new Loi(403, 'Không cấp được vai trò cao hơn vai trò của bạn ở chi nhánh đó');
      }
      const o = {
        ten_dang_nhap: b.ten_dang_nhap,
        ten: b.ten,
        vai_tro: b.vai_tro,
        hoat_dong: b.hoat_dong,
        sdt: b.sdt,
        email: b.email,
        quyen_them: b.vai_tro === 'chu' ? [] : b.quyen_them,
        quyen_bot: b.vai_tro === 'chu' ? [] : b.quyen_bot,
        gio_vao: b.gio_vao && b.vai_tro !== 'chu' ? JSON.stringify(b.gio_vao) : null,
      };
      const k = Object.keys(o);
      let nid = id;
      if (id) {
        const cu = await suaDuoc(t, x, id, true);
        const [truoc] = await t.q<{ quyen_them: string[]; quyen_bot: string[]; gio_vao: Record<string, unknown> | null }>(
          'select quyen_them, quyen_bot, gio_vao from nguoi_dung where id = $1',
          [id],
        );
        const truocDay = phanQuyen({ ...truoc!, chi_nhanh: cu.chi_nhanh });
        const nay = phanQuyen({
          ...o,
          gio_vao: b.gio_vao,
          chi_nhanh: b.chi_nhanh.map((k) => ({ id: k.id, vai_tro: k.vai_tro === b.vai_tro ? null : k.vai_tro })),
        });
        if (id === x.nd.id && (!b.hoat_dong || b.vai_tro !== cu.vai_tro || (!laChu && nay !== truocDay)))
          throw vuong('Không tự khóa hoặc đổi vai trò, quyền, chi nhánh, giờ làm việc của chính mình');
        await t.q(
          `update nguoi_dung set ${k.map((n, i) => `${n} = $${i + 3}`).join(', ')}, mat_khau = coalesce($2, mat_khau), pin = case when $2::text is null then pin end where id = $1`,
          [id, mk, ...Object.values(o)],
        );
        await t.q('delete from nguoi_dung_chi_nhanh where nguoi_dung_id = $1', [id]);
        // Đổi mật khẩu hoặc khóa tài khoản: mọi máy bị đăng xuất và PIN trên các máy đó hết dùng được.
        if (mk || !b.hoat_dong) {
          await t.q('delete from phien where nguoi_dung_id = $1', [id]);
          // Đổi mật khẩu thì các máy đã duyệt vẫn giữ chỗ. Khóa tài khoản thì trả chỗ, làm lại phải xin mã.
          await t.q('delete from thiet_bi_nguoi where nguoi_dung_id = $1 and (o_may is null or not $2)', [id, b.hoat_dong]);
          await t.q('update thiet_bi_nguoi set pin_sai = greatest(pin_sai, $2::int) where nguoi_dung_id = $1', [id, SAI_TOI_DA]);
        }
        if (cu.vai_tro === 'chu' && b.vai_tro !== 'chu') await boMayThua(t, id, b.vai_tro);
        if (cu.vai_tro !== b.vai_tro || nay !== truocDay)
          await suKien(t, 'doi_quyen', `${x.nd.ten} đổi quyền của ${b.ten}`, { nguoi: id, nang: true });
      } else
        nid = (
          await t.q<{ id: string }>(
            `insert into nguoi_dung (mat_khau, ${k.join(', ')}) values ($1, ${k.map((_, i) => `$${i + 2}`).join(', ')}) returning id`,
            [mk, ...Object.values(o)],
          )
        )[0]!.id;
      for (const n of b.chi_nhanh)
        await t.q('insert into nguoi_dung_chi_nhanh (nguoi_dung_id, chi_nhanh_id, vai_tro) values ($1,$2,$3)', [
          nid,
          n.id,
          n.vai_tro === b.vai_tro ? null : n.vai_tro,
        ]);
      if (!id && b.tao_nhan_vien) {
        const cn = b.chi_nhanh[0]?.id ?? x.cn;
        const [n] = await t.q('insert into nhan_vien (ma, ten, sdt, email, chi_nhanh_id, nguoi_dung_id) values ($1,$2,$3,$4,$5,$6) returning id', [
          await layMa(t, 'NV'),
          b.ten,
          b.sdt,
          b.email,
          cn,
          nid,
        ]);
        for (const i of new Set([cn, ...b.chi_nhanh.map((k) => k.id)])) await t.q('insert into nhan_vien_chi_nhanh values ($1,$2)', [n!.id, i]);
      }
      await nhatKy(
        t,
        x,
        'nguoi_dung',
        `${id ? 'Sửa' : 'Thêm'} người dùng ${b.ten_dang_nhap} (${vt.get(b.vai_tro)!.ten})${id && mk ? ', đặt lại mật khẩu' : ''}${b.hoat_dong ? '' : ', ngừng hoạt động'}`,
      );
      return { id: nid };
    });
  };
  app.post('/api/nguoi-dung', async (c) => c.json(await luuNguoi(c, null)));
  app.put('/api/nguoi-dung/:id', async (c) => c.json(await luuNguoi(c, zId.parse(c.req.param('id')))));
  /** Mã đặt lại mật khẩu: dùng một lần, hết hạn sau 15 phút. Chỉ người cấp thấy mã, đúng một lần. */
  app.post('/api/nguoi-dung/:id/ma-dat-lai', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const id = zId.parse(c.req.param('id'));
    if (id === x.nd.id) throw vuong('Đổi mật khẩu của mình ở mục Tài khoản của tôi');
    const ma = maNgan(10);
    return c.json(
      await x.db.tx(async (t) => {
        await suaDuoc(t, x, id);
        const [n] = await t.q('select ten, ten_dang_nhap, hoat_dong from nguoi_dung where id = $1', [id]);
        if (!n?.hoat_dong) throw vuong('Tài khoản đang ngừng hoạt động. Hãy bật lại trước');
        await t.q('delete from dat_lai_mk where nguoi_dung_id = $1', [id]);
        await t.q(`insert into dat_lai_mk (nguoi_dung_id, bam, het_han, nguoi_tao_id) values ($1,$2, now() + interval '15 minutes', $3)`, [
          id,
          bamMa(ma),
          x.nd.id,
        ]);
        await nhatKy(t, x, 'nguoi_dung', `Cấp mã đặt lại mật khẩu cho ${n.ten_dang_nhap}`);
        await suKien(t, 'dat_lai_mat_khau', `${x.nd.ten} cấp mã đặt lại mật khẩu cho ${n.ten}`, { nguoi: id, nang: true });
        return { ten_dang_nhap: n.ten_dang_nhap, ma: `${ma.slice(0, 5)}-${ma.slice(5)}`, phut: 15 };
      }),
    );
  });
  /** Người mất điện thoại: chủ cửa hàng tắt xác thực hai bước để họ bật lại từ đầu. */
  app.post('/api/nguoi-dung/:id/bo-ma2', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const id = zId.parse(c.req.param('id'));
    if (id === x.nd.id) throw vuong('Hãy tắt xác thực hai bước của mình trong mục Tài khoản của tôi');
    await motLan(x, async (t) => {
      await suaDuoc(t, x, id);
      const [n] = await t.q(`update nguoi_dung set ma2_bat = false, ma2_khoa = null, ma2_sai = 0, ma_du_phong = '{}' where id = $1 returning ten`, [
        id,
      ]);
      await t.q('delete from phien where nguoi_dung_id = $1', [id]);
      await nhatKy(t, x, 'nguoi_dung', `Tắt xác thực hai bước của ${n?.ten}`);
      await suKien(t, 'ma2', `${x.nd.ten} tắt xác thực hai bước của ${n?.ten}`, { nguoi: id, nang: true });
    });
    return c.json({ ok: true });
  });

  // Chỉ xóa được người chưa làm gì; đã có thao tác thì phải giữ lại để tra lịch sử.
  app.delete('/api/nguoi-dung/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const id = zId.parse(c.req.param('id'));
    if (id === x.nd.id) throw vuong('Không tự xóa tài khoản của chính mình');
    await motLan(x, async (t) => {
      await suaDuoc(t, x, id);
      if ((await t.q('select 1 from nhat_ky where nguoi_dung_id = $1 limit 1', [id])).length)
        throw vuong('Người này đã dùng phần mềm nên phải giữ lại để tra lịch sử. Hãy bỏ dấu Được đăng nhập');
      await soatXoaNguoiDung(t, id);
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
    return c.json(
      await c
        .get('ctx')
        .db.q(
          `select v.*, (select count(distinct n.id)::int from nguoi_dung n left join nguoi_dung_chi_nhanh k on k.nguoi_dung_id = n.id where n.vai_tro = v.ma or k.vai_tro = v.ma) as so_nguoi from vai_tro v order by ma = 'chu' desc, ten`,
        ),
    );
  });
  /** Hai vai trò trùng tên thì lúc gán cho người dùng không biết chọn cái nào. */
  const canTenMoi = async (t: Tx, ten: string, tru: string | null) => {
    await t.q('lock table vai_tro in share row exclusive mode');
    const gon = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
    if ((await t.q<{ ma: string; ten: string }>('select ma, ten from vai_tro')).some((v) => v.ma !== tru && gon(v.ten) === gon(ten)))
      throw vuong('Tên vai trò đã có');
  };
  const zTen = z.string().trim().min(1, 'Chưa nhập tên vai trò').max(60);
  app.post('/api/vai-tro', async (c) => {
    const x = c.get('ctx');
    canChu(x);
    const b = await body(c, z.object({ ten: zTen, tu: z.string().nullish() }));
    return c.json(
      await motLan(x, async (t) => {
        await canTenMoi(t, b.ten, null);
        const quyen = b.tu ? (await t.q<{ quyen: Quyen[] }>('select quyen from vai_tro where ma = $1', [b.tu]))[0]?.quyen : [];
        if (!quyen) throw new Loi(404, 'Không thấy vai trò để sao chép');
        const goc =
          boDau(b.ten)
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'vai_tro';
        const ma = (await t.q('select 1 from vai_tro where ma = $1', [goc])).length ? `${goc}_${Date.now().toString(36)}` : goc;
        await t.q('insert into vai_tro (ma, ten, quyen) values ($1,$2,$3)', [ma, b.ten, quyen]);
        await nhatKy(t, x, 'nguoi_dung', `Thêm vai trò ${b.ten}`);
        return { ma };
      }),
    );
  });
  app.put('/api/vai-tro/:ma', async (c) => {
    const x = c.get('ctx');
    canChu(x);
    const ma = c.req.param('ma');
    const b = await body(c, z.object({ quyen: z.array(z.enum(MOI_QUYEN)).optional(), ten: zTen.optional() }));
    if (ma === 'chu' && b.quyen) throw vuong('Vai trò Chủ cửa hàng luôn có đủ quyền');
    return c.json(
      await motLan(x, async (t) => {
        if (b.ten) await canTenMoi(t, b.ten, ma);
        const [cu] = await t.q<{ quyen: Quyen[] }>('select quyen from vai_tro where ma = $1 for update', [ma]);
        const [r] = await t.q('update vai_tro set quyen = coalesce($2, quyen), ten = coalesce($3, ten) where ma = $1 returning ten', [
          ma,
          b.quyen ?? null,
          b.ten ?? null,
        ]);
        if (!cu || !r) throw new Loi(404, 'Không thấy vai trò');
        const ke = (chu: string, ds: Quyen[]) => (ds.length ? [`${chu} ${ds.map((q) => QUYEN[q]?.[1] ?? q).join('; ')}`] : []);
        const doi = b.quyen && [...ke('thêm', b.quyen.filter((q) => !cu.quyen.includes(q))), ...ke('bớt', cu.quyen.filter((q) => !b.quyen!.includes(q)))].join('; '); // biome-ignore format: gọn
        if (doi) await suKien(t, 'doi_quyen', `${x.nd.ten} đổi quyền của vai trò ${r.ten}: ${doi}`, { nguoi: x.nd.id, nang: true });
        if (doi) await nhatKy(t, x, 'nguoi_dung', `Đổi quyền vai trò ${r.ten}: ${doi}`);
        if (b.ten) await nhatKy(t, x, 'nguoi_dung', `Đổi tên vai trò thành ${r.ten}`);
        return { ok: true };
      }),
    );
  });
  app.delete('/api/vai-tro/:ma', async (c) => {
    const x = c.get('ctx');
    canChu(x);
    const ma = c.req.param('ma');
    if (['chu', 'quan_ly', 'ke_toan', 'thu_ngan', 'kho'].includes(ma)) throw vuong('Đây là vai trò có sẵn nên không xóa được');
    await motLan(x, async (t) => {
      if (
        (await t.q('select 1 from nguoi_dung where vai_tro = $1 union all select 1 from nguoi_dung_chi_nhanh where vai_tro = $1 limit 1', [ma]))
          .length
      )
        throw vuong('Vai trò này đang có người dùng. Hãy chuyển họ sang vai trò khác trước');
      const [r] = await t.q('delete from vai_tro where ma = $1 returning ten', [ma]);
      if (!r) throw new Loi(404, 'Không thấy vai trò');
      await nhatKy(t, x, 'nguoi_dung', `Xóa vai trò ${r.ten}`);
    });
    return c.json({ ok: true });
  });
}
