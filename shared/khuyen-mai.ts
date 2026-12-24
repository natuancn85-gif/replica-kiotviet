// Khuyến mại: máy quầy tính để hiện, máy chủ tính lại để kiểm. Cùng một hàm.
import { beHon, chiaTron, nghin, phanTram, tienDong } from './tinh.ts';

export const HINH_THUC = {
  giam: 'Giảm giá',
  tang_hang: 'Tặng hàng',
  giam_hang: 'Mua hàng này, giảm giá hàng kia',
  tang_voucher: 'Tặng voucher',
} as const;
export type HinhThuc = keyof typeof HINH_THUC;

/** Một mức của chương trình: đủ `tien_tu` hoặc `sl_tu` thì được phần còn lại ghi trong mức. */
export interface BacKM {
  tien_tu: number;
  sl_tu: number;
  kieu?: 'phan_tram' | 'tien';
  muc?: number;
  /** Đơn vị hàng được tặng hoặc được giảm; nhiều món thì khách chọn. */
  qua?: string[];
  so_luong?: number;
  /** Cứ đủ thêm một lần điều kiện thì được thêm một suất. */
  lap?: boolean;
  dot_id?: string;
}
export interface KhuyenMai {
  id: string;
  ten: string;
  pham_vi: 'hoa_don' | 'nhom' | 'hang';
  nhom_id: string | null;
  /** Nhóm của chương trình và mọi nhóm con. Không có thì chỉ tính đúng `nhom_id`. */
  nhom_ids?: string[];
  hang_hoa_id: string | null;
  tien_tu: number;
  sl_tu: number | string;
  kieu: 'phan_tram' | 'tien';
  muc: number | string;
  hinh_thuc?: HinhThuc;
  bac?: BacKM[];
  kem_tien_tu?: number;
  tu_ngay?: string;
  den_ngay?: string;
  thang?: number[];
  ngay?: number[];
  thu?: number[];
  gio_tu?: string | null;
  gio_den?: string | null;
  nguoi_ban_ids?: string[];
  /** Chỉ dành cho một số khách: phải hỏi máy chủ khách này có được không. */
  can_khach?: boolean;
}
export interface DongKM {
  hang: string;
  nhom?: string | null;
  dv?: string;
  soLuong: number;
  quyDoi: number | string;
  donGia: number;
  giamTay?: number;
  /** Dòng hàng tặng: không được giảm thêm và không góp vào điều kiện. */
  qua?: boolean;
}
interface Duoc {
  giam: number;
  ten: string;
  id: string;
}

const slGoc = (d: DongKM) => chiaTron(nghin(d.soLuong) * nghin(d.quyDoi), 1000n);
const hopHang = (k: KhuyenMai, x: DongKM) =>
  k.pham_vi === 'hang' ? x.hang === k.hang_hoa_id : k.pham_vi === 'nhom' && !!x.nhom && (k.nhom_ids ?? [k.nhom_id]).includes(x.nhom);
const laGiam = (k: KhuyenMai) => (k.hinh_thuc ?? 'giam') === 'giam';
const cacBac = (k: KhuyenMai): BacKM[] =>
  k.bac?.length ? k.bac : [{ tien_tu: k.tien_tu, sl_tu: Number(k.sl_tu), kieu: k.kieu, muc: Number(k.muc) }];
/** Các mức xếp từ thấp lên cao, lấy mức cao nhất đã đạt. */
const bacDat = (k: KhuyenMai, dat: (b: BacKM) => boolean) => cacBac(k).filter(dat).at(-1);
/** Tiền hàng theo đơn giá, chưa trừ khoản giảm nào, không kể hàng tặng. */
const tienGoc = (ds: DongKM[]) => ds.reduce((a, d) => a + (d.qua ? 0 : tienDong(d.soLuong, d.donGia)), 0);
const cong = (ds: DongKM[], hop: (d: DongKM) => boolean) => ds.reduce((a, d) => (!d.qua && hop(d) ? a + slGoc(d) : a), 0n);

