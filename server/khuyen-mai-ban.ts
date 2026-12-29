// Khuyến mại và voucher lúc ghi hóa đơn: khách nào được hưởng, quà nào đúng chương trình, voucher nào dùng được, và ghi lại đã áp gì.
import { type DongKM, dungSinhNhat, duocTang, gioVN, type KhuyenMai, kmTheoDong, kmTheoHoaDon, locKm } from '../shared/khuyen-mai.ts';
import { chiaTron, nghin, phanTram, tienDong } from '../shared/tinh.ts';
import type { BangChungTu, BangDoiTac, BangDong, Tx } from './db.ts';
import { CAY_NHOM } from './hang.ts';
import { Loi, sai, vuong } from './loi.ts';
import { can, type NguCanh, tien } from './ngu-canh.ts';

const NAY = `(now() at time zone 'Asia/Ho_Chi_Minh')::date`;
/** Mọi lần một voucher được đưa ra dùng. Hóa đơn lập trước bản 1.5.0 chỉ ghi voucher ở ngay hóa đơn, không có dòng ở bảng riêng. */
export const HD_VOUCHER =
  '(select chung_tu_id, voucher_id from chung_tu_voucher union select id, voucher_id from chung_tu where voucher_id is not null)';
/** Số hóa đơn đã dùng mã `v`. Mã một lần thì hóa đơn dùng nó còn ghi ngay trên mã. */
export const LAN_DUNG = `(select count(*)::int from chung_tu u where u.voucher_id = v.id and u.trang_thai <> 'huy')`;
/** Mã `v` đã hết lượt; mã `v` còn đưa ra dùng được. */
export const VOUCHER_HET_LUOT = `(v.chung_tu_id is not null or (v.so_lan > 1 and v.so_lan <= ${LAN_DUNG}))`;
export const VOUCHER_CON = `v.chung_tu_id is null and (v.so_lan = 0 or v.so_lan > ${LAN_DUNG}) and v.hoat_dong and v.den_ngay >= ${NAY}`;

export interface KmChay extends KhuyenMai {
  bac: NonNullable<KhuyenMai['bac']>;
  sinh_nhat: string;
  so_lan_khach: number;
  nhom_khach: string[];
}
const CAY_K = CAY_NHOM.replace('?', 'k.nhom_id');
const CAY_G = CAY_NHOM.replace('?', 'g');
const COT = `k.id, k.ten, k.pham_vi, k.nhom_id, array${CAY_K} as nhom_ids, k.hang_hoa_id, k.tien_tu, k.sl_tu, k.kieu, k.muc, k.hinh_thuc, k.bac, k.kem_tien_tu, k.tu_ngay::text, k.den_ngay::text, k.thang, k.ngay, k.thu,
  to_char(k.gio_tu, 'HH24:MI') as gio_tu, to_char(k.gio_den, 'HH24:MI') as gio_den, k.nguoi_ban_ids, k.sinh_nhat, k.so_lan_khach, k.nhom_khach,
  (k.sinh_nhat <> '' or k.so_lan_khach > 0 or cardinality(k.nhom_khach) > 0) as can_khach`;

/**
 * Chương trình trong hạn ở chi nhánh vào lúc `luc`. Hóa đơn bán lúc mất mạng thì lấy giờ bán, không lấy giờ gửi lên.
 * Giờ, thứ, khách, người bán lọc sau bằng locKm. Khung giờ qua đêm của ngày cuối còn chạy sang sáng hôm sau.
 * Cửa hàng tắt phần khuyến mại thì không chương trình nào chạy nữa: menu đã ẩn, để giảm tiếp thì không ai thấy mà tắt.
 */
export const kmDangChay = (t: Tx, cn: string, luc = Date.now()) =>
  t.q<KmChay>(
    `select ${COT} from khuyen_mai k where k.hoat_dong and (k.chi_nhanh_id is null or k.chi_nhanh_id = $1)
      and $2::date between k.tu_ngay and k.den_ngay + case when k.gio_tu > k.gio_den then 1 else 0 end
      and not exists (select 1 from thiet_lap s where s.khoa = 'dung_khuyen_mai' and s.gia_tri = 'false') order by k.tao_luc`,
    [cn, gioVN(luc).ngay],
  );

