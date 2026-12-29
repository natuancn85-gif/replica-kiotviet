import { bangChu } from '../../shared/bang-chu.ts';
import type { GiaoDat, KhoanPhuPhieu } from '../../shared/kieu.ts';
import { svgMaVach } from '../../shared/ma-vach.ts';
import { type Hien, type MauIn, mauMacDinh } from '../../shared/mau-in.ts';
import { bayGio, gio, layDanhMuc, PHUONG_THUC, soLe, type Toi, vnd } from './api.ts';
import { diaChiDu, taGoi } from './giao.ts';
import { layTk, qrChuyen, type TaiKhoanQuy, tkNhan } from './qr.ts';

export const an = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nhieuDong = (s: string) => an(s).replaceAll('\n', '<br>');
const TEN: Record<string, string> = {
  HD: 'HÓA ĐƠN BÁN HÀNG',
  TH: 'PHIẾU TRẢ HÀNG',
  PN: 'PHIẾU NHẬP HÀNG',
  TN: 'PHIẾU TRẢ HÀNG NHẬP',
  KK: 'PHIẾU KIỂM KHO',
  CH: 'PHIẾU CHUYỂN HÀNG',
  XH: 'PHIẾU XUẤT HỦY',
  DH: 'PHIẾU ĐẶT HÀNG',
  BG: 'BÁO GIÁ',
  DN: 'PHIẾU ĐẶT HÀNG NHẬP',
  SX: 'PHIẾU SẢN XUẤT',
  noi_bo: 'PHIẾU XUẤT DÙNG NỘI BỘ',
};
/** Giấy cuộn phải có chiều dài cụ thể, thiếu là trình duyệt bỏ luôn khổ giấy và in ra khổ A4; `vuaGiay` đo rồi thay số này. */
const DAI_TAM = '300mm';
export const CUON = { K80: `80mm ${DAI_TAM}`, K58: `58mm ${DAI_TAM}` };
const KHO = { K80: [CUON.K80, '3mm'], K58: [CUON.K58, '2mm'], A5: ['A5', '10mm'], A4: ['A4', '14mm'] } as const;

type ChuCo = string | null;
/** Một dòng hàng cần có gì để in. Phiếu mới soạn ở quầy chưa có đủ các ô như phiếu đã lưu. */
export interface DongIn {
  ma: string;
  ten: string;
  ten_don_vi: string;
  so_luong: number | string;
  quy_doi?: number | string;
  don_gia: number;
  giam_gia?: number;
  thanh_tien?: number;
  ghi_chu?: string;
  theo_doi?: string;
  bao_hanh?: number;
  ton_luc_dem?: number | string | null;
  lo?: { so_lo: string; han_dung?: ChuCo; so_luong: number | string }[] | null;
  thanh_phan?: { ten: string; so_luong: number | string }[] | null;
  qua_km_id?: ChuCo;
}
/** Phiếu để in: phiếu đã lưu, phiếu tạm tính, phiếu chờ gửi hoặc phiếu ví dụ. */
export interface PhieuIn {
  loai: string;
  ma: string;
  trang_thai?: string;
  thoi_gian?: string;
  nguoi_tao: string;
  nguoi_ban?: ChuCo;
  doi_tac?: ChuCo;
  doi_tac_sdt?: ChuCo;
  doi_tac_dia_chi?: ChuCo;
  doi_tac_no?: number | null;
  doi_tac_diem?: number | null;
  chi_nhanh?: string;
  chi_nhanh_dia_chi?: string;
  chi_nhanh_sdt?: string;
  chi_nhanh_den?: ChuCo;
  ma_goc?: ChuCo;
  ly_do?: string;
  loai_xuat?: string;
  nguoi_nhan?: string;
  hen_ngay?: ChuCo;
  khuyen_mai?: string;
  ghi_chu: string;
  tien_hang: number | null;
  giam_gia: number;
  phu_phi: number;
  thu_khac_hoan?: number;
  khoan_phu?: KhoanPhuPhieu[];
  tong: number | null;
  khach_dua?: number;
  da_tra?: number;
  tru_no?: number;
  tru_coc?: number;
  tien_thue?: number;
  giao?:
    | (Pick<GiaoDat, 'nguoi_nhan' | 'sdt' | 'dia_chi'> &
        Partial<Pick<GiaoDat, 'khu_vuc' | 'phuong_xa'>> &
        Parameters<typeof taGoi>[0] & { doi_tac?: ChuCo; ma_van_don?: string; thu_ho: number })
    | null;
  giao_dat?: GiaoDat | null;
  quy?: { phuong_thuc: string; so_tien: number; dao_cua_id: ChuCo }[];
  dong: DongIn[];
}

