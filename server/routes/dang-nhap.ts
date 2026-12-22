import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Context, Hono, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import type { Db, Tx } from '../db.ts';
import { Loi } from '../loi.ts';
import { docThietLap, nhatKy, type Bien, type NguoiDung } from '../ngu-canh.ts';

const bamMk = promisify(scrypt) as (mk: string, muoi: string, dai: number) => Promise<Buffer>;
export async function taoMatKhau(mk: string) {
  const muoi = randomBytes(16).toString('hex');
  return `${muoi}:${(await bamMk(mk, muoi, 32)).toString('hex')}`;
}
export async function dungMatKhau(mk: string, luu: string) {
  const [muoi, h] = luu.split(':');
  return timingSafeEqual(await bamMk(mk, muoi!, 32), Buffer.from(h!, 'hex'));
}
const bamPhien = (s: string) => createHash('sha256').update(s).digest('hex');
const COOKIE = 'phien';
const SAI_TOI_DA = 5;

/** Người dùng tại một chi nhánh: vai trò của chi nhánh đó (hoặc vai trò chung), cộng quyền thêm, trừ quyền bớt. */
async function docNguoi(t: Tx, id: string, xin?: string): Promise<NguoiDung> {
  const [n] = await t.q('select n.*, v.quyen from nguoi_dung n join vai_tro v on v.ma = n.vai_tro where n.id = $1', [id]);
  const laChu = n!.vai_tro === 'chu';
  const cn = await t.q<{ id: string; ten: string; quyen: string[] }>(
    `select c.id, c.ten, coalesce(v.quyen, $3::text[]) as quyen from chi_nhanh c left join nguoi_dung_chi_nhanh x on x.chi_nhanh_id = c.id and x.nguoi_dung_id = $1 left join vai_tro v on v.ma = x.vai_tro
      where c.hoat_dong and ($2 or x.nguoi_dung_id is not null) order by c.tao_luc, c.ten`, [id, laChu, n!.quyen]);
  for (const c of cn) c.quyen = laChu ? n!.quyen : [...new Set([...c.quyen, ...n!.quyen_them])].filter((q) => !n!.quyen_bot.includes(q));
  return { id, ten: n!.ten, tenDangNhap: n!.ten_dang_nhap, vaiTro: n!.vai_tro, quyen: new Set((cn.find((c) => c.id === xin) ?? cn[0])?.quyen ?? []), chiNhanh: cn };
}

/** Giờ được vào theo thứ trong tuần (0 là chủ nhật), giờ Việt Nam. Trống: không giới hạn. */
export function trongGio(gio: Record<string, [string, string]> | null, luc = new Date()) {
  if (!gio) return true;
  const vn = new Date(luc.getTime() + 7 * 3600_000);
  const g = gio[vn.getUTCDay()];
  const nay = vn.toISOString().slice(11, 16);
  return !!g && nay >= g[0] && nay <= g[1];
}

/** Mọi route sau bước này đều cần phiên hợp lệ và chi nhánh được gán. */
export const batDangNhap = (db: Db): MiddlewareHandler<Bien> => async (c, next) => {
  const ma = getCookie(c, COOKIE);
  const [p] = ma
    ? await db.q('select p.nguoi_dung_id, n.gio_vao, n.vai_tro from phien p join nguoi_dung n on n.id = p.nguoi_dung_id and n.hoat_dong where p.bam = $1 and p.het_han > now()', [bamPhien(ma)])
    : [];
  if (!p) throw new Loi(401, 'Bạn cần đăng nhập');
  if (p.vai_tro !== 'chu' && !trongGio(p.gio_vao)) throw new Loi(401, 'Đã hết giờ được dùng phần mềm của tài khoản này');
  const xin = c.req.header('x-chi-nhanh');
  const nd = await docNguoi(db, p.nguoi_dung_id, xin);
  const cn = xin || nd.chiNhanh[0]?.id;
  if (!cn || !nd.chiNhanh.some((x) => x.id === cn)) throw new Loi(403, 'Bạn không được làm việc ở chi nhánh này');
  c.set('ctx', { db, nd, cn });
  await next();
};