/** Các chương trình đã áp trên hóa đơn cũ: sửa hóa đơn thì khách vẫn được hưởng dù chương trình đã hết. */
export const kmCuaHoaDon = (t: Tx, hoaDon: string) =>
  t.q<KmChay>(
    `select ${COT} from khuyen_mai k where k.id in (select khuyen_mai_id from chung_tu_khuyen_mai where chung_tu_id = $1) order by k.tao_luc`,
    [hoaDon],
  );

/**
 * Trong các chương trình chỉ dành cho một số khách, khách này được hưởng chương trình nào.
 * `bo`: hóa đơn đang sửa, không tính là một lần đã dùng. `luc`: lúc bán, để xét ngày sinh nhật.
 */
export async function khachDuoc(
  t: Tx,
  cn: string,
  khach: string | null | undefined,
  kms: KmChay[],
  { bo = null, luc = Date.now() }: { bo?: string | null; luc?: number } = {},
): Promise<Set<string>> {
  const can = kms.filter((k) => k.can_khach);
  if (!khach || !can.length) return new Set();
  const [d] = await t.q<{ nhom: string; nhom_phu: string[]; sinh: string | null }>(
    `select nhom, nhom_phu, ngay_sinh::text as sinh from doi_tac where id = $1 and loai = 'khach' and chi_nhanh_id = $2`,
    [khach, cn],
  );
  if (!d) throw new Loi(404, 'Không thấy khách ở chi nhánh này');
  const lan = new Map(
    (
      await t.q<{ id: string; n: number }>(
        `select m.khuyen_mai_id as id, count(*)::int as n from chung_tu_khuyen_mai m join chung_tu c on c.id = m.chung_tu_id
          where c.doi_tac_id = $1 and c.trang_thai <> 'huy' and m.khuyen_mai_id = any($2::uuid[]) and c.id is distinct from $3::uuid group by 1`,
        [khach, can.map((k) => k.id), bo],
      )
    ).map((r) => [r.id, r.n]),
  );
  const { ngay } = gioVN(luc);
  const nhom = [d.nhom, ...d.nhom_phu];
  return new Set(
    can
      .filter(
        (k) =>
          (!k.nhom_khach.length || k.nhom_khach.some((n) => nhom.includes(n))) &&
          (!k.so_lan_khach || (lan.get(k.id) ?? 0) < k.so_lan_khach) &&
          dungSinhNhat(k.sinh_nhat, d.sinh, ngay),
      )
      .map((k) => k.id),
  );
}

/** Các chương trình hóa đơn này được hưởng. `giu`: thêm chương trình đã áp trên hóa đơn cũ khi đang sửa mà chưa đổi khách. */
export async function kmDuocHuong(
  t: Tx,
  c: NguCanh,
  o: { khach: BangDoiTac | null; nguoiBan: string; luc: number; goc: BangChungTu | null },
): Promise<{ kms: KmChay[]; giu: KmChay[] }> {
  const ds = await kmDangChay(t, c.cn, o.luc);
  const kms = locKm(ds, { luc: o.luc, nguoiBan: o.nguoiBan, duoc: await khachDuoc(t, c.cn, o.khach?.id, ds, { luc: o.luc }) });
  const giu = o.goc && o.goc.doi_tac_id === (o.khach?.id ?? null) ? await kmCuaHoaDon(t, o.goc.id) : [];
  return { kms, giu: giu.filter((g) => !kms.some((k) => k.id === g.id)) };
}

/**
 * Mở hóa đơn cũ để sửa: phần giảm nào là do chương trình thì tính lại theo số lượng mới, phần người bán tự gõ thì giữ nguyên.
 * Coi là do chương trình khi tính lại trên đúng các dòng cũ ra đúng số đã giảm, nên mở ra mà chưa sửa gì thì số tiền không đổi.
 * `dong`: theo thứ tự dòng của hóa đơn. `hoa_don`: mức giảm cả hóa đơn nhờ chương trình và nhóm khách, chưa kể voucher và điểm.
 */
