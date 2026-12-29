// Tiền chuyển khoản: đường nhận tin từ chương trình trên máy chủ, danh sách tiền về, cảnh báo phiếu chưa thấy tiền, cài đặt.
import type { Hono } from 'hono';
import { z } from 'zod';
import type { CanhBaoTien, DongTienVe, GoiYTien } from '../../shared/kieu.ts';
import { suKien } from '../an-ninh.ts';
import type { CauHinh } from '../cau-hinh.ts';
import { coDu } from '../dang-dung.ts';
import type { Db } from '../db.ts';
import { Loi, sai, vuong } from '../loi.ts';
import { maHoa, maMoi } from '../mat-khau.ts';
import { type Bien, can, motLan, type NguCanh, nhatKy } from '../ngu-canh.ts';
import {
  boQua,
  CON_TIEN,
  DA_VE,
  demCanhBao,
  docCauHinhTienVe,
  goKhop,
  ketQuaKhop,
  khopTay,
  kiemKhoa,
  layTien,
  nhanTinNhan,
  PHIEU_CK,
  QUA_HAN,
  THEO_DOI,
  TIEN_CUA,
  type TienCho,
  tenGui,
  xetTien,
  xoaNoiDung,
} from '../tien-ve.ts';
import { body, Loc, locNgay, trang, tuTim, zId } from './chung.ts';

const zLyDo = z.object({ ly_do: z.string().trim().min(3, 'Hãy ghi lý do').max(200) });
const zTin = z.object({
  /** Không có tin là gọi để báo còn sống. */
  tin: z.object({ nguoi_gui: z.string().max(100), noi_dung: z.string().max(1500), luc: z.iso.datetime().optional() }).optional(),
  loi: z.enum(['thieu_quyen', 'loi']).optional(),
});
const zDan = z.object({
  tin: z.string().trim().min(5, 'Chưa dán tin nhắn').max(1500, 'Tin quá dài. Mỗi lần dán một tin'),
  /** Đã được hỏi và trả lời đây là một khoản khác. */
  van_ghi: z.boolean().optional(),
});
/** Quá số phút này mà chương trình đọc tin không gọi vào thì coi là đang hỏng. */
const IM_LANG = 10;

/** Chương trình đọc tin chạy ngay trên máy chủ gọi thẳng vào app. Gọi từ ngoài phải qua Cloudflare hoặc cổng HTTPS nên luôn mang dấu của nơi chuyển tiếp. */
export function routeNhanTien(app: Hono<Bien>, db: Db, ch: CauHinh) {
  app.post('/api/tien-ve/nhan', async (c) => {
    if (['x-forwarded-for', 'cf-ray', 'cf-connecting-ip', 'forwarded'].some((h) => c.req.header(h)))
      throw new Loi(403, 'Đường này chỉ nhận tin từ chính máy chủ');
    const cau = await kiemKhoa(db, ch.khoaMaHoa, c.req.header('authorization') ?? '');
    const b = await body(c, zTin);
    await db.q('update cau_hinh_tien_ve set goi_cuoi = now(), loi_doc = $1', [b.loi ?? '']);
    const nguoi_gui = cau.nguoi_gui.map(tenGui);
    const { tin } = b;
    if (!tin) return c.json({ nguoi_gui });
    const kq = nguoi_gui.includes(tenGui(tin.nguoi_gui))
      ? await db.tx((t) => nhanTinNhan(t, tin.noi_dung, { nguon: 'sms', khoaMaHoa: ch.khoaMaHoa, luc: tin.luc }))
      : { ket_qua: 'bo_qua' as const };
    return c.json({ nguoi_gui, ket_qua: kq.ket_qua });
  });
}

/** Giờ ngân hàng ghi trong tin; tin không ghi giờ thì lấy lúc app nhận. */
const LUC = 'coalesce(v.luc_ngan_hang, v.thoi_gian)';
const KHOP = `(select coalesce(json_agg(json_build_object('phieu_id', q.id, 'ma', q.ma, 'chung_tu_id', q.chung_tu_id, 'ma_chung_tu', c.ma, 'so_tien', k.so_tien, 'nguoi', n.ten, 'luc', k.tao_luc) order by k.tao_luc, q.ma), '[]'::json)
  from khop_tien k join phieu_quy q on q.id = k.phieu_id left join chung_tu c on c.id = q.chung_tu_id left join nguoi_dung n on n.id = k.nguoi_tao_id where k.tien_ve_id = v.id and k.go_luc is null and not q.da_huy)`;