interface Suat {
  bac: BacKM;
  /** Số lượng được tặng hoặc được giảm, phần nghìn của đơn vị hàng. */
  so: bigint;
  /** Hàng được giảm cũng là hàng phải mua: số còn lại sau khi trừ phần phải mua đủ giá, phần nghìn đơn vị nhỏ nhất. */
  thua: bigint | null;
}
/** Giỏ hàng này được bao nhiêu suất của chương trình tặng hàng, giảm hàng khác hoặc tặng voucher. */
function suatCua(k: KhuyenMai, ds: DongKM[], tienHang: number): Suat | null {
  const so = (b: BacKM, lan: bigint) => (b.lap ? lan : 1n) * nghin(b.so_luong ?? 1);
  if (k.pham_vi === 'hoa_don') {
    const tien = k.hinh_thuc === 'giam_hang' ? tienGoc(ds) : tienHang;
    const bac = bacDat(k, (b) => tien >= b.tien_tu && tien > 0);
    return bac ? { bac, so: so(bac, BigInt(tien) / BigInt(bac.tien_tu || tien)), thua: null } : null;
  }
  if (tienGoc(ds) < (k.kem_tien_tu ?? 0)) return null;
  const mua = cong(ds, (d) => hopHang(k, d));
  const trung = (b: BacKM) => (k.hinh_thuc === 'giam_hang' ? ds.find((d) => !d.qua && hopHang(k, d) && b.qua?.includes(d.dv ?? '')) : undefined);
  const bac = bacDat(k, (b) => mua > 0n && (trung(b) ? mua > nghin(b.sl_tu) : mua >= nghin(b.sl_tu)));
  if (!bac) return null;
  const can = nghin(bac.sl_tu) || mua;
  const cung = trung(bac);
  if (!cung) return { bac, so: so(bac, mua / can), thua: null };
  const kem = chiaTron(nghin(bac.so_luong ?? 1) * nghin(cung.quyDoi), 1000n);
  const lan = bac.lap ? (mua + kem) / (can + kem) : 1n;
  return { bac, so: so(bac, lan), thua: mua - nghin(bac.sl_tu) * lan };
}

function giamDongThuong(k: KhuyenMai, d: DongKM, ds: DongKM[], tien: number): number {
  if (!hopHang(k, d) || (k.kem_tien_tu && tienGoc(ds) < k.kem_tien_tu)) return 0;
  const co = cong(ds, (x) => x.hang === d.hang);
  const b = bacDat(k, (m) => co >= nghin(m.sl_tu));
  if (!b) return 0;
  return Math.min(tien, b.kieu === 'phan_tram' ? phanTram(tien, b.muc!) : Number(chiaTron(slGoc(d) * BigInt(Math.round(b.muc!)), 1000n)));
}

/** Giảm cho món được giảm kèm: chỉ phần số lượng còn trong suất, tiền giảm tính theo đơn vị của món đó. */
function giamDongKem(s: Suat, d: DongKM, trung: boolean): { giam: number; so: bigint } {
  if (!s.bac.qua?.includes(d.dv ?? '')) return { giam: 0, so: 0n };
  let so = beHon(nghin(d.soLuong), s.so);
  if (trung && s.thua !== null) so = beHon(so, (s.thua * 1000n) / (nghin(d.quyDoi) || 1000n));
  if (so <= 0n) return { giam: 0, so: 0n };
  const tien = Number(chiaTron(so * BigInt(d.donGia), 1000n));
  return {
    giam: Math.min(tien, s.bac.kieu === 'phan_tram' ? phanTram(tien, s.bac.muc!) : Number(chiaTron(so * BigInt(Math.round(s.bac.muc!)), 1000n))),
    so,
  };
}

