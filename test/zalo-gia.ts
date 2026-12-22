// Máy chủ Zalo Bot giả, trả lời theo đúng mẫu trong tài liệu của Zalo. Dùng cho bài thử máy chủ và kịch bản trình duyệt.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export const KHOA_BOT = '123456789:khoa-bot-gia-cua-bai-thu';
export async function moZaloGia(cong = 0) {
  const da = { gui: [] as { chat_id: string; text: string }[], den: [] as object[], hong: false };
  const may = createServer((req, res) => {
    let than = '';
    req.on('data', (d) => {
      than += d;
    });
    req.on('end', () => {
      const tra = (o: object) => res.setHeader('content-type', 'application/json').end(JSON.stringify(o));
      const [, bot, ham] = (req.url ?? '').split('/');
      if (da.hong || bot !== `bot${KHOA_BOT}`) return tra({ ok: false, description: 'Unauthorized', error_code: 401 });
      const b = JSON.parse(than || '{}');
      if (ham === 'getMe') return tra({ ok: true, result: { id: '1', account_name: 'Bot Cửa Hàng', account_type: 'BASIC' } });
      if (ham === 'sendMessage') {
        da.gui.push(b);
        return tra({ ok: true, result: { message_id: 'x', date: 1 } });
      }
      if (ham === 'getUpdates') {
        const tin = da.den.shift();
        return tra(tin ? { ok: true, result: tin } : { ok: false, description: 'Request timeout', error_code: 408 });
      }
      tra({ ok: false, error_code: 404 });
    });
  });
  await new Promise<void>((r) => void may.listen(cong, '127.0.0.1', r));
  may.unref();
  return {
    da,
    goc: `http://127.0.0.1:${(may.address() as AddressInfo).port}`,
    nhan: (text: string, id = 'chu-1', chat_type = 'PRIVATE') =>
      void da.den.push({
        event_name: 'message.text.received',
        message: { message_id: 'm', from: { id, display_name: 'Chủ', is_bot: false }, chat: { id, chat_type }, text },
      }),
    dong: () => new Promise((r) => may.close(r)),
  };
}
