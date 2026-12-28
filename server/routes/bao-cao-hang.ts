// Báo cáo theo hàng: hàng bán theo khách, theo nhân viên; hàng nhập theo nhà cung cấp; giá trị kho; xuất nhập tồn theo loại phiếu; xuất hủy.
import type { Hono } from 'hono';
import { z } from 'zod';
import {
  type DongGiaTriKho,
  type DongHangBan,
  type DongKhoChiTiet,
  type DongKhoKy,
  type DongNhapHang,
  type DongNhapNcc,
  type DongXuatHuy,
  LOAI_NHAP,
  LOAI_XUAT,
} from '../../shared/kieu.ts';
import {
  bangBan,
  bangHang,
  boGiaTri,
  boVon,
  canGiaNhap,
  dauNgay,
  hetNgay,
  locBan,
  locHang,
  locTheoDoiTac,
  locTheoHang,
  NOI_GOP,
  NOI_HANG_BAN,
  phanKy,
  type SoBan,
  trongKy,
} from '../bao-cao.ts';
import type { Dong } from '../db.ts';
import { type Bien, can, co } from '../ngu-canh.ts';
import { docKy, docLoc, Loc, locKy, sapXep, trang } from './chung.ts';

const [TU, DEN] = [dauNgay(2), hetNgay(3)];
const ky = (cot: string) => `${cot} >= ${TU} and ${cot} < ${DEN}`;
const cong = (ds: readonly string[], bang: string) => ds.map((o) => `coalesce(sum(${bang}.${o}),0) as ${o}`).join(', ');
const congTien = (ds: readonly string[], bang: string) => ds.map((o) => `coalesce(sum(${bang}.${o}),0)::bigint as ${o}`).join(', ');
const NOI_DV = 'join don_vi_tinh d on d.hang_hoa_id = g.id and d.la_goc';

const NGUOI = {
  khach: { noi: 'left join doi_tac p on p.id = v.doi_tac_id', ma: 'p.ma', trong: 'Khách lẻ', xep: 'p.ten_tim' },
  nhan_vien: { noi: 'left join nguoi_dung p on p.id = v.nguoi_ban_id', ma: 'null::text', trong: 'Chưa ghi người bán', xep: 'p.ten' },
};

function routeHangBan(app: Hono<Bien>) {
  // Mỗi cặp hàng và khách, hoặc hàng và người bán, là một dòng. Cộng mọi dòng thì đúng bằng báo cáo bán hàng xem theo hàng.
  app.get('/api/bao-cao/hang-ban', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const n = NGUOI[z.enum(['khach', 'nhan_vien']).parse(c.req.query('theo') || 'khach')];
    const theoNguoi = z.enum(['hang', 'nguoi']).parse(c.req.query('xep') || 'hang') === 'nguoi';
    const l = locKy(x.cn, tu, den).them(`v.chi_nhanh_id = $1 and ${ky('v.luc')}`);
    locBan(l, b, tim);
    const [hang, nguoi] = ['z.ten_tim, z.g', 'z.xep nulls last, z.p nulls last'];
    const sap = sapXep(
      c,
      { doanh_thu: 'z.doanh_thu', so_luong: 'z.so_luong', tien_tra: 'z.tien_tra' },
      `${theoNguoi ? nguoi : hang}, z.doanh_thu desc, ${theoNguoi ? hang : nguoi}`,
    );
    const r = await bangBan<DongHangBan & SoBan>(x.db, l, {
      het: DEN,
      cot: [`g.id || ':' || coalesce(p.id::text, '') as id`, 'g.ma', 'g.ten', `${n.ma} as nguoi_ma`, `coalesce(p.ten, '${n.trong}') as nguoi`],
      them: `g.id as g, g.ten_tim, p.id as p, ${n.xep} as xep`,
      noi: `${NOI_HANG_BAN(b)} ${n.noi}`,
      nhom: 'g.id, p.id',
      xep: sap,
      trang: trang(c),
      chiHang: true,
    });
    return c.json({ ...r, dong: r.dong.map((d) => boVon(x, d)), tong: boVon(x, r.tong) });
  });
}

