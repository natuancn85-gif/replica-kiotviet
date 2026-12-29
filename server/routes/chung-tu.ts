import type { Hono } from 'hono';
import { z } from 'zod';
import type { GiaoDat } from '../../shared/kieu.ts';
import { boDau } from '../../shared/tinh.ts';
import { CHUA_DIEU_CHINH, DON_TRE, PHAI_DIEU_CHINH, TU_DIEU_CHINH } from '../canh-bao.ts';
import {
  banHang,
  datHang,
  doiHang,
  huyChungTu,
  ketThucDon,
  nhapHang,
  traHang,
  traNhap,
  zBan,
  zDat,
  zDoiHang,
  zNhap,
  zTraHang,
  zTraNhap,
} from '../chung-tu.ts';
import { datSao, LOC_SAO, themSao, zDauSao } from '../dau-sao.ts';
import type { BangChungTu, BangDong } from '../db.ts';
import { chiTietDichVu } from '../dich-vu.ts';
import { gopDon, zGopDon } from '../gop-don.ts';
import { HD_VOUCHER, voucherCuaHoaDon } from '../khuyen-mai-ban.ts';
import { noiPhieu } from '../lien-quan.ts';
import { DONG_VA_TRA } from '../lo.ts';
import { type Bien, can, co, docThietLap, type NguCanh } from '../ngu-canh.ts';
import { nhanHang, phieuKho, sanXuat, zChuyen, zKiem, zNhanHang, zSanXuat, zXuat } from '../phieu-kho.ts';
import { doiNguoiBan, suaHoaDon, zDoiNguoiBan, zSuaHoaDon } from '../sua-hoa-don.ts';
import { DA_VE } from '../tien-ve.ts';
import { giauSdt, xemKhach } from '../xem-khach.ts';
import { canLoai, canXemPhieu } from '../xem-phieu.ts';
import { body, type C, Loc, locDuMa, locNgay, sapXep, tenNguoi, trang, tuTim, zId } from './chung.ts';

const TU = `from chung_tu c join chi_nhanh cn on cn.id = c.chi_nhanh_id left join doi_tac d on d.id = c.doi_tac_id left join chung_tu g on g.id = c.goc_id`;
/** Các cột chỉ để hiện tên. Tra riêng, không nối bảng: nối thêm năm bảng thì máy mất nhiều giờ xếp thứ tự nối hơn cả giờ đọc dữ liệu. */
const COT_TEN = `${tenNguoi('c.nguoi_ban_id')} as nguoi_ban, ${tenNguoi('coalesce(c.lap_tam_boi_id, c.nguoi_tao_id)')} as nguoi_lap, (select u.ten from chi_nhanh u where u.id = c.chi_nhanh_den_id) as chi_nhanh_den`;
const COT_TEN_THEM = `${tenNguoi('c.nguoi_tao_id')} as nguoi_tao, ${tenNguoi('coalesce(c.nguoi_lam_id, c.nguoi_tao_id)')} as nguoi_lam`;