export async function giamTuTinh(t: Tx, c: NguCanh, hoaDon: string): Promise<{ dong: boolean[]; hoa_don: number }> {
  const [g] = await t.q<BangChungTu>('select * from chung_tu where id = $1', [hoaDon]);
  const [khach] = g!.doi_tac_id ? await t.q<BangDoiTac>('select * from doi_tac where id = $1', [g!.doi_tac_id]) : [];
  const cu = await t.q<
    Pick<BangDong, 'hang_hoa_id' | 'don_vi_id' | 'quy_doi' | 'don_gia' | 'so_luong' | 'giam_gia' | 'qua_km_id'> & { nhom: string | null }
  >(
    `select d.hang_hoa_id, d.don_vi_id, d.quy_doi, d.don_gia, d.so_luong, d.giam_gia, d.qua_km_id, h.nhom_id as nhom
      from chung_tu_dong d join hang_hoa h on h.id = d.hang_hoa_id where d.chung_tu_id = $1 order by d.thu_tu`,
    [hoaDon],
  );
  const { kms, giu } = await kmDuocHuong(t, c, { khach: khach ?? null, nguoiBan: g!.nguoi_ban_id ?? c.nd.id, luc: Date.now(), goc: g! });
  const moiKm = [...kms, ...giu];
  const gio = cu.map(
    (d): DongKM => ({
      hang: d.hang_hoa_id,
      nhom: d.nhom,
      dv: d.don_vi_id,
      soLuong: Number(d.so_luong),
      quyDoi: d.quy_doi,
      donGia: d.don_gia,
      qua: !!d.qua_km_id,
      giamTay: 0,
    }),
  );
  // Dòng giảm tay không lấy suất mua kèm, nên trong các món mua kèm phải bỏ ra từng dòng một rồi tính lại các dòng còn lại.
  const monKem = new Set(moiKm.flatMap((k) => (k.hinh_thuc === 'giam_hang' ? k.bac.flatMap((b) => b.qua ?? []) : [])));
  for (let doi = true; doi; ) {
    doi = false;
    let boKem = false;
    for (const [i, k] of kmTheoDong(gio, moiKm).entries()) {
      const d = gio[i]!;
      if (d.qua || d.giamTay || k.giam === cu[i]!.giam_gia || (boKem && monKem.has(d.dv!))) continue;
      d.giamTay = 1;
      doi = true;
      boKem ||= monKem.has(d.dv!);
    }
  }
  const [nk] = khach?.nhom ? await t.q<{ giam: string }>('select giam from nhom_khach where ten = $1', [khach.nhom]) : [];
  const giam = kmTheoHoaDon(g!.tien_hang, moiKm).giam;
  return {
    dong: gio.map((d) => !d.giamTay),
    hoa_don: giam + (nk ? Math.min(phanTram(g!.tien_hang, Number(nk.giam)), g!.tien_hang - giam) : 0),
  };
}

// ---------------------------------------------------------------- hàng tặng

interface DongQua {
  don_vi_id: string;
  so_luong: number;
  don_gia: number;
  giam_gia: number;
  qua_km_id?: string | null;
  dong_dat_id?: string | null;
}
/** Dòng tặng phải đúng món, đúng số lượng của chương trình. Bán lúc mất mạng thì quà đã trao, nên người có quyền giảm giá vẫn gửi lên được. */
export function kiemQua(c: NguCanh, dong: DongQua[], duoc: ReturnType<typeof duocTang>, matMang: boolean) {
  const qua = dong.filter((d) => d.qua_km_id);
  for (const d of qua) {
    if (d.dong_dat_id) throw sai('Hàng giao từ đơn đặt không ghi là hàng tặng được');
    if (d.giam_gia !== tienDong(d.so_luong, d.don_gia)) throw sai('Hàng tặng phải được giảm đúng bằng thành tiền của dòng');
  }
  for (const id of new Set(qua.map((d) => d.qua_km_id!))) {
    const cua = qua.filter((d) => d.qua_km_id === id);
    const k = duoc.find((x) => x.km.id === id);
    const du = !!k && cua.every((d) => k.bac.qua?.includes(d.don_vi_id)) && cua.reduce((a, d) => a + nghin(d.so_luong), 0n) <= nghin(k.so);
    if (du) continue;
    if (matMang) can(c, 'ban.giam_gia', 'Hàng tặng trên hóa đơn này không còn đúng chương trình. Cần người có quyền giảm giá gửi giúp');
    else
      throw vuong(
        k
          ? `${k.km.ten} chỉ tặng ${k.so} món trong danh sách quà. Hãy xem lại dòng tặng`
          : 'Hóa đơn chưa đủ điều kiện nhận hàng tặng, hoặc chương trình đã hết',
      );
  }
}

