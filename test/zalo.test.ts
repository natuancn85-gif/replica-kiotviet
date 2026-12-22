// Nhắn Zalo cảm ơn khách và trang khách tự xem điểm. Mọi cuộc gọi đi tới Zalo giả ở đây, không có gì ra khỏi máy.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { tenGon } from '../server/trang-diem.ts';
import { duLieuMau, giuKetNoi, NOI_DUNG_MAU, nhanKhach, sdtZalo, trongGioNhan } from '../server/zalo.ts';
import { doiMaVao, type GoiMang, guiTin, LoiZalo, zaloGia } from '../server/zalo-goi.ts';
import { biMat, CAU_HINH, dung, HUY, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm, tuMay } from './giup.ts';

const TRUA = new Date('2026-12-22T05:00:00Z');
const NOI = { ma_ung_dung: '123456789', khoa_ung_dung: 'KhoaBiMatCuaBaiThu', ma_lam_moi: 'LamMoiBaiThu0' };
biMat(NOI.khoa_ung_dung, NOI.ma_lam_moi, 'VaoBaiThu', 'LamMoiBaiThu');

interface Goi {
  phone: string;
  template_id: string;
  template_data: Record<string, string>;
  tracking_id: string;
  mode?: string;
}
/** Zalo giả có thể ra lệnh cho hỏng: trả mã lỗi, đứt mạng, treo. */
const z = {
  tin: [] as Goi[],
  doiMa: [] as { khoa: string | null; lamMoi: string | null }[],
  hong: null as null | ((lan: number) => Response | Error),
  hongDoiMa: null as null | (() => Response | Error),
  vaoDung: '',
  mau: {} as Record<string, unknown>,
};
const THAM_SO = ['ten_khach', 'ma_don', 'ngay_mua', 'tong_tien', 'diem_cong', 'diem_hien_co', 'ma_xem_diem'];
const MAU = {
  templateName: 'Cảm ơn',
  status: 'ENABLE',
  price_sdt: '300',
  listParams: THAM_SO.map((name) => ({ name, require: true, type: 'STRING', maxLength: name === 'ten_khach' ? 30 : 200 })),
};
const nem = (x: Response | Error) => {
  if (x instanceof Error) throw x;
  return x;
};
const mang: GoiMang = async (url, o) => {
  const h = new Headers(o?.headers);
  if (url.startsWith('https://oauth.zaloapp.com/')) {
    const b = new URLSearchParams(String(o?.body));
    z.doiMa.push({ khoa: h.get('secret_key'), lamMoi: b.get('refresh_token') });
    if (z.hongDoiMa) return nem(z.hongDoiMa());
    z.vaoDung = `VaoBaiThu${z.doiMa.length}`;
    return Response.json({ access_token: z.vaoDung, refresh_token: `LamMoiBaiThu${z.doiMa.length}`, expires_in: '90000' });
  }
  if (h.get('access_token') !== z.vaoDung) return Response.json({ error: -124, message: 'Access token invalid' });
  if (url.includes('/template/info/')) return Response.json({ error: 0, data: z.mau });
  z.tin.push(JSON.parse(String(o?.body)));
  if (z.hong) return nem(z.hong(z.tin.length));
  return Response.json({ error: 0, message: 'Success', data: { msg_id: `m${z.tin.length}`, sent_time: '1' } });
};
const loiZalo = (ma: number) => () => Response.json({ error: ma, message: 'x' });
const mangDut = (code?: string) => () => Object.assign(new TypeError('fetch failed'), { cause: { code } });

let m: May;
let chu: Nguoi;
let thuNgan: Nguoi;
let hang: { dv: string };
let soKhach = 0;
const ch = CAU_HINH;
const chay = (luc = TRUA) => nhanKhach(m.db, ch, mang, luc);
const khachMoi = async (ten = 'Nguyễn Thị Lan', dongY: boolean | null = true, sdt?: string) => {
  const so = sdt ?? `0912${String(++soKhach).padStart(6, '0')}`;
  const { id } = await chu.post('/api/doi-tac', { loai: 'khach', ten, sdt: so });
  if (dongY !== null) await thuNgan.put(`/api/zalo/khach/${id}/dong-y`, { dong_y: dongY });
  return id as string;
};
const donBan = (khach: string | null, tien = 100_000, o: object = {}) => ({
  khoa_lap: khoa(),
  khach_id: khach,
  dong: [{ don_vi_id: hang.dv, so_luong: 1, don_gia: tien }],
  thanh_toan: tm(tien),
  ...o,
});
const ban = (khach: string | null, tien = 100_000, o: object = {}) => chu.post('/api/ban-hang', donBan(khach, tien, o));
/** Cho hóa đơn lùi về trước vài phút, vì app đợi 2 phút rồi mới nhắn. */
const lui = (phut = 5) =>
  luiNgay(m.db, `update chung_tu set thoi_gian = thoi_gian - make_interval(mins => $1), tao_luc = tao_luc - make_interval(mins => $1)`, [phut]);
