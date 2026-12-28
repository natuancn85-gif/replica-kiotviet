import type { Hono } from 'hono';
import { z } from 'zod';
import {
  type BanCua,
  type BangHoaHong,
  type CaTruc,
  gomLuot,
  type KetQuaLuong,
  type LanCham,
  luongDuKien,
  type MucLuong,
  tinhCong,
  tinhHoaHong,
  tinhLuong,
} from '../../shared/cong.ts';
import type { DuKienLuong, GiaHoaHong, KyLuong, NhanVien } from '../../shared/kieu.ts';
import type { LuongCuaNguoi } from '../../shared/kieu-noi.ts';
import { suKien } from '../an-ninh.ts';
import { moAnh } from '../anh.ts';
import { LUONG_DA_TRA } from '../canh-bao.ts';
import { zTien } from '../chung-tu.ts';
import { soatXoaNhanVien } from '../dang-dung.ts';
import type { Tx } from '../db.ts';
import { anVon, VON } from '../hang.ts';
import { Loi, vuong } from '../loi.ts';
import { type Bien, can, co, docThietLap, motLan, type NguCanh, nhatKy, tien } from '../ngu-canh.ts';
import { anLuong, COT_LUONG, COT_NV, ghiMuc, kiemBangHh, O_CN, oThem, taMuc, zMuc, zNv } from '../nhan-su.ts';
import { conUngNhieu, ghiQuy, layMa } from '../so-cai.ts';
import { quyDaGhi } from '../thu-chi.ts';
import { body, zId } from './chung.ts';

const zThang = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng chưa đúng')
  .transform((s) => `${s}-01`);
const zPt = z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']).default('tien_mat');
const zGio = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, 'Giờ chưa đúng')
  .transform((s) => s.slice(0, 5));
const chu = z.string().trim().max(300).default('');
const VN = `at time zone 'Asia/Ho_Chi_Minh'`;
const thangVN = (t: string) => `${t.slice(5, 7)}/${t.slice(0, 4)}`;
const ngayVN = (d: string) => d.split('-').reverse().join('/');
const homNayVN = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

/** Dòng của bảng nhan_vien. */
interface BangNhanVien extends MucLuong {
  id: string;
  ma: string;
  ten: string;
  sdt: string;
  email: string;
  phong_ban: string;
  chuc_danh: string;
  ngay_vao: string | null;
  chi_nhanh_id: string;
  nguoi_dung_id: string | null;
  hoat_dong: boolean;
  ghi_chu: string;
  bang_hoa_hong_id: string | null;
  so_tai_khoan: string;
  ngan_hang: string;
  chu_tai_khoan: string;
  tao_luc: Date;
}
interface TamTinh extends Omit<BangNhanVien, 'hoa_hong' | 'phu_cap' | 'giam_tru' | 'thuong_muc'>, KetQuaLuong {
  pt_hoa_hong: MucLuong['hoa_hong'];
  muc_phu_cap: MucLuong['phu_cap'];
  muc_giam_tru: MucLuong['giam_tru'];
  muc_thuong: MucLuong['thuong_muc'];
  doanh_thu: number;
  hoa_hong: number;
  gop: number;
  no_ung: number;
  /** Người đã nghỉ mà không nên chốt tự động: lý do để chủ xem lại. */
  xem_lai: string;
}
/** Những phiếu chi lương còn hiệu lực của dòng bảng lương `b`. */
const PHIEU_LUONG = `(select coalesce(json_agg(json_build_object('id', p.id, 'ma', p.ma) order by p.ma), '[]'::json) from phieu_quy p where p.bang_luong_id = b.id and not p.da_huy and p.dao_cua_id is null)`;
/** Bảng lương đã chốt, kèm tên và số đã trả. */
interface LuongChot {
  id: string;
  nhan_vien_id: string;
  ma: string;
  ten: string;
  thuc_nhan: number;
  da_tra: number;
}

/**
 * Lương tạm tính của mọi người làm ở chi nhánh trong tháng: công, doanh thu, tạm ứng lấy từ sổ.
 * Người đã nghỉ vẫn có mặt ở tháng mà họ có công, tiền ứng hoặc hoa hồng, để còn chốt và trả nốt.
 * Tháng chỉ còn tiền ứng thì họ không làm ngày nào, nên không có lương tháng, phụ cấp tháng, giảm trừ tháng.
 */
async function tamTinh(t: Tx, x: Pick<NguCanh, 'cn'>, thang: string, chi?: string) {
  const tl = await docThietLap(t);
  const nv = await t.q<BangNhanVien>(`select ${COT_LUONG} from nhan_vien n where ($2::uuid is null or n.id = $2) and ${O_CN} order by n.ten, n.ma`, [
    x.cn,
    chi ?? null,
  ]);
  const cham = await t.q<LanCham & { nhan_vien_id: string }>(
    `select nhan_vien_id, ngay::text, loai, cong::float8 as cong, phut_lam, phut_muon, phut_som, phut_them, ca_id, cong_ca::float8 as cong_ca from cham_cong where chi_nhanh_id = $1 and ngay >= $2::date and ngay < $2::date + interval '1 month'`,
    [x.cn, thang],
  );
  const ban = await t.q<BanCua & { nguoi: string }>(
    `select v.nguoi_ban_id as nguoi, v.hang_hoa_id, h.nhom_id, sum(v.doanh_thu)::bigint as doanh_thu, coalesce(sum(v.so_luong) filter (where not v.hang_tang), 0)::float8 as so_luong,
        array(with recursive len as (select id, cha_id, 1 as cap from nhom_hang where id = h.nhom_id union all select n.id, n.cha_id, len.cap + 1 from nhom_hang n join len on n.id = len.cha_id) select id from len order by cap) as nhom_tren
       from v_ban_hang v left join hang_hoa h on h.id = v.hang_hoa_id
      where v.chi_nhanh_id = $1 and v.luc >= ($2::date)::timestamp ${VN} and v.luc < ($2::date + interval '1 month') ${VN} group by 1, 2, 3`,
    [x.cn, thang],
  );
  const ung = new Set(
    (
      await t.q<{ id: string }>(
        `select distinct nhan_vien_id as id from phieu_quy where chi_nhanh_id = $1 and loai = 'tam_ung' and not da_huy and dao_cua_id is null
          and thoi_gian >= ($2::date)::timestamp ${VN} and thoi_gian < ($2::date + interval '1 month') ${VN}`,
        [x.cn, thang],
      )
    ).map((p) => p.id),
  );
  const bang = await docBang(t);
  const conUng = await conUngNhieu(
    t,
    nv.map((n) => n.id),
    x.cn,
    thang,
  );
  const kq: TamTinh[] = [];
  for (const n of nv) {
    const cua = ban.filter((b) => b.nguoi === n.nguoi_dung_id);
    const doanh_thu = cua.reduce((a, b) => a + b.doanh_thu, 0);
    const cong = cham.filter((c) => c.nhan_vien_id === n.id);
    const hoa_hong = tinhHoaHong(cua, bang.find((b) => b.id === n.bang_hoa_hong_id) ?? null, Number(n.hoa_hong));
    const coLam = n.hoat_dong || !!hoa_hong || cong.some((c) => c.cong > 0 || c.phut_them > 0);
    if (!coLam && !ung.has(n.id)) continue;
    const noi_tra = coLam && n.chi_nhanh_id === x.cn;
    const l = tinhLuong(n, cong, doanh_thu, { ...tl, noi_tra });
    // Nghỉ giữa tháng: khoản khoán theo tháng vẫn ra đủ tháng, phải để chủ quyết trả bao nhiêu.
    const khoan =
      noi_tra && ((n.loai_luong === 'thang' && !tl.cong_chuan && n.muc_luong > 0) || n.phu_cap.some((p) => p.kieu === 'thang' && p.so > 0));
    const gop = l.luong_chinh + l.lam_them + hoa_hong + l.phu_cap + l.thuong_muc - l.giam_tru;
    // Ứng nhiều hơn lương thì phần dư để tháng sau trừ tiếp.
    const no_ung = Math.max(0, conUng.get(n.id) ?? 0);
    kq.push({
      ...n,
      pt_hoa_hong: n.hoa_hong,
      doanh_thu,
      ...l,
      muc_phu_cap: n.phu_cap,
      muc_giam_tru: n.giam_tru,
      muc_thuong: n.thuong_muc,
      hoa_hong,
      gop,
      no_ung,
      xem_lai: n.hoat_dong
        ? ''
        : !coLam
          ? 'Đã nghỉ việc, tháng này không có công, chỉ còn tiền ứng'
          : khoan
            ? 'Đã nghỉ việc mà lương hoặc phụ cấp đang tính đủ cả tháng. Hãy xem lại rồi chốt riêng'
            : '',
    });
  }
  return kq;
}
const docBang = async (t: Tx) =>
  t.q<
    BangHoaHong & { id: string; ten: string; hoat_dong: boolean; so_nguoi: number }
  >(`select b.*, coalesce((select json_agg(json_build_object('nhom_id', d.nhom_id, 'hang_hoa_id', d.hang_hoa_id, 'kieu', d.kieu, 'muc', d.muc, 'ten', coalesce(n.ten, h.ten), 'ma', h.ma, 'don_vi', (select u.ten from don_vi_tinh u where u.hang_hoa_id = h.id and u.la_goc)) order by n.ten, h.ten) from bang_hoa_hong_dong d left join nhom_hang n on n.id = d.nhom_id left join hang_hoa h on h.id = d.hang_hoa_id where d.bang_id = b.id), '[]') as dong,
    (select count(*)::int from nhan_vien v where v.bang_hoa_hong_id = b.id) as so_nguoi from bang_hoa_hong b order by b.ten`);
