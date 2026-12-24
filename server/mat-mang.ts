// Soát hóa đơn bán lúc mất mạng khi nó được gửi lên. Hàng đã giao cho khách nên app nới luật, nhưng chỉ nới đúng phần mà mất mạng gây ra:
// giá, tồn, nợ phải là số có thật quanh lúc bán. Khác nữa thì người có quyền duyệt mới gửi được.
import { docThapPhan, noHanMuc } from '../shared/tinh.ts';
import { suKien } from './an-ninh.ts';
import type { BangDoiTac, Tx } from './db.ts';
import { khongBanDuoc } from './hang.ts';
import { Loi } from './loi.ts';
import { co, type NguCanh, tien } from './ngu-canh.ts';
import { DON_THU_HO } from './quay.ts';
import type { BangTon } from './so-cai.ts';

/** Bản lưu trên máy quầy có thể cũ hơn lúc bán từng này, vì máy mất mạng từ trước. */
const BAN_LUU_CU = `interval '3 days'`;

interface DongBan {
  donVi: string;
  hang: string;
  ten: string;
  gia: number;
  giaHienHanh: number;
}
interface HoaDonMatMang {
  id: string;
  luc: string;
  bangGia?: string | null;
  dong: DongBan[];
  khach: BangDoiTac | null;
  conNo: number;
  /** Từng hàng trong kho: cần xuất bao nhiêu, xuất xong còn bao nhiêu. */
  kho: Map<string, { ten: string; can: bigint; con: bigint }>;
  choAm: boolean;
}

/** Gộp hàng đã xuất theo từng món trong kho, gồm cả thành phần của combo. */
export function gopKho(roi: { hang_hoa_id: string; ten_hang: string; sl: bigint }[], bang: BangTon) {
  const kho: HoaDonMatMang['kho'] = new Map();
  for (const p of roi) kho.set(p.hang_hoa_id, { ten: p.ten_hang, can: (kho.get(p.hang_hoa_id)?.can ?? 0n) + p.sl, con: bang.get(p.hang_hoa_id)!.sl });
  return kho;
}

async function dongLechGia(t: Tx, o: HoaDonMatMang) {
  const lech = o.dong.filter((d) => d.gia !== d.giaHienHanh);
  if (!lech.length) return { lech, la: lech };
  const cu = await t.q<{ don_vi_id: string; gia: number }>(
    `select don_vi_id, gia from gia_cu where don_vi_id = any($1::uuid[]) and den >= $2::timestamptz - ${BAN_LUU_CU} and (bang_gia_id is null or bang_gia_id = $3)
     union select id, gia_ban from don_vi_tinh where id = any($1::uuid[])`,
    [lech.map((d) => d.donVi), o.luc, o.bangGia ?? null],
  );
  return { lech, la: lech.filter((d) => !cu.some((g) => g.don_vi_id === d.donVi && g.gia === d.gia)) };
}

/** Hàng ngừng bán từ trước khi máy mất mạng. */
const dongNgung = async (t: Tx, o: HoaDonMatMang) =>
  new Set(
    (
      await t.q<{ id: string }>(
        `select d.id from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id where d.id = any($1::uuid[])
          and ((not h.hoat_dong and (h.ngung_luc is null or h.ngung_luc < $2::timestamptz - ${BAN_LUU_CU}))
            or (not d.hoat_dong and (d.ngung_luc is null or d.ngung_luc < $2::timestamptz - ${BAN_LUU_CU})))`,
        [o.dong.map((d) => d.donVi), o.luc],
      )
    ).map((r) => r.id),
  );

/** Mức tồn cao nhất từ lúc máy có thể đã lưu danh mục tới nay. */
async function tonTungCo(t: Tx, cn: string, hang: string, luc: string) {
  const [r] = await t.q<{ n: string }>(
    `select greatest(
       coalesce((select ton_cuoi from the_kho where chi_nhanh_id = $1 and hang_hoa_id = $2 and thoi_gian < $3::timestamptz - ${BAN_LUU_CU} order by stt desc limit 1), 0),
       coalesce((select max(ton_cuoi) from the_kho where chi_nhanh_id = $1 and hang_hoa_id = $2 and thoi_gian >= $3::timestamptz - ${BAN_LUU_CU}), 0)) as n`,
    [cn, hang, luc],
  );
  return docThapPhan(r!.n, 3);
}

/**
 * Nợ của khách trước hóa đơn này, tính theo hạn mức (bỏ tiền đang nhờ bên giao thu). `nay`: ngay lúc gửi lên. `tung_co`: mức thấp nhất mà máy quầy
 * có thể đã thấy, cộng các hóa đơn mất mạng khác của khách, để không chia nhỏ mà vượt hạn mức. Mỗi thời điểm chỉ bỏ phần thu hộ của các đơn
 * đã ghi nợ tới lúc đó: đơn thu hộ mới lập không được che khoản khách tự nợ từ trước.
 */
