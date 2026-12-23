// Ảnh gửi lên dạng data URL: kiểm loại, cỡ, và trả ra thành tệp ảnh.
import { z } from 'zod';

/** Loại ảnh xét theo mấy byte đầu của nội dung, không tin tên hay loại do trình duyệt khai. */
export function laAnh(s: string): boolean {
  if (!s) return true;
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(s);
  if (!m) return false;
  const b = Buffer.from(m[2] ?? '', 'base64');
  const loai =
    b.subarray(0, 3).toString('hex') === 'ffd8ff'
      ? 'jpeg'
      : b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        ? 'png'
        : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'
          ? 'webp'
          : '';
  return loai === m[1];
}
export const zAnh = z.string().max(200_000, 'Ảnh quá lớn').refine(laAnh, 'Ảnh không hợp lệ. Hãy chọn ảnh JPG, PNG hoặc WEBP');

/** Nội dung và đầu trả lời của một ảnh đã lưu; chưa có ảnh thì trả null. */
export function moAnh(s: string | undefined) {
  const m = /^data:(image\/\w+);base64,(.+)$/.exec(s ?? '');
  return m
    ? {
        than: Uint8Array.from(Buffer.from(m[2]!, 'base64')),
        dau: { 'content-type': m[1]!, 'cache-control': 'private, max-age=60', 'x-content-type-options': 'nosniff' },
      }
    : null;
}