/** Giá bán, giá vốn một đơn vị nhỏ nhất của từng hàng, và trung bình của các hàng đang bán trong từng nhóm, kể cả nhóm con. */
async function giaHoaHong(x: NguCanh, hang: string[], nhom: string[]) {
  const r = await x.db.q<GiaHoaHong & { id: string }>(
    `with recursive cay as (select id as goc, id from nhom_hang where id = any($3::uuid[]) union select cay.goc, n.id from nhom_hang n join cay on n.cha_id = cay.id),
      g as (select h.id, h.nhom_id, h.hoat_dong, d.gia_ban, ${VON} as gia_von from hang_hoa h join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc
        left join ton_kho k on k.hang_hoa_id = h.id and k.chi_nhanh_id = $1 where h.id = any($2::uuid[]) or (h.nhom_id in (select id from cay) and h.hoat_dong))
     select id, gia_ban::bigint as gia_ban, round(gia_von)::bigint as gia_von, 1 as so_hang from g where id = any($2::uuid[])
     union all select cay.goc, round(avg(gia_ban))::bigint, round(avg(gia_von))::bigint, count(*)::int from g join cay on cay.id = g.nhom_id where hoat_dong group by cay.goc`,
    [x.cn, hang, nhom],
  );
  return new Map(r.map(({ id, ...g }) => [id, anVon(x, g)]));
}
const chotSo = (n: Pick<TamTinh, 'gop' | 'no_ung'>, thuong: number, phat: number) => {
  const truoc = n.gop + thuong - phat;
  const tam_ung = Math.min(n.no_ung, Math.max(0, truoc));
  return { thuong, phat, tam_ung, thuc_nhan: truoc - tam_ung };
};

/** Các tháng còn lương chưa trả của một người, ở mọi chi nhánh họ làm: đã chốt mà chưa trả đủ, hoặc có công mà chưa chốt. */
async function luongChuaTra(t: Tx, id: string) {
  const no = await t.q<{ thang: string; chi_nhanh: string; con: number }>(
    `select b.thang::text, c.ten as chi_nhanh, (b.thuc_nhan - ${LUONG_DA_TRA})::bigint as con from bang_luong b join chi_nhanh c on c.id = b.chi_nhanh_id where b.nhan_vien_id = $1`,
    [id],
  );
  const chuaChot = await t.q<{ thang: string; cn: string; chi_nhanh: string }>(
    `select m.thang::text, c.id as cn, c.ten as chi_nhanh from nhan_vien_chi_nhanh k join chi_nhanh c on c.id = k.chi_nhanh_id
       cross join lateral (select date_trunc('month', now() ${VN})::date as thang union
         select date_trunc('month', g.ngay)::date from cham_cong g where g.nhan_vien_id = k.nhan_vien_id and g.chi_nhanh_id = c.id and g.ngay > now() - interval '1 year') m
      where k.nhan_vien_id = $1 and not exists (select 1 from bang_luong b where b.nhan_vien_id = $1 and b.chi_nhanh_id = c.id and b.thang = m.thang)`,
    [id],
  );
  for (const m of chuaChot) {
    const [r] = await tamTinh(t, m, m.thang, id);
    if (r) no.push({ ...m, con: chotSo(r, 0, 0).thuc_nhan });
  }
  return no.filter((k) => k.con > 0).sort((a, b) => a.thang.localeCompare(b.thang));
}
/** Mỗi tài khoản đăng nhập chỉ gắn được một hồ sơ: gắn nhầm tài khoản của chi nhánh khác là chi nhánh đó hết chỗ gắn. Tài khoản đang gắn sẵn thì giữ được, không phải kiểm. */
async function kiemTaiKhoan(t: Tx, x: NguCanh, id: string | null) {
  if (!id) return;
  const [tk] = await t.q(
    `select 1 from nguoi_dung n where n.id = $1 and (n.vai_tro = 'chu' or $2 or exists (select 1 from nguoi_dung_chi_nhanh k where k.nguoi_dung_id = n.id and k.chi_nhanh_id = any($3::uuid[])))`,
    [id, x.nd.vaiTro === 'chu', x.nd.chiNhanh.map((k) => k.id)],
  );
  if (!tk) throw new Loi(400, 'Tài khoản đăng nhập này không làm ở chi nhánh của bạn');
}

