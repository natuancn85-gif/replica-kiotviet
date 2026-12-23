// Đường cứu của chủ cửa hàng, chạy ngay trên máy chủ: xem mã của máy đang xin vào, gỡ máy cũ khi tài khoản đã đủ máy.
// Ai mở được lệnh này là người đang ngồi tại máy chủ, nên không hỏi mật khẩu của app.
import { createInterface } from 'node:readline/promises';
import { suKien } from './an-ninh.ts';
import { docCauHinh } from './cau-hinh.ts';
import { moDb } from './db.ts';
import { datNoiGhi } from './ghi-may.ts';
import { dsMayDung, dsMayXin, goMay } from './may.ts';
import { nhatKy } from './ngu-canh.ts';

// Việc gỡ máy đã nằm trong nhật ký an ninh; không in dòng nhật ký máy vào giữa màn hình người đang đọc.
datNoiGhi(() => undefined);
const ch = docCauHinh();
const db = await moDb({ url: ch.url, thuMuc: ch.thuMuc });
const gio = (s: string | Date) => new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

const xin = await dsMayXin(db, ch.khoaMaHoa);
console.log('\nMÁY ĐANG XIN VÀO');
if (!xin.length) console.log('  Không có máy nào. Hãy đăng nhập trên máy mới trước, rồi chạy lại lệnh này.');
for (const m of xin)
  console.log(
    `  ${m.ten} (${m.ten_dang_nhap}), ${m.may}, lúc ${gio(m.xin_luc)}\n    MÃ: ${m.ma}${m.du_may ? `   Tài khoản này đã đủ ${m.toi_da} máy, hãy gỡ một máy ở dưới trước` : ''}`,
  );
const dung = await dsMayDung(db);
console.log('\nMÁY ĐƯỢC DÙNG');
if (!dung.length) console.log('  Chưa có máy nào.');
dung.forEach((m, i) => void console.log(`  ${i + 1}. ${m.ten} (${m.ten_dang_nhap}), ${m.may}, dùng gần nhất ${gio(m.dung_luc)}`));

if (dung.length) {
  const hoi = createInterface({ input: process.stdin, output: process.stdout });
  const tra = await Promise.race([
    hoi.question('\nMuốn gỡ máy nào thì gõ số ở đầu dòng rồi nhấn Enter. Không gỡ thì chỉ nhấn Enter: '),
    new Promise<string>((r) => hoi.once('close', () => r(''))),
  ]);
  hoi.close();
  const m = /^\s*\d+\s*$/.test(tra) ? dung[Number(tra) - 1] : undefined;
  if (m) {
    await db.tx(async (t) => {
      await goMay(t, m);
      await nhatKy(t, { nd: { id: m.nguoi } }, 'nguoi_dung', `Gỡ máy ${m.may} của ${m.ten} bằng lệnh trên máy chủ`);
      await suKien(t, 'may_la', `Máy ${m.may} của ${m.ten} được gỡ bằng lệnh trên máy chủ`, { nguoi: m.nguoi, nang: true });
    });
    console.log(`Đã gỡ máy ${m.may} của ${m.ten}.`);
  } else console.log(tra.trim() ? 'Không có số đó, chưa gỡ máy nào.' : 'Không gỡ máy nào.');
}
await db.dong();
