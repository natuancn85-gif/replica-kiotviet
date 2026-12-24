// Hóa đơn đang bán trên màn hình: hình dạng dữ liệu và phép tính, không dính tới giao diện để thử riêng được.

import { chiaVoucher, type DongKM, giamTheoDong, giamTheoHoaDon, giamVoucher, type KhuyenMai } from '../../../shared/khuyen-mai.ts';
import type { DoiTac, GiaoDat, HangTim, KhoanPhuPhieu, PhieuGiam } from '../../../shared/kieu.ts';
import { diemToiDa, giamTheoSl, noHanMuc, phanTram, tienDong, tinhHoaDon } from '../../../shared/tinh.ts';
import type { Giao } from '../giao.ts';
import { khoaNgau } from '../khoa.ts';
import type { Doi } from './BanThem.tsx';
import { congKhoan, type KhoanChon, tinhKhoan } from './dong-phieu.ts';
import type { LoDong } from './Lo.tsx';

export interface DongGio {
  k: string;
  hang: string;
  dv: string;
  ma: string;
  ten: string;
  donVi: string;
  sl: number;
  gia: number;
  giam: number;
  /** Giảm tay gõ theo phần trăm, hoặc gõ thẳng giá bán sau giảm: tiền giảm đi theo số lượng. Không có hai ô này thì `giam` là số tiền của cả dòng. */
  giamPt?: number;
  giaBan?: number;
  suaGia?: boolean;
  giamTay?: boolean;
  ghiChu: string;
  /** Mẫu ghi chú của hàng, tự điền khi thêm vào giỏ. */
  mau?: string;
  theoDoi?: string;
  quyDoi?: number;
  /** Tên đơn vị nhỏ nhất, để hộp chọn lô ghi đúng "kg" khi hàng bán theo bao. */
  goc?: string;
  lo?: LoDong[] | null;
  dongDat?: { id: string; sl: number; giam: number };
  /** Dòng hàng tặng của chương trình này: luôn được giảm đúng bằng thành tiền. */
  quaKm?: { id: string; ten: string };
}
export interface Khach {
  id: string;
  ten: string;
  sdt: string;
  no: number;
  diem?: number;
  nhom?: string;
  giamNhom?: number;
  bangGia?: string | null;
  noToiDa?: number;
  /** Tiền đang nhờ bên giao thu, không tính vào hạn mức nợ. */
  choThuHo?: number;
  diaChi?: string;
  khuVuc?: string;
  phuongXa?: string;
}
export type Phieu = PhieuGiam;
/** Dòng khách từ máy chủ; khách vừa thêm chưa có điểm và ưu đãi của nhóm. */
export type DongKhach = Pick<DoiTac, 'id' | 'ten' | 'sdt' | 'no'> &
  Partial<Pick<DoiTac, 'diem' | 'nhom' | 'nhom_giam' | 'nhom_bang_gia' | 'no_toi_da' | 'cho_thu_ho' | 'dia_chi' | 'khu_vuc' | 'phuong_xa'>>;
