// Mật khẩu (argon2id), mã 2 bước (TOTP), mã dùng một lần. Không ghi gì ra nhật ký ở đây.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { argon2id, argon2Verify } from 'hash-wasm';
import { boDau } from '../shared/tinh.ts';
import { sai } from './loi.ts';

/** Mức băm theo khuyến nghị OWASP. Đổi số ở đây thì mật khẩu cũ được băm lại ở lần đăng nhập đúng kế tiếp. */
export const MUC_BAM = { memorySize: 19456, iterations: 2, parallelism: 1 };
export const taoMatKhau = (mk: string, muc = MUC_BAM) =>
  argon2id({ password: mk, salt: randomBytes(16), hashLength: 32, ...muc, outputType: 'encoded' });

const scryptCu = promisify(scrypt) as (mk: string, muoi: string, dai: number) => Promise<Buffer>;
/** Bản đầu của app băm bằng scrypt (muối:băm). Vẫn nhận để người dùng cũ vào được, rồi băm lại bằng argon2id. */
export async function dungMatKhau(mk: string, luu: string): Promise<boolean> {
  if (!mk) return false;
  if (luu.startsWith('$argon2id$')) return argon2Verify({ password: mk, hash: luu });
  const [muoi, h] = luu.split(':');
  if (!muoi || !h) return false;
  const a = await scryptCu(mk, muoi, 32);
  const b = Buffer.from(h, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
export const canBamLai = (luu: string) => !luu.includes(`$m=${MUC_BAM.memorySize},t=${MUC_BAM.iterations},p=${MUC_BAM.parallelism}$`);
/** Tài khoản không có thật vẫn tốn thời gian băm như thật, để không đoán được tên đăng nhập. */
let giaBam: Promise<string> | undefined;
export const bamGia = () => (giaBam ??= taoMatKhau(randomBytes(12).toString('hex')));

const PHO_BIEN =
  '1234567890 0123456789 0987654321 9876543210 1111111111 0000000000 123123123123 1234512345 12345678910 123456789a a123456789 abc1234567 abcd123456 abcdef1234 qwerty12345 qwertyuiop qwerty123456 1q2w3e4r5t password12 password123 password1234 passw0rd123 p@ssw0rd123 iloveyou12 iloveyou123 matkhau123 matkhau1234 matkhau12345 matkhau123456 matkhaumoi khongbiet123 khongcomatkhau anhyeuem123 anhyeuem1234 emyeuanh123 yeuem12345 giadinh123 vietnam123 vietnam1234 hanoi12345 saigon12345 hochiminh123 banhang123 banhang1234 cuahang123 cuahang1234 admin12345 admin123456 administrator welcome123 welcome1234 letmein1234 sunshine123 football123 dragon12345 monkey12345 princess123 superman123 thungan123 thungan1234 quanly12345 nhanvien123 nhanvien1234 chucuahang ketoan12345'.split(
    ' ',
  );
const CAM = new Set(PHO_BIEN);
/** Mật khẩu chủ cửa hàng chọn cho lúc thử. Hết chế độ thử thì không vào được bằng mật khẩu này nữa. */
export const MK_THU = '123456';
/** NIST 800-63B: đủ dài, không phổ biến, không trùng tên đăng nhập. Không ép chữ hoa, ký hiệu. `dangThu`: nhận thêm mật khẩu thử. */
export function kiemMatKhau(mk: string, tenDangNhap = '', dangThu = false) {
  if (dangThu && mk === MK_THU) return;
  if (mk.length < 10) throw sai('Mật khẩu phải từ 10 ký tự. Hãy ghép vài từ dễ nhớ, ví dụ tên một món ăn và một con số');
  const gon = boDau(mk);
  if (CAM.has(gon) || CAM.has(gon.replace(/\s/g, '')) || new Set(gon).size < 4)
    throw sai('Mật khẩu này quá phổ biến, dễ bị đoán. Hãy chọn mật khẩu khác');
  if (tenDangNhap.length >= 3 && (gon === tenDangNhap || (gon.includes(tenDangNhap) && gon.length - tenDangNhap.length < 4)))
    throw sai('Mật khẩu không được giống tên đăng nhập. Hãy chọn mật khẩu khác');
}
export function kiemPin(pin: string) {
  if (!/^\d{4,6}$/.test(pin)) throw sai('Mã PIN gồm 4 đến 6 số');
  const so = [...pin].map(Number);
  const deu = so.slice(1).map((x, i) => x - (so[i] ?? 0));
  if (new Set(deu).size === 1 && Math.abs(deu[0] ?? 9) <= 1) throw sai('Mã PIN này quá dễ đoán. Hãy tránh dãy số giống nhau hoặc liên tiếp');
}

export const bamMa = (s: string) => createHash('sha256').update(s).digest('hex');
export const maMoi = () => randomBytes(32).toString('base64url');
const CHU = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const maNgan = (dai: number) => Array.from({ length: dai }, () => CHU[randomInt(CHU.length)]).join('');

// ---------------------------------------------------------------- mã 2 bước (RFC 6238)
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const khoa2Buoc = () => Array.from(randomBytes(32), (b) => B32[b % 32]).join('');
function giaiB32(s: string) {
  let bit = 0;
  let so = 0;
  const ra: number[] = [];
  for (const c of s) {
    so = (so << 5) | B32.indexOf(c);
    bit += 5;
    if (bit >= 8) {
      bit -= 8;
      ra.push((so >> bit) & 255);
    }
  }
  return Buffer.from(ra);
}
export const buocNay = (luc = Date.now()) => Math.floor(luc / 30_000);
export function ma2Buoc(khoa: string, buoc = buocNay()) {
  const dem = Buffer.alloc(8);
  dem.writeBigUInt64BE(BigInt(buoc));
  const h = createHmac('sha1', giaiB32(khoa)).update(dem).digest();
  const o = (h.at(-1) ?? 0) & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
/** Trả về bước thời gian khớp, hoặc null. `daDung`: bước cuối đã dùng, không nhận lại bước đó hoặc cũ hơn. */
export function khop2Buoc(khoa: string, ma: string, daDung: number): number | null {
  for (const b of [buocNay(), buocNay() - 1, buocNay() + 1]) {
    if (b > daDung && timingSafeEqual(Buffer.from(ma2Buoc(khoa, b)), Buffer.from(ma.padEnd(6).slice(0, 6)))) return b;
  }
  return null;
}

export function maHoa(chu: string, khoa: Buffer) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', khoa, iv);
  return Buffer.concat([iv, c.update(chu, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
}
export function giaiMa(s: string, khoa: Buffer) {
  const b = Buffer.from(s, 'base64');
  const d = createDecipheriv('aes-256-gcm', khoa, b.subarray(0, 12));
  d.setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8');
}
