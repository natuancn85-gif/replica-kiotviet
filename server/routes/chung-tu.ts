import type { Hono } from 'hono';
import { z } from 'zod';
import type { Quyen } from '../../shared/quyen.ts';
import { boDau } from '../../shared/tinh.ts';
import {
  banHang,
  datHang,
  doiHang,
  huyChungTu,
  ketThucDon,
  nhanHang,
  nhapHang,
  phieuKho,
  sanXuat,
  traHang,
  traNhap,
  zBan,
  zChuyen,
  zDat,
  zDoiHang,
  zKiem,
  zNhap,
  zSanXuat,
  zTraHang,
  zTraNhap,
  zXuat,
} from '../chung-tu.ts';
import type { BangChungTu, BangDong } from '../db.ts';
import { chiTietDichVu, QUYEN_DV } from '../dich-vu.ts';
import { Loi } from '../loi.ts';
import { type Bien, can, co, type NguCanh } from '../ngu-canh.ts';
import { DA_VE } from '../tien-ve.ts';
import { xemKhach } from '../xem-khach.ts';
import { body, type C, Loc, locNgay, sapXep, trang, tuTim, zId } from './chung.ts';

const QUYEN_LOAI: Record<string, Quyen[]> = {
  HD: ['ban.tao', 'bao_cao.xem'],
  TH: ['ban.tao', 'tra_hang.tao'],
  PN: ['nhap.tao'],
  TN: ['nhap.tao'],
  KK: ['kho.kiem'],
  CH: ['kho.chuyen'],
  XH: ['kho.xuat_huy'],
  DH: ['ban.tao', 'bao_cao.xem'],
  DN: ['nhap.tao'],
  SX: ['kho.san_xuat'],
  DV: QUYEN_DV,
};
function canLoai(x: NguCanh, loai: string) {
  if (!QUYEN_LOAI[loai]?.some((q) => co(x, q))) throw new Loi(403, 'Bạn không có quyền xem loại phiếu này');
}

const TU = `from chung_tu c left join doi_tac d on d.id = c.doi_tac_id join nguoi_dung n on n.id = c.nguoi_tao_id left join nguoi_dung b on b.id = c.nguoi_ban_id
  join chi_nhanh cn on cn.id = c.chi_nhanh_id left join chi_nhanh den on den.id = c.chi_nhanh_den_id left join chung_tu g on g.id = c.goc_id`;

function loc(c: C, x: NguCanh) {
  const loai = c.req.query('loai') ?? 'HD';
  canLoai(x, loai);
  const l = new Loc();
  l.them('c.loai = ?', loai);
  if (loai === 'CH') l.them(`c.chi_nhanh_id = ? or (c.chi_nhanh_den_id = ? and c.trang_thai <> 'tam')`, x.cn, x.cn);
  else l.them('c.chi_nhanh_id = ?', x.cn);
  if (!co(x, 'chung_tu.xem_het')) l.them('c.nguoi_tao_id = ? or c.nguoi_ban_id = ? or c.chi_nhanh_den_id = ?', x.nd.id, x.nd.id, x.cn);
  locNgay(l, c, 'c.thoi_gian');
  if (c.req.query('trang_thai')) l.them('c.trang_thai = any(?::text[])', c.req.query('trang_thai')!.split(','));
  if (c.req.query('nguoi')) l.them('c.nguoi_tao_id = ? or c.nguoi_ban_id = ?', zId.parse(c.req.query('nguoi')), zId.parse(c.req.query('nguoi')));
  if (c.req.query('doi_tac')) l.them('c.doi_tac_id = ?', zId.parse(c.req.query('doi_tac')));
  if (c.req.query('phuong_thuc'))
    l.them(
      'exists (select 1 from phieu_quy p where p.chung_tu_id = c.id and p.phuong_thuc = ? and p.dao_cua_id is null)',
      c.req.query('phuong_thuc'),
    );
  if (c.req.query('kenh')) l.them('c.kenh = ?', c.req.query('kenh'));
  if (c.req.query('con_no')) l.them(`c.tong > c.da_tra + c.tru_no and c.trang_thai <> 'huy'`);
  const q = boDau(c.req.query('q') ?? '');
  if (q)
    l.them(
      `lower(c.ma) like all (?::text[]) or lower(c.so_ngoai) like all (?::text[]) or exists (select 1 from the_lo z join lo_hang o on o.id = z.lo_id where z.chung_tu_id = c.id and lower(o.so_lo) like all (?::text[])) or d.ten_tim like all (?::text[]) or exists (select 1 from chung_tu_dong y join hang_hoa h on h.id = y.hang_hoa_id where y.chung_tu_id = c.id and h.ten_tim like all (?::text[]))`,
      tuTim(q),
      tuTim(q),
      tuTim(q),
      tuTim(q),
      tuTim(q),
    );
  return l;
}

