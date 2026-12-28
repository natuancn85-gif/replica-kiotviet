import type { Context, Hono } from 'hono';
import { z } from 'zod';
import type { KhachDaMua } from '../../shared/kieu.ts';
import { CHI_PHI_DV } from '../dich-vu.ts';
import { xemDu } from '../ho-so.ts';
import { Loi } from '../loi.ts';
import { type Bien, can, type NguCanh } from '../ngu-canh.ts';
import { CACH_CHIA, chiaKhach, noLauNhat, type OChiaKhach, xepKhach } from '../phan-tich-khach.ts';
import { xemKhach } from '../xem-khach.ts';
import { docKy, Loc, locNgay, sapXep, trang } from './chung.ts';

const VN = `at time zone 'Asia/Ho_Chi_Minh'`;
const NAY = `(now() ${VN})::date`;

interface SoBan {
  doanh_thu: number;
  gia_von: number;
  tien_tra: number;
  so_hoa_don: number;
}
type Chieu = 'ngay' | 'thu' | 'gio' | 'kenh' | 'nguoi';
/** Một dòng số bán; chỉ ô trùng tên với chieu là có giá trị. */
interface DongGop extends SoBan {
  chieu: Chieu | 'nay';
  ngay: string | null;
  thu: number | null;
  gio: number | null;
  kenh: string | null;
  nguoi: string | null;
}
interface MuaTrongKy {
  mua: number;
  lan: number;
  cuoi: Date;
  cach_ngay: number;
}
interface KhachMua extends MuaTrongKy, OChiaKhach {
  le: false;
  id: string;
  ma: string;
  ten: string;
  sdt: string;
  no: number;
  dau: Date;
}
/** Mọi khách lẻ gộp thành một dòng, không có hồ sơ. */
interface KhachLe extends MuaTrongKy {
  le: true;
}

/** Số mua trong kỳ của từng khách, chỉ kể phiếu tới nay còn hiệu lực. Mọi khách lẻ gộp một dòng. Viết tiếp điều kiện rồi đóng ngoặc. */
const MUA_TRONG_KY = `d as (select c.doi_tac_id, sum(case c.loai when 'HD' then c.tong else -c.tong end)::bigint as mua, count(*) filter (where c.loai = 'HD')::int as lan,
    max(c.thoi_gian) filter (where c.loai = 'HD') as cuoi from chung_tu c`;