/** Phiếu nhập, trả nhập tính vào kỳ. Phiếu tạm bị bỏ cũng mang chữ hủy nhưng chưa hề vào kho nên không tính. */
const PHIEU_NHAP = `select c.*, ${phanKy(TU, DEN)} as dau from chung_tu c
    where c.chi_nhanh_id = $1 and c.loai in ('PN','TN') and c.trang_thai in ('hoan_thanh','huy') and ${trongKy(TU, DEN)}
      and (c.trang_thai <> 'huy' or exists (select 1 from the_kho k where k.chung_tu_id = c.id))`;

function routeNhap(app: Hono<Bien>) {
  app.get('/api/bao-cao/nhap-hang', async (c) => {
    const x = c.get('ctx');
    canGiaNhap(x);
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const l = locKy(x.cn, tu, den).them('c.dau <> 0');
    locTheoDoiTac(l, 'c.doi_tac_id', b, tim.doiTac);
    const O = ['tien_hang', 'giam_gia', 'chi_phi', 'nhap', 'tra', 'thuan'];
    const nen = `with c as (${PHIEU_NHAP}), s as (
        select c.doi_tac_id, c.dau, c.loai, case c.loai when 'PN' then c.dau * c.tien_hang else 0 end as tien_hang, case c.loai when 'PN' then c.dau * c.giam_gia else 0 end as giam_gia,
          case c.loai when 'PN' then c.dau * c.phu_phi else 0 end as chi_phi, case c.loai when 'PN' then c.dau * c.tong else 0 end as nhap, case c.loai when 'TN' then c.dau * c.tong else 0 end as tra,
          case c.loai when 'PN' then c.dau * c.tong else -c.dau * c.tong end as thuan from c ${l.sql})`;
    const COT = `coalesce(sum(greatest(s.dau, 0)) filter (where s.loai = 'PN'),0)::int as so_phieu, coalesce(sum(greatest(s.dau, 0)) filter (where s.loai = 'TN'),0)::int as so_phieu_tra, ${congTien(O, 's')}`;
    const dong = await x.db.q<DongNhapNcc>(
      `${nen} select coalesce(p.id::text, 'khong') as id, p.ma, coalesce(p.ten, 'Không ghi nhà cung cấp') as ten, ${COT} from s left join doi_tac p on p.id = s.doi_tac_id group by p.id
        ${sapXep(c, Object.fromEntries(['ten', ...O].map((o) => [o, o])), 'thuan desc, ten, id')} ${trang(c)}`,
      l.ts,
    );
    const [s] = await x.db.q(`${nen} select count(distinct coalesce(s.doi_tac_id::text, ''))::int as tong_so, ${COT} from s`, l.ts);
    const { tong_so, ...tong } = s!;
    return c.json({ dong, tong_so, tong });
  });

  // Từng hàng nhập theo nhà cung cấp. Tiền hàng đã trừ phần giảm giá cả phiếu; chi phí nhập nằm trên cả phiếu nên không chia vào đây.
  app.get('/api/bao-cao/hang-nhap', async (c) => {
    const x = c.get('ctx');
    canGiaNhap(x);
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const theoNguoi = z.enum(['hang', 'nguoi']).parse(c.req.query('xep') || 'nguoi') === 'nguoi';
    const l = locKy(x.cn, tu, den).them('c.dau <> 0');
    locTheoDoiTac(l, 'c.doi_tac_id', b, tim.doiTac);
    locTheoHang(l, 'y.hang_hoa_id', b, tim.hang);
    const nen = `with c as (${PHIEU_NHAP}), s as (select c.doi_tac_id, y.hang_hoa_id, c.id as phieu, c.loai, c.dau, c.dau * y.so_luong * y.quy_doi as sl, c.dau * (y.thanh_tien - y.giam_phan_bo) as tien
        from c join chung_tu_dong y on y.chung_tu_id = c.id ${l.sql})`;
    const COT = `count(distinct s.phieu) filter (where s.loai = 'PN' and s.dau > 0)::int as so_phieu, coalesce(sum(s.sl) filter (where s.loai = 'PN'),0) as sl_nhap, coalesce(sum(s.sl) filter (where s.loai = 'TN'),0) as sl_tra,
        coalesce(sum(s.tien) filter (where s.loai = 'PN'),0)::bigint as nhap, coalesce(sum(s.tien) filter (where s.loai = 'TN'),0)::bigint as tra, coalesce(sum(case s.loai when 'PN' then s.tien else -s.tien end),0)::bigint as thuan`;
    const TU_NHAP = `from s join hang_hoa h on h.id = s.hang_hoa_id ${NOI_GOP(b)} left join doi_tac p on p.id = s.doi_tac_id`;
    const [hang, nguoi] = ['g.ten_tim, g.id', 'p.ten_tim nulls last, p.id'];
    const dong = await x.db.q<DongNhapHang>(
      `${nen} select g.id || ':' || coalesce(p.id::text, '') as id, g.ma, g.ten, p.ma as nguoi_ma, coalesce(p.ten, 'Không ghi nhà cung cấp') as nguoi, ${COT} ${TU_NHAP} group by g.id, p.id
        ${sapXep(c, { sl_nhap: 'sl_nhap', sl_tra: 'sl_tra', nhap: 'nhap', tra: 'tra', thuan: 'thuan' }, theoNguoi ? `${nguoi}, ${hang}` : `${hang}, ${nguoi}`)} ${trang(c)}`,
      l.ts,
    );
    const [tong] = await x.db.q(`${nen} select ${COT} from s`, l.ts);
    const [dem] = await x.db.q<{ n: number }>(`${nen} select count(*)::int as n from (select 1 ${TU_NHAP} group by g.id, p.id) z`, l.ts);
    return c.json({ dong, tong_so: dem!.n, tong });
  });
}