// ---------------------------------------------------------------- voucher khách đưa

export interface VoucherDung {
  id: string;
  ma: string;
  kieu: 'tien' | 'phan_tram';
  giam: number;
  giam_toi_da: number;
  don_tu: number;
  so_lan: number;
  chung_tu_id: string | null;
  hoat_dong: boolean;
  tu_ngay: string | null;
  den_ngay: string;
  het_han: boolean;
  chua_toi: boolean;
  phat_hanh_luc: Date | null;
  tang_cho_id: string | null;
  dot_id: string | null;
  dot_ten: string;
  dot_chay: boolean;
  hieu_luc_ngay: number;
  gop: boolean;
  nhom_ids: string[];
  hang_ids: string[];
  nhom_khach: string[];
  chi_nhanh_ids: string[] | null;
}
export const COT_VOUCHER = `v.id, v.ma, v.kieu, v.giam, v.giam_toi_da, v.don_tu, v.so_lan, v.chung_tu_id, v.hoat_dong, v.tu_ngay::text, v.den_ngay::text, v.den_ngay < ${NAY} as het_han, coalesce(v.tu_ngay > ${NAY}, false) as chua_toi, v.phat_hanh_luc,
  v.tang_cho_id, v.dot_id, coalesce(o.ten, '') as dot_ten, coalesce(o.hoat_dong, true) as dot_chay, coalesce(o.hieu_luc_ngay, 0) as hieu_luc_ngay, coalesce(o.gop, false) as gop, coalesce(o.nhom_ids, '{}') as nhom_ids,
  coalesce(o.hang_ids, '{}') as hang_ids, coalesce(o.nhom_khach, '{}') as nhom_khach, o.chi_nhanh_ids`;

/** Điều kiện của đợt không phụ thuộc hàng trong giỏ. Trả về câu báo, hoặc rỗng nếu dùng được. */
export function vuongDot(v: VoucherDung, cn: string, nhom: string[] | null): string {
  if (!v.dot_chay) return `Đợt voucher ${v.dot_ten} đã ngừng`;
  if (v.chua_toi) return `Voucher ${v.ma} chưa tới ngày dùng`;
  if (v.hieu_luc_ngay && !v.phat_hanh_luc) return `Voucher ${v.ma} chưa phát hành cho khách nên chưa dùng được`;
  if (v.chi_nhanh_ids && !v.chi_nhanh_ids.includes(cn)) return `Voucher ${v.ma} không dùng ở chi nhánh này`;
  if (v.nhom_khach.length && !v.nhom_khach.some((n) => nhom?.includes(n)))
    return `Voucher ${v.ma} chỉ dành cho khách nhóm ${v.nhom_khach.join(', ')}`;
  return '';
}
export const nhomCua = (k: Pick<BangDoiTac, 'nhom' | 'nhom_phu'> | null | undefined) => (k ? [k.nhom, ...k.nhom_phu].filter(Boolean) : null);

/** Mọi nhóm con của các nhóm đã chọn. */
export const cayNhom = async (t: Tx, ids: string[]) =>
  ids.length
    ? (await t.q<{ id: string }>(`select distinct n.id from unnest($1::uuid[]) g, lateral (select id from ${CAY_G} x) n`, [ids])).map((r) => r.id)
    : [];

/** Sửa, hủy hóa đơn: khóa voucher của hóa đơn trước tồn kho, cùng thứ tự với lúc bán. */
export const khoaVoucherCua = (t: Tx, hoaDon: string) =>
  t.q('select 1 from voucher where chung_tu_id = $1 or tang_cho_id = $1 order by id for update', [hoaDon]);

