// Đối soát: cộng lại từ chứng từ gốc rồi so với số dư đang giữ. Không sửa gì, chỉ báo chỗ lệch.

import type { CaBan } from '../shared/kieu-noi.ts';
import { suKien } from './an-ninh.ts';
import { CA_LECH, COT_CA } from './ca.ts';
import type { Db, Tx } from './db.ts';

export interface MucDoiSoat {
  ma: string;
  ten: string;
  so_sach: number;
  chung_tu: number;
  /** Số chỗ lệch. `lech` chỉ giữ 100 chỗ lệch nhiều nhất. */
  so_lech: number;
  lech: { ten: string; so_sach: string; chung_tu: string }[];
}
interface CauHoi {
  ma: string;
  ten: string;
  /**
   * Trả về mỗi dòng: ten, so_sach, chung_tu. $1 là chi nhánh, trống là mọi chi nhánh.
   * Phần cộng sổ bên trong cũng phải lọc chi nhánh, nếu không thì xem một chi nhánh mà máy phải đọc sổ của mọi chi nhánh.
   */
  sql: string;
  soLuong?: boolean;
}
const CN = (c: string) => `($1::uuid is null or ${c} = $1)`;
const CO_DAU = `case p.chieu when 'thu' then p.so_tien else -p.so_tien end`;
const CAU: CauHoi[] = [
  {
    ma: 'ton',
    ten: 'Số lượng tồn với thẻ kho',
    soLuong: true,
    sql: `select h.ma || ' ' || h.ten as ten, k.so_luong as so_sach, coalesce(s.sl, 0) as chung_tu from ton_kho k join hang_hoa h on h.id = k.hang_hoa_id
      left join (select t.chi_nhanh_id, t.hang_hoa_id, sum(t.so_luong) as sl from the_kho t where ${CN('t.chi_nhanh_id')} group by 1, 2) s using (chi_nhanh_id, hang_hoa_id) where ${CN('k.chi_nhanh_id')}`,
  },
  {
    ma: 'gia_tri_ton',
    ten: 'Giá trị tồn với thẻ kho',
    sql: `select h.ma || ' ' || h.ten as ten, k.gia_tri as so_sach, coalesce(s.gt, 0) as chung_tu from ton_kho k join hang_hoa h on h.id = k.hang_hoa_id
      left join (select t.chi_nhanh_id, t.hang_hoa_id, sum(t.gia_tri + t.dieu_chinh) as gt from the_kho t where ${CN('t.chi_nhanh_id')} group by 1, 2) s using (chi_nhanh_id, hang_hoa_id) where ${CN('k.chi_nhanh_id')}`,
  },
  {
    ma: 'lo',
    ten: 'Từng lô, serial với sổ lô',
    soLuong: true,
    sql: `select h.ma || ' ' || l.so_lo as ten, k.so_luong as so_sach, coalesce(s.sl, 0) as chung_tu from ton_lo k join lo_hang l on l.id = k.lo_id join hang_hoa h on h.id = l.hang_hoa_id
      left join (select t.chi_nhanh_id, t.lo_id, sum(t.so_luong) as sl from the_lo t where ${CN('t.chi_nhanh_id')} group by 1, 2) s using (chi_nhanh_id, lo_id) where ${CN('k.chi_nhanh_id')}`,
  },
  {
    ma: 'serial',
    ten: 'Tồn của hàng theo serial với số serial còn trong kho',
    soLuong: true,
    sql: `select h.ma || ' ' || h.ten as ten, k.so_luong as so_sach, coalesce((select sum(t.so_luong) from ton_lo t join lo_hang l on l.id = t.lo_id where l.hang_hoa_id = h.id and t.chi_nhanh_id = k.chi_nhanh_id), 0) as chung_tu
      from ton_kho k join hang_hoa h on h.id = k.hang_hoa_id and h.theo_doi = 'serial' where ${CN('k.chi_nhanh_id')}`,
  },
  ...(
    [
      ['khach', 'Khách nợ với sổ nợ'],
      ['ncc', 'Nợ nhà cung cấp với sổ nợ'],
      ['giao_hang', 'Bên giao hàng với sổ nợ'],
    ] as const
  ).map(([loai, ten]) => ({
    ma: `no_${loai}`,
    ten,
    sql: `select d.ma as ten, d.no as so_sach, coalesce(sum(s.so_tien), 0) as chung_tu from doi_tac d left join so_no s on s.doi_tac_id = d.id where d.loai = '${loai}' and ${CN('d.chi_nhanh_id')} group by d.id`,
  })),
  {
    ma: 'quy_chung_tu',
    ten: 'Tiền ghi trên chứng từ với phiếu thu, chi',
    sql: `select c.ma as ten, case when c.trang_thai = 'huy' then 0 when c.loai in ('HD','TN') then c.da_tra - c.tru_coc else -(c.da_tra + c.chi_phi_khac) end as so_sach, coalesce((select sum(${CO_DAU}) from phieu_quy p where p.chung_tu_id = c.id), 0) as chung_tu
      from chung_tu c where c.loai in ('HD','TH','PN','TN','DV') and c.trang_thai <> 'tam' and ${CN('c.chi_nhanh_id')}`,
  },
  {
    ma: 'quy_no',
    ten: 'Phiếu thu nợ, trả nợ với sổ nợ',
    sql: `select p.ma as ten, p.so_tien as so_sach, coalesce((select abs(sum(n.so_tien)) from so_no n where n.phieu_id = p.id), 0) as chung_tu from phieu_quy p where p.loai in ('thu_no','tra_no') and ${CN('p.chi_nhanh_id')}`,
  },
  {
    ma: 'no_dich_vu',
    ten: 'Phần còn nợ của phiếu mua dịch vụ với sổ nợ',
    sql: `select c.ma as ten, case when c.trang_thai = 'huy' then 0 else c.tong - c.da_tra end as so_sach, coalesce((select sum(n.so_tien) from so_no n where n.chung_tu_id = c.id), 0) as chung_tu
      from chung_tu c where c.loai = 'DV' and ${CN('c.chi_nhanh_id')}`,
  },
  {
    ma: 'tien_sua',
    ten: 'Tiền sửa chữa của phiếu đã trả khách với phiếu thu và phần ghi nợ',
    sql: `select s.ma as ten, case when s.trang_thai = 'da_tra' then s.phi else 0 end as so_sach, coalesce((select p.so_tien from phieu_quy p where p.id = s.phieu_id and not p.da_huy), 0) + coalesce((select sum(n.so_tien) from so_no n where n.sua_chua_id = s.id), 0) as chung_tu
      from sua_chua s where ${CN('s.chi_nhanh_id')}`,
  },
  {
    ma: 'chuyen_quy',
    ten: 'Hai phiếu của mỗi lần chuyển quỹ',
    sql: `select p.ma as ten, p.so_tien as so_sach, coalesce((select t.so_tien from phieu_quy t where t.chuyen_tu_id = p.id and t.da_huy = p.da_huy and t.chi_nhanh_id = p.chi_nhanh_id), 0) as chung_tu
      from phieu_quy p where p.loai = 'chuyen_quy' and p.chieu = 'chi' and p.dao_cua_id is null and ${CN('p.chi_nhanh_id')}`,
  },
  {
    ma: 'ban_voucher',
    ten: 'Phiếu thu bán voucher với các voucher đã bán',
    sql: `select p.ma as ten, p.so_tien as so_sach, coalesce((select sum(v.gia_ban) from voucher v where v.phieu_id = p.id and v.hoat_dong = not p.da_huy), 0) as chung_tu
      from phieu_quy p where p.loai = 'ban_voucher' and p.dao_cua_id is null and ${CN('p.chi_nhanh_id')}`,
  },
  {
    ma: 'lech_ca',
    ten: 'Phiếu ghi tiền thừa, thiếu khi kết ca với số đếm của ca',
    sql: `select p.ma as ten, ${CO_DAU} as so_sach, coalesce((select a.tien_dem - a.tien_phai_co from ca_lam a where a.id = p.ca_lech_id), 0) as chung_tu
      from phieu_quy p where p.loai = 'lech_ca' and p.dao_cua_id is null and not p.da_huy and ${CN('p.chi_nhanh_id')}`,
  },
  {
    ma: 'can_tru',
    ten: 'Cấn trừ nợ: phía khách với phía nhà cung cấp',
    sql: `select s.ma as ten, coalesce(sum(s.so_tien) filter (where d.loai = 'khach'), 0) as so_sach, coalesce(sum(s.so_tien) filter (where d.loai = 'ncc'), 0) as chung_tu
      from so_no s join doi_tac d on d.id = s.doi_tac_id where s.loai = 'can_tru' and ${CN('d.chi_nhanh_id')} group by s.ma`,
  },
  {
    ma: 'coc',
    ten: 'Tiền cọc còn giữ với phiếu cọc',
    sql: `select c.ma as ten, c.coc_con as so_sach, coalesce((select sum(${CO_DAU}) from phieu_quy p where p.chung_tu_id = c.id), 0) - coalesce((select sum(h.tru_coc) from chung_tu h where h.goc_id = c.id and h.trang_thai <> 'huy'), 0) as chung_tu
      from chung_tu c where c.loai = 'DH' and ${CN('c.chi_nhanh_id')}`,
  },
  {
    ma: 'diem',
    ten: 'Điểm của khách với sổ điểm',
    sql: `select d.ma as ten, d.diem as so_sach, coalesce(sum(s.diem), 0) as chung_tu from doi_tac d left join so_diem s on s.doi_tac_id = d.id
      where d.loai = 'khach' and ${CN('d.chi_nhanh_id')} group by d.id`,
  },
  ...(
    [
      ['sl_da_tra', 'Số lượng đã trả ghi trên hóa đơn, phiếu nhập với các phiếu trả', 'so_da_tra', 'so_luong', true],
      ['tien_da_tra', 'Tiền hàng đã trả ghi trên hóa đơn, phiếu nhập với các phiếu trả', 'tien_da_tra', 'thanh_tien', false],
    ] as const
  ).map(([ma, ten, goc, cot, soLuong]) => ({
    ma,
    ten,
    soLuong,
    sql: `select c.ma as ten, sum(g.${goc}) as so_sach, coalesce(r.n, 0) as chung_tu from chung_tu c join chung_tu_dong g on g.chung_tu_id = c.id
      left join (select o.id, sum(y.${cot}) as n from chung_tu o join chung_tu x on x.goc_id = o.id and x.loai in ('TH','TN') and x.trang_thai <> 'huy'
        join chung_tu_dong y on y.chung_tu_id = x.id where ${CN('o.chi_nhanh_id')} group by 1) r on r.id = c.id
      where c.loai in ('HD','PN') and ${CN('c.chi_nhanh_id')} group by c.id, r.n`,
  })),
  {
    ma: 'dong',
    ten: 'Tổng chứng từ với tổng các dòng',
    sql: `select c.ma as ten, c.tong - (case c.loai when 'TH' then -c.phu_phi else c.phu_phi end) as so_sach, coalesce((select sum(d.thanh_tien - d.giam_phan_bo) from chung_tu_dong d where d.chung_tu_id = c.id), 0) as chung_tu
      from chung_tu c where c.loai in ('HD','TH','PN','TN','DH','DN') and ${CN('c.chi_nhanh_id')}`,
  },
];

