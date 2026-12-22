// Chuỗi QR chuyển khoản theo chuẩn EMVCo mà NAPAS dùng (VietQR). Tạo ngay trên máy, không gọi dịch vụ ngoài.
import { boDau } from './tinh.ts';

/** Mã BIN 6 số của các ngân hàng hay dùng. */
export const NGAN_HANG: Record<string, string> = {
  970436: 'Vietcombank',
  970415: 'VietinBank',
  970418: 'BIDV',
  970405: 'Agribank',
  970422: 'MB Bank',
  970407: 'Techcombank',
  970416: 'ACB',
  970432: 'VPBank',
  970423: 'TPBank',
  970403: 'Sacombank',
  970437: 'HDBank',
  970441: 'VIB',
  970443: 'SHB',
  970449: 'LPBank',
  970426: 'MSB',
  970448: 'OCB',
  970440: 'SeABank',
  970431: 'Eximbank',
  970428: 'Nam A Bank',
  970409: 'Bac A Bank',
};
const o = (ma: string, v: string) => ma + String(v.length).padStart(2, '0') + v;
function crc(s: string) {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
export const docQr = { crc };

const khongDau = (s: string) =>
  s
    .split(' ')
    .map((t) =>
      boDau(t) === t.toLowerCase()
        ? t
        : t
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replaceAll('đ', 'd')
            .replaceAll('Đ', 'D'),
    )
    .join(' ')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/ +/g, ' ')
    .trim();
export function vietQr(d: { nganHang: string; taiKhoan: string; soTien?: number; noiDung?: string }) {
  const nd = khongDau(d.noiDung ?? '')
    .slice(0, 25)
    .trim();
  const s =
    o('00', '01') +
    o('01', d.soTien ? '12' : '11') +
    o('38', o('00', 'A000000727') + o('01', o('00', d.nganHang) + o('01', d.taiKhoan)) + o('02', 'QRIBFTTA')) +
    o('53', '704') +
    (d.soTien ? o('54', String(Math.round(d.soTien))) : '') +
    o('58', 'VN') +
    (nd ? o('62', o('08', nd)) : '') +
    '6304';
  return s + crc(s);
}