const tin = async (ma: string) => (await m.db.q<any>('select * from tin_zalo where so_goc = $1', [ma.split('.')[0]]))[0];
/** Dòng kết nối lúc mới cài và lúc vừa nối xong, để mỗi bài bắt đầu như nhau dù chạy theo thứ tự nào. */
let moiCai: Record<string, unknown>;
let daNoi: Record<string, unknown>;
let vaoDau: string;
const datKetNoi = async (k: Record<string, unknown>) => {
  await m.db.q('delete from zalo_ket_noi');
  await m.db.q('insert into zalo_ket_noi select * from jsonb_populate_record(null::zalo_ket_noi, $1::jsonb)', [JSON.stringify(k)]);
  z.vaoDung = vaoDau;
};
const docDong = async () => (await m.db.q<any>('select to_jsonb(k) as k from zalo_ket_noi k'))[0].k;
const batLai = () => m.db.q(`update zalo_ket_noi set bat = true, bat_tu = now() - interval '10 days', loi = '', nghi_den = null, moi_ngay = 5000`);

beforeAll(async () => {
  m = await dung({}, mang);
  chu = await m.vao('chu');
  thuNgan = await m.vao('thungan');
  hang = await taoHang(chu, 'Bút', { gia_ban: 100_000, ton_dau: 10_000 });
  await chu.put('/api/thiet-lap', { ten_cua_hang: 'Tiệm Thử', diem_muc: 10_000, diem_gia: 1000 });
  z.mau = MAU;
  moiCai = await docDong();
  await chu.put('/api/zalo/ket-noi', NOI);
  await chu.put('/api/zalo/mau-tin', { mau_tin: '555' });
  daNoi = await docDong();
  vaoDau = z.vaoDung;
});
beforeEach(async () => {
  z.tin = [];
  z.hong = null;
  z.hongDoiMa = null;
  z.mau = MAU;
  await m.db.q('delete from tin_zalo');
  await datKetNoi(daNoi);
  // Hóa đơn của bài trước không được lẫn vào bài sau.
  await luiNgay(m.db, `update chung_tu set thoi_gian = thoi_gian - interval '3 days', tao_luc = tao_luc - interval '3 days'`, []);
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});

