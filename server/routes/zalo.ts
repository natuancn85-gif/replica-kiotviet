// Thiết lập Zalo (chỉ chủ cửa hàng), khách đồng ý nhận tin, đường dẫn xem điểm. Không đường nào trả lại khóa hay mã đã lưu.
import type { Hono } from 'hono';
import { z } from 'zod';
import type { CauHinh } from '../cau-hinh.ts';
import type { Tx } from '../db.ts';
import { Loi, vuong } from '../loi.ts';
import { maHoa } from '../mat-khau.ts';
import { type Bien, can, motLan, type NguCanh, nhatKy } from '../ngu-canh.ts';
import { DAI_MA_XEM, docKetNoi, duLieuMau, luuMaVao, maXemCua, NOI_DUNG_MAU, sdtZalo, THAM_SO, voiMaVao } from '../zalo.ts';
import { docMauTin, doiMaVao, type GoiMang, guiTin, LoiZalo } from '../zalo-goi.ts';
import { body, trang, zId } from './chung.ts';

const chiChu = (x: NguCanh) => {
  if (x.nd.vaiTro !== 'chu') throw new Loi(403, 'Chỉ chủ cửa hàng xem và đổi được phần nối Zalo');
};
/** Lỗi của Zalo thành câu cho người đọc, không phải lỗi máy chủ. */
const choNguoi = async <T>(viec: Promise<T>): Promise<T> =>
  viec.catch((e: unknown) => {
    throw e instanceof LoiZalo ? vuong(e.message) : e;
  });
const zMa = (ten: string) =>
  z
    .string()
    .trim()
    .min(1, `Chưa nhập ${ten}`)
    .max(3000)
    .regex(/^[\w.~+/=-]+$/, `${ten} chỉ gồm chữ, số, không có khoảng trắng`);

async function khachCua(t: Tx, x: NguCanh, id: string) {
  const [d] = await t.q<{ id: string; ma: string }>(
    `select id, ma from doi_tac where id = $1 and chi_nhanh_id = $2 and loai = 'khach' and hoat_dong`,
    [zId.parse(id), x.cn],
  );
  if (!d) throw new Loi(404, 'Không thấy khách ở chi nhánh này');
  return d;
}

