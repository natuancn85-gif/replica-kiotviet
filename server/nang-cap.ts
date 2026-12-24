// Chỉ nâng cơ sở dữ liệu lên bản này rồi thoát, không mở web. van-hanh/cap-nhat.sh chạy tệp này trên bản chép của sổ, so xong mới dùng.
// Cách dùng: nang-cap.ts [tên cơ sở dữ liệu trên cùng máy chủ, bỏ trống là cơ sở dữ liệu trong DATABASE_URL]
import { docUrl } from './cau-hinh.ts';
import { moDb } from './db.ts';

const url = docUrl();
if (!url) throw new Error('Thiếu DATABASE_URL');
const toi = new URL(url);
if (process.argv[2]) toi.pathname = `/${process.argv[2]}`;
const db = await moDb({ url: toi.href });
await db.dong();