/** Mỗi dòng nhận nhiều nhất một khuyến mại, lấy mức lợi nhất cho khách. Dòng đã giảm tay thì không áp. Số lượng điều kiện cộng mọi dòng cùng hàng. */
export function kmTheoDong(ds: DongKM[], kms: KhuyenMai[]): Duoc[] {
  const kem = kms.flatMap((k) => {
    const s = k.hinh_thuc === 'giam_hang' ? suatCua(k, ds, 0) : null;
    return s ? [{ k, s }] : [];
  });
  return ds.map((d) => {
    let tot: Duoc = { giam: 0, ten: '', id: '' };
    if (d.giamTay || d.qua) return tot;
    const tien = tienDong(d.soLuong, d.donGia);
    for (const k of kms) {
      const giam = laGiam(k) ? giamDongThuong(k, d, ds, tien) : 0;
      if (giam > tot.giam) tot = { giam, ten: k.ten, id: k.id };
    }
    let dung: { s: Suat; so: bigint; trung: boolean } | undefined;
    for (const { k, s } of kem) {
      const trung = hopHang(k, d);
      const g = giamDongKem(s, d, trung);
      if (g.giam > tot.giam)
        [tot, dung] = [
          { giam: g.giam, ten: k.ten, id: k.id },
          { s, so: g.so, trung },
        ];
    }
    if (dung) {
      dung.s.so -= dung.so;
      if (dung.trung && dung.s.thua !== null) dung.s.thua -= chiaTron(dung.so * nghin(d.quyDoi), 1000n);
    }
    return tot;
  });
}
export const giamTheoDong = (ds: DongKM[], kms: KhuyenMai[]): { giam: number; ten: string }[] =>
  kmTheoDong(ds, kms).map(({ giam, ten }) => ({ giam, ten }));

/** Một khuyến mại cả hóa đơn lợi nhất, tính trên tiền hàng sau khi trừ giảm giá từng dòng. */
export function kmTheoHoaDon(tienHang: number, kms: KhuyenMai[]): Duoc {
  let tot: Duoc = { giam: 0, ten: '', id: '' };
  for (const k of kms) {
    const b = k.pham_vi === 'hoa_don' && laGiam(k) ? bacDat(k, (m) => tienHang >= m.tien_tu) : undefined;
    if (!b) continue;
    const giam = Math.min(tienHang, b.kieu === 'phan_tram' ? phanTram(tienHang, b.muc!) : Math.round(b.muc!));
    if (giam > tot.giam) tot = { giam, ten: k.ten, id: k.id };
  }
  return tot;
}
export function giamTheoHoaDon(tienHang: number, kms: KhuyenMai[]): { giam: number; ten: string } {
  const { giam, ten } = kmTheoHoaDon(tienHang, kms);
  return { giam, ten };
}

/** Chương trình tặng hàng, tặng voucher mà giỏ này đủ điều kiện, và được tặng bao nhiêu. */
export const duocTang = <T extends KhuyenMai>(hinhThuc: 'tang_hang' | 'tang_voucher', kms: T[], ds: DongKM[], tienHang: number) =>
  kms.flatMap((k) => {
    const s = k.hinh_thuc === hinhThuc ? suatCua(k, ds, tienHang) : null;
    return s ? [{ km: k, bac: s.bac, so: Number(s.so) / 1000 }] : [];
  });
/** Món còn được mua thêm với giá giảm mà trong giỏ chưa có. */
export const duocMuaKem = <T extends KhuyenMai>(kms: T[], ds: DongKM[]) =>
  kms.flatMap((k) => {
    const s = k.hinh_thuc === 'giam_hang' ? suatCua(k, ds, 0) : null;
    return s && !ds.some((d) => !d.qua && s.bac.qua?.includes(d.dv ?? '')) ? [{ km: k, bac: s.bac, so: Number(s.so) / 1000 }] : [];
  });

// ---------------------------------------------------------------- lịch chạy và khách được hưởng

/** Ngày, giờ ở Việt Nam. */
export function gioVN(luc: Date | number) {
  const s = new Date(Number(luc) + 7 * 3600_000).toISOString();
  return { ngay: s.slice(0, 10), gio: s.slice(11, 16) };
}
export const luiNgay = (ngay: string, n: number) => new Date(Date.parse(`${ngay}T00:00:00Z`) - n * 86400_000).toISOString().slice(0, 10);
const quaDem = (k: Pick<KhuyenMai, 'gio_tu' | 'gio_den'>) => !!k.gio_tu && !!k.gio_den && k.gio_tu > k.gio_den;