export const CAU_TANG_HET = (ma: string) =>
  `Voucher ${ma} được tặng kèm một hóa đơn. Khách đã trả hàng nên hóa đơn đó không còn đủ mức được tặng, voucher này không dùng được nữa`;

/**
 * Voucher tặng kèm hóa đơn nào đã hết hiệu lực vì khách trả hàng: phần còn lại của hóa đơn không còn đủ mức được tặng.
 * Tính lúc cần chứ không ghi vào voucher, nên hủy phiếu trả thì voucher tự dùng lại được.
 */
export async function voucherTangHet(t: Tx, hoaDon: string): Promise<Set<string>> {
  const dong = await t.q<
    Pick<BangDong, 'hang_hoa_id' | 'don_vi_id' | 'quy_doi' | 'don_gia' | 'thanh_tien' | 'so_luong' | 'so_da_tra' | 'qua_km_id'> & {
      nhom: string | null;
    }
  >(
    `select d.hang_hoa_id, d.don_vi_id, d.quy_doi, d.don_gia, d.thanh_tien, d.so_luong, d.so_da_tra, d.qua_km_id, h.nhom_id as nhom
      from chung_tu_dong d join hang_hoa h on h.id = d.hang_hoa_id where d.chung_tu_id = $1 and exists (select 1 from chung_tu c where c.goc_id = $1 and c.loai = 'TH' and c.trang_thai <> 'huy') order by d.id`,
    [hoaDon],
  );
  if (!dong.length) return new Set();
  // Mã đã dùng xếp trước: hóa đơn còn đủ mức cho một mã thì mã chưa dùng mới là mã hết hiệu lực.
  const ds = await t.q<{ id: string; dot_id: string | null }>(
    'select id, dot_id from voucher where tang_cho_id = $1 order by chung_tu_id is null, ma',
    [hoaDon],
  );
  const kms = await kmCuaHoaDon(t, hoaDon);
  const con = (d: (typeof dong)[number]) => nghin(d.so_luong) - nghin(d.so_da_tra);
  const suat = (sl: (d: (typeof dong)[number]) => bigint) => {
    const gio = dong.map(
      (d): DongKM => ({
        hang: d.hang_hoa_id,
        nhom: d.nhom,
        dv: d.don_vi_id,
        soLuong: Number(sl(d)) / 1000,
        quyDoi: Number(d.quy_doi),
        donGia: d.don_gia,
        qua: !!d.qua_km_id,
      }),
    );
    const tienHang = dong.reduce((a, d) => a + Number(chiaTron(BigInt(d.thanh_tien) * sl(d), nghin(d.so_luong))), 0);
    return duocTang('tang_voucher', kms, gio.filter((d) => d.soLuong > 0), tienHang).map((x) => x.bac.dot_id); // biome-ignore format: gọn
  };
  const [luc, nay] = [suat((d) => nghin(d.so_luong)), suat(con)];
  const conHang = dong.some((d) => !d.qua_km_id && con(d) > 0n);
  const het = new Set<string>();
  for (const dot of new Set(ds.map((v) => v.dot_id))) {
    const cua = ds.filter((v) => v.dot_id === dot);
    const dem = (x: typeof luc) => x.filter((i) => i === dot).length;
    // Chương trình đã đổi mức sau ngày bán thì không so lại được: còn giữ hàng đã mua thì vẫn cho dùng.
    const duoc = dem(luc) >= cua.length ? dem(nay) : conHang ? cua.length : 0;
    for (const v of cua.slice(duoc)) het.add(v.id);
  }
  return het;
}
export const tangHetHieuLuc = async (t: Tx, v: Pick<VoucherDung, 'id' | 'tang_cho_id'>) =>
  !!v.tang_cho_id && (await voucherTangHet(t, v.tang_cho_id)).has(v.id);

