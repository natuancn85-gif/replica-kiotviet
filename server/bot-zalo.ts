// Gửi tin cho chủ cửa hàng qua Zalo Bot (dịch vụ chính thức: https://docs.zaloplatforms.com/docs/BOT).
// Khóa bot nằm ngay trong địa chỉ gọi, nên không bao giờ ghi địa chỉ hay lỗi gốc của lệnh gọi vào nhật ký.
import type { Tx } from './db.ts';
import { ghiMay } from './ghi-may.ts';
import { Loi } from './loi.ts';
import { giaiMa, maHoa, maNgan } from './mat-khau.ts';

const GOC = 'https://bot-api.zaloplatforms.com';
let goc = GOC;
/** Chỉ dùng cho bài thử và bản chạy thử: gọi tới một máy chủ Zalo giả. */
export const datGocZalo = (g?: string) => {
  goc = g ?? GOC;
};

interface TraLoi {
  ok?: boolean;
  result?: unknown;
  error_code?: number;
}
export class LoiZalo extends Error {}

async function goi(khoaBot: string, ham: string, than: object, giay = 10): Promise<TraLoi> {
  let r: Response;
  try {
    r = await fetch(`${goc}/bot${khoaBot}/${ham}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(than),
      signal: AbortSignal.timeout(giay * 1000),
      redirect: 'error',
    });
  } catch {
    throw new LoiZalo('Không gọi được Zalo');
  }
  return ((await r.json().catch(() => null)) as TraLoi | null) ?? { ok: false, error_code: r.status };
}

interface Bot {
  khoa_bot: string;
  ten: string;
  ma_noi: string;
  noi_chat: string | null;
  gui_loi: string;
}
const docBot = async (t: Tx) => (await t.q<Bot>('select khoa_bot, ten, ma_noi, noi_chat, gui_loi from zalo_bot'))[0];
export const daNoiZalo = async (t: Tx) => !!(await docBot(t))?.noi_chat;
export async function tinhTrangZalo(t: Tx) {
  const b = await docBot(t);
  return { co: !!b, noi: !!b?.noi_chat, ten: b?.ten ?? '', ma_noi: b && !b.noi_chat ? b.ma_noi : '', loi: b?.gui_loi ?? '' };
}

/** Bước một: kiểm khóa bot với Zalo rồi cất lại, đã mã hóa. */
export async function luuKhoaBot(t: Tx, khoa: Buffer, khoaBot: string) {
  let r: TraLoi;
  try {
    r = await goi(khoaBot, 'getMe', {});
  } catch {
    throw new Loi(409, 'Máy chủ chưa gọi được Zalo. Hãy kiểm tra mạng rồi thử lại');
  }
  if (!r.ok) throw new Loi(400, 'Zalo không nhận mã này. Hãy chép lại cả dòng Bot Token mà Zalo Bot Manager đã nhắn');
  const ten = String((r.result as { account_name?: string; display_name?: string } | undefined)?.account_name ?? '').slice(0, 100);
  await t.q('delete from zalo_bot');
  await t.q('insert into zalo_bot (khoa_bot, ten, ma_noi) values ($1,$2,$3)', [maHoa(khoaBot, khoa), ten, `NOI${maNgan(6)}`]);
}

interface TinDen {
  message?: { text?: string; chat?: { id?: string; chat_type?: string } };
}
/** Bước hai: đọc các tin vừa gửi cho bot, tìm đúng chữ nối. Zalo trả mỗi lần một tin, nên đọc cho tới khi hết. */
export async function timChuNoi(t: Tx, khoa: Buffer) {
  const b = await docBot(t);
  if (!b) throw new Loi(409, 'Hãy dán mã Bot Token trước');
  const khoaBot = giaiMa(b.khoa_bot, khoa);
  const het = Date.now() + 15_000;
  for (let i = 0; i < 50 && Date.now() < het; i++) {
    const r = await goi(khoaBot, 'getUpdates', { timeout: 3 }, 8).catch(() => ({ ok: false }) as TraLoi);
    const ds = (Array.isArray(r.result) ? r.result : r.result ? [r.result] : []) as TinDen[];
    if (!r.ok || !ds.length) break;
    const tin = ds.find((x) => x.message?.chat?.chat_type === 'PRIVATE' && x.message.text?.toUpperCase().includes(b.ma_noi));
    const id = tin?.message?.chat?.id;
    if (!id) continue;
    await t.q(`update zalo_bot set noi_chat = $1, noi_luc = now(), gui_loi = ''`, [id]);
    return true;
  }
  return false;
}

/** Gửi một tin cho chủ cửa hàng. Zalo hỏng thì trả về false, không làm hỏng việc đang làm: mã vẫn hiện trong app của chủ. */
export async function nhanChu(t: Tx, khoa: Buffer, cau: string): Promise<boolean> {
  const b = await docBot(t);
  if (!b?.noi_chat) return false;
  let loi = '';
  try {
    const r = await goi(giaiMa(b.khoa_bot, khoa), 'sendMessage', { chat_id: b.noi_chat, text: cau });
    if (!r.ok) loi = `Zalo từ chối gửi tin, mã lỗi ${Number(r.error_code) || 0}`;
  } catch (e) {
    loi = e instanceof LoiZalo ? e.message : 'Không đọc được khóa bot đã lưu';
  }
  await t.q('update zalo_bot set gui_loi = $1, gui_luc = case when $1 = $2 then now() else gui_luc end', [loi, '']);
  if (loi) ghiMay('canh_bao', 'zalo', { loi });
  return !loi;
}