/** Khách có mua trong kỳ, kèm chỗ của từng người ở mỗi cách chia, và dòng gộp của khách lẻ. `l` giữ lại để hỏi tiếp trong cùng kỳ. */
async function khachMua(x: NguCanh, c: Context<Bien>) {
  const l = new Loc().them(`c.chi_nhanh_id = ? and c.loai in ('HD','TH') and c.trang_thai = 'hoan_thanh'`, x.cn);
  locNgay(l, c, 'c.thoi_gian');
  const r = await x.db.q<KhachMua | KhachLe>(
    `with ${MUA_TRONG_KY} ${l.sql} group by 1)
      select k.id, k.ma, k.ten, k.sdt, k.no, d.mua, d.lan, d.cuoi, ${NAY} - (d.cuoi ${VN})::date as cach_ngay, (select min(z.thoi_gian) from chung_tu z where z.doi_tac_id = k.id and z.loai = 'HD' and z.trang_thai = 'hoan_thanh') as dau, d.doi_tac_id is null as le,
          extract(year from age(${NAY}, k.ngay_sinh))::int as tuoi, k.gioi_tinh, k.khu_vuc
        from d left join doi_tac k on k.id = d.doi_tac_id where d.lan > 0 order by k.ma`,
    l.ts,
  );
  const tu = c.req.query('tu');
  const lanDau = (k: KhachMua) => new Date(new Date(k.dau).getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  return { l, khach: xepKhach(r.filter((k) => !k.le)).map((k) => ({ ...k, moi: !!tu && lanDau(k) >= tu })), le: r.find((k) => k.le) };
}

/** Số dòng của từng loại. */
const demLoai = (ds: { loai: string }[]) => {
  const kq: Record<string, number> = {};
  for (const { loai } of ds) kq[loai] = (kq[loai] ?? 0) + 1;
  return kq;
};

export function routePhanTich(app: Hono<Bien>) {
  app.use('/api/phan-tich/*', async (c, next) => {
    can(c.get('ctx'), 'bao_cao.xem');
    can(c.get('ctx'), 'gia_von.xem', 'Bạn không có quyền xem giá vốn, lợi nhuận');
    await next();
  });

  app.get('/api/phan-tich/kinh-doanh', async (c) => {
    const x = c.get('ctx');
    const [tu, den] = [z.iso.date().parse(c.req.query('tu')), z.iso.date().parse(c.req.query('den'))];
    // Hóa đơn đã hủy trước lúc kỳ khép lại thì không đếm nữa.
    const cotDen = (het: string) =>
      `coalesce(sum(v.doanh_thu),0)::bigint as doanh_thu, coalesce(round(sum(v.gia_von)),0)::bigint as gia_von, coalesce(-sum(v.doanh_thu) filter (where v.loai = 'TH'),0)::bigint as tien_tra, count(distinct v.chung_tu_id) filter (where v.loai = 'HD' and (v.huy_luc is null or v.huy_luc >= ${het}))::int as so_hoa_don`;
    const l = new Loc().them('v.chi_nhanh_id = ?', x.cn);
    locNgay(l, c, 'v.luc');
    const COT = cotDen(`($${l.ts.length}::date + 1)::timestamp ${VN}`);
    const truoc = x.db.q(
      `select ${cotDen(`($2::date)::timestamp ${VN}`)} from v_ban_hang v where v.chi_nhanh_id = $1 and v.luc >= ($2::date - ($3::date - $2::date + 1))::timestamp ${VN} and v.luc < ($2::date)::timestamp ${VN}`,
      [x.cn, tu, den],
    );
    // Gộp về từng hóa đơn một lần rồi mới chia theo ngày, thứ, giờ, kênh, người bán: sổ ba năm chỉ phải đọc một lượt.
    const gop = x.db.q<DongGop>(
      `with v as materialized (
         select v.chung_tu_id, v.loai, v.nguoi_ban_id, coalesce(nullif(v.kenh, ''), 'Chưa ghi kênh') as kenh, to_char(v.luc ${VN}, 'YYYY-MM-DD') as ngay, extract(dow from v.luc ${VN})::int as thu,
                extract(hour from v.luc ${VN})::int as gio, sum(v.doanh_thu) as doanh_thu, sum(v.gia_von) as gia_von, v.huy_luc
           from v_ban_hang v ${l.sql} group by 1, 2, 3, 4, 5, 6, 7, v.huy_luc)
       select case grouping(v.ngay, v.thu, v.gio, v.kenh, v.nguoi_ban_id) when 31 then 'nay' when 15 then 'ngay' when 23 then 'thu' when 27 then 'gio' when 29 then 'kenh' else 'nguoi' end as chieu,
              v.ngay, v.thu, v.gio, v.kenh, (select u.ten from nguoi_dung u where u.id = v.nguoi_ban_id) as nguoi, ${COT}
         from v group by grouping sets ((), (v.ngay), (v.thu), (v.gio), (v.kenh), (v.nguoi_ban_id))`,
      l.ts,
    );
    const nhomHang = x.db.q(
      `select n.id, coalesce(n.ten, 'Chưa có nhóm') as ten, ${COT} from v_ban_hang v left join hang_hoa h on h.id = v.hang_hoa_id left join nhom_hang n on n.id = h.nhom_id ${l.sql} group by n.id order by doanh_thu desc limit 10`,
      l.ts,
    );
    // Chi phí theo loại phiếu quỹ có hạch toán. Phiếu hủy trừ vào đúng khoản của phiếu gốc, để tổng bằng dòng chi phí ở báo cáo Kết quả kinh doanh.
    // Phiếu mua dịch vụ tính theo số cần thanh toán, gộp chung dòng với phiếu chi cùng loại.
    const p = new Loc().them('u.chi_nhanh_id = ?', x.cn);
    locNgay(p, c, 'u.luc');
    const chiPhi = await x.db.q<{ ten: string; khoa: string; so_tien: number }>(
      `select u.ten, u.khoa, sum(u.tien)::bigint as so_tien from (
         select p.chi_nhanh_id, p.thoi_gian as luc, case p.chieu when 'chi' then p.so_tien else -p.so_tien end as tien, case p.loai when 'khac' then coalesce(l.ten, g.dien_giai, p.dien_giai) else p.loai end as ten, case when p.loai <> 'khac' then p.loai when l.id is null then 'khac' else 'tu:' || l.id end as khoa
           from phieu_quy p left join phieu_quy g on g.id = p.dao_cua_id left join loai_thu_chi l on l.id = p.loai_thu_chi_id where p.hach_toan and ((p.chieu = 'chi') = (p.dao_cua_id is null))
         union all select v.chi_nhanh_id, v.luc, v.tien, v.ten, 'tu:' || v.loai_id from ${CHI_PHI_DV} v) u ${p.sql}
       group by 1, 2 having sum(u.tien) <> 0 order by 3 desc`,
      p.ts,
    );
    // Mười hai khoản lớn nhất, còn lại gộp một dòng. Khoản âm là phiếu của kỳ trước bị hủy trong kỳ này.
    const conLai = chiPhi.slice(12).reduce((a, k) => a + k.so_tien, 0);
    const g = await gop;
    const lay = (chieu: Chieu, gioiHan?: number) => {
      const ds = g.flatMap((r) => {
        const ten = r[chieu];
        if (r.chieu !== chieu || ten === null) return [];
        return [{ ten, doanh_thu: r.doanh_thu, gia_von: r.gia_von, tien_tra: r.tien_tra, so_hoa_don: r.so_hoa_don }];
      });
      return gioiHan ? ds.sort((p, q) => q.doanh_thu - p.doanh_thu).slice(0, gioiHan) : ds.sort((p, q) => (p.ten < q.ten ? -1 : 1));
    };
    const { doanh_thu, gia_von, tien_tra, so_hoa_don } = g.find((r) => r.chieu === 'nay')!;
    return c.json({
      nay: { doanh_thu, gia_von, tien_tra, so_hoa_don },
      truoc: (await truoc)[0],
      theo_ngay: lay('ngay'),
      theo_thu: lay('thu'),
      theo_gio: lay('gio'),
      kenh: lay('kenh', 20),
      nhom: await nhomHang,
      nhan_vien: lay('nguoi', 10),
      chi_phi: [...chiPhi.slice(0, 12), ...(conLai ? [{ ten: 'Các khoản nhỏ khác', khoa: '', so_tien: conLai }] : [])],
    });
  });

  app.get('/api/phan-tich/hang-hoa', async (c) => {
    const x = c.get('ctx');
    // Tốc độ bán lấy 30 ngày gần nhất; ngày bán cuối lấy từ thẻ kho để tính cả hàng nằm trong combo.
    const r = await x.db.q<{
      id: string;
      ma: string;
      ten: string;
      don_vi: string;
      ton: string;
      gia_tri: string;
      ban30: string;
      ban_cuoi: Date | null;
      con_ngay: number | null;
      nam_yen: number;
    }>(
      `with b as (select k.hang_hoa_id, greatest(-sum(k.so_luong) filter (where k.thoi_gian >= now() - interval '30 days'), 0) as ban30, max(k.thoi_gian) filter (where k.loai = 'ban') as ban_cuoi
          from the_kho k left join chung_tu c on c.id = k.chung_tu_id where k.chi_nhanh_id = $1 and (k.loai in ('ban','tra_hang') or (k.loai = 'huy' and c.loai in ('HD','TH'))) group by 1)
      select h.id, h.ma, h.ten, d.ten as don_vi, k.so_luong as ton, k.gia_tri, coalesce(b.ban30, 0) as ban30, b.ban_cuoi,
          case when coalesce(b.ban30, 0) > 0 then floor(k.so_luong * 30 / b.ban30)::int end as con_ngay, ${NAY} - (coalesce(b.ban_cuoi, h.tao_luc) ${VN})::date as nam_yen
        from ton_kho k join hang_hoa h on h.id = k.hang_hoa_id and h.hoat_dong join don_vi_tinh d on d.hang_hoa_id = h.id and d.la_goc left join b on b.hang_hoa_id = h.id where k.chi_nhanh_id = $1`,
      [x.cn],
    );
    const l = new Loc().them('v.chi_nhanh_id = ? and v.hang_hoa_id is not null', x.cn);
    locNgay(l, c, 'v.luc');
    const ban = await x.db.q<{ id: string; ma: string; ten: string; so_luong: number; doanh_thu: number; lai: number }>(
      `select h.id, h.ma, h.ten, sum(v.so_luong)::float8 as so_luong, sum(v.doanh_thu)::bigint as doanh_thu, (sum(v.doanh_thu) - round(sum(v.gia_von)))::bigint as lai from v_ban_hang v join hang_hoa h on h.id = v.hang_hoa_id ${l.sql} group by h.id having sum(v.so_luong) > 0 order by doanh_thu desc`,
      l.ts,
    );
    // Bốn nhóm: so với mức trung vị của số lượng bán và lãi gộp.
    const giua = (ds: number[]) => (ds.length ? ds.sort((a, b) => a - b)[Math.floor(ds.length / 2)]! : 0);
    const [sl, lai] = [giua(ban.map((b) => b.so_luong)), giua(ban.map((b) => b.lai))];
    const co = r.filter((h) => Number(h.ton) > 0);
    const phanLoai = ban.map((b) => ({
      ...b,
      loai: b.so_luong >= sl ? (b.lai >= lai ? 'ngoi_sao' : 'ban_chay') : b.lai >= lai ? 'tiem_nang' : 'can_xem',
    }));
    const sapHet = r.filter((h) => h.con_ngay !== null && h.con_ngay <= 30).sort((a, b) => a.con_ngay! - b.con_ngay!);
    const namYen = co.filter((h) => h.nam_yen >= 30).sort((a, b) => b.nam_yen - a.nam_yen || Number(b.gia_tri) - Number(a.gia_tri));
    const tonNhieu = co.filter((h) => h.con_ngay !== null && h.con_ngay > 90).sort((a, b) => b.con_ngay! - a.con_ngay!);
    const gui = (ds: typeof r) => ds.slice(0, 200).map((h) => ({ ...h, gia_tri: Math.round(Number(h.gia_tri)) }));
    return c.json({
      so_mat_hang: co.length,
      tong_ton: co.reduce((a, h) => a + Number(h.ton), 0),
      // Cộng xong mới làm tròn, cho bằng đúng dòng tổng của danh sách hàng hóa mà số này bấm sang.
      gia_tri: Math.round(co.reduce((a, h) => a + Number(h.gia_tri), 0)),
      // Danh sách gửi đi có hạn, nên số đếm phải gửi riêng.
      so: { sap_het: sapHet.length, nam_yen: namYen.length, ton_nhieu: tonNhieu.length, phan_loai: phanLoai.length, ...demLoai(phanLoai) },
      sap_het: gui(sapHet),
      nam_yen: gui(namYen),
      ton_nhieu: gui(tonNhieu),
      phan_loai: phanLoai.slice(0, 1000),
    });
  });

  app.get('/api/phan-tich/khach-hang', async (c) => {
    const x = c.get('ctx');
    const { khach, le } = await khachMua(x, c);
    const moi = khach.filter((k) => k.moi);
    const cong = (ds: MuaTrongKy[]) => ds.reduce((a, k) => a + k.mua, 0);
    const hang = khach.map((k) => k.mua).sort((a, b) => b - a);
    const cao = hang[Math.floor(hang.length / 5)] ?? 0; // 20% khách mua nhiều nhất
    // Lần mua gần nhất, số lần mua, số tiền: năm nhóm, xét từ trên xuống.
    const phan = (k: MuaTrongKy) =>
      k.cach_ngay > 90
        ? 'sap_mat'
        : k.cach_ngay > 45 && k.lan > 1
          ? 'can_goi'
          : k.lan >= 5 && k.mua >= cao
            ? 'trung_thanh'
            : k.lan >= 2
              ? 'than_thiet'
              : 'tiem_nang';
    // Tuổi nợ: khoản nợ hiện tại coi là của những hóa đơn mua sau cùng.
    const no = await x.db.q<{ id: string; ma: string; ten: string; no: number; tuoi: number }>(
      `with s as (select d.id, d.ma, d.ten, d.no, n.thoi_gian, n.so_tien, sum(n.so_tien) over (partition by d.id order by n.stt desc) - n.so_tien as truoc from doi_tac d join so_no n on n.doi_tac_id = d.id and n.so_tien > 0 where d.loai = 'khach' and d.chi_nhanh_id = $1 and d.no > 0)
      select id, ma, ten, no, max(${NAY} - (thoi_gian ${VN})::date) as tuoi from s where truoc < no group by 1, 2, 3, 4 order by no desc`,
      [x.cn],
    );
    const moc: [string, number, number][] = [
      ['0 đến 30 ngày', 0, 30],
      ['31 đến 90 ngày', 31, 90],
      ['91 đến 120 ngày', 91, 120],
      ['Trên 120 ngày', 121, 1e9],
    ];
    // Tuổi, giới tính, nơi ở của từng người chỉ dùng để đếm, không gửi kèm danh sách.
    const phanLoai = khach
      .map(({ tuoi: _t, gioi_tinh: _g, khu_vuc: _k, thuoc: _o, moi: _m, ...k }) => ({ ...k, loai: phan(k) }))
      .sort((a, b) => b.mua - a.mua);
    return c.json({
      so: { khach: phanLoai.length, ...demLoai(phanLoai) },
      moi: { so: moi.length, tien: cong(moi) },
      cu: { so: khach.length - moi.length, tien: cong(khach) - cong(moi) },
      le: { so: le?.lan ?? 0, tien: le?.mua ?? 0 },
      quay_lai: khach.length ? Math.round((khach.filter((k) => k.lan > 1).length / khach.length) * 100) : 0,
      ...chiaKhach(khach),
      no_lau: await noLauNhat(x),
      khach: await xemKhach(x, phanLoai.slice(0, 1000), (k) => k.id),
      no: {
        tong: no.reduce((a, n) => a + n.no, 0),
        so: no.length,
        tuoi: moc.map(([ten, a, b]) => ({
          ten,
          tu: a,
          den: b < 1e9 ? b : null,
          so: no.filter((n) => n.tuoi >= a && n.tuoi <= b).length,
          tien: no.filter((n) => n.tuoi >= a && n.tuoi <= b).reduce((s, n) => s + n.no, 0),
        })),
        khach: no.slice(0, 200),
      },
    });
  });

  /** Khách đứng sau một con số của trang Phân tích: khách mới, khách cũ, khách mua lại, hoặc một dòng chia theo tuổi, giới tính, tỉnh thành (`ten`). */
  app.get('/api/phan-tich/khach-da-mua', async (c) => {
    const x = c.get('ctx');
    docKy(c);
    const nhom = z.enum(['moi', 'cu', 'quay_lai', ...CACH_CHIA]).parse(c.req.query('nhom'));
    const chia = CACH_CHIA.find((k) => k === nhom);
    // Đứng trong danh sách của một độ tuổi, một giới tính là lộ thông tin đó của từng người.
    if (chia && !xemDu(x, 'khach')) throw new Loi(403, 'Bạn không có quyền xem thông tin cá nhân của khách');
    const { l, khach } = await khachMua(x, c);
    const ten = c.req.query('ten') ?? '';
    const ds = khach.filter((k) => (chia ? k.thuoc[chia] === ten : nhom === 'quay_lai' ? k.lan > 1 : k.moi === (nhom === 'moi')));
    l.them(
      'c.doi_tac_id = any(?::uuid[])',
      ds.map((k) => k.id),
    );
    const dong = await x.db.q<KhachDaMua>(
      `with ${MUA_TRONG_KY} ${l.sql} group by 1) select k.id, k.ma, k.ten, d.lan, d.mua, d.cuoi from d join doi_tac k on k.id = d.doi_tac_id
        ${sapXep(c, { ten: 'k.ten_tim', lan: 'd.lan', mua: 'd.mua', cuoi: 'd.cuoi' }, 'd.mua desc, k.ten_tim, k.id')} ${trang(c)}`,
      l.ts,
    );
    const cong = (o: 'lan' | 'mua') => ds.reduce((a, k) => a + k[o], 0);
    return c.json({ dong, tong_so: ds.length, tong: { so: ds.length, lan: cong('lan'), mua: cong('mua') } });
  });
}
