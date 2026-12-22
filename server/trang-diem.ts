// Trang khách tự xem điểm, mở bằng đường dẫn riêng trong tin Zalo hoặc mã QR. Không đăng nhập, không có ô tra theo số điện thoại nên không dò được.
// Chỉ hiện tên đã rút gọn và điểm: không số điện thoại, không công nợ, không số hóa đơn. Mọi thứ nằm dưới /diem/ để mở riêng phần này ra internet.
import type { Hono } from 'hono';
import { html } from 'hono/html';
import { BoDem, diaChiMang } from './chan.ts';
import type { Db } from './db.ts';
import { type Bien, docThietLap } from './ngu-canh.ts';

const MOI_PHUT = 30;
const KIEU = `body{margin:0;background:#f1f4f3;color:#0f172a;font:17px/1.5 system-ui,sans-serif}
main{max-width:460px;margin:0 auto;padding:24px 16px}
h1{font-size:20px;margin:0 0 16px}
section{background:#fff;border-radius:12px;padding:20px;margin-bottom:16px}
.so{font-size:44px;font-weight:700;line-height:1.2;margin:4px 0;color:#143c32}
p{margin:0}
table{width:100%;border-collapse:collapse}
caption{text-align:left;font-weight:600;padding-bottom:8px}
th,td{text-align:left;padding:8px 0;border-top:1px solid #e2e8f0;font-weight:400}
th:last-child,td:last-child{text-align:right}
`;

/** Nguyễn Thị Lan thành N. T. Lan: khách nhận ra mình, người nhặt được đường dẫn thì không biết là ai. */
export const tenGon = (ten: string) => {
  const t = ten.trim().split(/\s+/);
  return [...t.slice(0, -1).map((x) => `${[...x][0]}.`), t.at(-1)].join(' ');
};
interface DongDiem {
  ngay: string;
  diem: number;
  tu_phieu: boolean;
  dung: boolean;
}
const viec = (d: DongDiem) =>
  d.dung
    ? d.diem < 0
      ? 'Dùng điểm trả tiền'
      : 'Trả lại điểm đã dùng'
    : !d.tu_phieu
      ? 'Cửa hàng điều chỉnh'
      : d.diem > 0
        ? 'Mua hàng'
        : 'Trả hàng hoặc hủy đơn';
const so = (n: number) => n.toLocaleString('vi-VN');

export function routeTrangDiem(app: Hono<Bien>, db: Db, tinProxy: boolean) {
  const dem = new BoDem();
  const vo = (tieuDe: string, than: unknown) => html`<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${tieuDe}</title><link rel="stylesheet" href="/diem/kieu.css"></head><body><main>${than}</main></body></html>`;
  app.get('/diem/kieu.css', (c) => c.body(KIEU, 200, { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'public, max-age=3600' }));
  app.get('/diem/:ma', async (c) => {
    c.header('cache-control', 'no-store');
    c.header('x-robots-tag', 'noindex');
    const cho = dem.them(diaChiMang(c, tinProxy), MOI_PHUT);
    if (cho) return c.html(vo('Xem điểm', html`<h1>Bạn mở quá nhanh</h1><p>Hãy đợi ${cho} giây rồi mở lại.</p>`), 429);
    const ma = c.req.param('ma');
    const [k] = /^[\w-]{32}$/.test(ma)
      ? await db.q<{ id: string; ten: string; diem: number }>(
          'select d.id, d.ten, d.diem from zalo_khach k join doi_tac d on d.id = k.doi_tac_id and d.hoat_dong where k.ma_xem = $1',
          [ma],
        )
      : [];
    if (!k)
      return c.html(
        vo(
          'Xem điểm',
          html`<h1>Đường dẫn này không còn dùng được</h1><p>Hãy mở tin nhắn mới nhất của cửa hàng, hoặc hỏi nhân viên để lấy đường dẫn khác.</p>`,
        ),
        404,
      );
    const tl = await docThietLap(db);
    const ds = await db.q<DongDiem>(
      `select to_char(thoi_gian at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY') as ngay, diem, dung, chung_tu_id is not null as tu_phieu from so_diem where doi_tac_id = $1 order by stt desc limit 10`,
      [k.id],
    );
    const bang = ds.length
      ? html`<section><table><caption>Gần đây</caption><thead><tr><th>Ngày</th><th>Việc</th><th>Điểm</th></tr></thead><tbody>${ds.map((d) => html`<tr><td>${d.ngay}</td><td>${viec(d)}</td><td>${d.diem > 0 ? '+' : ''}${so(d.diem)}</td></tr>`)}</tbody></table></section>`
      : '';
    return c.html(
      vo(
        `Điểm tại ${tl.ten_cua_hang}`,
        html`<h1>${tl.ten_cua_hang}</h1><section><p>${tenGon(k.ten)} đang có</p><p class="so">${so(k.diem)} điểm</p>${tl.diem_gia > 0 ? html`<p>Mỗi điểm trả được ${so(tl.diem_gia)} đ khi mua hàng.</p>` : ''}</section>${bang}`,
      ),
    );
  });
}