const zCo = z.enum(['co', 'khong']);
/** Đứng ở một hàng, một chương trình, một voucher, một phiếu sửa, một đơn của khách mà hỏi các phiếu của nó. Dấu ? là mã của thứ đó. */
const LOC_NOI: Record<string, string> = {
  hang: 'exists (select 1 from chung_tu_dong y where y.chung_tu_id = c.id and y.hang_hoa_id = ?)',
  khuyen_mai: 'exists (select 1 from chung_tu_khuyen_mai m where m.chung_tu_id = c.id and m.khuyen_mai_id = ?)',
  voucher: `exists (select 1 from ${HD_VOUCHER} m where m.chung_tu_id = c.id and m.voucher_id = ?)`,
  dot_voucher: 'exists (select 1 from chung_tu_voucher m join voucher v on v.id = m.voucher_id where m.chung_tu_id = c.id and v.dot_id = ?)',
  sua_chua: 'c.sua_chua_id = ?',
  cho_don: 'c.cho_don_id = ?',
};
/** Các ô lọc riêng của từng danh sách. Giá trị lạ thì báo sai, không bỏ qua. */
function locThem(l: Loc, c: C, x: NguCanh) {
  const lay = (ten: string | undefined) => (ten ? zId.parse(ten) : null);
  const [ban, tao, lam, bangGia] = [c.req.query('nguoi_ban'), c.req.query('nguoi_lap'), c.req.query('nguoi_lam'), c.req.query('bang_gia')].map(lay);
  if (ban) l.them('c.nguoi_ban_id = ?', ban);
  if (tao) l.them('coalesce(c.lap_tam_boi_id, c.nguoi_tao_id) = ?', tao);
  if (lam) l.them('coalesce(c.nguoi_lam_id, c.nguoi_tao_id) = ?', lam);
  if (bangGia) l.them('c.bang_gia_id = ?', bangGia);
  for (const [o, sql] of Object.entries(LOC_NOI)) if (c.req.query(o)) l.them(sql, zId.parse(c.req.query(o)));
  if (c.req.query('tre')) l.them(DON_TRE);
  const soNgoai = c.req.query('so_ngoai');
  if (soNgoai) l.them(`strpos(lower(c.so_ngoai), lower(?)) > 0`, soNgoai);
  if (c.req.query('giao'))
    l.them(`${zCo.parse(c.req.query('giao')) === 'co' ? '' : 'not '}exists (select 1 from giao_hang z where z.chung_tu_id = c.id)`);
  if (c.req.query('tra_hang')) {
    const da = `exists (select 1 from chung_tu z where z.goc_id = c.id and z.loai = 'TH' and z.trang_thai <> 'huy')`;
    const con = 'exists (select 1 from chung_tu_dong y where y.chung_tu_id = c.id and y.so_da_tra < y.so_luong)';
    l.them(
      { chua: `not ${da}`, mot_phan: `${da} and ${con}`, het: `${da} and not ${con}` }[
        z.enum(['chua', 'mot_phan', 'het']).parse(c.req.query('tra_hang'))
      ],
    );
  }
  if (c.req.query('loai_tra'))
    l.them(z.enum(['theo_hd', 'nhanh']).parse(c.req.query('loai_tra')) === 'nhanh' ? 'c.goc_id is null' : 'c.goc_id is not null');
  if (c.req.query('chieu'))
    l.them(z.enum(['di', 'den']).parse(c.req.query('chieu')) === 'di' ? 'c.chi_nhanh_id = ?' : 'c.chi_nhanh_den_id = ?', x.cn);
  if (c.req.query('khop')) {
    const lech = 'exists (select 1 from chung_tu_dong y where y.chung_tu_id = c.id and y.sl_nhan is not null)';
    l.them(`c.trang_thai = 'da_nhan' and ${z.enum(['khop', 'lech']).parse(c.req.query('khop')) === 'lech' ? '' : 'not '}${lech}`);
  }
}

/** Tìm theo từng ô: chữ gõ vào ô nào chỉ dò đúng ô đó. Mọi từ đều phải có mặt, không cần gõ dấu. */
const O_TIM: Record<string, string> = {
  tim_ma: 'lower(c.ma) like all (?::text[])',
  tim_doi_tac: 'd.ten_tim like all (?::text[])',
  tim_hang:
    'exists (select 1 from chung_tu_dong y join hang_hoa h on h.id = y.hang_hoa_id where y.chung_tu_id = c.id and h.ten_tim like all (?::text[]))',
  tim_lo: 'exists (select 1 from the_lo z join lo_hang o on o.id = z.lo_id where z.chung_tu_id = c.id and lower(o.so_lo) like all (?::text[]))',
  tim_ghi_chu: 'bo_dau(c.ghi_chu) like all (?::text[])',
  tim_ghi_chu_hang: 'exists (select 1 from chung_tu_dong y where y.chung_tu_id = c.id and bo_dau(y.ghi_chu) like all (?::text[]))',
  tim_van_don: 'exists (select 1 from giao_hang z where z.chung_tu_id = c.id and lower(z.ma_van_don) like all (?::text[]))',
  tim_phieu_lien_quan:
    'lower(g.ma) like all (?::text[]) or exists (select 1 from chung_tu t where t.goc_id = c.id and lower(t.ma) like all (?::text[]))',
};
function locTheoO(l: Loc, c: C) {
  for (const [o, sql] of Object.entries(O_TIM)) {
    const q = tuTim(boDau(c.req.query(o) ?? ''));
    if (q.length)
      l.them(
        sql,
        ...sql
          .split('?')
          .slice(1)
          .map(() => q),
      );
  }
}

