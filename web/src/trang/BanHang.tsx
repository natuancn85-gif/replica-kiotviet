import { ClipboardList, LayoutGrid, Plus, Printer, QrCode, Trash2, Truck, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { DoiTac, HangTim, KhoanPhu, PhieuDayDu } from '../../../shared/kieu.ts';
import { maQuay } from '../../../shared/tien-ve.ts';
import { menhGia, phanTram, tienDong, tienThuHo, tinhThanhToan } from '../../../shared/tinh.ts';
import { bayGio, gui, LoiApi, laBanLuu, lay, layChiNhanh, layNguoiLam, PHUONG_THUC, soLe, thamSo, useDanhMuc, vnd } from '../api.ts';
import { dangThuHo, diaChiDu, type Giao, guiGiao, tuGiao, tuGiaoDat } from '../giao.ts';
import { baoGiaTu, inChungTu, inPhieu, mauIn } from '../in.ts';
import { conDanhMuc, DANH_MUC, docChoDuyet, guiCho, themCho, useCho1, useMang } from '../mat-mang.ts';
import { useNganGio } from '../ngan-gio.ts';
import { type TaiKhoanQuy, tkNhan } from '../qr.ts';
import { bao, baoLoi, chanBamDup, GoiY, O, OSo, quaBamDup, Tich, useCo, useLenh, useToi, viSaoMo, XacNhan } from '../ui.tsx';
import { HopChonHD, HopGiao, HopQr, KhoiDoi, moDoi, TomGiao, tinhDoi } from './BanThem.tsx';
import type { MonVao } from './ban-excel.ts';
import { HopCa } from './Ca.tsx';
import { DauQuay, HopCho, HopPhim, tenTab, type ViecMenu } from './DauQuay.tsx';
import { tuDanhMuc } from './dong-phieu.ts';
import { FormDoiTac } from './FormDoiTac.tsx';
import { FormQuy } from './FormQuy.tsx';
import {
  apGia,
  boGia,
  botSl,
  chonBangGia,
  congSl,
  type DongGio,
  type DongKhach,
  type DonVi,
  dangChoGia,
  dauHoaDon,
  dayGia,
  doiKhach,
  dongMoi,
  dsVoucher,
  giamConLai,
  giamDongTay,
  giaVuaDoi,
  type HoaDon,
  hoiLaiGia,
  KHONG_GIAM,
  khoaMoi,
  moi,
  nangGio,
  noTruocHoaDon,
  quaHanMuc,
  type Tra,
  themDong,
  tinh,
  tuKhach,
} from './gio-hang.ts';
import { HopDat, HopGhi, HopGia, HopGiam, HopThuKhac, Luoi } from './HopBan.tsx';
import { HopNo } from './HopNo.tsx';
import { KhachQuay } from './KhachQuay.tsx';
import { guiChon, NutLo, tongLo } from './Lo.tsx';
import { NoiPhieuMa } from './Noi.tsx';
import { cauTang, GoiYKm, HopVoucher, OVoucher, useKm } from './QuaKm.tsx';
import { BanExcel, ThemNhanh } from './ThemVaoGio.tsx';
import { ChonTaiKhoan, roTaiKhoan } from './TraBang.tsx';
import { veHangBan } from './VeHangBan.tsx';

/** Máy chủ trả lời sau khi ghi hóa đơn. `choGui`: mất mạng, hóa đơn còn nằm trên máy này. */
type Xong = { id?: string; ma: string; da_co?: boolean; choGui?: boolean } & Parameters<typeof cauTang>[0];

/** Khách lấy thẳng từ máy chủ để có đủ điểm, nhóm, hạn mức nợ. */
const layKhach = async (id: string) => (await lay<{ dong: DoiTac[] }>(`/api/doi-tac?${thamSo({ loai: 'khach', trang_thai: 'tat_ca', id })}`)).dong[0];

/** Lần gần nhất tải bản lưu danh mục để bán lúc mất mạng. */
let napCuoi = { khoa: '', luc: 0 };
/** Các hóa đơn đang đợi in, ra lần lượt để của khách trước ra trước. */
let hangIn: Promise<unknown> = Promise.resolve();

export default function BanHang() {
  const kho = useNganGio(`sq.nhap.${useToi().id}.${layChiNhanh()}`);
  return kho && <Quay key={kho} kho={kho} />;
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
function Quay({ kho }: { kho: string }) {
  const toi = useToi();
  const co = useCo();
  const tl = toi.thiet_lap;
  const [ds, veDs] = useState<HoaDon[]>(() => {
    try {
      const x = JSON.parse(localStorage.getItem(kho) ?? '[]') as HoaDon[];
      if (x.length) return x;
    } catch {
      /* nháp hỏng thì bắt đầu lại */
    }
    return [moi(1)];
  });
  // Các hóa đơn đang mở, đúng tới lúc này. Mạng chậm thì người bán đã quét tiếp trong lúc chờ máy chủ, nên việc nào chờ xong mới làm
  // cũng phải sửa trên danh sách này, không trên `ds` của lần vẽ lúc bấm nút: làm vậy là xóa mất món vừa quét.
  const moiNhat = useRef(ds);
  const datDs = (f: (a: HoaDon[]) => HoaDon[]) => {
    moiNhat.current = f(moiNhat.current);
    veDs(moiNhat.current);
  };
  const [dang, veDang] = useState(ds[0]!.khoa);
  const dangMo = useRef(dang);
  const datDang = (khoa: string) => {
    dangMo.current = khoa;
    veDang(khoa);
  };
  const h = ds.find((x) => x.khoa === dang) ?? ds.at(-1)!;
  /** Hóa đơn đang gửi lên máy chủ, trống là không có. Trong lúc đó không sửa được nó nữa: số đã gửi đi rồi. */
  const [dangGhi, veDangGhi] = useState('');
  const khoaGhi = useRef('');
  const datGhi = (khoa: string) => {
    khoaGhi.current = khoa;
    veDangGhi(khoa);
  };
  const doi = (f: (x: HoaDon) => HoaDon, khoa = h.khoa) => {
    if (khoa !== khoaGhi.current) datDs((a) => a.map((x) => (x.khoa === khoa ? f(x) : x)));
  };
  useEffect(() => localStorage.setItem(kho, JSON.stringify(ds)), [ds, kho]);
  /** Mở thêm một hóa đơn mang từ nơi khác tới. Hóa đơn còn trắng thì bỏ; đơn đặt, hay khách chưa chọn món nào, đang mở sẵn thì thay bằng bản mới. */
  const moThem = (x: HoaDon) => {
    const thay = (y: HoaDon) => (x.don ? y.don?.id === x.don.id : !!x.khach && y.khach?.id === x.khach.id && !y.dong.length && !y.doi);
    datDs((a) => {
      const con = a.filter((y) => (y.dong.length || y.khach || y.doi) && !thay(y));
      return [...con, { ...x, so: Math.max(0, ...con.map((y) => y.so)) + 1 }];
    });
    datDang(x.khoa);
  };

  const oTim = useRef<HTMLInputElement>(null);
  /** Số mã vừa quét mà máy chủ chưa trả lời. */
  const dangTraMa = useRef(0);
  const oKhach = useRef<HTMLInputElement>(null);
  const [luoi, datLuoi] = useState(() => localStorage.getItem('sq.luoi') === '1');
  const [tuIn, datTuIn] = useState(() => (localStorage.getItem('sq.tu_in') ?? (toi.thiet_lap.in_tu_dong ? '1' : '0')) === '1');
  const [hop, datHop] = useState<
    | null
    | 'xn'
    | 'qr'
    | 'giao'
    | ViecMenu
    | 'giam'
    | 'khach'
    | 'thu_no'
    | 'khoan'
    | 'dat'
    | 'cho'
    | 'voucher'
    | { loai: 'gia' | 'ghi'; k: string }
    | { loai: 'dong'; khoa: string }
  >(null);
  const [tenKhach, datTenKhach] = useState('');
  const [tenHang, datTenHang] = useState('');
  /** Đang tải phiếu cũ để sửa, chép, đổi hay giao: mạng chậm thì giỏ hàng trống vài giây, phải nói ra cho người bán khỏi bấm lại. */
  const [dangMoCu, datDangMoCu] = useState(false);
  /**
   * Phiếu về tới nơi thì màn sang hóa đơn đó. Hộp bấm mở trong lúc đợi là của hóa đơn trước: để lại thì ghi nhầm số của hóa đơn trước vào phiếu này.
   * Riêng hộp Giao hàng được giữ và điền lại theo phiếu: bấm Giao hàng ở đơn đặt xong, người ta bấm luôn nút đó.
   */
  const moDaTai = (x: HoaDon) => {
    datHop((m) => (m === 'giao' && !x.doi ? m : null));
    chanBamDup();
    moThem(x);
  };
  const lenh = useLenh();
  const bangGia = useDanhMuc<{ id: string; ten: string }[]>('/api/bang-gia');
  const nguoi = useDanhMuc<{ id: string; ten: string }[]>('/api/nguoi-dung/ten');
  const taiKhoan = useDanhMuc<TaiKhoanQuy[]>('/api/tai-khoan-quy');

  const km = useKm(h, toi.id);
  const khoanSan = useDanhMuc<KhoanPhu[]>('/api/khoan-phu?dang_dung=1&loai=thu_khac');

  // Mất mạng: hóa đơn vào hàng đợi trên máy, có mạng thì tự gửi.
  const khoCho = `sq.cho.${toi.id}.${layChiNhanh()}`;
  const cho = useCho1(khoCho);
  // Người có quyền giảm giá duyệt được hóa đơn bị giữ lại của người bán khác trên máy này.
  const choDuyet = co('ban.giam_gia') ? docChoDuyet(toi.id, layChiNhanh()) : [];
  const mang = useMang();
  const guiHet = async () => {
    // Người khác vừa đăng nhập mà màn này chưa kịp gỡ: hóa đơn chờ là của người này, để lại cho người này gửi.
    const ma = await guiCho(khoCho, (b) =>
      layNguoiLam() === toi.id ? gui('/api/ban-hang', b) : Promise.reject(new LoiApi(401, 'Bạn cần đăng nhập')),
    );
    if (ma.length) bao(`Đã gửi ${ma.length} hóa đơn bán lúc mất mạng: ${ma.join(', ')}`);
  };
  const dsBangGia = bangGia?.map((b) => b.id).join();
  useEffect(() => {
    if (dsBangGia === undefined) return;
    const nap = async () => {
      if (!navigator.onLine) return;
      // Ra vào quầy liên tục thì không tải lại cả danh mục: bản lưu mới dưới hai phút vẫn dùng được.
      const khoa = `${layChiNhanh()}|${dsBangGia}`;
      if (napCuoi.khoa === khoa && Date.now() - napCuoi.luc < 2 * 60_000 && (await conDanhMuc(layChiNhanh()))) return;
      napCuoi = { khoa, luc: Date.now() };
      for (const u of DANH_MUC) await lay(u).catch(() => (napCuoi.luc = 0));
    };
    void nap();
    const t = setInterval(() => void nap(), 10 * 60_000);
    return () => clearInterval(t);
  }, [dsBangGia]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ đặt lại hẹn giờ khi mạng hoặc số hóa đơn chờ đổi; guiHet tạo mới mỗi lần vẽ
  useEffect(() => {
    if (cho.some((c) => !c.loi)) void guiHet();
    const gui = () => cho.some((c) => !c.loi) && void guiHet();
    const t = setInterval(gui, 20_000);
    addEventListener('vao-lai', gui); // Vừa đăng nhập lại thì gửi ngay, khỏi đợi lượt sau.
    return () => (clearInterval(t), removeEventListener('vao-lai', gui));
  }, [mang, cho.length]);

  // Đơn vị, giá, tồn hiện hành của hàng trong giỏ. `cua`: đã tra cho hóa đơn nào, bảng giá nào, những hàng nào.
  // `luu`: số của bản lưu trên máy vì lúc tra thì mất mạng, có thể cũ hơn giá trong giỏ.
  const [traGia, datTraGia] = useState<{ cua: string; donVi: DonVi[]; luu: boolean }>({ cua: '', donVi: [], luu: false });
  const { cua, donVi, luu } = traGia;
  const hangTrongGio = [...new Set(h.dong.map((d) => d.hang))].sort().join();
  const canTra = `${h.khoa}|${h.bangGia}|${hangTrongGio}`;
  const lanTra = useRef(0);
  const napDonVi = async () => {
    const lan = ++lanTra.current;
    if (!hangTrongGio) return datTraGia({ cua: '', donVi: [], luu: false });
    const { khoa, bangGia: bg } = h;
    const dangCho = dangChoGia(h);
    const hang = hangTrongGio.split(',');
    const r = await gui<DonVi[]>('/api/hang-hoa/don-vi', { hang, bang_gia_id: bg || null }).catch((e: Error) => {
      if (lan !== lanTra.current) return;
      // Đang bán bằng giá của bản lưu mà hỏi lại chưa được: để vậy, lát nữa hỏi tiếp. Người bán không vừa bấm gì nên khỏi báo.
      if (!dangCho && dungBanLuu) return datTraGia((x) => ({ ...x }));
      doi((x) => boGia(x, bg), khoa);
      baoLoi(dangCho ? new Error(`Chưa lấy được giá của bảng giá vừa chọn nên vẫn để bảng giá trước. ${e.message}`) : e);
    });
    // Trong lúc chờ đã thêm hàng, đổi bảng giá hay sang hóa đơn khác: lượt gửi sau mới là số của màn đang mở.
    if (!r || lan !== lanTra.current) return;
    const tuBanLuu = laBanLuu(r);
    datTraGia({ cua: canTra, donVi: r, luu: tuBanLuu });
    const giaCu = dayGia(moiNhat.current, khoa);
    doi((x) => apGia(x, bg, r, new Set(hang), tuBanLuu), khoa);
    // Người bán có thể đã đọc số tiền theo giá cũ cho khách rồi.
    if (h.choGia?.luu && !tuBanLuu && dayGia(moiNhat.current, khoa) !== giaCu)
      bao('Đã có mạng lại. Giá trong giỏ vừa đổi theo giá mới nhất, hãy xem lại tổng tiền');
  };
  const dungBanLuu = luu || !!h.choGia?.luu;
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ tra lại giá khi giỏ, bảng giá hoặc hóa đơn đổi; napDonVi tạo mới mỗi lần vẽ
  useEffect(() => {
    if (dangChoGia(h) || cua !== canTra) void napDonVi();
  }, [canTra, h.choGia]);
  // Mất mạng lúc hỏi giá nên đang dùng bản lưu: cứ hai giây hỏi lại một lần, tới khi máy chủ trả lời.
  // biome-ignore lint/correctness/useExhaustiveDependencies: hẹn lại sau mỗi câu trả lời, khi giỏ đổi và khi có mạng lại; napDonVi tạo mới mỗi lần vẽ
  useEffect(() => {
    if (!dungBanLuu || !navigator.onLine) return;
    const t = setTimeout(() => void napDonVi(), 2000);
    return () => clearTimeout(t);
  }, [traGia, h.choGia, canTra, mang]);

  // Mở hóa đơn cũ để sửa hoặc sao chép: /ban-hang?sua=id | ?chep=id. Bán cho một khách mở từ hồ sơ: ?khach=id
  const [ts, datTs] = useSearchParams();
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ mở hóa đơn cũ khi địa chỉ đổi, chạy lại sẽ nạp đè lên hóa đơn đang sửa
  useEffect(() => {
    const khach = ts.get('khach');
    if (khach) {
      datTs({}, { replace: true });
      datDangMoCu(true);
      layKhach(khach)
        .then((k) => {
          if (!k) throw new Error('Không thấy khách này ở chi nhánh đang làm');
          moDaTai(doiKhach(moi(0), tuKhach(k)));
        })
        .catch(baoLoi)
        .finally(() => datDangMoCu(false));
      return;
    }
    const id = ts.get('sua') ?? ts.get('chep') ?? ts.get('don') ?? ts.get('doi');
    if (!id) return;
    const laSua = !!ts.get('sua');
    const laDon = !!ts.get('don');
    const laDoi = !!ts.get('doi');
    datTs({}, { replace: true });
    datDangMoCu(true);
    lay<PhieuDayDu>(`/api/chung-tu/${id}`)
      // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
      .then(async (c) => {
        const [k, tuTinh] = await Promise.all([
          c.doi_tac_id ? layKhach(c.doi_tac_id).catch(() => undefined) : undefined,
          // Phần giảm nhờ chương trình thì để máy tính lại theo số lượng mới, phần người bán tự gõ thì giữ nguyên.
          laSua
            ? lay<{ tu_tinh: { dong: boolean[]; hoa_don: number } }>(`/api/khuyen-mai/cua-khach?${thamSo({ khach: c.doi_tac_id, sua: c.id })}`).then(
                (r) => r.tu_tinh,
              )
            : null,
        ]);
        const giamCu = giamConLai({ ...c, tien_hang: c.tien_hang ?? 0 }, tl.diem_gia);
        const hdTuTinh = tuTinh?.hoa_don === giamCu;
        const x: HoaDon = {
          ...moi(0),
          // Hóa đơn cũ tính theo bảng giá của nhóm khách thì bỏ khách cũng quay về giá chung.
          bangGiaTruoc: k?.nhom_bang_gia && k.nhom_bang_gia === c.bang_gia_id ? '' : undefined,
          dong: (laSua ? c.dong : c.dong.filter((d) => !d.qua_km_id)).map((d, i) => ({
            k: khoaMoi(),
            hang: d.hang_hoa_id,
            dv: d.don_vi_id,
            ma: d.ma,
            ten: d.ten,
            donVi: d.ten_don_vi,
            sl: Number(d.so_luong),
            gia: d.don_gia,
            giam: d.qua_km_id || tuTinh?.dong[i] ? 0 : d.giam_gia,
            quaKm: d.qua_km_id ? { id: d.qua_km_id, ten: '' } : undefined,
            suaGia: true,
            giamTay: laSua && !tuTinh?.dong[i],
            ghiChu: d.ghi_chu,
            theoDoi: d.theo_doi,
            quyDoi: Number(d.quy_doi),
            goc: d.don_vi_goc,
            lo: laSua ? d.lo?.map((l) => ({ ...l, so_luong: Number(l.so_luong) })) : null,
          })),
          khach: k ? tuKhach(k) : c.doi_tac_id ? { id: c.doi_tac_id, ten: c.doi_tac ?? '', sdt: c.doi_tac_sdt ?? '', no: c.doi_tac_no ?? 0 } : null,
          kenh: c.kenh || undefined,
          giam: hdTuTinh ? 0 : giamCu,
          giamTay: hdTuTinh ? false : laSua || giamCu > 0,
          voucher: laSua ? (c.voucher_ds[0] ?? c.voucher ?? undefined) : undefined,
          voucherThem: laSua ? c.voucher_ds.slice(1) : undefined,
          thuKhac: c.khoan_phu.length ? 0 : c.phu_phi,
          khoan: laDon ? undefined : c.khoan_phu,
          ghiChu: c.ghi_chu,
          bangGia: c.bang_gia_id ?? '',
          nguoiBan: laSua ? (c.nguoi_ban_id ?? '') : '',
          ...(laSua
            ? {
                thayCho: { id: c.id, ma: c.ma, no: c.tong - c.da_tra, thuHo: dangThuHo(c.giao), khach: c.doi_tac_id },
                tuNhap: true,
                tra: c.quy
                  .filter((q) => q.chieu === 'thu')
                  .map((q) => ({ phuong_thuc: q.phuong_thuc, tai_khoan_id: q.tai_khoan_id, so_tien: q.so_tien })),
              }
            : {}),
        };
        if (!x.tra.length) x.tra = moi(0).tra;
        if (laSua && c.diem_dung) {
          x.diem = c.diem_dung;
          if (x.khach) x.khach.diem = (x.khach.diem ?? 0) + c.diem_dung;
        }
        if (laSua && c.giao) x.giao = tuGiao(c.giao);
        if (laDoi) Object.assign(x, { dong: [], giam: 0, giamTay: false, thuKhac: 0, khoan: [], ghiChu: '', doi: moDoi(c) });
        if (laDon) {
          x.don = { id: c.id, ma: c.ma, coc: c.coc_con };
          x.giaoDat = c.giao_dat;
          x.dong = x.dong
            .map((d, i) => {
              const g = c.dong[i]!;
              return { ...d, giam: 0, sl: Number(g.so_luong) - Number(g.so_da_tra), dongDat: { id: g.id, sl: Number(g.so_luong), giam: g.giam_gia } };
            })
            .filter((d) => d.sl > 0);
          x.giam = Math.max(0, c.giam_gia - c.tra.filter((t) => t.trang_thai !== 'huy').reduce((a, t) => a + t.giam_gia, 0));
          x.giamTay = x.giam > 0;
        }
        moDaTai(x);
      })
      .catch(baoLoi)
      .finally(() => datDangMoCu(false));
  }, [ts]);

  const kq = useMemo(
    () => tinh(h, km.kms, donVi, tl.diem_gia, khoanSan?.filter((k) => k.tu_dong).map(tuDanhMuc)),
    [h, km.kms, donVi, tl.diem_gia, khoanSan],
  );
  const nang = nangGio(h.dong, donVi);
  const maVoucher = kq.voucher.filter((v) => v.giam).map((v) => v.ma);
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
  const thuHo = h.giao?.thu_ho ? tienThuHo(no, noTruocHoaDon(h)) : 0;
  // Khách đã trả trước thì bên giao chỉ thu phần còn thiếu thật.
  const truTruoc = h.giao?.thu_ho && no > 0 ? no - thuHo : 0;
  const chenh = tra0 ? kq.tong - h.doi!.ghiNo - tra0.hoan : 0;
  const quaNo = !tra0 && quaHanMuc(h, no - thuHo);
  const ck = h.doi
    ? h.tra[0]!.phuong_thuc === 'chuyen_khoan' && chenh > 0
      ? { tk: h.tra[0]!.tai_khoan_id, tien: chenh }
      : null
    : (tra.filter((t) => t.phuong_thuc === 'chuyen_khoan' && t.so_tien > 0).map((t) => ({ tk: t.tai_khoan_id, tien: t.so_tien }))[0] ?? null);
  const tkQr = ck ? tkNhan(taiKhoan, ck.tk) : undefined;

  /** Hóa đơn đang hiện trên màn, tới đúng lúc này. */
  const hienTai = () => moiNhat.current.find((x) => x.khoa === dangMo.current) ?? moiNhat.current.at(-1)!;
  /** Mở thêm một hóa đơn trống và chuyển sang nó. */
  const moTab = () => {
    const x = moi(Math.max(0, ...moiNhat.current.map((y) => y.so)) + 1);
    datDs((a) => [...a, x]);
    datDang(x.khoa);
    return x.khoa;
  };
  /** Hóa đơn nhận món vừa quét. Hóa đơn đang gửi đi hoặc vừa ghi xong thì món đó là của khách sau: đưa vào hóa đơn kế tiếp. */
  const noiNhan = () => {
    const nhanDuoc = (khoa: string) => khoa !== khoaGhi.current && moiNhat.current.some((x) => x.khoa === khoa);
    return [h.khoa, hienTai().khoa].find(nhanDuoc) ?? moTab();
  };
  const themHang = (r: HangTim) => {
    const them = (x: HoaDon): HoaDon => {
      // Quét đúng số serial hoặc số lô thì ghi luôn vào dòng hàng.
      if (r.lo) {
        const i = x.dong.findIndex((d) => d.dv === r.don_vi_id && !d.quaKm && (d.lo?.length || r.theo_doi === 'serial'));
        const co_ = x.dong[i]?.lo ?? [];
        if (r.theo_doi === 'serial' && x.dong.some((d) => d.lo?.some((l) => l.id === r.lo!.id)))
          return (setTimeout(() => bao(`Serial ${r.lo!.so_lo} đã có trong hóa đơn`)), x);
        const lo = co_.some((l) => l.id === r.lo!.id)
          ? co_.map((l) => (l.id === r.lo!.id ? { ...l, so_luong: l.so_luong + Number(r.quy_doi) } : l))
          : [...co_, { ...r.lo, so_luong: Number(r.quy_doi) }];
        if (i >= 0) return { ...x, dong: x.dong.map((d, j) => (j === i ? { ...d, lo, sl: tongLo(lo) / Number(r.quy_doi) } : d)) };
        return { ...x, dong: [...x.dong, { ...dongMoi(r), lo }] };
      }
      return { ...x, dong: themDong(x.dong, r) };
    };
    // Tra theo một bảng giá, lúc về thì hóa đơn đã sang bảng khác: thêm vào rồi hỏi lại giá.
    doi((x) => (x.bangGia === h.bangGia ? them(x) : hoiLaiGia(them(x))), noiNhan());
    // Giá món này vừa đổi so với dòng đang có trong giỏ: hỏi lại giá để hiện ra cho người bán thấy.
    if (h.dong.some((d) => giaVuaDoi(d, [r]) !== null)) void napDonVi();
    oTim.current?.focus();
  };
  const themNhieu = (ds: MonVao[]) => {
    doi((x) => ({ ...x, dong: ds.reduce((a, m) => themDong(a, m.r, m), x.dong) }));
    bao(`Đã đưa ${ds.length} dòng vào giỏ`);
    datHop(null);
    oTim.current?.focus();
  };
  /** Vừa thu nợ xong: lấy lại số nợ của khách cho mọi hóa đơn đang mở. */
  const napKhach = async (id: string) => {
    const k = await layKhach(id);
    if (k) datDs((a) => a.map((x) => (x.khach?.id === id ? { ...x, khach: { ...x.khach, no: k.no, choThuHo: k.cho_thu_ho } } : x)));
  };
  const chonKhach = (k: DongKhach) => doi((x) => doiKhach(x, tuKhach(k)));
  const suaDong = (k: string, o: Partial<DongGio>) => doi((x) => ({ ...x, dong: x.dong.map((d) => (d.k === k ? { ...d, ...o } : d)) }));
  const themTab = () => {
    moTab();
    setTimeout(() => oTim.current?.focus());
  };
  const dongTab = (khoa: string) => {
    datDs((a) => {
      const con = a.filter((x) => x.khoa !== khoa);
      return con.length ? con : [moi(1)];
    });
    if (khoa === dangMo.current) datDang(moiNhat.current.at(-1)!.khoa);
  };

  // Đơn đặt chỉ giữ phần giảm tay; khuyến mại tính lúc giao.
  const dongDat = h.dong.filter((d) => !d.quaKm);
  const datGoc = dongDat.reduce((a, d) => a + tienDong(d.sl, d.gia) - giamDongTay(d), 0);
  const datGiam = h.giamPt !== null ? phanTram(datGoc, h.giamPt) : h.giam;
  const phieuTam = () => ({
    loai: 'HD',
    ma: 'Tạm tính',
    tru_coc: truCoc,
    khuyen_mai: [...new Set([...kq.tenKm, kq.kmHd, kq.giamNhom ? `Nhóm ${h.khach!.nhom}` : '', ...maVoucher.map((m) => `Voucher ${m}`)])]
      .filter(Boolean)
      .join(', '),
    doi_tac: h.khach?.ten,
    doi_tac_sdt: h.khach?.sdt,
    nguoi_tao: toi.ten,
    tien_hang: kq.tienHang,
    giam_gia: kq.giam,
    phu_phi: kq.thuKhac,
    khoan_phu: kq.khoan,
    tong: kq.tong,
    ghi_chu: h.ghiChu,
    kenh: h.kenh,
    diem_dung: kq.diem,
    giao: h.giao && { ...h.giao, trong_luong: h.giao.trong_luong ?? nang, doi_tac: h.giao.ten, thu_ho: thuHo },
    dong: h.dong.map((d, i) => ({
      ten: d.ten,
      ten_don_vi: d.donVi,
      so_luong: d.sl,
      ma: d.ma,
      don_gia: d.gia,
      giam_gia: kq.giamDong[i],
      thanh_tien: kq.dong[i]?.thanhTien,
      ghi_chu: d.ghiChu,
      qua_km_id: d.quaKm?.id,
      theo_doi: d.theoDoi,
      lo: d.lo?.length ? d.lo : null,
    })),
  });

  /** Tiền trên màn chưa phải số cuối vì máy chủ chưa trả lời xong: đang đợi gì. Ghi lúc này là ghi sai giá hoặc mất phần giảm của khách. */
  const doiSo = dangChoGia(h)
    ? 'Đang lấy giá theo bảng giá vừa chọn, đợi một chút'
    : km.cho === 'dang_tai'
      ? 'Đang xem hóa đơn này được khuyến mại gì, đợi một chút'
      : '';
  /** Lần bấm Thanh toán lúc còn đang đợi số. Đợi xong mà tiền không đổi thì ghi tiếp, người bán khỏi phải canh để bấm lại. */
  const [bamSom, datBamSom] = useState<{ dau: string; tong: number } | null>(null);
  // Không khai danh sách phụ thuộc: mọi lần vẽ đều xem lại, vì số có thể về từ nhiều nơi.
  useEffect(() => {
    if (!bamSom || lenh.dang) return;
    const conNguyen = dauHoaDon(h) === bamSom.dau;
    if (conNguyen && doiSo) return;
    datBamSom(null);
    // Trong lúc đợi đã sửa hóa đơn, sang hóa đơn khác hay mở hộp khác thì lần bấm đó không còn giá trị.
    if (!conNguyen || document.querySelector('dialog[open]')) return;
    if (km.cho || km.chuaTai || km.chuaHoi.length)
      return baoLoi(new Error('Chưa hỏi được khuyến mại nên chưa ghi hóa đơn. Xem dòng báo dưới giỏ hàng rồi bấm Thanh toán lại'));
    if (kq.tong !== bamSom.tong) return bao(`Khách phải trả vừa đổi từ ${vnd(bamSom.tong)} đ thành ${vnd(kq.tong)} đ. Xem lại rồi bấm Thanh toán`);
    void thanhToan();
  });
  const thanhToan = (daHoi = false) =>
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
    lenh.chay(async () => {
      if (h.doi && !h.doi.dong.some((d) => d.sl)) throw new Error('Chưa gõ số lượng hàng khách trả lại');
      if (!h.dong.length) throw new Error('Chưa có hàng nào trong hóa đơn');
      if (h.dong.some((d) => !d.sl)) throw new Error('Có dòng số lượng bằng 0');
      if (kq.loi || loiTra) throw new Error(kq.loi || loiTra);
      if (dangTraMa.current) throw new Error('Đang tra mã vừa quét. Đợi món đó hiện trong giỏ rồi bấm lại');
      if (doiSo) return (bao(doiSo), datBamSom({ dau: dauHoaDon(h), tong: kq.tong }));
      if (km.cho) {
        km.taiLai();
        throw new Error('Chưa lấy xong khuyến mại của hóa đơn cũ nên chưa tính đúng tiền. Đợi vài giây rồi bấm lại');
      }
      for (const d of h.dong) {
        const can = Math.round(d.sl * (d.quyDoi ?? 1) * 1000) / 1000;
        if (d.theoDoi === 'serial' && tongLo(d.lo) !== can)
          throw new Error(`${d.ten}: cần chọn đủ ${soLe(can)} serial, mới chọn ${soLe(tongLo(d.lo))}`);
        if (d.lo?.length && tongLo(d.lo) !== can)
          throw new Error(`${d.ten}: số lượng theo lô là ${soLe(tongLo(d.lo))}, dòng hàng là ${soLe(can)}. Hãy chọn lại lô`);
      }
      if (!h.doi && no > 0 && !h.khach) throw new Error('Khách lẻ phải trả đủ tiền. Muốn ghi nợ thì chọn khách hàng');
      if (tl.xac_nhan_ban && !daHoi) return datHop('xn');
      await khoaLai(h.doi ? doiHang : ghiBan);
    });
  /**
   * Khóa hóa đơn trong lúc gửi đi, vì số đã gửi thì sửa trên màn cũng không vào sổ. Đưa con trỏ về ô tìm để quét được ngay hàng của khách sau.
   */
  const khoaLai = async (viec: () => Promise<void>) => {
    const dangO = document.activeElement as HTMLElement | null;
    datGhi(h.khoa);
    oTim.current?.focus();
    try {
      await viec();
    } catch (e) {
      // Người bán đã sang khách sau: nói rõ hóa đơn nào chưa ghi được, giữ nguyên màn đang bán.
      if (hienTai().khoa !== h.khoa) throw new Error(`${tenTab(h)} chưa ghi được: ${(e as Error).message}`);
      setTimeout(() => document.activeElement === oTim.current && !oTim.current?.value && dangO?.focus());
      throw e;
    } finally {
      datGhi('');
    }
  };
  const baoXong = (r: Xong) => {
    const thua = tt.thua ? `. Tiền thừa ${vnd(tt.thua)} đ` : '';
    if (r.da_co)
      return baoLoi(new Error(`Hóa đơn này đã được ghi từ lần bấm trước, mã ${r.ma}. Nếu bạn vừa sửa giỏ hàng, hãy mở ${r.ma} để chỉnh lại`));
    if (r.choGui) return bao(`Đang mất mạng. Đã giữ hóa đơn ${vnd(kq.tong)} đ trên máy, có mạng sẽ tự gửi${thua}`);
    bao(
      `Đã bán ${r.ma}, ${vnd(kq.tong)} đ${thua}${thuHo ? `. Bên giao thu hộ ${vnd(thuHo)} đ` : ''}${truTruoc ? `. Trừ vào tiền khách trả trước ${vnd(truTruoc)} đ` : ''}${no && !thuHo && !truTruoc ? `. Còn nợ ${vnd(no)} đ` : ''}${cauTang(r)}`,
    );
  };
  const ghiBan = async () => {
    const than = {
      khoa_lap: h.khoa,
      khach_id: h.khach?.id ?? null,
      nguoi_ban_id: h.nguoiBan || null,
      bang_gia_id: h.bangGia || null,
      giam_gia: kq.giam,
      thu_khac: kq.thuKhac,
      khoan_phu: kq.khoan,
      ghi_chu: h.ghiChu,
      thay_cho_id: h.thayCho?.id ?? null,
      don_dat_id: h.don?.id ?? null,
      voucher: maVoucher[0] ?? null,
      voucher_them: maVoucher.slice(1),
      kenh: h.kenh ?? '',
      diem_dung: kq.diem,
      giao: h.giao ? guiGiao(h.giao, thuHo, nang) : null,
      thanh_toan: tra.filter((t) => t.so_tien > 0).map((t) => roTaiKhoan(taiKhoan, t)),
      dong: h.dong.map((d, i) => ({
        don_vi_id: d.dv,
        dong_dat_id: d.dongDat?.id ?? null,
        so_luong: d.sl,
        don_gia: d.gia,
        giam_gia: kq.giamDong[i],
        ghi_chu: d.ghiChu,
        qua_km_id: d.quaKm?.id ?? null,
        lo: guiChon(d.lo),
      })),
    };
    const luc = new Date(bayGio()).toISOString();
    const r = await gui<Xong>('/api/ban-hang', than).catch((e: LoiApi): Xong => {
      if (e.ma !== 0) return hoiCa(e);
      if (h.thayCho || h.don || than.voucher || than.giao || than.diem_dung)
        throw new Error(
          'Đang mất mạng. Sửa hóa đơn, giao hàng, dùng voucher, trả bằng điểm phải có mạng. Có mạng lại thì bấm Thanh toán lần nữa, app không ghi hai lần. Muốn lập lại từ đầu thì xem danh sách Hóa đơn trước, vì hóa đơn này có thể đã vào sổ',
        );
      // Cùng khóa lập nên dù lần gửi vừa rồi đã tới máy chủ thì cũng không ghi hai lần.
      // Mở lại để sửa thì giữ đúng giá đã thu của khách, không tự lấy giá mới.
      const hd = { ...h, khoan: kq.chonKhoan, choGia: undefined };
      themCho(khoCho, { khoa: h.khoa, body: { ...than, mat_mang_luc: luc }, hd, tong: kq.tong, luc });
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
    baoXong(r);
    // In theo bản máy chủ vừa ghi. Tải không được thì in bản đang có trên máy, để khách vẫn có hóa đơn cầm về. Trừ khi hóa đơn đã ghi từ lần bấm trước:
    // giỏ hàng có thể đã sửa, in ra là khác với sổ.
    const banIn = () => lay<PhieuDayDu>(`/api/chung-tu/${r.id}`).catch((e) => (r.da_co ? Promise.reject(e) : { ...ban, ma: r.ma }));
    await xongPhieu(async () => inChungTu(r.id ? await banIn() : ban, tl));
  };
  const xongPhieu = async (viecIn: () => Promise<unknown>) => {
    // Đang gõ dở ở hóa đơn của khách sau thì đừng giật con trỏ đi.
    const dangXem = hienTai().khoa === h.khoa;
    dongTab(h.khoa);
    datNapLuoi((n) => n + 1);
    if (dangXem) oTim.current?.focus();
    // Không đợi in: mạng treo lúc tải hóa đơn để in thì khách sau vẫn tính tiền được.
    if (tuIn)
      hangIn = hangIn
        .then(viecIn)
        .catch(() => baoLoi(new Error('Phiếu đã lập xong, chỉ chưa in được. Có mạng thì mở phiếu đó rồi bấm In')))
        // In xong mà người bán đã sang ô khác của hóa đơn mới thì để yên, đừng giật con trỏ về.
        .then(() => document.activeElement?.matches('input, select, textarea') || oTim.current?.focus());
    // Khóa nút Thanh toán thêm một nhịp: màn đã sang hóa đơn đang chờ của khách khác, bấm đúp là ghi luôn hóa đơn đó.
    await quaBamDup();
  };
  /** Chưa mở ca thì mở luôn hộp Ca làm việc, giỏ hàng vẫn giữ nguyên. Bị từ chối vì giá thì hỏi lại giá, để dòng nào đổi giá hiện ra ngay. */
  const hoiCa = (e: LoiApi): never => {
    if (e.kem?.can_mo_ca) datHop('ca');
    if (e.kem?.gia_doi) void napDonVi();
    throw e;
  };
  const doiHang = async () => {
    const d = h.doi!;
    if (d.ghiNo && !h.khach) throw new Error('Khách lẻ phải trả đủ tiền');
    const cachTra = roTaiKhoan(taiKhoan, h.tra[0]!);
    const r = await gui<Record<'tra' | 'ban', { id: string; ma: string }>>('/api/doi-hang', {
      tra: {
        khoa_lap: d.khoa,
        hoa_don_id: d.id,
        phi_tra: d.phi,
        thu_khac_hoan: d.hoan ?? 0,
        ghi_chu: h.ghiChu,
        dong: d.dong.filter((x) => x.sl).map((x) => ({ dong_goc_id: x.id, so_luong: x.sl, lo: guiChon(x.lo) })),
      },
      ban: {
        khoa_lap: h.khoa,
        nguoi_ban_id: h.nguoiBan || null,
        bang_gia_id: h.bangGia || null,
        giam_gia: kq.giam,
        thu_khac: kq.thuKhac,
        khoan_phu: kq.khoan,
        ghi_chu: h.ghiChu,
        kenh: h.kenh ?? '',
        diem_dung: kq.diem,
        voucher: maVoucher[0] ?? null,
        voucher_them: maVoucher.slice(1),
        dong: h.dong.map((x, i) => ({
          don_vi_id: x.dv,
          so_luong: x.sl,
          don_gia: x.gia,
          giam_gia: kq.giamDong[i],
          ghi_chu: x.ghiChu,
          qua_km_id: x.quaKm?.id ?? null,
          lo: guiChon(x.lo),
        })),
      },
      phuong_thuc: cachTra.phuong_thuc,
      tai_khoan_id: cachTra.tai_khoan_id,
      ghi_no: d.ghiNo,
      chenh,
    }).catch(hoiCa);
    bao(
      `Đã đổi hàng: nhận lại ${r.tra.ma}, bán ${r.ban.ma}. ${chenh > 0 ? `Khách trả thêm ${vnd(chenh)} đ` : chenh < 0 ? `Trả lại khách ${vnd(-chenh)} đ` : 'Hai bên bằng tiền'}`,
    );
    await xongPhieu(async () => {
      for (const id of [r.tra.id, r.ban.id]) await inChungTu(await lay<PhieuDayDu>(`/api/chung-tu/${id}`), tl);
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
      F4: () => (!h.don && !h.doi && h.khach && doi((x) => doiKhach(x, null)), setTimeout(() => oKhach.current?.focus())),
      F6: () => co('ban.giam_gia') && datHop('giam'),
      F8: () => document.getElementById('khach-dua')?.focus(),
      F9: () => void thanhToan(),
      F11: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
    };
    if (!viec[e.key]) return;
    e.preventDefault();
    // Giữ phím thì máy tự bấm lặp lại: giữ F9 là ghi luôn hóa đơn kế tiếp.
    if (e.repeat) return;
    // Hóa đơn trên màn đang gửi đi thì các phím sửa hóa đơn chưa dùng được.
    if (dangGhi !== h.khoa || !['F4', 'F6', 'F8'].includes(e.key)) viec[e.key]!();
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => phim.current(e);
    window.addEventListener('keydown', f);
    oTim.current?.focus();
    return () => window.removeEventListener('keydown', f);
  }, []);

  const doiTra = (o: Partial<Tra>, i = 0) =>
    doi((x) => {
      const goHai = x.goHai || (i > 0 && o.so_tien !== undefined);
      // Chia hai cách trả: gõ số của cách thứ nhất thì cách thứ hai tự nhận phần còn lại, cho tới khi người bán tự gõ nó.
      const conLai = !goHai && i === 0 && o.so_tien !== undefined && x.tra.length === 2 ? Math.max(0, phaiThu - o.so_tien) : null;
      return {
        ...x,
        goHai,
        tuNhap: x.tuNhap || o.so_tien !== undefined,
        tra: x.tra.map((t, j) => (j === i ? { ...t, ...o } : conLai !== null ? { ...t, so_tien: conLai } : t)),
      };
    });
  const noiDat = h.giaoDat ? diaChiDu(h.giaoDat) : '';
  /** Nơi giao điền sẵn: ghi trên đơn đặt thì lấy đơn, không thì hồ sơ khách. */
  const giaoSan: Partial<Giao> = {
    ...(h.giaoDat && tuGiaoDat(h.giaoDat)),
    ...(h.giaoDat && noiDat
      ? { nguoi_nhan: h.giaoDat.nguoi_nhan || h.khach?.ten || '', sdt: h.giaoDat.sdt || h.khach?.sdt || '' }
      : {
          nguoi_nhan: h.khach?.ten ?? '',
          sdt: h.khach?.sdt ?? '',
          dia_chi: h.khach?.diaChi ?? '',
          khu_vuc: h.khach?.khuVuc ?? '',
          phuong_xa: h.khach?.phuongXa ?? '',
        }),
  };
  const dongDang = typeof hop === 'object' && hop && 'k' in hop ? h.dong.find((d) => d.k === hop.k) : undefined;

  const nutTra = (
    <button
      type="button"
      className="nut tra"
      disabled={lenh.dang || !h.dong.length || !!doiSo}
      data-thieu={viSaoMo(!h.dong.length && 'Giỏ hàng đang trống. Hãy thêm hàng trước', doiSo)}
      onClick={() => void thanhToan()}
    >
      {lenh.dang ? (
        'Đang ghi hóa đơn'
      ) : dangChoGia(h) ? (
        'Đang lấy giá mới'
      ) : (
        <>
          {h.doi ? 'Đổi hàng' : 'Thanh toán'}
          <span className="phim"> (F9)</span>
        </>
      )}
    </button>
  );
  // Sửa hóa đơn làm tổng tăng: một nút thu đúng phần thiếu. Nằm cùng dòng Còn nợ, chỗ luôn thấy dù màn thấp hay hẹp.
  const nutThuDu = h.thayCho && !h.doi && mot && no > 0 && !h.giao?.thu_ho && (
    <button type="button" className="nut thu-du" onClick={() => (doiTra({ so_tien: phaiThu }), chanBamDup())}>
      Khách trả thêm {vnd(no)} đ cho đủ
    </button>
  );

  return (
    <div className="quay">
      <DauQuay
        tim={
          <GoiY<HangTim>
            goiY="Tìm hàng hoặc quét mã (F3)"
            o={oTim}
            nhanh
            url={(q) => `/api/hang-hoa/tim?${thamSo({ ban: 1, q, bang_gia: h.bangGia, co: 12 })}`}
            ve={veHangBan}
            chon={themHang}
            dangTra={dangTraMa}
            them={co('hang.sua') ? (q) => (datTenHang(q), datHop('nhanh')) : undefined}
          />
        }
        ds={ds}
        dang={h.khoa}
        dangGhi={dangGhi}
        chon={datDang}
        dong={(x) => (x.dong.length ? datHop({ loai: 'dong', khoa: x.khoa }) : dongTab(x.khoa))}
        them={themTab}
        mang={mang}
        cho={cho.length}
        duyet={choDuyet.length}
        mo={(v) => (v === 'nhanh' && datTenHang(''), datHop(v))}
      />

      <main className="san">
        <div className={`gio ${luoi ? 'co-luoi' : ''}`}>
          <section className="khoi ds-dong" aria-label="Giỏ hàng" inert={dangGhi === h.khoa}>
            {h.doi && <KhoiDoi d={h.doi} doi={(d) => doi((x) => ({ ...x, doi: d }))} />}
            {dangMoCu && (
              <p className="trong-rong" role="status">
                Đang mở phiếu, đợi một chút
              </p>
            )}
            {!h.dong.length && !dangMoCu && (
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
              // Lúc mất mạng thì giá tra được lấy từ bản lưu trên máy, có thể cũ hơn giá trong giỏ, nên không so.
              const giaNay = mang && !luu && !h.choGia && cua === canTra ? giaVuaDoi(d, donVi) : null;
              return (
                <div className="dong" key={d.k}>
                  <span className="stt mo">{i + 1}</span>
                  <div className="ten-h">
                    <b>{d.ten}</b>
                    <div className="mo nho">
                      {d.ma}
                      {con !== null && u?.loai !== 'dich_vu' && <span className={con < d.sl ? 'am' : ''}> · Tồn {soLe(con)}</span>}
                      <button
                        type="button"
                        className="nut trong nho"
                        style={{ minHeight: 24, padding: '0 6px' }}
                        onClick={() => datHop({ loai: 'ghi', k: d.k })}
                      >
                        {d.ghiChu || 'Ghi chú'}
                      </button>
                      {(kq.tenKm[i] || d.quaKm) && (
                        <span className="the xanh">{[d.quaKm && 'Hàng tặng', kq.tenKm[i]].filter(Boolean).join(': ')}</span>
                      )}
                    </div>
                    {giaNay !== null && (
                      <button type="button" className="nut nho" onClick={() => suaDong(d.k, { gia: giaNay })}>
                        Giá bán nay là {vnd(giaNay)}. Bấm để lấy giá này
                      </button>
                    )}
                    {d.theoDoi && (
                      <NutLo
                        h={{ id: d.hang, ten: d.ten, theo_doi: d.theoDoi }}
                        cach="chon"
                        tuyChon
                        can={d.sl * (d.quyDoi ?? 1)}
                        donVi={d.goc ?? (d.quyDoi === 1 ? d.donVi : 'đơn vị nhỏ nhất')}
                        ds={d.lo}
                        doi={(lo, t) => suaDong(d.k, { lo, ...(lo.length ? { sl: t / (d.quyDoi ?? 1) } : {}) })}
                      />
                    )}
                  </div>
                  <select
                    className="dv"
                    aria-label={`Đơn vị của ${d.ten}`}
                    disabled={!!d.dongDat || !!d.quaKm}
                    value={d.dv}
                    onChange={(e) => {
                      const x = dv.find((y) => y.don_vi_id === e.target.value)!;
                      suaDong(d.k, {
                        ...KHONG_GIAM,
                        dv: x.don_vi_id,
                        donVi: x.don_vi,
                        gia: x.gia_ban,
                        suaGia: false,
                        quyDoi: Number(x.quy_doi),
                        lo: null,
                      });
                    }}
                  >
                    {dv.length ? (
                      dv
                        .filter((x) => x.ban_duoc !== false || x.don_vi_id === d.dv)
                        .map((x) => (
                          <option key={x.don_vi_id} value={x.don_vi_id}>
                            {x.don_vi}
                          </option>
                        ))
                    ) : (
                      <option value={d.dv}>{d.donVi}</option>
                    )}
                  </select>
                  <div className="sl">
                    <button type="button" aria-label={`Bớt ${d.ten}`} onClick={() => suaDong(d.k, { sl: botSl(d.sl) })}>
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
                        if (e.key === 'ArrowUp') e.preventDefault(), e.currentTarget.blur(), suaDong(d.k, { sl: congSl(d.sl, 1) });
                        if (e.key === 'ArrowDown') e.preventDefault(), e.currentTarget.blur(), suaDong(d.k, { sl: botSl(d.sl) });
                      }}
                    />
                    <button type="button" aria-label={`Thêm ${d.ten}`} onClick={() => suaDong(d.k, { sl: congSl(d.sl, 1) })}>
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className="nut trong gia"
                    disabled={!co('ban.giam_gia') || !!d.quaKm}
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
                    type="button"
                    className="nut trong xoa"
                    aria-label={`Xóa ${d.ten}`}
                    onClick={() => (doi((x) => ({ ...x, dong: x.dong.filter((y) => y.k !== d.k) })), chanBamDup())}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
          </section>
          <GoiYKm h={h} km={km} donVi={donVi} tienHang={kq.tienHang} doi={doi} them={themHang} />
          {luoi && <Luoi key={napLuoi} bangGia={h.bangGia} chon={themHang} />}
          <div className="hang-nut">
            <button
              type="button"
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

        <aside className="khoi tra-tien" aria-label="Thanh toán" inert={dangGhi === h.khoa}>
          <KhachQuay
            h={h}
            o={oKhach}
            chon={(k) => (chonKhach(k), oTim.current?.focus())}
            bo={() => doi((x) => doiKhach(x, null))}
            them={(ten) => (datTenKhach(ten), datHop('khach'))}
            thuNo={() => datHop('thu_no')}
            lai={(k) => void napKhach(k.id).catch(baoLoi)}
          />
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
              <select value={h.bangGia} onChange={(e) => doi((x) => chonBangGia(x, e.target.value))}>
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
            <button
              type="button"
              className="nut"
              disabled={!co('ban.giam_gia')}
              onClick={() => datHop('giam')}
              style={{ width: 140, justifyContent: 'flex-end' }}
            >
              {h.giamPt !== null && <span className="mo">{soLe(h.giamPt)}%</span>}
              {vnd(kq.giam)}
            </button>
            {h.thayCho && h.giamTay && h.giam > 0 && (
              <span className="mo nho" style={{ gridColumn: '1 / -1' }}>
                Giữ mức giảm {vnd(h.giam)} đ của hóa đơn cũ vì không khớp chương trình nào. Đổi số lượng thì xem lại mức này.
              </span>
            )}
            {kq.kmHd && (
              <>
                <span className="mo">Khuyến mại</span>
                <span className="the xanh">{kq.kmHd}</span>
              </>
            )}
            {kq.giamNhom > 0 && (
              <>
                <span className="mo">{/^nhóm\s/i.test(h.khach!.nhom ?? '') ? h.khach!.nhom : `Nhóm ${h.khach!.nhom}`}</span>
                <span className="the xanh">Giảm {soLe(h.khach!.giamNhom)}%</span>
              </>
            )}
            {tl.dung_khuyen_mai && <OVoucher h={h} kq={kq} doi={doi} mo={() => datHop('voucher')} />}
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
            <span>
              Thu khác{' '}
              <button type="button" className="nut trong nho nut-phu" onClick={() => datHop('khoan')}>
                Chọn khoản
              </button>
              {kq.khoan.map((k, i) => (
                <span key={i} className="mo nho khoan-ten">
                  {k.ten} {vnd(k.so_tien)}
                </span>
              ))}
            </span>
            {kq.khoan.length ? (
              <button type="button" className="nut" style={{ width: 140, justifyContent: 'flex-end' }} onClick={() => datHop('khoan')}>
                {vnd(kq.thuKhac)}
              </button>
            ) : (
              <OSo gt={h.thuKhac} toiDa={1e11} doi={(n) => doi((x) => ({ ...x, thuKhac: n, khoan: [] }))} aria-label="Thu khác" />
            )}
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
              <button type="button" className="nut" style={{ justifySelf: 'start' }} onClick={() => datHop('giao')}>
                <Truck size={16} />
                Giao hàng tận nơi
                {noiDat && <span className="mo nho">Đơn ghi giao tới {noiDat}</span>}
              </button>
            )
          )}
          {h.doi && tra0 && (
            <div className="cap" style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <span>Tiền hàng khách trả lại</span>
              <b>{vnd(tra0.tien)}</b>
              {!!h.doi.conHoan && (
                <>
                  <span>Thu khác hoàn lại</span>
                  <OSo
                    gt={h.doi.hoan ?? 0}
                    toiDa={h.doi.conHoan}
                    aria-label="Thu khác hoàn lại"
                    doi={(hoan) => doi((x) => ({ ...x, doi: { ...x.doi!, hoan } }))}
                  />
                </>
              )}
              <span>Phí trả hàng</span>
              <OSo
                gt={h.doi.phi}
                toiDa={tra0.tien + (h.doi.hoan ?? 0)}
                aria-label="Phí trả hàng"
                doi={(phi) => doi((x) => ({ ...x, doi: { ...x.doi!, phi } }))}
              />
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
          )}
          {h.tra.slice(0, h.doi ? 1 : undefined).map((t, i) => {
            return (
              <div key={i} className="cot" style={{ gap: 8, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <div className="pt" role="group" aria-label="Phương thức thanh toán">
                  {Object.entries(PHUONG_THUC).map(([k, ten]) => (
                    <button
                      type="button"
                      key={k}
                      className={`nut ${t.phuong_thuc === k ? 'chon' : ''}`}
                      aria-pressed={t.phuong_thuc === k}
                      onClick={() => doiTra({ phuong_thuc: k, tai_khoan_id: null }, i)}
                    >
                      {ten}
                    </button>
                  ))}
                </div>
                <ChonTaiKhoan ds={taiKhoan} tra={t} ten="Tài khoản nhận" doi={(tai_khoan_id) => doiTra({ tai_khoan_id }, i)} />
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
                          type="button"
                          className="nut trong"
                          aria-label="Bỏ phương thức này"
                          onClick={() => doi((x) => ({ ...x, goHai: false, tra: x.tra.filter((_, j) => j !== i) }))}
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
              <button type="button" className="nut" onClick={() => datHop('qr')}>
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
                <button type="button" key={n} className="nut" onClick={() => doiTra({ so_tien: n })}>
                  {vnd(n)}
                </button>
              ))}
            </div>
          )}
          {!h.doi && (
            <>
              <button
                type="button"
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
                {truTruoc > 0 && (
                  <>
                    <span>Trừ vào tiền khách trả trước</span>
                    <b>{vnd(truTruoc)}</b>
                  </>
                )}
                <b>{no > 0 ? (h.giao?.thu_ho ? 'Bên giao thu hộ' : 'Còn nợ') : 'Tiền thừa'}</b>
                <b className={no > 0 ? 'am' : ''} data-thua>
                  {vnd(no > 0 ? no - truTruoc : tt.thua)}
                </b>
                {nutThuDu}
              </div>
            </>
          )}
          {quaNo && <p className="loi">Khách này được nợ tối đa {vnd(h.khach!.noToiDa)} đ. Hãy thu thêm tiền.</p>}
          {(kq.loi || loiTra) && <p className="loi">{kq.loi || loiTra}</p>}
          {h.thayCho && (
            <p className="the vang" style={{ whiteSpace: 'normal' }}>
              Đang sửa <NoiPhieuMa id={h.thayCho.id} ma={h.thayCho.ma} />. Khi thanh toán, hóa đơn cũ bị hủy và thay bằng hóa đơn này.
            </p>
          )}
          {h.don && (
            <p className="the vang" style={{ whiteSpace: 'normal' }}>
              Đang giao hàng cho đơn <NoiPhieuMa id={h.don.id} ma={h.don.ma} />.
            </p>
          )}
          {nutTra}
          {!h.thayCho && !h.don && !h.doi && tl.dung_dat_hang && (
            <button
              type="button"
              className="nut"
              disabled={!h.dong.length || dangChoGia(h)}
              onClick={() => (h.khach ? (void napDonVi(), datHop('dat')) : baoLoi(new Error('Đặt hàng thì phải chọn khách trước')))}
            >
              <ClipboardList size={16} />
              Đặt hàng, nhận cọc
            </button>
          )}
          <button
            type="button"
            className="nut"
            disabled={!h.dong.length || dangChoGia(h)}
            onClick={() => void inPhieu(mauIn(phieuTam(), tl, { tamTinh: true, tk: tkNhan(taiKhoan), maQr: maQuay(h.khoa) }))}
          >
            <Printer size={16} />
            In tạm tính
          </button>
          <button
            type="button"
            className="nut"
            disabled={!h.dong.length || dangChoGia(h)}
            onClick={() => void inChungTu(baoGiaTu(phieuTam()), tl).catch(baoLoi)}
          >
            <Printer size={16} />
            In báo giá
          </button>
        </aside>
      </main>
      {/* Màn hẹp: tiền phải trả và nút Thanh toán luôn nằm dưới tay, không phải cuộn qua cả màn mới thấy. */}
      <div className="thanh-tra">
        {nutThuDu}
        <div>
          <span className="mo nho">{h.doi ? (chenh >= 0 ? 'Thu thêm' : 'Trả lại') : no > 0 ? `Còn nợ ${vnd(no)}` : 'Khách phải trả'}</span>
          <b>{vnd(h.doi ? Math.abs(chenh) : phaiThu)}</b>
        </div>
        {nutTra}
      </div>

      {hop === 'phim' && <HopPhim dong={() => datHop(null)} />}
      {hop === 'excel' && <BanExcel bangGia={h.bangGia} dong={() => datHop(null)} them={themNhieu} />}
      {hop === 'nhanh' && <ThemNhanh ten={tenHang} bangGia={h.bangGia} dong={() => datHop(null)} xong={(r) => (datHop(null), themHang(r))} />}
      {hop === 'phieu_thu' && <FormQuy chieu="thu" dong={() => datHop(null)} xong={() => datHop(null)} />}
      {hop === 'thu_no' && h.khach && (
        <HopNo d={{ ...h.khach, loai: 'khach' }} dong={() => datHop(null)} xong={() => (datHop(null), void napKhach(h.khach!.id).catch(baoLoi))} />
      )}
      {hop === 'khoan' && (
        <HopThuKhac
          goc={kq.tienHang - kq.giam}
          so={h.thuKhac}
          ds={kq.chonKhoan}
          dong={() => datHop(null)}
          luu={(o) => (doi((x) => ({ ...x, ...o })), datHop(null))}
        />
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
          dong={() => datHop((x) => (x === 'xn' ? null : x))}
          lam={async () => void setTimeout(() => void thanhToan(true))}
        />
      )}
      {hop === 'qr' && ck && tkQr && <HopQr tk={tkQr} tien={ck.tien} noiDung={`Thanh toan ${maQuay(h.khoa)}`} dong={() => datHop(null)} />}
      {hop === 'doi' && <HopChonHD dong={() => datHop(null)} chon={(id) => (datHop(null), datTs({ doi: id }))} />}
      {hop === 'giao' && (
        <HopGiao
          key={h.khoa}
          cu={h.giao}
          san={giaoSan}
          coKhach={!!h.khach}
          khachId={h.khach?.id}
          nang={nang}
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
      {hop === 'voucher' && (
        <HopVoucher
          co={dsVoucher(h)}
          khach={h.khach?.id}
          dong={() => datHop(null)}
          xong={(v) => (doi((x) => (x.voucher ? { ...x, voucherThem: [...(x.voucherThem ?? []), v] } : { ...x, voucher: v })), datHop(null))}
        />
      )}
      {hop === 'dat' && h.khach && (
        <HopDat
          tong={Math.max(0, datGoc - datGiam)}
          khach={h.khach}
          kenh={h.kenh ?? tl.kenh_ban[0] ?? ''}
          giao={h.giao}
          nang={nang}
          hang={h.dong}
          donVi={donVi}
          dong={() => datHop(null)}
          luu={async (o) => {
            const r = await gui<{ id: string; ma: string }>('/api/dat-hang', {
              khoa_lap: h.khoa,
              doi_tac_id: h.khach!.id,
              nguoi_ban_id: h.nguoiBan || null,
              bang_gia_id: h.bangGia || null,
              giam_gia: datGiam,
              ghi_chu: h.ghiChu,
              ...o,
              dong: dongDat.map((d) => ({ don_vi_id: d.dv, so_luong: d.sl, don_gia: d.gia, giam_gia: giamDongTay(d), ghi_chu: d.ghiChu })),
            });
            bao(`Đã lập đơn đặt hàng ${r.ma}${o.coc ? `, nhận cọc ${vnd(o.coc)} đ` : ''}`);
            datHop(null);
            dongTab(h.khoa);
            if (tuIn)
              await lay<PhieuDayDu>(`/api/chung-tu/${r.id}`)
                .then((p) => inChungTu(p, toi.thiet_lap))
                .catch(baoLoi);
          }}
        />
      )}
      {hop === 'cho' && (
        <HopCho
          mang={mang}
          cho={cho}
          kho={khoCho}
          duyet={choDuyet}
          nguoi={nguoi ?? undefined}
          guiHet={guiHet}
          moLai={(hd) =>
            (
              // Hóa đơn cất từ bản cũ chưa có ô khoản: giữ đúng số Thu khác đã thu của khách, không tự thêm khoản nào.
              datDs((a) => [...a.filter((x) => x.dong.length || x.khach), { ...hd, khoan: hd.khoan ?? [] }]), datDang(hd.khoa), datHop(null)
            )}
          dong={() => datHop(null)}
        />
      )}
      {hop === 'ca' && <HopCa dong={() => datHop(null)} />}
      {hop === 'khach' && (
        <FormDoiTac
          loai="khach"
          tenSan={tenKhach}
          dong={() => datHop(null)}
          xong={(k) => {
            datHop(null);
            chonKhach(k);
            if (!k.nhom) return;
            // Nhóm quyết định bảng giá và mức giảm. Trong lúc hỏi mà đã đổi sang khách khác thì thôi.
            lay<{ dong: DoiTac[] }>(`/api/doi-tac?${thamSo({ loai: 'khach', q: k.ma, co: 20 })}`).then((r) => {
              const du = r.dong.find((d) => d.id === k.id);
              if (du) doi((x) => (x.khach?.id === k.id ? doiKhach(x, tuKhach(du)) : x));
            }, baoLoi);
          }}
        />
      )}
      {dongDang && typeof hop === 'object' && hop!.loai === 'gia' && (
        <HopGia
          d={dongDang}
          dong={() => datHop(null)}
          luu={(o) => (suaDong(dongDang.k, { ...KHONG_GIAM, ...o, suaGia: true, giamTay: true }), datHop(null))}
        />
      )}
      {dongDang && typeof hop === 'object' && hop!.loai === 'ghi' && (
        <HopGhi
          chu={dongDang.ghiChu}
          dong={() => datHop(null)}
          luu={(ghiChu) => (suaDong(dongDang.k, { ghiChu }), datHop(null))}
          themDong={() => (
            doi((x) => ({
              ...x,
              dong: [
                ...x.dong,
                {
                  ...dongDang,
                  ...KHONG_GIAM,
                  k: khoaMoi(),
                  sl: 1,
                  ghiChu: dongDang.mau ?? '',
                  lo: null,
                  dongDat: undefined,
                  quaKm: undefined,
                },
              ],
            })),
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