describe('nối với Zalo', () => {
  it('mặc định tắt; chưa nối thì không bật được, chưa có mẫu tin cũng không', async () => {
    await datKetNoi(moiCai);
    expect(await chu.get('/api/zalo')).toMatchObject({ bat: false, da_noi: false, mau_tin: '' });
    const k = await khachMoi();
    await ban(k);
    await lui();
    expect(await chay()).toBe(0);
    expect(await m.db.q('select 1 from tin_zalo')).toEqual([]);
    expect((await chu.thu('PUT', '/api/zalo/bat', { bat: true, moi_ngay: 10 })).body.loi).toBe('Chưa nối với Zalo');
    expect((await chu.thu('PUT', '/api/zalo/mau-tin', { mau_tin: '1' })).body.loi).toBe('Chưa nối với Zalo');
  });
  it('khóa sai thì báo ngay và không lưu gì; khóa đúng thì cất mã hóa, không đường nào trả lại', async () => {
    await datKetNoi(moiCai);
    z.hongDoiMa = () => Response.json({ error: -14014, error_name: 'Invalid refresh token' });
    const sai = await chu.thu('PUT', '/api/zalo/ket-noi', NOI);
    expect(sai.status).toBe(409);
    expect(sai.body.loi).toContain('Zalo không nhận khóa kết nối');
    expect((await chu.get('/api/zalo')).da_noi).toBe(false);
    z.hongDoiMa = null;
    await chu.put('/api/zalo/ket-noi', NOI);
    expect(z.doiMa.at(-1)).toEqual({ khoa: NOI.khoa_ung_dung, lamMoi: NOI.ma_lam_moi });
    expect((await chu.thu('PUT', '/api/zalo/bat', { bat: true, moi_ngay: 10 })).body.loi).toBe('Chưa chọn mẫu tin');
    await chu.put('/api/zalo/mau-tin', { mau_tin: '555' });
    const moi = JSON.stringify([await chu.get('/api/zalo'), await chu.get('/api/nhat-ky?co=100'), await m.db.q('select * from zalo_ket_noi')]);
    for (const bi of [NOI.khoa_ung_dung, NOI.ma_lam_moi, 'VaoBaiThu', 'LamMoiBaiThu']) expect(moi).not.toContain(bi);
  });
  it('mẫu chưa duyệt, hoặc đòi tên lạ thì không nhận', async () => {
    z.mau = { ...MAU, status: 'PENDING_REVIEW' };
    expect((await chu.thu('PUT', '/api/zalo/mau-tin', { mau_tin: '9' })).body.loi).toContain('chờ Zalo duyệt');
    z.mau = { ...MAU, status: 'REJECT' };
    expect((await chu.thu('PUT', '/api/zalo/mau-tin', { mau_tin: '9' })).body.loi).toContain('bị từ chối');
    z.mau = { ...MAU, listParams: [...MAU.listParams, { name: 'dia_chi', require: true, type: 'STRING', maxLength: 50 }] };
    expect((await chu.thu('PUT', '/api/zalo/mau-tin', { mau_tin: '9' })).body.loi).toContain('dia_chi');
    // Zalo cho 30 chữ khi tham số nằm trong phần chữ, 200 khi nằm trong đường dẫn của nút. Mã xem điểm dài 32.
    const dai = (n: number, require = true) => ({
      ...MAU,
      listParams: MAU.listParams.map((p) => (p.name === 'ma_xem_diem' ? { ...p, require, maxLength: n } : p)),
    });
    for (const mau of [dai(30), dai(31), dai(30, false)]) {
      z.mau = mau;
      const r = await chu.thu('PUT', '/api/zalo/mau-tin', { mau_tin: '9' });
      expect(r.status).toBe(409);
      expect(r.body.loi).toContain('đường dẫn của nút');
    }
    expect((await chu.get('/api/zalo')).mau_tin).toBe('555');
    z.mau = dai(32);
    await chu.put('/api/zalo/mau-tin', { mau_tin: '556' });
    z.mau = { ...MAU, listParams: MAU.listParams.filter((p) => p.name !== 'ma_xem_diem') };
    await chu.put('/api/zalo/mau-tin', { mau_tin: '557' });
    z.mau = MAU;
    await chu.put('/api/zalo/mau-tin', { mau_tin: '555' });
  });
  it('gửi thử chỉ dùng nội dung ví dụ, ở chế độ thử của Zalo', async () => {
    expect((await chu.thu('POST', '/api/zalo/gui-thu', { sdt: '0281234567' })).status).toBe(400);
    await chu.post('/api/zalo/gui-thu', { sdt: '0912 345 678' });
    expect(z.tin).toHaveLength(1);
    expect(z.tin[0]).toMatchObject({ mode: 'development', phone: '84912345678', template_data: { ten_khach: 'Nguyễn Văn An' } });
    z.hong = loiZalo(-115);
    expect((await chu.thu('POST', '/api/zalo/gui-thu', { sdt: '0912345678' })).body.loi).toContain('hết tiền');
  });
  it('người không phải chủ bị chặn ở mọi việc thiết lập', async () => {
    const quanLy = await m.vao('quanly');
    for (const n of [quanLy, thuNgan])
      for (const [cach, u, b] of [
        ['GET', '/api/zalo'],
        ['GET', '/api/zalo/tin'],
        ['PUT', '/api/zalo/ket-noi', NOI],
        ['DELETE', '/api/zalo/ket-noi'],
        ['PUT', '/api/zalo/mau-tin', { mau_tin: '1' }],
        ['PUT', '/api/zalo/bat', { bat: true, moi_ngay: 1 }],
        ['POST', '/api/zalo/gui-thu', { sdt: '0912345678' }],
      ] as const)
        expect((await n.thu(cach, u, b)).status, `${cach} ${u}`).toBe(403);
    expect(await chu.get('/api/zalo')).toMatchObject({ bat: false, da_noi: true, mau_tin: '555' });
  });
  it('bật thì chỉ nhắn hóa đơn từ lúc bật, không nhắn lại hóa đơn cũ', async () => {
    const k = await khachMoi();
    const cu = await ban(k);
    await lui();
    await chu.put('/api/zalo/bat', { bat: true, moi_ngay: 5000 });
    expect(await chay()).toBe(0);
    expect(await tin(cu.ma)).toBeUndefined();
    // Sửa hóa đơn cũ sau khi bật: bản sửa mang giờ mới nhưng vẫn là lần mua cũ.
    const sua = await chu.post('/api/ban-hang', donBan(k, 120_000, { thay_cho_id: cu.id }));
    expect(sua.ma).toBe(`${cu.ma}.01`);
    await luiNgay(m.db, `update chung_tu set thoi_gian = now() - interval '3 minutes' where id = $1`, [sua.id]);
    await m.db.q(`update zalo_ket_noi set bat_tu = now() - interval '4 minutes'`);
    expect(await chay()).toBe(0);
  });
});

describe('Z1 bán hàng không phụ thuộc Zalo', () => {
  it('Zalo treo, đứt mạng, từ chối: hóa đơn vẫn xong ngay, tiền và kho đúng', async () => {
    await batLai();
    const k = await khachMoi();
    let tha = () => {};
    const treo = new Promise<Response>((r) => {
      tha = () => r(Response.json({ error: 0, data: { msg_id: 'x' } }));
    });
    const dau = await ban(k);
    await lui();
    const nen = nhanKhach(m.db, ch, (u, o) => (u.includes('/message/template') ? treo : mang(u, o)), TRUA);
    await expect.poll(async () => (await tin(dau.ma))?.trang_thai).toBe('dang_gui');
    const [a] = await m.db.q<any>('select so_luong from ton_kho limit 1');
    const luc = performance.now();
    const h = await ban(k, 250_000);
    expect(performance.now() - luc).toBeLessThan(3000);
    expect(h.ma).toMatch(/^HD/);
    const [b] = await m.db.q<any>('select so_luong from ton_kho limit 1');
    expect(Number(a.so_luong) - Number(b.so_luong)).toBe(1);
    tha();
    expect(await nen).toBe(1);
  });
});

