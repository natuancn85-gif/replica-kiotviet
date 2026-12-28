// Đứng ở một hàng, một khách, một nhà cung cấp, một đơn đặt mà hỏi: còn gì liên quan tới nó. Mọi số đều cộng từ chứng từ, không lưu riêng.
import type { Hono } from 'hono';
import { z } from 'zod';
import type { DonCho, DonChoCuaHang, DongMuaBan, DonThieu } from '../../shared/kieu-noi.ts';
import { boDau } from '../../shared/tinh.ts';
import { dungCuaHang } from '../dang-dung.ts';
import type { BangChungTu } from '../db.ts';
import { coHang, thieuCuaDon } from '../hang.ts';
import { canXem } from '../ho-so.ts';
import { dangCo, voucherCuaKhach } from '../lien-quan.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, co, type NguCanh } from '../ngu-canh.ts';
import { nguoiTen, soPhieuDaLap, timMa } from '../tim-ma.ts';
import { canLoai, canXemPhieu, duocLoai } from '../xem-phieu.ts';
import { type C, Loc, sapXep, trang, tuTim, zId } from './chung.ts';

const NAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;
/** Màn hình gom các mã của cả trang rồi hỏi một lần, nhiều hơn mức này thì chia ra. */
const MA_MOI_LAN = 100;
const maSo = (c: C) => zId.parse(c.req.param('id'));
const hangCua = (c: C) => {
  const x = c.get('ctx');
  can(x, 'hang.xem');
  return coHang(x, maSo(c));
};

/** Khách, nhà cung cấp, bên giao ở chi nhánh đang làm, sau khi hỏi quyền xem danh sách của loại đó. */
async function doiTac(x: NguCanh, id: string) {
  const [d] = await x.db.q<{ id: string; loai: string }>('select id, loai from doi_tac where id = $1 and chi_nhanh_id = $2', [id, x.cn]);
  if (!d) throw new Loi(404, 'Không thấy đối tác ở chi nhánh này');
  canXem(x, d.loai);
  return d;
}
/** Người không được xem hết phiếu thì chỉ cộng những phiếu của mình. */
const phieuMinh = (l: Loc, x: NguCanh) => (co(x, 'chung_tu.xem_het') ? l : l.them('c.nguoi_tao_id = ? or c.nguoi_ban_id = ?', x.nd.id, x.nd.id));

/** Các đơn còn chờ giao có hàng này: đúng những đơn tạo nên số Khách đặt, Đặt nhà cung cấp ở danh sách hàng hóa. */
async function donCho(x: NguCanh, hang: string): Promise<DonChoCuaHang> {
  const ds = await x.db.q<DonCho & { cua: string[] }>(
    `select c.id, c.ma, c.loai, c.trang_thai, c.thoi_gian, c.hen_ngay::text, coalesce(c.hen_ngay < ${NAY}, false) as tre, d.ma as doi_tac_ma, d.ten as doi_tac, y.ten_don_vi as don_vi,
        sum(y.so_luong - y.so_da_tra) as con, round(sum((y.so_luong - y.so_da_tra) * y.quy_doi), 3) as con_goc, array[c.nguoi_tao_id, c.nguoi_ban_id] as cua
       from chung_tu_dong y join chung_tu c on c.id = y.chung_tu_id left join doi_tac d on d.id = c.doi_tac_id
      where y.hang_hoa_id = $2 and c.chi_nhanh_id = $1 and c.loai in ('DH','DN') and c.trang_thai in ('cho','mot_phan') and y.so_luong > y.so_da_tra
      group by c.id, d.id, y.ten_don_vi order by c.loai, c.hen_ngay nulls last, c.thoi_gian, c.ma, y.ten_don_vi`,
    [x.cn, hang],
  );
  const thay = ds.filter((d) => duocLoai(x, d.loai) && (co(x, 'chung_tu.xem_het') || d.cua.includes(x.nd.id)));
  const an = new Set(ds.map((d) => d.id)).size - new Set(thay.map((d) => d.id)).size;
  return { dong: thay.map(({ cua: _, ...d }) => d), an };
}

/**
 * Hàng nào với người nào, mua bán bao nhiêu, giá lần gần nhất. Đứng ở hàng thì gộp theo người, đứng ở người thì gộp theo hàng.
 * Phiếu trả trừ vào số lượng và tiền. Giá lấy ở lần gần nhất, sau mọi khoản giảm, không tính món được tặng.
 */