/** Mỗi loại dòng thẻ kho vào một ô. Dòng cộng kho nằm ở phần nhập, dòng trừ kho nằm ở phần xuất, giống báo cáo Xuất nhập tồn. */
const O_KHO: Record<(typeof LOAI_NHAP | typeof LOAI_XUAT)[number], string> = {
  nhap: `k.loai = 'nhap'`,
  khach_tra: `k.loai = 'tra_hang'`,
  chuyen_den: `k.loai = 'chuyen_den'`,
  kiem_thua: `k.loai = 'kiem_kho'`,
  san_xuat_vao: `k.loai = 'san_xuat'`,
  huy_vao: `k.loai = 'huy'`,
  khai_dau: `k.loai = 'dau_ky'`,
  ban: `k.loai = 'ban'`,
  tra_nhap: `k.loai = 'tra_nhap'`,
  chuyen_di: `k.loai = 'chuyen_di'`,
  xuat_huy: `k.loai = 'xuat_huy' and coalesce(c.loai_xuat, '') = ''`,
  xuat_dung: `k.loai = 'xuat_huy' and c.loai_xuat = 'noi_bo'`,
  kiem_thieu: `k.loai = 'kiem_kho'`,
  san_xuat_ra: `k.loai = 'san_xuat'`,
  huy_ra: `k.loai = 'huy'`,
};

