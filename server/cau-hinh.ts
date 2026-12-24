// Đọc và kiểm cấu hình một lần lúc khởi động. Cấu hình thiếu hoặc yếu thì máy chủ thật không chạy.
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { BlockList } from 'node:net';
import { join } from 'node:path';
import { type CheDoThu, docMangNha } from './che-do-thu.ts';

export interface CauHinh {
  moiTruong: 'thu' | 'that';
  cong: number;
  /** Địa chỉ mạng được vào; bỏ trống là mọi máy. */
  nghe?: string;
  url?: string;
  thuMuc: string;
  /** Khóa mã hóa bí mật xác thực hai bước, 32 byte. */
  khoaMaHoa: Buffer;
  tinProxy: boolean;
  gioiHanPhut: number;
  /** Mỗi tài khoản chỉ vào được trên 2 máy đã duyệt, chủ cửa hàng 7 máy. Bản chạy thật luôn bật. */
  gioiHanMay: boolean;
  /** Đang ở chế độ thử: nhận mật khẩu 123456, không hỏi mã 6 số. `nha`: chỉ mở trong mạng nhà. `mo`: mở từ mọi nơi. */
  cheDoThu?: CheDoThu;
  /** Có đúng khi `cheDoThu` là `nha`: chỉ nhận máy trong các mạng này. */
  mangNha?: BlockList;
  /** Máy chủ Zalo giả, chỉ dùng cho bản chạy thử. */
  gocZalo?: string;
  canhBaoUrl?: string;
}
export class LoiCauHinh extends Error {}

const MK_YEU = new Set(['', 'postgres', 'password', 'admin', 'root', 'app', '123456', '12345678', 'changeme', 'doi-mat-khau', 'matkhau']);
const docKhoa = (s: string) => (/^[0-9a-f]{64}$/i.test(s) ? Buffer.from(s, 'hex') : Buffer.from(s, 'base64'));

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: mỗi nhánh là một câu báo lỗi cho một ô cấu hình, đọc từ trên xuống; tách ra thì khó thấy đủ các ô bắt buộc
export function docCauHinh(env: Record<string, string | undefined> = process.env): CauHinh {
  const loi: string[] = [];
  const mt = env.MOI_TRUONG ?? (env.DATABASE_URL ? 'that' : 'thu');
  if (mt !== 'thu' && mt !== 'that') loi.push('MOI_TRUONG chỉ nhận "thu" (chạy thử) hoặc "that" (chạy thật)');
  const cong = Number(env.PORT ?? 3000);
  if (!Number.isInteger(cong) || cong < 1 || cong > 65535) loi.push('PORT phải là số từ 1 đến 65535');
  const gioiHanPhut = Number(env.GIOI_HAN_PHUT ?? 900);
  if (!(gioiHanPhut >= 60)) loi.push('GIOI_HAN_PHUT phải là số từ 60 trở lên');
  const url = env.DATABASE_URL || undefined;
  const thuMuc = env.THU_MUC_DU_LIEU ?? 'du-lieu';
  if (mt === 'that') {
    if (!url) loi.push('Thiếu DATABASE_URL. Máy chủ thật phải dùng PostgreSQL riêng, không dùng dữ liệu nhúng');
    else {
      try {
        const mk = decodeURIComponent(new URL(url).password);
        if (MK_YEU.has(mk.toLowerCase()) || mk.length < 12)
          loi.push('Mật khẩu cơ sở dữ liệu trong DATABASE_URL là mật khẩu mặc định hoặc ngắn dưới 12 ký tự');
      } catch {
        loi.push('DATABASE_URL không đọc được');
      }
    }
    if (!env.KHOA_MA_HOA) loi.push('Thiếu KHOA_MA_HOA. Tạo bằng lệnh: openssl rand -hex 32');
  }
  let khoaMaHoa = Buffer.alloc(0);
  if (env.KHOA_MA_HOA) {
    khoaMaHoa = docKhoa(env.KHOA_MA_HOA);
    if (khoaMaHoa.length !== 32 || new Set(khoaMaHoa).size < 12) loi.push('KHOA_MA_HOA yếu hoặc sai độ dài. Tạo lại bằng lệnh: openssl rand -hex 32');
  }
  if (env.CANH_BAO_URL && !/^https:\/\//.test(env.CANH_BAO_URL)) loi.push('CANH_BAO_URL phải bắt đầu bằng https://');
  if (mt === 'that' && env.GOC_ZALO) loi.push('GOC_ZALO chỉ dùng cho bản chạy thử, hãy bỏ dòng này');
  const thu = env.CHE_DO_THU || '';
  const mangNha = thu === '1' ? docMangNha(env.MANG_NHA ?? '') : null;
  if (!['', '1', 'mo'].includes(thu)) loi.push('CHE_DO_THU chỉ nhận 1 (chỉ mở trong mạng nhà), mo (mở từ mọi nơi) hoặc bỏ trống (tắt)');
  if (thu === '1' && !mangNha) loi.push('Bật CHE_DO_THU thì MANG_NHA phải là địa chỉ internet của mạng nhà. Hãy dùng lệnh van-hanh/che-do-thu.sh');
  if (thu && env.TIN_PROXY !== '1') loi.push('CHE_DO_THU cần TIN_PROXY=1 để biết khách ở mạng nào');
  if (loi.length) throw new LoiCauHinh(loi.map((l) => `- ${l}`).join('\n'));
  if (!khoaMaHoa.length) khoaMaHoa = khoaMayThu(thuMuc);
  return {
    moiTruong: mt as 'thu' | 'that',
    cong,
    // Bản chạy thử dùng mật khẩu mẫu ai cũng biết nên chỉ mở được ngay trên máy đó, máy khác cùng mạng không vào được.
    nghe: mt === 'thu' ? '127.0.0.1' : undefined,
    url,
    thuMuc,
    khoaMaHoa,
    tinProxy: env.TIN_PROXY === '1',
    gioiHanPhut,
    gioiHanMay: mt === 'that' || env.GIOI_HAN_MAY === '1',
    cheDoThu: thu === '1' ? 'nha' : thu === 'mo' ? 'mo' : undefined,
    mangNha: mangNha ?? undefined,
    gocZalo: env.GOC_ZALO || undefined,
    canhBaoUrl: env.CANH_BAO_URL || undefined,
  };
}

/** Cấu hình của người gác (server/gac.ts). */
export const docGac = (env: Record<string, string | undefined> = process.env) => ({
  app: env.GAC_APP ?? 'http://127.0.0.1:3000/api/san-sang',
  saoLuu: env.GAC_SAO_LUU ?? 'sao-luu/nhat-ky.txt',
  canhBaoUrl: env.CANH_BAO_URL || undefined,
});
/** Địa chỉ cơ sở dữ liệu cho các lệnh chạy tay. */
export const docUrl = (env: Record<string, string | undefined> = process.env) => env.DATABASE_URL || undefined;

/** Máy chạy thử tự sinh khóa và giữ cạnh dữ liệu, để người dùng không phải cấu hình gì. */
function khoaMayThu(thuMuc: string) {
  const f = join(thuMuc, '..', '.khoa-chay-thu');
  mkdirSync(join(thuMuc, '..'), { recursive: true });
  try {
    // wx: chỉ ghi khi chưa có tệp, nên hai lần chạy cùng lúc không đè khóa của nhau.
    writeFileSync(f, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
  }
  return Buffer.from(readFileSync(f, 'utf8').trim(), 'hex');
}
