// 4.5, 4.10, 6.5, 6.9, 6.10, 6.11: chạy máy chủ thật như một tiến trình riêng, xem nó sống, sẵn sàng, đo, báo và tắt.
import { type ChildProcess, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { taoApp } from '../server/app.ts';
import { docCauHinh } from '../server/cau-hinh.ts';
import { DoLuong } from '../server/chan.ts';
import type { Db } from '../server/db.ts';
import { datNoiGhi } from '../server/ghi-may.ts';
import { PHIEN_BAN } from '../server/phien-ban.ts';
import { tatEm } from '../server/tat-em.ts';
import { CAU_HINH, dung, khoa, type May, tm } from './giup.ts';

const CAU_HINH_THAT = {
  MOI_TRUONG: 'that',
  DATABASE_URL: 'postgres://so_quay:mat-khau-dai-cua-bai-thu@localhost/x',
  KHOA_MA_HOA: Buffer.from(Array.from({ length: 32 }, (_, i) => i)).toString('hex'),
};
const GOC = new URL('..', import.meta.url).pathname;
const cho = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('6.9 tắt êm', () => {
  it('nhận lệnh tắt: yêu cầu đang chạy được làm xong, yêu cầu mới bị từ chối, cơ sở dữ liệu đóng sau cùng', async () => {
    const thuTu: string[] = [];
    const may: Server = createServer(async (_q, r) => {
      thuTu.push('bắt đầu');
      await cho(400);
      thuTu.push('xong');
      r.end('đủ');
    });
    await new Promise<void>((r) => may.listen(0, r));
    const url = `http://127.0.0.1:${(may.address() as AddressInfo).port}`;
    const dang = fetch(url).then((r) => r.text());
    await cho(100);
    const tat = tatEm(may, { dong: async () => void thuTu.push('đóng CSDL') });
    await cho(50);
    await expect(fetch(url)).rejects.toThrow();
    expect(await dang).toBe('đủ');
    expect(await tat).toBe(0);
    expect(thuTu).toEqual(['bắt đầu', 'xong', 'đóng CSDL']);
  });
  it('yêu cầu treo quá hạn thì cắt, vẫn đóng cơ sở dữ liệu và báo mã lỗi', async () => {
    const may: Server = createServer(() => undefined);
    await new Promise<void>((r) => may.listen(0, r));
    const treo = fetch(`http://127.0.0.1:${(may.address() as AddressInfo).port}`).catch(() => 'đứt');
    await cho(100);
    let dong = false;
    expect(
      await tatEm(
        may,
        {
          dong: async () => {
            dong = true;
          },
        },
        300,
      ),
    ).toBe(1);
    expect(dong).toBe(true);
    expect(await treo).toBe('đứt');
  });
});

describe('máy chủ chạy như thật', () => {
  let goc: string;
  let may: Awaited<ReturnType<typeof bat>>;
  const bat = async () => {
    const cong = 20_000 + Math.floor(Math.random() * 20_000);
    const o = mkdtempSync(join(tmpdir(), 'so-quay-'));
    const p: ChildProcess = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
      cwd: GOC,
      env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(cong), THU_MUC_DU_LIEU: join(o, 'du-lieu') },
    });
    const r = { p, goc: `http://127.0.0.1:${cong}`, nhatKy: '', ma: new Promise<number | null>((x) => p.once('exit', x)) };
    for (const s of [p.stdout, p.stderr]) s?.on('data', (d) => (r.nhatKy += d));
    for (let i = 0; i < 300; i++) {
      if (await fetch(`${r.goc}/api/song`).then((x) => x.ok, () => false)) return r; // biome-ignore format: gọn
      await cho(200);
    }
    p.kill('SIGKILL');
    throw new Error(`Máy chủ không lên: ${r.nhatKy}`);
  };
  beforeAll(async () => {
    may = await bat();
    goc = may.goc;
  }, 90_000);
  afterAll(() => void may?.p.kill('SIGKILL'));

  it('6.6 6.10 còn sống và sẵn sàng là hai câu trả lời riêng; có số phiên bản', async () => {
    expect((await fetch(`${goc}/api/song`)).status).toBe(200);
    expect((await fetch(`${goc}/api/san-sang`)).status).toBe(200);
    expect(readFileSync(join(GOC, 'CHANGELOG.md'), 'utf8')).toContain(PHIEN_BAN);
  });
  it('4.10 mọi dòng nhật ký là JSON có giờ, mức, việc; mỗi yêu cầu một mã, trùng với mã trả cho trình duyệt', async () => {
    const r = await fetch(`${goc}/api/may-nay`);
    const x = r.headers.get('x-ma-yeu-cau');
    expect(x).toMatch(/^\w{8,}$/);
    await cho(100);
    const dong = may.nhatKy.split('\n').filter((d) => d.startsWith('{')).map((d) => JSON.parse(d)); // biome-ignore format: gọn
    expect(dong.length).toBeGreaterThan(1);
    for (const d of dong)
      expect(d).toMatchObject({ luc: expect.any(String), muc: expect.stringMatching(/^(tin|canh_bao|loi)$/), viec: expect.any(String) });
    expect(dong.find((d) => d.ma === x)).toMatchObject({ viec: 'yeu_cau', duong: 'GET /api/may-nay', trang_thai: 200 });
  });
  it('giữ đường nối rảnh lâu hơn cloudflared và cổng HTTPS, để lệnh ghi không rơi vào đường app vừa đóng', async () => {
    const giay = Number((await fetch(`${goc}/api/song`)).headers.get('keep-alive')?.match(/timeout=(\d+)/)?.[1]);
    expect(giay).toBeGreaterThan(120);
  });
  it('6.9 nhận SIGTERM thì tự tắt gọn trong 5 giây với mã 0', async () => {
    const m2 = await bat(); // Máy riêng, để bài khác vẫn còn máy mà gọi.
    m2.p.kill('SIGTERM');
    expect(await Promise.race([m2.ma, cho(5000).then(() => 'quá lâu')])).toBe(0);
    expect(m2.nhatKy).toContain('"viec":"da_tat","em":true');
    await expect(fetch(`${m2.goc}/api/song`)).rejects.toThrow();
  });
});