async function noTheoHanMuc(t: Tx, khach: BangDoiTac, o: HoaDonMatMang) {
  const [r] = await t.q<{ cho: number; tung_co: number; rieng: number }>(
    `with g as materialized (${DON_THU_HO}),
     n as (select s.stt, s.thoi_gian, s.du_cuoi, sum(coalesce(g.cho, 0)) over (order by s.stt) as cho
             from so_no s left join g on g.id = s.chung_tu_id and s.loai = 'ban_hang' where s.doi_tac_id = $1 and s.chung_tu_id is distinct from $3),
     m as (select stt, thoi_gian, greatest(du_cuoi - cho, least(du_cuoi, 0)) as no from n)
     select coalesce((select sum(cho) from g where id <> $3), 0)::bigint as cho,
       (least(coalesce((select no from m where thoi_gian < $2::timestamptz - ${BAN_LUU_CU} order by stt desc limit 1), 0),
              (select min(no) from m where thoi_gian >= $2::timestamptz - ${BAN_LUU_CU}))
        + coalesce((select sum(c.tong - c.da_tra - coalesce(g.cho, 0)) from chung_tu c left join g on g.id = c.id
                     where c.doi_tac_id = $1 and c.id <> $3 and c.loai = 'HD' and c.mat_mang_luc is not null and c.trang_thai <> 'huy' and c.thoi_gian >= $2::timestamptz - ${BAN_LUU_CU}), 0))::bigint as tung_co,
       coalesce((select cho from g where id = $3), 0)::bigint as rieng`,
    [khach.id, o.luc, o.id],
  );
  return { nay: noHanMuc(khach.no, r!.cho), tungCo: r!.tung_co, them: o.conNo - r!.rieng };
}

/** Trả về các điểm cần xem lại. Có điểm mà mất mạng không giải thích được thì cần người duyệt. */
export async function soatMatMang(t: Tx, c: NguCanh, o: HoaDonMatMang): Promise<string[]> {
  const luuY: string[] = [];
  const canDuyet: string[] = [];
  const { lech, la } = await dongLechGia(t, o);
  if (lech.length) luuY.push(`giá khác giá hiện hành ở ${lech.length} dòng`);
  for (const d of la) canDuyet.push(`${d.ten} giá ${tien(d.gia)}, giá của cửa hàng là ${tien(d.giaHienHanh)}`);
  const ngung = await dongNgung(t, o);
  for (const d of o.dong) if (ngung.has(d.donVi)) canDuyet.push(`${d.ten} đã ngừng bán từ trước`);
  const donVi = o.dong.map((d) => d.donVi);
  luuY.push(...(await khongBanDuoc(t, c.cn, donVi)));
  const am = [...o.kho].filter(([, k]) => k.con < 0n);
  if (am.length) luuY.push(`tồn âm: ${am.map(([, k]) => k.ten).join(', ')}`);
  if (!o.choAm) for (const [hang, k] of am) if ((await tonTungCo(t, c.cn, hang, o.luc)) < k.can) canDuyet.push(`${k.ten} bán nhiều hơn số trong kho`);
  const duyetGia = !canDuyet.length || co(c, 'ban.giam_gia');
  const { khach } = o;
  let duyetNo = true;
  const no = khach?.no_toi_da && o.conNo > 0 ? await noTheoHanMuc(t, khach, o) : null;
  if (khach && no && no.them > 0 && no.nay + no.them > khach.no_toi_da) {
    const cau = `khách ${khach.ten} nợ vượt hạn mức ${tien(khach.no_toi_da)}`;
    luuY.push(cau);
    if (no.tungCo + no.them > khach.no_toi_da) {
      canDuyet.push(cau);
      duyetNo = co(c, 'no.dieu_chinh');
    }
  }
  if (!duyetGia || !duyetNo) throw new Loi(403, `Hóa đơn này cần quản lý duyệt: ${canDuyet.join('; ')}`);
  return [...new Set([...luuY, ...canDuyet])];
}

/** Hóa đơn mất mạng đã ghi mà có điểm lạ thì báo ngay cho chủ ở mục An ninh. */
export const baoMatMang = (t: Tx, c: NguCanh, ma: string, luuY: string[]) =>
  suKien(t, 'mat_mang', `${c.nd.ten} gửi hóa đơn ${ma} bán lúc mất mạng. Cần xem lại: ${luuY.join('; ')}`, { nguoi: c.nd.id, nang: true });