function routeKho(app: Hono<Bien>) {
  app.get('/api/bao-cao/kho-chi-tiet', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const l = locKy(x.cn, tu, den).them(`k.chi_nhanh_id = $1 and k.thoi_gian < ${DEN}`);
    locTheoHang(l, 'k.hang_hoa_id', b, tim.hang);
    const trong = `k.thoi_gian >= ${TU}`;
    const o = (ten: keyof typeof O_KHO, dau: 1 | -1) =>
      ['so_luong', 'gia_tri'].map(
        (cot) =>
          `coalesce(sum(${dau < 0 ? '-' : ''}k.${cot}) filter (where ${trong} and k.so_luong ${dau < 0 ? '<' : '>'} 0 and ${O_KHO[ten]}),0) as ${cot === 'gia_tri' ? 'gt_' : ''}${ten}`,
      );
    const SL = ['dau', ...LOAI_NHAP, ...LOAI_XUAT, 'cuoi'];
    const O = [...SL, ...SL.map((k) => `gt_${k}`), 'gt_dieu_chinh'];
    const nen = `with s as (select k.hang_hoa_id, coalesce(sum(k.so_luong) filter (where not ${trong}),0) as dau, coalesce(sum(k.gia_tri + k.dieu_chinh) filter (where not ${trong}),0) as gt_dau,
          ${LOAI_NHAP.flatMap((k) => o(k, 1)).join(', ')}, ${LOAI_XUAT.flatMap((k) => o(k, -1)).join(', ')}, coalesce(sum(k.dieu_chinh) filter (where ${trong}),0) as gt_dieu_chinh,
          sum(k.so_luong) as cuoi, sum(k.gia_tri + k.dieu_chinh) as gt_cuoi
        from the_kho k left join chung_tu c on c.id = k.chung_tu_id and k.loai = 'xuat_huy' ${l.sql} group by 1),
      t as (select g.id, ${cong(O, 's')} from s join hang_hoa h on h.id = s.hang_hoa_id ${NOI_GOP(b)} group by g.id)`;
    const { dong, tong, tong_so } = await bangHang<DongKhoChiTiet>(x.db, nen, l.ts, {
      so: O,
      duoi: `${sapXep(c, { ten: 'g.ten_tim', ...Object.fromEntries(SL.map((k) => [k, `t.${k}`])) }, 'g.ten_tim, g.id')} ${trang(c)}`,
    });
    return c.json({ dong: dong.map((r) => boGiaTri(x, r)), tong_so, tong: boGiaTri(x, tong) });
  });

  // Những dòng thẻ kho đã cộng thành một ô của hai bảng xuất nhập tồn. `o` là tên cột ở bảng trên, còn `vao`, `ra` là cả phần nhập, cả phần xuất.
  app.get('/api/bao-cao/dong-kho', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const o = z
      .enum(['vao', 'ra', ...LOAI_NHAP, ...LOAI_XUAT])
      .optional()
      .parse(c.req.query('o') || undefined);
    const l = locKy(x.cn, tu, den).them(`k.chi_nhanh_id = $1 and ${ky('k.thoi_gian')}`);
    if (o) l.them(`k.so_luong ${o === 'ra' || LOAI_XUAT.some((k) => k === o) ? '<' : '>'} 0`);
    if (o && o !== 'vao' && o !== 'ra') l.them(O_KHO[o]);
    locTheoHang(l, 'k.hang_hoa_id', b, tim.hang);
    const TU_KHO = 'from the_kho k join hang_hoa h on h.id = k.hang_hoa_id left join chung_tu c on c.id = k.chung_tu_id';
    const [s] = await x.db.q(
      `select count(*)::int as tong_so, coalesce(sum(k.so_luong),0)::text as so_luong, coalesce(sum(k.gia_tri),0)::text as gt_kho ${TU_KHO} ${l.sql}`,
      l.ts,
    );
    const dong = await x.db.q<DongKhoKy>(
      `select k.stt as id, k.thoi_gian, k.loai, k.chung_tu_id, k.ma_chung_tu, d.loai as doi_tac_loai, d.ma as doi_tac_ma, d.ten as doi_tac, h.ma, h.ten, k.so_luong::text as so_luong, k.gia_tri::text as gt_kho, k.ton_cuoi::text as ton_cuoi
        ${TU_KHO} left join doi_tac d on d.id = c.doi_tac_id ${l.sql} ${sapXep(c, { thoi_gian: 'k.thoi_gian', so_luong: 'k.so_luong' }, 'k.stt desc')} ${trang(c)}`,
      l.ts,
    );
    const { tong_so, ...tong } = s!;
    return c.json({ dong: dong.map((r) => boGiaTri(x, r)), tong_so, tong: boGiaTri(x, tong as Dong) });
  });

  // Không gửi ngày thì lấy thẳng sổ tồn đang có. Có ngày thì cộng thẻ kho tới hết ngày đó.
  app.get('/api/bao-cao/gia-tri-kho', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { b, tim } = docLoc(c);
    const ngay = z.iso
      .date()
      .optional()
      .parse(c.req.query('den') || undefined);
    const l = new Loc();
    l.ts.push(x.cn);
    const ton = ngay
      ? `(select k.hang_hoa_id, sum(k.so_luong) as so_luong, sum(k.gia_tri + k.dieu_chinh) as gia_tri from the_kho k where k.chi_nhanh_id = $1 and k.thoi_gian < ${hetNgay(l.ts.push(ngay))} group by 1)`
      : '(select k.hang_hoa_id, k.so_luong, k.gia_tri from ton_kho k where k.chi_nhanh_id = $1)';
    const bang = b.bang_gia && b.bang_gia !== 'chung' && b.bang_gia !== 'khong_ro' ? `$${l.ts.push(b.bang_gia)}::uuid` : null;
    const gia = bang ? `coalesce((select r.gia from bang_gia_dong r where r.bang_gia_id = ${bang} and r.don_vi_id = d.id), d.gia_ban)` : 'd.gia_ban';
    l.them('k.so_luong <> 0 or k.gia_tri <> 0');
    locHang(l, b, tim.hang);
    const nen = `with t as (select g.id, sum(k.so_luong) as so_luong, sum(k.gia_tri) as gt_kho, sum(k.so_luong * ${gia}) as tien_ban, case when count(*) = 1 then min(${gia}) end as gia_ban
        from ${ton} k join hang_hoa h on h.id = k.hang_hoa_id join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc ${NOI_GOP(b)} ${l.sql} group by g.id)`;
    const dong = await x.db.q<DongGiaTriKho>(
      `${nen} select t.*, case when t.so_luong > 0 then round(t.gt_kho / t.so_luong, 4) end as gia_von, g.ma, g.ten, d.ten as don_vi, g.nhom_id, n.ten as nhom
        from t join hang_hoa g on g.id = t.id ${NOI_DV} left join nhom_hang n on n.id = g.nhom_id
        ${sapXep(c, { ten: 'g.ten_tim', so_luong: 't.so_luong', tien_ban: 't.tien_ban', ...(co(x, 'gia_von.xem') && { gt_kho: 't.gt_kho' }) }, 'g.ten_tim, g.id')} ${trang(c)}`,
      l.ts,
    );
    const [s] = await x.db.q(`${nen} select count(*)::int as tong_so, ${cong(['so_luong', 'gt_kho', 'tien_ban'], 't')} from t`, l.ts);
    const { tong_so, ...tong } = s!;
    return c.json({ dong: dong.map((r) => boGiaTri(x, r)), tong_so, tong: boGiaTri(x, tong as Dong) });
  });

  // Xuất hủy và xuất dùng, đã trừ phiếu bị hủy, cùng luật với hai dòng này ở Kết quả kinh doanh.
  app.get('/api/bao-cao/xuat-huy', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const l = locKy(x.cn, tu, den).them(`k.chi_nhanh_id = $1 and c.loai = 'XH' and ${ky('k.thoi_gian')}`);
    const loai = z
      .enum(['huy', 'noi_bo'])
      .optional()
      .parse(c.req.query('loai_xuat') || undefined);
    if (loai) l.them('c.loai_xuat = ?', loai === 'huy' ? '' : loai);
    if (b.nguoi_tao) l.them('c.nguoi_tao_id = ?', b.nguoi_tao);
    locHang(l, b, tim.hang);
    const o = (cot: string, dk: string, ten: string) => `coalesce(-sum(k.${cot}) filter (where c.loai_xuat = '${dk}'),0) as ${ten}`;
    const COT = `count(distinct c.id) filter (where c.trang_thai <> 'huy' or c.huy_luc >= ${DEN})::int as so_phieu, ${o('so_luong', '', 'huy')}, ${o('so_luong', 'noi_bo', 'dung')}, ${o('gia_tri', '', 'gt_huy')}, ${o('gia_tri', 'noi_bo', 'gt_dung')}
      from the_kho k join chung_tu c on c.id = k.chung_tu_id join hang_hoa h on h.id = k.hang_hoa_id ${NOI_GOP(b)}`;
    const dong = await x.db.q<DongXuatHuy>(
      `select t.*, g.ma, g.ten, d.ten as don_vi, count(*) over ()::int as tong_so from (select g.id, ${COT} ${l.sql} group by g.id) t join hang_hoa g on g.id = t.id ${NOI_DV}
        ${sapXep(c, { ten: 'g.ten_tim', huy: 't.huy', dung: 't.dung', ...(co(x, 'gia_von.xem') && { gt_huy: 't.gt_huy', gt_dung: 't.gt_dung' }) }, 'g.ten_tim, g.id')} ${trang(c)}`,
      l.ts,
    );
    const [s] = await x.db.q(`select count(distinct g.id)::int as tong_so, ${COT} ${l.sql}`, l.ts);
    const { tong_so, ...tong } = s!;
    return c.json({ dong: dong.map((r) => boGiaTri(x, r)), tong_so, tong: boGiaTri(x, tong as Dong) });
  });
}