/** Đúng khoảng ngày, tháng, ngày, thứ và giờ chạy chưa. Khung giờ qua nửa đêm thì phần sau 0 giờ vẫn thuộc ngày hôm trước. */
export function dungLich(k: KhuyenMai, luc: Date | number): boolean {
  let { ngay, gio } = gioVN(luc);
  if (k.gio_tu && k.gio_den) {
    const [tu, den] = [k.gio_tu.slice(0, 5), k.gio_den.slice(0, 5)];
    if (quaDem(k)) {
      if (gio < tu && gio > den) return false;
      if (gio <= den) ngay = luiNgay(ngay, 1);
    } else if (gio < tu || gio > den) return false;
  }
  // Chương trình cả ngày cũng phải so ngày: quầy mở từ hôm qua, hay hóa đơn bán lúc mất mạng gửi lên hôm sau, vẫn đang giữ danh sách của ngày khác.
  if ((k.tu_ngay && ngay < k.tu_ngay) || (k.den_ngay && ngay > k.den_ngay)) return false;
  const co = (ds: number[] | undefined, n: number) => !ds?.length || ds.includes(n);
  return co(k.thang, Number(ngay.slice(5, 7))) && co(k.ngay, Number(ngay.slice(8))) && co(k.thu, new Date(`${ngay}T00:00:00Z`).getUTCDay());
}

const nhuan = (nam: number) => new Date(Date.UTC(nam, 1, 29)).getUTCDate() === 29;
/** Sinh 29/02 thì năm không nhuận tính là 28/02. */
const trungSinhNhat = (sinh: string, ngay: string) =>
  ngay.slice(5) === (sinh.slice(5) === '02-29' && !nhuan(Number(ngay.slice(0, 4))) ? '02-28' : sinh.slice(5));
/** Hôm nay có phải ngày, tuần (thứ hai đến chủ nhật) hoặc tháng sinh nhật của khách. Không có ngày sinh thì không. */
export function dungSinhNhat(kieu: string, sinh: string | null | undefined, homNay: string): boolean {
  if (!kieu) return true;
  if (!sinh) return false;
  if (kieu === 'thang') return sinh.slice(5, 7) === homNay.slice(5, 7);
  if (kieu === 'ngay') return trungSinhNhat(sinh, homNay);
  const tuThu2 = (new Date(`${homNay}T00:00:00Z`).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => luiNgay(homNay, tuThu2 - i)).some((n) => trungSinhNhat(sinh, n));
}

/** Bỏ chương trình chưa tới giờ, không dành cho người bán này hoặc khách này. `duoc`: các chương trình máy chủ báo khách này được hưởng. */
export const locKm = <T extends KhuyenMai>(kms: T[], o: { luc: Date | number; nguoiBan: string; duoc: { has(id: string): boolean } }): T[] =>
  kms.filter((k) => dungLich(k, o.luc) && (!k.nguoi_ban_ids?.length || k.nguoi_ban_ids.includes(o.nguoiBan)) && (!k.can_khach || o.duoc.has(k.id)));

// ---------------------------------------------------------------- voucher

/** Voucher, coupon: giảm theo tiền hoặc theo %, có thể chặn mức tối đa. */
export const giamVoucher = (v: { kieu: string; giam: number; giam_toi_da: number }, tienHang: number) =>
  Math.min(tienHang, v.kieu === 'tien' ? v.giam : Math.min(phanTram(tienHang, v.giam), v.giam_toi_da || tienHang));
/** Nhiều voucher trong một hóa đơn: lần lượt trừ, không voucher nào trừ quá số tiền còn lại. */
export function chiaVoucher(ds: { kieu: string; giam: number; giam_toi_da: number }[], tienHang: number, con: number): number[] {
  let c = Math.max(0, con);
  return ds.map((v) => {
    const g = Math.min(c, giamVoucher(v, tienHang));
    c -= g;
    return g;
  });
}
export const diemCua = (tien: number, muc: number) => (muc > 0 ? Math.floor(Math.max(tien, 0) / muc) : 0);
