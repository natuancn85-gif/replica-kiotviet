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
/** Mọi số tiền trong phần đầu tin, kèm dấu hoặc chữ báo chiều tiền nếu có. */
const KHOAN = new RegExp(
  String.raw`(?<![\dA-Za-z*]|\d[.,])(?:\b(?<chu>ghi co|nhan duoc|duoc cong|tang|ghi no|bi tru|giam|thanh toan)\b\s*:?\s*(?:so tien\s*:?\s*)?)?(?:(?<ky>[+-])\s?)?${TIEN}`,
  'gi',
);
const CHU_RA = /\b(?:ghi no|bi tru|giam|thanh toan|rut tien|chuyen di)\b/i;
/** Ngày, giờ, số tài khoản che bớt: có chữ số nhưng chắc chắn không phải số tiền. */
const NGAY_GIO =
  /(?<!\+\s?)\b(?:20\d{2}[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}[/-]\d{1,2}(?:[/-](?:20)?\d{2})?|(?:[01]?\d|2[0-3])\s?[:hg]\s?[0-5]\d(?:\s?[:p]\s?(?:[0-5]\d)?)?)(?![\d.,/-]*\d)/gi;
const TK_CHE = /\b\d*[xX*]{2,}[\dxX*]*/g;
/** Số tiền không bao giờ bắt đầu bằng số 0, nên dãy này là số tài khoản không có nhãn. */
const TK_TRAN = /(?<![\d.,])0\d{7,}(?![\d.,]*\d)/g;
const TIEN_LA = /\b(?:USD|EUR|JPY|GBP|AUD|CAD|SGD|CNY|RMB|KRW|THB|HKD|CHF|NZD|TWD|LAK|KHR)\b|[$€£¥]/i;
/** Từ nhãn này trở đi là chữ người chuyển tự gõ. */
const NHAN_NOI_DUNG = /\b(?:ND|NDCK|noi dung|dien giai|mo ta|loi nhan|ref|content|description|remark|memo|message)\b/i;
const TAI_KHOAN = String.raw`\b(?:STK|TK|tai khoan|account)\s*(?:so|\w*bank\b|(?:VCB|TCB|BIDV|CTG|MB|ACB|VPB|TPB|STB|HDB|SHB|VIB|OCB|MSB)\b)?\s*[:.#]?\s*(?<so>[\dxX*.]*\d{3,})(?!\d|\s*(?:VND|dong|d\b))`;
/** Số dư ở phần đầu tin. "SD TK 0123 +500,000" không có dấu hai chấm là số tiền vừa vào, không phải số dư. */
const SO_DU_DAU =
  /\b(?:so du|SDKD|SDC|SD|balance|bal)\b(?:\s*(?:kha dung|cuoi|hien tai|moi)\b)*(?:\s*(?:TK|tai khoan)\s*[\dxX*.]+\s*[:=]|\s*tai khoan\b)?\s*(?:la\b)?\s*[:=]?\s*[+-]?\s?\d[\d.,]*\s*(?:VND|dong|d\b)?/gi;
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

const cheTrang = (s: string, mau: RegExp) => s.replace(mau, (x) => ' '.repeat(x.length));

/**
 * Tìm số tiền vừa vào hoặc vừa ra. Chỉ đọc phần do ngân hàng viết, và chỉ nhận khi số tiền đầu tiên có chiều rõ ràng.
 * Có hai số tiền cùng có chiều, hoặc phía trước còn số lạ, thì không đoán.
 */
function docKhoan(s: string): { soTien: number; het: number } | LyDoBo {
  const dau = s.slice(0, NHAN_NOI_DUNG.exec(s)?.index ?? s.length);
  const sach = [SO_DU_DAU, new RegExp(TAI_KHOAN, 'gi'), TK_CHE, TK_TRAN, NGAY_GIO].reduce(cheTrang, dau);
  const [m, ...sau] = sach.matchAll(KHOAN);
  // Trước đó còn một số không đọc được thì đó mới có thể là số tiền thật.
  if (!m?.groups || /\d/.test(sach.slice(0, m.index))) return 'khong_hieu';
  const { chu, ky, tach, lien } = m.groups;
  if (!chu && !ky) return 'khong_hieu';
  if (ky === '-' || CHU_RA.test(sach.slice(0, m.index + (chu?.length ?? 0)))) return 'tien_ra';
  const het = m.index + m[0].length;
  if (sau.some((x) => x.groups?.chu || x.groups?.ky) || TIEN_LA.test(dau.slice(0, het)) || TIEN_LA.test(/^\W*\w*/.exec(s.slice(het))?.[0] ?? ''))
    return 'khong_hieu';
  const soTien = Number((tach ?? lien ?? '').replace(/[.,]/g, ''));
  return soTien > 0 && soTien <= 1e12 ? { soTien, het } : 'khong_hieu';
}

/** Đọc một tin nhắn báo biến động số dư. Không chắc là tiền về thì trả lý do, không đoán. */
export function docTin(tin: string): TinDoc {
  const s = boDauGiuHoa(tin).replace(/\r?\n/g, ' | ').replace(/\s+/g, ' ').trim();
  if (CO_OTP.test(s)) return { duoc: false, lyDo: 'otp' };
  const k = docKhoan(s);
  if (typeof k === 'string') return { duoc: false, lyDo: k };
  const tk = new RegExp(TAI_KHOAN, 'i').exec(s.slice(0, NHAN_NOI_DUNG.exec(s)?.index ?? s.length));
  return {
    duoc: true,
    soTien: k.soTien,
    duoiTaiKhoan: /\d+$/.exec(tk?.groups?.so ?? '')?.[0] ?? '',
    noiDung: docNoiDung(s.slice(k.het), s),
    luc: docLuc(s),
  };
}
