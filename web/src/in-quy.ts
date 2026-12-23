// In phiếu thu, phiếu chi và phiếu mua dịch vụ. Mẫu cố định, khổ giấy theo Thiết lập, không tính lại số nào.
import { bangChu } from '../../shared/bang-chu.ts';
import type { ChiTietDichVu, PhieuQuyDayDu } from '../../shared/kieu.ts';
import { gio, lay, PHUONG_THUC, type Toi, vnd } from './api.ts';
import { an, CUON, inPhieu } from './in.ts';

interface ToGiay {
  ma: string;
  tieuDe: string;
  thoi_gian: string;
  huy: boolean;
  chi_nhanh_dia_chi: string;
  chi_nhanh_sdt: string;
  /** Nhãn và chữ, dòng trống thì không in. */
  dong: [string, string | null | undefined][];
  soTien: number;
  /** Các dòng tiền in trên dòng tổng. */
  tien?: [string, number][];
  nhanTien: string;
  ky: string[];
}

export function giayQuy(p: ToGiay, tl: Toi['thiet_lap']): string {
  const to = tl.kho_in === 'A5';
  const dong = p.dong.filter(([, v]) => v).map(([t, v]) => `<tr><td class="n">${t}</td><td>${an(v)}</td></tr>`);
  const tien = (p.tien ?? []).map(([t, n]) => `<tr><td class="n">${t}</td><td class="p">${vnd(n)}</td></tr>`);
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${an(p.ma)}</title><style>
    @page { size: ${to ? 'A5' : CUON.K80}; margin: ${to ? '10mm' : '3mm'}; }
    body { font: ${to ? 13 : 12}px/1.45 'Be Vietnam Pro', Arial, sans-serif; margin: 0; color: #000; } h1 { font-size: 1.35em; text-align: center; margin: 8px 0 2px; } p { margin: 2px 0; }
    .g { text-align: center; } table { width: 100%; border-collapse: collapse; margin: 8px 0; } td { padding: 3px 0; vertical-align: top; overflow-wrap: anywhere; } .n { width: ${to ? '34%' : '38%'}; padding-right: 8px; } .p { text-align: right; }
    .t { border-top: 1px solid #000; } .t td { padding-top: 6px; font-weight: 700; font-size: 1.15em; } .huy { border: 2px solid #000; text-align: center; font-weight: 700; padding: 4px; margin: 6px 0; }
    .ky { display: flex; justify-content: space-around; text-align: center; margin: 16px 0 60px; } i { font-size: .92em; }
  </style></head><body>
    <p class="g"><b>${an(tl.ten_cua_hang)}</b><br>${an(p.chi_nhanh_dia_chi || tl.dia_chi)}<br>${an(p.chi_nhanh_sdt || tl.sdt)}</p>
    <h1>${p.tieuDe}</h1><p class="g">${an(p.ma)}<br>${gio(p.thoi_gian)}</p>
    ${p.huy ? '<div class="huy">ĐÃ HỦY</div>' : ''}
    <table>${dong.join('')}</table>
    <table>${tien.join('')}<tr class="t"><td class="n">${p.nhanTien}</td><td class="p">${vnd(p.soTien)} đ</td></tr></table>
    <p><i>Bằng chữ: ${bangChu(p.soTien)}</i></p>
    <div class="ky">${p.ky.map((k) => `<span>${k}<br><i>Ký, ghi rõ họ tên</i></span>`).join('')}</div>
  </body></html>`;
}

const kem = (...s: (string | null | undefined)[]) => s.filter(Boolean).join(', ');

export function giayPhieuQuy(p: PhieuQuyDayDu, tl: Toi['thiet_lap']): string {
  const thu = p.chieu === 'thu';
  return giayQuy(
    {
      ma: p.ma,
      tieuDe: thu ? 'PHIẾU THU' : 'PHIẾU CHI',
      thoi_gian: p.thoi_gian,
      huy: p.da_huy,
      chi_nhanh_dia_chi: p.chi_nhanh_dia_chi,
      chi_nhanh_sdt: p.chi_nhanh_sdt,
      dong: [
        [thu ? 'Người nộp' : 'Người nhận', kem(p.nguoi, p.sdt_nguoi)],
        ['Địa chỉ', p.dia_chi_nguoi],
        ['Nội dung', p.dien_giai],
        ['Loại', p.loai_thu_chi],
        ['Phương thức', kem(PHUONG_THUC[p.phuong_thuc], p.phuong_thuc === 'tien_mat' ? '' : p.tai_khoan)],
        ['Chứng từ', p.ma_chung_tu],
        ['Ghi chú', p.ghi_chu],
        [thu ? 'Người thu' : 'Người chi', p.nguoi_lam],
      ],
      soTien: p.so_tien,
      nhanTien: 'Số tiền',
      ky: [thu ? 'Người nộp' : 'Người nhận', thu ? 'Người thu' : 'Người chi'],
    },
    tl,
  );
}
/** Luôn đọc lại phiếu đã lưu rồi mới in, để tờ giấy đúng với sổ. */
export const inPhieuQuy = async (id: string, tl: Toi['thiet_lap']) => inPhieu(giayPhieuQuy(await lay<PhieuQuyDayDu>(`/api/so-quy/${id}`), tl));

export function giayDichVu(d: ChiTietDichVu, noi: Pick<ToGiay, 'chi_nhanh_dia_chi' | 'chi_nhanh_sdt'>, tl: Toi['thiet_lap']): string {
  return giayQuy(
    {
      ...noi,
      ma: d.ma,
      tieuDe: 'PHIẾU MUA DỊCH VỤ',
      thoi_gian: d.thoi_gian,
      huy: d.trang_thai === 'huy',
      dong: [
        ['Loại chi', d.loai_chi],
        ['Người nhận', kem(d.nguoi, d.sdt_nguoi)],
        ['Địa chỉ', d.dia_chi_nguoi],
        ['Số hóa đơn đầu vào', d.so_ngoai],
        ['Ghi chú', d.ghi_chu],
        ['Người chi', d.nguoi_lam],
      ],
      tien: [
        ['Đã thanh toán', d.da_tra],
        ['Còn phải trả', d.con_no],
      ],
      soTien: d.tong,
      nhanTien: 'Cần thanh toán',
      ky: ['Người nhận', 'Người chi'],
    },
    tl,
  );
}