export const tuKhach = (k: DongKhach): Khach => ({
  id: k.id,
  ten: k.ten,
  sdt: k.sdt,
  no: k.no,
  diem: k.diem ?? 0,
  nhom: k.nhom,
  giamNhom: Number(k.nhom_giam ?? 0),
  bangGia: k.nhom_bang_gia,
  noToiDa: k.no_toi_da ?? 0,
  choThuHo: k.cho_thu_ho ?? 0,
  diaChi: k.dia_chi,
  khuVuc: k.khu_vuc,
  phuongXa: k.phuong_xa,
});
export interface Tra {
  phuong_thuc: string;
  tai_khoan_id: string | null;
  so_tien: number;
}
export interface HoaDon {
  khoa: string;
  so: number;
  dong: DongGio[];
  khach: Khach | null;
  giam: number;
  giamPt: number | null;
  /** Thu khác gõ thẳng một số, dùng khi không chọn khoản nào. */
  thuKhac: number;
  /** Các khoản thu khác. Chưa có ô này: hóa đơn mới, lấy những khoản đặt sẵn Tự đưa vào phiếu mới. */
  khoan?: KhoanChon[];
  tra: Tra[];
  tuNhap: boolean;
  ghiChu: string;
  bangGia: string;
  /** Khách đang chọn đưa bảng giá riêng của nhóm vào. Đây là bảng giá trước đó, bỏ khách thì quay về. */
  bangGiaTruoc?: string;
  /**
   * Giá trong giỏ chưa phải giá máy chủ của bảng đang chọn. `tu`: bảng giá mà giỏ đang tính theo.
   * `luu`: đã theo bảng đang chọn nhưng lấy từ bản lưu trên máy, vì lúc hỏi thì mất mạng. Vẫn bán được, có mạng thì hỏi lại.
   */
  choGia?: { tu: string; luu?: boolean };
  nguoiBan: string;
  /** Hóa đơn cũ đang sửa; no là phần khách của hóa đơn đó (khach) còn thiếu, thuHo là phần trong đó đang nhờ bên giao thu; cả hai được bỏ ra khi hóa đơn cũ bị hủy. */
  thayCho?: { id: string; ma: string; no?: number; thuHo?: number; khach?: string | null };
  don?: { id: string; ma: string; coc: number };
  giamTay?: boolean;
  /** Chia hai cách trả: người bán đã tự gõ số tiền của cách thứ hai. */
  goHai?: boolean;
  voucher?: Phieu;
  /** Các voucher dùng chung với voucher đầu tiên. */
  voucherThem?: Phieu[];
  kenh?: string;
  diem?: number;
  giao?: Giao;
  /** Nơi giao ghi trên đơn đặt, để điền sẵn hộp Giao hàng. */
  giaoDat?: GiaoDat | null;
  doi?: Doi;
}
export type DonVi = {
  loai?: string;
  don_vi_id: string;
  hang_hoa_id: string;
  don_vi: string;
  quy_doi: string;
  gia_ban: number;
  ton: string;
  nhom_id: string | null;
  ban_duoc?: boolean;
  dat_khach?: string;
  /** Gam một đơn vị cơ bản. */
  trong_luong?: string;
};

export const moi = (so: number): HoaDon => ({
  khoa: khoaNgau(),
  so,
  dong: [],
  khach: null,
  giam: 0,
  giamPt: null,
  thuKhac: 0,
  tra: [{ phuong_thuc: 'tien_mat', tai_khoan_id: null, so_tien: 0 }],
  tuNhap: false,
  ghiChu: '',
  bangGia: '',
  nguoiBan: '',
});
/** Mở lại hóa đơn cũ: tách phần giảm nhờ voucher và nhờ điểm ra khỏi ô Giảm giá, để hai phần đó không biến thành giảm tay. */
export const giamConLai = (
  c: { giam_gia: number; tien_hang: number; diem_dung: number; voucher: Phieu | null; voucher_ds?: { giam_that: number }[] },
  diemGia: number,
) => {
  const voucher =
    c.voucher_ds && c.voucher_ds.length > 1 ? c.voucher_ds.reduce((a, v) => a + v.giam_that, 0) : c.voucher ? giamVoucher(c.voucher, c.tien_hang) : 0;
  return Math.max(0, c.giam_gia - c.diem_dung * diemGia - voucher);
};
export const khoaMoi = () => khoaNgau().slice(0, 8);

/** Tiền giảm tay của một dòng, ở số lượng và đơn giá hiện tại. */
export function giamDongTay(d: Pick<DongGio, 'sl' | 'gia' | 'giam' | 'giamPt' | 'giaBan'>): number {
  const tien = tienDong(d.sl, d.gia);
  if (d.giamPt !== undefined) return phanTram(tien, d.giamPt);
  if (d.giaBan !== undefined) return Math.max(0, tien - tienDong(d.sl, d.giaBan));
  return d.giam;
}

/** Dòng trở lại như chưa ai giảm giá tay: đổi đơn vị, hay thêm một dòng nữa của cùng món. */
export const KHONG_GIAM = { giam: 0, giamPt: undefined, giaBan: undefined, giamTay: undefined } satisfies Partial<DongGio>;