export function routeZalo(app: Hono<Bien>, ch: CauHinh, mang: GoiMang) {
  app.get('/api/zalo', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const k = await docKetNoi(x.db);
    const [d] = await x.db.q(
      `select count(*) filter (where gui_luc >= date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh')::int as hom_nay,
              count(*) filter (where gui_luc >= date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh')::int as thang_nay
         from tin_zalo where trang_thai in ('dang_gui', 'da_gui', 'khong_ro')`,
    );
    // Danh sách khách chỉ mở được của chi nhánh đang chọn và không kể khách đã ngừng, nên đếm riêng phần đó.
    const [s] = await x.db.q<{ khach_dong_y: number; khach_o_day: number }>(
      `select count(*)::int as khach_dong_y, count(*) filter (where d.chi_nhanh_id = $1 and d.hoat_dong)::int as khach_o_day from zalo_khach z join doi_tac d on d.id = z.doi_tac_id where z.dong_y`,
      [x.cn],
    );
    return c.json({
      bat: k.bat,
      da_noi: !!k.ma_lam_moi,
      ma_ung_dung: k.ma_ung_dung,
      mau_tin: k.mau_tin,
      mau_ten: k.mau_ten,
      gia_tin: k.gia_tin,
      moi_ngay: k.moi_ngay,
      loi: k.loi,
      ...d,
      ...s,
      tham_so: Object.entries(THAM_SO).map(([ten, nghia]) => ({ ten, nghia, co: k.mau_tham_so.some((p) => p.ten === ten) })),
      chay_thu: ch.moiTruong !== 'that',
    });
  });

  app.get('/api/zalo/tin', async (c) => {
    const x = c.get('ctx');
    // Cả cửa hàng thì chỉ chủ xem. Của một khách thì ai làm hồ sơ khách cũng xem được, để biết khách đã nhận tin chưa.
    const khach = c.req.query('khach');
    if (khach) can(x, 'khach.sua');
    else chiChu(x);
    const ts = khach ? [x.cn, (await khachCua(x.db, x, khach)).id] : [x.cn];
    const tu = `from tin_zalo t join chung_tu h on h.id = t.chung_tu_id join doi_tac d on d.id = t.doi_tac_id where h.chi_nhanh_id = $1${khach ? ' and t.doi_tac_id = $2' : ''}`;
    return c.json({
      dong: await x.db.q(
        `select t.id, t.trang_thai, t.luc, t.gui_luc, t.ghi_chu, h.id as chung_tu_id, h.ma, d.ten as khach, d.ma as khach_ma ${tu} order by t.luc desc, t.id ${trang(c)}`,
        ts,
      ),
      tong_so: (await x.db.q<{ n: number }>(`select count(*)::int as n ${tu}`, ts))[0]!.n,
    });
  });

  /** Nối với Zalo. Đổi mã ngay tại đây nên biết liền khóa đúng hay sai; khóa cất đã mã hóa, không màn nào xem lại được. */
  app.put('/api/zalo/ket-noi', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const b = await body(
      c,
      z.object({
        ma_ung_dung: z
          .string()
          .trim()
          .regex(/^\d{5,30}$/, 'ID ứng dụng chỉ gồm số'),
        khoa_ung_dung: zMa('Khóa bí mật'),
        ma_lam_moi: zMa('Refresh Token'),
      }),
    );
    return c.json(
      await motLan(x, async (t) => {
        await docKetNoi(t, true);
        const moi = await choNguoi(doiMaVao(mang, { ungDung: b.ma_ung_dung, khoa: b.khoa_ung_dung, lamMoi: b.ma_lam_moi }));
        await t.q(`update zalo_ket_noi set ma_ung_dung = $1, khoa_ung_dung = $2, loi = '', nghi_den = null`, [
          b.ma_ung_dung,
          maHoa(b.khoa_ung_dung, ch.khoaMaHoa),
        ]);
        await luuMaVao(t, ch, moi);
        await nhatKy(t, x, 'zalo', `Nối Zalo với ứng dụng ${b.ma_ung_dung}`);
        return { ok: true };
      }),
    );
  });
  app.delete('/api/zalo/ket-noi', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    return c.json(
      await motLan(x, async (t) => {
        await t.q(
          `update zalo_ket_noi set bat = false, khoa_ung_dung = '', ma_lam_moi = '', ma_vao = '', ma_vao_het = null, loi = '', nghi_den = null`,
        );
        await nhatKy(t, x, 'zalo', 'Ngắt Zalo, xóa khóa đã lưu');
        return { ok: true };
      }),
    );
  });

  /** Hỏi Zalo về mẫu tin: đã duyệt chưa, giá bao nhiêu, cần những tham số nào. Mẫu đòi tham số app không có thì không nhận. */
  app.put('/api/zalo/mau-tin', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const b = await body(
      c,
      z.object({
        mau_tin: z
          .string()
          .trim()
          .regex(/^\d{1,30}$/, 'Mã mẫu tin chỉ gồm số'),
      }),
    );
    const m = await choNguoi(voiMaVao(x.db, ch, mang, (vao) => docMauTin(mang, vao, b.mau_tin)));
    if (m.trangThai !== 'ENABLE')
      throw vuong(
        m.trangThai === 'PENDING_REVIEW' ? 'Mẫu tin đang chờ Zalo duyệt. Duyệt xong hãy bấm lại' : 'Mẫu tin bị từ chối, đã xóa hoặc bị khóa',
      );
    const la = m.thamSo.filter((p) => p.batBuoc && !Object.hasOwn(THAM_SO, p.ten)).map((p) => p.ten);
    if (la.length) throw vuong(`Mẫu tin dùng tên tham số app không biết: ${la.join(', ')}. Hãy tạo mẫu mới theo đúng bảng tên ở mục này`);
    // Mã bị cắt ngắn thì mọi khách nhận một đường dẫn không mở được, nên chặn từ lúc chọn mẫu.
    const ngan = m.thamSo.find((p) => p.ten === 'ma_xem_diem' && p.toiDa < DAI_MA_XEM);
    if (ngan)
      throw vuong(
        `Mẫu tin này chỉ chừa ${ngan.toiDa} chữ cho ma_xem_diem, app cần ${DAI_MA_XEM} chữ, nên khách sẽ nhận đường dẫn hỏng. Hãy tạo mẫu mới trên Zalo, chỉ đặt <ma_xem_diem> trong đường dẫn của nút Xem điểm, loại tham số là URL (200), không đặt trong phần chữ. Không cần nút thì bỏ hẳn ma_xem_diem`,
      );
    return c.json(
      await motLan(x, async (t) => {
        await t.q(`update zalo_ket_noi set mau_tin = $1, mau_ten = $2, gia_tin = $3, mau_tham_so = $4::jsonb, loi = '', nghi_den = null`, [
          b.mau_tin,
          m.ten,
          m.gia,
          JSON.stringify(m.thamSo),
        ]);
        await nhatKy(t, x, 'zalo', `Chọn mẫu tin Zalo ${b.mau_tin}, giá ${m.gia} đ một tin`);
        return { ok: true, mau_ten: m.ten, gia_tin: m.gia };
      }),
    );
  });

  app.put('/api/zalo/bat', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const b = await body(
      c,
      z.object({ bat: z.boolean(), moi_ngay: z.number().int().min(1, 'Mỗi ngày ít nhất 1 tin').max(5000, 'Mỗi ngày nhiều nhất 5.000 tin') }),
    );
    return c.json(
      await motLan(x, async (t) => {
        const k = await docKetNoi(t, true);
        if (b.bat && !k.ma_lam_moi) throw vuong('Chưa nối với Zalo');
        if (b.bat && !k.mau_tin) throw vuong('Chưa chọn mẫu tin');
        // Bật lại thì chỉ tính hóa đơn từ lúc bật, tin đang chờ từ trước bỏ hết.
        if (b.bat && !k.bat) await t.q(`update tin_zalo set trang_thai = 'bo', ghi_chu = 'Đã tắt gửi tin' where trang_thai = 'cho'`);
        await t.q(
          `update zalo_ket_noi set bat = $1, moi_ngay = $2, bat_tu = case when $1 and not bat then now() else bat_tu end, loi = case when $1 then '' else loi end, nghi_den = null`,
          [b.bat, b.moi_ngay],
        );
        await nhatKy(t, x, 'zalo', `${b.bat ? 'Bật' : 'Tắt'} nhắn Zalo cảm ơn khách, mỗi ngày nhiều nhất ${b.moi_ngay} tin`);
        return { ok: true };
      }),
    );
  });

  /** Gửi thử một tin có nội dung mẫu. Zalo chỉ nhận số của người quản trị OA hoặc ứng dụng. */
  app.post('/api/zalo/gui-thu', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const b = await body(c, z.object({ sdt: z.string().trim().max(20) }));
    const sdt = sdtZalo(b.sdt);
    if (!sdt) throw new Loi(400, 'Số điện thoại phải là số di động 10 số');
    // Đổi mã vào nằm ngoài motLan: gửi hỏng thì chỉ bỏ dấu của lần gửi, không làm mất mã làm mới vừa cấp.
    return c.json(
      await choNguoi(
        voiMaVao(x.db, ch, mang, (vao) =>
          motLan(x, async (t) => {
            const k = await docKetNoi(t);
            if (!k.mau_tin) throw vuong('Chưa chọn mẫu tin');
            await nhatKy(t, x, 'zalo', 'Gửi thử một tin Zalo');
            await guiTin(mang, vao, {
              sdt,
              mau: k.mau_tin,
              duLieu: duLieuMau(k.mau_tham_so, NOI_DUNG_MAU),
              maTheoDoi: `thu${Date.now()}`,
              thu: true,
            });
            return { ok: true };
          }),
        ),
      ),
    );
  });

  // ---------------------------------------------------------------- từng khách
  app.get('/api/zalo/khach/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'khach.sua');
    const d = await khachCua(x.db, x, c.req.param('id'));
    const [k] = await x.db.q('select dong_y, dong_y_luc from zalo_khach where doi_tac_id = $1', [d.id]);
    const [t] = await x.db.q<{ n: number }>('select count(*)::int as n from tin_zalo where doi_tac_id = $1', [d.id]);
    return c.json({ bat: (await docKetNoi(x.db)).bat, dong_y: k?.dong_y ?? null, dong_y_luc: k?.dong_y_luc ?? null, so_tin: t!.n });
  });
  app.put('/api/zalo/khach/:id/dong-y', async (c) => {
    const x = c.get('ctx');
    can(x, 'khach.sua');
    const b = await body(c, z.object({ dong_y: z.boolean() }));
    return c.json(
      await motLan(x, async (t) => {
        const d = await khachCua(t, x, c.req.param('id'));
        await t.q(
          `insert into zalo_khach (doi_tac_id, dong_y, dong_y_luc, dong_y_ghi_boi) values ($1, $2, now(), $3)
           on conflict (doi_tac_id) do update set dong_y = excluded.dong_y, dong_y_luc = excluded.dong_y_luc, dong_y_ghi_boi = excluded.dong_y_ghi_boi`,
          [d.id, b.dong_y, x.nd.id],
        );
        await nhatKy(t, x, 'zalo', `${d.ma} ${b.dong_y ? 'đồng ý' : 'không đồng ý'} nhận tin Zalo`);
        return { ok: true };
      }),
    );
  });
  /** Đường dẫn riêng của một khách để tự xem điểm. `doi`: cấp mã khác, đường dẫn cũ hết mở được. */
  app.post('/api/zalo/khach/:id/duong-dan', async (c) => {
    const x = c.get('ctx');
    can(x, 'khach.sua');
    const b = await body(c, z.object({ doi: z.boolean().default(false) }));
    return c.json(
      await motLan(x, async (t) => {
        const d = await khachCua(t, x, c.req.param('id'));
        if (b.doi) await nhatKy(t, x, 'zalo', `Đổi đường dẫn xem điểm của ${d.ma}`);
        return { duong_dan: `/diem/${await maXemCua(t, d.id, b.doi)}` };
      }),
    );
  });
}