export function routeDangNhap(app: Hono<Bien>, db: Db) {
  app.post('/api/dang-nhap', async (c) => {
    const b = z.object({ ten_dang_nhap: z.string().trim().toLowerCase().min(1).max(60), mat_khau: z.string().min(1).max(200), duy_tri: z.boolean().default(false) }).parse(await c.req.json());
    const [n] = await db.q('select * from nguoi_dung where ten_dang_nhap = $1', [b.ten_dang_nhap]);
    if (n?.khoa_den && n.khoa_den > new Date()) throw new Loi(403, 'Đăng nhập sai nhiều lần. Hãy thử lại sau 5 phút');
    const dung = await dungMatKhau(b.mat_khau, n?.mat_khau ?? '00:' + '00'.repeat(32));
    if (!n || !dung) {
      if (n) {
        await db.q(`update nguoi_dung set sai_lien_tiep = case when sai_lien_tiep + 1 >= $2 then 0 else sai_lien_tiep + 1 end,
                      khoa_den = case when sai_lien_tiep + 1 >= $2 then now() + interval '5 minutes' else khoa_den end where id = $1`, [n.id, SAI_TOI_DA]);
      }
      throw new Loi(401, 'Tên đăng nhập hoặc mật khẩu chưa đúng');
    }
    if (!n.hoat_dong) throw new Loi(403, 'Tài khoản đã ngừng hoạt động');
    if (n.vai_tro !== 'chu' && !trongGio(n.gio_vao)) throw new Loi(403, 'Ngoài giờ được dùng phần mềm của tài khoản này');
    const ma = randomBytes(32).toString('base64url');
    const giay = b.duy_tri ? 30 * 86400 : 12 * 3600;
    await db.tx(async (t) => {
      await t.q('update nguoi_dung set sai_lien_tiep = 0, khoa_den = null where id = $1', [n.id]);
      await t.q('delete from phien where het_han < now()');
      await t.q(`insert into phien (bam, nguoi_dung_id, het_han) values ($1, $2, now() + make_interval(secs => $3))`, [bamPhien(ma), n.id, giay]);
      await nhatKy(t, { nd: { id: n.id } }, 'dang_nhap', `${n.ten} đăng nhập`);
    });
    setCookie(c, COOKIE, ma, { httpOnly: true, sameSite: 'Strict', path: '/', secure: laHttps(c), ...(b.duy_tri ? { maxAge: giay } : {}) });
    return c.json({ ok: true });
  });

  app.post('/api/dang-xuat', async (c) => {
    const ma = getCookie(c, COOKIE);
    if (ma) await db.q('delete from phien where bam = $1', [bamPhien(ma)]);
    setCookie(c, COOKIE, '', { path: '/', maxAge: 0 });
    return c.json({ ok: true });
  });
}

const laHttps = (c: Context) => new URL(c.req.url).protocol === 'https:' || c.req.header('x-forwarded-proto') === 'https';

export function routeToi(app: Hono<Bien>) {
  app.get('/api/toi', async (c) => {
    const { nd, db } = c.get('ctx');
    return c.json({ id: nd.id, ten: nd.ten, ten_dang_nhap: nd.tenDangNhap, vai_tro: nd.vaiTro, quyen: [...nd.quyen], chi_nhanh: nd.chiNhanh.map(({ id, ten }) => ({ id, ten })), thiet_lap: await docThietLap(db) });
  });
  app.post('/api/doi-mat-khau', async (c) => {
    const { nd, db } = c.get('ctx');
    const b = z.object({ cu: z.string(), moi: z.string().min(8, 'Mật khẩu mới phải từ 8 ký tự').max(200) }).parse(await c.req.json());
    const [n] = await db.q('select mat_khau from nguoi_dung where id = $1', [nd.id]);
    if (!(await dungMatKhau(b.cu, n!.mat_khau))) throw new Loi(400, 'Mật khẩu đang dùng chưa đúng');
    const moi = await taoMatKhau(b.moi);
    await db.tx(async (t) => {
      await t.q('update nguoi_dung set mat_khau = $2 where id = $1', [nd.id, moi]);
      await t.q('delete from phien where nguoi_dung_id = $1 and bam <> $2', [nd.id, bamPhien(getCookie(c, COOKIE)!)]);
    });
    return c.json({ ok: true });
  });
}