/** Thêm một món vừa quét, vừa chọn, hoặc một dòng của tệp Excel vào giỏ. Không đổi giá, giảm giá, ghi chú thì cộng vào dòng đang có. */
export function themDong(dong: DongGio[], r: HangTim, o: { sl?: number; gia?: number; giam?: number; ghiChu?: string } = {}): DongGio[] {
  const { sl = 1, gia = r.gia_ban, giam = 0 } = o;
  const mau = r.mau_ghi_chu ?? '';
  const ghiChu = o.ghiChu || mau;
  const suaGia = gia !== r.gia_ban;
  const cu =
    suaGia || giam || ghiChu !== mau
      ? -1
      : dong.findIndex(
          (d) => d.dv === r.don_vi_id && !d.lo?.length && !d.suaGia && !giamDongTay(d) && d.ghiChu === (d.mau ?? '') && !d.dongDat && !d.quaKm,
        );
  if (cu >= 0) return dong.map((d, i) => (i === cu ? { ...d, sl: congSl(d.sl, sl) } : d));
  return [...dong, { ...dongMoi(r), sl, gia, giam, ghiChu, ...(suaGia ? { suaGia } : {}), ...(giam ? { giamTay: true } : {}) }];
}
/** Cộng hai số lượng tới 3 số lẻ mà không dính sai số nhị phân. */
export const congSl = (a: number, b: number) => Number((a + b).toPrecision(12));
/** Nút Bớt và phím mũi tên xuống: bớt một, dừng ở 1. Đang bán nửa cân thì giữ nửa cân, không nhảy lên một cân. */
export const botSl = (sl: number) => Math.max(Math.min(1, sl), congSl(sl, -1));
export const dongMoi = (r: HangTim): DongGio => ({
  k: khoaMoi(),
  hang: r.hang_hoa_id,
  dv: r.don_vi_id,
  ma: r.ma,
  ten: r.ten,
  donVi: r.don_vi,
  sl: 1,
  gia: r.gia_ban,
  giam: 0,
  ghiChu: r.mau_ghi_chu ?? '',
  mau: r.mau_ghi_chu ?? '',
  theoDoi: r.theo_doi,
  quyDoi: Number(r.quy_doi),
  goc: r.don_vi_goc,
});
/** Cân nặng cả giỏ, gam. */
export const nangGio = (dong: DongGio[], donVi: DonVi[]) =>
  dong.reduce((a, d) => {
    const u = donVi.find((x) => x.don_vi_id === d.dv);
    return congSl(a, Number((d.sl * (d.quyDoi ?? 1) * Number(u?.trong_luong ?? 0)).toPrecision(12)));
  }, 0);
/** Các món đang đặt quá số còn đặt được: tồn trừ phần khách khác đã đặt. Số theo đơn vị cơ bản, giống máy chủ. */
export function quaConDat(dong: DongGio[], donVi: DonVi[]): { ten: string; con: number; goc: string }[] {
  const can = new Map<string, { d: DongGio; sl: number }>();
  for (const d of dong) can.set(d.hang, { d, sl: congSl(can.get(d.hang)?.sl ?? 0, d.sl * (d.quyDoi ?? 1)) });
  return [...can.values()].flatMap(({ d, sl }) => {
    const u = donVi.find((x) => x.hang_hoa_id === d.hang);
    if (!u || u.loai === 'dich_vu') return [];
    const con = congSl(Number(u.ton), -Number(u.dat_khach ?? 0));
    return sl > con ? [{ ten: d.ten, con: Math.max(0, con), goc: d.goc ?? '' }] : [];
  });
}

export const dsVoucher = (h: Pick<HoaDon, 'voucher' | 'voucherThem'>): Phieu[] => (h.voucher ? [h.voucher, ...(h.voucherThem ?? [])] : []);
/** Vì sao voucher chưa giảm được cho giỏ này; trống là dùng được. */
function vuongVoucher(v: Phieu, tienHang: number, gio: DongKM[]): string {
  if (tienHang < v.don_tu) return 'chưa đủ tiền hàng';
  if (!v.hang_ids?.length && !v.nhom_ids?.length) return '';
  return gio.some((d) => !d.qua && (v.hang_ids?.includes(d.hang) || (d.nhom && v.nhom_ids?.includes(d.nhom)))) ? '' : 'cần có hàng của đợt này';
}
const giamDat = (d: DongGio) => (d.dongDat ? giamTheoSl(d.dongDat.giam, d.sl, d.dongDat.sl) : 0);
/** Giỏ hàng theo hình dạng mà phép tính khuyến mại cần. */
export const gioKm = (h: Pick<HoaDon, 'dong'>, donVi: DonVi[]): DongKM[] =>
  h.dong.map((d) => {
    const u = donVi.find((x) => x.don_vi_id === d.dv);
    return {
      hang: d.hang,
      nhom: u?.nhom_id,
      dv: d.dv,
      soLuong: d.sl,
      quyDoi: u?.quy_doi ?? 1,
      donGia: d.gia,
      giamTay: giamDongTay(d) || d.giamTay || giamDat(d) ? 1 : 0,
      qua: !!d.quaKm,
    };
  });

/**
 * Tính cả hóa đơn: giảm tay, hoặc khuyến mại đang chạy nếu người bán không giảm tay. Máy chủ tính lại để kiểm.
 * `tuDong`: các khoản thu khác tự đưa vào hóa đơn mới; người bán đã đụng tới ô Thu khác thì thôi.
 */
