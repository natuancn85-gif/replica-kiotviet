// Số điện thoại khách: ai được thấy đủ, và mỗi ngày thấy đủ được bao nhiêu khách.
import type { NoiNhan, XuatHd } from '../shared/kieu.ts';
import { suKien } from './an-ninh.ts';
import { cheSdt, co, type NguCanh } from './ngu-canh.ts';

/** Người không có quyền xuất dữ liệu xem đủ số của chừng này khách mỗi ngày. Quá mức thì số bị che và chủ được báo. */
export const KHACH_MOI_NGAY = 300;
/** Che số không cần biết quyền, dùng cho danh sách lướt qua nhiều khách. */
export const giauSdt = (x: NguCanh, sdt: string | null) => cheSdt({ ...x, nd: { ...x.nd, quyen: new Set() } }, sdt);
interface CoSdt {
  sdt: string | null;
  sdt2?: string;
  xuat_hd?: XuatHd;
  dia_chi_khac?: NoiNhan[];
}
/** Che mọi số điện thoại nằm trong hồ sơ, kể cả số ghi ở nơi nhận hàng và thông tin xuất hóa đơn. */
function che<T extends CoSdt>(x: NguCanh, d: T): T {
  const an = <S extends string | null>(s: S) => giauSdt(x, s) as S;
  return {
    ...d,
    sdt: an(d.sdt),
    ...(d.sdt2 === undefined ? {} : { sdt2: an(d.sdt2) }),
    ...(d.xuat_hd?.sdt ? { xuat_hd: { ...d.xuat_hd, sdt: an(d.xuat_hd.sdt) } } : {}),
    ...(d.dia_chi_khac ? { dia_chi_khac: d.dia_chi_khac.map((n) => ({ ...n, sdt: an(n.sdt) })) } : {}),
  };
}
const coSo = (d: CoSdt) => !!(d.sdt || d.sdt2 || d.xuat_hd?.sdt || d.dia_chi_khac?.some((n) => n.sdt));

export async function xemKhach<T extends CoSdt>(x: NguCanh, ds: T[], id: (d: T) => string | null): Promise<T[]> {
  if (co(x, 'du_lieu.xuat')) return ds;
  if (!co(x, 'khach.sua')) return ds.map((d) => che(x, d));
  const hoi = [...new Set(ds.filter(coSo).map(id))].filter((i) => i !== null);
  if (!hoi.length) return ds;
  const an = await x.db.tx(async (t) => {
    // Khóa theo người, để gửi nhiều trang cùng lúc cũng không vượt được mức.
    await t.q('select pg_advisory_xact_lock(hashtextextended($1, 2))', [x.nd.id]);
    const [g] = await t.q<{ ngay: string; n: number }>(
      `select h.ngay::text, (select count(*)::int from khach_da_xem k where k.nguoi_dung_id = $1 and k.ngay = h.ngay) as n from (select (now() at time zone 'Asia/Ho_Chi_Minh')::date as ngay) h`,
      [x.nd.id],
    );
    const { ngay, n } = g!;
    if (!n) await t.q('delete from khach_da_xem where nguoi_dung_id = $1 and ngay < $2', [x.nd.id, ngay]);
    const da = new Set(
      (
        await t.q<{ id: string }>(
          'select doi_tac_id as id from khach_da_xem where nguoi_dung_id = $1 and ngay = $2 and doi_tac_id = any($3::uuid[])',
          [x.nd.id, ngay, hoi],
        )
      ).map((r) => r.id),
    );
    const moi = hoi.filter((i) => !da.has(i));
    const duoc = moi.slice(0, Math.max(0, KHACH_MOI_NGAY - n));
    if (duoc.length)
      await t.q('insert into khach_da_xem (nguoi_dung_id, ngay, doi_tac_id) select $1, $2, i from unnest($3::uuid[]) i', [x.nd.id, ngay, duoc]);
    if (duoc.length && n + duoc.length >= KHACH_MOI_NGAY)
      await suKien(
        t,
        'xem_nhieu_khach',
        `${x.nd.ten} đã xem số điện thoại của ${KHACH_MOI_NGAY} khách trong hôm nay. Từ giờ đến hết ngày, số của khách khác bị che`,
        {
          nguoi: x.nd.id,
          nang: true,
        },
      );
    return new Set(moi.slice(duoc.length));
  });
  return an.size ? ds.map((d) => (an.has(id(d) ?? '') ? che(x, d) : d)) : ds;
}