describe('Z2 mỗi lần mua chỉ một tin', () => {
  it('bấm Thanh toán nhiều lần, chạy nền nhiều lần, sửa hóa đơn: khách nhận đúng một tin', async () => {
    await batLai();
    const k = await khachMoi();
    const don = donBan(k);
    const ds = await Promise.all([1, 2, 3].map(() => thuNgan.thu('POST', '/api/ban-hang', don)));
    const ma = ds.find((x) => x.status === 200)!.body.ma as string;
    await lui();
    await chay();
    await chay();
    expect(z.tin).toHaveLength(1);
    const [hd] = await m.db.q<any>('select id from chung_tu where ma = $1', [ma]);
    await chu.post('/api/ban-hang', donBan(k, 200_000, { thay_cho_id: hd.id }));
    await lui();
    await chay();
    expect(z.tin).toHaveLength(1);
  });
  it('hai máy chủ cùng chạy một lúc cũng không gửi trùng', async () => {
    await batLai();
    const k = await khachMoi();
    for (let i = 0; i < 6; i++) await ban(k);
    await lui();
    const kia = (await import(/* @vite-ignore */ `${'../server/zalo.ts'}?hai`)) as typeof import('../server/zalo.ts');
    expect(kia.nhanKhach).not.toBe(nhanKhach);
    await Promise.all([chay(), kia.nhanKhach(m.db, ch, mang, TRUA)]);
    expect(z.tin).toHaveLength(6);
    expect(new Set(z.tin.map((t) => t.template_data.ma_don)).size).toBe(6);
  });
  it('Zalo không trả lời kịp hoặc máy chủ tắt giữa lúc gửi: không rõ đã tới chưa thì không tự gửi lại', async () => {
    await batLai();
    const k = await khachMoi();
    const a = await ban(k);
    await lui();
    z.hong = mangDut('UND_ERR_SOCKET');
    await chay();
    expect((await tin(a.ma)).trang_thai).toBe('khong_ro');
    z.hong = null;
    const b = await ban(k);
    await lui();
    await m.db.q(
      `insert into tin_zalo (so_goc, chung_tu_id, doi_tac_id, trang_thai, gui_luc, lan) values ($1, $2, $3, 'dang_gui', now() - interval '10 minutes', 1)`,
      [b.ma, b.id, k],
    );
    await chay();
    expect((await tin(b.ma)).trang_thai).toBe('khong_ro');
    expect(z.tin).toHaveLength(1);
  });
  it('chưa nối được tới Zalo thì tin chưa đi, đợi rồi gửi lại đúng một lần', async () => {
    await batLai();
    const h = await ban(await khachMoi());
    await lui();
    z.hong = mangDut('ENOTFOUND');
    expect(await chay()).toBe(0);
    expect(await tin(h.ma)).toMatchObject({ trang_thai: 'cho', lan: 1 });
    z.hong = null;
    expect(await chay()).toBe(0);
    await m.db.q('update tin_zalo set thu_lai_luc = now()');
    expect(await chay()).toBe(1);
    expect(await tin(h.ma)).toMatchObject({ trang_thai: 'da_gui', ma_tin: 'm2' });
  });
});

describe('Z3 tiền và điểm trong tin bằng đúng trong app', () => {
  const diem = async (k: string) => (await m.db.q<any>('select diem from doi_tac where id = $1', [k]))[0].diem as number;
  it('mua thường, rồi mua có trả lại một phần trước khi nhắn', async () => {
    await batLai();
    const k = await khachMoi();
    const h = await ban(k, 150_000);
    await lui();
    await chay();
    expect(z.tin[0]!.template_data).toMatchObject({
      ten_khach: 'Nguyễn Thị Lan',
      ma_don: h.ma,
      tong_tien: '150.000 đ',
      diem_cong: '15',
      diem_hien_co: '15',
    });
    const h2 = await chu.post('/api/ban-hang', {
      ...donBan(k),
      dong: [{ don_vi_id: hang.dv, so_luong: 3, don_gia: 100_000 }],
      thanh_toan: tm(300_000),
    });
    const dong = (await chu.get(`/api/chung-tu/${h2.id}`)).dong[0].id;
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: h2.id, dong: [{ dong_goc_id: dong, so_luong: 1 }] });
    await lui();
    await chay();
    expect(z.tin[1]!.template_data).toMatchObject({ ma_don: h2.ma, tong_tien: '200.000 đ', diem_cong: '20', diem_hien_co: String(await diem(k)) });
    expect(await diem(k)).toBe(35);
  });
  it('sửa trong lúc chờ thì nhắn theo bản sửa; hủy hoặc trả hết hàng thì không nhắn', async () => {
    await batLai();
    const k = await khachMoi();
    const a = await ban(k);
    const a1 = await chu.post('/api/ban-hang', donBan(k, 180_000, { thay_cho_id: a.id }));
    const b = await ban(k);
    await chu.post(`/api/chung-tu/${b.id}/huy`, HUY);
    const c = await ban(k);
    const dong = (await chu.get(`/api/chung-tu/${c.id}`)).dong[0].id;
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: c.id, dong: [{ dong_goc_id: dong, so_luong: 1 }] });
    await lui();
    await chay();
    expect(z.tin.map((t) => [t.template_data.ma_don, t.template_data.tong_tien])).toEqual([[a1.ma, '180.000 đ']]);
    expect(await tin(b.ma)).toBeUndefined();
    expect(await tin(c.ma)).toMatchObject({ trang_thai: 'bo', ghi_chu: 'Khách đã trả hết hàng' });
  });
  it('mới bán xong thì chưa nhắn ngay, để kịp sửa', async () => {
    await batLai();
    await ban(await khachMoi());
    expect(await chay()).toBe(0);
    expect(z.tin).toHaveLength(0);
  });
});