function loc(c: C, x: NguCanh) {
  const loai = c.req.query('loai') ?? 'HD';
  canLoai(x, loai);
  const l = new Loc();
  // XN là phiếu XH dùng nội bộ: cùng sổ kho, khác danh sách.
  l.them('c.loai = ?', loai === 'XN' ? 'XH' : loai);
  if (loai === 'XH' || loai === 'XN') l.them('c.loai_xuat = ?', loai === 'XN' ? 'noi_bo' : '');
  if (loai === 'CH') l.them(`c.chi_nhanh_id = ? or (c.chi_nhanh_den_id = ? and c.trang_thai <> 'tam')`, x.cn, x.cn);
  else l.them('c.chi_nhanh_id = ?', x.cn);
  if (!co(x, 'chung_tu.xem_het')) l.them('c.nguoi_tao_id = ? or c.nguoi_ban_id = ? or c.chi_nhanh_den_id = ?', x.nd.id, x.nd.id, x.cn);
  const q = boDau(c.req.query('q') ?? '').trim();
  const duMa = locDuMa(l, q, loai === 'XN' ? 'XH' : loai);
  if (!duMa)
    locNgay(l, c, c.req.query('theo_ngay') && z.enum(['lap', 'nhan']).parse(c.req.query('theo_ngay')) === 'nhan' ? 'c.nhan_luc' : 'c.thoi_gian');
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
  locThem(l, c, x);
  locTheoO(l, c);
  if (c.req.query('sao')) l.them(LOC_SAO('phieu', 'c.id'), x.nd.id);
  if (q && !duMa)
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
const LA_KHO = ['KK', 'CH', 'XH', 'XN', 'SX'];
/** Giá trị phiếu kho tính theo giá vốn, chỉ người có quyền mới thấy. */
const anVon = <T extends { loai: string; gia_tri_von?: string; gt_thuc?: number; gt_tang?: number; gt_giam?: number; gt_nhan?: number }>(
  x: NguCanh,
  r: T,
) => {
  if (co(x, 'gia_von.xem')) return r;
  const { gia_tri_von: _g, gt_thuc: _c, gt_tang: _t, gt_giam: _m, gt_nhan: _n, ...con } = r;
  return LA_KHO.includes(r.loai) ? { ...con, tong: null, tien_hang: null, con_no: null } : con;
};

const CON_NO = `(case when c.trang_thai in ('tam','huy') then 0 else c.tong - c.da_tra - c.tru_no end)`;
const LAP_LUC = 'coalesce(c.lap_tam_luc, c.tao_luc)';
const CAP_NHAT = 'coalesce(c.sua_luc, c.tao_luc)';
const con = (cot: string) => `(select ${cot} from chung_tu t where t.goc_id = c.id and t.trang_thai <> 'huy')`;
/** Các ô tính thêm cho mỗi dòng danh sách. Chỉ tính cho trang đang xem. */
const COT_CHUNG = `${LAP_LUC} as lap_luc, ${CAP_NHAT} as cap_nhat_luc, ${CON_NO} as con_no,
  g.loai as goc_loai, ${con(`string_agg(t.ma, ', ' order by t.ma)`)} as ma_tra, ${con(`json_agg(json_build_object('id', t.id, 'ma', t.ma) order by t.ma)`)} as phieu_con,
  (select count(*)::int from chung_tu_dong y where y.chung_tu_id = c.id) as so_mat_hang, (select coalesce(sum(y.so_luong), 0) from chung_tu_dong y where y.chung_tu_id = c.id) as so_luong,
  d.ma as doi_tac_ma`;
const COT_KHACH = `d.sdt as doi_tac_sdt, d.email as doi_tac_email, d.dia_chi as doi_tac_dia_chi, concat_ws(', ', nullif(d.phuong_xa, ''), nullif(d.khu_vuc, '')) as doi_tac_khu_vuc, d.ngay_sinh::text as doi_tac_ngay_sinh`;
const COT_CHO = `case when c.trang_thai in ('tam','cho','mot_phan') then (now() at time zone 'Asia/Ho_Chi_Minh')::date - (c.thoi_gian at time zone 'Asia/Ho_Chi_Minh')::date end as so_ngay_cho`;
/** Kiểm kho: cộng riêng phần thừa và phần thiếu, theo đơn vị cơ bản. */
const COT_KIEM = (() => {
  const lech = '(round(y.so_luong * y.quy_doi, 3) - y.ton_luc_dem)';
  const cong = (cot: string) => `(select coalesce(sum(${cot}), 0) from chung_tu_dong y where y.chung_tu_id = c.id)`;
  /** Giá vốn lúc cân bằng kho; phiếu tạm hoặc hàng chưa có thẻ kho thì lấy giá vốn hiện nay. */
  const von = `coalesce((select k.gia_von from the_kho k where k.hang_hoa_id = y.hang_hoa_id and k.chi_nhanh_id = c.chi_nhanh_id and k.thoi_gian <= c.thoi_gian order by k.stt desc limit 1),
      (select k.gia_von from ton_kho k where k.hang_hoa_id = y.hang_hoa_id and k.chi_nhanh_id = c.chi_nhanh_id), 0)`;
  return `${cong('round(y.so_luong * y.quy_doi, 3)')} as sl_thuc, ${cong(`greatest(${lech}, 0)`)} as sl_tang, ${cong(`least(${lech}, 0)`)} as sl_giam,
    round(${cong(`y.so_luong * y.quy_doi * ${von}`)})::bigint as gt_thuc,
    ${cong('greatest(y.gia_tri_von, 0)')}::bigint as gt_tang, ${cong('least(y.gia_tri_von, 0)')}::bigint as gt_giam`;
})();
const COT_CHUYEN = `${tenNguoi('c.nhan_boi_id')} as nhan_boi,
  case when c.trang_thai = 'da_nhan' then (select coalesce(sum(coalesce(y.sl_nhan, y.so_luong)), 0) from chung_tu_dong y where y.chung_tu_id = c.id) end as sl_nhan,
  case when c.trang_thai = 'da_nhan' then (select coalesce(sum(k.gia_tri), 0) from the_kho k where k.chung_tu_id = c.id and k.loai = 'chuyen_den' and k.chi_nhanh_id = c.chi_nhanh_den_id)::bigint end as gt_nhan`;
const COT_LOAI: Record<string, string[]> = {
  HD: [
    COT_KHACH,
    '(select w.ten from bang_gia w where w.id = c.bang_gia_id) as bang_gia',
    `(select coalesce(z.giao_luc, case when z.trang_thai = 'da_giao' then z.sua_luc end) from giao_hang z where z.chung_tu_id = c.id) as giao_luc`,
  ],
  TH: [COT_KHACH, `(select z.ma_van_don from giao_hang z where z.chung_tu_id = c.goc_id) as van_don_ban`],
  DH: [COT_KHACH, COT_CHO],
  DN: [COT_CHO, `${con('coalesce(sum(t.da_tra), 0)::bigint')} as da_tra_ncc`],
  KK: [COT_KIEM],
  CH: [COT_CHUYEN],
};
const SAP = {
  ma: 'c.ma',
  thoi_gian: 'c.thoi_gian',
  tong: 'c.tong',
  da_tra: 'c.da_tra',
  tien_hang: 'c.tien_hang',
  giam_gia: 'c.giam_gia',
  phu_phi: 'c.phu_phi',
  tien_thue: 'c.tien_thue',
  con_no: CON_NO,
  lap_luc: LAP_LUC,
  cap_nhat_luc: CAP_NHAT,
  nhan_luc: 'c.nhan_luc',
};

interface KhachTrongDanhSach {
  doi_tac_sdt?: string | null;
  doi_tac_email?: string | null;
  doi_tac_dia_chi?: string | null;
  doi_tac_khu_vuc?: string | null;
  doi_tac_ngay_sinh?: string | null;
}
/**
 * Danh sách phiếu lướt qua rất nhiều khách, nên số điện thoại chỉ hiện đủ với người được xuất dữ liệu; mở từng phiếu thì theo luật xem khách.
 * Người không có quyền khách thì không thấy địa chỉ, email, ngày sinh.
 */
const anKhach = <T extends KhachTrongDanhSach>(x: NguCanh, r: T): T => {
  if (r.doi_tac_sdt === undefined || co(x, 'du_lieu.xuat')) return r;
  const an = co(x, 'khach.sua') ? {} : { doi_tac_email: null, doi_tac_dia_chi: null, doi_tac_khu_vuc: null, doi_tac_ngay_sinh: null };
  return { ...r, ...an, doi_tac_sdt: giauSdt(x, r.doi_tac_sdt) };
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
  // Không gửi gì là nhận đủ mọi dòng.
  app.post('/api/chuyen-hang/:id/nhan', async (c) =>
    c.json(await nhanHang(c.get('ctx'), zId.parse(c.req.param('id')), c.req.raw.body ? await body(c, zNhanHang) : { dong: [] })),
  );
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
  app.post('/api/dat-hang/gop', async (c) => c.json(await gopDon(c.get('ctx'), await body(c, zGopDon))));
  app.post('/api/hoa-don/nguoi-ban', async (c) => c.json(await doiNguoiBan(c.get('ctx'), await body(c, zDoiNguoiBan))));
  app.put('/api/dau-sao', async (c) => c.json(await datSao(c.get('ctx'), await body(c, zDauSao))));
  app.put('/api/chung-tu/:id/ghi-chu', async (c) => c.json(await suaHoaDon(c.get('ctx'), zId.parse(c.req.param('id')), await body(c, zSuaHoaDon))));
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
    const loai = c.req.query('loai') ?? 'HD';
    const dong = await x.db.q<PhieuXem & KhachTrongDanhSach>(
      `select c.*, null as giao_dat, c.giao_dat is not null as co_giao, c.hen_ngay::text, d.ten as doi_tac, cn.ten as chi_nhanh, g.ma as ma_goc, ${COT_TEN}, ${COT_TEN_THEM},
              ${[COT_CHUNG, ...(COT_LOAI[loai] ?? [])].join(', ')} ${TU} ${l.sql} ${sapXep(c, SAP, 'c.thoi_gian desc, c.ma desc')} ${trang(c)}`,
      l.ts,
    );
    // Dòng tổng bỏ qua phiếu tạm và phiếu đã hủy.
    const [s] = await x.db.q<{
      tong_so: number;
      tong: number;
      da_tra: number;
      giam_gia: number;
      tien_hang: number;
      phu_phi: number;
      thu_khac_hoan: number;
      tien_thue: number;
      con_no: number;
    }>(
      `select count(*)::int as tong_so, coalesce(sum(c.tong) filter (where s),0)::bigint as tong, coalesce(sum(c.da_tra) filter (where s),0)::bigint as da_tra,
        coalesce(sum(c.giam_gia) filter (where s),0)::bigint as giam_gia, coalesce(sum(c.tien_hang) filter (where s),0)::bigint as tien_hang,
        coalesce(sum(c.phu_phi) filter (where s),0)::bigint as phu_phi, coalesce(sum(c.thu_khac_hoan) filter (where s),0)::bigint as thu_khac_hoan, coalesce(sum(c.tien_thue) filter (where s),0)::bigint as tien_thue, coalesce(sum(${CON_NO}) filter (where s),0)::bigint as con_no
        ${TU} cross join lateral (select c.trang_thai not in ('tam','huy') as s) y ${l.sql}`,
      l.ts,
    );
    const { tong_so, ...tong } = s!;
    return c.json({ dong: (await themSao(x.db, x, 'phieu', dong)).map((r) => anKhach(x, anVon(x, r))), tong_so, tong: anVon(x, { ...tong, loai }) });
  });

  // Xuất file chi tiết: mỗi dòng là một món hàng của phiếu, lọc y như danh sách đang xem.
  app.get('/api/chung-tu-dong', async (c) => {
    const x = c.get('ctx');
    can(x, 'du_lieu.xuat', 'Bạn không có quyền xuất dữ liệu ra file. Hãy nhờ chủ cửa hàng cấp quyền');
    const l = loc(c, x);
    const kho = LA_KHO.includes(c.req.query('loai') ?? 'HD');
    const dong = await x.db.q<{ gia_tri_von: number | null }>(
      `select y.id, c.ma, c.thoi_gian, c.trang_thai, cn.ten as chi_nhanh, g.ma as ma_goc, d.ma as doi_tac_ma, d.ten as doi_tac, d.sdt as doi_tac_sdt, ${COT_TEN},
              c.ghi_chu, h.ma as ma_hang, h.ten as ten_hang, h.thuong_hieu, k.ten as nhom, y.ten_don_vi, y.so_luong, y.sl_nhan, y.ghi_chu as ghi_chu_hang,
              ${kho ? '' : 'y.don_gia, y.giam_gia, y.giam_phan_bo, y.thanh_tien, y.tien_thue,'}
              case when c.loai = 'KK' then round(y.ton_luc_dem / y.quy_doi, 3) end as ton_luc_dem, y.gia_tri_von,
              (select string_agg(distinct o.so_lo, ', ') from the_lo z join lo_hang o on o.id = z.lo_id where z.dong_id = y.id) as so_lo
       ${TU} join chung_tu_dong y on y.chung_tu_id = c.id join hang_hoa h on h.id = y.hang_hoa_id left join nhom_hang k on k.id = h.nhom_id
       ${l.sql} order by c.thoi_gian desc, c.ma desc, y.thu_tu ${trang(c)}`,
      l.ts,
    );
    const [s] = await x.db.q<{ n: number }>(`select count(*)::int as n ${TU} join chung_tu_dong y on y.chung_tu_id = c.id ${l.sql}`, l.ts);
    const von = co(x, 'gia_von.xem');
    return c.json({ dong: von ? dong : dong.map(({ gia_tri_von: _, ...d }) => d), tong_so: s!.n });
  });

  app.get('/api/chung-tu/:id', async (c) => {
    const x = c.get('ctx');
    const id = zId.parse(c.req.param('id'));
    const [dau] = await x.db.q<PhieuXem & { doi_tac_sdt: string | null }>(
      `select c.*, (select row_to_json(e) from (select ky_hieu, so, ngay::text, huy_ky_hieu, huy_so, huy_ngay::text from hoa_don_dien_tu where chung_tu_id = c.id) e) as hoa_don_dt,
        exists(select 1 ${TU_DIEU_CHINH} where t.id = c.id and ${PHAI_DIEU_CHINH} and ${CHUA_DIEU_CHINH}) as phai_dieu_chinh, d.ten as doi_tac, d.ma as doi_tac_ma, d.sdt as doi_tac_sdt, d.dia_chi as doi_tac_dia_chi, d.no as doi_tac_no, d.diem as doi_tac_diem, c.hen_ngay::text, cn.ten as chi_nhanh,
        cn.dia_chi as chi_nhanh_dia_chi, cn.sdt as chi_nhanh_sdt, g.ma as ma_goc, ${tenNguoi('c.huy_boi_id')} as huy_boi, ${tenNguoi('c.nhan_boi_id')} as nhan_boi, ${COT_TEN}, ${COT_TEN_THEM},
        ${LAP_LUC} as lap_luc, (select w.ten from bang_gia w where w.id = c.bang_gia_id) as bang_gia
        ${TU} where c.id = $1`,
      [id],
    );
    const ct = canXemPhieu(x, dau);
    const dong = await x.db.q<BangDong>(
      `select y.*, case when c.loai = 'DH' and $2 then h.thue else y.thue end as thue, h.ma, h.ten, h.loai as loai_hang, h.theo_doi,
        (select json_agg(json_build_object('id', o.id, 'so_lo', o.so_lo, 'han_dung', o.han_dung, 'hang_hoa_id', o.hang_hoa_id, 'so_luong', s.sl) order by o.han_dung, o.so_lo) from (select z.lo_id, abs(sum(z.so_luong)) as sl from the_lo z where z.dong_id = y.id and z.chi_nhanh_id = c.chi_nhanh_id and (c.loai <> 'CH' or z.so_luong < 0) and (c.trang_thai <> 'huy' or z.thoi_gian < c.huy_luc) group by 1 having sum(z.so_luong) <> 0) s join lo_hang o on o.id = s.lo_id) as lo,
        (select json_agg(json_build_object('id', o.id, 'so_lo', o.so_lo, 'han_dung', o.han_dung, 'so_luong', s.sl) order by o.han_dung, o.so_lo)
           from (select z.lo_id, least(case c.loai when 'HD' then -sum(z.so_luong) else sum(z.so_luong) end, case when c.loai = 'PN' then k.so_luong end) as sl
                   from the_lo z left join ton_lo k on k.lo_id = z.lo_id and k.chi_nhanh_id = c.chi_nhanh_id
                  where c.loai in ('HD','PN') and z.dong_id = ${DONG_VA_TRA('y.id')} group by z.lo_id, k.so_luong) s
           join lo_hang o on o.id = s.lo_id and o.hang_hoa_id = y.hang_hoa_id where s.sl > 0) as lo_con,
        (select v.ten from don_vi_tinh v where v.hang_hoa_id = y.hang_hoa_id and v.la_goc) as don_vi_goc,
        (select json_agg(json_build_object('ma', tp.ma, 'ten', tp.ten, 'so_luong', p.so_luong)) from chung_tu_tp p join hang_hoa tp on tp.id = p.hang_hoa_id where p.dong_id = y.id) as thanh_phan from chung_tu_dong y join chung_tu c on c.id = y.chung_tu_id join hang_hoa h on h.id = y.hang_hoa_id where y.chung_tu_id = $1 order by y.thu_tu`,
      [id, (await docThietLap(x.db)).dung_thue],
    );
    if (ct.giao_dat?.doi_tac_id || ct.giao_dat?.nguoi_giao_id) {
      const [ten] = await x.db.q<Pick<GiaoDat, 'doi_tac' | 'doi_tac_ma' | 'nguoi_giao' | 'nguoi_giao_ma'>>(
        'select d.ten as doi_tac, d.ma as doi_tac_ma, v.ten as nguoi_giao, v.ma as nguoi_giao_ma from (select 1) x left join doi_tac d on d.id = $1 left join nhan_vien v on v.id = $2',
        [ct.giao_dat.doi_tac_id ?? null, ct.giao_dat.nguoi_giao_id ?? null],
      );
      Object.assign(ct.giao_dat, ten);
    }
    const quy = await x.db.q(
      `select p.id, p.ma, p.chieu, p.so_tien, p.phuong_thuc, p.tai_khoan_id, p.da_huy, p.dao_cua_id, p.thoi_gian, u.ten as nguoi_tao, k.ten as tai_khoan, case when h.bat_tu is not null then ${DA_VE} end as da_ve from phieu_quy p cross join cau_hinh_tien_ve h join tai_khoan_quy k on k.id = p.tai_khoan_id join nguoi_dung u on u.id = p.nguoi_tao_id where p.chung_tu_id = $1 order by p.thoi_gian, p.ma`,
      [id],
    );
    const tra = await x.db.q(
      `select id, loai, ma, tong, giam_gia, thu_khac_hoan, thoi_gian, trang_thai from chung_tu where goc_id = $1 order by thoi_gian`,
      [id],
    );
    const [giao] =
      ct.loai === 'HD'
        ? await x.db.q(
            'select g.*, g.hen_giao::text, d.ten as doi_tac, d.ma as doi_tac_ma, v.ten as nguoi_giao, v.ma as nguoi_giao_ma from giao_hang g left join doi_tac d on d.id = g.doi_tac_id left join nhan_vien v on v.id = g.nguoi_giao_id where g.chung_tu_id = $1',
            [id],
          )
        : [];
    const [voucher] = ct.voucher_id ? await x.db.q('select ma, kieu, giam, giam_toi_da, don_tu from voucher where id = $1', [ct.voucher_id]) : [];
    const vc = ct.loai === 'HD' ? await voucherCuaHoaDon(x.db, x.cn, id) : { voucher_ds: [], voucher_tang: [] };
    // Hóa đơn đổi hàng đã sửa thì nhiều số cùng chỉ về một phiếu trả: lấy số đang dùng.
    const [doi] = await x.db.q(
      `select id, ma, loai from chung_tu where id = $1 or doi_cung_id = $2 order by trang_thai = 'huy', tao_luc desc limit 1`,
      [ct.doi_cung_id, id],
    );
    const [khach] = await xemKhach(x, [{ id: ct.doi_tac_id, sdt: ct.doi_tac_sdt }], (k) => k.id);
    return c.json({
      ...anVon(x, { ...ct, doi_tac_sdt: khach!.sdt }),
      giao: giao ?? null,
      voucher: voucher ?? null,
      ...vc,
      doi_cung: doi ?? null,
      dong: dong.map((d) => (co(x, 'gia_von.xem') ? d : { ...d, gia_tri_von: undefined })),
      quy,
      tra,
      dich_vu: ct.loai === 'DV' ? await chiTietDichVu(x, id) : null,
      noi: await noiPhieu(x, id),
    });
  });
}