async function muaBan(c: C, o: { ban: boolean; hang?: string; nguoi?: string }) {
  const x = c.get('ctx');
  const [di, ve] = o.ban ? ['HD', 'TH'] : ['PN', 'TN'];
  canLoai(x, di!);
  const l = new Loc().them(`c.chi_nhanh_id = ? and c.loai in ('${di}','${ve}') and c.trang_thai = 'hoan_thanh'`, x.cn);
  if (o.hang) l.them('y.hang_hoa_id = ?', o.hang);
  if (o.nguoi) l.them('c.doi_tac_id = ?', o.nguoi);
  phieuMinh(l, x);
  const k = o.hang ? 'c.doi_tac_id' : 'y.hang_hoa_id';
  const trong = o.ban ? 'Khách lẻ' : 'Không ghi nhà cung cấp';
  const cuoi = (cot: string) => `(array_agg(${cot} order by thoi_gian desc, ma desc) filter (where di))[1]`;
  const ts = [...l.ts, tuTim(boDau(c.req.query('q') ?? ''))];
  const TU = `with d as (
      select c.id, c.ma, c.loai = '${di}' as di, c.thoi_gian, ${k} as k, sum(y.so_luong * y.quy_doi) as sl, sum(y.thanh_tien - y.giam_phan_bo) as tien,
             round(sum(y.thanh_tien - y.giam_phan_bo) filter (where y.qua_km_id is null)::numeric / nullif(sum(y.so_luong * y.quy_doi) filter (where y.qua_km_id is null), 0))::bigint as gia
        from chung_tu c join chung_tu_dong y on y.chung_tu_id = c.id ${l.sql} group by c.id, ${k}),
    g as (
      select k, count(*) filter (where di)::int as so_lan, round(sum(case when di then sl else -sl end), 3) as so_luong, sum(case when di then tien else -tien end)::bigint as tien,
             max(thoi_gian) filter (where di) as lan_cuoi, ${cuoi('id')} as phieu_id, ${cuoi('ma')} as ma_phieu, ${cuoi('gia')} as gia_cuoi
        from d group by k having bool_or(di)),
    r as (
      select n.id, n.ma, coalesce(n.ten, '${trong}') as ten, coalesce(n.ten_tim, bo_dau('${trong}')) as ten_tim, g.so_lan, g.so_luong, g.tien, g.gia_cuoi, g.lan_cuoi, g.phieu_id, g.ma_phieu,
             (select v.ten from don_vi_tinh v where v.hang_hoa_id = ${o.hang ? `$2` : 'n.id'} and v.la_goc) as don_vi
        from g left join ${o.hang ? 'doi_tac' : 'hang_hoa'} n on n.id = g.k)
    `;
  const LOC = `from r where r.ten_tim like all ($${ts.length}::text[])`;
  const sx = sapXep(
    c,
    { ten: 'r.ten_tim', so_lan: 'r.so_lan', so_luong: 'r.so_luong', tien: 'r.tien', gia_cuoi: 'r.gia_cuoi', lan_cuoi: 'r.lan_cuoi' },
    'r.lan_cuoi desc, r.ma',
  );
  const dong = await x.db.q<DongMuaBan>(
    `${TU} select r.id, r.ma, r.ten, r.don_vi, r.so_lan, r.so_luong, r.tien, r.gia_cuoi, r.lan_cuoi, r.phieu_id, r.ma_phieu ${LOC} ${sx} ${trang(c)}`,
    ts,
  );
  const [s] = await x.db.q<{ n: number; tien: number }>(`${TU} select count(*)::int as n, coalesce(sum(r.tien), 0)::bigint as tien ${LOC}`, ts);
  return { dong, tong_so: s!.n, tong: { tien: s!.tien } };
}

export function routeLienQuan(app: Hono<Bien>) {
  /** Trong các mã này, mã nào mở được và mở ra thứ gì. Mã không có hoặc không được xem thì không nhắc tới. */
  app.get('/api/tim-ma', async (c) => {
    const ma = z
      .array(z.string().max(60))
      .max(MA_MOI_LAN)
      .parse([...new Set((c.req.query('ma') ?? '').split(',').filter(Boolean))]);
    return c.json(ma.length ? await timMa(c.get('ctx'), ma) : []);
  });
  app.get('/api/nguoi/:id/phieu', async (c) => c.json(await soPhieuDaLap(c.get('ctx'), maSo(c))));
  app.get('/api/nguoi', async (c) => c.json(await nguoiTen(c.get('ctx'), z.string().trim().min(1).max(200).parse(c.req.query('ten')))));
  app.get('/api/hang-hoa/:id/don-cho', async (c) => c.json(await donCho(c.get('ctx'), await hangCua(c))));
  app.get('/api/hang-hoa/:id/dung-o', async (c) => c.json(await dungCuaHang(c.get('ctx'), await hangCua(c))));
  /** Ai đã mua hàng này, hoặc đã nhập hàng này của ai. */
  app.get('/api/hang-hoa/:id/doi-tac', async (c) => {
    const hang = await hangCua(c);
    return c.json(await muaBan(c, { ban: z.enum(['khach', 'ncc']).parse(c.req.query('loai')) === 'khach', hang }));
  });
  /** Khách này đã mua những gì, hoặc nhà cung cấp này đã giao những gì. */
  app.get('/api/doi-tac/:id/hang-hoa', async (c) => {
    const d = await doiTac(c.get('ctx'), maSo(c));
    if (d.loai === 'giao_hang') throw vuong('Bên giao hàng không mua bán hàng');
    return c.json(await muaBan(c, { ban: d.loai === 'khach', nguoi: d.id }));
  });
  app.get('/api/doi-tac/:id/dang-co', async (c) => {
    const x = c.get('ctx');
    return c.json(await dangCo(x, await doiTac(x, maSo(c))));
  });
  app.get('/api/doi-tac/:id/voucher', async (c) => {
    const x = c.get('ctx');
    const d = await doiTac(x, maSo(c));
    return c.json(d.loai === 'khach' ? await voucherCuaKhach(x, d.id) : []);
  });
  /** Đơn khách đặt còn thiếu hàng gì, để lập đơn đặt nhà cung cấp cho đúng đơn này. */
  app.get('/api/dat-hang/:id/con-thieu', async (c) => {
    const x = c.get('ctx');
    can(x, 'nhap.tao');
    const [don] = await x.db.q<BangChungTu & { ten: string | null; hen: string | null }>(
      `select c.*, d.ten, c.hen_ngay::text as hen from chung_tu c left join doi_tac d on d.id = c.doi_tac_id where c.id = $1 and c.loai = 'DH'`,
      [maSo(c)],
    );
    const ct = canXemPhieu(x, don);
    const kq: DonThieu = { id: ct.id, ma: ct.ma, doi_tac: ct.ten, hen_ngay: ct.hen, dong: await thieuCuaDon(x.db, x.cn, ct.id) };
    return c.json(kq);
  });
}
