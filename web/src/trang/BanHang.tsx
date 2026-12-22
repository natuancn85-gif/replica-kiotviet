import {
  ArrowLeftRight,
  Banknote,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Keyboard,
  LayoutGrid,
  LogOut,
  Menu,
  NotebookPen,
  Plus,
  Printer,
  QrCode,
  Settings2,
  Ticket,
  Trash2,
  Truck,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { giamTheoDong, giamTheoHoaDon, giamVoucher, type KhuyenMai } from '../../../shared/khuyen-mai.ts';
import { phanTram, tienDong, tinhHoaDon, tinhThanhToan } from '../../../shared/tinh.ts';
import { doiChiNhanh, gio, gui, lay, layChiNhanh, LoiApi, PHUONG_THUC, soLe, thamSo, useTai, vnd, type Dong } from '../api.ts';
import { inChungTu, inPhieu, mauIn } from '../in.ts';
import { boCho, danhMuc, guiCho, themCho, useCho1, useMang, xoaNho } from '../mat-mang.ts';
import { bao, baoLoi, GoiY, Hop, O, OSo, Tich, useCo, useLenh, useToi, veHang, XacNhan, type HangTim } from '../ui.tsx';
import { tkNhan } from '../qr.ts';
import { HopChonHD, HopGiao, HopQr, KhoiDoi, moDoi, tinhDoi, TomGiao, type Doi, type Giao } from './BanThem.tsx';
import { FormDoiTac } from './DoiTac.tsx';
import { guiChon, NutLo, tongLo, type LoDong } from './Lo.tsx';
import { HopCa } from './Ca.tsx';

interface DongGio {
  k: string;
  hang: string;
  dv: string;
  ma: string;
  ten: string;
  donVi: string;
  sl: number;
  gia: number;
  giam: number;
  suaGia?: boolean;
  giamTay?: boolean;
  ghiChu: string;
  theoDoi?: string;
  quyDoi?: number;
  lo?: LoDong[] | null;
  dongDat?: { id: string; sl: number; giam: number };
}
interface Khach {
  id: string;
  ten: string;
  sdt: string;
  no: number;
  diem?: number;
  nhom?: string;
  giamNhom?: number;
  bangGia?: string | null;
  noToiDa?: number;
  diaChi?: string;
}
interface Phieu {
  ma: string;
  kieu: string;
  giam: number;
  giam_toi_da: number;
  don_tu: number;
}
const tuKhach = (k: Dong): Khach => ({
  id: k.id,
  ten: k.ten,
  sdt: k.sdt,
  no: k.no,
  diem: k.diem ?? 0,
  nhom: k.nhom,
  giamNhom: Number(k.nhom_giam ?? 0),
  bangGia: k.nhom_bang_gia,
  noToiDa: k.no_toi_da ?? 0,
  diaChi: k.dia_chi,
});
interface Tra {
  phuong_thuc: string;
  tai_khoan_id: string | null;
  so_tien: number;
}
interface HoaDon {
  khoa: string;
  so: number;
  dong: DongGio[];
  khach: Khach | null;
  giam: number;
  giamPt: number | null;
  thuKhac: number;
  tra: Tra[];
  tuNhap: boolean;
  ghiChu: string;
  bangGia: string;
  nguoiBan: string;
  thayCho?: { id: string; ma: string };
  don?: { id: string; ma: string; coc: number };
  giamTay?: boolean;
  voucher?: Phieu;
  kenh?: string;
  diem?: number;
  giao?: Giao;
  doi?: Doi;
}
type DonVi = { don_vi_id: string; hang_hoa_id: string; don_vi: string; quy_doi: string; gia_ban: number; ton: string; nhom_id: string | null };

const moi = (so: number): HoaDon => ({
  khoa: crypto.randomUUID(),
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
const khoaMoi = () => crypto.randomUUID().slice(0, 8);

/** Tính cả hóa đơn: giảm tay, hoặc khuyến mại đang chạy nếu người bán không giảm tay. Máy chủ tính lại để kiểm. */
function tinh(h: HoaDon, kms: KhuyenMai[], donVi: DonVi[], diemGia: number) {
  const giamDat = (d: DongGio) => (d.dongDat ? Math.floor((d.dongDat.giam * d.sl) / d.dongDat.sl) : 0);
  const km = giamTheoDong(
    h.dong.map((d) => {
      const u = donVi.find((x) => x.don_vi_id === d.dv);
      return {
        hang: d.hang,
        nhom: u?.nhom_id,
        soLuong: d.sl,
        quyDoi: u?.quy_doi ?? 1,
        donGia: d.gia,
        giamTay: d.giam || d.giamTay || giamDat(d) ? 1 : 0,
      };
    }),
    kms,
  );
  const giamDong = h.dong.map((d, i) => d.giam || giamDat(d) || km[i]!.giam);
  const dong = h.dong.map((d, i) => ({ soLuong: d.sl, donGia: d.gia, giamGia: giamDong[i]! }));
  const chung = { giamDong, tenKm: km.map((k) => k.ten), kmHd: '', giamVoucher: 0, giamNhom: 0, diem: 0 };
  try {
    const hang = tinhHoaDon(dong).tienHang;
    let giam = h.giamPt !== null ? phanTram(hang, h.giamPt) : h.giam;
    if (!h.giamTay) {
      const k = giamTheoHoaDon(hang, kms);
      if (k.giam > giam) [giam, chung.kmHd] = [k.giam, k.ten];
      if (h.khach?.giamNhom) chung.giamNhom = Math.min(phanTram(hang, h.khach.giamNhom), hang - giam);
      giam += chung.giamNhom;
    }
    if (h.voucher && hang >= h.voucher.don_tu) chung.giamVoucher = Math.min(giamVoucher(h.voucher, hang), hang - giam);
    giam += chung.giamVoucher;
    // Điểm dùng không quá số khách có và không quá số tiền còn lại.
    if (h.diem && diemGia) chung.diem = Math.min(h.diem, h.khach?.diem ?? 0, Math.floor((hang - giam) / diemGia));
    giam += chung.diem * diemGia;
    return { ...tinhHoaDon(dong, giam, h.thuKhac), ...chung, giam, loi: '' };
  } catch (e) {
    const thanh = dong.map((d) => tienDong(d.soLuong, d.donGia) - d.giamGia);
    return {
      ...chung,
      dong: thanh.map((thanhTien) => ({ thanhTien, giamPhanBo: 0 })),
      tienHang: thanh.reduce((a, t) => a + Math.max(0, t), 0),
      tong: 0,
      giam: h.giam,
      loi: (e as Error).message,
    };
  }
}

/** Các mệnh giá khách hay đưa: đúng số, rồi làm tròn lên từng nấc. */
const menhGia = (tong: number) =>
  [...new Set([tong, ...[1000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].map((m) => Math.ceil(tong / m) * m)])]
    .filter((x) => x > 0)
    .slice(0, 6);

export default function BanHang() {
  const toi = useToi();
  const co = useCo();
  const tl = toi.thiet_lap;
  const kho = `sq.nhap.${toi.id}.${layChiNhanh()}`;
  const [ds, datDs] = useState<HoaDon[]>(() => {
    try {
      const x = JSON.parse(localStorage.getItem(kho) ?? '[]') as HoaDon[];
      if (x.length) return x;
    } catch {
      /* nháp hỏng thì bắt đầu lại */
    }
    return [moi(1)];
  });
  const [dang, datDang] = useState(ds[0]!.khoa);
  const h = ds.find((x) => x.khoa === dang) ?? ds[0]!;
  const doi = (f: (x: HoaDon) => HoaDon, khoa = h.khoa) => datDs((a) => a.map((x) => (x.khoa === khoa ? f(x) : x)));
  useEffect(() => localStorage.setItem(kho, JSON.stringify(ds)), [ds, kho]);

  const oTim = useRef<HTMLInputElement>(null);
  const oKhach = useRef<HTMLInputElement>(null);
  const [luoi, datLuoi] = useState(() => localStorage.getItem('sq.luoi') === '1');
  const [tuIn, datTuIn] = useState(() => (localStorage.getItem('sq.tu_in') ?? (toi.thiet_lap.in_tu_dong ? '1' : '0')) === '1');
  const [menu, datMenu] = useState(false);
  const [hop, datHop] = useState<
    | null
    | 'xn'
    | 'qr'
    | 'giao'
    | 'doi'
    | 'phim'
    | 'giam'
    | 'ca'
    | 'khach'
    | 'dat'
    | 'cho'
    | 'voucher'
    | { loai: 'gia' | 'ghi'; k: string }
    | { loai: 'dong'; khoa: string }
  >(null);
  const [tenKhach, datTenKhach] = useState('');
  const lenh = useLenh();
  const { data: bangGia } = useTai<{ id: string; ten: string }[]>('/api/bang-gia');
  const { data: nguoi } = useTai<{ id: string; ten: string }[]>('/api/nguoi-dung/ten');
  const { data: taiKhoan } = useTai<Dong[]>('/api/tai-khoan-quy');

  const { data: kms } = useTai<KhuyenMai[]>('/api/khuyen-mai/dang-chay');

  // Mất mạng: hóa đơn vào hàng đợi trên máy, có mạng thì tự gửi.
  const khoCho = `sq.cho.${toi.id}.${layChiNhanh()}`;
  const cho = useCho1(khoCho);
  const mang = useMang();
  const guiHet = async () => {
    const ma = await guiCho(khoCho, (b) => gui('/api/ban-hang', b));
    if (ma.length) bao(`Đã gửi ${ma.length} hóa đơn bán lúc mất mạng: ${ma.join(', ')}`);
  };
  const dsBangGia = bangGia?.map((b) => b.id).join();
  useEffect(() => {
    if (dsBangGia === undefined) return;
    const nap = async () => {
      if (!navigator.onLine) return;
      for (const u of danhMuc(dsBangGia ? dsBangGia.split(',') : [])) await lay(u).catch(() => undefined);
    };
    void nap();
    const t = setInterval(() => void nap(), 10 * 60_000);
    return () => clearInterval(t);
  }, [dsBangGia]);
  useEffect(() => {
    if (cho.some((c) => !c.loi)) void guiHet();
    const t = setInterval(() => cho.some((c) => !c.loi) && void guiHet(), 20_000);
    return () => clearInterval(t);
  }, [mang, cho.length]);

  // Đơn vị, giá, tồn hiện hành của hàng trong giỏ.
  const [donVi, datDonVi] = useState<DonVi[]>([]);
  const hangTrongGio = [...new Set(h.dong.map((d) => d.hang))].sort().join();
  const napDonVi = async (bg = h.bangGia, khoa = h.khoa, apGia = false) => {
    if (!hangTrongGio) return datDonVi([]);
    try {
      const r = await gui<DonVi[]>('/api/hang-hoa/don-vi', { hang: hangTrongGio.split(','), bang_gia_id: bg || null });
      datDonVi(r);
      if (apGia)
        doi((x) => ({ ...x, dong: x.dong.map((d) => (d.suaGia ? d : { ...d, gia: r.find((v) => v.don_vi_id === d.dv)?.gia_ban ?? d.gia })) }), khoa);
    } catch (e) {
      baoLoi(e);
    }
  };
  useEffect(() => void napDonVi(), [hangTrongGio, h.bangGia, h.khoa]);

  // Mở hóa đơn cũ để sửa hoặc sao chép: /ban-hang?sua=id | ?chep=id
  const [ts, datTs] = useSearchParams();
  useEffect(() => {
    const id = ts.get('sua') ?? ts.get('chep') ?? ts.get('don') ?? ts.get('doi');
    if (!id) return;
    const laSua = !!ts.get('sua');
    const laDon = !!ts.get('don');
    const laDoi = !!ts.get('doi');
    datTs({}, { replace: true });
    lay(`/api/chung-tu/${id}`)
      .then(async (c) => {
        // Khách lấy lại từ danh sách để có đủ điểm, nhóm, hạn mức nợ.
        const k = c.doi_tac_id
          ? (
              await lay<{ dong: Dong[] }>(`/api/doi-tac?${thamSo({ loai: 'khach', q: c.doi_tac_ma, trang_thai: 'tat_ca', co: 50 })}`).catch(
                () => null,
              )
            )?.dong.find((d) => d.id === c.doi_tac_id)
          : undefined;
        const x: HoaDon = {
          ...moi(0),
          dong: c.dong.map((d: Dong) => ({
            k: khoaMoi(),
            hang: d.hang_hoa_id,
            dv: d.don_vi_id,
            ma: d.ma,
            ten: d.ten,
            donVi: d.ten_don_vi,
            sl: Number(d.so_luong),
            gia: d.don_gia,
            giam: d.giam_gia,
            suaGia: true,
            giamTay: laSua,
            ghiChu: d.ghi_chu,
            theoDoi: d.theo_doi,
            quyDoi: Number(d.quy_doi),
            lo: laSua ? d.lo?.map((l: Dong) => ({ ...l, so_luong: Number(l.so_luong) })) : null,
          })),
          khach: k ? tuKhach(k) : c.doi_tac_id ? { id: c.doi_tac_id, ten: c.doi_tac, sdt: c.doi_tac_sdt, no: c.doi_tac_no } : null,
          kenh: c.kenh || undefined,
          giam: c.giam_gia,
          giamTay: laSua || c.giam_gia > 0,
          thuKhac: c.phu_phi,
          ghiChu: c.ghi_chu,
          bangGia: c.bang_gia_id ?? '',
          nguoiBan: laSua ? c.nguoi_ban_id : '',
          ...(laSua
            ? {
                thayCho: { id: c.id, ma: c.ma },
                tuNhap: true,
                tra: c.quy
                  .filter((q: Dong) => q.chieu === 'thu')
                  .map((q: Dong) => ({ phuong_thuc: q.phuong_thuc, tai_khoan_id: q.tai_khoan_id, so_tien: q.so_tien })),
              }
            : {}),
        };
        if (!x.tra.length) x.tra = moi(0).tra;
        if (laSua && c.diem_dung) {
          x.giam = Math.max(0, x.giam - c.diem_dung * tl.diem_gia);
          x.diem = c.diem_dung;
          if (x.khach) x.khach.diem = (x.khach.diem ?? 0) + c.diem_dung;
        }
        if (laSua && c.giao)
          x.giao = {
            doi_tac_id: c.giao.doi_tac_id ?? '',
            ten: c.giao.doi_tac ?? '',
            nguoi_nhan: c.giao.nguoi_nhan,
            sdt: c.giao.sdt,
            dia_chi: c.giao.dia_chi,
            phi: c.giao.phi,
            thu_ho: c.giao.thu_ho > 0,
            hen_giao: c.giao.hen_giao ?? '',
            ma_van_don: c.giao.ma_van_don,
            ghi_chu: c.giao.ghi_chu,
          };
        if (laDoi) Object.assign(x, { dong: [], giam: 0, giamTay: false, thuKhac: 0, ghiChu: '', doi: moDoi(c) });
        if (laDon) {
          x.don = { id: c.id, ma: c.ma, coc: c.coc_con };
          x.dong = x.dong
            .map((d, i) => {
              const g = c.dong[i];
              return { ...d, giam: 0, sl: Number(g.so_luong) - Number(g.so_da_tra), dongDat: { id: g.id, sl: Number(g.so_luong), giam: g.giam_gia } };
            })
            .filter((d) => d.sl > 0);
          x.giam = Math.max(0, c.giam_gia - c.tra.filter((t: Dong) => t.trang_thai !== 'huy').reduce((a: number, t: Dong) => a + t.giam_gia, 0));
          x.giamTay = x.giam > 0;
        }
        datDs((a) => {
          const con = a.filter((y) => (y.dong.length || y.khach || y.doi) && !(x.don && y.don?.id === x.don.id));
          return [...con, { ...x, so: Math.max(0, ...con.map((y) => y.so)) + 1 }];
        });
        datDang(x.khoa);
      })
      .catch(baoLoi);
  }, [ts]);

  const kq = useMemo(() => tinh(h, kms ?? [], donVi, tl.diem_gia), [h, kms, donVi, tl.diem_gia]);
  const tra0 = h.doi ? tinhDoi(h.doi, h.khach?.no ?? 0) : null;
  const truCoc = Math.min(h.don?.coc ?? 0, kq.tong);
  const phaiThu = kq.tong - truCoc;
  const mot = h.tra.length === 1;
  // Chưa gõ tay thì coi như khách trả đúng số.
  const tra = h.tuNhap || !mot ? h.tra : [{ ...h.tra[0]!, so_tien: phaiThu }];
  let tt = { khachDua: tra.reduce((a, t) => a + t.so_tien, 0), thua: 0, daTra: 0 };
  let loiTra = '';
  try {
    tt = tinhThanhToan(
      phaiThu,
      tra.map((t) => ({ phuongThuc: t.phuong_thuc, soTien: t.so_tien })),
    );
  } catch (e) {
    loiTra = (e as Error).message;
  }
  const no = phaiThu - tt.daTra;
  const chenh = tra0 ? kq.tong - h.doi!.ghiNo - tra0.hoan : 0;
  const quaNo = !!h.khach?.noToiDa && no > 0 && !tra0 && h.khach.no + no > h.khach.noToiDa;
  const ck = h.doi
    ? h.tra[0]!.phuong_thuc === 'chuyen_khoan' && chenh > 0
      ? { tk: h.tra[0]!.tai_khoan_id, tien: chenh }
      : null
    : (tra.filter((t) => t.phuong_thuc === 'chuyen_khoan' && t.so_tien > 0).map((t) => ({ tk: t.tai_khoan_id, tien: t.so_tien }))[0] ?? null);
  const tkQr = ck ? tkNhan(taiKhoan, ck.tk) : undefined;

  const themHang = (r: HangTim) => {
    doi((x) => {
      // Quét đúng số serial hoặc số lô thì ghi luôn vào dòng hàng.
      if (r.lo) {
        const i = x.dong.findIndex((d) => d.dv === r.don_vi_id && (d.lo?.length || r.theo_doi === 'serial'));
        const co_ = x.dong[i]?.lo ?? [];
        if (r.theo_doi === 'serial' && x.dong.some((d) => d.lo?.some((l) => l.id === r.lo!.id)))
          return (setTimeout(() => bao(`Serial ${r.lo!.so_lo} đã có trong hóa đơn`)), x);
        const lo = co_.some((l) => l.id === r.lo!.id)
          ? co_.map((l) => (l.id === r.lo!.id ? { ...l, so_luong: l.so_luong + Number(r.quy_doi) } : l))
          : [...co_, { ...r.lo, so_luong: Number(r.quy_doi) }];
        if (i >= 0) return { ...x, dong: x.dong.map((d, j) => (j === i ? { ...d, lo, sl: tongLo(lo) / Number(r.quy_doi) } : d)) };
        return {
          ...x,
          dong: [
            ...x.dong,
            {
              k: khoaMoi(),
              hang: r.hang_hoa_id,
              dv: r.don_vi_id,
              ma: r.ma,
              ten: r.ten,
              donVi: r.don_vi,
              sl: 1,
              gia: r.gia_ban,
              giam: 0,
              ghiChu: '',
              theoDoi: r.theo_doi,
              quyDoi: Number(r.quy_doi),
              lo,
            },
          ],
        };
      }
      const cu = x.dong.findIndex((d) => d.dv === r.don_vi_id && !d.lo?.length && !d.suaGia && !d.giam && !d.ghiChu && !d.dongDat);
      if (cu >= 0) return { ...x, dong: x.dong.map((d, i) => (i === cu ? { ...d, sl: d.sl + 1 } : d)) };
      return {
        ...x,
        dong: [
          ...x.dong,
          {
            k: khoaMoi(),
            hang: r.hang_hoa_id,
            dv: r.don_vi_id,
            ma: r.ma,
            ten: r.ten,
            donVi: r.don_vi,
            sl: 1,
            gia: r.gia_ban,
            giam: 0,
            ghiChu: '',
            theoDoi: r.theo_doi,
            quyDoi: Number(r.quy_doi),
          },
        ],
      };
    });
    oTim.current?.focus();
  };
  const chonKhach = (k: Dong) => {
    const kh = tuKhach(k);
    doi((x) => ({ ...x, khach: kh, diem: 0, ...(kh.bangGia ? { bangGia: kh.bangGia } : {}) }));
    if (kh.bangGia && kh.bangGia !== h.bangGia) void napDonVi(kh.bangGia, h.khoa, true);
  };
  const suaDong = (k: string, o: Partial<DongGio>) => doi((x) => ({ ...x, dong: x.dong.map((d) => (d.k === k ? { ...d, ...o } : d)) }));
  const themTab = () => {
    const x = moi(Math.max(0, ...ds.map((y) => y.so)) + 1);
    datDs([...ds, x]);
    datDang(x.khoa);
    setTimeout(() => oTim.current?.focus());
  };
  const dongTab = (khoa: string) => {
    const con = ds.filter((x) => x.khoa !== khoa);
    const sau = con.length ? con : [moi(1)];
    datDs(sau);
    if (khoa === h.khoa) datDang(sau[sau.length - 1]!.khoa);
  };

  // Đơn đặt chỉ giữ phần giảm tay; khuyến mại tính lúc giao.
  const datGoc = h.dong.reduce((a, d) => a + tienDong(d.sl, d.gia) - d.giam, 0);
  const datGiam = h.giamPt !== null ? phanTram(datGoc, h.giamPt) : h.giam;
  const phieuTam = () => ({
    loai: 'HD',
    ma: 'Tạm tính',
    tru_coc: truCoc,
    khuyen_mai: [...new Set([...kq.tenKm, kq.kmHd, kq.giamNhom ? `Nhóm ${h.khach!.nhom}` : '', kq.giamVoucher ? `Voucher ${h.voucher!.ma}` : ''])]
      .filter(Boolean)
      .join(', '),
    doi_tac: h.khach?.ten,
    doi_tac_sdt: h.khach?.sdt,
    nguoi_tao: toi.ten,
    tien_hang: kq.tienHang,
    giam_gia: kq.giam,
    phu_phi: h.thuKhac,
    tong: kq.tong,
    ghi_chu: h.ghiChu,
    kenh: h.kenh,
    diem_dung: kq.diem,
    giao: h.giao && { ...h.giao, doi_tac: h.giao.ten, thu_ho: h.giao.thu_ho ? Math.max(0, no) : 0 },
    dong: h.dong.map((d, i) => ({
      ten: d.ten,
      ten_don_vi: d.donVi,
      so_luong: d.sl,
      ma: d.ma,
      don_gia: d.gia,
      giam_gia: kq.giamDong[i],
      thanh_tien: kq.dong[i]?.thanhTien,
      ghi_chu: d.ghiChu,
      theo_doi: d.theoDoi,
      lo: d.lo?.length ? d.lo : null,
    })),
  });

  const thanhToan = (daHoi = false) =>
    lenh.chay(async () => {
      if (h.doi && !h.doi.dong.some((d) => d.sl)) throw new Error('Chưa gõ số lượng hàng khách trả lại');
      if (!h.dong.length) throw new Error('Chưa có hàng nào trong hóa đơn');
      if (h.dong.some((d) => !d.sl)) throw new Error('Có dòng số lượng bằng 0');
      if (kq.loi || loiTra) throw new Error(kq.loi || loiTra);
      for (const d of h.dong) {
        const can = Math.round(d.sl * (d.quyDoi ?? 1) * 1000) / 1000;
        if (d.theoDoi === 'serial' && tongLo(d.lo) !== can)
          throw new Error(`${d.ten}: cần chọn đủ ${soLe(can)} serial, mới chọn ${soLe(tongLo(d.lo))}`);
        if (d.lo?.length && tongLo(d.lo) !== can)
          throw new Error(`${d.ten}: số lượng theo lô là ${soLe(tongLo(d.lo))}, dòng hàng là ${soLe(can)}. Hãy chọn lại lô`);
      }
      if (tl.xac_nhan_ban && !daHoi) return datHop('xn');
      if (h.doi) return doiHang();
      if (no > 0 && !h.khach) throw new Error('Khách lẻ phải trả đủ tiền. Muốn ghi nợ thì chọn khách hàng');
      const than = {
        khoa_lap: h.khoa,
        khach_id: h.khach?.id ?? null,
        nguoi_ban_id: h.nguoiBan || null,
        bang_gia_id: h.bangGia || null,
        giam_gia: kq.giam,
        thu_khac: h.thuKhac,
        ghi_chu: h.ghiChu,
        thay_cho_id: h.thayCho?.id ?? null,
        don_dat_id: h.don?.id ?? null,
        voucher: kq.giamVoucher ? h.voucher!.ma : null,
        kenh: h.kenh ?? '',
        diem_dung: kq.diem,
        giao: h.giao
          ? { ...h.giao, doi_tac_id: h.giao.doi_tac_id || null, hen_giao: h.giao.hen_giao || null, thu_ho: h.giao.thu_ho && no > 0, ten: undefined }
          : null,
        thanh_toan: tra.filter((t) => t.so_tien > 0),
        dong: h.dong.map((d, i) => ({
          don_vi_id: d.dv,
          dong_dat_id: d.dongDat?.id ?? null,
          so_luong: d.sl,
          don_gia: d.gia,
          giam_gia: kq.giamDong[i],
          ghi_chu: d.ghiChu,
          lo: guiChon(d.lo),
        })),
      };
      const luc = new Date().toISOString();
      const r: { id?: string; ma: string; da_co?: boolean; choGui?: boolean } = await gui('/api/ban-hang', than).catch((e: LoiApi) => {
        if (e.ma !== 0) throw e;
        if (h.thayCho || h.don || than.voucher || than.giao || than.diem_dung)
          throw new Error(
            'Đang mất mạng. Sửa hóa đơn, giao hàng, dùng voucher, trả bằng điểm phải có mạng. Hóa đơn vẫn còn trên máy, có mạng lại thì bấm Thanh toán lần nữa',
          );
        // Cùng khóa lập nên dù lần gửi vừa rồi đã tới máy chủ thì cũng không ghi hai lần.
        themCho(khoCho, { khoa: h.khoa, body: { ...than, mat_mang_luc: luc }, hd: h, tong: kq.tong, luc });
        return { ma: 'chờ gửi', choGui: true };
      });
      const ban = {
        ...phieuTam(),
        ma: 'Chờ gửi lên máy chủ',
        thoi_gian: luc,
        khach_dua: tt.khachDua,
        da_tra: tt.daTra,
        nguoi_ban: nguoi?.find((n) => n.id === h.nguoiBan)?.ten ?? toi.ten,
      };
      if (r.da_co) baoLoi(new Error(`Hóa đơn này đã được ghi từ lần bấm trước, mã ${r.ma}. Nếu bạn vừa sửa giỏ hàng, hãy mở ${r.ma} để chỉnh lại`));
      else if (r.choGui)
        bao(`Đang mất mạng. Đã giữ hóa đơn ${vnd(kq.tong)} đ trên máy, có mạng sẽ tự gửi${tt.thua ? `. Tiền thừa ${vnd(tt.thua)} đ` : ''}`);
      else
        bao(
          `Đã bán ${r.ma}, ${vnd(kq.tong)} đ${tt.thua ? `. Tiền thừa ${vnd(tt.thua)} đ` : ''}${no ? `. ${h.giao?.thu_ho ? 'Bên giao thu hộ' : 'Còn nợ'} ${vnd(no)} đ` : ''}`,
        );
      await xongPhieu(() => (r.id ? lay(`/api/chung-tu/${r.id}`) : Promise.resolve(ban)).then((p) => inChungTu(p, tl)));
    });
  const xongPhieu = async (viecIn: () => Promise<unknown>) => {
    if (ds.length === 1) {
      const x = moi(1);
      datDs([x]);
      datDang(x.khoa);
    } else dongTab(h.khoa);
    datNapLuoi((n) => n + 1);
    if (tuIn) await viecIn().catch(baoLoi);
    oTim.current?.focus();
  };
  const doiHang = async () => {
    const d = h.doi!;
    if (d.ghiNo && !h.khach) throw new Error('Khách lẻ phải trả đủ tiền');
    const r = await gui<{ tra: Dong; ban: Dong }>('/api/doi-hang', {
      tra: {
        khoa_lap: d.khoa,
        hoa_don_id: d.id,
        phi_tra: d.phi,
        ghi_chu: h.ghiChu,
        dong: d.dong.filter((x) => x.sl).map((x) => ({ dong_goc_id: x.id, so_luong: x.sl, lo: guiChon(x.lo) })),
      },
      ban: {
        khoa_lap: h.khoa,
        nguoi_ban_id: h.nguoiBan || null,
        bang_gia_id: h.bangGia || null,
        giam_gia: kq.giam,
        thu_khac: h.thuKhac,
        ghi_chu: h.ghiChu,
        kenh: h.kenh ?? '',
        diem_dung: kq.diem,
        voucher: kq.giamVoucher ? h.voucher!.ma : null,
        dong: h.dong.map((x, i) => ({
          don_vi_id: x.dv,
          so_luong: x.sl,
          don_gia: x.gia,
          giam_gia: kq.giamDong[i],
          ghi_chu: x.ghiChu,
          lo: guiChon(x.lo),
        })),
      },
      phuong_thuc: h.tra[0]!.phuong_thuc,
      tai_khoan_id: h.tra[0]!.tai_khoan_id,
      ghi_no: d.ghiNo,
      chenh,
    });
    bao(
      `Đã đổi hàng: nhận lại ${r.tra.ma}, bán ${r.ban.ma}. ${chenh > 0 ? `Khách trả thêm ${vnd(chenh)} đ` : chenh < 0 ? `Trả lại khách ${vnd(-chenh)} đ` : 'Hai bên bằng tiền'}`,
    );
    await xongPhieu(async () => {
      for (const id of [r.tra.id, r.ban.id]) await inChungTu(await lay(`/api/chung-tu/${id}`), tl);
    });
  };

  const [napLuoi, datNapLuoi] = useState(0);
  const phim = useRef<(e: KeyboardEvent) => void>(() => undefined);
  phim.current = (e) => {
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.altKey || e.metaKey) return;
    const viec: Record<string, () => void> = {
      F1: themTab,
      F2: () => (datTuIn(!tuIn), localStorage.setItem('sq.tu_in', tuIn ? '0' : '1'), bao(tuIn ? 'Đã tắt in tự động' : 'Đã bật in tự động')),
      F3: () => oTim.current?.focus(),
      F4: () => (h.don || h.doi ? undefined : h.khach ? doi((x) => ({ ...x, khach: null })) : undefined, setTimeout(() => oKhach.current?.focus())),
      F6: () => co('ban.giam_gia') && datHop('giam'),
      F8: () => document.getElementById('khach-dua')?.focus(),
      F9: () => void thanhToan(),
      F11: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
    };
    if (viec[e.key]) e.preventDefault(), viec[e.key]!();
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => phim.current(e);
    window.addEventListener('keydown', f);
    oTim.current?.focus();
    return () => window.removeEventListener('keydown', f);
  }, []);

  const doiTra = (o: Partial<Tra>, i = 0) =>
    doi((x) => ({ ...x, tuNhap: x.tuNhap || o.so_tien !== undefined, tra: x.tra.map((t, j) => (j === i ? { ...t, ...o } : t)) }));
  const dongDang = typeof hop === 'object' && hop && 'k' in hop ? h.dong.find((d) => d.k === hop.k) : undefined;

  return (
    <div className="quay">
      <header className="dau">
        <GoiY<HangTim>
          goiY="Tìm hàng hoặc quét mã (F3)"
          o={oTim}
          nhanh
          url={(q) => `/api/hang-hoa/tim?${thamSo({ q, bang_gia: h.bangGia, co: 12 })}`}
          ve={veHang}
          chon={themHang}
        />
        <div className="tab-hd" role="group" aria-label="Hóa đơn đang mở">
          {ds.map((x) => (
            <div key={x.khoa} className={x.khoa === h.khoa ? 'dang' : ''}>
              <button aria-pressed={x.khoa === h.khoa} onClick={() => datDang(x.khoa)}>
                {x.thayCho ? `Sửa ${x.thayCho.ma}` : x.don ? `Giao ${x.don.ma}` : x.doi ? `Đổi ${x.doi.ma}` : `Hóa đơn ${x.so}`}
              </button>
              <button aria-label={`Đóng hóa đơn ${x.so}`} onClick={() => (x.dong.length ? datHop({ loai: 'dong', khoa: x.khoa }) : dongTab(x.khoa))}>
                <X size={14} />
              </button>
            </div>
          ))}
          <button onClick={themTab} aria-label="Hóa đơn mới (F1)" title="Hóa đơn mới (F1)">
            <Plus size={18} />
          </button>
        </div>
        <span className="day" />
        {(!mang || cho.length > 0) && (
          <button className="nut" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }} onClick={() => datHop('cho')}>
            <WifiOff size={16} />
            {mang ? '' : 'Mất mạng. '}
            {cho.length > 0 && `${cho.length} chờ gửi`}
          </button>
        )}
        {toi.chi_nhanh.length > 1 && (
          <select aria-label="Chi nhánh" value={layChiNhanh()} onChange={(e) => (doiChiNhanh(e.target.value), location.reload())}>
            {toi.chi_nhanh.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ten}
              </option>
            ))}
          </select>
        )}
        <div className="muc">
          <button onClick={() => datMenu(!menu)} aria-expanded={menu} aria-label="Mở menu">
            <Menu size={20} />
          </button>
          {menu && (
            <div className="tha phai" onClick={() => datMenu(false)}>
              <Link to="/">
                <Settings2 size={16} />
                Trang quản lý
              </Link>
              <Link to="/bao-cao/cuoi-ngay">
                <Banknote size={16} />
                Báo cáo cuối ngày
              </Link>
              <Link to="/phieu/DH">
                <ClipboardList size={16} />
                Đơn đặt hàng
              </Link>
              {co('tra_hang.tao') && (
                <button onClick={() => datHop('doi')}>
                  <ArrowLeftRight size={16} />
                  Đổi hàng
                </button>
              )}
              <Link to="/phieu/TH">
                <NotebookPen size={16} />
                Trả hàng
              </Link>
              <button onClick={() => datHop('ca')}>
                <Wallet size={16} />
                Ca làm việc
              </button>
              <button onClick={() => datHop('phim')}>
                <Keyboard size={16} />
                Phím tắt
              </button>
              <button
                onClick={() =>
                  cho.length
                    ? baoLoi(new Error('Còn hóa đơn chưa gửi lên máy chủ. Hãy đợi có mạng rồi mới đăng xuất'))
                    : void gui('/api/dang-xuat')
                        .then(xoaNho)
                        .then(() => location.assign('/dang-nhap'), baoLoi)
                }
              >
                <LogOut size={16} />
                Đăng xuất
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="san">
        <div className={`gio ${luoi ? 'co-luoi' : ''}`}>
          <section className="khoi ds-dong" aria-label="Giỏ hàng">
            {h.doi && <KhoiDoi d={h.doi} doi={(d) => doi((x) => ({ ...x, doi: d }))} />}
            {!h.dong.length && (
              <div className="trong-rong">
                <p>
                  <b>Giỏ hàng trống</b>
                </p>
                Gõ tên hàng ở ô trên cùng, hoặc quét mã vạch để bắt đầu bán.
              </div>
            )}
            {h.dong.map((d, i) => {
              const dv = donVi.filter((x) => x.hang_hoa_id === d.hang);
              const u = dv.find((x) => x.don_vi_id === d.dv);
              const con = u ? Number(u.ton) / Number(u.quy_doi) : null;
              return (
                <div className="dong" key={d.k}>
                  <span className="stt mo">{i + 1}</span>
                  <div className="ten-h">
                    <b>{d.ten}</b>
                    <div className="mo nho">
                      {d.ma}
                      {con !== null && <span className={con < d.sl ? 'am' : ''}> · Tồn {soLe(con)}</span>}
                      <button className="nut trong nho" style={{ minHeight: 24, padding: '0 6px' }} onClick={() => datHop({ loai: 'ghi', k: d.k })}>
                        {d.ghiChu || 'Ghi chú'}
                      </button>
                      {kq.tenKm[i] && <span className="the xanh">{kq.tenKm[i]}</span>}
                    </div>
                    {d.theoDoi && (
                      <NutLo
                        h={{ id: d.hang, ten: d.ten, theo_doi: d.theoDoi }}
                        cach="chon"
                        tuyChon
                        can={d.sl * (d.quyDoi ?? 1)}
                        donVi={d.quyDoi === 1 ? d.donVi : 'đơn vị nhỏ nhất'}
                        ds={d.lo}
                        doi={(lo, t) => suaDong(d.k, { lo, ...(lo.length ? { sl: t / (d.quyDoi ?? 1) } : {}) })}
                      />
                    )}
                  </div>
                  <select
                    className="dv"
                    aria-label={`Đơn vị của ${d.ten}`}
                    disabled={!!d.dongDat}
                    value={d.dv}
                    onChange={(e) => {
                      const x = dv.find((y) => y.don_vi_id === e.target.value)!;
                      suaDong(d.k, { dv: x.don_vi_id, donVi: x.don_vi, gia: x.gia_ban, giam: 0, suaGia: false, quyDoi: Number(x.quy_doi), lo: null });
                    }}
                  >
                    {dv.length ? (
                      dv.map((x) => (
                        <option key={x.don_vi_id} value={x.don_vi_id}>
                          {x.don_vi}
                        </option>
                      ))
                    ) : (
                      <option value={d.dv}>{d.donVi}</option>
                    )}
                  </select>
                  <div className="sl">
                    <button aria-label={`Bớt ${d.ten}`} onClick={() => suaDong(d.k, { sl: Math.max(1, d.sl - 1) })}>
                      −
                    </button>
                    <OSo
                      gt={d.sl}
                      le={3}
                      toiDa={1_000_000}
                      doi={(sl) => suaDong(d.k, { sl })}
                      aria-label={`Số lượng ${d.ten}`}
                      xong={() => oTim.current?.focus()}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowUp') e.preventDefault(), e.currentTarget.blur(), suaDong(d.k, { sl: d.sl + 1 });
                        if (e.key === 'ArrowDown') e.preventDefault(), e.currentTarget.blur(), suaDong(d.k, { sl: Math.max(1, d.sl - 1) });
                      }}
                    />
                    <button aria-label={`Thêm ${d.ten}`} onClick={() => suaDong(d.k, { sl: d.sl + 1 })}>
                      +
                    </button>
                  </div>
                  <button
                    className="nut trong gia"
                    disabled={!co('ban.giam_gia')}
                    onClick={() => datHop({ loai: 'gia', k: d.k })}
                    aria-label={`Giá ${d.ten}: ${vnd(d.gia)}`}
                  >
                    <span className="so">
                      {vnd(d.gia)}
                      {kq.giamDong[i]! > 0 && (
                        <>
                          <br />
                          <span className="nho am" title={kq.tenKm[i] || undefined}>
                            −{vnd(kq.giamDong[i])}
                          </span>
                        </>
                      )}
                    </span>
                  </button>
                  <b className="so tt">{vnd(kq.dong[i]?.thanhTien)}</b>
                  <button
                    className="nut trong xoa"
                    aria-label={`Xóa ${d.ten}`}
                    onClick={() => doi((x) => ({ ...x, dong: x.dong.filter((y) => y.k !== d.k) }))}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
          </section>
          {luoi && <Luoi key={napLuoi} bangGia={h.bangGia} chon={themHang} />}
          <div className="hang-nut">
            <button
              className={`nut ${luoi ? 'chon' : ''}`}
              aria-pressed={luoi}
              onClick={() => (datLuoi(!luoi), localStorage.setItem('sq.luoi', luoi ? '0' : '1'))}
            >
              <LayoutGrid size={16} />
              Lưới hàng
            </button>
            <Tich ten="In sau khi bán (F2)" co={tuIn} doi={(v) => (datTuIn(v), localStorage.setItem('sq.tu_in', v ? '1' : '0'))} />
            <input
              style={{ flex: '1 1 160px', width: 'auto' }}
              placeholder="Ghi chú hóa đơn"
              aria-label="Ghi chú hóa đơn"
              value={h.ghiChu}
              onChange={(e) => doi((x) => ({ ...x, ghiChu: e.target.value }))}
            />
          </div>
        </div>

        <aside className="khoi tra-tien" aria-label="Thanh toán">
          {h.khach ? (
            <div className="hang-nut" style={{ flexWrap: 'nowrap' }}>
              <div>
                <b>{h.khach.ten}</b>
                <div className="mo nho">
                  {h.khach.sdt}
                  {h.khach.no !== 0 && (
                    <>
                      {' '}
                      ·{' '}
                      <span className={h.khach.no > 0 ? 'am' : ''}>
                        {h.khach.no > 0 ? 'Đang nợ' : 'Trả trước'} {vnd(Math.abs(h.khach.no))}
                      </span>
                    </>
                  )}
                  {h.khach.nhom && ` · ${h.khach.nhom}`}
                  {!!h.khach.diem && ` · ${vnd(h.khach.diem)} điểm`}
                </div>
              </div>
              <button
                className="nut trong day"
                aria-label="Bỏ chọn khách"
                disabled={!!h.don || !!h.doi}
                onClick={() => doi((x) => ({ ...x, khach: null, diem: 0, giao: x.giao && { ...x.giao, thu_ho: false } }))}
              >
                <X size={16} />
              </button>
            </div>
          ) : h.doi ? (
            <p style={{ margin: 0 }}>
              <b>Khách lẻ</b> <span className="mo">theo hóa đơn cũ</span>
            </p>
          ) : (
            <GoiY<Khach>
              goiY="Khách lẻ. Tìm khách (F4)"
              o={oKhach}
              url={(q) => `/api/doi-tac?${thamSo({ loai: 'khach', q, co: 10 })}`}
              chon={(k) => (chonKhach(k as unknown as Dong), oTim.current?.focus())}
              ve={(k) => (
                <span>
                  <b>{k.ten}</b>
                  <br />
                  <span className="mo nho">
                    {k.sdt || 'Chưa có số điện thoại'}
                    {k.no > 0 && ` · Nợ ${vnd(k.no)}`}
                  </span>
                </span>
              )}
              them={co('khach.sua') ? (q) => (datTenKhach(q), datHop('khach')) : undefined}
            />
          )}
          <div className="luoi2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <O ten="Người bán">
              <select value={h.nguoiBan} onChange={(e) => doi((x) => ({ ...x, nguoiBan: e.target.value }))}>
                <option value="">{toi.ten}</option>
                {nguoi
                  ?.filter((n) => n.id !== toi.id)
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.ten}
                    </option>
                  ))}
              </select>
            </O>
            <O ten="Bảng giá">
              <select
                value={h.bangGia}
                onChange={(e) => (doi((x) => ({ ...x, bangGia: e.target.value })), void napDonVi(e.target.value, h.khoa, true))}
              >
                <option value="">Giá chung</option>
                {bangGia?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.ten}
                  </option>
                ))}
              </select>
            </O>
            {tl.kenh_ban.length > 1 && (
              <O ten="Kênh bán">
                <select value={h.kenh ?? tl.kenh_ban[0]} onChange={(e) => doi((x) => ({ ...x, kenh: e.target.value }))}>
                  {[...new Set([...tl.kenh_ban, ...(h.kenh ? [h.kenh] : [])])].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </O>
            )}
          </div>
          <div className="cap">
            <span>
              Tiền hàng <span className="mo">({soLe(h.dong.reduce((a, d) => a + d.sl, 0))})</span>
            </span>
            <b>{vnd(kq.tienHang)}</b>
            <span>Giảm giá</span>
            <button className="nut" disabled={!co('ban.giam_gia')} onClick={() => datHop('giam')} style={{ width: 140, justifyContent: 'flex-end' }}>
              {h.giamPt !== null && <span className="mo">{soLe(h.giamPt)}%</span>}
              {vnd(kq.giam)}
            </button>
            {kq.kmHd && (
              <>
                <span className="mo">Khuyến mại</span>
                <span className="the xanh">{kq.kmHd}</span>
              </>
            )}
            {kq.giamNhom > 0 && (
              <>
                <span className="mo">Nhóm {h.khach!.nhom}</span>
                <span className="the xanh">Giảm {soLe(h.khach!.giamNhom)}%</span>
              </>
            )}
            {tl.dung_khuyen_mai && (
              <>
                <span>Voucher</span>
                {h.voucher ? (
                  <span className="hang-nut" style={{ justifyContent: 'flex-end' }}>
                    <span className={`the ${kq.giamVoucher ? 'xanh' : 'vang'}`}>
                      {h.voucher.ma}
                      {kq.giamVoucher ? '' : `, cần hóa đơn từ ${vnd(h.voucher.don_tu)}`}
                    </span>
                    <button className="nut trong" aria-label="Bỏ voucher" onClick={() => doi((x) => ({ ...x, voucher: undefined }))}>
                      <X size={14} />
                    </button>
                  </span>
                ) : (
                  <button className="nut" style={{ width: 140 }} onClick={() => datHop('voucher')}>
                    <Ticket size={16} />
                    Nhập mã
                  </button>
                )}
              </>
            )}
            {tl.diem_gia > 0 && !!h.khach?.diem && (
              <>
                <span>
                  Trả bằng điểm
                  <br />
                  <span className="mo nho">{kq.diem ? `giảm ${vnd(kq.diem * tl.diem_gia)} đ` : `mỗi điểm ${vnd(tl.diem_gia)} đ`}</span>
                </span>
                <OSo gt={kq.diem} toiDa={h.khach.diem} aria-label="Điểm dùng để trả" doi={(diem) => doi((x) => ({ ...x, diem }))} />
              </>
            )}
            <span>Thu khác</span>
            <OSo gt={h.thuKhac} toiDa={1e11} doi={(n) => doi((x) => ({ ...x, thuKhac: n }))} aria-label="Thu khác" />
            <b>Khách phải trả</b>
            <span className="tong-lon" data-tong>
              {vnd(kq.tong)}
            </span>
            {truCoc > 0 && (
              <>
                <span>Trừ tiền cọc</span>
                <b>−{vnd(truCoc)}</b>
                <b>Còn phải thu</b>
                <b>{vnd(phaiThu)}</b>
              </>
            )}
          </div>
          {h.giao ? (
            <TomGiao g={h.giao} sua={() => datHop('giao')} bo={() => doi((x) => ({ ...x, giao: undefined }))} />
          ) : (
            tl.dung_giao_hang &&
            !h.doi && (
              <button className="nut" style={{ justifySelf: 'start' }} onClick={() => datHop('giao')}>
                <Truck size={16} />
                Giao hàng tận nơi
              </button>
            )
          )}
          {h.doi && tra0 && (
            <>
              <div className="cap" style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <span>Tiền hàng khách trả lại</span>
                <b>{vnd(tra0.tien)}</b>
                <span>Phí trả hàng</span>
                <OSo gt={h.doi.phi} toiDa={tra0.tien} aria-label="Phí trả hàng" doi={(phi) => doi((x) => ({ ...x, doi: { ...x.doi!, phi } }))} />
                {tra0.truNo > 0 && (
                  <>
                    <span>Trừ vào nợ cũ</span>
                    <b>{vnd(tra0.truNo)}</b>
                  </>
                )}
                {h.khach && co('ban.no') && (
                  <>
                    <span>Ghi nợ phần còn thiếu</span>
                    <OSo
                      gt={h.doi.ghiNo}
                      toiDa={kq.tong}
                      aria-label="Ghi nợ phần còn thiếu"
                      doi={(ghiNo) => doi((x) => ({ ...x, doi: { ...x.doi!, ghiNo } }))}
                    />
                  </>
                )}
                <b>{chenh >= 0 ? 'Khách trả thêm' : 'Trả lại khách'}</b>
                <span className="tong-lon" data-chenh>
                  {vnd(Math.abs(chenh))}
                </span>
              </div>
            </>
          )}
          {h.tra.slice(0, h.doi ? 1 : undefined).map((t, i) => {
            const tk =
              taiKhoan?.filter(
                (k) => k.loai === ({ tien_mat: 'tien_mat', chuyen_khoan: 'ngan_hang', the: 'ngan_hang', vi: 'vi' } as Dong)[t.phuong_thuc],
              ) ?? [];
            return (
              <div key={i} className="cot" style={{ gap: 8, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <div className="pt" role="group" aria-label="Phương thức thanh toán">
                  {Object.entries(PHUONG_THUC).map(([k, ten]) => (
                    <button
                      key={k}
                      className={`nut ${t.phuong_thuc === k ? 'chon' : ''}`}
                      aria-pressed={t.phuong_thuc === k}
                      onClick={() => doiTra({ phuong_thuc: k, tai_khoan_id: null }, i)}
                    >
                      {ten}
                    </button>
                  ))}
                </div>
                {tk.length > 1 && (
                  <select
                    aria-label="Tài khoản nhận"
                    value={t.tai_khoan_id ?? ''}
                    onChange={(e) => doiTra({ tai_khoan_id: e.target.value || null }, i)}
                  >
                    <option value="">Tài khoản mặc định</option>
                    {tk.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.ten} {k.so_tai_khoan}
                      </option>
                    ))}
                  </select>
                )}
                {!h.doi && (
                  <div className="cap">
                    <label htmlFor={i ? undefined : 'khach-dua'}>Khách đưa{!i && ' (F8)'}</label>
                    <span className="hang-nut" style={{ flexWrap: 'nowrap' }}>
                      <OSo
                        id={i ? undefined : 'khach-dua'}
                        aria-label="Khách đưa"
                        gt={tra[i]!.so_tien}
                        toiDa={1e12}
                        doi={(n) => doiTra({ so_tien: n }, i)}
                      />
                      {i > 0 && (
                        <button
                          className="nut trong"
                          aria-label="Bỏ phương thức này"
                          onClick={() => doi((x) => ({ ...x, tra: x.tra.filter((_, j) => j !== i) }))}
                        >
                          <X size={16} />
                        </button>
                      )}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
          {ck &&
            (tkQr ? (
              <button className="nut" onClick={() => datHop('qr')}>
                <QrCode size={16} />
                Hiện mã QR {vnd(ck.tien)} đ
              </button>
            ) : (
              <p className="mo nho" style={{ margin: 0 }}>
                Muốn hiện mã QR cho khách quét thì thêm tài khoản ngân hàng trong Thiết lập, Tài khoản nhận tiền.
              </p>
            ))}
          {!h.doi && mot && h.tra[0]!.phuong_thuc === 'tien_mat' && phaiThu > 0 && (
            <div className="menh">
              {menhGia(phaiThu).map((n) => (
                <button key={n} className="nut" onClick={() => doiTra({ so_tien: n })}>
                  {vnd(n)}
                </button>
              ))}
            </div>
          )}
          {!h.doi && (
            <>
              <button
                className="nut trong"
                style={{ justifySelf: 'start' }}
                disabled={h.tra.length >= 4}
                onClick={() =>
                  doi((x) => ({
                    ...x,
                    tuNhap: true,
                    tra: [
                      ...tra,
                      {
                        phuong_thuc: x.tra.some((t) => t.phuong_thuc === 'chuyen_khoan') ? 'tien_mat' : 'chuyen_khoan',
                        tai_khoan_id: null,
                        so_tien: Math.max(0, no),
                      },
                    ],
                  }))
                }
              >
                <Plus size={16} />
                Chia nhiều phương thức
              </button>
              <div className="cap">
                <b>{no > 0 ? (h.giao?.thu_ho ? 'Bên giao thu hộ' : 'Còn nợ') : 'Tiền thừa'}</b>
                <b className={no > 0 ? 'am' : ''} data-thua>
                  {vnd(no > 0 ? no : tt.thua)}
                </b>
              </div>
            </>
          )}
          {quaNo && <p className="loi">Khách này được nợ tối đa {vnd(h.khach!.noToiDa)} đ. Hãy thu thêm tiền.</p>}
          {(kq.loi || loiTra) && <p className="loi">{kq.loi || loiTra}</p>}
          {h.thayCho && (
            <p className="the vang" style={{ whiteSpace: 'normal' }}>
              Đang sửa {h.thayCho.ma}. Khi thanh toán, hóa đơn cũ bị hủy và thay bằng hóa đơn này.
            </p>
          )}
          <button className="nut tra" disabled={lenh.dang || !h.dong.length} onClick={() => void thanhToan()}>
            {lenh.dang ? 'Đang ghi hóa đơn' : h.doi ? 'Đổi hàng (F9)' : 'Thanh toán (F9)'}
          </button>
          {!h.thayCho && !h.don && !h.doi && tl.dung_dat_hang && (
            <button
              className="nut"
              disabled={!h.dong.length}
              onClick={() => (h.khach ? datHop('dat') : baoLoi(new Error('Đặt hàng thì phải chọn khách trước')))}
            >
              <ClipboardList size={16} />
              Đặt hàng, nhận cọc
            </button>
          )}
          <button
            className="nut"
            disabled={!h.dong.length}
            onClick={() => void inPhieu(mauIn(phieuTam(), tl, { tamTinh: true, tk: tkNhan(taiKhoan) }))}
          >
            <Printer size={16} />
            In tạm tính
          </button>
        </aside>
      </main>

      {hop === 'phim' && (
        <Hop ten="Phím tắt" dong={() => datHop(null)}>
          <table>
            <tbody>
              {[
                ['F1', 'Hóa đơn mới'],
                ['F2', 'Bật, tắt in sau khi bán'],
                ['F3', 'Tìm hàng'],
                ['F4', 'Tìm khách'],
                ['F6', 'Giảm giá hóa đơn'],
                ['F8', 'Nhập tiền khách đưa'],
                ['F9', 'Thanh toán'],
                ['F11', 'Toàn màn hình'],
                ['↑ ↓', 'Tăng, giảm số lượng ở ô số lượng'],
                ['Enter', 'Chọn hàng, hoặc quay về ô tìm hàng'],
              ].map(([p, v]) => (
                <tr key={p}>
                  <td>
                    <b>{p}</b>
                  </td>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Hop>
      )}
      {hop === 'giam' && (
        <HopGiam
          tien={kq.tienHang}
          giam={h.giam}
          pt={h.giamPt}
          dong={() => datHop(null)}
          luu={(giam, giamPt) => (doi((x) => ({ ...x, giam, giamPt, giamTay: true })), datHop(null))}
        />
      )}
      {hop === 'xn' && (
        <XacNhan
          cau={
            h.doi
              ? `Đổi hàng: ${chenh >= 0 ? 'khách trả thêm' : 'trả lại khách'} ${vnd(Math.abs(chenh))} đ. Đúng chưa?`
              : `Bán ${h.dong.length} mặt hàng, khách phải trả ${vnd(kq.tong)} đ, khách đưa ${vnd(tt.khachDua)} đ. Đúng chưa?`
          }
          nut="Đúng, ghi hóa đơn"
          dong={() => datHop(null)}
          lam={async () => void setTimeout(() => void thanhToan(true))}
        />
      )}
      {hop === 'qr' && ck && tkQr && (
        <HopQr tk={tkQr} tien={ck.tien} noiDung={`Thanh toan ${h.khach?.ten ?? 'mua hang'}`} dong={() => datHop(null)} />
      )}
      {hop === 'doi' && <HopChonHD dong={() => datHop(null)} chon={(id) => (datHop(null), datTs({ doi: id }))} />}
      {hop === 'giao' && (
        <HopGiao
          cu={h.giao}
          san={{ nguoi_nhan: h.khach?.ten, sdt: h.khach?.sdt, dia_chi: h.khach?.diaChi }}
          coKhach={!!h.khach}
          dong={() => datHop(null)}
          luu={(giao) => (
            doi((x) => ({
              ...x,
              giao,
              ...(giao?.thu_ho && !x.tuNhap && x.tra.length === 1 ? { tuNhap: true, tra: [{ ...x.tra[0]!, so_tien: 0 }] } : {}),
            })),
            datHop(null)
          )}
        />
      )}
      {hop === 'voucher' && <HopVoucher dong={() => datHop(null)} xong={(voucher) => (doi((x) => ({ ...x, voucher })), datHop(null))} />}
      {hop === 'dat' && (
        <HopDat
          tong={Math.max(0, datGoc - datGiam)}
          dong={() => datHop(null)}
          luu={async (o) => {
            const r = await gui('/api/dat-hang', {
              khoa_lap: h.khoa,
              doi_tac_id: h.khach!.id,
              nguoi_ban_id: h.nguoiBan || null,
              bang_gia_id: h.bangGia || null,
              giam_gia: datGiam,
              ghi_chu: h.ghiChu,
              ...o,
              dong: h.dong.map((d) => ({ don_vi_id: d.dv, so_luong: d.sl, don_gia: d.gia, giam_gia: d.giam, ghi_chu: d.ghiChu })),
            });
            bao(`Đã lập đơn đặt hàng ${r.ma}${o.coc ? `, nhận cọc ${vnd(o.coc)} đ` : ''}`);
            datHop(null);
            dongTab(h.khoa);
            if (tuIn)
              await lay(`/api/chung-tu/${r.id}`)
                .then((p) => inChungTu(p, toi.thiet_lap))
                .catch(baoLoi);
          }}
        />
      )}
      {hop === 'cho' && (
        <Hop
          ten="Hóa đơn chờ gửi"
          dong={() => datHop(null)}
          duoi={
            <button className="nut chinh" disabled={!cho.length} onClick={() => lenh.chay(guiHet)}>
              Gửi ngay
            </button>
          }
        >
          <p className="mo">
            {mang ? 'Máy đang có mạng.' : 'Máy đang mất mạng. Bạn vẫn bán được, hóa đơn giữ trên máy này và tự gửi khi có mạng.'} Đừng xóa dữ liệu
            trình duyệt khi còn hóa đơn chờ gửi.
          </p>
          {cho.map((c) => (
            <div key={c.khoa} className="hang-nut" style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <div>
                <b>{vnd(c.tong)} đ</b> <span className="mo">{gio(c.luc)}</span>
                {c.loi && (
                  <p className="loi" style={{ margin: 0 }}>
                    {c.loi}
                  </p>
                )}
              </div>
              <button
                className="nut day"
                onClick={() => (
                  datDs((a) => [...a.filter((x) => x.dong.length || x.khach), c.hd as HoaDon]), datDang(c.khoa), boCho(khoCho, c.khoa), datHop(null)
                )}
              >
                Mở lại để sửa
              </button>
            </div>
          ))}
          {!cho.length && <p>Không có hóa đơn nào chờ gửi.</p>}
        </Hop>
      )}
      {hop === 'ca' && <HopCa dong={() => datHop(null)} />}
      {hop === 'khach' && (
        <FormDoiTac
          loai="khach"
          tenSan={tenKhach}
          dong={() => datHop(null)}
          xong={(k) => (
            datHop(null),
            chonKhach({ no: 0, ...k }),
            k.nhom &&
              void lay<{ dong: Dong[] }>(`/api/doi-tac?${thamSo({ loai: 'khach', q: k.ma, co: 20 })}`).then(
                (r) => r.dong.filter((d) => d.id === k.id).forEach(chonKhach),
                baoLoi,
              )
          )}
        />
      )}
      {dongDang && typeof hop === 'object' && hop!.loai === 'gia' && (
        <HopGia
          d={dongDang}
          dong={() => datHop(null)}
          luu={(gia, giam) => (suaDong(dongDang.k, { gia, giam, suaGia: true, giamTay: true }), datHop(null))}
        />
      )}
      {dongDang && typeof hop === 'object' && hop!.loai === 'ghi' && (
        <HopGhi
          chu={dongDang.ghiChu}
          dong={() => datHop(null)}
          luu={(ghiChu) => (suaDong(dongDang.k, { ghiChu }), datHop(null))}
          themDong={() => (
            doi((x) => ({ ...x, dong: [...x.dong, { ...dongDang, k: khoaMoi(), sl: 1, giam: 0, ghiChu: '', lo: null, dongDat: undefined }] })),
            datHop(null)
          )}
        />
      )}
      {typeof hop === 'object' && hop?.loai === 'dong' && (
        <XacNhan
          cau="Hóa đơn này đang có hàng. Đóng lại thì mất phần đang nhập."
          nut="Đóng hóa đơn"
          dong={() => datHop(null)}
          lam={async () => dongTab((hop as { khoa: string }).khoa)}
        />
      )}
    </div>
  );
}

function Luoi({ bangGia, chon }: { bangGia: string; chon: (r: HangTim) => void }) {
  const [trang, datTrang] = useState(1);
  const [nhom, datNhom] = useState('');
  const { data: ds } = useTai<Dong[]>('/api/nhom-hang');
  const { data, loi } = useTai<(HangTim & { tong_so: number })[]>(`/api/hang-hoa/tim?${thamSo({ co: 24, trang, nhom, bang_gia: bangGia })}`);
  const cuoi = Math.max(1, Math.ceil((data?.[0]?.tong_so ?? 0) / 24));
  return (
    <section className="khoi luoi" aria-label="Lưới hàng">
      <div className="hang-nut" style={{ marginBottom: 10 }}>
        <select aria-label="Nhóm hàng" style={{ width: 200 }} value={nhom} onChange={(e) => (datNhom(e.target.value), datTrang(1))}>
          <option value="">Mọi nhóm hàng</option>
          {ds?.map((n) => (
            <option key={n.id} value={n.id}>
              {n.ten}
            </option>
          ))}
        </select>
        <span className="day hang-nut">
          <button className="nut" aria-label="Trang trước" disabled={trang <= 1} onClick={() => datTrang(trang - 1)}>
            <ChevronLeft size={16} />
          </button>
          {trang}/{cuoi}
          <button className="nut" aria-label="Trang sau" disabled={trang >= cuoi} onClick={() => datTrang(trang + 1)}>
            <ChevronRight size={16} />
          </button>
        </span>
      </div>
      {loi && <p className="loi">{loi}</p>}
      <div className="o-hang">
        {data?.map((r) => (
          <button key={r.don_vi_id} onClick={() => chon(r)}>
            {r.co_anh && (
              <img src={`/api/hang-hoa/${r.hang_hoa_id}/anh`} alt="" loading="lazy" style={{ width: '100%', height: 84, objectFit: 'contain' }} />
            )}
            <b>{r.ten}</b>
            <span>
              {vnd(r.gia_ban)} / {r.don_vi}
            </span>
            {r.loai !== 'dich_vu' && <span className={`nho ${Number(r.ton) <= 0 ? 'am' : 'mo'}`}>Tồn {soLe(Number(r.ton) / Number(r.quy_doi))}</span>}
          </button>
        ))}
      </div>
      {data && !data.length && <div className="trong-rong">Nhóm này chưa có hàng</div>}
    </section>
  );
}

function HopGiam({
  tien,
  giam,
  pt,
  dong,
  luu,
}: {
  tien: number;
  giam: number;
  pt: number | null;
  dong: () => void;
  luu: (g: number, pt: number | null) => void;
}) {
  const [laPt, datLaPt] = useState(pt !== null);
  const [so, dat] = useState(pt ?? giam);
  const thanh = laPt ? phanTram(tien, so) : so;
  return (
    <Hop
      ten="Giảm giá hóa đơn"
      dong={dong}
      duoi={
        <button className="nut chinh" onClick={() => luu(thanh, laPt ? so : null)}>
          Áp dụng
        </button>
      }
    >
      <div className="hang-nut" role="group" aria-label="Kiểu giảm">
        <button className={`nut ${laPt ? '' : 'chon'}`} aria-pressed={!laPt} onClick={() => (datLaPt(false), dat(0))}>
          Số tiền
        </button>
        <button className={`nut ${laPt ? 'chon' : ''}`} aria-pressed={laPt} onClick={() => (datLaPt(true), dat(0))}>
          Phần trăm
        </button>
      </div>
      <O ten={laPt ? 'Giảm (%)' : 'Giảm (đồng)'}>
        <OSo gt={so} le={laPt ? 2 : 0} toiDa={laPt ? 100 : tien} doi={dat} xong={() => luu(thanh, laPt ? so : null)} />
      </O>
      <div className="cap">
        <span>Tiền hàng</span>
        <b>{vnd(tien)}</b>
        <span>Giảm</span>
        <b>−{vnd(thanh)}</b>
        <span>Còn lại</span>
        <b>{vnd(tien - thanh)}</b>
      </div>
    </Hop>
  );
}

function HopGia({ d, dong, luu }: { d: DongGio; dong: () => void; luu: (gia: number, giam: number) => void }) {
  const [gia, datGia] = useState(d.gia);
  const [giam, datGiam] = useState(d.giam);
  const [pt, datPt] = useState(0);
  const tong = tienDong(d.sl, gia);
  const ban = d.sl ? Math.round((tong - giam) / d.sl) : gia;
  const ok = giam <= tong;
  return (
    <Hop
      ten={d.ten}
      dong={dong}
      duoi={
        <button className="nut chinh" disabled={!ok} onClick={() => luu(gia, giam)}>
          Áp dụng
        </button>
      }
    >
      <O ten="Đơn giá">
        <OSo gt={gia} toiDa={1e10} doi={datGia} xong={() => ok && luu(gia, giam)} />
      </O>
      <div className="luoi2">
        <O ten="Giảm cả dòng (đồng)">
          <OSo gt={giam} toiDa={tong} doi={(n) => (datGiam(n), datPt(0))} xong={() => ok && luu(gia, giam)} />
        </O>
        <O ten="Hoặc giảm (%)">
          <OSo gt={pt} le={2} toiDa={100} doi={(n) => (datPt(n), datGiam(phanTram(tong, n)))} xong={() => ok && luu(gia, giam)} />
        </O>
      </div>
      <O ten="Hoặc gõ thẳng giá bán sau giảm">
        <OSo gt={ban} toiDa={gia} doi={(n) => (datGiam(tong - tienDong(d.sl, n)), datPt(0))} xong={() => ok && luu(gia, giam)} />
      </O>
      <div className="cap">
        <span>
          {soLe(d.sl)} {d.donVi} × {vnd(gia)}
        </span>
        <b>{vnd(tong)}</b>
        <span>Thành tiền</span>
        <b>{vnd(tong - giam)}</b>
      </div>
      {!ok && <p className="loi">Giảm giá lớn hơn thành tiền</p>}
    </Hop>
  );
}

function HopGhi({ chu, dong, luu, themDong }: { chu: string; dong: () => void; luu: (s: string) => void; themDong: () => void }) {
  const [s, dat] = useState(chu);
  return (
    <Hop
      ten="Ghi chú dòng hàng"
      dong={dong}
      duoi={
        <>
          <button className="nut" onClick={themDong} style={{ marginRight: 'auto' }}>
            Thêm dòng cùng hàng
          </button>
          <button className="nut chinh" onClick={() => luu(s.trim())}>
            Lưu ghi chú
          </button>
        </>
      }
    >
      <O ten="Ghi chú, in ra hóa đơn">
        <input value={s} maxLength={500} onChange={(e) => dat(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && luu(s.trim())} />
      </O>
    </Hop>
  );
}

function HopVoucher({ dong, xong }: { dong: () => void; xong: (v: Phieu) => void }) {
  const [ma, dat] = useState('');
  const l = useLenh();
  const tra = () => l.chay(async () => xong(await lay(`/api/voucher/tra?${thamSo({ ma })}`)));
  return (
    <Hop
      ten="Dùng voucher"
      dong={dong}
      duoi={
        <button className="nut chinh" disabled={l.dang || !ma.trim()} onClick={tra}>
          Dùng mã này
        </button>
      }
    >
      <O ten="Mã voucher">
        <input
          value={ma}
          autoCapitalize="characters"
          onChange={(e) => dat(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && ma.trim() && void tra()}
        />
      </O>
    </Hop>
  );
}

function HopDat({
  tong,
  dong,
  luu,
}: {
  tong: number;
  dong: () => void;
  luu: (o: { coc: number; phuong_thuc: string; hen_ngay: string | null }) => Promise<void>;
}) {
  const [coc, datCoc] = useState(0);
  const [pt, datPt] = useState('tien_mat');
  const [hen, datHen] = useState('');
  const l = useLenh();
  return (
    <Hop
      ten="Lập đơn đặt hàng"
      dong={dong}
      duoi={
        <button className="nut chinh" disabled={l.dang} onClick={() => l.chay(() => luu({ coc, phuong_thuc: pt, hen_ngay: hen || null }))}>
          Lập đơn đặt hàng
        </button>
      }
    >
      <p className="mo">Đơn đặt chưa trừ tồn kho. Khi giao, mở đơn ở mục Đặt hàng rồi bấm Giao hàng, tiền cọc tự trừ. Khuyến mại tính lúc giao.</p>
      <div className="luoi2">
        <O ten="Tiền cọc">
          <OSo gt={coc} toiDa={tong} doi={datCoc} />
        </O>
        <O ten="Nhận cọc bằng">
          <select value={pt} onChange={(e) => datPt(e.target.value)}>
            {Object.entries(PHUONG_THUC).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
        <O ten="Hẹn giao ngày">
          <input type="date" value={hen} onChange={(e) => datHen(e.target.value)} />
        </O>
      </div>
      <div className="cap">
        <span>Giá trị đơn</span>
        <b>{vnd(tong)}</b>
        <span>Còn lại khi giao</span>
        <b>{vnd(tong - coc)}</b>
      </div>
    </Hop>
  );
}
