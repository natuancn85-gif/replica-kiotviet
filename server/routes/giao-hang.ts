import type { Hono } from 'hono';
import { z } from 'zod';
import { boDau, noHanMuc } from '../../shared/tinh.ts';
import { suKien } from '../an-ninh.ts';
import { huyMot } from '../chung-tu.ts';
import type { BangChungTu, BangDoiTac, Tx } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, co, motLan, type NguCanh, nhatKy, tien } from '../ngu-canh.ts';
import { khoaNhieuDoiTac, kiemDoiTac } from '../phieu-chung.ts';
import { CON_THIEU, choThuHo, NV_O_DAY, soatNguoiGiao, zGiao, zGoiHang } from '../quay.ts';
import { ghiNo } from '../so-cai.ts';
import { body, CHO_XU_LY, Loc, locNgay, trang, tuTim, zId } from './chung.ts';

const TRANG_THAI = {
  cho_giao: 'Chờ giao',
  dang_giao: 'Đang giao',
  da_giao: 'Đã giao',
  dang_hoan: 'Đang chuyển hoàn',
  da_hoan: 'Đã hoàn',
  huy: 'Đã hủy',
} as const;
interface DonGiao {
  doi_tac_id: string | null;
  phi: number;
  thu_ho: number;
  trang_thai: keyof typeof TRANG_THAI;
}
const GOI = Object.keys(zGoiHang.shape) as (keyof typeof zGoiHang.shape)[];
/** Sửa đơn giao: ô nào của gói hàng không gửi lên thì giữ nguyên. */
const zSua = zGiao.omit({ thu_ho: true }).extend({ thu_ho: z.number().int().min(0).max(1e12), ...zGoiHang.partial().shape });
const zLuc = z.iso.datetime({ offset: true, message: 'Thời gian giao không đúng' });
const zTt = z.enum(['cho_giao', 'dang_giao', 'da_giao', 'dang_hoan', 'da_hoan']);

/** Số khách còn phải trả của đúng hóa đơn này, sau khi trừ hàng trả và các lần đã thu nợ. */
async function conPhaiThu(t: Tx, hd: string) {
  const [r] = await t.q<{ n: number }>(
    `select greatest(0, least(${CON_THIEU}, coalesce((select d.no from doi_tac d where d.id = c.doi_tac_id), 0)))::bigint as n from chung_tu c where c.id = $1`,
    [hd],
  );
  return r!.n;
}

/** Khách của hóa đơn đang tự nợ quá hạn mức mà người đang làm không được duyệt nợ. Gọi sau khi đã khóa dòng khách và ghi số thu hộ mới. */
async function vuotHanMuc(t: Tx, x: NguCanh, hd: string) {
  if (co(x, 'no.dieu_chinh')) return null;
  const [k] = await t.q<BangDoiTac>('select d.* from doi_tac d join chung_tu c on c.doi_tac_id = d.id where c.id = $1', [hd]);
  return k?.no_toi_da && noHanMuc(k.no, await choThuHo(t, k.id)) > k.no_toi_da ? k : null;
}

/** Bớt tiền thu hộ là chuyển phần đó thành nợ khách tự chịu. Quá hạn mức thì cần người được điều chỉnh nợ, để không né hạn mức bằng cách ghi thu hộ rồi sửa lại. */
async function soatBotThuHo(t: Tx, x: NguCanh, hd: string) {
  const k = await vuotHanMuc(t, x, hd);
  if (k) throw new Loi(403, `Bớt tiền thu hộ thì ${k.ten} nợ quá hạn mức ${tien(k.no_toi_da)}. Cần người có quyền điều chỉnh công nợ ghi giúp`);
}

/**
 * Hàng hoàn về mà vẫn giữ hóa đơn thì không ai thu hộ nữa, khách tự nợ khoản đó. Đang chuyển hoàn là việc đã xảy ra ngoài đường nên vẫn ghi,
 * nhưng báo ở An ninh; tới Đã hoàn thì phải hủy hóa đơn, lập phiếu trả hàng, hoặc có người duyệt nợ.
 */
async function soatHoan(t: Tx, x: NguCanh, ct: BangChungTu, daHoan: boolean) {
  if (!(await conPhaiThu(t, ct.id))) return;
  const k = await vuotHanMuc(t, x, ct.id);
  if (!k) return;
  if (daHoan)
    throw new Loi(
      403,
      `Hàng hoàn về mà giữ hóa đơn ${ct.ma} thì ${k.ten} nợ quá hạn mức ${tien(k.no_toi_da)}. Hãy chọn hủy luôn hóa đơn, lập phiếu trả hàng, hoặc nhờ người có quyền điều chỉnh công nợ ghi giúp`,
    );
  await suKien(
    t,
    'qua_han_muc',
    `${x.nd.ten} ghi hóa đơn ${ct.ma} đang chuyển hoàn. Tiền thu hộ thành nợ của ${k.ten}, quá hạn mức ${tien(k.no_toi_da)}`,
    {
      nguoi: x.nd.id,
      nang: true,
    },
  );
}