async function kiemVoucher(
  t: Tx,
  c: NguCanh,
  v: VoucherDung,
  o: { giuCu: boolean; khach: BangDoiTac | null; tienHang: number; hang: { hang: string; nhom: string | null }[] },
) {
  const daDung = async () =>
    (await t.q<{ n: number }>(`select count(*)::int as n from chung_tu where voucher_id = $1 and trang_thai <> 'huy'`, [v.id]))[0]!.n;
  if (v.chung_tu_id || (v.so_lan !== 1 && v.so_lan && (await daDung()) >= v.so_lan))
    throw vuong(`Voucher ${v.ma} đã dùng ${v.so_lan === 1 ? 'rồi' : 'hết lượt'}`);
  if (v.het_han && !o.giuCu) throw vuong(`Voucher ${v.ma} đã hết hạn`);
  if (o.tienHang < v.don_tu) throw vuong(`Voucher ${v.ma} chỉ dùng cho hóa đơn từ ${tien(v.don_tu)}`);
  const cau = o.giuCu ? '' : vuongDot(v, c.cn, nhomCua(o.khach));
  if (cau) throw vuong(cau);
  if (!o.giuCu && (await tangHetHieuLuc(t, v))) throw vuong(CAU_TANG_HET(v.ma));
  if (!v.nhom_ids.length && !v.hang_ids.length) return;
  const nhom = await cayNhom(t, v.nhom_ids);
  if (!o.hang.some((h) => v.hang_ids.includes(h.hang) || (h.nhom && nhom.includes(h.nhom))))
    throw vuong(`Voucher ${v.ma} chỉ dùng khi trong hóa đơn có hàng được chọn của đợt ${v.dot_ten}`);
}

/** Khóa và kiểm các voucher khách đưa. Khóa theo thứ tự id để hai máy cùng quét hai mã không chờ nhau. `ngayBan`: ngày bán lúc mất mạng, hạn dùng so với ngày đó. */
export async function layVoucher(
  t: Tx,
  c: NguCanh,
  dsMa: string[],
  o: { goc: BangChungTu | null; khach: BangDoiTac | null; tienHang: number; ngayBan?: string; hang: { hang: string; nhom: string | null }[] },
): Promise<VoucherDung[]> {
  const ma = [...new Set(dsMa.map((m) => m.trim().toLowerCase()).filter(Boolean))];
  if (!ma.length) return [];
  const r = await t.q<VoucherDung>(
    `select ${COT_VOUCHER} from voucher v left join dot_voucher o on o.id = v.dot_id where lower(v.ma) = any($1) order by v.id for update of v`,
    [ma],
  );
  if (o.ngayBan) for (const v of r) Object.assign(v, { het_han: v.den_ngay < o.ngayBan, chua_toi: !!v.tu_ngay && v.tu_ngay > o.ngayBan });
  // Sửa hóa đơn thì khách vẫn giữ voucher đã đưa lúc mua, dù nay mã đã ngừng hoặc hết hạn.
  const cu = o.goc
    ? new Set([
        o.goc.voucher_id,
        ...(await t.q<{ id: string }>('select voucher_id as id from chung_tu_voucher where chung_tu_id = $1', [o.goc.id])).map((x) => x.id),
      ])
    : new Set();
  const ds = ma.map((m) => {
    const v = r.find((x) => x.ma.toLowerCase() === m);
    if (!v || !(v.hoat_dong || cu.has(v.id))) throw vuong(`Không có voucher ${m.toUpperCase()}`);
    if (o.goc && v.tang_cho_id === o.goc.id) throw vuong(`Voucher ${v.ma} tặng kèm chính hóa đơn này nên chỉ dùng cho lần mua khác`);
    return v;
  });
  for (const v of ds) await kiemVoucher(t, c, v, { ...o, giuCu: cu.has(v.id) });
  if (ds.length > 1) {
    const rieng = ds.find((v) => !v.gop);
    if (rieng) throw vuong(`Voucher ${rieng.ma} không dùng chung với voucher khác`);
  }
  return ds;
}

// ---------------------------------------------------------------- voucher tặng kèm hóa đơn