type TaiKhoanIn = Omit<TaiKhoanQuy, 'loai' | 'hoat_dong'>;

/** In đúng số đã lưu, không tính lại. `tamTinh`: phiếu chưa thanh toán. */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
export function mauIn(
  p: PhieuIn,
  tl: Toi['thiet_lap'],
  o: {
    tamTinh?: boolean;
    mau?: MauIn /** Tài khoản để in mã QR khi khách còn thiếu tiền. */;
    tk?: TaiKhoanIn /** Mã đối chiếu tiền về khi hóa đơn chưa có số. */;
    maQr?: string;
  } = {},
): string {
  const tong = p.tong ?? 0;
  const { khach_dua = 0, da_tra = 0, tru_coc = 0 } = p;
  const baoGia = p.loai === 'BG';
  const m = o.mau ?? mauMacDinh(baoGia ? 'A4' : tl.kho_in);
  const co = (h: Hien) => m.hien.includes(h);
  const tien = !['KK', 'CH', 'XH', 'SX'].includes(p.loai);
  const to = m.kho === 'A4' || m.kho === 'A5';
  const ncc = ['PN', 'TN', 'DN'].includes(p.loai);
  const hang = (nhan: string, so: string, dam = false) => `<tr class="${dam ? 'dam' : ''}"><td>${nhan}</td><td class="p">${so}</td></tr>`;
  // Hóa đơn ghi tên từng khoản khách trả thêm; phiếu không tách khoản thì một dòng như cũ.
  const thuThem = p.loai === 'HD' || baoGia ? (p.khoan_phu ?? []).filter((k) => k.loai === 'thu_khac' && k.so_tien) : [];
  const hoan = p.thu_khac_hoan ?? 0;
  const phiTra = p.phu_phi + hoan;
  const phuPhi =
    p.loai === 'TH'
      ? (hoan ? hang('Thu khác hoàn lại', vnd(hoan)) : '') + (phiTra ? hang('Phí trả hàng', `-${vnd(phiTra)}`) : '')
      : p.phu_phi
        ? hang(p.loai === 'PN' ? 'Phí trả cho nhà cung cấp' : 'Thu khác', vnd(p.phu_phi))
        : '';
  const goi = p.giao ?? p.giao_dat;
  const noiGiao = p.giao ?? (p.giao_dat && diaChiDu(p.giao_dat) ? p.giao_dat : null);
  const thieu = p.loai !== 'HD' || p.trang_thai === 'huy' ? 0 : o.tamTinh ? tong - tru_coc : tong - da_tra;
  // In lại hóa đơn cũ mà khách đã trả bớt nợ: mã QR không đòi quá số khách còn nợ, và dòng Còn nợ nói rõ là số lúc mua.
  const conDoi = o.tamTinh || p.doi_tac_no == null ? thieu : Math.min(thieu, Math.max(0, p.doi_tac_no));
  const cong = !tien
    ? ''
    : `<table class="cong">
    ${hang('Tiền hàng', vnd(p.tien_hang))}
    ${p.giam_gia ? hang('Giảm giá', `-${vnd(p.giam_gia)}`) : ''}
    ${thuThem.length ? thuThem.map((k) => hang(an(k.ten), vnd(k.so_tien))).join('') : phuPhi}
    ${hang(p.loai === 'HD' ? 'Khách phải trả' : 'Tổng cộng', vnd(p.tong), true)}
    ${p.tru_coc ? hang('Đã trừ tiền cọc', vnd(p.tru_coc)) : ''}
    ${p.loai === 'HD' && !o.tamTinh ? hang('Khách đưa', vnd(p.khach_dua)) + (khach_dua + tru_coc > da_tra ? hang('Tiền thừa', vnd(khach_dua + tru_coc - da_tra)) : '') + (tong > da_tra ? hang(conDoi < thieu ? 'Còn nợ lúc mua' : 'Còn nợ', vnd(tong - da_tra)) : '') : ''}
    ${p.tru_no ? hang('Trừ vào nợ', vnd(p.tru_no)) : ''}
    ${p.loai === 'DH' ? hang('Đã đặt cọc', vnd(p.da_tra)) : !['HD', 'DN', 'BG'].includes(p.loai) ? hang('Đã thanh toán', vnd(p.da_tra)) : ''}
    ${co('no') && p.doi_tac_no ? hang('Tổng nợ hiện tại', vnd(p.doi_tac_no)) : ''}${co('diem') && p.doi_tac_diem ? hang('Điểm tích lũy', vnd(p.doi_tac_diem)) : ''}
    ${p.tien_thue ? hang('Trong đó thuế GTGT', vnd(p.tien_thue)) : ''}</table>
    ${co('bang_chu') ? `<p><i>Bằng chữ: ${bangChu(tong)}</i></p>` : ''}
    ${(p.quy ?? [])
      .filter((q) => !q.dao_cua_id)
      .map((q) => `<p class="nho">${PHUONG_THUC[q.phuong_thuc]}: ${vnd(q.so_tien)}</p>`)
      .join('')}`;
  const ten = (d: DongIn) => `${co('ma_hang') ? `${an(d.ma)} ` : ''}${an(d.ten)}`;
  const ngay = (s: string) => an(s.split('-').reverse().join('/'));
  const lo = (d: DongIn) =>
    !co('lo') || !d.lo
      ? ''
      : `<br><span class="nho">${d.theo_doi === 'serial' ? 'Serial' : 'Lô'}: ${d.lo.map((l, _, ds) => `${an(l.so_lo)}${l.han_dung ? ` hạn ${ngay(l.han_dung)}` : ''}${ds.length > 1 && d.theo_doi !== 'serial' ? ` (${soLe(l.so_luong)})` : ''}`).join(', ')}</span>`;
  const ghi = (d: DongIn) =>
    `${d.qua_km_id ? '<br><span class="nho">Hàng tặng</span>' : ''}${d.thanh_phan ? `<br><span class="nho">${p.loai === 'SX' ? 'Dùng' : 'Gồm'}: ${d.thanh_phan.map((x) => `${soLe(x.so_luong)} ${an(x.ten)}`).join(', ')}</span>` : ''}${lo(d)}${co('bao_hanh') && p.loai === 'HD' && d.bao_hanh ? `<br><span class="nho">Bảo hành ${d.bao_hanh} tháng</span>` : ''}${co('ghi_chu') && d.ghi_chu ? `<br><i class="nho">${an(d.ghi_chu)}</i>` : ''}`;
  // Giấy to thì kẻ cột, giấy cuộn thì xếp hai tầng.
  const bang = to
    ? `<table class="h ke"><tr><th>STT</th>${co('ma_hang') ? '<th>Mã hàng</th>' : ''}<th>Tên hàng</th><th>ĐVT</th>${p.loai === 'KK' ? '<th class="p">Trên sổ</th>' : ''}<th class="p">SL</th>${tien && co('don_gia') ? '<th class="p">Đơn giá</th>' : ''}${tien && co('giam_gia') ? '<th class="p">Giảm</th>' : ''}${tien ? '<th class="p">Thành tiền</th>' : ''}</tr>
      ${p.dong.map((d, i) => `<tr><td>${i + 1}</td>${co('ma_hang') ? `<td>${an(d.ma)}</td>` : ''}<td>${an(d.ten)}${ghi(d)}</td><td>${an(d.ten_don_vi)}</td>${p.loai === 'KK' ? `<td class="p">${soLe(Number(d.ton_luc_dem) / Number(d.quy_doi || 1))}</td>` : ''}<td class="p">${soLe(d.so_luong)}</td>${tien && co('don_gia') ? `<td class="p">${vnd(d.don_gia)}</td>` : ''}${tien && co('giam_gia') ? `<td class="p">${d.giam_gia ? vnd(d.giam_gia) : ''}</td>` : ''}${tien ? `<td class="p">${vnd(d.thanh_tien)}</td>` : ''}</tr>`).join('')}</table>`
    : `<table class="h">${p.dong.map((d) => `<tr><td>${ten(d)}<br><span class="nho">${soLe(d.so_luong)} ${an(d.ten_don_vi)}${tien && co('don_gia') ? ` × ${vnd(d.don_gia)}` : ''}${tien && co('giam_gia') && d.giam_gia ? ` − ${vnd(d.giam_gia)}` : ''}${d.ton_luc_dem != null ? ` (sổ ${soLe(Number(d.ton_luc_dem) / Number(d.quy_doi || 1))})` : ''}</span>${ghi(d)}</td><td class="p">${tien ? vnd(d.thanh_tien) : ''}</td></tr>`).join('')}</table>`;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${an(p.ma)}</title><style>
    @page { size: ${KHO[m.kho][0]}; margin: ${KHO[m.kho][1]}; }
    body { font: ${m.co_chu}px/1.4 'Be Vietnam Pro', Arial, sans-serif; margin: 0; color: #000; } h1 { font-size: 1.25em; text-align: center; margin: 8px 0 2px; } p { margin: 2px 0; }
    .g { text-align: center; } .cach { margin-top: 8px; } .nho { font-size: .92em; } table { width: 100%; border-collapse: collapse; } td, th { padding: 3px 0; vertical-align: top; text-align: left; } td.p, th.p { text-align: right; white-space: nowrap; padding-left: 8px; }
    .h { border-top: 1px solid #000; border-bottom: 1px solid #000; margin: 6px 0; } .h tr + tr td { border-top: 1px dotted #888; } .ke td, .ke th { border: 1px solid #000 !important; padding: 4px 6px; } td:not(.p) { overflow-wrap: anywhere; } .ke td.p { padding-left: 4px; } .ke th.p { padding-left: 4px; white-space: normal; } .dam td { font-weight: 700; font-size: 1.15em; } .huy { border: 2px solid #000; text-align: center; font-weight: 700; padding: 4px; margin: 6px 0; }
    .cong { ${to ? 'width: 50%; margin-left: auto;' : ''} } .ky { display: flex; justify-content: space-around; text-align: center; margin: 14px 0 60px; } .qr svg { width: 36mm; height: 36mm; } .mv { height: 40px; width: 70%; margin: 8px auto 0; }
  </style></head><body>
    <p class="g"><b>${an(tl.ten_cua_hang)}</b><br>${an(p.chi_nhanh_dia_chi || tl.dia_chi)}<br>${an(p.chi_nhanh_sdt || tl.sdt)}</p>${m.dau ? `<p class="g">${nhieuDong(m.dau)}</p>` : ''}
    <h1>${o.tamTinh ? 'PHIẾU TẠM TÍNH' : an(m.tieu_de) || (TEN[p.loai_xuat ?? ''] ?? TEN[p.loai])}</h1>
    ${o.tamTinh ? '<p class="g">Chưa thanh toán</p>' : `<p class="g">${an(p.ma)}${p.ma ? '<br>' : ''}${gio(p.thoi_gian)}</p>`}
    ${p.trang_thai === 'huy' ? '<div class="huy">ĐÃ HỦY</div>' : ''}
    ${p.doi_tac || p.loai === 'HD' ? `<p>${ncc ? 'Nhà cung cấp' : 'Khách hàng'}: ${an(p.doi_tac ?? 'Khách lẻ')}${p.doi_tac_sdt ? ` · ${an(p.doi_tac_sdt)}` : ''}${co('dia_chi_khach') && p.doi_tac_dia_chi ? `<br>Địa chỉ: ${an(p.doi_tac_dia_chi)}` : ''}</p>` : ''}
    ${p.chi_nhanh_den ? `<p>Từ: ${an(p.chi_nhanh)}<br>Đến: ${an(p.chi_nhanh_den)}</p>` : ''}${p.ma_goc ? `<p>Theo phiếu: ${an(p.ma_goc)}</p>` : ''}${p.ly_do ? `<p>${p.loai_xuat ? 'Loại xuất' : 'Lý do'}: ${an(p.ly_do)}</p>` : ''}${p.nguoi_nhan ? `<p>Người nhận: ${an(p.nguoi_nhan)}</p>` : ''}${p.hen_ngay ? `<p>Hẹn giao: ${an(p.hen_ngay.split('-').reverse().join('/'))}</p>` : ''}
    <p>${p.loai === 'HD' || baoGia ? 'Người bán' : 'Người lập'}: ${an(p.nguoi_ban ?? p.nguoi_tao)}</p>
    ${noiGiao ? `<p>Giao đến: ${an(noiGiao.nguoi_nhan)} ${an(noiGiao.sdt)}<br>${an(diaChiDu(noiGiao))}</p>` : ''}
    ${
      goi
        ? `<p>${goi.doi_tac ? `Bên giao: ${an(goi.doi_tac)}${goi.ma_van_don ? `, vận đơn ${an(goi.ma_van_don)}` : ''}<br>` : ''}${taGoi(goi)
            .map(([t, v]) => `${t}: ${an(v)}<br>`)
            .join('')}${p.giao?.thu_ho ? `<b>Thu hộ: ${vnd(p.giao.thu_ho)} đ</b>` : ''}</p>`
        : ''
    }
    ${bang}${cong}${p.khuyen_mai ? `<p>Khuyến mại: ${an(p.khuyen_mai)}</p>` : ''}${co('ghi_chu') && p.ghi_chu ? `<p>Ghi chú: ${an(p.ghi_chu)}</p>` : ''}
    ${tl.in_qr && o.tk && conDoi > 0 ? `<div class="g"><div class="qr">${qrChuyen(o.tk, conDoi, `Thanh toan ${o.maQr ?? p.ma}`)}</div><p class="nho">Quét mã để chuyển ${vnd(conDoi)} đ<br>${an(o.tk.so_tai_khoan)} ${an(o.tk.chu_tai_khoan || o.tk.ten)}</p></div>` : ''}
    ${co('chu_ky') ? `<div class="ky"><span>${ncc ? 'Người giao' : 'Khách hàng'}<br><i class="nho">Ký, ghi rõ họ tên</i></span><span>Người lập phiếu<br><i class="nho">Ký, ghi rõ họ tên</i></span></div>` : ''}
    ${m.cuoi || p.loai === 'HD' ? `<p class="g cach">${nhieuDong(m.cuoi || tl.loi_cam_on)}</p>` : ''}${co('ma_vach') && !o.tamTinh && /^[\x21-\x7e]+$/.test(p.ma) ? `<div class="mv">${svgMaVach(p.ma)}</div>` : ''}
  </body></html>`;
}

export interface MauCo {
  id: string;
  loai: string;
  ten: string;
  mac_dinh: boolean;
  cau_hinh: MauIn;
}
/** Báo giá đưa khách xem trước khi mua: đủ hàng, giá, tổng tiền; không có mã phiếu, tiền đã trả hay nợ. */
export const baoGiaTu = (p: PhieuIn): PhieuIn => ({
  ...p,
  loai: 'BG',
  ma: p.loai === 'DH' ? p.ma : '',
  trang_thai: undefined,
  thoi_gian: new Date(bayGio()).toISOString(),
  doi_tac_no: null,
  doi_tac_diem: null,
  da_tra: 0,
  tru_coc: 0,
  tru_no: 0,
  quy: [],
  giao: null,
  dong: p.dong.map((d) => ({ ...d, lo: null })),
});
/** In bằng mẫu được chọn, hoặc mẫu mặc định của loại phiếu. */
export async function inChungTu(p: PhieuIn, tl: Toi['thiet_lap'], mauId?: string) {
  const canQr = tl.in_qr && p.loai === 'HD' && (p.tong ?? 0) > (p.da_tra ?? 0);
  // Hỏi cùng lúc: khách đang đứng chờ tờ hóa đơn.
  const [moi, tk] = await Promise.all([layDanhMuc<MauCo[]>('/api/mau-in').catch((): MauCo[] => []), canQr ? layTk() : undefined]);
  const ds = moi.filter((m) => m.loai === p.loai);
  await inPhieu(mauIn(p, tl, { tk: tkNhan(tk), mau: (ds.find((m) => m.id === mauId) ?? ds.find((m) => m.mac_dinh))?.cau_hinh }));
}

/** In nhiều phiếu cùng loại trong một lần bấm, mỗi phiếu bắt đầu ở một tờ mới. */
export async function inNhieuPhieu(ds: PhieuIn[], tl: Toi['thiet_lap']) {
  if (!ds.length) return;
  const mau = (await layDanhMuc<MauCo[]>('/api/mau-in').catch(() => [] as MauCo[])).find((m) => m.loai === ds[0]!.loai && m.mac_dinh)?.cau_hinh;
  const tk = tl.in_qr && ds[0]!.loai === 'HD' && ds.some((p) => (p.tong ?? 0) > (p.da_tra ?? 0)) ? tkNhan(await layTk()) : undefined;
  const to = ds.map((p) => mauIn(p, tl, { mau, tk }));
  const than = to.map((h) => `<section class="to">${/<body>([\s\S]*)<\/body>/.exec(h)![1]}</section>`).join('');
  const kieu = '.to { display: flow-root; } .to + .to { break-before: page; }</style>';
  // Hàm thay thế, vì tên hàng có dấu $ sẽ bị hiểu là ký hiệu thay chữ.
  await inPhieu(to[0]!.replace('</style>', () => kieu).replace(/<body>[\s\S]*<\/body>/, () => `<body>${than}</body>`));
}

/** Chính sách an ninh của trang cấm thẻ style viết trong HTML, nên kiểu của tờ giấy được gắn bằng lệnh sau khi khung mở xong. */
export function tachGiay(html: string) {
  const css = /<style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? '';
  return { than: html.replace(/<style>[\s\S]*?<\/style>/, ''), css };
}
export function ganKieu(f: HTMLIFrameElement, css: string) {
  const w = f.contentWindow as (Window & typeof globalThis) | null;
  if (!w) return;
  const k = new w.CSSStyleSheet();
  k.replaceSync(css);
  w.document.adoptedStyleSheets = [k];
}
/** Giấy cuộn: đo nội dung ở đúng bề rộng in được rồi đặt chiều dài tờ giấy vừa đủ. */
function vuaGiay(f: HTMLIFrameElement, css: string) {
  const m = /@page\s*{\s*size:\s*(\d+)mm 300mm;\s*margin:\s*(\d+)mm/.exec(css);
  if (!m) return css;
  const le = Number(m[2]);
  // Đo hẹp hơn một chút: lúc in, chữ có thể rộng hơn trên màn hình nên xuống dòng sớm hơn. Thà dư một dòng giấy còn hơn bị cắt.
  f.style.width = `calc(${Number(m[1]) - 2 * le}mm - 16px)`;
  const d = f.contentDocument!;
  // In nhiều phiếu một lần thì mọi tờ dài bằng phiếu dài nhất.
  const dai = Math.max(...[...d.querySelectorAll('.to')].map((e) => e.scrollHeight), d.querySelector('.to') ? 0 : d.documentElement.scrollHeight);
  const cao = Math.ceil((dai * 25.4) / 96) + 2 * le + 4;
  return css.replace(DAI_TAM, `${Math.max(cao, 60)}mm`);
}
/**
 * Lúc lệnh in đang chạy, trình duyệt ngừng mọi hàm nghe sự kiện của trang: chữ gõ vào ô đúng lúc đó có trên màn mà ứng dụng
 * không hay, lần vẽ sau sẽ xóa mất. In xong thì báo lại một lần; ô không có gì mới thì React tự bỏ qua.
 */
const baoChuVuaGo = () => void document.activeElement?.dispatchEvent(new Event('input', { bubbles: true }));
/** Mở hộp in của trình duyệt mà không rời trang đang làm. */
export function inPhieu(html: string): Promise<void> {
  return new Promise((xong, hong) => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    f.setAttribute('aria-hidden', 'true');
    f.tabIndex = -1;
    const { than, css } = tachGiay(html);
    f.onload = () => {
      try {
        ganKieu(f, css);
        ganKieu(f, vuaGiay(f, css));
        f.contentWindow!.addEventListener('afterprint', baoChuVuaGo);
        f.contentWindow!.print();
      } catch (e) {
        hong(e); // Không báo hỏng thì các phiếu đang đợi in phía sau đợi mãi.
      }
      setTimeout(() => (baoChuVuaGo(), f.remove(), xong()), 500);
    };
    f.srcdoc = than;
    document.body.append(f);
  });
}