/** Mỗi mục chỉ đọc sổ một lượt: cộng hai bên và nhặt luôn những dòng lệch. Lệch nhiều nhất đứng trước, giữ 100 dòng. */
export async function doiSoat(t: Tx, chiNhanh: string | null = null): Promise<MucDoiSoat[]> {
  const kq: MucDoiSoat[] = [];
  for (const c of CAU) {
    const [s] = await t.q<{ so_sach: string; chung_tu: string; so_lech: number; lech: MucDoiSoat['lech'] | null }>(
      `select y.so_sach, y.chung_tu, coalesce(cardinality(y.lech), 0) as so_lech,
          (select jsonb_agg(z.v) from (select v from unnest(y.lech) v order by abs((v->>'so_sach')::numeric - (v->>'chung_tu')::numeric) desc, v->>'ten' limit 100) z) as lech
        from (select coalesce(sum(so_sach), 0)::numeric(24,4) as so_sach, coalesce(sum(chung_tu), 0)::numeric(24,4) as chung_tu,
            array_agg(jsonb_build_object('ten', ten, 'so_sach', so_sach::text, 'chung_tu', chung_tu::text)) filter (where so_sach is distinct from chung_tu) as lech
          from (${c.sql}) x) y`,
      [chiNhanh],
    );
    kq.push({ ma: c.ma, ten: c.ten, so_sach: Number(s!.so_sach), chung_tu: Number(s!.chung_tu), so_lech: s!.so_lech, lech: s!.lech ?? [] });
  }
  return kq;
}