export function tinh(h: HoaDon, kms: KhuyenMai[], donVi: DonVi[], diemGia: number, tuDong: KhoanChon[] = []) {
  const chonKhoan = h.khoan ?? (h.dong.length && !h.thuKhac ? tuDong : []);
  const gio = gioKm(h, donVi);
  const km = giamTheoDong(gio, kms);
  const giamDong = h.dong.map((d, i) => (d.quaKm ? tienDong(d.sl, d.gia) : giamDongTay(d) || giamDat(d) || km[i]!.giam));
  const dong = h.dong.map((d, i) => ({ soLuong: d.sl, donGia: d.gia, giamGia: giamDong[i]! }));
  const vouchers = dsVoucher(h);
  const chung = {
    giamDong,
    tenKm: km.map((k, i) => h.dong[i]!.quaKm?.ten ?? k.ten),
    kmHd: '',
    giamVoucher: 0,
    /** Từng voucher: giảm được bao nhiêu, hoặc vì sao chưa giảm được. */
    voucher: vouchers.map((v) => ({ ma: v.ma, giam: 0, vuong: '' })),
    giamNhom: 0,
    diem: 0,
  };
  try {
    const hang = tinhHoaDon(dong).tienHang;
    let giam = h.giamPt !== null ? phanTram(hang, h.giamPt) : h.giam;
    if (!h.giamTay) {
      const k = giamTheoHoaDon(hang, kms);
      if (k.giam > giam) [giam, chung.kmHd] = [k.giam, k.ten];
      if (h.khach?.giamNhom) chung.giamNhom = Math.min(phanTram(hang, h.khach.giamNhom), hang - giam);
      giam += chung.giamNhom;
    }
    chung.voucher = vouchers.map((v) => ({ ma: v.ma, giam: 0, vuong: vuongVoucher(v, hang, gio) }));
    const dung = vouchers.filter((_, i) => !chung.voucher[i]!.vuong);
    for (const [i, g] of chiaVoucher(dung, hang, hang - giam).entries()) chung.voucher[vouchers.indexOf(dung[i]!)]!.giam = g;
    chung.giamVoucher = chung.voucher.reduce((a, v) => a + v.giam, 0);
    giam += chung.giamVoucher;
    // Điểm dùng không quá số khách có và không quá số tiền còn lại.
    if (h.diem && diemGia) chung.diem = Math.min(h.diem, h.khach?.diem ?? 0, diemToiDa(hang - giam, diemGia));
    giam += chung.diem * diemGia;
    const khoan = tinhKhoan(chonKhoan, hang - giam);
    const thuKhac = congKhoan(khoan, 'thu_khac', h.thuKhac);
    return { ...tinhHoaDon(dong, giam, thuKhac), ...chung, giam, khoan, chonKhoan, thuKhac, loi: '' };
  } catch (e) {
    const thanh = dong.map((d) => tienDong(d.soLuong, d.donGia) - d.giamGia);
    return {
      ...chung,
      dong: thanh.map((thanhTien) => ({ thanhTien, giamPhanBo: 0 })),
      tienHang: thanh.reduce((a, t) => a + Math.max(0, t), 0),
      tong: 0,
      giam: h.giam,
      khoan: [] as KhoanPhuPhieu[],
      chonKhoan,
      thuKhac: h.thuKhac,
      loi: (e as Error).message,
    };
  }
}

// ---------------------------------------------------------------- khách và bảng giá
/** Đang chờ giá của máy chủ: tiền trên màn chưa dùng được. */
export const dangChoGia = (x: Pick<HoaDon, 'choGia'>) => !!x.choGia && !x.choGia.luu;
/** Giá trong giỏ không còn chắc nữa: hỏi lại máy chủ rồi mới bán. */
export const hoiLaiGia = (x: HoaDon): HoaDon => ({ ...x, choGia: dangChoGia(x) ? x.choGia : { tu: x.bangGia } });
const doiBang = (x: HoaDon, bangGia: string): HoaDon => ({ ...(bangGia === x.bangGia || !x.dong.length ? x : hoiLaiGia(x)), bangGia });
/** Người bán tự chọn bảng giá: từ đó bảng giá không đi theo khách nữa. */
export const chonBangGia = (x: HoaDon, bangGia: string): HoaDon => ({ ...doiBang(x, bangGia), bangGiaTruoc: undefined });
/**
 * Chọn, đổi hoặc bỏ khách. Bảng giá của nhóm đi theo khách: bỏ khách, hay đổi sang khách không có bảng riêng, thì quay về bảng trước đó.
 * Điểm định dùng và việc nhờ bên giao thu tiền cũng là của khách cũ.
 */