describe('Z4 chỉ nhắn đúng khách', () => {
  it('khách lẻ, không có số, số bàn, chưa hỏi, từ chối: không nhắn', async () => {
    await batLai();
    const ds = [
      null,
      await khachMoi('Không số', true, ''),
      await khachMoi('Số bàn', true, '02838123456'),
      await khachMoi('Chưa hỏi', null),
      await khachMoi('Từ chối', false),
    ];
    for (const k of ds) await ban(k);
    await lui();
    expect(await chay()).toBe(0);
    expect(z.tin).toHaveLength(0);
  });
  it('đang chờ mà khách đổi ý hoặc chủ tắt thì không nhắn nữa', async () => {
    await batLai();
    const k = await khachMoi();
    const h = await ban(k);
    await lui();
    // 23 giờ: chỉ xếp hàng, chưa nhắn.
    expect(await chay(new Date('2026-12-22T16:00:00Z'))).toBe(0);
    expect((await tin(h.ma)).trang_thai).toBe('cho');
    await thuNgan.put(`/api/zalo/khach/${k}/dong-y`, { dong_y: false });
    await chay();
    expect(await tin(h.ma)).toMatchObject({ trang_thai: 'bo', ghi_chu: 'Khách không còn đồng ý nhận tin' });
    const h2 = await ban(await khachMoi());
    await lui();
    await chay(new Date('2026-12-22T16:00:00Z'));
    await chu.put('/api/zalo/bat', { bat: false, moi_ngay: 5000 });
    await chay();
    expect((await tin(h2.ma)).trang_thai).toBe('cho');
    await chu.put('/api/zalo/bat', { bat: true, moi_ngay: 5000 });
    await chay();
    expect((await tin(h2.ma)).trang_thai).toBe('bo');
    expect(z.tin).toHaveLength(0);
  });
  it('đồng ý hôm nay không kéo theo tin cho lần mua trước đó', async () => {
    await batLai();
    const k = await khachMoi('Đồng ý sau', null);
    await ban(k);
    await lui(60);
    await thuNgan.put(`/api/zalo/khach/${k}/dong-y`, { dong_y: true });
    expect(await chay()).toBe(0);
    await ban(k);
    await lui();
    expect(await chay()).toBe(1);
  });
  it('đổi số điện thoại thì phải hỏi lại, số mới không bị nhắn', async () => {
    await batLai();
    const suaKhach = (id: string, sdt: string) => thuNgan.put(`/api/doi-tac/${id}`, { loai: 'khach', ten: 'Đổi số', sdt });
    const k = await khachMoi('Đổi số', true, '0912777001');
    // Cùng một số, chỉ viết khác kiểu, thì không phải hỏi lại.
    for (const sdt of ['0912 777 001', '+84912777001', '0912777001']) expect((await suaKhach(k, sdt)).hoi_lai_zalo).toBe(false);
    expect((await thuNgan.get(`/api/zalo/khach/${k}`)).dong_y).toBe(true);
    // Hóa đơn đang chờ nhắn lúc đổi số cũng không được gửi sang số mới.
    const h = await ban(k);
    await lui();
    await chay(new Date('2026-12-22T16:00:00Z'));
    expect((await tin(h.ma)).trang_thai).toBe('cho');
    expect((await suaKhach(k, '0912777002')).hoi_lai_zalo).toBe(true);
    expect(await thuNgan.get(`/api/zalo/khach/${k}`)).toMatchObject({ dong_y: null, dong_y_luc: null });
    await ban(k);
    await lui();
    await chay();
    expect((await tin(h.ma)).trang_thai).toBe('bo');
    expect(z.tin).toHaveLength(0);
    // Hỏi lại, khách đồng ý thì nhắn vào số mới.
    await thuNgan.put(`/api/zalo/khach/${k}/dong-y`, { dong_y: true });
    const h2 = await ban(k);
    await lui();
    await chay();
    expect((await tin(h2.ma)).trang_thai).toBe('da_gui');
    expect(new Set(z.tin.map((t) => t.phone))).toEqual(new Set(['84912777002']));
    // Khách đã từ chối thì đổi số vẫn là từ chối.
    await thuNgan.put(`/api/zalo/khach/${k}/dong-y`, { dong_y: false });
    expect((await suaKhach(k, '0912777003')).hoi_lai_zalo).toBe(false);
    expect((await thuNgan.get(`/api/zalo/khach/${k}`)).dong_y).toBe(false);
  });
  it('xóa dữ liệu cá nhân thì mất luôn đồng ý và đường dẫn xem điểm', async () => {
    const k = await khachMoi();
    const { duong_dan } = await chu.post(`/api/zalo/khach/${k}/duong-dan`);
    expect((await m.app.request(duong_dan)).status).toBe(200);
    await chu.post(`/api/doi-tac/${k}/xoa-du-lieu`);
    expect((await m.app.request(duong_dan)).status).toBe(404);
    expect(await m.db.q('select 1 from zalo_khach where doi_tac_id = $1', [k])).toEqual([]);
  });
  it('khách của chi nhánh khác, nhà cung cấp: không xem, không ghi được', async () => {
    await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'chu' on conflict do nothing`, [m.b]);
    const kia = await m.vao('chu', m.b);
    const k = await khachMoi();
    const { id: ncc } = await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Nguồn' });
    for (const [n, id] of [
      [kia, k],
      [chu, ncc],
    ] as const) {
      expect((await n.thu('GET', `/api/zalo/khach/${id}`)).status).toBe(404);
      expect((await n.thu('PUT', `/api/zalo/khach/${id}/dong-y`, { dong_y: true })).status).toBe(404);
      expect((await n.thu('POST', `/api/zalo/khach/${id}/duong-dan`, {})).status).toBe(404);
    }
  });
});

describe('Z5 trang khách tự xem điểm', () => {
  const xem = async (u: string, ip = '9.9.9.1') => {
    const r = await m.app.request(u, {}, tuMay(ip));
    return { ma: r.status, chu: await r.text(), dau: r.headers };
  };
  it('hiện đúng điểm; không lộ số điện thoại, công nợ, tên đầy đủ, số hóa đơn', async () => {
    const k = await khachMoi('Trần Văn Bảy', true, '0987654777');
    const [d] = await m.db.q<any>('select ma, sdt from doi_tac where id = $1', [k]);
    const h = await ban(k, 1_234_000, { thanh_toan: tm(1_000_000) });
    const { duong_dan } = await thuNgan.post(`/api/zalo/khach/${k}/duong-dan`);
    const x = await xem(duong_dan);
    expect(x.ma).toBe(200);
    expect(x.chu).toContain('123 điểm');
    expect(x.chu).toContain('T. V. Bảy');
    expect(x.chu).toContain('Tiệm Thử');
    for (const bi of [d.sdt, d.sdt.slice(-3), d.ma, h.ma, 'Trần', '234', '1.000.000', 'nợ']) expect(x.chu, bi).not.toContain(bi);
    expect(x.dau.get('cache-control')).toBe('no-store');
    expect(x.dau.get('referrer-policy')).toBe('same-origin');
    expect(x.dau.get('x-robots-tag')).toBe('noindex');
    expect((await xem('/diem/kieu.css')).dau.get('content-type')).toContain('text/css');
  });
  it('sửa mã, đoán bằng số điện thoại, mã khách: đều như nhau, không biết khách có hay không', async () => {
    const k = await khachMoi();
    const [d] = await m.db.q<any>('select ma, sdt from doi_tac where id = $1', [k]);
    const { duong_dan } = await chu.post(`/api/zalo/khach/${k}/duong-dan`);
    const ma = duong_dan.split('/').at(-1) as string;
    expect(ma).toMatch(/^[\w-]{32}$/);
    const chuDau = ma[0] === 'A' ? 'B' : 'A';
    const ds = await Promise.all(
      [d.sdt, d.ma, k, chuDau + ma.slice(1), 'x'.repeat(32), '%00', "' or 1=1 --"].map((x) => xem(`/diem/${encodeURIComponent(x)}`)),
    );
    expect(new Set(ds.map((x) => x.ma))).toEqual(new Set([404]));
    expect(new Set(ds.map((x) => x.chu)).size).toBe(1);
  });
  it('mỗi khách một mã, xin lại vẫn mã cũ; đổi mã thì đường dẫn cũ hết mở được', async () => {
    const [a, b] = [await khachMoi(), await khachMoi()];
    const lay = async (k: string, doi = false) => (await chu.post(`/api/zalo/khach/${k}/duong-dan`, { doi })).duong_dan as string;
    const ma = await lay(a);
    expect(await lay(b)).not.toBe(ma);
    expect(await lay(a)).toBe(ma);
    const moi = await lay(a, true);
    expect((await xem(ma)).ma).toBe(404);
    expect((await xem(moi)).ma).toBe(200);
    // Khách ngừng giao dịch thì không mở được nữa.
    await m.db.q('update doi_tac set hoat_dong = false where id = $1', [a]);
    expect((await xem(moi)).ma).toBe(404);
  });
  it('dò dồn dập từ một địa chỉ thì bị chặn, địa chỉ khác vẫn xem được', async () => {
    const k = await khachMoi();
    const { duong_dan } = await chu.post(`/api/zalo/khach/${k}/duong-dan`);
    let chan = 0;
    for (let i = 0; i < 40; i++) if ((await xem(`/diem/${String(i).padStart(32, 'z')}`, '9.9.9.9')).ma === 429) chan++;
    expect(chan).toBe(10);
    expect((await xem(duong_dan, '9.9.9.9')).ma).toBe(429);
    expect((await xem(duong_dan, '9.9.9.10')).ma).toBe(200);
  });
  it('mã trong tin nhắn mở ra đúng trang của khách đó', async () => {
    await batLai();
    const k = await khachMoi('Lê Thị Mai');
    await ban(k, 90_000);
    await lui();
    await chay();
    expect((await xem(`/diem/${z.tin[0]!.template_data.ma_xem_diem}`, '9.9.9.2')).chu).toContain('L. T. Mai');
  });
});

describe('Z7 tên có mã độc hoặc đường dẫn lạ', () => {
  it('trang xem điểm hiện nguyên chữ, không chạy; tin nhắn không còn đường dẫn', async () => {
    await batLai();
    const doc = '<img src=x onerror=alert(1)>';
    await chu.put('/api/thiet-lap', { ten_cua_hang: `Tiệm ${doc}` });
    const k = await khachMoi(`${doc} https://xau.example/a`);
    await ban(k);
    await lui();
    await chay();
    const ten = z.tin[0]!.template_data.ten_khach!;
    expect(ten).not.toMatch(/[<>:/]|\.\S/);
    expect(ten.length).toBeLessThanOrEqual(30);
    const { duong_dan } = await chu.post(`/api/zalo/khach/${k}/duong-dan`);
    const r = await m.app.request(duong_dan, {}, tuMay('9.9.9.3'));
    const chu2 = await r.text();
    expect(chu2).toContain('&lt;img');
    expect(chu2).not.toContain('<img');
    expect(r.headers.get('content-security-policy')).toContain("script-src 'self'");
    await chu.put('/api/thiet-lap', { ten_cua_hang: 'Tiệm Thử' });
  });
});

