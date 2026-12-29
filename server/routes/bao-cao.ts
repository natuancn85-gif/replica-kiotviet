import type { Hono } from 'hono';
import { z } from 'zod';
import type { CotTaiChinh, HangTrongNgay, PhieuBaoCao, PhieuQuyBaoCao } from '../../shared/kieu.ts';
import type { CaBan } from '../../shared/kieu-noi.ts';
import {
  bangBan,
  bangHang,
  boGiaTri,
  boVon,
  CO_PHUONG_THUC,
  cacKy,
  dauNgay,
  hetNgay,
  ketQuaKinhDoanh,
  type LocBaoCao,
  locBan,
  locDoiTac,
  locPhieuCoHang,
  locTheoDoiTac,
  locTheoHang,
  locTheoHoaDon,
  NOI_GOP,
  NOI_HANG_BAN,
  phanKy,
  phanRieng,
  type SoBan,
  soBan,
  trongKy,
  VN,
} from '../bao-cao.ts';
import { COT_CA } from '../ca.ts';
import { canhBaoViec } from '../canh-bao.ts';
import { Loi } from '../loi.ts';
import { type Bien, can, co, docThietLap, type NguCanh } from '../ngu-canh.ts';
import { locLoaiQuy, NHOM_NGUOI, NOI_NGUOI, zLoaiQuy } from '../thu-chi.ts';
import { CHO_XU_LY, docKy, docLoc, Loc, locKy, locNgay, sapXep, trang } from './chung.ts';

/** Người không có quyền báo cáo chỉ thấy phần của mình. */
const cuaMinh = (l: Loc, x: NguCanh, cot = 'v.nguoi_ban_id') => (co(x, 'bao_cao.xem') ? l : l.them(`${cot} = ?`, x.nd.id));
/** Gọi ngay sau locNgay: tham số cuối cùng khi đó là ngày cuối kỳ. */
const soBanDen = (l: Loc) => soBan(hetNgay(l.ts.length));
/** Trong kỳ, khi $2 và $3 là ngày đầu, ngày cuối. */
const [TU, DEN] = [dauNgay(2), hetNgay(3)];
const ky = (cot: string) => `${cot} >= ${TU} and ${cot} < ${DEN}`;

/** Báo cáo cuối ngày mở cho cả người bán, nhưng khi đó chỉ có phần của chính họ. */
const canCuoiNgay = (x: NguCanh) => {
  if (!co(x, 'bao_cao.xem')) can(x, 'ban.tao');
};
/** Đang lọc hẹp thì quỹ đầu kỳ, tồn quỹ và hàng xuất dùng, xuất hủy không còn nghĩa. */
const locHep = (b: LocBaoCao) => !!(b.nguoi_ban || b.nguoi_tao || b.khach || b.phuong_thuc || b.kieu_ban || b.bang_gia);

/** Phiếu quỹ sinh từ hóa đơn, phiếu trả, đơn đặt thì thuộc người bán của phiếu đó; phiếu khác thuộc người thu, chi. */
const QUY_CUA = 'coalesce((select c.nguoi_ban_id from chung_tu c where c.id = p.chung_tu_id), p.nguoi_lam_id, p.nguoi_tao_id)';
function locQuy(l: Loc, b: LocBaoCao) {
  if (b.nguoi_ban) l.them(`${QUY_CUA} = ?`, b.nguoi_ban);
  if (b.nguoi_tao) l.them('p.nguoi_tao_id = ?', b.nguoi_tao);
  if (b.khach === 'le') l.them('p.doi_tac_id is null');
  else if (b.khach) l.them('p.doi_tac_id = ?', b.khach);
  if (b.phuong_thuc) l.them('p.phuong_thuc = ?', b.phuong_thuc);
  locTheoHoaDon(l, 'p.chung_tu_id', b);
  return l;
}
/** Quỹ đầu kỳ của cả chi nhánh, mọi tài khoản. */
const quyDau = async (x: NguCanh, tu: string) =>
  (
    await x.db.q<{ n: number }>(
      `select coalesce(sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end),0)::bigint as n from phieu_quy p where p.chi_nhanh_id = $1 and p.thoi_gian < ${TU}`,
      [x.cn, tu],
    )
  )[0]!.n;