export function doiKhach(x: HoaDon, khach: Khach | null): HoaDon {
  const truoc = x.bangGiaTruoc ?? x.bangGia;
  const rieng = khach?.bangGia;
  return {
    ...doiBang(x, rieng || truoc),
    khach,
    diem: 0,
    bangGiaTruoc: rieng ? truoc : undefined,
    ...(khach || !x.giao ? {} : { giao: { ...x.giao, thu_ho: false } }),
  };
}
/**
 * Ghi giá vừa lấy được của `bangGia` vào giỏ. Trong lúc chờ đã đổi sang bảng khác thì bỏ lượt này, giá đúng về ở lượt sau.
 * `luu`: giá lấy từ bản lưu trên máy, nên còn phải hỏi lại khi có mạng.
 */
export function apGia(
  x: HoaDon,
  bangGia: string,
  donVi: Pick<DonVi, 'don_vi_id' | 'gia_ban'>[],
  hangDaHoi: ReadonlySet<string>,
  luu = false,
): HoaDon {
  if (!x.choGia || x.bangGia !== bangGia) return x;
  const gia = new Map(donVi.map((u) => [u.don_vi_id, u.gia_ban]));
  const du = x.dong.every((d) => hangDaHoi.has(d.hang));
  return {
    ...x,
    dong: x.dong.map((d) => (d.suaGia ? d : { ...d, gia: gia.get(d.dv) ?? d.gia })),
    choGia: !du ? x.choGia : luu ? { tu: bangGia, luu } : undefined,
  };
}
/** Không lấy được giá của bảng vừa chọn: trả ô Bảng giá về bảng mà giỏ đang tính theo, để tên bảng giá và tiền luôn khớp nhau. */
export const boGia = (x: HoaDon, bangGia: string): HoaDon =>
  x.choGia && x.bangGia === bangGia ? { ...x, bangGia: x.choGia.tu, choGia: undefined } : x;
/** Dấu của một hóa đơn, không kể đơn giá vì đơn giá do máy chủ đổi. Khác dấu là người bán vừa sửa gì đó. */
export const dauHoaDon = (x: HoaDon) => JSON.stringify({ ...x, choGia: undefined, dong: x.dong.map((d) => ({ ...d, gia: 0 })) });
/** Giá từng dòng của một hóa đơn đang mở ở quầy, để so trước và sau khi tra lại giá. */
export const dayGia = (ds: HoaDon[], khoa: string) =>
  ds
    .find((x) => x.khoa === khoa)
    ?.dong.map((d) => d.gia)
    .join();
/** Giá đang bán của dòng này nếu khác giá đã vào giỏ. Dòng người bán tự sửa giá, hàng tặng, hàng của đơn đặt thì không so. */
export function giaVuaDoi(d: DongGio, donVi: Pick<DonVi, 'don_vi_id' | 'gia_ban'>[]): number | null {
  if (d.suaGia || d.quaKm || d.dongDat) return null;
  const nay = donVi.find((u) => u.don_vi_id === d.dv)?.gia_ban;
  return nay === undefined || nay === d.gia ? null : nay;
}

/** Nợ của khách đang chọn trước khi tính hóa đơn này. Đang sửa hóa đơn cũ thì bỏ phần nợ của hóa đơn cũ ra, nhưng chỉ khi vẫn là khách đó: đổi sang khách khác thì nợ cũ không nằm trong sổ của người mới. */
export const noTruocHoaDon = (h: Pick<HoaDon, 'khach' | 'thayCho'>): number =>
  (h.khach?.no ?? 0) - (h.khach && h.khach.id === h.thayCho?.khach ? (h.thayCho.no ?? 0) : 0);

/** Ghi thêm `them` đồng khách tự nợ thì có vượt hạn mức không. Tiền nhờ bên giao thu, ở hóa đơn này hay các đơn đang giao, không tính vào. */
export function quaHanMuc(h: Pick<HoaDon, 'khach' | 'thayCho'>, them: number): boolean {
  const k = h.khach;
  if (!k?.noToiDa || them <= 0) return false;
  const cho = (k.choThuHo ?? 0) - (k.id === h.thayCho?.khach ? (h.thayCho.thuHo ?? 0) : 0);
  return noHanMuc(noTruocHoaDon(h), cho) + them > k.noToiDa;
}