it('6.10 cập nhật bản mới: tệp của bản cũ báo 404 chứ không trả trang chính, trang chính luôn hỏi lại máy chủ', async () => {
  const dist = mkdtempSync(join(tmpdir(), 'vo-app-'));
  mkdirSync(join(dist, 'assets'));
  for (const [ten, chu] of [
    ['index.html', '<!doctype html><title>Vỏ app</title>'],
    ['sw.js', '//'],
    ['assets/moi-a1b2.js', 'export {}'],
  ] as const)
    writeFileSync(join(dist, ten), chu);
  const app = taoApp({ q: async () => [], tx: async () => undefined as never, dong: async () => undefined }, { cauHinh: CAU_HINH, dist });
  const xem = async (url: string) => {
    const r = await app.request(url);
    return [r.status, r.headers.get('cache-control'), (await r.text()).includes('Vỏ app')];
  };
  expect(await xem('/assets/moi-a1b2.js')).toEqual([200, 'public, max-age=31536000, immutable', false]);
  expect(await xem('/assets/cu-c3d4.js')).toEqual([404, 'no-store', false]);
  expect(await xem('/')).toEqual([200, 'no-cache', true]);
  expect(await xem('/hang-hoa')).toEqual([200, 'no-cache', true]);
  expect(await xem('/sw.js')).toEqual([200, 'no-cache', false]);
});

describe('6.10 sẵn sàng', () => {
  const hong: Db = {
    q: async () => Promise.reject(new Error('mất kết nối')),
    tx: async () => Promise.reject(new Error('mất kết nối')),
    dong: async () => undefined,
  };
  it('cơ sở dữ liệu chết: còn sống nhưng không sẵn sàng; đang tắt: không sẵn sàng', async () => {
    const app = taoApp(hong, { cauHinh: CAU_HINH });
    expect((await app.request('/api/song')).status).toBe(200);
    expect((await app.request('/api/san-sang')).status).toBe(503);
    const tat = taoApp({ ...hong, q: async () => [{ n: 1 }] } as Db, { cauHinh: CAU_HINH, dangTat: () => true });
    expect((await tat.request('/api/san-sang')).status).toBe(503);
  });
  it('4.2 4.10 lỗi lạ: người dùng nhận câu tiếng Việt kèm mã, chi tiết kỹ thuật chỉ nằm trong nhật ký dưới đúng mã đó', async () => {
    const ghi: string[] = [];
    datNoiGhi((d) => void ghi.push(d));
    const r = await taoApp(hong, { cauHinh: CAU_HINH }).request('/api/dang-nhap', {
      method: 'POST',
      headers: { 'x-ung-dung': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ ten_dang_nhap: 'a', mat_khau: 'mot-hai-ba-bon' }),
    });
    datNoiGhi(() => undefined);
    const chu = await r.text();
    const x = r.headers.get('x-ma-yeu-cau')!;
    expect(r.status).toBe(500);
    expect(chu).toContain(x);
    expect(chu).not.toContain('mất kết nối');
    expect(ghi.some((d) => d.includes(x) && d.includes('mất kết nối'))).toBe(true);
  });
});

