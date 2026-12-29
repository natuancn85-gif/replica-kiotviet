// Đăng nhập, phiên, PIN, xác thực hai bước, đặt lại mật khẩu.
// Mã vào (cookie `phien`) sống 15 phút. Mã làm mới (cookie `lam_moi`) dùng một lần rồi đổi mã khác; dùng lại mã cũ thì hủy cả phiên.
import type { Context, Hono, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { ipBiChan, ipSai, SAI_TOI_DA, suKien } from '../an-ninh.ts';
import type { CauHinh } from '../cau-hinh.ts';
import { diaChiMang } from '../chan.ts';
import { canTranhChu } from '../che-do-thu.ts';
import type { Db, Tx } from '../db.ts';
import { demSai, hoiMatKhau, mayQuen } from '../hoi-mat-khau.ts';
import { Loi, sai, vuong } from '../loi.ts';
import {
  bamGia,
  bamMa,
  canBamLai,
  dungMatKhau,
  giaiMa,
  khoa2Buoc,
  khop2Buoc,
  kiemMatKhau,
  kiemPin,
  MK_THU,
  maHoa,
  maMoi,
  maNgan,
  taoMatKhau,
} from '../mat-khau.ts';
import {
  baoDuMay,
  canVuaXin,
  conDuocDung,
  DANG_XUAT_XA,
  doiDau,
  duyetMay,
  guiMaChoChu,
  type KetQuaMay,
  khopMa,
  MAY_DA_DUYET,
  xinVao,
} from '../may.ts';
import { type Bien, docThietLap, type NguoiDung, nhatKy } from '../ngu-canh.ts';
import { xepHang } from '../xep-hang.ts';
import { body, type C, zId } from './chung.ts';

const VAO_GIAY = 15 * 60;
/** Vai trò phải bật xác thực hai bước khi chạy thật. */
export const VAI_TRO_2_BUOC = ['chu', 'quan_ly', 'ke_toan'];
const DUOC_KHI_CHUA_MA2 = new Set(['/api/toi', '/api/toi/ma2/bat-dau', '/api/toi/ma2/bat', '/api/doi-mat-khau']);

/**
 * Mật khẩu đã đổi thì PIN cũ hết dùng được. Các máy khác của người này phải vào lại bằng mật khẩu một lần rồi mới dùng PIN mới.
 * Dòng của máy vẫn giữ, để app còn nhận ra máy quen.
 */
async function boPin(t: Tx, nguoi: string, mayDangDung: string | null) {
  await t.q('update nguoi_dung set pin = null where id = $1', [nguoi]);
  // Máy lạ đang chờ mã cũng phải gõ lại mật khẩu mới.
  await t.q(
    'update thiet_bi_nguoi set pin_sai = greatest(pin_sai, $3::int), ma_xin = null, xin_luc = null where nguoi_dung_id = $1 and thiet_bi_id is distinct from $2::uuid',
    [nguoi, mayDangDung, SAI_TOI_DA],
  );
}

type GioVao = Record<string, [string, string]> | null;
/** Dòng của bảng nguoi_dung, những ô cần khi đăng nhập. */
interface BangNguoiDung {
  id: string;
  ten: string;
  ten_dang_nhap: string;
  mat_khau: string;
  vai_tro: string;
  hoat_dong: boolean;
  khoa_den: Date | null;
  gio_vao: GioVao;
  pin: string | null;
  ma2_khoa: string | null;
  ma2_bat: boolean;
  ma2_buoc: number;
  ma2_sai: number;
}

/** Người dùng tại một chi nhánh: vai trò của chi nhánh đó (hoặc vai trò chung), cộng quyền thêm, trừ quyền bớt. */
async function docNguoi(t: Tx, id: string, xin?: string): Promise<NguoiDung> {
  const [n] = await t.q<{ ten: string; ten_dang_nhap: string; vai_tro: string; quyen: string[]; quyen_them: string[]; quyen_bot: string[] }>(
    'select n.*, v.quyen from nguoi_dung n join vai_tro v on v.ma = n.vai_tro where n.id = $1',
    [id],
  );
  if (!n) throw new Loi(401, 'Bạn cần đăng nhập');
  const laChu = n.vai_tro === 'chu';
  const cn = await t.q<{ id: string; ten: string; quyen: string[] }>(
    `select c.id, c.ten, coalesce(v.quyen, $3::text[]) as quyen from chi_nhanh c left join nguoi_dung_chi_nhanh x on x.chi_nhanh_id = c.id and x.nguoi_dung_id = $1 left join vai_tro v on v.ma = x.vai_tro
      where c.hoat_dong and ($2 or x.nguoi_dung_id is not null) order by c.tao_luc, c.ten`,
    [id, laChu, n.quyen],
  );
  for (const c of cn) c.quyen = laChu ? n.quyen : [...new Set([...c.quyen, ...n.quyen_them])].filter((q) => !n.quyen_bot.includes(q));
  return {
    id,
    ten: n.ten,
    tenDangNhap: n.ten_dang_nhap,
    vaiTro: n.vai_tro,
    quyen: new Set((cn.find((c) => c.id === xin) ?? cn[0])?.quyen ?? []),
    chiNhanh: cn,
  };
}

/** Giờ được vào theo thứ trong tuần (0 là chủ nhật), giờ Việt Nam. Trống: không giới hạn. */
export function trongGio(gio: GioVao, luc = new Date()) {
  if (!gio) return true;
  const vn = new Date(luc.getTime() + 7 * 3600_000);
  const g = gio[vn.getUTCDay()];
  const nay = vn.toISOString().slice(11, 16);
  return !!g && nay >= g[0] && nay <= g[1];
}

/** Mọi route sau bước này đều cần phiên hợp lệ và chi nhánh được gán. */
export const batDangNhap =
  (db: Db, ch: CauHinh): MiddlewareHandler<Bien> =>
  async (c, next) => {
    const ma = getCookie(c, 'phien');
    const [p] = ma
      ? await db.q<{
          id: string;
          nguoi_dung_id: string;
          thiet_bi_id: string | null;
          gio_vao: GioVao;
          vai_tro: string;
          ma2_bat: boolean;
        }>(
          `select p.id, p.nguoi_dung_id, p.thiet_bi_id, n.gio_vao, n.vai_tro, n.ma2_bat from phien p join nguoi_dung n on n.id = p.nguoi_dung_id and n.hoat_dong where p.bam_vao = $1 and p.vao_het > now() and p.het_han > now() and (not $2 or ${MAY_DA_DUYET})`,
          [bamMa(ma), ch.gioiHanMay],
        )
      : [];
    if (!p) throw new Loi(401, 'Bạn cần đăng nhập');
    // Thẻ khác của trình duyệt vừa đổi sang người khác: màn này vẫn là của người trước, lệnh của nó không được mang tên người mới.
    const lam = c.req.header('x-nguoi-lam');
    if (lam && lam !== p.nguoi_dung_id) throw new Loi(401, 'Trình duyệt này vừa đổi sang người khác. Hãy đăng nhập lại');
    if (p.vai_tro !== 'chu' && !trongGio(p.gio_vao)) throw new Loi(401, 'Đã hết giờ được dùng phần mềm của tài khoản này');
    const canMa2 = ch.moiTruong === 'that' && !ch.cheDoThu && VAI_TRO_2_BUOC.includes(p.vai_tro) && !p.ma2_bat;
    if (canMa2 && !DUOC_KHI_CHUA_MA2.has(c.req.path)) throw new Loi(403, 'Tài khoản này phải bật xác thực hai bước trước khi làm việc');
    const xin = c.req.header('x-chi-nhanh');
    const nd = await docNguoi(db, p.nguoi_dung_id, xin);
    const cn = xin || nd.chiNhanh[0]?.id;
    if (!cn || !nd.chiNhanh.some((x) => x.id === cn)) throw new Loi(403, 'Bạn không được làm việc ở chi nhánh này');
    const kl = c.req.header('x-khoa-lap');
    const khoaLenh = kl && c.req.method !== 'GET' ? { khoa: zId.parse(kl), duong: `${c.req.method} ${c.req.path}` } : undefined;
    c.set('ctx', { db, nd, cn, khoaLenh, phien: p.id, thietBi: p.thiet_bi_id, canMa2, ma2: p.ma2_bat });
    await next();
  };

export function routeDangNhap(app: Hono<Bien>, db: Db, ch: CauHinh) {
  const https = (c: Context) =>
    ch.moiTruong === 'that' || new URL(c.req.url).protocol === 'https:' || (ch.tinProxy && c.req.header('x-forwarded-proto') === 'https');
  const datCookie = (c: Context, ten: string, v: string, path: string, giay?: number) =>
    setCookie(c, ten, v, { httpOnly: true, sameSite: 'Strict', path, secure: https(c), ...(giay === undefined ? {} : { maxAge: giay }) });
  const boPhien = (c: Context) => {
    datCookie(c, 'phien', '', '/', 0);
    datCookie(c, 'lam_moi', '', '/api/lam-moi', 0);
  };
  const ipCua = (c: Context) => diaChiMang(c, ch.tinProxy);

  const capPhien = async (t: Tx, c: Context, nguoi: string, thietBi: string, duyTri: boolean) => {
    const [vao, moi] = [maMoi(), maMoi()];
    const giay = duyTri ? 30 * 86400 : 12 * 3600;
    await t.q('delete from phien where het_han < now()');
    await t.q(
      `insert into phien (nguoi_dung_id, thiet_bi_id, bam_vao, vao_het, bam_moi, het_han, duy_tri, ip) values ($1,$2,$3, now() + make_interval(secs => $4), $5, now() + make_interval(secs => $6), $7, $8)`,
      [nguoi, thietBi, bamMa(vao), VAO_GIAY, bamMa(moi), giay, duyTri, ipCua(c)],
    );
    return () => {
      datCookie(c, 'phien', vao, '/', duyTri ? giay : undefined);
      datCookie(c, 'lam_moi', moi, '/api/lam-moi', duyTri ? giay : undefined);
    };
  };

  /** Máy này đã từng đăng nhập bằng mật khẩu đầy đủ chưa. */
  const mayNay = async (t: Tx, c: Context) => {
    const ma = getCookie(c, 'may');
    return ma ? (await t.q<{ id: string }>('select id from thiet_bi where bam = $1 or bam_cu = $1', [bamMa(ma)]))[0]?.id : undefined;
  };

  /** Máy đã duyệt nhận dấu mới, dùng thêm một năm, mỗi lần vào. Trả về dấu mới để đặt cookie khi giao dịch đã xong. */
  const vaoMay = async (t: Tx, c: Context, nguoi: string, thietBi: string) => {
    const cu = ch.gioiHanMay ? getCookie(c, 'may') : undefined;
    if (!cu) return undefined;
    return doiDau(t, { nguoi, thietBi, ip: ipCua(c), may: tenMay(c.req.header('user-agent') ?? '') }, ch.khoaMaHoa, cu);
  };

  const giuMay = (c: Context, moi?: string) => {
    const ma = moi ?? getCookie(c, 'may');
    if (ma) datCookie(c, 'may', ma, '/api', 365 * 86400);
  };

  /** Kiểm mã hai bước hoặc mã dự phòng. Mã đúng thì đánh dấu đã dùng ngay, nên không dùng lại được. */
  const kiemMa2 = async (n: BangNguoiDung, ma: string, ip: string) => {
    // Đếm trước khi so mã: nhiều yêu cầu gửi cùng lúc cũng không thử được quá số lần cho phép.
    const [s] = await db.q<{ ma2_sai: number }>('update nguoi_dung set ma2_sai = ma2_sai + 1 where id = $1 and ma2_sai < $2 returning ma2_sai', [
      n.id,
      SAI_TOI_DA * 2,
    ]);
    if (!s) throw new Loi(403, 'Mã xác thực sai quá nhiều lần. Hãy dùng mã dự phòng hoặc nhờ chủ cửa hàng đặt lại');
    const du = bamMa(ma.toUpperCase().replace(/[^A-Z0-9]/g, ''));
    const [phu] = await db.q(
      'update nguoi_dung set ma_du_phong = array_remove(ma_du_phong, $2), ma2_sai = 0 where id = $1 and $2 = any(ma_du_phong) returning id',
      [n.id, du],
    );
    if (phu) {
      await suKien(db, 'ma2', `${n.ten} đăng nhập bằng mã dự phòng`, { nguoi: n.id, ip, nang: true });
      return;
    }
    const buoc = s.ma2_sai <= SAI_TOI_DA && /^\d{6}$/.test(ma) ? khop2Buoc(giaiMa(n.ma2_khoa!, ch.khoaMaHoa), ma, n.ma2_buoc) : null;
    // Điều kiện ma2_buoc < bước này chặn hai máy cùng dùng một mã một lúc.
    if (
      buoc !== null &&
      (await db.q('update nguoi_dung set ma2_buoc = $2, ma2_sai = 0 where id = $1 and ma2_buoc < $2 returning id', [n.id, buoc])).length
    )
      return;
    if (s.ma2_sai === SAI_TOI_DA)
      await suKien(db, 'khoa_tam', `Mã xác thực hai bước của ${n.ten} sai ${SAI_TOI_DA} lần. Chỉ còn nhận mã dự phòng`, {
        nguoi: n.id,
        ip,
        nang: true,
      });
    throw new Loi(
      401,
      s.ma2_sai >= SAI_TOI_DA
        ? 'Mã xác thực sai nhiều lần. Hãy nhập một mã dự phòng'
        : 'Mã xác thực chưa đúng hoặc đã dùng rồi. Hãy đợi mã mới trong ứng dụng',
    );
  };

  /** Lúc thử thì không hỏi mã hai bước của ai, nhưng mã đã cài vẫn giữ để dùng lại khi hết thử. */
  const coMa2 = (n: BangNguoiDung) => n.ma2_bat && !ch.cheDoThu;
  /** Còn phải hỏi mã hai bước thì trả true. Có mã rồi thì kiểm luôn, sai là báo lỗi. */
  const thieuMa2 = async (n: BangNguoiDung, ma: string | null | undefined, ip: string) => {
    if (!coMa2(n)) return false;
    if (!ma) return true;
    await kiemMa2(n, ma, ip);
    return false;
  };

  const zVao = z.object({
    ten_dang_nhap: z.string().trim().toLowerCase().min(1, 'Chưa nhập tên đăng nhập').max(60),
    mat_khau: z.string().min(1, 'Chưa nhập mật khẩu').max(200),
    duy_tri: z.boolean().default(false),
    ma2: z.string().trim().max(20).nullish(),
  });
  app.post('/api/dang-nhap', async (c) => {
    const b = await body(c, zVao);
    return xepHang(b.ten_dang_nhap, () => vaoBangMatKhau(c, b));
  });
  /** So mật khẩu và đếm lần sai. Trả về người vào và máy này có phải máy quen của họ không. */
  const soMatKhauVao = async (c: Context, b: z.infer<typeof zVao>, ip: string) => {
    if (await ipBiChan(db, ip)) throw new Loi(429, 'Có quá nhiều lần đăng nhập sai từ mạng này. Hãy đợi 15 phút rồi thử lại');
    const [n] = await db.q<BangNguoiDung>('select * from nguoi_dung where ten_dang_nhap = $1', [b.ten_dang_nhap]);
    const may = await mayNay(db, c);
    const quen = n && (await mayQuen(db, n.id, may));
    const khoaDen = quen ? quen.mk_khoa_den : n?.khoa_den;
    const khoa = khoaDen && khoaDen > new Date();
    const dung = await dungMatKhau(b.mat_khau, n?.mat_khau ?? (await bamGia()));
    if (khoa) throw new Loi(403, 'Đăng nhập sai nhiều lần. Hãy thử lại sau 5 phút, hoặc vào từ máy bạn vẫn dùng');
    if (!n || !dung) {
      await ipSai(db, ip);
      if (n) {
        if (await demSai(db, n.id, quen ? may : undefined))
          await suKien(
            db,
            'sai_mat_khau',
            `Tài khoản ${n.ten_dang_nhap} nhập sai mật khẩu ${SAI_TOI_DA} lần, khóa tạm 5 phút trên ${quen ? 'máy đó' : 'các máy chưa từng dùng tài khoản này'}`,
            { nguoi: n.id, ip, nang: true },
          );
      }
      throw new Loi(401, 'Tên đăng nhập hoặc mật khẩu chưa đúng');
    }
    return { n, quen: !!quen };
  };
  /** Tin báo cho chủ, không bắt người đăng nhập đợi Zalo trả lời. */
  const baoNgam = (kq: KetQuaMay) => void guiMaChoChu(db, ch.khoaMaHoa, kq).catch(() => undefined);
  const vaoBangMatKhau = async (c: Context, b: z.infer<typeof zVao>) => {
    const ip = ipCua(c);
    const { n, quen } = await soMatKhauVao(c, b, ip);
    if (b.mat_khau === MK_THU && !ch.cheDoThu)
      throw new Loi(403, 'Mật khẩu 123456 chỉ dùng được lúc thử. Hãy bấm Quên mật khẩu và xin chủ cửa hàng mã đặt lại');
    if (!n.hoat_dong) throw new Loi(403, 'Tài khoản đã ngừng hoạt động');
    if (n.vai_tro !== 'chu' && !trongGio(n.gio_vao)) throw new Loi(403, 'Ngoài giờ được dùng phần mềm của tài khoản này');
    if (await thieuMa2(n, b.ma2, ip)) return c.json({ can_ma2: true });
    const bamMoi = canBamLai(n.mat_khau) ? await taoMatKhau(b.mat_khau) : null;
    const tenM = tenMay(c.req.header('user-agent') ?? '');
    let mayMoi: string | undefined;
    const vaoTrongTx = async (t: Tx): Promise<{ xong?: () => void; kq: KetQuaMay }> => {
      if (bamMoi) await t.q('update nguoi_dung set mat_khau = $2 where id = $1', [n.id, bamMoi]);
      // Vào từ máy quen thì giữ nguyên số lần sai của máy lạ, để người đang dò không được đếm lại từ đầu.
      if (!quen) await t.q('update nguoi_dung set sai_lien_tiep = 0, khoa_den = null where id = $1', [n.id]);
      let may = await mayNay(t, c);
      if (!may) {
        mayMoi = maMoi();
        [{ id: may }] = (await t.q<{ id: string }>('insert into thiet_bi (bam, ten) values ($1,$2) returning id', [bamMa(mayMoi), tenM])) as [
          { id: string },
        ];
      }
      const [tung] = await t.q('select 1 from thiet_bi_nguoi where nguoi_dung_id = $1 limit 1', [n.id]);
      await t.q(
        'insert into thiet_bi_nguoi (thiet_bi_id, nguoi_dung_id) values ($1,$2) on conflict (thiet_bi_id, nguoi_dung_id) do update set pin_sai = 0, mk_sai = 0, mk_khoa_den = null',
        [may, n.id],
      );
      let kq: KetQuaMay = { duoc: true };
      if (ch.gioiHanMay) {
        kq = await xinVao(t, ch.khoaMaHoa, { thietBi: may as string, nguoi: n.id, may: tenM, ip, ma2: coMa2(n), dangThu: !!ch.cheDoThu });
        if (!kq.duoc) return { kq };
      } else if (!quen && tung) await suKien(t, 'may_la', `${n.ten} đăng nhập lần đầu trên máy ${tenM}`, { nguoi: n.id, ip, nang: true });
      await nhatKy(t, { nd: { id: n.id } }, 'dang_nhap', `${n.ten} đăng nhập`);
      mayMoi ??= await vaoMay(t, c, n.id, may as string);
      await t.q('update thiet_bi set dung_luc = now() where id = $1', [may]);
      return { kq, xong: await capPhien(t, c, n.id, may as string, b.duy_tri) };
    };
    const { xong, kq } = await db.tx(vaoTrongTx).catch(async (e) => {
      if (coMa2(n) && e instanceof Loi && e.trangThai === 409) baoNgam(await db.tx((t) => baoDuMay(t, { nguoi: n.id, ten: n.ten, may: tenM, ip })));
      throw e;
    });
    giuMay(c, mayMoi);
    if (!xong) return c.json({ cho_ma_may: true, nguoi_dung_id: n.id, da_gui_zalo: await guiMaChoChu(db, ch.khoaMaHoa, kq) });
    baoNgam(kq);
    xong();
    return c.json({ ok: true, co_pin: !!n.pin });
  };

  // ---------------------------------------------------------------- máy lạ: gõ mã chủ cửa hàng đọc cho
  const zMayCho = z.object({ nguoi_dung_id: zId, ma: z.string().trim().max(10), duy_tri: z.boolean().default(false) });
  const mayDangXin = async (c: Context, nguoi: string) => {
    const thietBi = ch.gioiHanMay ? await mayNay(db, c) : undefined;
    if (!thietBi) throw new Loi(401, 'Hãy đăng nhập lại từ đầu');
    const m = { thietBi, nguoi, ip: ipCua(c), may: tenMay(c.req.header('user-agent') ?? '') };
    await canVuaXin(db, m);
    return m;
  };
  app.post('/api/may-moi/ma', async (c) => {
    const b = await body(c, zMayCho);
    const m = await mayDangXin(c, b.nguoi_dung_id);
    const maXin = await khopMa(db, ch.khoaMaHoa, m, b.ma);
    const { dau, xong } = await db.tx(async (t) => {
      await duyetMay(t, { ...m, maXin });
      const [n] = await t.q<BangNguoiDung>('select * from nguoi_dung where id = $1', [m.nguoi]);
      if (n?.vai_tro !== 'chu' && !trongGio(n?.gio_vao ?? null)) throw new Loi(403, 'Ngoài giờ được dùng phần mềm của tài khoản này');
      await nhatKy(t, { nd: { id: m.nguoi } }, 'dang_nhap', `${n?.ten} đăng nhập trên máy mới ${m.may} bằng mã chủ cửa hàng đọc`);
      return { dau: await vaoMay(t, c, m.nguoi, m.thietBi), xong: await capPhien(t, c, m.nguoi, m.thietBi, b.duy_tri) };
    });
    giuMay(c, dau);
    xong();
    return c.json({ ok: true });
  });
  app.post('/api/may-moi/gui-lai', async (c) => {
    const b = await body(c, zMayCho.pick({ nguoi_dung_id: true }));
    const m = await mayDangXin(c, b.nguoi_dung_id);
    const kq = await db.tx((t) => xinVao(t, ch.khoaMaHoa, m));
    return c.json({ ok: true, da_gui_zalo: await guiMaChoChu(db, ch.khoaMaHoa, kq) });
  });

  /** Ai đã đăng nhập trên máy này và có PIN, để vào nhanh. Máy lạ thì danh sách trống. */
  app.get('/api/may-nay', async (c) => {
    const may = await mayNay(db, c);
    return c.json(
      may
        ? await db.q(
            `select n.id, n.ten from thiet_bi_nguoi m join nguoi_dung n on n.id = m.nguoi_dung_id where m.thiet_bi_id = $1 and n.hoat_dong and n.pin is not null and m.pin_sai < $2 and (not $3 or m.o_may is not null) order by n.ten`,
            [may, SAI_TOI_DA, ch.gioiHanMay],
          )
        : [],
    );
  });
  app.post('/api/dang-nhap-pin', async (c) => {
    const b = await body(c, z.object({ nguoi_dung_id: zId, pin: z.string().max(6), ma2: z.string().trim().max(20).nullish() }));
    const may = await mayNay(db, c);
    const ip = ipCua(c);
    // Tăng số lần sai trước khi so mã, để nhiều yêu cầu cùng lúc không vượt được giới hạn.
    const [n] = may
      ? await db.q<BangNguoiDung & { pin: string; lan: number }>(
          'update thiet_bi_nguoi m set pin_sai = pin_sai + 1 from nguoi_dung n where n.id = m.nguoi_dung_id and m.thiet_bi_id = $1 and m.nguoi_dung_id = $2 and m.pin_sai < $3 and n.hoat_dong and n.pin is not null and (not $4 or m.o_may is not null) returning n.*, m.pin_sai as lan',
          [may, b.nguoi_dung_id, SAI_TOI_DA, ch.gioiHanMay],
        )
      : [];
    if (!n) throw new Loi(401, 'Máy này cần đăng nhập lại bằng mật khẩu');
    if (!(await dungMatKhau(b.pin, n.pin))) {
      if (n.lan >= SAI_TOI_DA)
        await suKien(db, 'khoa_tam', `${n.ten} nhập sai PIN ${SAI_TOI_DA} lần, máy này phải dùng mật khẩu đầy đủ`, { nguoi: n.id, ip, nang: true });
      throw new Loi(401, n.lan >= SAI_TOI_DA ? 'PIN sai nhiều lần. Hãy đăng nhập bằng mật khẩu' : `PIN chưa đúng, còn ${SAI_TOI_DA - n.lan} lần thử`);
    }
    if (n.vai_tro !== 'chu' && !trongGio(n.gio_vao)) throw new Loi(403, 'Ngoài giờ được dùng phần mềm của tài khoản này');
    await db.q('update thiet_bi_nguoi set pin_sai = 0 where thiet_bi_id = $1 and nguoi_dung_id = $2', [may, n.id]);
    // PIN chỉ thay cho mật khẩu, không thay cho bước xác thực thứ hai.
    if (await thieuMa2(n, b.ma2, ip)) return c.json({ can_ma2: true });
    const { dau, xong } = await db.tx(async (t) => {
      await nhatKy(t, { nd: { id: n.id } }, 'dang_nhap', `${n.ten} vào nhanh bằng PIN`);
      const dau = await vaoMay(t, c, n.id, may as string);
      await t.q('update thiet_bi set dung_luc = now() where id = $1', [may]);
      return { dau, xong: await capPhien(t, c, n.id, may as string, false) };
    });
    giuMay(c, dau);
    xong();
    return c.json({ ok: true });
  });

  app.post('/api/lam-moi', async (c) => {
    const ma = getCookie(c, 'lam_moi');
    const bam = bamMa(ma ?? '');
    const [vao, moi] = [maMoi(), maMoi()];
    const kq = await db.tx(async (t) => {
      const [p] = await t.q<{ id: string; duy_tri: boolean; con: number }>(
        `select p.id, p.duy_tri, extract(epoch from p.het_han - now())::int as con from phien p join nguoi_dung n on n.id = p.nguoi_dung_id and n.hoat_dong where p.bam_moi = $1 and p.het_han > now() and (not $2 or ${MAY_DA_DUYET}) for update of p`,
        [bam, ch.gioiHanMay],
      );
      if (p) {
        await t.q('insert into phien_ma_cu (bam, phien_id) values ($1,$2)', [bam, p.id]);
        await t.q('update phien set bam_vao = $2, vao_het = now() + make_interval(secs => $3), bam_moi = $4, dung_luc = now() where id = $1', [
          p.id,
          bamMa(vao),
          VAO_GIAY,
          bamMa(moi),
        ]);
        return p;
      }
      const [cu] = await t.q<{ id: string; nguoi_dung_id: string; ten: string }>(
        'delete from phien p using phien_ma_cu m, nguoi_dung n where m.bam = $1 and p.id = m.phien_id and n.id = p.nguoi_dung_id returning p.id, p.nguoi_dung_id, n.ten',
        [bam],
      );
      if (cu)
        await suKien(
          t,
          'ma_lam_moi_dung_lai',
          `Mã phiên cũ của ${cu.ten} bị dùng lại. Phiên đã hủy, hãy đăng nhập lại và đổi mật khẩu nếu không phải bạn`,
          { nguoi: cu.nguoi_dung_id, ip: ipCua(c), nang: true },
        );
      return null;
    });
    if (!kq) {
      boPhien(c);
      // Trình duyệt nói ai dùng máy này lần cuối. Người đó không còn được dùng máy thì bảo trình duyệt xóa dữ liệu đã lưu; phiên chỉ hết hạn thì giữ để còn bán lúc mất mạng.
      const nguoi = zId.safeParse(c.req.header('x-nguoi'));
      const xoa_luu = nguoi.success && !(await conDuocDung(db, await mayNay(db, c), nguoi.data, ch.gioiHanMay));
      return c.json({ loi: 'Phiên đã hết. Hãy đăng nhập lại', xoa_luu }, 401);
    }
    datCookie(c, 'phien', vao, '/', kq.duy_tri ? kq.con : undefined);
    datCookie(c, 'lam_moi', moi, '/api/lam-moi', kq.duy_tri ? kq.con : undefined);
    return c.json({ ok: true });
  });

  app.post('/api/dang-xuat', async (c) => {
    const ma = getCookie(c, 'phien');
    if (ma) await db.q('delete from phien where bam_vao = $1', [bamMa(ma)]);
    boPhien(c);
    return c.json({ ok: true });
  });

  /** Luôn trả cùng một câu, để người ngoài không dò được tài khoản nào có thật. Chủ cửa hàng nhận báo rồi cấp mã. */
  app.post('/api/quen-mat-khau', async (c) => {
    const b = await body(c, z.object({ ten_dang_nhap: z.string().trim().toLowerCase().min(1, 'Chưa nhập tên đăng nhập').max(60) }));
    const [n] = await db.q<{ id: string; ten: string }>('select id, ten from nguoi_dung where ten_dang_nhap = $1 and hoat_dong', [b.ten_dang_nhap]);
    if (n)
      await suKien(db, 'quen_mat_khau', `${n.ten} báo quên mật khẩu. Mở Thiết lập, Người dùng để cấp mã đặt lại`, {
        nguoi: n.id,
        ip: ipCua(c),
        nang: true,
      });
    return c.json({ cau: 'Nếu tài khoản có thật, chủ cửa hàng sẽ nhận được báo. Hãy xin chủ cửa hàng mã đặt lại, mã dùng trong 15 phút' });
  });
  app.post('/api/dat-lai-mat-khau', async (c) => {
    const b = await body(
      c,
      z.object({ ten_dang_nhap: z.string().trim().toLowerCase().max(60), ma: z.string().trim().max(40), moi: z.string().max(200) }),
    );
    const ip = ipCua(c);
    if (await ipBiChan(db, ip)) throw new Loi(429, 'Có quá nhiều lần nhập sai từ mạng này. Hãy đợi 15 phút rồi thử lại');
    kiemMatKhau(b.moi, b.ten_dang_nhap, !!ch.cheDoThu);
    const bam = bamMa(b.ma.toUpperCase().replace(/[^A-Z0-9]/g, ''));
    const moi = await taoMatKhau(b.moi);
    const ok = await db.tx(async (t) => {
      const [m] = await t.q<{ id: string; nguoi_dung_id: string; bam: string; ten: string }>(
        'select m.*, n.ten from dat_lai_mk m join nguoi_dung n on n.id = m.nguoi_dung_id where n.ten_dang_nhap = $1 and n.hoat_dong and m.dung_luc is null and m.het_han > now() and m.sai < $2 order by m.het_han desc limit 1 for update of m',
        [b.ten_dang_nhap, SAI_TOI_DA],
      );
      if (!m) return false;
      if (m.bam !== bam) {
        await t.q('update dat_lai_mk set sai = sai + 1 where id = $1', [m.id]);
        return false;
      }
      await t.q('update dat_lai_mk set dung_luc = now() where id = $1', [m.id]);
      await t.q('update nguoi_dung set mat_khau = $2, sai_lien_tiep = 0, khoa_den = null where id = $1', [m.nguoi_dung_id, moi]);
      await t.q('delete from phien where nguoi_dung_id = $1', [m.nguoi_dung_id]);
      await boPin(t, m.nguoi_dung_id, null);
      await suKien(t, 'dat_lai_mat_khau', `${m.ten} đã đặt lại mật khẩu`, { nguoi: m.nguoi_dung_id, ip, nang: true });
      await nhatKy(t, { nd: { id: m.nguoi_dung_id } }, 'nguoi_dung', `${m.ten} đặt lại mật khẩu bằng mã một lần`);
      return true;
    });
    if (!ok) {
      await ipSai(db, ip);
      throw new Loi(400, 'Mã đặt lại chưa đúng hoặc đã hết hạn. Hãy xin mã mới');
    }
    return c.json({ ok: true });
  });
}

const tenMay = (ua: string) => {
  const he = /iPhone|iPad/.test(ua)
    ? 'iPhone, iPad'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac OS/.test(ua)
        ? 'Mac'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'không rõ';
  const tb = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return tb ? `${he}, ${tb}` : he;
};

export function routeToi(app: Hono<Bien>, ch: CauHinh) {
  const doiMk = (c: C, mk: string) => hoiMatKhau(c.get('ctx'), mk);
  app.get('/api/toi', async (c) => {
    const { nd, db, canMa2, ma2 } = c.get('ctx');
    const [n] = await db.q<{ co_pin: boolean; con_ma: number }>(
      'select pin is not null as co_pin, cardinality(ma_du_phong) as con_ma from nguoi_dung where id = $1',
      [nd.id],
    );
    const [bao] = nd.vaiTro === 'chu' ? await db.q<{ n: number }>('select count(*)::int as n from su_kien where not da_xem and nang') : [];
    return c.json({
      id: nd.id,
      ten: nd.ten,
      ten_dang_nhap: nd.tenDangNhap,
      vai_tro: nd.vaiTro,
      quyen: [...nd.quyen],
      chi_nhanh: nd.chiNhanh.map(({ id, ten }) => ({ id, ten })),
      thiet_lap: await docThietLap(db),
      can_ma2: canMa2,
      ma2,
      nen_ma2: VAI_TRO_2_BUOC.includes(nd.vaiTro) && !ma2 && !ch.cheDoThu,
      co_pin: n?.co_pin ?? false,
      con_ma_du_phong: n?.con_ma ?? 0,
      bao_an_ninh: bao?.n ?? 0,
      chay_thu: ch.moiTruong === 'thu',
      che_do_thu: ch.cheDoThu ?? null,
    });
  });
  app.post('/api/doi-mat-khau', async (c) => {
    const { nd, db, phien, thietBi } = c.get('ctx');
    const b = await body(c, z.object({ cu: z.string().max(200), moi: z.string().max(200) }));
    await doiMk(c, b.cu);
    // Đang mở cho cả internet mà người lạ đặt được mật khẩu khác thì chủ thật hết đường vào.
    if (b.moi !== MK_THU) canTranhChu(ch.cheDoThu, nd.vaiTro);
    kiemMatKhau(b.moi, nd.tenDangNhap, !!ch.cheDoThu);
    const moi = await taoMatKhau(b.moi);
    await db.tx(async (t) => {
      await t.q('update nguoi_dung set mat_khau = $2 where id = $1', [nd.id, moi]);
      await t.q('delete from phien where nguoi_dung_id = $1 and id <> $2', [nd.id, phien]);
      await boPin(t, nd.id, thietBi ?? null);
      await nhatKy(t, c.get('ctx'), 'nguoi_dung', `${nd.ten} đổi mật khẩu của mình`);
    });
    return c.json({ ok: true });
  });
  /** Đặt PIN để vào nhanh trên các máy đã ghi nhớ. PIN trống là bỏ. */
  app.post('/api/toi/pin', async (c) => {
    const { nd, db, thietBi } = c.get('ctx');
    const b = await body(c, z.object({ mat_khau: z.string().max(200), pin: z.string().max(6) }));
    await doiMk(c, b.mat_khau);
    if (b.pin) kiemPin(b.pin);
    await db.q('update nguoi_dung set pin = $2 where id = $1', [nd.id, b.pin ? await taoMatKhau(b.pin) : null]);
    await db.q('update thiet_bi_nguoi set pin_sai = 0 where nguoi_dung_id = $1 and thiet_bi_id = $2', [nd.id, thietBi]);
    await nhatKy(db, c.get('ctx'), 'nguoi_dung', `${nd.ten} ${b.pin ? 'đặt' : 'bỏ'} mã PIN vào nhanh`);
    return c.json({ ok: true });
  });

  app.post('/api/toi/ma2/bat-dau', async (c) => {
    const { nd, db } = c.get('ctx');
    const b = await body(c, z.object({ mat_khau: z.string().max(200) }));
    const n = await doiMk(c, b.mat_khau);
    if (n.ma2_bat) throw vuong('Xác thực hai bước đang bật rồi');
    const khoa = khoa2Buoc();
    await db.q('update nguoi_dung set ma2_khoa = $2, ma2_buoc = 0, ma2_sai = 0 where id = $1', [nd.id, maHoa(khoa, ch.khoaMaHoa)]);
    return c.json({
      khoa,
      dia_chi: `otpauth://totp/${encodeURIComponent(`Sổ Quầy:${nd.tenDangNhap}`)}?secret=${khoa}&issuer=${encodeURIComponent('Sổ Quầy')}`,
    });
  });
  app.post('/api/toi/ma2/bat', async (c) => {
    const { nd, db } = c.get('ctx');
    const b = await body(
      c,
      z.object({
        ma: z
          .string()
          .trim()
          .regex(/^\d{6}$/, 'Mã xác thực gồm 6 số'),
      }),
    );
    const [n] = await db.q<Pick<BangNguoiDung, 'ma2_khoa' | 'ma2_bat' | 'ma2_sai'>>(
      'select ma2_khoa, ma2_bat, ma2_sai from nguoi_dung where id = $1',
      [nd.id],
    );
    if (!n?.ma2_khoa || n.ma2_bat) throw vuong('Hãy bấm Bắt đầu để lấy mã QR trước');
    if (n.ma2_sai >= SAI_TOI_DA) throw vuong('Mã sai nhiều lần. Hãy bấm Bắt đầu lại để lấy mã QR mới');
    const buoc = khop2Buoc(giaiMa(n.ma2_khoa, ch.khoaMaHoa), b.ma, 0);
    if (buoc === null) {
      await db.q('update nguoi_dung set ma2_sai = ma2_sai + 1 where id = $1', [nd.id]);
      throw sai('Mã chưa đúng. Hãy xem lại giờ trên điện thoại rồi nhập mã mới');
    }
    const ds = Array.from({ length: 8 }, () => maNgan(10));
    await db.tx(async (t) => {
      await t.q('update nguoi_dung set ma2_bat = true, ma2_buoc = $2, ma2_sai = 0, ma_du_phong = $3 where id = $1', [nd.id, buoc, ds.map(bamMa)]);
      await nhatKy(t, c.get('ctx'), 'nguoi_dung', `${nd.ten} bật xác thực hai bước`);
      await suKien(t, 'ma2', `${nd.ten} bật xác thực hai bước`, { nguoi: nd.id });
    });
    return c.json({ ma_du_phong: ds.map((m) => `${m.slice(0, 5)}-${m.slice(5)}`) });
  });
  app.post('/api/toi/ma2/tat', async (c) => {
    const { nd, db } = c.get('ctx');
    const b = await body(c, z.object({ mat_khau: z.string().max(200) }));
    if (ch.moiTruong === 'that' && VAI_TRO_2_BUOC.includes(nd.vaiTro)) throw vuong('Vai trò của bạn phải luôn bật xác thực hai bước');
    await doiMk(c, b.mat_khau);
    await db.tx(async (t) => {
      await t.q(`update nguoi_dung set ma2_bat = false, ma2_khoa = null, ma_du_phong = '{}', ma2_sai = 0 where id = $1`, [nd.id]);
      await nhatKy(t, c.get('ctx'), 'nguoi_dung', `${nd.ten} tắt xác thực hai bước`);
      await suKien(t, 'ma2', `${nd.ten} tắt xác thực hai bước`, { nguoi: nd.id, nang: true });
    });
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- máy đang đăng nhập
  app.get('/api/toi/phien', async (c) => {
    const { nd, db, phien } = c.get('ctx');
    const het = nd.vaiTro === 'chu' && c.req.query('tat_ca');
    return c.json(
      await db.q(
        `select p.id, p.ip, p.tao_luc, p.dung_luc, p.het_han, m.ten as may, n.ten as nguoi, p.id = $2 as la_may_nay from phien p join nguoi_dung n on n.id = p.nguoi_dung_id left join thiet_bi m on m.id = p.thiet_bi_id where p.het_han > now() and ($3 or p.nguoi_dung_id = $1) order by p.dung_luc desc limit 500`,
        [nd.id, phien, !!het],
      ),
    );
  });
  app.post('/api/toi/phien/:id/dang-xuat', async (c) => {
    const { nd, db } = c.get('ctx');
    const [p] = await db.q<{ thiet_bi_id: string | null; nguoi_dung_id: string }>(
      'delete from phien where id = $1 and ($2 or nguoi_dung_id = $3) returning thiet_bi_id, nguoi_dung_id',
      [zId.parse(c.req.param('id')), nd.vaiTro === 'chu', nd.id],
    );
    if (!p) throw new Loi(404, 'Không thấy máy này trong danh sách đang đăng nhập');
    // Máy bị đăng xuất từ xa thì cũng không vào lại bằng PIN được. Máy đã duyệt vẫn giữ chỗ, vào lại bằng mật khẩu.
    await db.q('delete from thiet_bi_nguoi where thiet_bi_id = $1 and nguoi_dung_id = $2 and o_may is null', [p.thiet_bi_id, p.nguoi_dung_id]);
    await db.q('update thiet_bi_nguoi set pin_sai = $3 where thiet_bi_id = $1 and nguoi_dung_id = $2', [
      p.thiet_bi_id,
      p.nguoi_dung_id,
      DANG_XUAT_XA,
    ]);
    await nhatKy(db, c.get('ctx'), 'nguoi_dung', 'Đăng xuất một máy từ xa');
    return c.json({ ok: true });
  });
}