function locPhieu(l: Loc, b: LocBaoCao, tim: { hang: string[]; doiTac: string[] }, don: boolean) {
  if (b.nguoi_ban) l.them('c.nguoi_ban_id = ?', b.nguoi_ban);
  if (b.nguoi_tao) l.them('c.nguoi_tao_id = ?', b.nguoi_tao);
  if (b.kenh) l.them('c.kenh = ?', b.kenh === ':trong' ? '' : b.kenh);
  if (b.phuong_thuc) l.them(CO_PHUONG_THUC('c.id'), b.phuong_thuc);
  locTheoDoiTac(l, 'c.doi_tac_id', b, tim.doiTac);
  locPhieuCoHang(l, 'c.id', b, tim.hang);
  if (!don) return locTheoHoaDon(l, 'c.id', b);
  // Đơn đặt chưa có phiếu giao hàng: có ghi sẵn nơi giao là đơn cần giao.
  if (b.kieu_ban) l.them({ giao_hang: 'c.giao_dat is not null', tai_quay: 'c.giao_dat is null', khong_ro: 'false' }[b.kieu_ban]);
  if (b.bang_gia === 'chung') l.them('c.bang_gia_id is null');
  else if (b.bang_gia) l.them(b.bang_gia === 'khong_ro' ? 'false' : 'c.bang_gia_id = ?', ...(b.bang_gia === 'khong_ro' ? [] : [b.bang_gia]));
}

