// Danh mục ít đổi (quỹ, nhóm, bảng giá, mẫu in) nhớ lại nửa phút ở trình duyệt: không hỏi thừa, nhưng vừa ghi xong thì phải hỏi lại.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

/** Bản lưu trên máy, dùng khi mất mạng. */
let banLuu: Record<string, unknown> = {};
vi.mock('../web/src/mat-mang.ts', () => ({
  nguoiLuu: async () => undefined,
  nho: async () => undefined,
  traLoiKhiMatMang: async (_cn: string, _cach: string, url: string) => banLuu[url],
  xoaNho: async () => undefined,
}));

const QUY = '/api/tai-khoan-quy';
let gui: string[] = [];
let so = 0;
let hong: 'mang' | 'may' | '' = '';
/** Lệnh ghi đang chạy thì máy chủ giữ lại tới khi bài thử cho đi. */
let giu: Promise<void> | undefined;

beforeEach(() => {
  [banLuu, gui, so, hong, giu] = [{}, [], 0, '', undefined];
  vi.useFakeTimers({ toFake: ['performance', 'Date'] });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
  vi.stubGlobal('navigator', { onLine: false });
  vi.stubGlobal('window', { dispatchEvent: () => true });
  vi.stubGlobal('fetch', async (url: string, o: { method: string }) => {
    gui.push(`${o.method} ${url}`);
    if (hong === 'mang') throw new TypeError('Failed to fetch');
    if (o.method !== 'GET') await giu;
    // Số trả lời tăng dần, nên biết được đang cầm câu trả lời nào.
    const b = hong === 'may' ? { loi: 'Máy chủ bận' } : [{ id: ++so }];
    return new Response(JSON.stringify(b), { status: hong === 'may' ? 500 : 200, headers: { 'content-type': 'application/json' } });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});
const mo = () => import('../web/src/api.ts');
const soLan = (l: string) => gui.filter((x) => x === l).length;

test('Nhiều ô chọn cùng hỏi, rồi hỏi lại trong nửa phút: chỉ gửi một lệnh', async () => {
  const { layDanhMuc } = await mo();
  const [a, b] = await Promise.all([layDanhMuc(QUY), layDanhMuc(QUY)]);
  expect(a).toBe(b);
  vi.advanceTimersByTime(29_000);
  expect(await layDanhMuc(QUY)).toBe(a);
  expect(gui).toEqual([`GET ${QUY}`]);
  // Danh mục khác thì vẫn hỏi.
  await layDanhMuc('/api/bang-gia');
  expect(gui).toHaveLength(2);
});

test('Quá nửa phút thì hỏi lại, nên máy khác vừa sửa cũng thấy', async () => {
  const { layDanhMuc } = await mo();
  await layDanhMuc(QUY);
  vi.advanceTimersByTime(30_000);
  expect(await layDanhMuc(QUY)).toEqual([{ id: 2 }]);
});

test.each([
  ['thêm', 'gui', '/api/tai-khoan-quy', 'POST'],
  ['sửa', 'sua', '/api/nhom-hang/1', 'PUT'],
  ['xóa', 'bo', '/api/bang-gia/1', 'DELETE'],
  ['ghi phiếu', 'gui', '/api/nhap-hang', 'POST'],
] as const)('Vừa %s xong thì hỏi lại ngay', async (_ten, viec, url, cach) => {
  const web = await mo();
  await web.layDanhMuc(QUY);
  await web[viec](url, {});
  await web.layDanhMuc(QUY);
  expect(gui).toEqual([`GET ${QUY}`, `${cach} ${url}`, `GET ${QUY}`]);
});

test('Danh mục hỏi giữa lúc đang ghi có thể còn là bản cũ: ghi xong thì hỏi lại', async () => {
  const web = await mo();
  let di = () => {};
  giu = new Promise((r) => {
    di = r;
  });
  const ghi = web.gui('/api/nhom-hang', { ten: 'Mới' });
  await web.layDanhMuc(QUY);
  di();
  await ghi;
  await web.layDanhMuc(QUY);
  expect(soLan(`GET ${QUY}`)).toBe(2);
});

test('Ghi hỏng cũng hỏi lại, vì máy chủ có thể đã ghi rồi mới đứt', async () => {
  const web = await mo();
  await web.layDanhMuc(QUY);
  hong = 'may';
  await expect(web.gui('/api/nhom-hang', {})).rejects.toThrow('Máy chủ bận');
  hong = '';
  await web.layDanhMuc(QUY);
  expect(soLan(`GET ${QUY}`)).toBe(2);
});

test('Bán xong thì in ngay bằng danh mục đang nhớ; tra đơn vị, nạp hàng vào phiếu chỉ là đọc', async () => {
  const web = await mo();
  await web.layDanhMuc(QUY);
  for (const u of ['/api/ban-hang', '/api/hang-hoa/don-vi', '/api/phieu/hang']) await web.gui(u, {});
  await web.layDanhMuc(QUY);
  expect(soLan(`GET ${QUY}`)).toBe(1);
});

test('Hỏi hỏng, hay phải dùng bản lưu lúc mất mạng, thì không nhớ', async () => {
  const { layDanhMuc } = await mo();
  hong = 'may';
  await expect(layDanhMuc(QUY)).rejects.toThrow('Máy chủ bận');
  hong = 'mang';
  await expect(layDanhMuc(QUY)).rejects.toThrow('Không kết nối được máy chủ');
  banLuu = { [QUY]: [{ id: 'cu' }] };
  expect(await layDanhMuc(QUY)).toEqual([{ id: 'cu' }]);
  hong = '';
  expect(await layDanhMuc(QUY)).toEqual([{ id: 1 }]);
});