/** Phiếu gửi ra màn hình: ngày hẹn đã đổi thành chữ trong câu lệnh. */
type PhieuXem = Omit<BangChungTu, 'hen_ngay'> & { hen_ngay: string | null };
/** Giá trị phiếu kho tính theo giá vốn, chỉ người có quyền mới thấy. */
const anVon = <T extends { loai: string; gia_tri_von?: string }>(x: NguCanh, r: T) => {
  if (co(x, 'gia_von.xem')) return r;
  const { gia_tri_von: _g, ...con } = r;
  return ['KK', 'CH', 'XH', 'SX'].includes(r.loai) ? { ...con, tong: null, tien_hang: null } : con;
};

export function routeChungTu(app: Hono<Bien>) {
  app.post('/api/ban-hang', async (c) => c.json(await banHang(c.get('ctx'), await body(c, zBan))));
  app.post('/api/tra-hang', async (c) => c.json(await traHang(c.get('ctx'), await body(c, zTraHang))));
  app.post('/api/doi-hang', async (c) => c.json(await doiHang(c.get('ctx'), await body(c, zDoiHang))));
  app.post('/api/san-xuat', async (c) => c.json(await sanXuat(c.get('ctx'), await body(c, zSanXuat))));
  app.post('/api/nhap-hang', async (c) => c.json(await nhapHang(c.get('ctx'), await body(c, zNhap))));
  app.post('/api/tra-nhap', async (c) => c.json(await traNhap(c.get('ctx'), await body(c, zTraNhap))));
  app.post('/api/kiem-kho', async (c) => c.json(await phieuKho(c.get('ctx'), { loai: 'KK', b: await body(c, zKiem) })));
  app.post('/api/xuat-huy', async (c) => c.json(await phieuKho(c.get('ctx'), { loai: 'XH', b: await body(c, zXuat) })));
  app.post('/api/chuyen-hang', async (c) => c.json(await phieuKho(c.get('ctx'), { loai: 'CH', b: await body(c, zChuyen) })));
  app.post('/api/chuyen-hang/:id/nhan', async (c) => c.json(await nhanHang(c.get('ctx'), zId.parse(c.req.param('id')))));
  app.post('/api/dat-hang', async (c) => c.json(await datHang(c.get('ctx'), 'DH', await body(c, zDat))));
  app.post('/api/dat-nhap', async (c) => c.json(await datHang(c.get('ctx'), 'DN', await body(c, zDat))));
  app.post('/api/chung-tu/:id/ket-thuc', async (c) =>
    c.json(
      await ketThucDon(
        c.get('ctx'),
        zId.parse(c.req.param('id')),
        await body(c, z.object({ phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat'), tai_khoan_id: zId.nullish() })),
      ),
    ),
  );
  app.post('/api/chung-tu/:id/huy', async (c) =>
    c.json(
      await huyChungTu(
        c.get('ctx'),
        zId.parse(c.req.param('id')),
        (await body(c, z.object({ ly_do: z.string().trim().min(3, 'Phải ghi lý do hủy').max(300) }))).ly_do,
      ),
    ),
  );

  app.get('/api/chung-tu', async (c) => {
    const x = c.get('ctx');
    const l = loc(c, x);
    const sx = sapXep(c, { ma: 'c.ma', thoi_gian: 'c.thoi_gian', tong: 'c.tong', da_tra: 'c.da_tra' }, 'c.thoi_gian desc, c.ma desc');
    const dong = await x.db.q<PhieuXem>(
      `select c.*, c.hen_ngay::text, d.ten as doi_tac, n.ten as nguoi_tao, b.ten as nguoi_ban, cn.ten as chi_nhanh, den.ten as chi_nhanh_den, g.ma as ma_goc,
              (select string_agg(t.ma, ', ' order by t.ma) from chung_tu t where t.goc_id = c.id and t.trang_thai <> 'huy') as ma_tra,
              (select count(*)::int from chung_tu_dong y where y.chung_tu_id = c.id) as so_mat_hang ${TU} ${l.sql} ${sx} ${trang(c)}`,
      l.ts,
    );
    // Dòng tổng bỏ qua phiếu tạm và phiếu đã hủy.
    const [s] = await x.db.q<{ tong_so: number; tong: number; da_tra: number; giam_gia: number; tien_hang: number }>(
      `select count(*)::int as tong_so, coalesce(sum(c.tong) filter (where s),0)::bigint as tong, coalesce(sum(c.da_tra) filter (where s),0)::bigint as da_tra,
        coalesce(sum(c.giam_gia) filter (where s),0)::bigint as giam_gia, coalesce(sum(c.tien_hang) filter (where s),0)::bigint as tien_hang
        ${TU} cross join lateral (select c.trang_thai not in ('tam','huy') as s) y ${l.sql}`,
      l.ts,
    );
    const { tong_so, ...tong } = s!;
    return c.json({ dong: dong.map((r) => anVon(x, r)), tong_so, tong: anVon(x, { ...tong, loai: c.req.query('loai') ?? 'HD' }) });
  });

  app.get('/api/chung-tu/:id', async (c) => {
    const x = c.get('ctx');
    const id = zId.parse(c.req.param('id'));
    const [ct] = await x.db.q<PhieuXem & { doi_tac_sdt: string | null }>(
      `select c.*, (select row_to_json(e) from (select ky_hieu, so, ngay::text from hoa_don_dien_tu where chung_tu_id = c.id) e) as hoa_don_dt, d.ten as doi_tac, d.ma as doi_tac_ma, d.sdt as doi_tac_sdt, d.dia_chi as doi_tac_dia_chi, d.no as doi_tac_no, d.diem as doi_tac_diem, c.hen_ngay::text, n.ten as nguoi_tao, b.ten as nguoi_ban, cn.ten as chi_nhanh,
        cn.dia_chi as chi_nhanh_dia_chi, cn.sdt as chi_nhanh_sdt, den.ten as chi_nhanh_den, g.ma as ma_goc, h.ten as huy_boi, r.ten as nhan_boi
        ${TU} left join nguoi_dung h on h.id = c.huy_boi_id left join nguoi_dung r on r.id = c.nhan_boi_id where c.id = $1`,
      [id],
    );
    if (!ct || (ct.chi_nhanh_id !== x.cn && ct.chi_nhanh_den_id !== x.cn)) throw new Loi(404, 'Không thấy chứng từ ở chi nhánh này');
    canLoai(x, ct.loai);
    if (!co(x, 'chung_tu.xem_het') && ![ct.nguoi_tao_id, ct.nguoi_ban_id].includes(x.nd.id) && ct.chi_nhanh_den_id !== x.cn)
      can(x, 'chung_tu.xem_het', 'Phiếu của người khác');
    const dong = await x.db.q<BangDong>(
      `select y.*, h.ma, h.ten, h.loai as loai_hang, h.theo_doi,
        (select json_agg(json_build_object('id', o.id, 'so_lo', o.so_lo, 'han_dung', o.han_dung, 'hang_hoa_id', o.hang_hoa_id, 'so_luong', s.sl) order by o.han_dung, o.so_lo) from (select z.lo_id, abs(sum(z.so_luong)) as sl from the_lo z where z.dong_id = y.id and z.chi_nhanh_id = c.chi_nhanh_id and (c.trang_thai <> 'huy' or z.thoi_gian < c.huy_luc) group by 1 having sum(z.so_luong) <> 0) s join lo_hang o on o.id = s.lo_id) as lo,
        (select json_agg(json_build_object('id', o.id, 'so_lo', o.so_lo, 'han_dung', o.han_dung, 'so_luong', s.sl) order by o.han_dung, o.so_lo)
           from (select z.lo_id, least(case c.loai when 'HD' then -sum(z.so_luong) else sum(z.so_luong) end, case when c.loai = 'PN' then k.so_luong end) as sl
                   from the_lo z left join ton_lo k on k.lo_id = z.lo_id and k.chi_nhanh_id = c.chi_nhanh_id
                  where c.loai in ('HD','PN') and (z.dong_id = y.id or z.dong_id in (select w.id from chung_tu_dong w where w.dong_goc_id = y.id)) group by z.lo_id, k.so_luong) s
           join lo_hang o on o.id = s.lo_id and o.hang_hoa_id = y.hang_hoa_id where s.sl > 0) as lo_con,
        (select v.ten from don_vi_tinh v where v.hang_hoa_id = y.hang_hoa_id and v.la_goc) as don_vi_goc,
        (select json_agg(json_build_object('ma', tp.ma, 'ten', tp.ten, 'so_luong', p.so_luong)) from chung_tu_tp p join hang_hoa tp on tp.id = p.hang_hoa_id where p.dong_id = y.id) as thanh_phan from chung_tu_dong y join chung_tu c on c.id = y.chung_tu_id join hang_hoa h on h.id = y.hang_hoa_id where y.chung_tu_id = $1 order by y.thu_tu`,
      [id],
    );
    const quy = await x.db.q(
      `select p.id, p.ma, p.chieu, p.so_tien, p.phuong_thuc, p.tai_khoan_id, p.da_huy, p.dao_cua_id, k.ten as tai_khoan, case when h.bat_tu is not null then ${DA_VE} end as da_ve from phieu_quy p cross join cau_hinh_tien_ve h join tai_khoan_quy k on k.id = p.tai_khoan_id where p.chung_tu_id = $1 order by p.thoi_gian, p.ma`,
      [id],
    );
    const tra = await x.db.q(`select id, loai, ma, tong, giam_gia, thoi_gian, trang_thai from chung_tu where goc_id = $1 order by thoi_gian`, [id]);
    const [giao] =
      ct.loai === 'HD'
        ? await x.db.q(
            'select g.*, g.hen_giao::text, d.ten as doi_tac from giao_hang g left join doi_tac d on d.id = g.doi_tac_id where g.chung_tu_id = $1',
            [id],
          )
        : [];
    const [voucher] = ct.voucher_id ? await x.db.q('select ma, kieu, giam, giam_toi_da, don_tu from voucher where id = $1', [ct.voucher_id]) : [];
    const [doi] = await x.db.q('select id, ma, loai from chung_tu where id = $1 or doi_cung_id = $2 limit 1', [ct.doi_cung_id, id]);
    const [khach] = await xemKhach(x, [{ id: ct.doi_tac_id, sdt: ct.doi_tac_sdt }], (k) => k.id);
    return c.json({
      ...anVon(x, { ...ct, doi_tac_sdt: khach!.sdt }),
      giao: giao ?? null,
      voucher: voucher ?? null,
      doi_cung: doi ?? null,
      dong: dong.map((d) => (co(x, 'gia_von.xem') ? d : { ...d, gia_tri_von: undefined })),
      quy,
      tra,
      dich_vu: ct.loai === 'DV' ? await chiTietDichVu(x, id) : null,
    });
  });
}
