// Chỉ nâng cơ sở dữ liệu lên bản này rồi thoát, không mở web. van-hanh/cap-nhat.sh chạy tệp này lúc app đang tắt, để kiểm mất dữ liệu trước khi mở bán lại.
import { docUrl } from './cau-hinh.ts';
import { moDb } from './db.ts';

const db = await moDb({ url: docUrl() });
await db.dong();
