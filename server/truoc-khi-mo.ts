// Chạy trước khi mở chế độ thử cho cả internet: còn nối dịch vụ thật thì báo tên và thoát với mã 3 (mã 1 là lỗi khác).
import { docCauHinh } from './cau-hinh.ts';
import { dangNoiThat } from './che-do-thu.ts';
import { moDb } from './db.ts';

const ch = docCauHinh();
const db = await moDb({ url: ch.url, thuMuc: ch.thuMuc });
const con = await dangNoiThat(db);
for (const ten of con) console.log(`  ${ten}`);
await db.dong();
process.exit(con.length ? 3 : 0);