export function routeTienVe(app: Hono<Bien>, ch: CauHinh) {
  /** Số để hiện dải báo ở đầu trang. */
  app.get('/api/tien-ve/dem', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.xem');
    const h = await docCauHinhTienVe(x.db);
    const im = h.kenh === 'sms' && (!!h.loi_doc || !h.goi_cuoi || Date.now() - h.goi_cuoi.getTime() > IM_LANG * 60_000);
    return c.json({ bat: h.kenh !== 'tat', canh_bao: h.kenh === 'tat' ? 0 : await demCanhBao(x.db, x.cn), mat_tin: im });
  });

  app.get('/api/tien-ve', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.xem');
    const l = new Loc().them(TIEN_CUA, x.cn);
    const tt = c.req.query('tt') ?? '';
    if (tt === 'can_xem') l.them(`v.bo_qua_luc is null and ${CON_TIEN} > 0`);
    else if (tt === 'da_khop') l.them(`v.bo_qua_luc is null and ${CON_TIEN} = 0`);
    else if (tt === 'bo_qua') l.them('v.bo_qua_luc is not null');
    locNgay(l, c, LUC);
    const q = c.req.query('q')?.trim() ?? '';
    if (/^[\d.]+$/.test(q)) l.them('v.so_tien = ?', Math.min(Number(q.replaceAll('.', '')), 1e15));
    else if (q) l.them('v.noi_dung ilike all (?)', tuTim(q));
    const tu = `from tien_ve v left join tai_khoan_quy k on k.id = v.tai_khoan_id left join nguoi_dung n on n.id = v.nguoi_tao_id left join nguoi_dung b on b.id = v.bo_qua_boi_id ${l.sql}`;
    const dong = await x.db.q<DongTienVe & TienCho>(
      `select v.*, k.ten as tai_khoan, n.ten as nguoi_tao, b.ten as bo_qua_boi, ${CON_TIEN} as con, ${KHOP} as khop ${tu} order by ${LUC} desc, v.id ${trang(c)}`,
      l.ts,
    );
    const [tong] = await x.db.q<{ n: number; so_tien: number }>(
      `select count(*)::int as n, coalesce(sum(v.so_tien), 0)::bigint as so_tien ${tu}`,
      l.ts,
    );
    const kq: DongTienVe[] = [];
    // Dò lý do tốn vài câu hỏi cho mỗi dòng, nên chỉ làm cho trang đang xem trên màn hình.
    for (const [i, { ma_ngoai: _, ...d }] of (dong as (DongTienVe & TienCho & { ma_ngoai: string })[]).entries())
      kq.push({ ...d, ly_do: d.con && !d.bo_qua_luc && i < 100 ? (await xetTien(x.db, d, x.cn)).ly_do : '' });
    return c.json({ dong: kq, tong_so: tong?.n ?? 0, tong: { so_tien: tong?.so_tien ?? 0 } });
  });

  app.get('/api/tien-ve/canh-bao', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.xem');
    const l = new Loc().them('p.chi_nhanh_id = ?', x.cn).them(THEO_DOI);
    l.them(c.req.query('tt') === 'da_xem' ? 'x.phieu_id is not null' : 'x.phieu_id is null');
    locNgay(l, c, 'p.thoi_gian');
    const q = c.req.query('q')?.trim();
    if (q) l.them(`concat_ws(' ', p.ma, ct.ma, d.ma, d.ten_tim) ilike all (?)`, tuTim(q));
    const tu = `from phieu_quy p cross join cau_hinh_tien_ve h join tai_khoan_quy k on k.id = p.tai_khoan_id left join chung_tu ct on ct.id = p.chung_tu_id left join doi_tac d on d.id = p.doi_tac_id
      left join nguoi_dung n on n.id = p.nguoi_tao_id left join canh_bao_da_xem x on x.phieu_id = p.id left join nguoi_dung nx on nx.id = x.nguoi_tao_id ${l.sql}`;
    const dong = await x.db.q<CanhBaoTien>(
      `select p.id, p.ma, p.loai, p.thoi_gian, p.so_tien, ${DA_VE} as da_ve, k.ten as tai_khoan, p.tai_khoan_id, p.chung_tu_id, ct.ma as ma_chung_tu, coalesce(d.ten, p.nguoi) as khach, d.ma as khach_ma, d.loai as khach_loai, n.ten as nguoi_tao,
        case when ${DA_VE} > 0 then 'thieu' when ${QUA_HAN} then 'chua_ve' else 'cho' end as trang_thai, x.ly_do as xem_ly_do, nx.ten as xem_boi, x.luc as xem_luc
       ${tu} order by p.thoi_gian desc, p.id ${trang(c)}`,
      l.ts,
    );
    const [tong] = await x.db.q<{ n: number; so_tien: number }>(
      `select count(*)::int as n, coalesce(sum(p.so_tien - ${DA_VE}), 0)::bigint as so_tien ${tu}`,
      l.ts,
    );
    return c.json({ dong, tong_so: tong?.n ?? 0, tong: { so_tien: tong?.so_tien ?? 0 } });
  });
  const layPhieu = async (x: NguCanh, id: string) => {
    const [p] = await x.db.q<{ id: string; ma: string }>(
      `select p.id, p.ma from phieu_quy p where p.id = $1 and p.chi_nhanh_id = $2 and ${PHIEU_CK}`,
      [id, x.cn],
    );
    if (!p) throw new Loi(404, 'Không thấy phiếu thu này ở chi nhánh đang làm');
    return p;
  };
  app.post('/api/tien-ve/canh-bao/:id/da-xem', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const p = await layPhieu(x, zId.parse(c.req.param('id')));
    const b = await body(c, zLyDo);
    await motLan(x, async (t) => {
      await t.q(
        'insert into canh_bao_da_xem (phieu_id, ly_do, nguoi_tao_id) values ($1,$2,$3) on conflict (phieu_id) do update set ly_do = excluded.ly_do, nguoi_tao_id = excluded.nguoi_tao_id, luc = now()',
        [p.id, b.ly_do, x.nd.id],
      );
      await nhatKy(t, x, 'tien_ve', `Bỏ cảnh báo chưa thấy tiền của phiếu thu ${p.ma}: ${b.ly_do}`);
    });
    return c.json({ ok: true });
  });
  app.delete('/api/tien-ve/canh-bao/:id/da-xem', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const p = await layPhieu(x, zId.parse(c.req.param('id')));
    await motLan(x, async (t) => {
      const r = await t.q('delete from canh_bao_da_xem where phieu_id = $1 returning phieu_id', [p.id]);
      if (r.length) await nhatKy(t, x, 'tien_ve', `Bật lại cảnh báo chưa thấy tiền của phiếu thu ${p.ma}`);
    });
    return c.json({ ok: true });
  });

  /** Dán tay một tin nhắn ngân hàng, phòng khi điện thoại hoặc chương trình đọc tin hỏng. */
  app.post('/api/tien-ve/dan', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const b = await body(c, zDan);
    return c.json(
      await motLan(x, async (t) => {
        if ((await docCauHinhTienVe(t)).kenh === 'tat') throw vuong('Chưa bật theo dõi tiền chuyển khoản. Vào mục Cài đặt để bật');
        const kq = await nhanTinNhan(t, b.tin, { nguon: 'tay', khoaMaHoa: ch.khoaMaHoa, nguoiTao: x.nd.id, vanGhi: b.van_ghi });
        if (kq.ket_qua !== 'da_ghi') return kq;
        await nhatKy(t, x, 'tien_ve', 'Dán tay một tin báo tiền về');
        return { ...kq, ...(await ketQuaKhop(t, kq.id!, x.cn)) };
      }),
    );
  });

  app.get('/api/tien-ve/:id/goi-y', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const v = await layTien(x.db, x, zId.parse(c.req.param('id')));
    const { ly_do, chung_tu } = await xetTien(x.db, v, x.cn);
    const l = new Loc();
    l.ts.push(chung_tu, v.con, v.tai_khoan_id); // $1, $2, $3 dùng ở phần xếp thứ tự
    l.them('p.chi_nhanh_id = ?', x.cn).them(PHIEU_CK).them(`${DA_VE} < p.so_tien`);
    const q = c.req.query('q')?.trim();
    if (q) l.them(`concat_ws(' ', p.ma, ct.ma, d.ma, d.ten_tim) ilike all (?)`, tuTim(q));
    else l.them(`p.thoi_gian > now() - interval '60 days'`);
    const dong = await x.db.q<GoiYTien>(
      `select p.id, p.ma, p.thoi_gian, p.so_tien, ${DA_VE} as da_ve, k.ten as tai_khoan, p.chung_tu_id, ct.ma as ma_chung_tu, coalesce(d.ten, p.nguoi) as khach, coalesce(p.chung_tu_id = any($1::uuid[]), false) as dung_ma
        from phieu_quy p join tai_khoan_quy k on k.id = p.tai_khoan_id left join chung_tu ct on ct.id = p.chung_tu_id left join doi_tac d on d.id = p.doi_tac_id ${l.sql}
        order by dung_ma desc, p.so_tien - ${DA_VE} = $2::bigint desc, p.tai_khoan_id is not distinct from $3::uuid desc, p.thoi_gian desc limit 20`,
      l.ts,
    );
    return c.json({ ly_do, con: v.con, dong });
  });
  app.post('/api/tien-ve/:id/khop', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, z.object({ phieu: z.array(zId).min(1, 'Chưa chọn phiếu thu').max(20) }));
    return c.json(await motLan(x, (t) => khopTay(t, x, id, b.phieu)));
  });
  app.post('/api/tien-ve/:id/go', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, zLyDo);
    return c.json(await motLan(x, (t) => goKhop(t, x, id, b.ly_do)));
  });
  app.post('/api/tien-ve/:id/bo-qua', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const id = zId.parse(c.req.param('id'));
    const b = await body(c, zLyDo);
    return c.json(await motLan(x, (t) => boQua(t, x, id, b.ly_do)));
  });
  app.post('/api/tien-ve/:id/mo-lai', async (c) => {
    const x = c.get('ctx');
    can(x, 'quy.lap');
    const id = zId.parse(c.req.param('id'));
    return c.json(await motLan(x, (t) => boQua(t, x, id, '')));
  });

  app.post('/api/tien-ve/:id/xoa-noi-dung', async (c) => {
    const x = c.get('ctx');
    if (x.nd.vaiTro !== 'chu') throw new Loi(403, 'Chỉ chủ cửa hàng làm được việc này');
    const id = zId.parse(c.req.param('id'));
    return c.json(await motLan(x, (t) => xoaNoiDung(t, x, id)));
  });

  // ---------------------------------------------------------------- cài đặt
  app.get('/api/tien-ve/cau-hinh', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const { khoa, ...h } = await docCauHinhTienVe(x.db);
    const [tin] = await x.db.q<{ luc: string | null }>(`select max(thoi_gian) as luc from tien_ve where nguon = 'sms'`);
    return c.json({ ...h, co_khoa: !!khoa, tin_cuoi: tin?.luc ?? null });
  });
  const zCauHinh = z.object({
    kenh: z.enum(['tat', 'tay', 'sms']),
    nguoi_gui: z.array(z.string().trim().min(2, 'Tên người gửi quá ngắn').max(40)).max(10),
    khong_theo_doi: z.array(zId).max(50),
    cho_phut: z.number().int().min(1, 'Thời gian chờ từ 1 phút').max(1440, 'Thời gian chờ tối đa 1440 phút'),
  });
  app.put('/api/tien-ve/cau-hinh', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const b = await body(c, zCauHinh);
    await motLan(x, async (t) => {
      const cu = await docCauHinhTienVe(t);
      if (b.kenh === 'sms' && !b.nguoi_gui.length) throw sai('Chưa nhập tên ngân hàng gửi tin');
      if (b.kenh === 'sms' && !cu.khoa) throw vuong('Chưa có khóa kết nối. Bấm Tạo khóa kết nối trước');
      await coDu(t, 'tai_khoan_quy', 'id', b.khong_theo_doi, 'Có tài khoản không còn. Hãy tải lại trang rồi chọn lại');
      await t.q(
        `update cau_hinh_tien_ve set kenh = $1, nguoi_gui = $2, khong_theo_doi = $3, cho_phut = $4, bat_tu = case when $1 = 'tat' then null else coalesce(bat_tu, now()) end`,
        [b.kenh, b.nguoi_gui, b.khong_theo_doi, b.cho_phut],
      );
      const ten = { tat: 'tắt', tay: 'dán tay', sms: 'đọc tin nhắn trên máy chủ' };
      await nhatKy(
        t,
        x,
        'thiet_lap',
        `Đổi cài đặt tiền chuyển khoản: ${ten[cu.kenh]} thành ${ten[b.kenh]}, chờ ${b.cho_phut} phút, nhận tin từ ${b.nguoi_gui.join(', ') || 'chưa ai'}, bỏ theo dõi ${b.khong_theo_doi.length} tài khoản`,
      );
    });
    return c.json({ ok: true });
  });
  /** Khóa chỉ hiện một lần, nên không đi qua motLan (nơi giữ lại kết quả). Tạo lại thì khóa cũ hết dùng. */
  app.post('/api/tien-ve/cau-hinh/khoa', async (c) => {
    const x = c.get('ctx');
    can(x, 'thiet_lap.sua');
    const khoa = maMoi();
    await x.db.tx(async (t) => {
      await t.q('update cau_hinh_tien_ve set khoa = $1, goi_cuoi = null', [maHoa(khoa, ch.khoaMaHoa)]);
      await nhatKy(t, x, 'thiet_lap', 'Tạo khóa kết nối mới cho chương trình đọc tin ngân hàng');
      await suKien(t, 'tien_ve_khoa', `${x.nd.ten} tạo khóa kết nối mới cho chương trình đọc tin ngân hàng`, { nguoi: x.nd.id, nang: true });
    });
    return c.json({ khoa });
  });
}