function routeCuoiNgay(app: Hono<Bien>) {
  // Hóa đơn, phiếu trả, đơn đặt của kỳ. Cộng `dau * tong` thì đúng bằng tiền bán, tiền trả của báo cáo bán hàng cùng kỳ.
  app.get('/api/bao-cao/phieu-ban', async (c) => {
    const x = c.get('ctx');
    canCuoiNgay(x);
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const loai = z.enum(['HD', 'TH', 'DH']).parse(c.req.query('loai') || 'HD');
    const l = cuaMinh(locKy(x.cn, tu, den), x, 'c.nguoi_ban_id').them(`c.chi_nhanh_id = $1 and c.loai = '${loai}' and c.trang_thai <> 'tam'`);
    if (loai === 'DH') l.them(ky('c.thoi_gian'));
    else l.them(trongKy(TU, DEN));
    locPhieu(l, b, tim, loai === 'DH');
    const dau = loai === 'DH' ? `(c.trang_thai <> 'huy')::int` : phanKy(TU, DEN);
    // Mở từ một con số thì bỏ phiếu vừa lập vừa hủy trong kỳ, vì nó không góp gì vào số đó.
    if (c.req.query('co_tinh') === '1') l.them(`${dau} <> 0`);
    // Trang Phân tích khách chỉ kể phiếu lập trong kỳ mà tới nay còn hiệu lực.
    if (c.req.query('con_hieu_luc') === '1') l.them(`c.trang_thai = 'hoan_thanh' and ${ky('c.thoi_gian')}`);
    const W = `left join chung_tu w on w.id = case c.loai when 'TH' then c.goc_id else c.id end`;
    // Đang xem riêng một món, một nhóm: kèm phần của nó trong từng phiếu. Cộng lại thì đúng bằng số ở báo cáo theo hàng.
    const phan = phanRieng(b, tim.hang);
    const NOI_PHAN = phan ? `cross join lateral ${l.danhSo(phan.sql, ...phan.ts)} m` : '';
    const cong = `count(*)::int as tong_so, coalesce(sum(greatest(z.dau, 0)),0)::int as so_phieu, coalesce(sum(greatest(z.dau, 0)) filter (where c.giam_gia > 0),0)::int as so_giam,
        ${['tien_hang', 'giam_gia', 'phu_phi', 'thu_khac_hoan', 'tong', 'da_tra'].map((k) => `coalesce(sum(z.dau * c.${k}),0)::bigint as ${k}`).join(', ')},
        ${phan ? 'coalesce(sum(z.dau * m.sl),0) as sl_rieng, coalesce(sum(z.dau * m.tien),0)::bigint as tien_rieng,' : ''}
        coalesce(sum(z.dau * c.tien_hang) filter (where c.giam_gia > 0),0)::bigint as tien_hang_giam
      from chung_tu c cross join lateral (select ${dau} as dau) z ${NOI_PHAN}`;
    // Tỷ lệ giảm giá so với cả những hóa đơn không giảm, nên phần này tính trước khi chỉ lấy hóa đơn có giảm.
    const [ca] = await x.db.q(`select ${cong} ${l.sql}`, l.ts);
    const { tong_so: caSo, ...tatCa } = ca!;
    const giam = c.req.query('giam') === '1';
    if (giam) l.them('c.giam_gia > 0');
    const [s] = giam ? await x.db.q(`select ${cong} ${l.sql}`, l.ts) : [ca];
    const { tong_so, ...tong } = s!;
    const sx = sapXep(
      c,
      {
        ma: 'c.ma',
        thoi_gian: 'c.thoi_gian',
        tong: 'c.tong',
        giam_gia: 'c.giam_gia',
        tien_hang: 'c.tien_hang',
        ...(phan && { sl_rieng: 'm.sl', tien_rieng: 'm.tien' }),
      },
      'c.thoi_gian desc, c.ma desc',
    );
    const dong = await x.db.q<PhieuBaoCao>(
      `select c.id, c.ma, c.loai, c.thoi_gian, c.trang_thai, c.huy_luc, ${dau} as dau, d.ten as doi_tac, d.ma as doi_tac_ma, u.ten as nguoi_ban, n.ten as nguoi_tao, w.bang_gia_id, (select g.ten from bang_gia g where g.id = w.bang_gia_id) as bang_gia,
          c.kenh, c.goc_id, (select g.ma from chung_tu g where g.id = c.goc_id) as ma_goc,
          case when c.loai = 'DH' then c.giao_dat is not null when w.id is not null then exists (select 1 from giao_hang z where z.chung_tu_id = w.id) end as giao,
          (select coalesce(sum(y.so_luong * y.quy_doi),0) from chung_tu_dong y where y.chung_tu_id = c.id) as so_luong,
          (select coalesce(sum(y.giam_gia),0)::bigint from chung_tu_dong y where y.chung_tu_id = c.id) as giam_dong,
          c.tien_hang, c.giam_gia, c.phu_phi, c.thu_khac_hoan, c.tong, c.da_tra ${phan ? ', m.sl as sl_rieng, m.tien as tien_rieng' : ''}
        from chung_tu c ${NOI_PHAN} ${W} left join doi_tac d on d.id = c.doi_tac_id left join nguoi_dung u on u.id = c.nguoi_ban_id join nguoi_dung n on n.id = c.nguoi_tao_id ${l.sql} ${sx} ${trang(c)}`,
      l.ts,
    );
    return c.json({ dong, tong_so: giam ? tong_so : caSo, tong, tat_ca: tatCa });
  });

  /** Ô lọc riêng của bảng này, dùng khi mở từ một con số. `phia`: phiếu hủy ghi ngược chiều nên đứng cùng phía với phiếu gốc, như ở Kết quả kinh doanh. */
  const zLocQuy = z.object({ loai: zLoaiQuy, bo_loai: zLoaiQuy, phia: z.enum(['thu', 'chi']), hach_toan: z.literal('1') }).partial();
  // Từng phiếu thu, chi. Tổng theo phương thức thì ai xem báo cáo cũng thấy; từng phiếu của người khác thì cần quyền xem sổ quỹ.
  app.get('/api/bao-cao/thu-chi', async (c) => {
    const x = c.get('ctx');
    canCuoiNgay(x);
    const { tu, den } = docKy(c);
    const { b } = docLoc(c);
    const caQuy = co(x, 'bao_cao.xem') && co(x, 'quy.xem');
    const l = locKy(x.cn, tu, den).them(`p.chi_nhanh_id = $1 and ${ky('p.thoi_gian')}`);
    if (!caQuy) l.them('coalesce(p.ca_cua_id, p.nguoi_tao_id) = ?', x.nd.id);
    locQuy(l, b);
    const r = zLocQuy.parse(Object.fromEntries(Object.entries(c.req.query()).filter(([, v]) => v !== '')));
    if (r.loai) locLoaiQuy(l, r.loai);
    if (r.bo_loai) l.them('p.loai <> ?', r.bo_loai);
    if (r.phia) l.them('(p.chieu = ?) = (p.dao_cua_id is null)', r.phia);
    if (r.hach_toan) l.them('p.hach_toan');
    const [s] = await x.db.q<{ tong_so: number; thu: number; chi: number }>(
      `select count(*)::int as tong_so, coalesce(sum(p.so_tien) filter (where p.chieu='thu'),0)::bigint as thu, coalesce(sum(p.so_tien) filter (where p.chieu='chi'),0)::bigint as chi from phieu_quy p ${l.sql}`,
      l.ts,
    );
    const { tong_so, ...tong } = s!;
    const dong = await x.db.q<PhieuQuyBaoCao>(
      `select p.id, p.ma, p.thoi_gian, p.chieu, p.so_tien, p.loai, p.loai_thu_chi_id, t.ten as loai_thu_chi, p.phuong_thuc, p.tai_khoan_id, k.ten as tai_khoan, p.nguoi, p.nguoi_nop_id, ${NHOM_NGUOI} as nhom_nguoi, coalesce(w.ma, v.ma, d.ma) as ma_nguoi,
          p.dien_giai, n.ten as nguoi_tao, coalesce(m.ten, n.ten) as nguoi_lam, p.da_huy, p.dao_cua_id is not null as la_huy
        from phieu_quy p ${NOI_NGUOI('p')} join tai_khoan_quy k on k.id = p.tai_khoan_id join nguoi_dung n on n.id = p.nguoi_tao_id left join nguoi_dung m on m.id = p.nguoi_lam_id left join loai_thu_chi t on t.id = p.loai_thu_chi_id
        ${l.sql} ${sapXep(c, { ma: 'p.ma', thoi_gian: 'p.thoi_gian', so_tien: `case p.chieu when 'thu' then p.so_tien else -p.so_tien end` }, 'p.thoi_gian desc, p.ma desc')} ${trang(c)}`,
      l.ts,
    );
    const dau = caQuy && !locHep(b) && !Object.keys(r).length ? await quyDau(x, tu) : null;
    return c.json({ dong, tong_so, tong, quy: dau === null ? null : { dau, ton: dau + tong.thu - tong.chi }, chi_cua_minh: !caQuy });
  });

  // Hàng bán, khách trả, xuất hủy, xuất dùng của kỳ, mỗi hàng một dòng.
  app.get('/api/bao-cao/hang-trong-ngay', async (c) => {
    const x = c.get('ctx');
    canCuoiNgay(x);
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const v = cuaMinh(locKy(x.cn, tu, den), x).them(`v.chi_nhanh_id = $1 and v.hang_hoa_id is not null and ${ky('v.luc')}`);
    locBan(v, b, tim);
    // Phiếu xuất không có khách, tiền, cách bán: đang lọc theo các thứ đó thì hai cột xuất để trống.
    const coXuat = !(b.khach || b.phuong_thuc || b.kieu_ban || b.bang_gia || b.kenh || tim.doiTac.length || b.nhom_dt);
    const k = new Loc();
    k.ts = v.ts;
    k.them(`k.chi_nhanh_id = $1 and c.loai = 'XH' and ${ky('k.thoi_gian')}`);
    cuaMinh(k, x, 'c.nguoi_tao_id');
    if (!coXuat) k.them('false');
    if (b.nguoi_ban) k.them('coalesce(c.nguoi_lam_id, c.nguoi_tao_id) = ?', b.nguoi_ban);
    if (b.nguoi_tao) k.them('c.nguoi_tao_id = ?', b.nguoi_tao);
    locTheoHang(k, 'k.hang_hoa_id', b, tim.hang);
    const nen = `with s as (
        select v.hang_hoa_id, sum(v.so_luong) filter (where v.loai = 'HD') as ban, -sum(v.so_luong) filter (where v.loai = 'TH') as tra, 0::numeric as huy, 0::numeric as dung, sum(v.doanh_thu) as doanh_thu
          from v_ban_hang v ${v.sql} group by 1
        union all
        select k.hang_hoa_id, 0, 0, -sum(k.so_luong) filter (where c.loai_xuat = ''), -sum(k.so_luong) filter (where c.loai_xuat = 'noi_bo'), 0
          from the_kho k join chung_tu c on c.id = k.chung_tu_id ${k.sql} group by 1),
      t as (select g.id, ${['ban', 'tra', 'huy', 'dung'].map((o) => `coalesce(sum(s.${o}),0) as ${o}`).join(', ')}, coalesce(sum(s.doanh_thu),0)::bigint as doanh_thu
        from s join hang_hoa h on h.id = s.hang_hoa_id ${NOI_GOP(b)} group by g.id)`;
    const bo = <T extends object>(r: T) => (coXuat ? r : { ...r, huy: null, dung: null });
    const { dong, tong, tong_so } = await bangHang<HangTrongNgay>(x.db, nen, v.ts, {
      so: ['ban', 'tra', 'huy', 'dung'],
      tien: ['doanh_thu'],
      duoi: `${sapXep(c, { ten: 'g.ten_tim', ban: 't.ban', tra: 't.tra', huy: 't.huy', dung: 't.dung', doanh_thu: 't.doanh_thu' }, 'g.ten_tim, g.id')} ${trang(c)}`,
    });
    return c.json({ dong: dong.map(bo), tong_so, tong: bo(tong), chi_cua_minh: !co(x, 'bao_cao.xem') });
  });
}