/** Két tiền mặt: ca đã kết mà số đếm khác số phải có, kèm phiếu đã ghi tiền thừa, thiếu vào sổ quỹ. */
export const caLech = (t: Tx, chiNhanh: string, tu: string, den: string) =>
  t.q<CaBan>(
    `select ${COT_CA} from ca_lam a where a.chi_nhanh_id = $1 and ${CA_LECH}
      and a.ket_luc >= ($2::date)::timestamp at time zone 'Asia/Ho_Chi_Minh' and a.ket_luc < ($3::date + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh' order by a.ket_luc desc limit 500`,
    [chiNhanh, tu, den],
  );

/** Kiểm chuỗi băm của nhật ký thao tác. Trả về dòng đầu tiên bị sửa hoặc bị xóa.
 *  Đọc trong đúng một câu lệnh: tách ra nhiều câu thì dòng vừa ghi thêm giữa hai câu làm số dòng lệch với đầu chuỗi, thành báo động giả lúc cửa hàng đang bán. */
export async function kiemNhatKy(t: Tx): Promise<{ so_dong: number; sai: number | null }> {
  const [r] = await t.q<{ so_dong: number; sai: number | null }>(
    `select x.so_dong, coalesce(x.sai, case when d.noi is distinct from x.so_dong or c.bam is distinct from nullif(d.bam, '') then coalesce(c.stt, 0) + 1 end) as sai from (
       select count(*)::int as so_dong, min(y.stt) filter (where y.bam is distinct from y.dung or y.noi <> y.thu) as sai from (
         select k.stt, k.noi, k.bam, row_number() over (order by k.noi) as thu, bam_nhat_ky(coalesce(lag(k.bam) over (order by k.noi), ''), k, k.noi) as dung from nhat_ky k where k.noi is not null) y) x
     left join nhat_ky_dau d on true left join lateral (select k.stt, k.bam from nhat_ky k where k.noi is not null order by k.noi desc limit 1) c on true`,
  );
  return { so_dong: r?.so_dong ?? 0, sai: r?.sai ?? null };
}

