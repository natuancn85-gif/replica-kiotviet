// Máy được dùng của từng tài khoản, máy đang xin vào, và bot Zalo gửi mã. Chỉ chủ cửa hàng.
import type { Hono } from 'hono';
import { z } from 'zod';
import { suKien } from '../an-ninh.ts';
import { luuKhoaBot, nhanChu, timChuNoi, tinhTrangZalo } from '../bot-zalo.ts';
import type { CauHinh } from '../cau-hinh.ts';
import { hoiMatKhau } from '../hoi-mat-khau.ts';
import { Loi, vuong } from '../loi.ts';
import { dsMayDung, dsMayXin, goMay, SO_MAY, SO_MAY_CHU } from '../may.ts';
import { type Bien, motLan, type NguCanh, nhatKy } from '../ngu-canh.ts';
import { body, zId } from './chung.ts';

const chiChu = (x: NguCanh) => {
  if (x.nd.vaiTro !== 'chu') throw new Loi(403, 'Chỉ chủ cửa hàng xem và đổi được máy của các tài khoản');
};

export function routeMay(app: Hono<Bien>, ch: CauHinh) {
  app.get('/api/may', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const dung = await dsMayDung(x.db);
    return c.json({
      toi_da: ch.gioiHanMay ? SO_MAY : 0,
      toi_da_chu: ch.gioiHanMay ? SO_MAY_CHU : 0,
      xin: await dsMayXin(x.db, ch.khoaMaHoa),
      dung: dung.map((d) => ({ ...d, la_may_nay: d.thietBi === x.thietBi && d.nguoi === x.nd.id })),
      zalo: await tinhTrangZalo(x.db),
    });
  });
  /** Chủ cửa hàng mở app ở trang nào cũng thấy mã ngay, kể cả khi Zalo chưa nối. */
  app.get('/api/may/xin', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    return c.json(ch.gioiHanMay ? await dsMayXin(x.db, ch.khoaMaHoa) : []);
  });
  app.post('/api/may/go', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const b = await body(c, z.object({ nguoi: zId, thietBi: zId }));
    if (b.nguoi === x.nd.id && b.thietBi === x.thietBi) throw vuong('Đây là máy bạn đang dùng. Hãy gỡ nó từ máy khác');
    await motLan(x, async (t) => {
      const d = await goMay(t, b);
      const viec = d.o_may ? `Gỡ máy ${d.may} của ${d.ten}` : `Từ chối máy ${d.may} xin vào tài khoản ${d.ten}`;
      await nhatKy(t, x, 'nguoi_dung', viec);
    });
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- bot Zalo
  const zMk = z.object({ mat_khau: z.string().max(200) });
  app.post('/api/toi/zalo', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const b = await body(
      c,
      zMk.extend({
        khoa_bot: z
          .string()
          .trim()
          .regex(/^[\w-]+:[\w-]{10,200}$/, 'Bot Token chưa đúng. Hãy chép cả dòng, có dấu hai chấm ở giữa'),
      }),
    );
    await hoiMatKhau(x, b.mat_khau);
    await luuKhoaBot(x.db, ch.khoaMaHoa, b.khoa_bot);
    await nhatKy(x.db, x, 'nguoi_dung', 'Đổi bot Zalo nhận mã máy mới');
    await suKien(x.db, 'he_thong', `${x.nd.ten} đổi nơi nhận mã máy mới qua Zalo`, { nguoi: x.nd.id, nang: true });
    return c.json(await tinhTrangZalo(x.db));
  });
  app.post('/api/toi/zalo/kiem', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    if (!(await tinhTrangZalo(x.db)).noi) {
      if (!(await timChuNoi(x.db, ch.khoaMaHoa))) throw vuong('Chưa thấy tin nhắn của bạn. Hãy nhắn đúng dòng chữ trên cho bot rồi bấm lại');
      await nhanChu(x.db, ch.khoaMaHoa, 'Sổ Quầy đã nối xong. Từ nay mã của máy mới sẽ được gửi vào đây.');
    }
    return c.json(await tinhTrangZalo(x.db));
  });
  app.post('/api/toi/zalo/thu', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    if (!(await nhanChu(x.db, ch.khoaMaHoa, 'Sổ Quầy gửi thử. Bạn đọc được tin này là Zalo đang chạy tốt.')))
      throw vuong('Chưa gửi được tin qua Zalo. Mã vẫn hiện trong app nên bạn vẫn duyệt được máy mới');
    return c.json(await tinhTrangZalo(x.db));
  });
  app.post('/api/toi/zalo/bo', async (c) => {
    const x = c.get('ctx');
    chiChu(x);
    const b = await body(c, zMk);
    await hoiMatKhau(x, b.mat_khau);
    await x.db.q('delete from zalo_bot');
    await nhatKy(x.db, x, 'nguoi_dung', 'Bỏ nối Zalo');
    await suKien(x.db, 'he_thong', `${x.nd.ten} bỏ nối Zalo`, { nguoi: x.nd.id, nang: true });
    return c.json({ ok: true });
  });
}