export function routeBaoCao(app: Hono<Bien>) {
  routeCuoiNgay(app);
  app.get('/api/bao-cao/tong-quan', async (c) => {
    const x = c.get('ctx');
    const { tu, den } = docKy(c);
    const nen = () => cuaMinh(new Loc().them('v.chi_nhanh_id = ?', x.cn), x);
    const l = nen();
    locNgay(l, c, 'v.luc');
    const theoGio = tu === den;
    // Số trong kỳ, biểu đồ, hàng và khách bán chạy cùng lấy từ một lượt đọc sổ bán. Số lẻ đi bằng chữ để không mất số.
    const [trongKy] = await x.db.q<{ nay: SoBan; bieu_do: unknown[]; top_hang: unknown[]; top_khach: unknown[] }>(
      `with v as materialized (select v.chung_tu_id, v.loai, v.huy_luc, v.luc, v.hang_hoa_id, v.doi_tac_id, v.so_luong, v.doanh_thu, v.gia_von from v_ban_hang v ${l.sql}),
        nay as (select ${soBanDen(l)} from v),
        gio as (select ${theoGio ? `extract(hour from v.luc ${VN})::int` : `to_char(v.luc ${VN}, 'YYYY-MM-DD')`} as moc, sum(v.doanh_thu)::bigint as doanh_thu from v group by 1),
        hang as (select h.id, h.ma, h.ten, sum(v.so_luong)::text as so_luong, sum(v.doanh_thu)::bigint as doanh_thu from v join hang_hoa h on h.id = v.hang_hoa_id
                 group by h.id having sum(v.doanh_thu) > 0 order by 5 desc limit 10),
        khach as (select d.id, d.ma, d.ten, sum(v.doanh_thu)::bigint as doanh_thu from v join doi_tac d on d.id = v.doi_tac_id
                  group by d.id having sum(v.doanh_thu) > 0 order by 4 desc limit 10)
       select (select to_jsonb(n) || jsonb_build_object('gia_von', n.gia_von::text) from nay n) as nay,
        (select coalesce(jsonb_agg(g order by g.moc), '[]') from gio g) as bieu_do,
        (select coalesce(jsonb_agg(h order by h.doanh_thu desc), '[]') from hang h) as top_hang,
        (select coalesce(jsonb_agg(k order by k.doanh_thu desc), '[]') from khach k) as top_khach`,
      l.ts,
    );
    const { nay, bieu_do: bieuDo, top_hang: topHang, top_khach: topKhach } = trongKy!;
    const t = nen().them(`v.luc >= (?::date - (?::date - ?::date + 1))::timestamp ${VN} and v.luc < (?::date)::timestamp ${VN}`, tu, den, tu, tu);
    const [truoc] = await x.db.q<SoBan>(`select ${soBan(`($${t.ts.length}::date)::timestamp ${VN}`)} from v_ban_hang v ${t.sql}`, t.ts);
    const xem = co(x, 'bao_cao.xem');
    const gan = await x.db.q(
      `select k.mo_ta, k.thoi_gian, n.ten as nguoi from nhat_ky k join nguoi_dung n on n.id = k.nguoi_dung_id
        where k.chi_nhanh_id = $1 and ($2 or k.nguoi_dung_id = $3) order by k.stt desc limit 12`,
      [x.cn, xem, x.nd.id],
    );
    const tl = await docThietLap(x.db);
    const [canh] = xem
      ? await x.db.q(
          `select (select count(*)::int from hang_hoa h left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 where h.hoat_dong and h.loai='hang' and h.ton_min > 0 and coalesce(k.so_luong,0) < h.ton_min) as sap_het,
        (select coalesce(sum(no),0)::bigint from doi_tac where loai='khach' and chi_nhanh_id = $1 and no > 0) as phai_thu,
        (select coalesce(sum(no),0)::bigint from doi_tac where loai='ncc' and chi_nhanh_id = $1 and no > 0) as phai_tra,
        (select count(*)::int from chung_tu where loai='CH' and trang_thai='dang_chuyen' and chi_nhanh_den_id = $1) as cho_nhan,
        (select count(*)::int from ton_lo k join lo_hang o on o.id = k.lo_id join hang_hoa h on h.id = o.hang_hoa_id and h.theo_doi = 'lo' where k.chi_nhanh_id = $1 and k.so_luong > 0 and o.han_dung <= (now() at time zone 'Asia/Ho_Chi_Minh')::date + $2::int) as sap_het_han,
        (select count(*)::int from giao_hang g join chung_tu c on c.id = g.chung_tu_id where c.chi_nhanh_id = $1 and g.trang_thai in ('cho_giao','dang_giao','dang_hoan')) as dang_giao,
        (select count(*)::int from giao_hang g join chung_tu c on c.id = g.chung_tu_id where c.chi_nhanh_id = $1 and ${CHO_XU_LY}) as hoan_cho_xu_ly,
        (select coalesce(json_agg(json_build_object('id', q.id, 'ten', q.ten, 'so', q.so) order by q.ten), '[]') from (select k.id, k.ten, sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end)::bigint as so
           from phieu_quy p join tai_khoan_quy k on k.id = p.tai_khoan_id where p.chi_nhanh_id = $1 group by k.id) q where q.so < 0) as quy_am,
        (select count(*)::int from sua_chua where chi_nhanh_id = $1 and trang_thai in ('tiep_nhan','dang_sua','xong')) as dang_sua`,
          [x.cn, tl.nhac_han_ngay],
        )
      : [null];
    return c.json({
      nay: boVon(x, nay!),
      truoc: boVon(x, truoc!),
      bieu_do: bieuDo,
      top_hang: topHang,
      top_khach: topKhach,
      gan_day: gan,
      canh_bao: canh ? { ...canh, ...(co(x, 'quy.xem') ? {} : { quy_am: [] }), ...(await canhBaoViec(x, tl)) } : null,
    });
  });

  app.get('/api/bao-cao/cuoi-ngay', async (c) => {
    const x = c.get('ctx');
    const { tu } = docKy(c);
    canCuoiNgay(x);
    const { b, tim } = docLoc(c);
    const l = cuaMinh(new Loc().them('v.chi_nhanh_id = ?', x.cn), x);
    locNgay(l, c, 'v.luc');
    const het = hetNgay(l.ts.length);
    locBan(l, b, tim);
    const { dong: hang, tong: ban } = await bangBan(x.db, l, {
      het,
      cot: ['h.ma', 'h.ten'],
      noi: 'join hang_hoa h on h.id = v.hang_hoa_id',
      nhom: 'h.id',
      xep: 'order by z.ten, z.ma',
      trang: 'limit 1000',
    });
    const q = cuaMinh(new Loc().them('p.chi_nhanh_id = ?', x.cn), x, 'coalesce(p.ca_cua_id, p.nguoi_tao_id)');
    locNgay(q, c, 'p.thoi_gian');
    locQuy(q, b);
    const quy = await x.db.q<{ thu: number; chi: number }>(
      `select p.phuong_thuc, sum(case p.chieu when 'thu' then p.so_tien else 0 end)::bigint as thu, sum(case p.chieu when 'chi' then p.so_tien else 0 end)::bigint as chi from phieu_quy p ${q.sql} group by 1 order by 1`,
      q.ts,
    );
    const loai = await x.db.q(
      `select p.loai, sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end)::bigint as so_tien from phieu_quy p ${q.sql} group by 1 order by 1`,
      q.ts,
    );
    const h = cuaMinh(new Loc().them(`c.chi_nhanh_id = ? and c.loai in ('HD','TH')`, x.cn), x, 'c.nguoi_ban_id');
    locNgay(h, c, 'c.thoi_gian');
    locPhieu(h, b, tim, false);
    const phieu = await x.db.q(
      `select c.id, c.loai, c.ma, c.thoi_gian, c.trang_thai, c.tong, c.da_tra, d.ten as doi_tac, d.ma as doi_tac_ma from chung_tu c left join doi_tac d on d.id = c.doi_tac_id ${h.sql} order by c.thoi_gian desc limit 1000`,
      h.ts,
    );
    const dau = co(x, 'bao_cao.xem') && co(x, 'quy.xem') && !locHep(b) ? await quyDau(x, tu) : null;
    // Ca kết trong ngày, và ca đang mở nếu xem hôm nay. Đang lọc hẹp thì tiền của ca không còn khớp với phần đang xem nên không bày.
    const a = cuaMinh(new Loc().them('a.chi_nhanh_id = ?', x.cn), x, 'a.nguoi_dung_id');
    locNgay(a, c, 'coalesce(a.ket_luc, now())');
    const ca = locHep(b)
      ? []
      : await x.db.q<CaBan>(`select ${COT_CA} from ca_lam a ${a.sql} order by a.ket_luc desc nulls first, a.mo_luc desc limit 200`, a.ts);
    return c.json({
      ban: boVon(x, ban),
      quy,
      theo_loai: loai,
      phieu,
      hang: hang.map((h) => ({ ma: h.ma, ten: h.ten, so_luong: h.so_luong, doanh_thu: h.doanh_thu })),
      so_quy: dau === null ? null : { dau, ton: quy.reduce((a, r) => a + r.thu - r.chi, dau) },
      ca,
      chi_cua_minh: !co(x, 'bao_cao.xem'),
    });
  });

  /** `khoa` xếp các dòng bằng doanh thu nhau, để chia trang không nhảy dòng. Hai cách xem theo hàng, theo khách có thể ra hàng nghìn dòng. */
  interface Chieu {
    cot: string[];
    noi: string;
    khoa?: string;
    chiHang?: boolean;
    het?: (kyHet: string) => string;
  }
  // Tiền của một ngày tính theo sổ ngày đó, hóa đơn ngày sau mới hủy vẫn nằm trong tiền ngày bán. Số hóa đơn cũng phải đếm tới hết ngày đó, để bằng báo cáo của riêng ngày ấy.
  const CHIEU: Record<string, Chieu> = {
    ngay: { cot: [`to_char(v.luc ${VN}, 'YYYY-MM-DD') as ten`], noi: '', het: () => `(date_trunc('day', v.luc ${VN}) + interval '1 day') ${VN}` },
    thang: {
      cot: [`to_char(v.luc ${VN}, 'YYYY-MM') as ten`],
      noi: '',
      het: (kyHet) => `least((date_trunc('month', v.luc ${VN}) + interval '1 month') ${VN}, ${kyHet})`,
    },
    hang: { cot: ['g.id', 'g.ten', 'g.ma'], noi: '', khoa: 'g.id', chiHang: true },
    nhom: {
      cot: ['n.id', `coalesce(n.ten, 'Chưa có nhóm') as ten`],
      noi: 'join hang_hoa h on h.id = v.hang_hoa_id left join nhom_hang n on n.id = h.nhom_id',
      khoa: 'n.id',
      chiHang: true,
    },
    nhan_vien: { cot: ['u.id', 'u.ten'], noi: 'join nguoi_dung u on u.id = v.nguoi_ban_id', khoa: 'u.id' },
    khach: {
      cot: [`coalesce(d.id::text, 'le') as id`, 'd.ma', `coalesce(d.ten, 'Khách lẻ') as ten`],
      noi: 'left join doi_tac d on d.id = v.doi_tac_id',
      khoa: 'd.id',
    },
    kenh: { cot: [`coalesce(nullif(v.kenh, ''), 'Chưa ghi kênh') as ten`], noi: '' },
    chi_nhanh: { cot: ['cn.id', 'cn.ten'], noi: 'join chi_nhanh cn on cn.id = v.chi_nhanh_id', khoa: 'cn.id' },
  };
  app.get('/api/bao-cao/ban-hang', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    docKy(c);
    const theo = c.req.query('theo') ?? 'ngay';
    if (!Object.hasOwn(CHIEU, theo)) throw new Loi(400, 'Cách xem không hợp lệ');
    const { b, tim } = docLoc(c);
    const k = CHIEU[theo]!;
    const l = new Loc();
    if (theo === 'chi_nhanh')
      l.them(
        'v.chi_nhanh_id = any(?::uuid[])',
        x.nd.chiNhanh.map((n) => n.id),
      );
    else l.them('v.chi_nhanh_id = ?', x.cn);
    locNgay(l, c, 'v.luc');
    const het = hetNgay(l.ts.length);
    locBan(l, b, tim);
    const r = await bangBan(x.db, l, {
      het,
      hetDong: k.het?.(het),
      cot: k.cot,
      them: k.khoa && `${k.khoa} as khoa`,
      noi: theo === 'hang' ? NOI_HANG_BAN(b) : k.noi,
      nhom: k.khoa ?? '1',
      xep: `order by ${k.khoa ? 'z.doanh_thu desc, z.khoa' : 'z.ten'}`,
      trang: theo === 'hang' || theo === 'khach' ? trang(c) : 'limit 2000',
      chiHang: k.chiHang,
    });
    return c.json({ dong: r.dong.map((d) => boVon(x, d)), tong_so: r.tong_so, tong: boVon(x, r.tong) });
  });

  app.get('/api/bao-cao/kho', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { tu, den } = docKy(c);
    const { b, tim } = docLoc(c);
    const l = locKy(x.cn, tu, den).them(`k.chi_nhanh_id = $1 and k.thoi_gian < a.den`);
    locTheoHang(l, 'k.hang_hoa_id', b, tim.hang);
    const nen = `with s as (
      select k.hang_hoa_id, coalesce(sum(k.so_luong) filter (where k.thoi_gian < a.tu),0) as dau, coalesce(sum(k.gia_tri + k.dieu_chinh) filter (where k.thoi_gian < a.tu),0) as gt_dau,
        coalesce(sum(k.so_luong) filter (where k.thoi_gian >= a.tu and k.so_luong > 0),0) as nhap, coalesce(sum(k.gia_tri) filter (where k.thoi_gian >= a.tu and k.so_luong > 0),0) as gt_nhap,
        coalesce(-sum(k.so_luong) filter (where k.thoi_gian >= a.tu and k.so_luong < 0),0) as xuat, coalesce(-sum(k.gia_tri) filter (where k.thoi_gian >= a.tu and k.so_luong < 0),0) as gt_xuat,
        sum(k.so_luong) as cuoi, sum(k.gia_tri + k.dieu_chinh) as gt_cuoi
      from the_kho k, (select ${TU} as tu, ${DEN} as den) a ${l.sql} group by k.hang_hoa_id)`;
    const O = ['dau', 'gt_dau', 'nhap', 'gt_nhap', 'xuat', 'gt_xuat', 'cuoi', 'gt_cuoi'];
    const cong = O.map((o) => `coalesce(sum(s.${o}),0) as ${o}`).join(', ');
    const dong = await x.db.q(
      `${nen}, t as (select g.id, ${cong} from s join hang_hoa h on h.id = s.hang_hoa_id ${NOI_GOP(b)} group by g.id)
        select t.*, g.ma, g.ten, d.ten as don_vi from t join hang_hoa g on g.id = t.id join don_vi_tinh d on d.hang_hoa_id = g.id and d.la_goc order by g.ten_tim, g.id ${trang(c)}`,
      l.ts,
    );
    const [tong] = await x.db.q<{ tong_so: number }>(
      `${nen} select count(distinct g.id)::int as tong_so, ${cong} from s join hang_hoa h on h.id = s.hang_hoa_id ${NOI_GOP(b)}`,
      l.ts,
    );
    const { tong_so, ...con } = tong!;
    return c.json({ dong: dong.map((r) => boGiaTri(x, r)), tong_so, tong: boGiaTri(x, con) });
  });

  app.get('/api/bao-cao/cong-no', async (c) => {
    const x = c.get('ctx');
    can(x, 'bao_cao.xem');
    const { tu, den } = docKy(c);
    const loai = z.enum(['khach', 'ncc', 'giao_hang']).parse(c.req.query('loai') ?? 'khach');
    const { b, tim } = docLoc(c);
    const l = locKy(x.cn, tu, den).them('d.chi_nhanh_id = $1 and s.thoi_gian < a.den and d.loai = ?', loai);
    locDoiTac(l, b, tim.doiTac);
    const nen = `select d.id, d.ma, d.ten, coalesce(sum(s.so_tien) filter (where s.thoi_gian < a.tu),0)::bigint as dau, coalesce(sum(s.so_tien) filter (where s.thoi_gian >= a.tu and s.so_tien > 0),0)::bigint as tang,
        coalesce(-sum(s.so_tien) filter (where s.thoi_gian >= a.tu and s.so_tien < 0),0)::bigint as giam, sum(s.so_tien)::bigint as cuoi
      from so_no s join doi_tac d on d.id = s.doi_tac_id, (select ${TU} as tu, ${DEN} as den) a ${l.sql} group by d.id`;
    const dong = await x.db.q(`select n.* from (${nen}) n order by n.cuoi desc, n.ten, n.ma ${trang(c)}`, l.ts);
    const [tong] = await x.db.q(
      `select count(*)::int as tong_so, coalesce(sum(dau),0)::bigint as dau, coalesce(sum(tang),0)::bigint as tang, coalesce(sum(giam),0)::bigint as giam, coalesce(sum(cuoi),0)::bigint as cuoi from (${nen}) n`,
      l.ts,
    );
    const { tong_so, ...con } = tong!;
    return c.json({ dong, tong_so, tong: con });
  });

  const canLai = (x: NguCanh) => {
    can(x, 'bao_cao.xem');
    can(x, 'gia_von.xem', 'Bạn không có quyền xem lợi nhuận');
  };
  app.get('/api/bao-cao/tai-chinh', async (c) => {
    const x = c.get('ctx');
    canLai(x);
    const { tu, den } = docKy(c);
    return c.json(await ketQuaKinhDoanh(x.db, x.cn, tu, den));
  });

  // Nhiều kỳ đặt cạnh nhau. Mỗi cột gọi đúng hàm của báo cáo một kỳ nên không thể lệch với báo cáo đó.
  app.get('/api/bao-cao/tai-chinh/so-sanh', async (c) => {
    const x = c.get('ctx');
    canLai(x);
    const b = z
      .object({ kieu: z.enum(['thang', 'quy', 'nam']), den: z.iso.date(), so: z.coerce.number().int().min(2).max(12) })
      .parse({ kieu: c.req.query('kieu') || 'thang', den: c.req.query('den'), so: c.req.query('so') || 6 });
    const cot: CotTaiChinh[] = [];
    const ky = cacKy(b.kieu, b.den, b.so);
    // Ba kỳ một lượt: nhanh hơn làm lần lượt mà không chiếm hết kết nối của quầy.
    for (let i = 0; i < ky.length; i += 3)
      cot.push(...(await Promise.all(ky.slice(i, i + 3).map(async (k) => ({ ...k, ...(await ketQuaKinhDoanh(x.db, x.cn, k.tu, k.den)) })))));
    return c.json({ cot });
  });
}