/** Việc chạy hằng ngày: đối soát mọi chi nhánh, kiểm chuỗi nhật ký; có lệch thì báo chủ cửa hàng. */
export async function doiSoatHangNgay(db: Db) {
  const lech = (await doiSoat(db)).filter((m) => m.so_lech);
  for (const m of lech)
    await suKien(
      db,
      'doi_soat_lech',
      `${m.ten}: lệch ${m.so_lech} chỗ, nhiều nhất là ${m.lech[0]?.ten} (sổ ${m.lech[0]?.so_sach}, chứng từ ${m.lech[0]?.chung_tu})`,
      { nang: true },
    );
  const nk = await kiemNhatKy(db);
  if (nk.sai) await suKien(db, 'nhat_ky_sai', `Nhật ký thao tác bị sửa hoặc xóa từ dòng ${nk.sai}`, { nang: true });
  return { lech: lech.length, nhat_ky_sai: nk.sai };
}

/** Dọn dữ liệu hết hạn. Nhật ký thao tác, chứng từ, sổ không bao giờ bị dọn (luật kế toán: giữ từ 10 năm). */
export async function donDep(db: Db) {
  const xoa = async (sql: string) => (await db.q<{ n: number }>(`with x as (${sql} returning 1) select count(*)::int as n from x`))[0]?.n ?? 0;
  return {
    phien: await xoa('delete from phien where het_han < now()'),
    ma_cu: await xoa(`delete from phien_ma_cu where luc < now() - interval '31 days'`),
    chan_thu: await xoa(`delete from chan_thu where den < now() - interval '1 day'`),
    dat_lai: await xoa(`delete from dat_lai_mk where het_han < now() - interval '1 day'`),
    lenh: await xoa(`delete from lenh_da_ghi where luc < now() - interval '7 days'`),
    may: await xoa(
      `delete from thiet_bi m where dung_luc < now() - interval '180 days' and not exists (select 1 from phien p where p.thiet_bi_id = m.id) and not exists (select 1 from thiet_bi_nguoi k where k.thiet_bi_id = m.id and k.o_may is not null)`,
    ),
    tin_zalo: await xoa(`delete from tin_zalo where luc < now() - interval '1 year'`),
    may_cho: await xoa(`delete from thiet_bi_nguoi where o_may is null and xin_luc < now() - interval '1 day'`),
    su_kien: await xoa(`delete from su_kien where thoi_gian < now() - interval '2 years'`),
  };
}