describe('Zalo từ chối', () => {
  it('lỗi chung (hết tiền): dừng, báo chủ một lần, có tiền lại thì gửi tiếp tin còn chờ', async () => {
    await batLai();
    const k = await khachMoi();
    const a = await ban(k);
    const b = await ban(k);
    await lui();
    z.hong = loiZalo(-115);
    const demBao = async () => (await m.db.q<any>(`select count(*)::int as n from su_kien where mo_ta like 'Chưa nhắn Zalo%'`))[0].n as number;
    const truoc = await demBao();
    await chay();
    expect(z.tin).toHaveLength(1);
    await chay();
    expect(z.tin).toHaveLength(1);
    await m.db.q(`update zalo_ket_noi set nghi_den = now()`);
    await m.db.q(`update tin_zalo set thu_lai_luc = now()`);
    await chay();
    expect(z.tin).toHaveLength(2);
    expect(await demBao()).toBe(truoc + 1);
    expect((await chu.get('/api/zalo')).loi).toContain('hết tiền');
    z.hong = null;
    await m.db.q(`update zalo_ket_noi set nghi_den = now()`);
    await m.db.q(`update tin_zalo set thu_lai_luc = now()`);
    expect(await chay()).toBe(2);
    expect([(await tin(a.ma)).trang_thai, (await tin(b.ma)).trang_thai]).toEqual(['da_gui', 'da_gui']);
    expect((await chu.get('/api/zalo')).loi).toBe('');
  });
  it('lỗi riêng một khách: bỏ tin đó, khách sau vẫn nhận', async () => {
    await batLai();
    const a = await ban(await khachMoi());
    const b = await ban(await khachMoi());
    await lui();
    z.hong = (lan) => (lan === 1 ? loiZalo(-118)() : Response.json({ error: 0, data: { msg_id: 'ok' } }));
    expect(await chay()).toBe(1);
    expect([(await tin(a.ma)).trang_thai, (await tin(b.ma)).trang_thai].sort()).toEqual(['da_gui', 'loi']);
  });
  it('lỗi tạm thì thử lại, quá 5 lần thì thôi', async () => {
    await batLai();
    const h = await ban(await khachMoi());
    await lui();
    z.hong = loiZalo(-32);
    for (let i = 0; i < 7; i++) {
      await chay();
      await m.db.q('update tin_zalo set thu_lai_luc = now()');
    }
    expect(z.tin).toHaveLength(5);
    expect((await tin(h.ma)).trang_thai).toBe('loi');
  });
  it('mã vào hết hạn thì đổi mã rồi gửi lại, khách nhận một tin', async () => {
    await batLai();
    await ban(await khachMoi());
    await lui();
    z.vaoDung = 'ma-khac';
    const truoc = z.doiMa.length;
    expect(await chay()).toBe(1);
    expect(z.doiMa).toHaveLength(truoc + 1);
    // Mã làm mới chỉ dùng một lần: lần sau phải dùng mã vừa nhận.
    await m.db.q(`update zalo_ket_noi set ma_vao_het = now()`);
    expect(await giuKetNoi(m.db, ch, mang)).toBe('còn nối');
    expect(z.doiMa.at(-1)!.lamMoi).toBe(`LamMoiBaiThu${truoc + 1}`);
  });
  it('Zalo không cho đổi mã: dừng, báo cần nối lại, không mất tin', async () => {
    await batLai();
    const h = await ban(await khachMoi());
    await lui();
    await m.db.q(`update zalo_ket_noi set ma_vao_het = now()`);
    z.hongDoiMa = () => Response.json({ error: -14014 });
    expect(await chay()).toBe(0);
    expect(await tin(h.ma)).toMatchObject({ trang_thai: 'cho', lan: 0 });
    expect((await chu.get('/api/zalo')).loi).toContain('nối lại');
    z.hongDoiMa = null;
  });
  it('đổi khóa mã hóa của máy chủ thì báo nối lại, không làm sập việc nền', async () => {
    await batLai();
    await ban(await khachMoi());
    await lui();
    expect(await nhanKhach(m.db, { ...ch, khoaMaHoa: Buffer.alloc(32, 'khoa-khac-hoan-toan') }, mang, TRUA)).toBe(0);
    expect((await chu.get('/api/zalo')).loi).toContain('nối lại');
  });
  it('đủ mức mỗi ngày thì thôi, không vượt', async () => {
    await batLai();
    await m.db.q('update zalo_ket_noi set moi_ngay = 2');
    for (let i = 0; i < 4; i++) await ban(await khachMoi());
    await lui();
    await chay();
    await chay();
    expect(z.tin).toHaveLength(2);
    expect((await m.db.q<any>(`select count(*)::int as n from tin_zalo where trang_thai = 'bo' and ghi_chu like 'Đã đủ 2 tin%'`))[0].n).toBe(2);
  });
  it('nằm chờ quá lâu thì thôi, không nhắn chuyện từ mấy hôm trước', async () => {
    await batLai();
    const h = await ban(await khachMoi());
    await lui();
    await chay(new Date('2026-12-22T16:00:00Z'));
    await lui(37 * 60);
    await chay();
    expect((await tin(h.ma)).trang_thai).toBe('bo');
    expect(z.tin).toHaveLength(0);
  });
  it('ngắt Zalo thì xóa khóa và thôi nhắn', async () => {
    await batLai();
    await chu.thu('DELETE', '/api/zalo/ket-noi');
    const [k] = await m.db.q<any>('select * from zalo_ket_noi');
    expect(k).toMatchObject({ bat: false, khoa_ung_dung: '', ma_lam_moi: '', ma_vao: '' });
    expect(await giuKetNoi(m.db, ch, mang)).toBe('chưa nối');
    await ban(await khachMoi());
    await lui();
    expect(await chay()).toBe(0);
  });
});