export interface VoucherTang {
  id: string;
  ma: string;
  km: string;
  ten: string;
  den_ngay: string;
}
/** Phát hành voucher: ghi khách, ngày phát hành, giá bán và tính hạn dùng theo số ngày của đợt. */
export const phatHanh = (t: Tx, ids: string[], o: { khach?: string | null; giaBan?: number; phieu?: string | null; tangCho?: string | null }) =>
  t.q<{ id: string; ma: string; den_ngay: string }>(
    `update voucher v set phat_hanh_luc = now(), khach_id = $2, gia_ban = $3, phieu_id = $4, tang_cho_id = $5,
        den_ngay = case when o.hieu_luc_ngay > 0 then ${NAY} + o.hieu_luc_ngay else v.den_ngay end
      from dot_voucher o where o.id = v.dot_id and v.id = any($1::uuid[]) returning v.id, v.ma, v.den_ngay::text`,
    [ids, o.khach ?? null, o.giaBan ?? 0, o.phieu ?? null, o.tangCho ?? null],
  );
/** Mã còn phát hành được của một đợt. Mã đang bị máy khác giữ thì bỏ qua, lấy mã kế tiếp. */
export const maConLai = (t: Tx, dot: string, n: number) =>
  t.q<{ id: string; ma: string }>(
    `select v.id, v.ma from voucher v where v.dot_id = $1 and v.hoat_dong and v.chung_tu_id is null and v.phat_hanh_luc is null and v.den_ngay >= ${NAY}
      order by v.tao_luc, v.ma limit $2 for update skip locked`,
    [dot, n],
  );

/** Mỗi chương trình tặng voucher mà hóa đơn đủ điều kiện thì lấy một mã. Sửa hóa đơn thì giữ đúng mã đã tặng; mã thừa ra thì ngừng, đã dùng rồi thì không cho sửa. */
export async function chonVoucherTang(
  t: Tx,
  c: NguCanh,
  duoc: ReturnType<typeof duocTang>,
  o: { khach: BangDoiTac | null; goc: BangChungTu | null },
): Promise<{ tang: VoucherTang[]; het: string[] }> {
  const cu = o.goc
    ? await t.q<{ id: string; ma: string; dot_id: string; chung_tu_id: string | null; den_ngay: string }>(
        'select id, ma, dot_id, chung_tu_id, den_ngay::text from voucher where tang_cho_id = $1 order by id for update',
        [o.goc.id],
      )
    : [];
  const cungKhach = o.goc?.doi_tac_id === o.khach?.id;
  const tang: VoucherTang[] = [];
  const het: string[] = [];
  for (const { km, bac } of o.khach ? duoc : []) {
    const [d] = await t.q<{ ten: string; hop: boolean; nhom_khach: string[] }>(
      `select ten, hoat_dong and (den_ngay is null or den_ngay >= ${NAY}) and (chi_nhanh_ids is null or $2 = any(chi_nhanh_ids)) as hop, nhom_khach from dot_voucher where id = $1`,
      [bac.dot_id, c.cn],
    );
    const giu = cungKhach ? cu.findIndex((v) => v.dot_id === bac.dot_id) : -1;
    const v = giu >= 0 ? cu.splice(giu, 1)[0] : undefined;
    if (v) {
      tang.push({ id: v.id, ma: v.ma, km: km.id, ten: d!.ten, den_ngay: v.den_ngay });
      continue;
    }
    if (!d?.hop || (d.nhom_khach.length && !d.nhom_khach.some((n) => nhomCua(o.khach)!.includes(n)))) continue;
    const [m] = await maConLai(t, bac.dot_id!, 1);
    if (m) tang.push({ ...m, km: km.id, ten: d.ten, den_ngay: '' });
    else het.push(d.ten);
  }
  const dung = cu.find((v) => v.chung_tu_id);
  if (dung) throw vuong(`Voucher ${dung.ma} tặng kèm hóa đơn này đã được dùng, nên hóa đơn phải giữ đủ điều kiện tặng và đúng khách cũ`);
  if (cu.length) await t.q('update voucher set hoat_dong = false where id = any($1::uuid[])', [cu.map((v) => v.id)]);
  return { tang, het };
}