/** Thời gian giao thật: không trước lúc bán, không ở tương lai. Ô trên màn chỉ tới phút nên so theo phút rồi đẩy vào đúng khoảng. */
async function ghiLucGiao(t: Tx, id: string, luc: string | null | undefined) {
  const [r] = await t.q<{ som: boolean | null; muon: boolean | null }>(
    `select $2::timestamptz < date_trunc('minute', thoi_gian) as som, $2::timestamptz > now() + interval '1 minute' as muon from chung_tu where id = $1`,
    [id, luc ?? null],
  );
  if (r!.som) throw new Loi(400, 'Thời gian giao không được trước lúc bán');
  if (r!.muon) throw new Loi(400, 'Thời gian giao không được ở tương lai');
  await t.q(
    'update giao_hang g set giao_luc = greatest(least(coalesce($2::timestamptz, now()), now()), c.thoi_gian) from chung_tu c where c.id = g.chung_tu_id and g.chung_tu_id = $1',
    [id, luc ?? null],
  );
}

export function routeGiaoHang(app: Hono<Bien>) {
  // Nhân viên chọn được làm người giao: chỉ mã và tên, cho người bán và người theo dõi giao hàng.
  app.get('/api/giao-hang/nguoi', async (c) => {
    const x = c.get('ctx');
    if (!co(x, 'ban.tao')) can(x, 'giao_hang.sua');
    return c.json(await x.db.q(`select n.id, n.ten from nhan_vien n where ${NV_O_DAY} order by n.ten, n.ma`, [x.cn]));
  });

  app.get('/api/giao-hang', async (c) => {
    const x = c.get('ctx');
    can(x, 'giao_hang.sua');
    const l = new Loc().them('c.chi_nhanh_id = ?', x.cn);
    locNgay(l, c, 'c.thoi_gian');
    if (c.req.query('cho_xu_ly')) l.them(CHO_XU_LY);
    if (c.req.query('trang_thai')) l.them('g.trang_thai = any(?::text[])', c.req.query('trang_thai')!.split(','));
    if (c.req.query('doi_tac')) l.them('g.doi_tac_id = ?', zId.parse(c.req.query('doi_tac')));
    if (c.req.query('khach')) l.them('c.doi_tac_id = ?', zId.parse(c.req.query('khach')));
    if (c.req.query('nguoi_giao')) l.them('g.nguoi_giao_id = ?', zId.parse(c.req.query('nguoi_giao')));
    if (c.req.query('dich_vu')) l.them('g.dich_vu = ?', zGoiHang.shape.dich_vu.parse(c.req.query('dich_vu')));
    if (c.req.query('khu_vuc')) l.them('lower(g.khu_vuc) = lower(?)', c.req.query('khu_vuc')!.trim());
    const q = boDau(c.req.query('q') ?? '');
    if (q)
      l.them(
        'lower(c.ma) like all (?::text[]) or lower(g.ma_van_don) like all (?::text[]) or g.sdt like all (?::text[]) or k.ten_tim like all (?::text[])',
        tuTim(q),
        tuTim(q),
        tuTim(q),
        tuTim(q),
      );
    const tu = `from giao_hang g join chung_tu c on c.id = g.chung_tu_id left join doi_tac d on d.id = g.doi_tac_id left join doi_tac k on k.id = c.doi_tac_id left join nhan_vien v on v.id = g.nguoi_giao_id ${l.sql}`;
    const dong = await x.db.q(
      `select g.*, g.hen_giao::text, g.chung_tu_id as id, c.ma, c.thoi_gian, c.tong, c.trang_thai as trang_thai_hd, c.da_tra - c.tru_coc as khach_da_tra, ${CHO_XU_LY} as cho_xu_ly, d.ten as doi_tac, d.ma as doi_tac_ma, k.ten as khach, k.ma as khach_ma, v.ten as nguoi_giao, v.ma as nguoi_giao_ma ${tu} order by c.thoi_gian desc, c.ma ${trang(c)}`,
      l.ts,
    );
    const [s] = await x.db.q<{ n: number; phi: number; thu_ho: number }>(
      `select count(*)::int as n, coalesce(sum(g.phi) filter (where g.trang_thai <> 'huy'),0)::bigint as phi, coalesce(sum(g.thu_ho) filter (where g.trang_thai <> 'huy'),0)::bigint as thu_ho ${tu}`,
      l.ts,
    );
    return c.json({ dong, tong_so: s!.n, tong: { phi: s!.phi, thu_ho: s!.thu_ho } });
  });

  // Sửa thông tin khi chưa giao xong.
  app.put('/api/giao-hang/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'giao_hang.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, zSua);
    await motLan(x, async (t) => {
      // Khóa hóa đơn, đơn giao rồi tới khách, cùng thứ tự với lúc bán và lúc đổi trạng thái: máy khác không bán chịu chen vào giữa lúc xét hạn mức.
      await t.q('select 1 from chung_tu where id = $1 for update', [id]);
      const [g] = await t.q<DonGiao & { ma: string; chi_nhanh_id: string; khach: string | null }>(
        'select g.*, c.ma, c.chi_nhanh_id, c.doi_tac_id as khach from giao_hang g join chung_tu c on c.id = g.chung_tu_id where g.chung_tu_id = $1 for update of g',
        [id],
      );
      if (!g || g.chi_nhanh_id !== x.cn) throw new Loi(404, 'Không thấy đơn giao này');
      if (!['cho_giao', 'dang_giao'].includes(g.trang_thai)) throw vuong(`Đơn đang ở trạng thái ${TRANG_THAI[g.trang_thai]} nên không sửa được`);
      if (!b.doi_tac_id && (b.phi || b.thu_ho)) throw new Loi(400, 'Chọn bên giao hàng để ghi phí hoặc nhờ thu hộ');
      await soatNguoiGiao(t, x.cn, b.nguoi_giao_id ?? null, id);
      await khoaNhieuDoiTac(t, [b.doi_tac_id, g.khach]);
      // Chuyển sang bên giao khác thì bên mới phải còn giao dịch. Giữ nguyên bên cũ thì vẫn sửa được địa chỉ, phí.
      await kiemDoiTac(t, x, b.doi_tac_id, 'giao_hang', b.doi_tac_id !== g.doi_tac_id);
      const con = await conPhaiThu(t, id);
      if (b.thu_ho > con) throw vuong(`Khách chỉ còn thiếu ${tien(con)} của hóa đơn này`);
      await t.q(
        'update giao_hang set doi_tac_id=$2, nguoi_nhan=$3, sdt=$4, dia_chi=$5, ma_van_don=$6, phi=$7, thu_ho=$8, hen_giao=$9, ghi_chu=$10, sua_luc=now() where chung_tu_id=$1',
        [id, b.doi_tac_id ?? null, b.nguoi_nhan, b.sdt, b.dia_chi, b.ma_van_don, b.phi, b.thu_ho, b.hen_giao ?? null, b.ghi_chu],
      );
      if (b.thu_ho < Math.min(g.thu_ho, con)) await soatBotThuHo(t, x, id);
      const goi = GOI.filter((k) => b[k] !== undefined);
      if (goi.length)
        await t.q(`update giao_hang set ${goi.map((k, i) => `${k} = $${i + 2}`).join(', ')} where chung_tu_id = $1`, [id, ...goi.map((k) => b[k])]);
      await nhatKy(t, x, 'giao_hang', `Sửa giao hàng của ${g.ma}`, id);
    });
    return c.json({ ok: true });
  });

  /**
   * Đã giao: tiền thu hộ chuyển từ nợ của khách sang bên giao hàng, phí giao thành khoản phải trả bên giao.
   * Lùi khỏi Đã giao thì ghi ngược lại đúng các khoản đó.
   * Đã hoàn kèm huy_hoa_don: hàng về đủ thì hủy hóa đơn trong cùng một giao dịch, để kho, nợ và quỹ về đúng ngay.
   */
  app.post('/api/giao-hang/:id/trang-thai', async (c) => {
    const x = c.get('ctx');
    can(x, 'giao_hang.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, z.object({ trang_thai: zTt, huy_hoa_don: z.boolean().default(false), giao_luc: zLuc.nullish() }));
    if (b.huy_hoa_don && b.trang_thai !== 'da_hoan') throw new Loi(400, 'Chỉ hủy hóa đơn khi hàng đã hoàn về');
    if (b.giao_luc && b.trang_thai !== 'da_giao') throw new Loi(400, 'Chỉ ghi thời gian giao khi đã giao xong');
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: một giao dịch gồm các bước kiểm rồi ghi nối tiếp; các nhánh là luật nghiệp vụ, tách ra sẽ phải chuyền cả chục biến
    await motLan(x, async (t) => {
      if (b.huy_hoa_don) await t.q('select 1 from chung_tu where id = (select goc_id from chung_tu where id = $1) for update', [id]);
      const [ct] = await t.q<BangChungTu>('select * from chung_tu where id = $1 for update', [id]);
      const [g] = await t.q<DonGiao>('select * from giao_hang where chung_tu_id = $1 for update', [id]);
      if (!ct || !g || ct.chi_nhanh_id !== x.cn) throw new Loi(404, 'Không thấy đơn giao này');
      if (ct.trang_thai === 'huy') throw vuong('Hóa đơn này đã hủy');
      if (g.trang_thai === b.trang_thai) {
        if (b.huy_hoa_don) await huyMot(t, x, id, 'Hàng giao bị hoàn về');
        return;
      }
      await khoaNhieuDoiTac(t, [g.doi_tac_id, ct.doi_tac_id]);
      const vao = b.trang_thai === 'da_giao';
      const ra = g.trang_thai === 'da_giao';
      if (ra) can(x, 'chung_tu.huy', 'Đơn đã giao xong. Cần người có quyền hủy chứng từ để đổi lại');
      if ((vao || ra) && g.doi_tac_id) {
        const dau = vao ? 1 : -1;
        if (vao && g.thu_ho) {
          // Khách có thể đã trả nợ hoặc trả hàng sau khi lập đơn giao.
          const con = await conPhaiThu(t, id);
          if (g.thu_ho > con)
            throw vuong(
              `Tiền thu hộ đang ghi ${tien(g.thu_ho)} nhưng khách chỉ còn thiếu ${tien(con)} của hóa đơn này. Bấm Sửa thông tin giao, ghi lại Tiền thu hộ bằng số bên giao đã thu thật rồi bấm Đã giao lại`,
            );
        }
        if (g.thu_ho) {
          await ghiNo(t, {
            doiTac: ct.doi_tac_id!, // khách lẻ luôn trả đủ nên không có tiền thu hộ
            loai: 'thu_ho',
            soTien: -dau * g.thu_ho,
            ma: ct.ma,
            ghiChu: vao ? 'Bên giao hàng đã thu hộ' : 'Đổi lại trạng thái giao',
          });
          await ghiNo(t, {
            doiTac: g.doi_tac_id,
            loai: 'thu_ho',
            soTien: -dau * g.thu_ho,
            ma: ct.ma,
            ghiChu: vao ? 'Thu hộ, phải nộp lại' : 'Đổi lại trạng thái giao',
          });
        }
        await ghiNo(t, { doiTac: g.doi_tac_id, loai: 'phi_giao', soTien: dau * g.phi, ma: ct.ma, ghiChu: 'Phí giao hàng' });
      }
      await t.q('update giao_hang set trang_thai = $2, giao_luc = null, sua_luc = now() where chung_tu_id = $1', [id, b.trang_thai]);
      if (vao) await ghiLucGiao(t, id, b.giao_luc);
      await nhatKy(t, x, 'giao_hang', `Giao hàng ${ct.ma}: ${TRANG_THAI[g.trang_thai]} thành ${TRANG_THAI[b.trang_thai]}`, id);
      if (b.huy_hoa_don) await huyMot(t, x, id, 'Hàng giao bị hoàn về');
      else if (g.thu_ho && ['dang_hoan', 'da_hoan'].includes(b.trang_thai)) await soatHoan(t, x, ct, b.trang_thai === 'da_hoan');
    });
    return c.json({ ok: true });
  });

  // Giao xong rồi mới nhớ ra giờ giao thật: chỉ đổi ngày giờ, không đụng tới tiền.
  app.put('/api/giao-hang/:id/giao-luc', async (c) => {
    const x = c.get('ctx');
    can(x, 'giao_hang.sua');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, z.object({ giao_luc: zLuc }));
    await motLan(x, async (t) => {
      const [g] = await t.q<DonGiao & { ma: string; chi_nhanh_id: string }>(
        'select g.*, c.ma, c.chi_nhanh_id from giao_hang g join chung_tu c on c.id = g.chung_tu_id where g.chung_tu_id = $1 for update of g',
        [id],
      );
      if (!g || g.chi_nhanh_id !== x.cn) throw new Loi(404, 'Không thấy đơn giao này');
      if (g.trang_thai !== 'da_giao') throw vuong(`Đơn đang ở trạng thái ${TRANG_THAI[g.trang_thai]} nên chưa có thời gian giao`);
      await ghiLucGiao(t, id, b.giao_luc);
      await nhatKy(t, x, 'giao_hang', `Sửa thời gian giao của ${g.ma}`, id);
    });
    return c.json({ ok: true });
  });
}
