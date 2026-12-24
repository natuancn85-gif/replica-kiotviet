// Chạy trước khi tắt chế độ thử: còn tài khoản nào để mật khẩu 123456 thì báo tên và thoát với mã 3 (mã 1 là lỗi khác).
import { docCauHinh } from './cau-hinh.ts';
import { conMatKhauThu, themLucThu } from './che-do-thu.ts';
import { moDb } from './db.ts';

const ch = docCauHinh();
const db = await moDb({ url: ch.url, thuMuc: ch.thuMuc });
const con = await conMatKhauThu(db);
for (const n of con) console.log(`  ${n.ten} (${n.ten_dang_nhap})`);
const them = await themLucThu(db);
if (them.length) console.log(`  Thêm trong lúc thử, không phải của cửa hàng thì khóa lại: ${them.map((n) => n.ten_dang_nhap).join(', ')}`);
await db.dong();
process.exit(con.length ? 3 : 0);