/** `sua`: hủy để ghi lại hóa đơn đã sửa, voucher tặng kèm để đó cho hóa đơn mới nhận. Hủy hẳn thì voucher tặng kèm chưa dùng bị ngừng. Đã dùng thì phải hủy hóa đơn dùng nó trước, để khách không được giảm hai lần mà cửa hàng không bán được gì. */
export async function giuVoucher(t: Tx, ct: BangChungTu, sua: boolean) {
  await khoaVoucherCua(t, ct.id);
  if (sua) return;
  const [d] = await t.q<{ ma: string; hd: string }>(
    'select v.ma, h.ma as hd from voucher v join chung_tu h on h.id = v.chung_tu_id where v.tang_cho_id = $1 limit 1',
    [ct.id],
  );
  if (d) throw vuong(`Voucher ${d.ma} tặng kèm ${ct.ma} đã dùng ở hóa đơn ${d.hd}. Hủy hóa đơn đó trước`);
  await t.q('update voucher set hoat_dong = false where tang_cho_id = $1', [ct.id]);
}

/** Ghi lại hóa đơn đã áp chương trình và voucher nào, giảm bao nhiêu; phát hành voucher tặng kèm cho khách. */
export async function ghiDaAp(
  t: Tx,
  hoaDon: string,
  o: { km: Map<string, number>; vc: VoucherDung[]; giamVc: number[]; tang: VoucherTang[]; khach: string | undefined },
) {
  for (const [k, giam] of o.km) await t.q('insert into chung_tu_khuyen_mai (chung_tu_id, khuyen_mai_id, giam) values ($1,$2,$3)', [hoaDon, k, giam]);
  for (const [i, v] of o.vc.entries()) {
    await t.q('insert into chung_tu_voucher (chung_tu_id, voucher_id, giam) values ($1,$2,$3)', [hoaDon, v.id, o.giamVc[i]]);
    if (v.so_lan === 1) await t.q('update voucher set chung_tu_id = $2 where id = $1', [v.id, hoaDon]);
  }
  for (const v of o.tang) {
    if (v.den_ngay) await t.q('update voucher set tang_cho_id = $2 where id = $1', [v.id, hoaDon]);
    else v.den_ngay = (await phatHanh(t, [v.id], { khach: o.khach, tangCho: hoaDon }))[0]!.den_ngay;
  }
}

const PHIEU = (v: VoucherDung) => ({ ma: v.ma, giam: v.giam, kieu: v.kieu, giam_toi_da: v.giam_toi_da, don_tu: v.don_tu });
/** Voucher thuộc đợt thì màn bán hàng cần biết thêm có dùng chung được không và phải có hàng nào. */
export async function phieuVoucher(t: Tx, v: VoucherDung) {
  if (!v.dot_id) return PHIEU(v);
  return { ...PHIEU(v), dot: v.dot_ten, gop: v.gop, hang_ids: v.hang_ids, nhom_ids: await cayNhom(t, v.nhom_ids) };
}
/** Voucher khách đã đưa và voucher được tặng kèm hóa đơn này. */
export async function voucherCuaHoaDon(t: Tx, cn: string, hoaDon: string) {
  const ds = await t.q<VoucherDung & { giam_that: number }>(
    `select ${COT_VOUCHER}, m.giam as giam_that from chung_tu_voucher m join voucher v on v.id = m.voucher_id left join dot_voucher o on o.id = v.dot_id where m.chung_tu_id = $1 order by m.giam desc, v.ma`,
    [hoaDon],
  );
  const tang = await t.q<{ id: string; da_dung: boolean }>(
    `select v.id, v.ma, v.dot as ten, v.den_ngay::text, v.hoat_dong, v.chung_tu_id is not null as da_dung, case when h.chi_nhanh_id = $2 then h.ma end as dung_o, case when h.chi_nhanh_id = $2 then h.id end as dung_o_id
      from voucher v left join chung_tu h on h.id = v.chung_tu_id where v.tang_cho_id = $1 order by v.ma`,
    [hoaDon, cn],
  );
  const het = tang.length ? await voucherTangHet(t, hoaDon) : new Set();
  return {
    voucher_ds: await Promise.all(ds.map(async (v) => ({ ...(await phieuVoucher(t, v)), giam_that: v.giam_that }))),
    voucher_tang: tang.map(({ id, ...v }) => ({ ...v, het_vi_tra: !v.da_dung && het.has(id) })),
  };
}