/** Đơn đã giao đủ, bị kết thúc sớm hoặc bị hủy thì không còn chờ giao: phần chưa giao tính là không giao nữa. */
const CON_CHO = `c.trang_thai in ('cho','mot_phan')`;
const O_DAT = `coalesce(sum(y.so_luong * y.quy_doi),0) as dat, coalesce(sum(y.so_da_tra * y.quy_doi),0) as da_giao,
  coalesce(sum((y.so_luong - y.so_da_tra) * y.quy_doi) filter (where ${CON_CHO}),0) as con_lai, coalesce(sum((y.so_luong - y.so_da_tra) * y.quy_doi) filter (where not ${CON_CHO}),0) as thoi,
  coalesce(sum(y.thanh_tien - y.giam_phan_bo),0)::bigint as gia_tri, coalesce(round(sum((y.thanh_tien - y.giam_phan_bo) * y.so_da_tra / nullif(y.so_luong, 0))),0)::bigint as tien_giao,
  coalesce(round(sum((y.thanh_tien - y.giam_phan_bo) * (y.so_luong - y.so_da_tra) / nullif(y.so_luong, 0)) filter (where ${CON_CHO})),0)::bigint as tien_con`;

function routeDatHang(app: Hono<Bien>) {
  // Số đã giao lấy ở dòng của đơn đặt: hóa đơn giao từ đơn thì cộng vào, hủy hóa đơn đó thì trừ lại.
  app.get('/api/bao-cao/dat-hang', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const theo = z.enum(['hang', 'don']).parse(c.req.query('theo') || 'hang');
    const tt = z
      .enum(['cho', 'mot_phan', 'hoan_thanh', 'huy', 'chua_xong'])
      .optional()
      .parse(c.req.query('trang_thai') || undefined);
    const l = locKy(x.cn, tu, den).them(`c.chi_nhanh_id = $1 and c.loai = 'DH' and ${ky('c.thoi_gian')}`);
    // Không chọn trạng thái thì bỏ đơn tạm và đơn hủy, như dòng tổng của danh sách đơn đặt.
    l.them(!tt ? `c.trang_thai not in ('tam','huy')` : tt === 'chua_xong' ? CON_CHO : `c.trang_thai = '${tt}'`);
    if (b.nguoi_ban) l.them('c.nguoi_ban_id = ?', b.nguoi_ban);
    locTheoDoiTac(l, 'c.doi_tac_id', b, tim.doiTac);
    locHang(l, b, tim.hang);
    const TU_DON = `from chung_tu c join chung_tu_dong y on y.chung_tu_id = c.id join hang_hoa h on h.id = y.hang_hoa_id`;
    const SAP = Object.fromEntries(['dat', 'da_giao', 'con_lai', 'gia_tri', 'tien_giao', 'tien_con'].map((k) => [k, `t.${k}`]));
    const dong =
      theo === 'hang'
        ? await x.db.q(
            `select t.*, g.ma, g.ten, d.ten as don_vi from (select g.id, count(distinct c.id)::int as so_don, ${O_DAT} ${TU_DON} ${NOI_GOP(b)} ${l.sql} group by g.id) t join hang_hoa g on g.id = t.id ${NOI_DV}
              ${sapXep(c, { ten: 'g.ten_tim', ...SAP }, 'g.ten_tim, g.id')} ${trang(c)}`,
            l.ts,
          )
        : await x.db.q(
            `select t.*, c.ma, c.thoi_gian, c.trang_thai, c.hen_ngay::text, c.tong, c.coc_con, p.ten as doi_tac, p.ma as doi_tac_ma, u.ten as nguoi_ban
              from (select c.id, ${O_DAT} ${TU_DON} ${l.sql} group by c.id) t join chung_tu c on c.id = t.id left join doi_tac p on p.id = c.doi_tac_id left join nguoi_dung u on u.id = c.nguoi_ban_id
              ${sapXep(c, { ma: 'c.ma', thoi_gian: 'c.thoi_gian', tong: 'c.tong', ...SAP }, 'c.thoi_gian desc, c.ma desc')} ${trang(c)}`,
            l.ts,
          );
    const [s] = await x.db.q(
      `select count(distinct g.id)::int as so_hang, count(distinct c.id)::int as so_don, ${O_DAT} ${TU_DON} ${NOI_GOP(b)} ${l.sql}`,
      l.ts,
    );
    const { so_hang, ...tong } = s!;
    return c.json({ dong, tong_so: theo === 'hang' ? so_hang : tong.so_don, tong });
  });
}

export function routeBaoCaoHang(app: Hono<Bien>) {
  routeHangBan(app);
  routeNhap(app);
  routeKho(app);
  routeDatHang(app);
}