describe('luật nhỏ', () => {
  it('số điện thoại di động', () => {
    for (const s of ['0912345678', '84912345678', '+84912345678', '0912 345 678', '0912.345.678']) expect(sdtZalo(s)).toBe('84912345678');
    for (const s of ['', '0212345678', '091234567', '09123456789', '113', '+1912345678', '0912345678; 0911']) expect(sdtZalo(s)).toBeNull();
  });
  it('giờ nhắn từ 7 giờ đến 21 giờ 30 giờ Việt Nam', () => {
    const luc = (g: string) => trongGioNhan(new Date(`2026-12-22T${g}:00+07:00`));
    expect([luc('06:59'), luc('07:00'), luc('21:29'), luc('21:30'), luc('00:00')]).toEqual([false, true, true, false, false]);
  });
  it('tên rút gọn', () => {
    expect([tenGon('Nguyễn Thị Lan'), tenGon('Lan'), tenGon('  Đỗ   An '), tenGon('Khách đã xóa')]).toEqual([
      'N. T. Lan',
      'Lan',
      'Đ. An',
      'K. đ. xóa',
    ]);
  });
  it('tham số kiểu số gửi số trần, tên lạ không gửi', () => {
    const p = (ten: string, kieu: string) => ({ ten, kieu, batBuoc: true, toiDa: 20 });
    expect(duLieuMau([p('tong_tien', 'NUMBER'), p('diem_cong', 'STRING'), p('la', 'STRING')], NOI_DUNG_MAU)).toEqual({
      tong_tien: '150000',
      diem_cong: '15',
    });
  });
  it('Zalo trả lời lạ thì coi là không rõ, không coi là đã gửi', async () => {
    const t = { sdt: '84912345678', mau: '1', duLieu: {}, maTheoDoi: 'x' };
    const lyDo = (r: () => Response) => guiTin(async () => r(), 'v', t).then(() => 'gửi', (e: LoiZalo) => e.lyDo); // biome-ignore format: gọn
    expect(await lyDo(() => new Response('<html>', { status: 502 }))).toBe('khong_ro');
    expect(await lyDo(() => new Response('không phải JSON'))).toBe('khong_ro');
    expect(await lyDo(() => Response.json({ message: 'thiếu mã' }))).toBe('khach');
    await expect(doiMaVao(async () => Response.json({}), { ungDung: '1', khoa: 'k', lamMoi: 'l' })).rejects.toBeInstanceOf(LoiZalo);
    expect(await guiTin(zaloGia, 'v', t)).toBe('tin-gia');
  });
});
