import type { Server } from 'node:http';
import type { Db } from './db.ts';
import { ghiMay } from './ghi-may.ts';

/** Tắt êm: thôi nhận kết nối mới, làm xong yêu cầu đang chạy, rồi đóng cơ sở dữ liệu. Quá hạn thì cắt. */
export async function tatEm(may: Server, db: Pick<Db, 'dong'>, toiDa = 20_000): Promise<number> {
  ghiMay('tin', 'bat_dau_tat');
  const dung = new Promise<boolean>((xong) => {
    may.close(() => xong(true));
    may.closeIdleConnections();
    // Kết nối giữ sẵn của trình duyệt chỉ đóng được khi đã rảnh, nên quét lại đều đặn.
    const quet = setInterval(() => may.closeIdleConnections(), 100);
    setTimeout(() => xong(false), toiDa).unref();
    may.once('close', () => clearInterval(quet));
  });
  const em = await dung;
  if (!em) may.closeAllConnections();
  await db.dong();
  ghiMay('tin', 'da_tat', { em });
  return em ? 0 : 1;
}
