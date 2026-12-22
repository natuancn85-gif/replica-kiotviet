// Đọc tin báo tiền về của ngân hàng và tìm mã hóa đơn trong nội dung chuyển khoản. Chỉ có hàm thuần, không đụng cơ sở dữ liệu.

/** Mã ghi trong QR ở quầy. Lúc khách quét thì hóa đơn chưa có số, nên lấy 8 chữ đầu của khóa lập hóa đơn. */
export const maQuay = (khoaLap: string) => `SQ${khoaLap.slice(0, 8).toUpperCase()}`;

const boDauGiuHoa = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd')
    .replaceAll('Đ', 'D');

export interface MaTrongTin {
  /** 8 chữ đầu của khóa lập, chữ thường. */
  quay: string[];
  /** Mã hóa đơn hoặc đơn đặt hàng in trên giấy. */
  phieu: string[];
}
export function timMa(noiDung: string): MaTrongTin {
  const s = boDauGiuHoa(noiDung).toUpperCase();
  const quay = (x: string) => [...x.matchAll(/SQ([0-9A-F]{8})/g)].map((m) => (m[1] ?? '').toLowerCase());
  // Có ngân hàng chèn dấu cách vào giữa nội dung dài: không thấy thì bỏ dấu cách rồi tìm lại.
  const q = quay(s);
  return {
    quay: [...new Set(q.length ? q : quay(s.replace(/\s/g, '')))],
    phieu: [...new Set([...s.matchAll(/(?<![A-Z0-9])(?:HD|DH)\d{6,9}(?!\d)/g)].map((m) => m[0]))],
  };
}

/** Tiền trả lại, không phải khách trả: để người xem. */
export const laHoanTien = (noiDung: string) =>
  /\b(hoan (tien|tra|lai)|tra lai|chuyen tra|refund|reversal|thoai thu)\b/i.test(boDauGiuHoa(noiDung).replace(/\s+/g, ' '));

export type LyDoBo = 'otp' | 'tien_ra' | 'khong_hieu';
export type TinDoc = { duoc: true; soTien: number; duoiTaiKhoan: string; noiDung: string; luc: string | null } | { duoc: false; lyDo: LyDoBo };

const OTP = `(?:otp|ma xac (?:thuc|nhan|minh)|ma kich hoat|ma giao dich mot lan|verification code|mat khau|password)`;
/** Có mã dùng một lần đi kèm: bỏ cả tin, không giữ lại chữ nào. */
const CO_OTP = new RegExp(String.raw`\b${OTP}\b\D{0,40}\b\d{4,8}\b|\b\d{4,8}\b\s*(?:la|is)\b.{0,30}\b${OTP}\b`, 'i');
/** Số tiền phải có dấu tách nghìn hoặc chữ VND đi sau, để không nhầm số điện thoại, số tài khoản là tiền. */
const TIEN = String.raw`(?:(?<tach>\d{1,3}(?<dau>[.,])\d{3}(?:\k<dau>\d{3})*)(?!\d|[.,]\d{3})(?:[.,]\d{1,2}(?!\d))?\s*(?:VND|dong|d\b)?|(?<lien>\d{1,12})\s*(?:VND|dong|d\b))`;
const CO_DAU = new RegExp(String.raw`(?<![\dA-Za-z])(?<chieu>[+-])\s?${TIEN}`, 'i');
const BANG_CHU = new RegExp(
  String.raw`\b(?<chieu>ghi co|nhan duoc|duoc cong|tang|ghi no|bi tru|giam|thanh toan)\b\s*:?\s*(?:so tien\s*:?\s*)?${TIEN}`,
  'i',
);
const SO_DU =
  /\b(?:so du(?: kha dung| cuoi| hien tai| moi| tai khoan)*|SDKD|SDC|SD)\b\s*(?:TK\s*\S+)?\s*(?:la)?\s*[:=]?\s*[+-]?\s?\d[\d.,]*\s*(?:VND|dong|d\b)?/gi;