/** Tên kèm mã, dùng trong câu lịch sử: có mã thì bấm mở được hồ sơ, và hai người trùng tên vẫn phân biệt được. */
const tenMa = (n: { ma: string; ten: string }) => `${n.ten} (${n.ma})`;
export function routeNhanVien(app: Hono<Bien>) {
  const canNguoi = async (t: Tx, x: NguCanh, id: string) => {
    const [n] = await t.q<BangNhanVien>(`select ${COT_LUONG} from nhan_vien n where n.id = $2 and ${O_CN}`, [x.cn, id]);
    if (!n) throw new Loi(404, 'Người này không làm ở chi nhánh này');
    return n;
  };
  const daChot = async (t: Tx, x: NguCanh, id: string, ngay: string) =>
    (await t.q(`select 1 from bang_luong where nhan_vien_id = $1 and chi_nhanh_id = $2 and thang = date_trunc('month', $3::date)`, [id, x.cn, ngay]))
      .length > 0;
  const canCham = (x: NguCanh) => {
    if (!co(x, 'luong.xem')) can(x, 'cham_cong.sua');
  };

  // ---------------------------------------------------------------- hồ sơ
  app.get('/api/nhan-vien', async (c) => {
    const x = c.get('ctx');
    canCham(x);
    const r = await x.db.q<NhanVien>(
      `select ${COT_NV}, u.ten_dang_nhap, cn.ten as noi_tra, b.ten as bang_hoa_hong, m.ten as mau_luong, array(select k.chi_nhanh_id::text from nhan_vien_chi_nhanh k where k.nhan_vien_id = n.id) as chi_nhanh
        from nhan_vien n left join nguoi_dung u on u.id = n.nguoi_dung_id join chi_nhanh cn on cn.id = n.chi_nhanh_id left join bang_hoa_hong b on b.id = n.bang_hoa_hong_id left join mau_luong m on m.id = n.mau_luong_id
       where ${O_CN} order by n.hoat_dong desc, n.ten, n.ma`,
      [x.cn],
    );
    if (!co(x, 'luong.xem')) return c.json(anLuong(x, r));
    const ung = await conUngNhieu(
      x.db,
      r.map((n) => n.id),
      x.cn,
    );
    return c.json(r.map((n) => ({ ...n, no_ung: Math.max(0, ung.get(n.id) ?? 0) })));
  });
  app.get('/api/nhan-vien/:id/anh', async (c) => {
    const x = c.get('ctx');
    // Trình duyệt tải ảnh mà không nói đang làm ở chi nhánh nào: xét mọi chi nhánh người này được xem hồ sơ nhân viên.
    const noi = x.nd.chiNhanh
      .filter((n) => (!c.req.header('x-chi-nhanh') || n.id === x.cn) && n.quyen?.some((q) => q === 'cham_cong.sua' || q === 'luong.xem'))
      .map((n) => n.id);
    if (!noi.length) throw new Loi(403, 'Bạn không có quyền xem ảnh này');
    const [n] = await x.db.q<{ anh: string }>(
      'select n.anh from nhan_vien n where n.id = $1 and exists (select 1 from nhan_vien_chi_nhanh k where k.nhan_vien_id = n.id and k.chi_nhanh_id = any($2::uuid[]))',
      [zId.parse(c.req.param('id')), noi],
    );
    const m = moAnh(n?.anh);
    if (!m) throw new Loi(404, n ? 'Hồ sơ này chưa có ảnh' : 'Người này không làm ở chi nhánh này');
    return c.body(m.than, 200, m.dau);
  });
  const luuNv = async (t: Tx, x: NguCanh, b: z.infer<typeof zNv> & { van_nghi?: boolean }, id: string | null) => {
    const cn = [...new Set([b.chi_nhanh_id, ...b.chi_nhanh])];
    if (cn.some((i) => !x.nd.chiNhanh.some((k) => k.id === i))) throw new Loi(403, 'Không gán được chi nhánh bạn không làm việc');
    const cu = id ? await canNguoi(t, x, id) : null;
    const taiKhoan = b.nguoi_dung_id ?? null;
    if (taiKhoan !== cu?.nguoi_dung_id) await kiemTaiKhoan(t, x, taiKhoan);
    if (cu && cu.nguoi_dung_id !== taiKhoan) {
      // Doanh thu của tài khoản quyết định hoa hồng của người này.
      can(x, 'luong.xem', 'Đổi tài khoản đăng nhập của nhân viên làm thay đổi hoa hồng. Cần người có quyền xem lương');
      await suKien(t, 'doi_quyen', `${x.nd.ten} đổi tài khoản gắn với hồ sơ lương của ${cu.ten}`, { nguoi: x.nd.id, nang: true });
    }
    if (cu?.hoat_dong && !b.hoat_dong && !b.van_nghi) {
      const con = await luongChuaTra(t, cu.id);
      if (con.length)
        throw new Loi(
          409,
          `${b.ten} còn lương chưa trả: ${con.map((k) => `tháng ${thangVN(k.thang)}${co(x, 'luong.xem') ? ` ${tien(k.con)}` : ''} ở ${k.chi_nhanh}`).join(', ')}. Nên chốt và trả ở Bảng lương trước khi chuyển Đã nghỉ`,
          { con_luong: true },
        );
    }
    const them = await oThem(t, x, b, id);
    const v = {
      ma: b.ma || cu?.ma || (await layMa(t, 'NV')),
      ten: b.ten,
      sdt: b.sdt,
      email: b.email,
      phong_ban: b.phong_ban,
      chuc_danh: b.chuc_danh,
      ghi_chu: b.ghi_chu,
      ngay_vao: b.ngay_vao ?? null,
      chi_nhanh_id: b.chi_nhanh_id,
      nguoi_dung_id: taiKhoan,
      hoat_dong: b.hoat_dong,
      ...them,
    };
    const k = Object.keys(v);
    const gt = Object.values(v);
    const [r] = id
      ? await t.q<{ id: string }>(`update nhan_vien set ${k.map((c, i) => `${c} = $${i + 2}`).join(', ')} where id = $1 returning id`, [id, ...gt])
      : await t.q<{ id: string }>(`insert into nhan_vien (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, gt);
    const nid = r!.id;
    await t.q('delete from nhan_vien_chi_nhanh where nhan_vien_id = $1', [nid]);
    for (const i of cn) await t.q('insert into nhan_vien_chi_nhanh values ($1,$2)', [nid, i]);
    const doiTk = !!cu && (['so_tai_khoan', 'ngan_hang', 'chu_tai_khoan'] as const).some((o) => b[o] !== undefined && b[o] !== cu[o]);
    await nhatKy(
      t,
      x,
      'nhan_vien',
      `${id ? 'Sửa' : 'Thêm'} nhân viên ${v.ma} ${b.ten}${b.hoat_dong ? '' : ', đã nghỉ'}${doiTk ? ', đổi tài khoản nhận lương' : ''}`,
    );
    return { id: nid };
  };
  app.post('/api/nhan-vien', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(c, zNv);
    return c.json(await motLan(x, (t) => luuNv(t, x, b, null)));
  });
  app.post('/api/nhan-vien/nhap-file', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const zO = zNv.pick({ ma: true, ten: true, sdt: true, phong_ban: true, chuc_danh: true, email: true });
    const b = await body(c, z.object({ dong: z.array(zO).min(1, 'File không có dòng nào').max(1000, 'Mỗi lần nhập tối đa 1.000 dòng') }));
    await motLan(x, async (t) => {
      for (const d of b.dong) await luuNv(t, x, zNv.parse({ ...d, chi_nhanh_id: x.cn }), null);
    });
    return c.json({ them: b.dong.length });
  });
  app.put('/api/nhan-vien/:id{[0-9a-f-]{36}}', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(c, zNv.extend({ van_nghi: z.boolean().default(false) }));
    return c.json(await motLan(x, (t) => luuNv(t, x, b, zId.parse(c.req.param('id')))));
  });
  app.delete('/api/nhan-vien/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    await motLan(x, async (t) => {
      const n = await canNguoi(t, x, zId.parse(c.req.param('id')));
      await soatXoaNhanVien(t, n.id);
      await t.q('delete from nhan_vien where id = $1', [n.id]);
      await nhatKy(t, x, 'nhan_vien', `Xóa nhân viên ${n.ma} ${n.ten}`);
    });
    return c.json({ ok: true });
  });
  app.put('/api/nhan-vien/:id/muc', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(c, zMuc.extend({ mau_luong_id: zId.nullable().optional() }));
    return c.json(
      await motLan(x, async (t) => {
        const n = await canNguoi(t, x, zId.parse(c.req.param('id')));
        await kiemBangHh(t, b.bang_hoa_hong_id);
        await ghiMuc(t, [n.id], b);
        if (b.mau_luong_id !== undefined) {
          const [m] = b.mau_luong_id ? await t.q('select 1 from mau_luong where id = $1 for share', [b.mau_luong_id]) : [true];
          if (!m) throw new Loi(400, 'Mẫu lương này không còn. Hãy chọn mẫu khác');
          await t.q('update nhan_vien set mau_luong_id = $2 where id = $1', [n.id, b.mau_luong_id]);
        }
        await nhatKy(t, x, 'luong', `Đặt mức lương ${tenMa(n)}: ${taMuc(b)}`);
        return { ok: true };
      }),
    );
  });

  // ---------------------------------------------------------------- bảng hoa hồng
  app.get('/api/hoa-hong', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const ds = await docBang(x.db);
    const dong = ds.flatMap((b) => b.dong);
    const gia = await giaHoaHong(
      x,
      dong.flatMap((d) => d.hang_hoa_id ?? []),
      dong.flatMap((d) => d.nhom_id ?? []),
    );
    return c.json(ds.map((b) => ({ ...b, dong: b.dong.map((d) => ({ ...d, gia: gia.get(d.nhom_id ?? d.hang_hoa_id ?? '') ?? null })) })));
  });
  /** Giá của một nhóm hoặc một hàng vừa chọn vào bảng hoa hồng đang sửa. */
  app.get('/api/hoa-hong/gia', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const q = z.object({ hang: zId.optional(), nhom: zId.optional() }).parse(c.req.query());
    const id = q.hang ?? q.nhom;
    if (!id) throw new Loi(400, 'Chưa chọn hàng hoặc nhóm hàng');
    const gia = await giaHoaHong(x, q.hang ? [id] : [], q.hang ? [] : [id]);
    return c.json(gia.get(id) ?? { so_hang: 0 });
  });
  const luuBang = async (c: Parameters<typeof body>[0], id: string | null) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(
      c,
      z.object({
        ten: z.string().trim().min(1, 'Chưa nhập tên bảng').max(100),
        muc_chung: z.coerce.number().min(0).max(100),
        hoat_dong: z.boolean().default(true),
        dong: z
          .array(
            z
              .object({
                nhom_id: zId.nullish(),
                hang_hoa_id: zId.nullish(),
                kieu: z.enum(['phan_tram', 'tien']),
                muc: z.coerce.number().min(0).max(1e10),
              })
              .refine((d) => !d.nhom_id !== !d.hang_hoa_id, 'Mỗi dòng chọn một nhóm hoặc một hàng')
              .refine((d) => d.kieu === 'tien' || d.muc <= 100, 'Hoa hồng nhiều nhất 100%'),
          )
          .max(2000),
      }),
    );
    if (new Set(b.dong.map((d) => d.nhom_id ?? d.hang_hoa_id)).size !== b.dong.length) throw new Loi(400, 'Có nhóm hoặc hàng bị nhập hai lần');
    return motLan(x, async (t) => {
      const [r] = id
        ? await t.q('update bang_hoa_hong set ten=$2, muc_chung=$3, hoat_dong=$4 where id=$1 returning id', [id, b.ten, b.muc_chung, b.hoat_dong])
        : await t.q('insert into bang_hoa_hong (ten, muc_chung) values ($1,$2) returning id', [b.ten, b.muc_chung]);
      if (!r) throw new Loi(404, 'Không thấy bảng hoa hồng');
      await t.q('delete from bang_hoa_hong_dong where bang_id = $1', [r.id]);
      for (const d of b.dong)
        await t.q('insert into bang_hoa_hong_dong (bang_id, nhom_id, hang_hoa_id, kieu, muc) values ($1,$2,$3,$4,$5)', [
          r.id,
          d.nhom_id ?? null,
          d.hang_hoa_id ?? null,
          d.kieu,
          d.muc,
        ]);
      await nhatKy(t, x, 'luong', `${id ? 'Sửa' : 'Thêm'} bảng hoa hồng ${b.ten}`);
      return r;
    });
  };
  app.post('/api/hoa-hong', async (c) => c.json(await luuBang(c, null)));
  app.put('/api/hoa-hong/:id', async (c) => c.json(await luuBang(c, zId.parse(c.req.param('id')))));
  app.delete('/api/hoa-hong/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const id = zId.parse(c.req.param('id'));
    return c.json(
      await motLan(x, async (t) => {
        if ((await t.q('select 1 from nhan_vien where bang_hoa_hong_id = $1 limit 1', [id])).length)
          throw vuong('Bảng này đang áp dụng cho nhân viên nên chưa xóa được');
        const [mau] = await t.q<{ ten: string }>(`select ten from mau_luong where muc ->> 'bang_hoa_hong_id' = $1 limit 1`, [id]);
        if (mau) throw vuong(`Mẫu lương ${mau.ten} đang dùng bảng này nên chưa xóa được`);
        const [r] = await t.q('delete from bang_hoa_hong where id = $1 returning ten', [id]);
        if (!r) throw new Loi(404, 'Không thấy bảng hoa hồng');
        await nhatKy(t, x, 'luong', `Xóa bảng hoa hồng ${r.ten}`);
        return { ok: true };
      }),
    );
  });

  // ---------------------------------------------------------------- ca và lịch làm
  app.get('/api/ca-truc', async (c) => {
    const x = c.get('ctx');
    canCham(x);
    return c.json(
      await x.db.q('select * from ca_truc where chi_nhanh_id is null or chi_nhanh_id = $1 order by hoat_dong desc, bat_dau, ten', [x.cn]),
    );
  });
  const luuCa = async (c: Parameters<typeof body>[0], id: string | null) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(
      c,
      z
        .object({
          ten: z.string().trim().min(1, 'Chưa nhập tên ca').max(60),
          bat_dau: zGio,
          ket_thuc: zGio,
          cong: z.coerce.number().positive('Số công phải lớn hơn 0').max(3),
          moi_chi_nhanh: z.boolean().default(true),
          hoat_dong: z.boolean().default(true),
        })
        .refine((v) => v.bat_dau !== v.ket_thuc, 'Giờ bắt đầu và kết thúc phải khác nhau'),
    );
    const v = [b.ten, b.bat_dau, b.ket_thuc, b.cong, b.moi_chi_nhanh ? null : x.cn, b.hoat_dong];
    return motLan(x, async (t) => {
      const [r] = id
        ? await t.q(
            'update ca_truc set ten=$2, bat_dau=$3, ket_thuc=$4, cong=$5, chi_nhanh_id=$6, hoat_dong=$7 where id=$1 and (chi_nhanh_id is null or chi_nhanh_id = $8) returning id',
            [id, ...v, x.cn],
          )
        : await t.q('insert into ca_truc (ten, bat_dau, ket_thuc, cong, chi_nhanh_id, hoat_dong) values ($1,$2,$3,$4,$5,$6) returning id', v);
      if (!r) throw new Loi(404, 'Không thấy ca này');
      await nhatKy(t, x, 'cham_cong', `${id ? 'Sửa' : 'Thêm'} ca ${b.ten} ${b.bat_dau} đến ${b.ket_thuc}`);
      return r;
    });
  };
  app.post('/api/ca-truc', async (c) => c.json(await luuCa(c, null)));
  app.put('/api/ca-truc/:id', async (c) => c.json(await luuCa(c, zId.parse(c.req.param('id')))));
  app.delete('/api/ca-truc/:id', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    return c.json(
      await motLan(x, async (t) => {
        const [r] = await t.q('delete from ca_truc where id = $1 and (chi_nhanh_id is null or chi_nhanh_id = $2) returning ten', [
          zId.parse(c.req.param('id')),
          x.cn,
        ]);
        if (!r) throw new Loi(404, 'Không thấy ca này');
        await nhatKy(t, x, 'cham_cong', `Xóa ca ${r.ten}`);
        return { ok: true };
      }),
    );
  });

  /** Lịch tuần kèm kết quả chấm công, để xếp lịch và chấm trên cùng một bảng. */
  app.get('/api/lich-lam', async (c) => {
    const x = c.get('ctx');
    canCham(x);
    const [tu, den] = [z.iso.date().parse(c.req.query('tu')), z.iso.date().parse(c.req.query('den'))];
    const ts = [x.cn, tu, den];
    return c.json({
      nguoi: await x.db.q(
        'select n.id, n.ma, n.ten, n.chuc_danh from nhan_vien n join nhan_vien_chi_nhanh k on k.nhan_vien_id = n.id and k.chi_nhanh_id = $1 where n.hoat_dong order by n.ten, n.ma',
        [x.cn],
      ),
      lich: await x.db.q('select nhan_vien_id, ngay::text, ca_id from lich_lam where chi_nhanh_id = $1 and ngay between $2 and $3', ts),
      cham: await x.db.q('select *, ngay::text, cong::float8 as cong from cham_cong where chi_nhanh_id = $1 and ngay between $2 and $3', ts),
    });
  });
  /** Lương nếu làm đủ các ca đã xếp. Trọn một tháng thì gồm cả khoản khoán theo tháng. */
  app.get('/api/lich-lam/du-kien', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const [tu, den] = [z.iso.date().parse(c.req.query('tu')), z.iso.date().parse(c.req.query('den'))];
    const soNgay = (Date.parse(den) - Date.parse(tu)) / 86400_000 + 1;
    if (soNgay < 1 || soNgay > 92) throw new Loi(400, 'Lương dự kiến chỉ tính cho khoảng từ 1 đến 92 ngày');
    const tronThang = soNgay <= 31 && tu.endsWith('-01') && new Date(Date.parse(den) + 86400_000).toISOString().slice(8, 10) === '01';
    const tl = await docThietLap(x.db);
    const nv = await x.db.q<BangNhanVien>(`select ${COT_LUONG} from nhan_vien n where n.hoat_dong and ${O_CN}`, [x.cn]);
    const ca = await x.db.q<CaTruc & { nhan_vien_id: string; ngay: string; ca_id: string }>(
      'select l.nhan_vien_id, l.ngay::text, l.ca_id, a.bat_dau, a.ket_thuc, a.cong from lich_lam l join ca_truc a on a.id = l.ca_id where l.chi_nhanh_id = $1 and l.ngay between $2 and $3',
      [x.cn, tu, den],
    );
    return c.json(
      nv.map((n): DuKienLuong => {
        const cua = ca.filter((k) => k.nhan_vien_id === n.id);
        return { nhan_vien_id: n.id, ...luongDuKien(n, cua, { ...tl, noi_tra: n.chi_nhanh_id === x.cn }, tronThang) };
      }),
    );
  });
  app.post('/api/lich-lam', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(
      c,
      z.object({
        nhan_vien: z.array(zId).min(1, 'Chưa chọn nhân viên').max(200),
        ca_id: zId,
        ngay: z.array(z.iso.date()).min(1, 'Chưa chọn ngày').max(31),
        lap_den: z.iso.date().nullish(),
      }),
    );
    return c.json(
      await motLan(x, async (t) => {
        const [ca] = await t.q('select ten from ca_truc where id = $1 and hoat_dong and (chi_nhanh_id is null or chi_nhanh_id = $2)', [
          b.ca_id,
          x.cn,
        ]);
        if (!ca) throw new Loi(404, 'Không thấy ca này');
        for (const id of b.nhan_vien) await canNguoi(t, x, id);
        const ngay = new Set<string>();
        for (const d of b.ngay) {
          // Lặp hằng tuần tối đa một năm.
          for (let i = 0, m = Date.parse(d); i < 53; i++, m += 7 * 86400_000) {
            const s = new Date(m).toISOString().slice(0, 10);
            if (i && (!b.lap_den || s > b.lap_den)) break;
            ngay.add(s);
          }
        }
        const r = await t.q(
          'insert into lich_lam (chi_nhanh_id, nhan_vien_id, ngay, ca_id) select $1, n, d, $4 from unnest($2::uuid[]) n, unnest($3::date[]) d on conflict do nothing returning ngay',
          [x.cn, b.nhan_vien, [...ngay], b.ca_id],
        );
        // Một người không đứng cùng một ca ở hai nơi. Buổi đã xếp ở chi nhánh khác thì báo ra, không bỏ qua lặng lẽ.
        const trung = await t.q<{ ma: string; ten: string; chi_nhanh: string; so: number }>(
          `select n.ma, n.ten, c.ten as chi_nhanh, count(*)::int as so from lich_lam l join nhan_vien n on n.id = l.nhan_vien_id join chi_nhanh c on c.id = l.chi_nhanh_id
            where l.chi_nhanh_id <> $1 and l.nhan_vien_id = any($2::uuid[]) and l.ngay = any($3::date[]) and l.ca_id = $4 group by n.ma, n.ten, c.ten order by n.ten, c.ten`,
          [x.cn, b.nhan_vien, [...ngay], b.ca_id],
        );
        if (r.length) await nhatKy(t, x, 'cham_cong', `Xếp ca ${ca.ten} cho ${b.nhan_vien.length} người, ${ngay.size} ngày`);
        return { them: r.length, trung };
      }),
    );
  });
  app.post('/api/lich-lam/xoa', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(c, z.object({ nhan_vien_id: zId, ca_id: zId, ngay: z.iso.date(), ca_sau: z.boolean().default(false) }));
    return c.json(
      await motLan(x, async (t) => {
        const r = await t.q(
          `delete from lich_lam where chi_nhanh_id = $1 and nhan_vien_id = $2 and ca_id = $3 and (ngay = $4::date or ($5 and ngay > $4::date and extract(dow from ngay) = extract(dow from $4::date))) returning ngay`,
          [x.cn, b.nhan_vien_id, b.ca_id, b.ngay, b.ca_sau],
        );
        await nhatKy(t, x, 'cham_cong', `Bỏ ${r.length} buổi khỏi lịch làm từ ${ngayVN(b.ngay)}`);
        return { bo: r.length };
      }),
    );
  });

  // ---------------------------------------------------------------- chấm công
  app.get('/api/nhan-vien/cham-cong', async (c) => {
    const x = c.get('ctx');
    canCham(x);
    const thang = zThang.parse(c.req.query('thang'));
    const nguoi = await x.db.q<{ id: string }>(
      `select n.id, n.ma, n.ten, n.hoat_dong from nhan_vien n join nhan_vien_chi_nhanh k on k.nhan_vien_id = n.id and k.chi_nhanh_id = $1
        where n.hoat_dong or exists (select 1 from cham_cong g where g.nhan_vien_id = n.id and g.chi_nhanh_id = $1 and g.ngay >= $2::date and g.ngay < $2::date + interval '1 month') order by n.ten, n.ma`,
      [x.cn, thang],
    );
    const cong = await x.db.q(
      `select nhan_vien_id, ngay::text, sum(cong)::float8 as cong, sum(phut_muon + phut_som)::int as phut_muon, sum(phut_them)::int as phut_them, bool_or(ca_id is not null) as theo_ca, bool_or(loai = 'phep') as phep from cham_cong where chi_nhanh_id = $1 and ngay >= $2::date and ngay < $2::date + interval '1 month' group by 1, 2`,
      [x.cn, thang],
    );
    const THANG = `ngay >= $2::date and ngay < $2::date + interval '1 month'`;
    const luot = gomLuot(
      await x.db.q(`select nhan_vien_id, ngay::text, ca_id from lich_lam where chi_nhanh_id = $1 and ${THANG}`, [x.cn, thang]),
      await x.db.q(`select nhan_vien_id, ngay::text, ca_id, loai, vao, ra, phut_muon, phut_som from cham_cong where chi_nhanh_id = $1 and ${THANG}`, [
        x.cn,
        thang,
      ]),
      homNayVN(),
    );
    const co_mat = new Set(nguoi.map((n) => n.id));
    return c.json({ nguoi, cong, luot: luot.filter((l) => co_mat.has(l.nhan_vien_id)) });
  });
  const zCham = z.object({
    nhan_vien_id: zId,
    ngay: z.iso.date(),
    ca_id: zId.nullish(),
    loai: z.enum(['lam', 'phep', 'nghi']).default('lam'),
    vao: zGio.nullish(),
    ra: zGio.nullish(),
    cong: z.coerce.number().min(0).max(3).nullish(),
    ghi_chu: chu,
    xoa: z.boolean().default(false),
    /** Đã xác nhận: bỏ lần chấm kiểu kia của ngày này. */
    thay_the: z.boolean().default(false),
  });
  const TEN_CONG = { lam: 'đi làm', phep: 'nghỉ có lương', nghi: 'nghỉ không lương' };
  /** Lần chấm khác `k` cùng ngày khiến công bị cộng hai lần nếu chấm thêm buổi `l` (ca trống là cả ngày). Ở chi nhánh khác, nghỉ không lương không tính là trùng. */
  const TRUNG_CONG = `k.nhan_vien_id = l.nhan_vien_id and k.ngay = l.ngay and ((k.ca_id is null) <> (l.ca_id is null)
      or (k.chi_nhanh_id <> l.chi_nhanh_id and k.ca_id = l.ca_id)) and (k.chi_nhanh_id = l.chi_nhanh_id or k.loai <> 'nghi')`;
  /** Một người một ngày hoặc chấm chung cả ngày, hoặc chấm theo ca, không cộng cả hai. Trả về phần đã chấm phải bỏ đi. */
  const boChamTrung = async (t: Tx, x: NguCanh, n: BangNhanVien, b: z.infer<typeof zCham>, cong: number) => {
    const ds = await t.q<{ id: string; cn: string; chi_nhanh: string; ca: string | null; cong: number; loai: keyof typeof TEN_CONG }>(
      `select k.id, k.chi_nhanh_id as cn, c.ten as chi_nhanh, a.ten as ca, k.cong::float8 as cong, k.loai
         from (select $1::uuid as chi_nhanh_id, $2::uuid as nhan_vien_id, $3::date as ngay, $4::uuid as ca_id) l join cham_cong k on ${TRUNG_CONG}
         join chi_nhanh c on c.id = k.chi_nhanh_id left join ca_truc a on a.id = k.ca_id order by a.bat_dau, a.ten`,
      [x.cn, n.id, b.ngay, b.ca_id ?? null],
    );
    const mo = (d: typeof ds) =>
      d
        .map((k) => `${k.ca ? `ca ${k.ca}` : 'chung cả ngày'}, ${k.loai === 'lam' ? `${k.cong.toLocaleString('vi-VN')} công` : TEN_CONG[k.loai]}`)
        .join('; ');
    const noi = ds.filter((k) => k.cn !== x.cn);
    if (noi.length && b.loai !== 'nghi')
      throw vuong(
        `Ngày ${ngayVN(b.ngay)} ${n.ten} đã được chấm ${mo(noi)} ở ${noi[0]!.chi_nhanh}. Chấm thêm ở đây thì một ngày tính công hai lần. Hãy xóa bên kia trước`,
      );
    // Nửa ngày mỗi chi nhánh là bình thường, nhưng cộng lại quá một công thì là chấm hai lần.
    const [k] = b.ca_id
      ? []
      : await t.q<{ cong: number; o: string }>(
          `select sum(k.cong)::float8 as cong, string_agg(c.ten, ', ' order by c.ten) as o from cham_cong k join chi_nhanh c on c.id = k.chi_nhanh_id
            where k.nhan_vien_id = $1 and k.ngay = $2 and k.ca_id is null and k.chi_nhanh_id <> $3 and k.cong > 0`,
          [n.id, b.ngay, x.cn],
        );
    if (k?.cong && cong > 0 && k.cong + cong > 1) {
      const so = (v: number) => v.toLocaleString('vi-VN');
      throw new Loi(
        409,
        `Ngày ${ngayVN(b.ngay)} ${n.ten} đã được chấm chung cả ngày, ${so(k.cong)} công ở ${k.o}. Chấm thêm ${so(cong)} công ở đây thì một ngày quá 1 công`,
        { con_cong: Math.max(0, Math.round((1 - k.cong) * 1000) / 1000) },
      );
    }
    const day = ds.filter((k) => k.cn === x.cn);
    if (!day.length) return '';
    if (!b.thay_the)
      throw new Loi(
        409,
        `Ngày ${ngayVN(b.ngay)} ${n.ten} đã được chấm ${mo(day)}. Chấm ${b.ca_id ? 'theo ca' : 'chung cả ngày'} thì bỏ phần đó đi, không cộng cả hai`,
        {
          trung_cong: true,
        },
      );
    await t.q('delete from cham_cong where id = any($1::uuid[])', [day.map((k) => k.id)]);
    return mo(day);
  };
  const chamMot = async (t: Tx, x: NguCanh, b: z.infer<typeof zCham>) => {
    const n = await canNguoi(t, x, b.nhan_vien_id);
    // Chốt lương cũng khóa dòng này, nên không ai sửa công giữa lúc đang chốt.
    await t.q('select 1 from nhan_vien where id = $1 for update', [n.id]);
    const [k] = await t.q(`select c.khoa_so >= $2::date as khoa, $2::date > (now() ${VN})::date as sau from chi_nhanh c where c.id = $1`, [
      x.cn,
      b.ngay,
    ]);
    if (k!.khoa) throw vuong('Sổ của ngày này đã khóa nên không sửa chấm công được');
    if (k!.sau) throw vuong('Chưa đến ngày này nên chưa chấm công được');
    if (await daChot(t, x, n.id, b.ngay)) throw vuong(`Lương tháng này của ${n.ten} đã chốt. Bỏ chốt rồi mới sửa công`);
    // Ca riêng của chi nhánh khác thì không chấm ở đây. Đã xếp lịch hoặc đã chấm từ lúc còn là ca chung thì vẫn chấm, sửa được.
    const [ca] = b.ca_id
      ? await t.q<CaTruc>(
          `select a.* from ca_truc a where a.id = $1 and (a.chi_nhanh_id is null or a.chi_nhanh_id = $2
             or exists (select 1 from lich_lam l where l.ca_id = a.id and l.chi_nhanh_id = $2 and l.nhan_vien_id = $3 and l.ngay = $4)
             or exists (select 1 from cham_cong k where k.ca_id = a.id and k.chi_nhanh_id = $2 and k.nhan_vien_id = $3 and k.ngay = $4))`,
          [b.ca_id, x.cn, n.id, b.ngay],
        )
      : [];
    if (b.ca_id && !ca) throw new Loi(404, 'Không thấy ca này');
    await t.q('delete from cham_cong where chi_nhanh_id = $1 and nhan_vien_id = $2 and ngay = $3 and ca_id is not distinct from $4::uuid', [
      x.cn,
      n.id,
      b.ngay,
      b.ca_id ?? null,
    ]);
    if (b.xoa || (!b.ca_id && b.loai === 'lam' && b.cong === 0)) return { ten: tenMa(n), bo: '' };
    const r = tinhCong(b.loai, ca ?? null, b.vao, b.ra, await docThietLap(t));
    const cong = b.loai === 'nghi' ? 0 : (b.cong ?? r.cong);
    const bo = await boChamTrung(t, x, n, b, cong);
    // Chấm theo ngày bằng số công: giờ làm đi theo số công, để người lãnh lương giờ cũng đúng.
    const lam = !ca && !(b.vao && b.ra) ? Math.round(r.phut_lam * cong) : r.phut_lam;
    await t.q(
      'insert into cham_cong (chi_nhanh_id, nhan_vien_id, ngay, ca_id, loai, vao, ra, cong, phut_lam, phut_muon, phut_som, phut_them, ghi_chu, cong_ca) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)',
      [
        x.cn,
        n.id,
        b.ngay,
        b.ca_id ?? null,
        b.loai,
        b.vao ?? null,
        b.ra ?? null,
        cong,
        lam,
        r.phut_muon,
        r.phut_som,
        r.phut_them,
        b.ghi_chu,
        ca?.cong ?? null,
      ],
    );
    return { ten: tenMa(n), bo };
  };
  app.put('/api/nhan-vien/cham-cong', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(c, zCham);
    await motLan(x, async (t) => {
      const { ten, bo } = await chamMot(t, x, b);
      await nhatKy(
        t,
        x,
        'cham_cong',
        `Chấm công ${ten} ngày ${ngayVN(b.ngay)}: ${b.xoa ? 'xóa' : `${TEN_CONG[b.loai]}${b.vao ? `, vào ${b.vao}` : ''}${b.ra ? `, ra ${b.ra}` : ''}${b.cong === null || b.cong === undefined ? '' : `, ${b.cong} công`}`}${bo && `. Bỏ lần chấm trước: ${bo}`}`,
      );
    });
    return c.json({ ok: true });
  });
  /** Chấm đủ công cho mọi buổi đã xếp lịch trong khoảng ngày mà chưa chấm. Ngày đã chấm chung cả ngày thì bỏ qua và báo lại. */
  app.post('/api/nhan-vien/cham-hang-loat', async (c) => {
    const x = c.get('ctx');
    can(x, 'cham_cong.sua');
    const b = await body(c, z.object({ tu: z.iso.date(), den: z.iso.date() }));
    return c.json(
      await motLan(x, async (t) => {
        // Khóa người trước rồi mới đọc, để hai máy cùng bấm thì máy sau thấy công máy trước vừa chấm.
        const ts = [x.cn, b.tu, b.den];
        await t.q(
          'select 1 from nhan_vien where id in (select nhan_vien_id from lich_lam where chi_nhanh_id = $1 and ngay between $2 and $3) order by id for update',
          ts,
        );
        const ds = await t.q<{ nhan_vien_id: string; ngay: string; ca_id: string; ma: string; ten: string; da_co: boolean }>(
          `select l.nhan_vien_id, l.ngay::text, l.ca_id, n.ma, n.ten, exists (select 1 from cham_cong k where ${TRUNG_CONG}) as da_co
             from lich_lam l join nhan_vien n on n.id = l.nhan_vien_id and n.hoat_dong where l.chi_nhanh_id = $1 and l.ngay between $2 and $3 and l.ngay <= (now() ${VN})::date
          and not exists (select 1 from cham_cong k where k.chi_nhanh_id = l.chi_nhanh_id and k.nhan_vien_id = l.nhan_vien_id and k.ngay = l.ngay and k.ca_id = l.ca_id) order by l.ngay, n.ten limit 2000`,
          ts,
        );
        const cham = ds.filter((d) => !d.da_co);
        for (const { nhan_vien_id, ngay, ca_id } of cham) await chamMot(t, x, zCham.parse({ nhan_vien_id, ngay, ca_id }));
        const bo_qua = new Map<string, { ma: string; ten: string; so: number }>();
        for (const d of ds) if (d.da_co) bo_qua.set(d.nhan_vien_id, { ma: d.ma, ten: d.ten, so: (bo_qua.get(d.nhan_vien_id)?.so ?? 0) + 1 });
        if (cham.length) await nhatKy(t, x, 'cham_cong', `Chấm đủ công ${cham.length} buổi theo lịch, từ ${ngayVN(b.tu)} đến ${ngayVN(b.den)}`);
        return { cham: cham.length, bo_qua: [...bo_qua.values()] };
      }),
    );
  });

  // ---------------------------------------------------------------- lương
  app.post('/api/nhan-vien/:id/tam-ung', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(
      c,
      z.object({
        khoa_lap: zId,
        so_tien: zTien.min(1, 'Chưa nhập số tiền'),
        phuong_thuc: zPt,
        tai_khoan_id: zId.nullish(),
        ghi_chu: chu,
        cho_quy_am: z.boolean().default(false),
      }),
    );
    x.khoaLenh = { khoa: b.khoa_lap, duong: `POST ${c.req.path}`, than: b };
    return c.json(
      await motLan(x, async (t) => {
        const cu = await quyDaGhi(t, x, b.khoa_lap);
        if (cu) return cu;
        const n = await canNguoi(t, x, zId.parse(c.req.param('id')));
        const p = await ghiQuy(t, {
          khoaLap: b.khoa_lap,
          chiNhanh: x.cn,
          chieu: 'chi',
          soTien: b.so_tien,
          loai: 'tam_ung',
          phuongThuc: b.phuong_thuc,
          taiKhoan: b.tai_khoan_id,
          dienGiai: b.ghi_chu || `Tạm ứng lương ${n.ten}`,
          nguoi: n.ten,
          nhanVien: n.id,
          hachToan: true,
          nguoiTao: x.nd.id,
          choQuyAm: b.cho_quy_am,
        });
        await nhatKy(t, x, 'luong', `Tạm ứng ${tenMa(n)} ${tien(b.so_tien)}, phiếu ${p.ma}`);
        return p;
      }),
    );
  });

  /** Các tháng đã chốt lương của một người ở chi nhánh này, tháng mới trước. */
  app.get('/api/nhan-vien/:id/bang-luong', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const n = await canNguoi(x.db, x, zId.parse(c.req.param('id')));
    return c.json(
      await x.db.q<LuongCuaNguoi>(
        `select b.id, b.thang::text, b.thuc_nhan, b.tam_ung, ${LUONG_DA_TRA} as da_tra, ${PHIEU_LUONG} as phieu from bang_luong b where b.nhan_vien_id = $1 and b.chi_nhanh_id = $2 order by b.thang desc`,
        [n.id, x.cn],
      ),
    );
  });
  /** Mã, tên bảng lương của tháng và những lần chốt, bỏ chốt. Bỏ chốt là xóa dòng đã chốt, nên vết chỉ còn ở nhật ký. */
  app.get('/api/nhan-vien/luong/ky', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const thang = zThang.parse(c.req.query('thang'));
    const [k] = await x.db.q<{ ten: string; so: number; nhieu: boolean; den: string }>(
      `select c.ten, (select count(*)::int from chi_nhanh t where (t.tao_luc, t.id) <= (c.tao_luc, c.id)) as so, (select count(*) > 1 from chi_nhanh) as nhieu,
        ($2::date + interval '1 month' - interval '1 day')::date::text as den from chi_nhanh c where c.id = $1`,
      [x.cn, thang],
    );
    const nk = await x.db.q<{ thoi_gian: string; mo_ta: string; nguoi: string }>(
      `select k.thoi_gian, k.mo_ta, coalesce(n.ten, '') as nguoi from nhat_ky k left join nguoi_dung n on n.id = k.nguoi_dung_id
        where k.chi_nhanh_id = $1 and k.viec = 'luong' and k.thoi_gian >= ($2::date)::timestamp ${VN} and (k.mo_ta like 'Chốt lương %' or k.mo_ta like 'Bỏ chốt lương %') and k.mo_ta like $3
        order by k.stt desc limit 300`,
      [x.cn, thang, `% tháng ${thangVN(thang)}%`],
    );
    const ky: KyLuong = {
      ma: `BL${thang.slice(0, 7)}${k!.nhieu ? `-CN${k!.so}` : ''}`,
      ten: `Bảng lương tháng ${thangVN(thang)}${k!.nhieu ? `, ${k!.ten}` : ''}`,
      tu: thang,
      den: k!.den,
      lich_su: nk.flatMap((d) => {
        const m = /^(Chốt|Bỏ chốt) lương (.+) tháng (\d\d\/\d{4})(?:: (.+))?$/.exec(d.mo_ta);
        return m?.[3] === thangVN(thang)
          ? [
              {
                thoi_gian: d.thoi_gian,
                viec: m[1] === 'Chốt' ? ('chot' as const) : ('bo_chot' as const),
                ten: m[2]!,
                ma: /\((\S+)\)$/.exec(m[2]!)?.[1] ?? null,
                nguoi: d.nguoi,
                thuc_nhan: m[4] ?? '',
              },
            ]
          : [];
      }),
    };
    return c.json(ky);
  });
  app.get('/api/nhan-vien/luong', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const thang = zThang.parse(c.req.query('thang'));
    const chot = new Map(
      (
        await x.db.q<LuongChot>(
          `select b.*, n.ten, n.ma, n.chuc_danh, n.hoat_dong, ${LUONG_DA_TRA} as da_tra, ${PHIEU_LUONG} as phieu from bang_luong b join nhan_vien n on n.id = b.nhan_vien_id where b.chi_nhanh_id = $1 and b.thang = $2`,
          [x.cn, thang],
        )
      ).map((r) => [r.nhan_vien_id, r]),
    );
    const tinh = await tamTinh(x.db, x, thang);
    const coChot = (n: { id: string; ten: string }, k: LuongChot) => ({
      ...n,
      ...k,
      id: n.id,
      trang_thai: k.da_tra >= k.thuc_nhan && k.da_tra > 0 ? 'da_tra' : k.da_tra ? 'tra_mot_phan' : 'da_chot',
    });
    // Người đã chốt lương nhưng nay không còn làm ở chi nhánh.
    const roi = [...chot.values()].filter((r) => !tinh.some((n) => n.id === r.nhan_vien_id));
    return c.json([
      ...tinh.map((n) => {
        const k = chot.get(n.id);
        return k ? coChot(n, k) : { ...n, ...chotSo(n, 0, 0), da_tra: 0, trang_thai: 'tam_tinh' };
      }),
      ...roi.map((r) => coChot({ id: r.nhan_vien_id, ten: r.ten }, r)),
    ]);
  });
  /** Ghi bảng lương từ số tạm tính `r`. Người gọi phải khóa nhân viên trước khi tính, để hai máy không cùng trừ một khoản ứng. */
  const chotMot = async (t: Tx, x: NguCanh, r: TamTinh, b: { thang: string; thuong: number; phat: number }) => {
    const s = chotSo(r, b.thuong, b.phat);
    if (s.thuc_nhan < 0) throw vuong(`Phạt và giảm trừ của ${r.ten} lớn hơn lương ${tien(-s.thuc_nhan)}. Hãy sửa lại trước khi chốt`);
    const o = {
      chi_nhanh_id: x.cn,
      nhan_vien_id: r.id,
      thang: b.thang,
      cong: r.cong,
      gio: r.gio,
      loai_luong: r.loai_luong,
      muc_luong: r.muc_luong,
      luong_chinh: r.luong_chinh,
      lam_them: r.lam_them,
      doanh_thu: r.doanh_thu,
      hoa_hong: r.hoa_hong,
      phu_cap: r.phu_cap,
      thuong_muc: r.thuong_muc,
      giam_tru: r.giam_tru,
      chi_tiet: JSON.stringify(r.chi_tiet),
      cach_them: r.cach_them && JSON.stringify(r.cach_them),
      ...s,
    };
    const k = Object.keys(o);
    const [m] = await t.q(
      `insert into bang_luong (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) on conflict (chi_nhanh_id, nhan_vien_id, thang) do nothing returning id`,
      Object.values(o),
    );
    if (!m) throw vuong(`Lương tháng này của ${r.ten} đã chốt rồi`);
    await nhatKy(t, x, 'luong', `Chốt lương ${tenMa(r)} tháng ${thangVN(b.thang)}: ${tien(s.thuc_nhan)}`);
    return { thuc_nhan: s.thuc_nhan };
  };
  app.post('/api/nhan-vien/:id/chot-luong', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(c, z.object({ thang: zThang, thuong: zTien.default(0), phat: zTien.default(0) }));
    return c.json(
      await motLan(x, async (t) => {
        const n = await canNguoi(t, x, zId.parse(c.req.param('id')));
        await t.q('select 1 from nhan_vien where id = $1 for update', [n.id]);
        const [r] = await tamTinh(t, x, b.thang, n.id);
        if (!r) throw vuong(`${n.ten} đã nghỉ và tháng này không có công, tiền ứng hay hoa hồng để chốt`);
        return chotMot(t, x, r, b);
      }),
    );
  });
  app.post('/api/nhan-vien/chot-het', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(c, z.object({ thang: zThang }));
    return c.json(
      await motLan(x, async (t) => {
        await t.q(
          'select 1 from nhan_vien where id in (select nhan_vien_id from nhan_vien_chi_nhanh where chi_nhanh_id = $1) order by id for update',
          [x.cn],
        );
        const roi = new Set(
          (await t.q<{ id: string }>('select nhan_vien_id as id from bang_luong where chi_nhanh_id = $1 and thang = $2', [x.cn, b.thang])).map(
            (k) => k.id,
          ),
        );
        const ds = (await tamTinh(t, x, b.thang)).filter((n) => !roi.has(n.id));
        // Một người bị trừ quá lương không được làm hỏng việc chốt của những người khác.
        const bo_qua: { ma: string; ten: string; ly_do: string }[] = [];
        for (const n of ds) {
          const ly_do = n.gop < 0 ? `Giảm trừ lớn hơn lương ${tien(-n.gop)}` : n.xem_lai;
          if (ly_do) bo_qua.push({ ma: n.ma, ten: n.ten, ly_do });
          else await chotMot(t, x, n, { thang: b.thang, thuong: 0, phat: 0 });
        }
        return { chot: ds.length - bo_qua.length, bo_qua };
      }),
    );
  });
  const khoaLuong = async (t: Tx, x: NguCanh, id: string, thang: string) => {
    const [k] = await t.q<Omit<LuongChot, 'da_tra'>>(
      'select b.*, n.ten, n.ma from bang_luong b join nhan_vien n on n.id = b.nhan_vien_id where b.chi_nhanh_id = $1 and b.nhan_vien_id = $2 and b.thang = $3 for update of b',
      [x.cn, id, thang],
    );
    if (!k) throw vuong('Lương tháng này chưa chốt');
    const [s] = await t.q<{ da_tra: number }>(`select ${LUONG_DA_TRA} as da_tra from bang_luong b where b.id = $1`, [k.id]);
    return { ...k, da_tra: s!.da_tra };
  };
  app.post('/api/nhan-vien/:id/bo-chot', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(c, z.object({ thang: zThang }));
    await motLan(x, async (t) => {
      const k = await khoaLuong(t, x, zId.parse(c.req.param('id')), b.thang);
      if (k.da_tra) throw vuong(`Lương tháng này của ${k.ten} đã trả ${tien(k.da_tra)}. Hủy phiếu chi lương trước`);
      await t.q('delete from bang_luong where id = $1', [k.id]);
      await nhatKy(t, x, 'luong', `Bỏ chốt lương ${tenMa(k)} tháng ${thangVN(b.thang)}`);
    });
    return c.json({ ok: true });
  });
  /** Trả một lần hoặc nhiều lần; mỗi lần sinh một phiếu chi. */
  app.post('/api/nhan-vien/:id/tra-luong', async (c) => {
    const x = c.get('ctx');
    can(x, 'luong.xem');
    const b = await body(
      c,
      z.object({
        thang: zThang,
        phuong_thuc: zPt,
        tai_khoan_id: zId.nullish(),
        so_tien: zTien.min(1, 'Chưa nhập số tiền').optional(),
        khoa_lap: zId.optional(),
        cho_quy_am: z.boolean().default(false),
      }),
    );
    if (b.khoa_lap) x.khoaLenh = { khoa: b.khoa_lap, duong: `POST ${c.req.path}`, than: b };
    return c.json(
      await motLan(x, async (t) => {
        const k = await khoaLuong(t, x, zId.parse(c.req.param('id')), b.thang);
        if (b.khoa_lap) {
          const cu = await quyDaGhi(t, x, b.khoa_lap);
          if (cu) return cu;
        }
        const con = k.thuc_nhan - k.da_tra;
        if (con <= 0) throw vuong(k.da_tra ? `Lương tháng này của ${k.ten} đã trả rồi` : 'Không còn tiền lương phải trả');
        const so = b.so_tien ?? con;
        if (so > con) throw vuong(`Chỉ còn phải trả ${tien(con)}`);
        const p = await ghiQuy(t, {
          khoaLap: b.khoa_lap,
          chiNhanh: x.cn,
          chieu: 'chi',
          soTien: so,
          loai: 'luong',
          phuongThuc: b.phuong_thuc,
          taiKhoan: b.tai_khoan_id,
          dienGiai: `Trả lương ${k.ten} tháng ${thangVN(b.thang)}`,
          nguoi: k.ten,
          nhanVien: k.nhan_vien_id,
          hachToan: true,
          bangLuong: k.id,
          nguoiTao: x.nd.id,
          choQuyAm: b.cho_quy_am,
        });
        await nhatKy(t, x, 'luong', `Trả lương ${tenMa(k)} ${tien(so)}, phiếu ${p.ma}`);
        return p;
      }),
    );
  });
}
