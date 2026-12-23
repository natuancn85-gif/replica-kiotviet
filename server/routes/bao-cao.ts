import type { Hono } from 'hono';
import { z } from 'zod';
import { veDong } from '../../shared/tinh.ts';
import type { Dong } from '../db.ts';
import { CHI_PHI_DV } from '../dich-vu.ts';
import { Loi } from '../loi.ts';
import { type Bien, can, co, docThietLap, type NguCanh } from '../ngu-canh.ts';
import { type C, CHO_XU_LY, Loc, locNgay, trang } from './chung.ts';

const VN = `at time zone 'Asia/Ho_Chi_Minh'`;
const ngay = z.iso.date();
const ky = (c: C) => ({ tu: ngay.parse(c.req.query('tu')), den: ngay.parse(c.req.query('den')) });

/** Người không có quyền báo cáo chỉ thấy phần của mình. */
const cuaMinh = (l: Loc, x: NguCanh, cot = 'v.nguoi_ban_id') => (co(x, 'bao_cao.xem') ? l : l.them(`${cot} = ?`, x.nd.id));
/** Các ô của SO_BAN; bảng chia theo hàng, khách có thêm tên, mã, số lượng. */
interface SoBan {
  id?: string;
  ma?: string;
  ten?: string;
  so_luong?: string | null;
  doanh_thu: number;
  gia_von: string;
  tien_ban: number;
  tien_tra: number;
  so_hoa_don: number;
  so_phieu_tra: number;
}
const themLai = (r: SoBan) => ({ ...r, loi_nhuan: r.doanh_thu - veDong(r.gia_von), gia_von: veDong(r.gia_von) });
const boVon = (x: NguCanh, r: SoBan) => {
  if (co(x, 'gia_von.xem')) return themLai(r);
  const { gia_von: _g, ...con } = r;
  return con;
};

/** `het` là lúc kỳ báo cáo khép lại: hóa đơn, phiếu trả đã hủy trước lúc đó thì không đếm nữa. */
const soBan = (het: string) => `coalesce(sum(v.doanh_thu),0)::bigint as doanh_thu, coalesce(sum(v.gia_von),0) as gia_von,
  coalesce(sum(v.doanh_thu) filter (where v.loai='HD'),0)::bigint as tien_ban, coalesce(-sum(v.doanh_thu) filter (where v.loai='TH'),0)::bigint as tien_tra,
  count(distinct v.chung_tu_id) filter (where v.loai='HD' and (v.huy_luc is null or v.huy_luc >= ${het}))::int as so_hoa_don,
  count(distinct v.chung_tu_id) filter (where v.loai='TH' and (v.huy_luc is null or v.huy_luc >= ${het}))::int as so_phieu_tra`;
/** Gọi ngay sau locNgay: tham số cuối cùng khi đó là ngày cuối kỳ. */
const soBanDen = (l: Loc) => soBan(`($${l.ts.length}::date + 1)::timestamp ${VN}`);