const CON_SO_DU = /\b(?:so du\D{0,20}|SDKD\D{0,6}|SDC\D{0,6}|SD\D{0,6})\d[\d.,]{3,}/i;
const GIO = /\b([01]?\d|2[0-3])\s?[:hg]\s?([0-5]\d)(?:\s?[:p]\s?([0-5]\d)?)?/i;
const NGAY = /\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])[/-](20\d{2}|\d{2})\b/;

/** Giờ ngân hàng ghi trong tin, giờ Việt Nam. Thiếu ngày hoặc giờ thì để trống, không đoán. */
function docLuc(s: string): string | null {
  const n = NGAY.exec(s);
  const g = GIO.exec(s);
  if (!n || !g) return null;
  const hai = (x = '0') => x.padStart(2, '0');
  const nam = (n[3] ?? '').length === 2 ? `20${n[3]}` : n[3];
  const chu = `${nam}-${hai(n[2])}-${hai(n[1])}T${hai(g[1])}:${g[2]}:${hai(g[3])}`;
  const luc = new Date(`${chu}+07:00`);
  // 31/02 bị máy tự đổi sang tháng sau: coi như không đọc được.
  return Number.isNaN(luc.getTime()) || new Date(luc.getTime() + 7 * 3600_000).toISOString().slice(0, 10) !== chu.slice(0, 10)
    ? null
    : luc.toISOString();
}

/** Bỏ số dư, giờ, nhãn đầu câu và lời dặn về mật khẩu; phần còn lại là nội dung khách ghi. */
function docNoiDung(sau: string, ca: string): string {
  let s = sau.replace(SO_DU, ' ');
  if (CON_SO_DU.test(s)) {
    // Còn dấu vết số dư mà không cắt gọn được: chỉ giữ mã hóa đơn.
    const m = timMa(ca);
    return [...m.quay.map((x) => `SQ${x.toUpperCase()}`), ...m.phieu].join(' ');
  }
  const dan = new RegExp(String.raw`[^.;|]*\b${OTP}\b.*$`, 'i').exec(s);
  if (dan) s = s.slice(0, dan.index);
  s = s
    .replace(GIO, ' ')
    .replace(NGAY, ' ')
    .replace(/^[\s.,;:|)]*(?:vao luc|luc|vao|ngay)\b/i, ' ')
    .replace(/^[\s.,;:|)]+/, '');
  const nhan = /(?:^|[\s.;|(])(?:ND|noi dung(?: CK)?|dien giai|ref|GD|mo ta)\s*[:.]\s*/i.exec(s) ?? /^(?:ND|ref|noi dung)\s+/i.exec(s);
  if (nhan) s = s.slice(nhan.index + nhan[0].length);
  return s
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:|)-]+|[\s.,;:|(-]+$/g, '')
    .slice(0, 300);
}

/** Đọc một tin nhắn báo biến động số dư. Không chắc là tiền về thì trả lý do, không đoán. */
export function docTin(tin: string): TinDoc {
  const s = boDauGiuHoa(tin).replace(/\r?\n/g, ' | ').replace(/\s+/g, ' ').trim();
  if (CO_OTP.test(s)) return { duoc: false, lyDo: 'otp' };
  const m = CO_DAU.exec(s) ?? BANG_CHU.exec(s);
  if (!m?.groups) return { duoc: false, lyDo: 'khong_hieu' };
  if (!/^(\+|ghi co|nhan duoc|duoc cong|tang)$/i.test(m.groups.chieu ?? '')) return { duoc: false, lyDo: 'tien_ra' };
  const soTien = Number((m.groups.tach ?? m.groups.lien ?? '').replace(/[.,]/g, ''));
  if (!(soTien > 0 && soTien <= 1e12)) return { duoc: false, lyDo: 'khong_hieu' };
  const tk = /\b(?:STK|TK|tai khoan|account)\s*(?:so)?\s*[:.#]?\s*([\dxX*.]*\d{3,})/i.exec(s);
  return {
    duoc: true,
    soTien,
    duoiTaiKhoan: /\d+$/.exec(tk?.[1] ?? '')?.[0] ?? '',
    noiDung: docNoiDung(s.slice(m.index + m[0].length), s),
    luc: docLuc(s),
  };
}
