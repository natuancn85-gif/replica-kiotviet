// Hai thẻ trình duyệt cùng làm việc bằng một phiên: mã vào hết hạn, thẻ này đổi mã thì lệnh thẻ kia đang gửi bị từ chối. Không được coi đó là hết phiên.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('../web/src/mat-mang.ts', () => ({
  nguoiLuu: async () => undefined,
  nho: async () => undefined,
  traLoiKhiMatMang: async () => undefined,
  xoaNho: async () => undefined,
}));

/** Máy chủ giả: chỉ một mã vào còn đúng, mỗi lần đổi thì mã cũ hỏng ngay. Cookie được gắn lúc gửi, còn máy chủ xét sau một lúc. */
let cookie = 'cu';
let dung = 'moi-0';
let soLanDoi = 0;
let conPhien = true;
let hetPhien = 0;
/** Lệnh thường bị từ chối bao nhiêu lần nữa vì thẻ khác vừa đổi mã đúng lúc đó. */
let xenVao = 0;
const cho = (ms: number) => new Promise((r) => setTimeout(r, ms));
const doiMa = () => {
  dung = `moi-${++soLanDoi}`;
  cookie = dung;
};
let gio = 1_000;

beforeEach(() => {
  [cookie, dung, soLanDoi, conPhien, hetPhien, xenVao] = ['cu', 'moi-0', 0, true, 0, 0];
  const kho = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kho.get(k) ?? null, setItem: (k: string, v: string) => kho.set(k, v) });
  vi.spyOn(Date, 'now').mockImplementation(() => ++gio);
  let hang = Promise.resolve<unknown>(undefined);
  vi.stubGlobal('navigator', {
    locks: {
      request: (_: string, f: () => Promise<unknown>) => {
        const r = hang.then(f);
        hang = r.catch(() => undefined);
        return r;
      },
    },
  });
  vi.stubGlobal('window', { dispatchEvent: (e: Event) => void (e.type === 'het-phien' && hetPhien++) });
  vi.stubGlobal('fetch', async (url: string) => {
    const gui = cookie;
    await cho(3);
    const kq = (ma: number, b: unknown) => new Response(JSON.stringify(b), { status: ma, headers: { 'content-type': 'application/json' } });
    if (url === '/api/lam-moi') {
      if (!conPhien) return kq(401, { loi: 'Phiên đã hết' });
      doiMa();
      return kq(200, { ok: true });
    }
    if (gui === dung && xenVao > 0) {
      xenVao--;
      doiMa();
      localStorage.setItem('sq.lam_moi', String(Date.now()));
      return kq(401, { loi: 'Bạn cần đăng nhập' });
    }
    return gui === dung ? kq(200, { ok: true }) : kq(401, { loi: 'Bạn cần đăng nhập' });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});
/** Mỗi thẻ có biến riêng trong bộ nhớ, nên nạp lại tệp là một thẻ mới. */
const moThe = async () => {
  vi.resetModules();
  return import('../web/src/api.ts');
};

test('Hai thẻ cùng gặp mã hết hạn: chỉ đổi một lần, không thẻ nào bị thoát', async () => {
  const [a, b] = [await moThe(), await moThe()];
  const kq = await Promise.allSettled([a.lay('/api/x'), a.lay('/api/y'), b.lay('/api/x'), b.lay('/api/y')]);
  expect(kq.map((x) => x.status)).toEqual(Array(4).fill('fulfilled'));
  expect(soLanDoi).toBe(1);
  expect(hetPhien).toBe(0);
});

test('Lệnh gửi lại trúng lúc thẻ khác đổi mã: gửi tiếp, không ra màn đăng nhập', async () => {
  const a = await moThe();
  xenVao = 2;
  await expect(a.lay('/api/x')).resolves.toEqual({ ok: true });
  expect(hetPhien).toBe(0);
});

test('Hết phiên thật thì vẫn ra màn đăng nhập, không gửi đi gửi lại', async () => {
  const a = await moThe();
  conPhien = false;
  await expect(a.lay('/api/x')).rejects.toThrow('Bạn cần đăng nhập');
  expect(hetPhien).toBe(1);
});
