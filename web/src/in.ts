import { gio, PHUONG_THUC, soLe, vnd, type Dong, type Toi } from './api.ts';

const an = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const TEN: Record<string, string> = { HD: 'HÓA ĐƠN BÁN HÀNG', TH: 'PHIẾU TRẢ HÀNG', PN: 'PHIẾU NHẬP HÀNG', TN: 'PHIẾU TRẢ HÀNG NHẬP', KK: 'PHIẾU KIỂM KHO', CH: 'PHIẾU CHUYỂN HÀNG', XH: 'PHIẾU XUẤT HỦY' };

/** In đúng số đã lưu, không tính lại. `tamTinh`: phiếu chưa thanh toán. */
export function mauIn(p: Dong, tl: Toi['thiet_lap'], tamTinh = false): string {
  const tien = !['KK', 'CH', 'XH'].includes(p.loai);
  const hang = (nhan: string, so: string, dam = false) => `<tr class="${dam ? 'dam' : ''}"><td>${nhan}</td><td class="p">${so}</td></tr>`;
  const cong = !tien ? '' : `<table class="cong">
    ${hang('Tiền hàng', vnd(p.tien_hang))}
    ${p.giam_gia ? hang('Giảm giá', '-' + vnd(p.giam_gia)) : ''}
    ${p.phu_phi ? hang(p.loai === 'TH' ? 'Phí trả hàng' : p.loai === 'PN' ? 'Chi phí nhập' : 'Thu khác', (p.loai === 'TH' ? '-' : '') + vnd(p.phu_phi)) : ''}
    ${hang(p.loai === 'HD' ? 'Khách phải trả' : 'Tổng cộng', vnd(p.tong), true)}
    ${p.loai === 'HD' && !tamTinh ? hang('Khách đưa', vnd(p.khach_dua)) + (p.khach_dua > p.da_tra ? hang('Tiền thừa', vnd(p.khach_dua - p.da_tra)) : '') + (p.tong > p.da_tra ? hang('Còn nợ', vnd(p.tong - p.da_tra)) : '') : ''}
    ${p.tru_no ? hang('Trừ vào nợ', vnd(p.tru_no)) : ''}
    ${p.loai !== 'HD' ? hang('Đã thanh toán', vnd(p.da_tra)) : ''}</table>
    ${(p.quy ?? []).filter((q: Dong) => !q.dao_cua_id).map((q: Dong) => `<p class="nho">${PHUONG_THUC[q.phuong_thuc]}: ${vnd(q.so_tien)}</p>`).join('')}`;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${an(p.ma)}</title><style>
    @page { size: ${tl.kho_in === 'A5' ? 'A5' : '80mm auto'}; margin: ${tl.kho_in === 'A5' ? '10mm' : '3mm'}; }
    body { font: ${tl.kho_in === 'A5' ? '12px' : '11.5px'}/1.4 'Be Vietnam Pro', Arial, sans-serif; margin: 0; color: #000; } h1 { font-size: 1.25em; text-align: center; margin: 8px 0 2px; } p { margin: 2px 0; }
    .g { text-align: center; } .nho { font-size: .92em; } table { width: 100%; border-collapse: collapse; } td, th { padding: 3px 0; vertical-align: top; text-align: left; } .p { text-align: right; white-space: nowrap; padding-left: 8px; }
    .h { border-top: 1px solid #000; border-bottom: 1px solid #000; margin: 6px 0; } .h tr + tr td { border-top: 1px dotted #888; } .dam td { font-weight: 700; font-size: 1.15em; } .huy { border: 2px solid #000; text-align: center; font-weight: 700; padding: 4px; margin: 6px 0; }
  </style></head><body>
    <p class="g"><b>${an(tl.ten_cua_hang)}</b><br>${an(p.chi_nhanh_dia_chi || tl.dia_chi)}<br>${an(p.chi_nhanh_sdt || tl.sdt)}</p>
    <h1>${tamTinh ? 'PHIẾU TẠM TÍNH' : TEN[p.loai]}</h1>
    ${tamTinh ? '<p class="g">Chưa thanh toán</p>' : `<p class="g">${an(p.ma)}<br>${gio(p.thoi_gian)}</p>`}
    ${p.trang_thai === 'huy' ? '<div class="huy">ĐÃ HỦY</div>' : ''}
    ${p.doi_tac || p.loai === 'HD' ? `<p>${['PN', 'TN'].includes(p.loai) ? 'Nhà cung cấp' : 'Khách hàng'}: ${an(p.doi_tac ?? 'Khách lẻ')}${p.doi_tac_sdt ? ' · ' + an(p.doi_tac_sdt) : ''}</p>` : ''}
    ${p.chi_nhanh_den ? `<p>Từ: ${an(p.chi_nhanh)}<br>Đến: ${an(p.chi_nhanh_den)}</p>` : ''}${p.ma_goc ? `<p>Theo phiếu: ${an(p.ma_goc)}</p>` : ''}${p.ly_do ? `<p>Lý do: ${an(p.ly_do)}</p>` : ''}
    <p>${p.loai === 'HD' ? 'Người bán' : 'Người lập'}: ${an(p.nguoi_ban ?? p.nguoi_tao)}</p>
    <table class="h">${p.dong.map((d: Dong) => `<tr><td>${an(d.ten)}<br><span class="nho">${soLe(d.so_luong)} ${an(d.ten_don_vi)}${tien ? ` × ${vnd(d.don_gia)}` : ''}${d.giam_gia ? ` − ${vnd(d.giam_gia)}` : ''}${d.ton_luc_dem != null ? ` (sổ ${soLe(d.ton_luc_dem)})` : ''}</span>${d.ghi_chu ? `<br><i class="nho">${an(d.ghi_chu)}</i>` : ''}</td><td class="p">${tien ? vnd(d.thanh_tien) : ''}</td></tr>`).join('')}</table>
    ${cong}${p.ghi_chu ? `<p>Ghi chú: ${an(p.ghi_chu)}</p>` : ''}${p.loai === 'HD' ? `<p class="g" style="margin-top:8px">${an(tl.loi_cam_on)}</p>` : ''}
  </body></html>`;
}

/** Mở hộp in của trình duyệt mà không rời trang đang làm. */
export function inPhieu(html: string): Promise<void> {
  return new Promise((xong) => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    f.setAttribute('aria-hidden', 'true');
    f.tabIndex = -1;
    f.onload = () => {
      f.contentWindow!.print();
      setTimeout(() => (f.remove(), xong()), 500);
    };
    f.srcdoc = html;
    document.body.append(f);
  });
}