export function routeBaoCao(app: Hono<Bien>) {
  app.get('/api/bao-cao/tong-quan', async (c) => {
    const x = c.get('ctx');
    const { tu, den } = ky(c);
    const nen = () => cuaMinh(new Loc().them('v.chi_nhanh_id = ?', x.cn), x);
    const l = nen();
    locNgay(l, c, 'v.luc');
    const [nay] = await x.db.q<SoBan>(`select ${soBanDen(l)} from v_ban_hang v ${l.sql}`, l.ts);
    const t = nen().them(`v.luc >= (?::date - (?::date - ?::date + 1))::timestamp ${VN} and v.luc < (?::date)::timestamp ${VN}`, tu, den, tu, tu);
    const [truoc] = await x.db.q<SoBan>(`select ${soBan(`($${t.ts.length}::date)::timestamp ${VN}`)} from v_ban_hang v ${t.sql}`, t.ts);
    const theoGio = tu === den;
    const bieuDo = await x.db.q(
      `select ${theoGio ? `extract(hour from v.luc ${VN})::int` : `to_char(v.luc ${VN}, 'YYYY-MM-DD')`} as moc, sum(v.doanh_thu)::bigint as doanh_thu from v_ban_hang v ${l.sql} group by 1 order by 1`,
      l.ts,
    );
    const topHang = await x.db.q(
      `select h.ten, sum(v.so_luong) as so_luong, sum(v.doanh_thu)::bigint as doanh_thu from v_ban_hang v join hang_hoa h on h.id = v.hang_hoa_id ${l.sql} group by h.id having sum(v.doanh_thu) > 0 order by 3 desc limit 10`,
      l.ts,
    );
    const topKhach = await x.db.q(
      `select d.ten, sum(v.doanh_thu)::bigint as doanh_thu from v_ban_hang v join doi_tac d on d.id = v.doi_tac_id ${l.sql} group by d.id having sum(v.doanh_thu) > 0 order by 2 desc limit 10`,
      l.ts,
    );
    const xem = co(x, 'bao_cao.xem');
    const gan = await x.db.q(
      `select k.mo_ta, k.thoi_gian, n.ten as nguoi from nhat_ky k join nguoi_dung n on n.id = k.nguoi_dung_id where k.chi_nhanh_id = $1 and ($2 or k.nguoi_dung_id = $3) order by k.stt desc limit 12`,
      [x.cn, xem, x.nd.id],
    );
    const [canh] = xem
      ? await x.db.q(
          `select (select count(*)::int from hang_hoa h left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 where h.hoat_dong and h.loai='hang' and h.ton_min > 0 and coalesce(k.so_luong,0) < h.ton_min) as sap_het,
        (select coalesce(sum(no),0)::bigint from doi_tac where loai='khach' and chi_nhanh_id = $1 and no > 0) as phai_thu,
        (select coalesce(sum(no),0)::bigint from doi_tac where loai='ncc' and chi_nhanh_id = $1 and no > 0) as phai_tra,
        (select count(*)::int from chung_tu where loai='CH' and trang_thai='dang_chuyen' and chi_nhanh_den_id = $1) as cho_nhan,
        (select count(*)::int from ton_lo k join lo_hang o on o.id = k.lo_id where k.chi_nhanh_id = $1 and k.so_luong > 0 and o.han_dung <= (now() at time zone 'Asia/Ho_Chi_Minh')::date + $2::int) as sap_het_han,
        (select count(*)::int from giao_hang g join chung_tu c on c.id = g.chung_tu_id where c.chi_nhanh_id = $1 and g.trang_thai in ('cho_giao','dang_giao','dang_hoan')) as dang_giao,
        (select count(*)::int from giao_hang g join chung_tu c on c.id = g.chung_tu_id where c.chi_nhanh_id = $1 and ${CHO_XU_LY}) as hoan_cho_xu_ly,
        (select coalesce(json_agg(json_build_object('ten', q.ten, 'so', q.so) order by q.ten), '[]') from (select k.ten, sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end)::bigint as so
           from phieu_quy p join tai_khoan_quy k on k.id = p.tai_khoan_id where p.chi_nhanh_id = $1 group by k.id) q where q.so < 0) as quy_am,
        (select count(*)::int from sua_chua where chi_nhanh_id = $1 and trang_thai in ('tiep_nhan','dang_sua','xong')) as dang_sua`,
          [x.cn, (await docThietLap(x.db)).nhac_han_ngay],
        )
      : [null];
    return c.json({
      nay: boVon(x, nay!),
      truoc: boVon(x, truoc!),
      bieu_do: bieuDo,
      top_hang: topHang,
      top_khach: topKhach,
      gan_day: gan,
      canh_bao: canh && !co(x, 'quy.xem') ? { ...canh, quy_am: [] } : canh,
    });
  });

  app.get('/api/bao-cao/cuoi-ngay', async (c) => {
    const x = c.get('ctx');
    ky(c);
    if (!co(x, 'bao_cao.xem')) can(x, 'ban.tao');
    const l = cuaMinh(new Loc().them('v.chi_nhanh_id = ?', x.cn), x);
    locNgay(l, c, 'v.luc');
    const [ban] = await x.db.q<SoBan>(`select ${soBanDen(l)} from v_ban_hang v ${l.sql}`, l.ts);
    const q = cuaMinh(new Loc().them('p.chi_nhanh_id = ?', x.cn), x, 'coalesce(p.ca_cua_id, p.nguoi_tao_id)');
    locNgay(q, c, 'p.thoi_gian');
    const quy = await x.db.q(
      `select p.phuong_thuc, sum(case p.chieu when 'thu' then p.so_tien else 0 end)::bigint as thu, sum(case p.chieu when 'chi' then p.so_tien else 0 end)::bigint as chi from phieu_quy p ${q.sql} group by 1 order by 1`,
      q.ts,
    );
    const loai = await x.db.q(
      `select p.loai, sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end)::bigint as so_tien from phieu_quy p ${q.sql} group by 1 order by 1`,
      q.ts,
    );
    const h = cuaMinh(new Loc().them(`c.chi_nhanh_id = ? and c.loai in ('HD','TH')`, x.cn), x, 'c.nguoi_ban_id');
    locNgay(h, c, 'c.thoi_gian');
    const phieu = await x.db.q(
      `select c.id, c.loai, c.ma, c.thoi_gian, c.trang_thai, c.tong, c.da_tra, d.ten as doi_tac from chung_tu c left join doi_tac d on d.id = c.doi_tac_id ${h.sql} order by c.thoi_gian desc limit 1000`,
      h.ts,
    );
    const hang = await x.db.q(
      `select h.ma, h.ten, sum(v.so_luong) as so_luong, sum(v.doanh_thu)::bigint as doanh_thu from v_ban_hang v join hang_hoa h on h.id = v.hang_hoa_id ${l.sql} group by h.id order by h.ten limit 1000`,
      l.ts,
    );
    return c.json({ ban: boVon(x, ban!), quy, theo_loai: loai, phieu, hang, chi_cua_minh: !co(x, 'bao_cao.xem') });
  });

  const CHIEU: Record<string, { cot: string; tu: string; nhom: string; chiHang?: boolean }> = {
    ngay: { cot: `to_char(v.luc ${VN}, 'YYYY-MM-DD') as ten`, tu: '', nhom: '1' },
    thang: { cot: `to_char(v.luc ${VN}, 'YYYY-MM') as ten`, tu: '', nhom: '1' },
    hang: { cot: 'h.id, h.ten, h.ma', tu: 'join hang_hoa h on h.id = v.hang_hoa_id', nhom: 'h.id', chiHang: true },
    nhom: {
      cot: `coalesce(n.ten, 'Chưa có nhóm') as ten`,
      tu: 'join hang_hoa h on h.id = v.hang_hoa_id left join nhom_hang n on n.id = h.nhom_id',
      nhom: 'n.id',
      chiHang: true,
    },
    nhan_vien: { cot: 'u.ten', tu: 'join nguoi_dung u on u.id = v.nguoi_ban_id', nhom: 'u.id' },
    khach: {
      cot: `coalesce(d.id::text, 'le') as id, coalesce(d.ten, 'Khách lẻ') as ten`,
      tu: 'left join doi_tac d on d.id = v.doi_tac_id',
      nhom: 'd.id',
    },
    kenh: { cot: `coalesce(nullif(v.kenh, ''), 'Chưa ghi kênh') as ten`, tu: '', nhom: '1' },
    chi_nhanh: { cot: 'cn.ten', tu: 'join chi_nhanh cn on cn.id = v.chi_nhanh_id', nhom: 'cn.id' },
  };
  // Hai cách xem này có thể ra hàng nghìn dòng nên chia trang; các cách khác nhiều nhất là số ngày trong kỳ.
  const DAI = new Set(['hang', 'khach']);
  app.get('/api/bao-cao/ban-hang', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    ky(c);
    const theo = c.req.query('theo') ?? 'ngay';
    const k = Object.hasOwn(CHIEU, theo) ? CHIEU[theo]! : undefined;
    if (!k) throw new Loi(400, 'Cách xem không hợp lệ');
    const l = new Loc();
    if (theo === 'chi_nhanh')
      l.them(
        'v.chi_nhanh_id = any(?::uuid[])',
        x.nd.chiNhanh.map((n) => n.id),
      );
    else l.them('v.chi_nhanh_id = ?', x.cn);
    locNgay(l, c, 'v.luc');
    const dong = await x.db.q<SoBan>(
      `select ${k.cot}, sum(v.so_luong) as so_luong, ${soBanDen(l)} from v_ban_hang v ${k.tu} ${l.sql} group by ${k.nhom} order by ${k.nhom === '1' ? '1' : `doanh_thu desc, ${k.nhom}`} ${DAI.has(theo) ? trang(c) : 'limit 2000'}`,
      l.ts,
    );
    const [tong] = await x.db.q<SoBan>(
      `select sum(v.so_luong) as so_luong, ${soBanDen(l)} from v_ban_hang v ${l.sql}${k.chiHang ? ' and v.hang_hoa_id is not null' : ''}`,
      l.ts,
    );
    const [dem] = DAI.has(theo)
      ? await x.db.q<{ n: number }>(`select count(*)::int as n from (select 1 from v_ban_hang v ${k.tu} ${l.sql} group by ${k.nhom}) z`, l.ts)
      : [{ n: dong.length }];
    return c.json({ dong: dong.map((r) => boVon(x, r)), tong_so: dem!.n, tong: boVon(x, tong!) });
  });

  app.get('/api/bao-cao/kho', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { tu, den } = ky(c);
    const xem = co(x, 'gia_von.xem');
    const nen = `with s as (
      select k.hang_hoa_id, coalesce(sum(k.so_luong) filter (where k.thoi_gian < a.tu),0) as dau, coalesce(sum(k.gia_tri + k.dieu_chinh) filter (where k.thoi_gian < a.tu),0) as gt_dau,
        coalesce(sum(k.so_luong) filter (where k.thoi_gian >= a.tu and k.so_luong > 0),0) as nhap, coalesce(sum(k.gia_tri) filter (where k.thoi_gian >= a.tu and k.so_luong > 0),0) as gt_nhap,
        coalesce(-sum(k.so_luong) filter (where k.thoi_gian >= a.tu and k.so_luong < 0),0) as xuat, coalesce(-sum(k.gia_tri) filter (where k.thoi_gian >= a.tu and k.so_luong < 0),0) as gt_xuat,
        sum(k.so_luong) as cuoi, sum(k.gia_tri + k.dieu_chinh) as gt_cuoi
      from the_kho k, (select ($2::date)::timestamp ${VN} as tu, ($3::date + 1)::timestamp ${VN} as den) a where k.chi_nhanh_id = $1 and k.thoi_gian < a.den group by k.hang_hoa_id)`;
    const ts = [x.cn, tu, den];
    const dong = await x.db.q(
      `${nen} select h.ma, h.ten, d.ten as don_vi, s.* from s join hang_hoa h on h.id = s.hang_hoa_id join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc order by h.ten_tim, h.id ${trang(c)}`,
      ts,
    );
    const [tong] = await x.db.q(
      `${nen} select count(*)::int as tong_so, coalesce(sum(dau),0) as dau, coalesce(sum(gt_dau),0) as gt_dau, coalesce(sum(nhap),0) as nhap, coalesce(sum(gt_nhap),0) as gt_nhap, coalesce(sum(xuat),0) as xuat, coalesce(sum(gt_xuat),0) as gt_xuat, coalesce(sum(cuoi),0) as cuoi, coalesce(sum(gt_cuoi),0) as gt_cuoi from s`,
      ts,
    );
    const an = (r: Dong) => (xem ? r : Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('gt_'))));
    const { tong_so, ...con } = tong!;
    return c.json({ dong: dong.map(an), tong_so, tong: an(con) });
  });

  app.get('/api/bao-cao/cong-no', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { tu, den } = ky(c);
    const loai = z.enum(['khach', 'ncc', 'giao_hang']).parse(c.req.query('loai') ?? 'khach');
    const nen = `select d.ma, d.ten, coalesce(sum(s.so_tien) filter (where s.thoi_gian < a.tu),0)::bigint as dau, coalesce(sum(s.so_tien) filter (where s.thoi_gian >= a.tu and s.so_tien > 0),0)::bigint as tang,
        coalesce(-sum(s.so_tien) filter (where s.thoi_gian >= a.tu and s.so_tien < 0),0)::bigint as giam, sum(s.so_tien)::bigint as cuoi
      from so_no s join doi_tac d on d.id = s.doi_tac_id, (select ($2::date)::timestamp ${VN} as tu, ($3::date + 1)::timestamp ${VN} as den) a
      where d.chi_nhanh_id = $1 and d.loai = $4 and s.thoi_gian < a.den group by d.id`;
    const ts = [x.cn, tu, den, loai];
    const dong = await x.db.q(`select n.* from (${nen}) n order by n.cuoi desc, n.ten, n.ma ${trang(c)}`, ts);
    const [tong] = await x.db.q(
      `select count(*)::int as tong_so, coalesce(sum(dau),0)::bigint as dau, coalesce(sum(tang),0)::bigint as tang, coalesce(sum(giam),0)::bigint as giam, coalesce(sum(cuoi),0)::bigint as cuoi from (${nen}) n`,
      ts,
    );
    const { tong_so, ...con } = tong!;
    return c.json({ dong, tong_so, tong: con });
  });

  app.get('/api/bao-cao/tai-chinh', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    can(x, 'gia_von.xem', 'Bạn không có quyền xem lợi nhuận');
    ky(c);
    const l = new Loc().them('v.chi_nhanh_id = ?', x.cn);
    locNgay(l, c, 'v.luc');
    const [ban] = await x.db.q<SoBan>(`select ${soBanDen(l)} from v_ban_hang v ${l.sql}`, l.ts);
    const k = new Loc().them('k.chi_nhanh_id = ?', x.cn).them(`c.loai in ('XH','KK')`);
    const gh = new Loc().them(`d.chi_nhanh_id = ? and s.loai = 'phi_giao'`, x.cn);
    locNgay(gh, c, 's.thoi_gian');
    const [phi] = await x.db.q<{ n: number }>(
      `select coalesce(sum(s.so_tien),0)::bigint as n from so_no s join doi_tac d on d.id = s.doi_tac_id ${gh.sql}`,
      gh.ts,
    );
    locNgay(k, c, 'k.thoi_gian');
    const kho = await x.db.q<{ loai: string; chi_phi: string; noi_bo: string }>(
      `select c.loai, -sum(k.gia_tri) as chi_phi, coalesce(-sum(k.gia_tri) filter (where c.loai_xuat = 'noi_bo'), 0) as noi_bo from the_kho k join chung_tu c on c.id = k.chung_tu_id ${k.sql} group by 1`,
      k.ts,
    );
    // Bán lúc kho âm rồi nhập bù với giá khác: sổ kho ghi phần chênh, và phần đó là chi phí của kỳ.
    const am = new Loc().them('k.chi_nhanh_id = ?', x.cn);
    locNgay(am, c, 'k.thoi_gian');
    const [chenh] = await x.db.q<{ n: string }>(`select -coalesce(sum(k.dieu_chinh), 0) as n from the_kho k ${am.sql}`, am.ts);
    const p = new Loc().them('p.chi_nhanh_id = ? and p.hach_toan', x.cn);
    locNgay(p, c, 'p.thoi_gian');
    // Phiếu đảo ghi ngược chiều, nên trừ vào đúng phía của phiếu gốc.
    const [q] = await x.db.q<{ thu: number; chi: number }>(
      `select coalesce(sum(case when p.chieu='thu' and p.dao_cua_id is null then p.so_tien when p.chieu='chi' and p.dao_cua_id is not null then -p.so_tien end),0)::bigint as thu,
        coalesce(sum(case when p.chieu='chi' and p.dao_cua_id is null then p.so_tien when p.chieu='thu' and p.dao_cua_id is not null then -p.so_tien end),0)::bigint as chi from phieu_quy p ${p.sql}`,
      p.ts,
    );
    const h = new Loc().them('v.chi_nhanh_id = ?', x.cn);
    locNgay(h, c, 'v.luc');
    const [dv] = await x.db.q<{ n: number }>(`select coalesce(sum(v.tien),0)::bigint as n from ${CHI_PHI_DV} v ${h.sql}`, h.ts);
    const s = new Loc().them(`d.chi_nhanh_id = ? and s.loai = 'chiet_khau'`, x.cn);
    locNgay(s, c, 's.thoi_gian');
    const [ck] = await x.db.q<{ cho_khach: number; duoc_huong: number }>(
      `select coalesce(-sum(s.so_tien) filter (where d.loai='khach'),0)::bigint as cho_khach, coalesce(-sum(s.so_tien) filter (where d.loai='ncc'),0)::bigint as duoc_huong from so_no s join doi_tac d on d.id = s.doi_tac_id ${s.sql}`,
      s.ts,
    );
    const b = themLai(ban!);
    const lay = (loai: string) => veDong(kho.find((r) => r.loai === loai)?.chi_phi ?? '0');
    const r = {
      doanh_thu: b.doanh_thu,
      tien_ban: b.tien_ban,
      tien_tra: b.tien_tra,
      gia_von: b.gia_von,
      lai_gop: b.loi_nhuan,
      xuat_huy: lay('XH'),
      // Nằm trong số xuất hủy ở trên, tách ra chỉ để hiện riêng.
      xuat_noi_bo: veDong(kho.find((r) => r.loai === 'XH')?.noi_bo ?? '0'),
      lech_kiem_kho: lay('KK'),
      chenh_gia_von: veDong(chenh!.n),
      chiet_khau_cho_khach: ck!.cho_khach,
      phi_giao: phi!.n,
      chi_phi: q!.chi,
      mua_dich_vu: dv!.n,
      thu_khac: q!.thu,
      chiet_khau_duoc_huong: ck!.duoc_huong,
    };
    return c.json({
      ...r,
      loi_nhuan:
        r.lai_gop -
        r.xuat_huy -
        r.lech_kiem_kho -
        r.chenh_gia_von -
        r.chiet_khau_cho_khach -
        r.phi_giao -
        r.chi_phi -
        r.mua_dich_vu +
        r.thu_khac +
        r.chiet_khau_duoc_huong,
    });
  });
}