describe('đo và báo', () => {
  let m: May;
  beforeAll(async () => {
    m = await dung();
  });
  afterAll(() => m.don());
  it('6.5 mỗi đường dẫn có số lần, tỉ lệ lỗi, thời gian; mã số trong địa chỉ được gộp; chỉ chủ xem được', async () => {
    const chu = await m.vao('chu');
    for (let i = 0; i < 3; i++) await chu.thu('GET', `/api/hang-hoa/${randomUUID()}/the-kho`);
    await chu.get('/api/toi');
    const r = await chu.get('/api/do-luong');
    const d = r.duong.find((x: { duong: string }) => x.duong === 'GET /api/toi');
    expect(d).toMatchObject({ lan: expect.any(Number), ti_le_loi: 0, trung_binh_ms: expect.any(Number), p95_ms: expect.any(Number) });
    expect(JSON.stringify(r.duong)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
    expect((await (await m.vao('thungan')).thu('GET', '/api/do-luong')).status).toBe(403);
  });
  it('màn bị lỗi gửi dồn: mỗi người chỉ ghi 30 dòng một phút, người khác vẫn ghi được', async () => {
    const ghi: string[] = [];
    datNoiGhi((d) => void ghi.push(d));
    const dem = () => ghi.filter((d) => d.includes('"viec":"loi_man"')).length;
    const than = { man: '/hang-hoa', loi: 'Bài thử', vet: '' };
    const [chu, thuNgan] = [await m.vao('chu'), await m.vao('thungan')];
    for (let i = 0; i < 40; i++) expect((await chu.thu('POST', '/api/loi-man', than)).status).toBe(200);
    expect(dem()).toBe(30);
    await thuNgan.thu('POST', '/api/loi-man', than);
    expect(dem()).toBe(31);
    datNoiGhi(() => undefined);
  });
  it('6.11 lỗi quá 5% hoặc chậm quá 2 giây thì báo; ít yêu cầu quá thì chưa kết luận; quá 5 phút thì quên', () => {
    const bao = (ds: [number, boolean][], sau = 0) => {
      const d = new DoLuong();
      for (const [ms, loi] of ds) d.ghi('GET /api/toi', ms, loi, 1_000_000);
      return d.canhBao(1_000_000 + sau);
    };
    const tot = Array.from({ length: 95 }, (): [number, boolean] => [50, false]);
    expect(bao(tot)).toEqual([]);
    expect(bao([...tot.slice(0, 95), ...Array.from({ length: 5 }, (): [number, boolean] => [50, true])])).toEqual([]);
    expect(bao([...tot.slice(0, 94), ...Array.from({ length: 6 }, (): [number, boolean] => [50, true])])[0]).toMatch(/Tỉ lệ lỗi.*6%/);
    expect(bao([...tot.slice(0, 90), ...Array.from({ length: 10 }, (): [number, boolean] => [3000, false])])[0]).toMatch(/Phản hồi chậm.*3000 ms/);
    expect(bao(Array.from({ length: 19 }, (): [number, boolean] => [9000, true]))).toEqual([]);
    expect(
      bao(
        Array.from({ length: 50 }, (): [number, boolean] => [9000, true]),
        300_001,
      ),
    ).toEqual([]);
  });
  it('4.5 6.1 máy thử và máy thật tách nhau: máy thật không nhận dữ liệu nhúng, máy thử báo rõ trên màn hình', async () => {
    expect(() => docCauHinh({ MOI_TRUONG: 'that' })).toThrow(/DATABASE_URL/);
    expect((await (await m.vao('chu')).get('/api/toi')).chay_thu).toBe(true);
    // Mật khẩu mẫu ai cũng biết: bản chạy thử chỉ mở trên chính máy đó.
    expect([docCauHinh({}).nghe, docCauHinh(CAU_HINH_THAT).nghe]).toEqual(['127.0.0.1', undefined]);
    // Mọi biến môi trường máy chủ đọc đều có trong .env.example, và ngược lại.
    const ma = readFileSync(join(GOC, 'server/cau-hinh.ts'), 'utf8');
    const doc = [...new Set([...ma.matchAll(/env\.([A-Z_]+)/g)].map((x) => x[1]))].sort();
    const mau = [...readFileSync(join(GOC, '.env.example'), 'utf8').matchAll(/^#? ?([A-Z][A-Z_]+)=/gm)].map((x) => x[1]!);
    expect(doc.filter((x) => !mau.includes(x!))).toEqual([]);
  });
  it('không đọc biến môi trường ở nơi nào khác ngoài cau-hinh.ts', async () => {
    const { readdirSync } = await import('node:fs');
    const tep = readdirSync(join(GOC, 'server'), { recursive: true }).map(String).filter((f) => f.endsWith('.ts') && f !== 'cau-hinh.ts'); // biome-ignore format: gọn
    expect(tep.filter((f) => /process\.env/.test(readFileSync(join(GOC, 'server', f), 'utf8')))).toEqual([]);
  });
  it('bán được ngay sau khi đo, số đo không giữ lại nội dung gửi lên', async () => {
    const chu = await m.vao('chu');
    await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [], thanh_toan: tm(1) });
    expect(JSON.stringify(await chu.get('/api/do-luong'))).not.toContain('khoa_lap');
  });
});
