// Tiền chuyển khoản về: đọc tin ngân hàng, chống giả, chống trùng, tự khớp với phiếu thu, cảnh báo phiếu chưa thấy tiền (K1 đến K11).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { khopLai } from '../server/tien-ve.ts';
import { docTin, type LyDoBo, laHoanTien, maQuay, timMa } from '../shared/tien-ve.ts';
import { biMat, dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang } from './giup.ts';

describe('đọc tin nhắn ngân hàng', () => {
  it.each([
    ['SD TK 0123456789 +500,000VND luc 22-12-2026 10:20:30. SD 1,234,567VND. Ref MBVCB.123.Thanh toan SQ1A2B3C4D.CT tu 0999', 500_000, '0123456789', '2026-12-22T03:20:30.000Z', '1a2b3c4d', ''],
    ['TK 1903xxx789\nSo tien GD:+500,000\nSo du:1,234,567\nThanh toan HD000123 NGUYEN VAN A', 500_000, '789', null, '', 'HD000123'],
    ['TK 0xxx789 GD: +500,000VND 22/12/26 10:20 SD:1,234,567VND ND: Thanh toan HD000123-CHUYEN TIEN', 500_000, '789', '2026-12-22T03:20:00.000Z', '', 'HD000123'],
    ['TK123xxx456 tai BIDV +500,000VND vao 10:20 22/12/2026. Số dư:1,234,567VND. ND: nguyen van a chuyen khoan', 500_000, '456', '2026-12-22T03:20:00.000Z', '', ''],
    ['(TPBank): 22/12/26;10:20 TK: xxxx1234567 PS:+500.000VND SD: 1.234.567VND SD KHA DUNG: 1.234.567VND ND: Thanh toan HD000123', 500_000, '1234567', '2026-12-22T03:20:00.000Z', '', 'HD000123'],
    ['Agribank: 10h20p 22/12 TK 1500205123456: +500,000VND (Thanh toan HD000123). SD: 1,234,567VND.', 500_000, '1500205123456', null, '', 'HD000123'],
    ['TK 123456 ghi co 250.000d ND: HD000124', 250_000, '123456', null, '', 'HD000124'],
    ['TK 123456 +1.500.000,00 VND ND x', 1_500_000, '123456', null, '', ''],
    ['TK 123456 PS: +500,000 VND. So du kha dung: 1,234,567 VND. ND abc. Khong cung cap ma OTP, mat khau cho bat ky ai', 500_000, '123456', null, '', ''],
  ])('%s', (tin, soTien, duoi, luc, quay, phieu) => {
    const d = docTin(tin);
    expect(d).toMatchObject({ duoc: true, soTien, duoiTaiKhoan: duoi, luc });
    if (!d.duoc) return;
    expect(timMa(d.noiDung)).toEqual({ quay: quay ? [quay] : [], phieu: phieu ? [phieu] : [] });
    expect(d.noiDung, 'không giữ số dư').not.toMatch(/1.?234.?567|otp/i);
  }); // biome-ignore format: gọn
  it.each([
    ['Ma OTP cua quy khach la 123456. Giao dich chuyen +500,000 VND', 'otp'],
    ['123456 la ma xac thuc giao dich +500,000VND', 'otp'],
    ['Mã xác nhận: 998877 cho giao dịch nhận +500,000VND', 'otp'],
    ['SD TK 0123456789 -500,000VND luc 22-12-2026 10:20:30. SD 1,234,567VND', 'tien_ra'],
    ['TK 123456 ghi no 250.000d', 'tien_ra'],
    ['Giam gia 50% goi 0912345678 ngay', 'khong_hieu'],
    ['+84912345678 goi cho ban', 'khong_hieu'],
    ['GD +500.000.5000 x', 'khong_hieu'],
    ['TK 123456 +0,000 VND', 'khong_hieu'],
    ['', 'khong_hieu'],
  ])('bỏ: %s', (tin, lyDo) => expect(docTin(tin)).toEqual({ duoc: false, lyDo }));
  it.each<[string, number | LyDoBo]>([
    ['TK 0011223344 ghi co 10,000 VND luc 22/12/2026 10:20. ND: +5,000,000 VND SQ1A2B3C4D', 10_000],
    ['Tai khoan 0011223344 nhan duoc 10.000 VND. ND: + 5.000.000d SQ1A2B3C4D', 10_000],
    ['TK 0011223344 ghi co: +10,000 VND. Noi dung chuyen tien +5,000,000 VND', 10_000],
    ['TK 0011223344 +10,000VND ND: ghi co 5,000,000 VND', 10_000],
    ['TK 0011223344 tang 10,000 VND. So du 5,000,000 VND. ND giam 20,000 VND', 10_000],
    ['TK 0011223344 +50000 VND ND x', 50_000],
    ['VPB - 0011223344567: +50,000 VND ND x', 50_000],
    ['Techcombank 2026-12-22 10:20 1903xxx789 +50,000 VND ND x', 50_000],
    ['So du TK 0011223344: +9,000,000 VND. GD: +10,000 VND ND x', 10_000],
    ['So du tai khoan 0011223344: 9,000,000 VND. GD: +10,000 VND ND x', 10_000],
    ['So du TK VCB 0011223344 +10,000VND luc 22-12-2026 10:20. SD 9,000,000VND. Ref x', 10_000],
    ['TK 0011223344 bi tru 10,000 VND. ND: +5,000,000 VND SQ1A2B3C4D', 'tien_ra'],
    ['TK 0011223344 ghi no 10,000 VND ND +5,000,000 VND', 'tien_ra'],
    ['TK 0011223344 ghi no: +10,000 VND', 'tien_ra'],
    ['TK 0011223344 bi tru tien. So tien: +10,000 VND', 'tien_ra'],
    ['TK 0011223344 -10,000VND ND: ghi co 5,000,000 VND', 'tien_ra'],
    ['TK 0011223344 giam 10,000 VND. ND tang 20,000 VND', 'tien_ra'],
    ['TK 0011223344 vua chuyen 10,000 VND toi A. +5,000,000 VND', 'khong_hieu'],
    ['TK 0011223344 vua nhan 10,000 VND. ND: +5,000,000 VND', 'khong_hieu'],
    ['TK 0011223344 +10000 luc 10:20 chuyen +5,000,000VND', 'khong_hieu'],
    ['TK 0011223344 +10,000VND luc 10:20 chuyen +5,000,000VND', 'khong_hieu'],
    ['TK 1903xxx789 So tien GD:+500 x +5,000,000 VND', 'khong_hieu'],
    ['TK 0011223344 ghi co 500 luc 10:20 x +5,000,000 VND', 'khong_hieu'],
    ['TK 0011223344 PS:+5000000000 x +5,000,000 VND', 'khong_hieu'],
    ['TK 0011223344 ghi no 5000000000 x +5,000,000 VND', 'khong_hieu'],
    ['VPB 1911223344567: +50,000 VND ND x', 'khong_hieu'],
    ['Ghi co vao TK 500000 VND x +5,000,000 VND', 'khong_hieu'],
    ['Hien co +9,000,000 VND. GD +10,000 VND', 'khong_hieu'],
    ['TK 0011223344 +1,234.56 USD ND x', 'khong_hieu'],
    ['TK 0011223344(USD) +1,234 VND', 'khong_hieu'],
    ['TK 0011223344 +50.00 USD, quy doi +1,250,000 VND', 'khong_hieu'],
    ['TK 0011223344 +1,234.567 VND, sau do +5,000,000 VND', 'khong_hieu'],
  ])('chỉ tin số tiền ngân hàng viết: %s', (tin, muon) => {
    const d = docTin(tin);
    expect(d.duoc ? d.soTien : d.lyDo).toBe(muon);
  });
  it('khách gõ gì vào nội dung thì số tiền đọc ra cũng là số ngân hàng viết, hoặc không đọc', () => {
    const MAU: [string, boolean][] = [
      ['SD TK 0011223344 +10,000VND luc 22-12-2026 10:20:30. SD 1,234,567VND. Ref {}', true],
      ['TK 1903xxx789\nSo tien GD:+10,000\nSo du:1,234,567\n{}', true],
      ['ACB: TK 1234567(VND) + 10,000 luc 10:20 22/12/2026. So du 1,234,567. GD: {}', true],
      ['Agribank: 10h20p 22/12 TK 1500205123456: +10,000VND ({}). SD: 1,234,567VND.', true],
      ['TK 0011223344 ghi co 10,000 VND luc 10:20 22/12/2026 {}', true],
      ['TK 0011223344 vua nhan 10,000 VND {}', true],
      ['SD TK 0011223344 -10,000VND luc 22-12-2026 10:20:30. SD 1,234,567VND. Ref {}', false],
      ['TK 0011223344 bi tru 10,000 VND luc 10:20 22/12/2026 {}', false],
      ['TK 0011223344 da chuyen 10,000 VND {}', false],
      ...['10,000', '10000', '500', '+500', '+10000', '-500', '-10000', '1234567890'].flatMap((s): [string, boolean][] => [
        [`TK 1903xxx789\nSo tien GD:${s}\nSo du:1,234,567\n{}`, s === '+10,000'],
        [`TK 0011223344 ghi co ${s} luc 10:20 22/12/2026 {}`, s === '10,000'],
        [`TK 0011223344 ghi no ${s} {}`, false],
        [`Ngan hang 22/12 10h20 PS ${s} {}`, false],
      ]),
    ];
    const CHU = ['+5,000,000VND', '+ 5.000.000 d', 'ghi co', 'nhan duoc 7,000,000 VND', '-9,000,000VND', 'ND:', 'So du', 'SD TK 01234', 'TK 998877', 'USD', '5000000 VND', 'SQ1A2B3C4D', '|', '.', ':', 'giam', '10:20']; // biome-ignore format: gọn
    let hat = 7;
    const chon = (n: number) => {
      hat = (hat * 48271) % 2147483647;
      return hat % n;
    };
    const sai = new Set<string>();
    for (let i = 0; i < 60_000; i++) {
      const [mau, vao] = MAU[i % MAU.length]!;
      const nd = Array.from({ length: 1 + chon(5) }, () => CHU[chon(CHU.length)]).join(chon(2) ? ' ' : '');
      const d = docTin(mau.replace('{}', () => nd));
      if (d.duoc && !(vao && d.soTien === 10_000)) sai.add(mau.replace('{}', nd));
    }
    expect([...sai].slice(0, 5)).toEqual([]);
  });
  it('số tài khoản và nội dung lấy đúng chỗ khi khách gõ thêm số tài khoản khác', () => {
    expect(docTin('Ngan hang bao: +10,000VND. ND: TK 9988776655 SQ1A2B3C4D')).toMatchObject({
      duoiTaiKhoan: '',
      noiDung: 'TK 9988776655 SQ1A2B3C4D',
    });
  });
  it('mã ở quầy tìm được cả khi ngân hàng chèn dấu cách; mã lẫn trong số khác thì không nhận', () => {
    expect(timMa('thanh toan sq1a2b 3c4d')).toEqual({ quay: ['1a2b3c4d'], phieu: [] });
    expect(timMa('XHD000123 HD0001234567890 dh000005 DH000005')).toEqual({ quay: [], phieu: ['DH000005'] });
    expect(maQuay('1a2b3c4d-0000-4000-8000-000000000000')).toBe('SQ1A2B3C4D');
  });
  it('nhận ra tiền hoàn lại', () => {
    expect(['Hoan tien HD000001', 'Trả lại tiền thừa', 'REFUND'].every(laHoanTien)).toBe(true);
    expect(laHoanTien('Thanh toan HD000001 anh Hoan')).toBe(false);
  });
});

let m: May;
let chu: Nguoi;
let thuNgan: Nguoi;
let keToan: Nguoi;
let hang: { id: string; dv: string };
let tk: string;
let tk2: string;
let khoaDoc = '';
const DUOI = '0011223344';
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  thuNgan = await m.vao('thungan');
  keToan = await m.vao('ketoan');
  hang = await taoHang(chu, 'Hàng', { gia_ban: 100_000, ton_dau: 100_000 });
  tk = (await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'Chính', so_tai_khoan: DUOI })).id;
  tk2 = (await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'Phụ', so_tai_khoan: '9988776655' })).id;
  khoaDoc = (await chu.post('/api/tien-ve/cau-hinh/khoa')).khoa;
  biMat(khoaDoc);
});
const MO = { kenh: 'sms', nguoi_gui: ['Vietcombank'], khong_theo_doi: [] as string[], cho_phut: 15 };
beforeEach(() => chu.put('/api/tien-ve/cau-hinh', MO));
afterAll(async () => {
  await kiemSo(m.db);
  // Khớp không bao giờ vượt số tiền về và số tiền phiếu.
  expect(await m.db.q(`select 1 from khop_tien k join tien_ve v on v.id = k.tien_ve_id join phieu_quy p on p.id = k.phieu_id where k.go_luc is null and not p.da_huy group by v.id having sum(k.so_tien) > v.so_tien`)).toEqual([]); // biome-ignore format: gọn
  await m.don();
});

const ck = (so_tien: number, tai_khoan_id = tk) => [{ phuong_thuc: 'chuyen_khoan', so_tien, tai_khoan_id }];
const ban = async (tien = 100_000, o: object = {}, ai = chu) => {
  const khoa_lap = khoa();
  const r = await ai.post('/api/ban-hang', { khoa_lap, dong: [{ don_vi_id: hang.dv, so_luong: 1, don_gia: tien }], thanh_toan: ck(tien), ...o });
  return { id: r.id as string, ma: r.ma as string, khoa_lap, qr: maQuay(khoa_lap) };
};
let giay = 0;
/** Số dư khác nhau nên không tin nào giống tin nào, như tin thật. */
const tin = (tien: number, noiDung: string, duoi = DUOI, dau = '+') =>
  `SD TK ${duoi} ${dau}${tien.toLocaleString('en-US')}VND luc 22-12-2026 10:20:30. SD ${(10_000_000 + ++giay * 1000).toLocaleString('en-US')}VND. Ref ${noiDung}`;
const goi = async (body: unknown, dau: Record<string, string> = {}, k = khoaDoc) => {
  const r = await m.app.request('/api/tien-ve/nhan', {
    method: 'POST',
    headers: { 'x-ung-dung': '1', 'content-type': 'application/json', authorization: `Bearer ${k}`, ...dau },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: (await r.json()) as { ket_qua?: string; nguoi_gui?: string[]; loi?: string } };
};
const nhan = (noi_dung: string, nguoi_gui = 'VIETCOMBANK(smsft)') => goi({ tin: { nguoi_gui, noi_dung } });
const tienVe = async (loc = '') => (await chu.get(`/api/tien-ve?co=200${loc}`)).dong;
const cuoi = async (nd: string) => (await tienVe()).find((v: { noi_dung: string }) => v.noi_dung.includes(nd));
const phieu = async (id: string) => (await chu.get(`/api/chung-tu/${id}`)).quy.filter((q: { chieu: string }) => q.chieu === 'thu')[0];
const canhBao = async (loc = '', ai = chu) => (await ai.get(`/api/tien-ve/canh-bao?co=200${loc}`)).dong;
const so = async () => JSON.stringify([await m.db.q('select * from phieu_quy order by ma'), await m.db.q('select id, no from doi_tac order by id'), await m.db.q('select id, da_tra from chung_tu order by id')]); // biome-ignore format: gọn
/** Mở danh sách để xem lý do máy không tự khớp. */
const lyDo = async (nd: string) => (await cuoi(nd)).ly_do as string;

describe('nhận tin', () => {
  it('K1: sai khóa, gọi từ ngoài, kênh tắt, người gửi lạ, tin quá dài: không ghi gì', async () => {
    const h = await ban();
    const [truoc, sl] = [await so(), (await tienVe()).length];
    const that = { tin: { nguoi_gui: 'Vietcombank', noi_dung: tin(100_000, h.qr) } };
    expect((await goi(that, {}, `${khoaDoc}x`)).status).toBe(401);
    expect((await goi(that, {}, '')).status).toBe(401);
    expect((await goi(that, { authorization: khoaDoc })).status).toBe(401);
    for (const d of ['x-forwarded-for', 'cf-ray', 'cf-connecting-ip', 'forwarded']) expect((await goi(that, { [d]: '1.2.3.4' })).status).toBe(403);
    expect((await nhan(tin(100_000, h.qr), '0912345678')).body.ket_qua).toBe('bo_qua');
    expect((await nhan(tin(100_000, h.qr), 'Vietcombank2')).body.ket_qua).toBe('bo_qua');
    expect((await nhan('x'.repeat(1501))).status).toBe(400);
    await chu.put('/api/tien-ve/cau-hinh', { ...MO, kenh: 'tay' });
    expect((await goi(that)).status).toBe(401);
    expect([await so(), (await tienVe()).length]).toEqual([truoc, sl]);
    expect((await m.db.q(`select 1 from su_kien where loai = 'tien_ve_gia'`)).length).toBe(1);
  });
  it('tin OTP bị bỏ, không để lại chữ nào trong cơ sở dữ liệu', async () => {
    expect((await nhan('Ma OTP cua quy khach la 864209. Giao dich +100,000 VND')).body.ket_qua).toBe('bo_qua');
    for (const b of ['tien_ve', 'nhat_ky', 'su_kien', 'lenh_da_ghi'])
      expect(await m.db.q(`select 1 from ${b} x where x::text like '%864209%'`), b).toEqual([]);
  });
  it('K2: một tin gửi mười lần, lần lượt và cùng lúc, và dán tay thêm: ghi một lần', async () => {
    const h = await ban();
    const t = tin(100_000, h.qr);
    const kq = await Promise.all(Array.from({ length: 10 }, () => nhan(t)));
    expect(kq.map((k) => k.body.ket_qua).sort()).toEqual([...Array(9).fill('da_co'), 'da_ghi']);
    for (let i = 0; i < 5; i++) expect((await nhan(`  ${t.replaceAll(' ', '\n')} `)).body.ket_qua).toBe('da_co');
    expect((await chu.post('/api/tien-ve/dan', { tin: t })).ket_qua).toBe('da_co');
    expect((await tienVe()).filter((v: { noi_dung: string }) => v.noi_dung.includes(h.qr)).length).toBe(1);
    const pt = await phieu(h.id);
    expect(pt.da_ve).toBe(100_000);
    expect((await chu.get('/api/so-quy?quy=tat_ca&co=200')).dong.find((p: { id: string }) => p.id === pt.id).noi_dung_ck).toContain(h.qr);
  });
  it('K10: máy chủ tắt rồi mở: chương trình gửi lại cả loạt cũ, chỉ tin mới được ghi', async () => {
    const [a, b] = [await ban(), await ban()];
    const loat = [tin(100_000, a.qr), tin(100_000, b.qr)];
    await nhan(loat[0]!);
    expect((await Promise.all(loat.map((t) => nhan(t)))).map((k) => k.body.ket_qua)).toEqual(['da_co', 'da_ghi']);
    expect((await phieu(b.id)).da_ve).toBe(100_000);
  });
  it('K16: hai lần chuyển giống hệt nhau mà tin không ghi giờ: ghi đủ hai; chương trình gửi lại thì không ghi thêm', async () => {
    const y = `TK ${DUOI} +71,000VND ND giong het nhau`;
    const gui = async (phut: number) =>
      (await goi({ tin: { nguoi_gui: 'Vietcombank', noi_dung: y, luc: new Date(Date.UTC(2026, 11, 22, 3, phut)).toISOString() } })).body.ket_qua;
    expect([await gui(1), await gui(1), await gui(2), await gui(2), await gui(1)]).toEqual(['da_ghi', 'da_co', 'da_ghi', 'da_co', 'da_co']);
  });
  it('K16: dán tay tin app đã có mà thừa vài chữ thì hỏi lại; nói là khoản khác mới ghi', async () => {
    const dan = async (t: string, o: object = {}) => (await keToan.post('/api/tien-ve/dan', { tin: t, ...o })).ket_qua;
    const co = tin(72_000, 'co gio');
    await nhan(co);
    const n = (await tienVe()).length;
    expect([await dan(`${co} `), await dan(`Vietcombank: ${co}`), await dan(co, { van_ghi: true })]).toEqual(['da_co', 'co_the_trung', 'da_co']);
    expect((await tienVe()).length).toBe(n);
    expect(await dan(`Vietcombank: ${co}`, { van_ghi: true })).toBe('da_ghi');
    const khong = `TK ${DUOI} +73,000VND ND khong gio`;
    expect([await dan(khong), await dan(khong), await dan(khong, { van_ghi: true })]).toEqual(['da_ghi', 'co_the_trung', 'da_ghi']);
  });
  it('K16: đã dán tay lúc chương trình hỏng, chương trình chạy lại gửi đúng tin đó: không ghi thêm; lần chuyển sau vẫn ghi', async () => {
    const y = `TK ${DUOI} +74,000VND ND dan truoc`;
    const co = tin(75_000, 'dan truoc co gio');
    for (const t of [y, `Vietcombank: ${co}`]) expect((await keToan.post('/api/tien-ve/dan', { tin: t })).ket_qua).toBe('da_ghi');
    const gui = async (noi_dung: string, lech: number) =>
      (await goi({ tin: { nguoi_gui: 'Vietcombank', noi_dung, luc: new Date(Date.now() + lech * 60_000).toISOString() } })).body.ket_qua;
    expect([await gui(y, -5), await gui(co, -5), await gui(y, 5)]).toEqual(['da_co', 'da_co', 'da_ghi']);
  });
  it('gọi báo còn sống thì trả danh sách người gửi; mất quyền đọc hoặc im lâu thì báo trên app', async () => {
    expect((await goi({})).body).toEqual({ nguoi_gui: ['vietcombank'] });
    expect((await chu.get('/api/tien-ve/dem')).mat_tin).toBe(false);
    await goi({ loi: 'thieu_quyen' });
    expect((await chu.get('/api/tien-ve/dem')).mat_tin).toBe(true);
    expect((await chu.get('/api/tien-ve/cau-hinh')).loi_doc).toBe('thieu_quyen');
    await goi({});
    await m.db.q(`update cau_hinh_tien_ve set goi_cuoi = now() - interval '11 minutes'`);
    expect((await chu.get('/api/tien-ve/dem')).mat_tin).toBe(true);
    await goi({});
  });
  it('tạo khóa mới thì khóa cũ hết dùng; khóa không nằm trần ở đâu cả', async () => {
    const cu = khoaDoc;
    khoaDoc = (await chu.post('/api/tien-ve/cau-hinh/khoa')).khoa;
    biMat(khoaDoc);
    expect((await goi({}, {}, cu)).status).toBe(401);
    expect((await goi({})).status).toBe(200);
    for (const b of ['cau_hinh_tien_ve', 'nhat_ky', 'su_kien', 'lenh_da_ghi', 'thiet_lap'])
      expect(await m.db.q(`select 1 from ${b} x where strpos(x::text, $1) > 0`, [khoaDoc]), b).toEqual([]);
    expect(JSON.stringify(await chu.get('/api/tien-ve/cau-hinh'))).not.toMatch(/"khoa"/);
  });
});

describe('tự khớp', () => {
  it('K5: hóa đơn đã ghi trả chuyển khoản, tin về sau: khớp, quỹ và nợ không đổi một đồng', async () => {
    const h = await ban();
    const truoc = await so();
    await nhan(tin(100_000, `Thanh toan ${h.qr}`));
    expect(await so()).toBe(truoc);
    const v = await cuoi(h.qr);
    expect(v).toMatchObject({ con: 0, nguon: 'sms', tai_khoan: 'Chính', khop: [{ ma_chung_tu: h.ma, so_tien: 100_000, nguoi: null }] });
    expect((await canhBao()).some((c: { chung_tu_id: string }) => c.chung_tu_id === h.id)).toBe(false);
  });
  it('khớp bằng số hóa đơn in trên giấy, và đơn đặt hàng có cọc', async () => {
    const h = await ban(230_000);
    await nhan(tin(230_000, `${h.ma} chi Lan tra`));
    expect((await phieu(h.id)).da_ve).toBe(230_000);
    const k = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Khách đặt' })).id;
    const d = await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k, hoan_thanh: true, dong: [{ don_vi_id: hang.dv, so_luong: 1, don_gia: 500_000 }], coc: 70_000, phuong_thuc: 'chuyen_khoan', tai_khoan_id: tk }); // biome-ignore format: gọn
    await nhan(tin(70_000, `coc ${d.ma}`));
    expect((await phieu(d.id)).da_ve).toBe(70_000);
  });
  it('khách chuyển trước khi hóa đơn được lưu: chờ, rồi lượt xem lại mỗi phút tự khớp', async () => {
    const khoa_lap = khoa();
    const qr = maQuay(khoa_lap);
    await nhan(tin(100_000, qr));
    expect(await lyDo(qr)).toBe('Nội dung có mã nhưng chưa thấy hóa đơn nào mang mã đó');
    const h = await ban(100_000, { khoa_lap });
    await khopLai(m.db);
    expect((await phieu(h.id)).da_ve).toBe(100_000);
    expect(await khopLai(m.db)).toBe(0);
  });
  it('K3: thiếu, thừa, trả hai lần, một lần chuyển cho hai hóa đơn: chờ người xem', async () => {
    const [thieu, thua, hai, x, y] = [await ban(), await ban(), await ban(), await ban(), await ban()];
    await nhan(tin(60_000, thieu.qr));
    await nhan(tin(150_000, thua.qr));
    await nhan(tin(100_000, `${hai.qr} lan1`));
    await nhan(tin(100_000, `${hai.qr} lan2`));
    await nhan(tin(200_000, `${x.ma} ${y.ma}`));
    expect(await lyDo(thieu.qr)).toMatch(/^Khách chuyển thiếu 40\.000 đ so với HD/);
    expect(await lyDo(thua.qr)).toMatch(/^Khách chuyển thừa 50\.000 đ so với HD/);
    expect(await lyDo(`${hai.qr} lan2`)).toMatch(/đã đủ tiền. Khách có thể đã chuyển hai lần$/);
    expect(await lyDo(`${x.ma} ${y.ma}`)).toBe(`Nội dung nhắc tới nhiều hóa đơn: ${x.ma}, ${y.ma}`);
    for (const h of [thieu, thua, x, y]) expect((await phieu(h.id)).da_ve, h.ma).toBe(0);

    // Người khớp tay: thiếu thì phiếu vẫn còn trong cảnh báo; chuyển nốt thì chờ người xem; thừa thì phần thừa vẫn nằm lại.
    const khop = async (nd: string, ...hs: { id: string }[]) =>
      chu.post(`/api/tien-ve/${(await cuoi(nd)).id}/khop`, { phieu: await Promise.all(hs.map(async (h) => (await phieu(h.id)).id)) });
    expect(await khop(thieu.qr, thieu)).toEqual({ ok: true, con: 0 });
    expect((await canhBao()).find((c: { chung_tu_id: string }) => c.chung_tu_id === thieu.id)).toMatchObject({ trang_thai: 'thieu', da_ve: 60_000 });
    await nhan(tin(40_000, `${thieu.qr} not`));
    expect(await lyDo(`${thieu.qr} not`)).toMatch(/^Đủ tiền cho phần còn thiếu của HD/);
    await khop(`${thieu.qr} not`, thieu);
    expect((await phieu(thieu.id)).da_ve).toBe(100_000);
    expect(await khop(thua.qr, thua)).toEqual({ ok: true, con: 50_000 });
    expect((await cuoi(thua.qr)).con).toBe(50_000);
    expect(await khop(`${x.ma} ${y.ma}`, x, y)).toEqual({ ok: true, con: 0 });
    const lan2 = (await cuoi(`${hai.qr} lan2`)).id;
    expect((await chu.thu('POST', `/api/tien-ve/${lan2}/khop`, { phieu: [(await phieu(hai.id)).id] })).status).toBe(409);
  });
  it('K4: hai hóa đơn cùng số tiền, nội dung không có mã: không đoán, gợi ý cả hai', async () => {
    const [a, b] = [await ban(777_000), await ban(777_000)];
    await nhan(tin(777_000, 'nguyen van a chuyen khoan'));
    const v = await cuoi('nguyen van a');
    expect(v).toMatchObject({ con: 777_000, khop: [], ly_do: 'Nội dung không có mã hóa đơn' });
    const g = await chu.get(`/api/tien-ve/${v.id}/goi-y`);
    expect(
      g.dong
        .slice(0, 2)
        .map((p: { ma_chung_tu: string }) => p.ma_chung_tu)
        .sort(),
    ).toEqual([a.ma, b.ma].sort());
    expect((await chu.get(`/api/tien-ve/${v.id}/goi-y?q=${a.ma}`)).dong.map((p: { ma_chung_tu: string }) => p.ma_chung_tu)).toEqual([a.ma]);
  });
  it('K6: tiền ra không ghi; ngân hàng hoàn tiền có mã hóa đơn vẫn chờ người xem', async () => {
    const h = await ban();
    const n = (await tienVe()).length;
    expect((await nhan(tin(100_000, h.qr, DUOI, '-'))).body.ket_qua).toBe('bo_qua');
    expect((await tienVe()).length).toBe(n);
    await nhan(tin(100_000, `Hoan tien ${h.qr}`));
    expect(await lyDo(h.qr)).toMatch(/tiền hoàn lại/);
    expect((await phieu(h.id)).da_ve).toBe(0);
  });
  it('K7: hủy hóa đơn đã khớp thì tiền về lại danh sách chờ; sửa hóa đơn thì khớp sang bản mới', async () => {
    const h = await ban();
    await nhan(tin(100_000, h.qr));
    await chu.post(`/api/chung-tu/${h.id}/huy`, HUY);
    expect(await cuoi(h.qr)).toMatchObject({ con: 100_000, khop: [], ly_do: `${h.ma} đã hủy. Xem có phải trả lại tiền cho khách không` });
    await khopLai(m.db);
    expect((await cuoi(h.qr)).con).toBe(100_000);

    const s = await ban();
    await nhan(tin(100_000, s.qr));
    const moi = await ban(100_000, { thay_cho_id: s.id });
    await khopLai(m.db);
    expect(await cuoi(s.qr)).toMatchObject({ con: 0, khop: [{ ma_chung_tu: moi.ma }] });
    const doi = await ban(120_000, { thay_cho_id: moi.id });
    await khopLai(m.db);
    expect((await cuoi(s.qr)).ly_do).toBe(`Khách chuyển thiếu 20.000 đ so với ${doi.ma}`);
  });
  it('K8: vào tài khoản khác, tài khoản chưa khai: không tự khớp; khai xong thì khớp', async () => {
    const [a, b] = [await ban(), await ban()];
    await nhan(tin(100_000, a.qr, '9988776655'));
    expect(await lyDo(a.qr)).toBe(`Tiền về một tài khoản khác với tài khoản ghi trên ${a.ma}`);
    const c = await ban(100_000, { thanh_toan: ck(100_000, tk2) });
    await nhan(tin(100_000, c.qr, 'xxx655'));
    expect((await phieu(c.id)).da_ve).toBe(100_000);
    await nhan(tin(100_000, b.qr, '5550001'));
    expect(await lyDo(b.qr)).toMatch(/^Chưa nhận ra tài khoản nhận tiền/);
    const t3 = (await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'Mới khai', so_tai_khoan: '1235550001' })).id;
    await khopLai(m.db);
    expect(await cuoi(b.qr)).toMatchObject({ con: 100_000, tai_khoan_id: t3 });
  });
  it('K8: hóa đơn chi nhánh khác: khớp đúng chi nhánh, bên này không thấy; chưa khớp thì chỉ dẫn sang chi nhánh kia', async () => {
    const kia = await m.vao('chu', m.b);
    const h2 = await taoHang(kia, 'Hàng B', { gia_ban: 1, ton_dau: 100 });
    const banB = (tien: number) => ban(tien, { dong: [{ don_vi_id: h2.dv, so_luong: 1, don_gia: tien }] }, kia);
    const [a, b] = [await banB(100_000), await banB(100_000)];
    await nhan(tin(100_000, a.qr));
    await nhan(tin(90_000, b.qr));
    expect(await cuoi(a.qr)).toBeUndefined();
    expect((await kia.get('/api/tien-ve?tt=da_khop')).dong.map((v: { noi_dung: string }) => v.noi_dung)).toEqual([a.qr]);
    expect(await lyDo(b.qr)).toBe('Hóa đơn thuộc chi nhánh Hai. Chuyển sang chi nhánh đó để khớp');
    const [pb] = await m.db.q('select id from phieu_quy where chung_tu_id = $1', [b.id]);
    expect((await chu.thu('POST', `/api/tien-ve/${(await cuoi(b.qr)).id}/khop`, { phieu: [pb!.id] })).status).toBe(404);
    const [va] = await m.db.q('select id from tien_ve where noi_dung = $1', [a.qr]);
    for (const [viec, than] of [['go', HUY], ['bo-qua', HUY], ['mo-lai', {}], ['khop', { phieu: [pb!.id] }]] as const) // biome-ignore format: gọn
      expect((await chu.thu('POST', `/api/tien-ve/${va!.id}/${viec}`, than)).status, viec).toBe(404);
    expect((await chu.thu('GET', `/api/tien-ve/${va!.id}/goi-y`)).status).toBe(404);
    expect((await chu.thu('POST', `/api/tien-ve/canh-bao/${pb!.id}/da-xem`, HUY)).status).toBe(404);
  });
  it('K11: sổ đã khóa: tin về vẫn khớp, số đã khóa giữ nguyên', async () => {
    const h = await ban();
    await luiNgay(m.db, `update chung_tu set thoi_gian = thoi_gian - interval '3 days' where id = $1`, [h.id]);
    await luiNgay(m.db, `update phieu_quy set thoi_gian = thoi_gian - interval '3 days' where chung_tu_id = $1`, [h.id]);
    const qua = new Date(Date.parse(homNay()) - 2 * 86400_000).toISOString().slice(0, 10);
    await chu.put(`/api/chi-nhanh/${m.a}/khoa-so`, { den_ngay: qua });
    const truoc = await so();
    await nhan(tin(100_000, h.qr));
    expect([await so(), (await phieu(h.id)).da_ve]).toEqual([truoc, 100_000]);
    await chu.put(`/api/chi-nhanh/${m.a}/khoa-so`, { den_ngay: null });
  });
  it('hóa đơn ghi tiền mặt hoặc ghi nợ mà tiền lại vào ngân hàng: không khớp bừa, nói rõ', async () => {
    const k = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Khách nợ' })).id;
    const no = await ban(100_000, { khach_id: k, thanh_toan: [] });
    const mat = await ban(100_000, { thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 100_000 }] });
    await nhan(tin(100_000, no.qr));
    await nhan(tin(100_000, mat.qr));
    expect(await lyDo(no.qr)).toBe(`${no.ma} đang ghi khách nợ. Thu nợ khách này rồi khớp`);
    expect(await lyDo(mat.qr)).toBe(`${mat.ma} không ghi trả bằng chuyển khoản. Xem lại cách trả trên hóa đơn`);
  });
  it('hai người cùng khớp một khoản tiền: chỉ một người được', async () => {
    const hs = await Promise.all([ban(333_000), ban(333_000), ban(333_000), ban(333_000)]);
    await nhan(tin(333_000, 'tranh nhau'));
    const { id } = await cuoi('tranh nhau');
    const ps = await Promise.all(hs.map(async (h) => (await phieu(h.id)).id));
    const kq = await Promise.all(ps.map((p) => chu.thu('POST', `/api/tien-ve/${id}/khop`, { phieu: [p] })));
    expect(kq.map((k) => k.status).sort()).toEqual([200, 409, 409, 409]);
  });
  it('khớp tay đúng lúc hóa đơn bị hủy: khớp được, hoặc báo rõ phiếu không còn, không báo lỗi máy chủ', async () => {
    const thay = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const h = await ban(334_000);
      const p = (await phieu(h.id)).id;
      await nhan(tin(334_000, `vua huy ${i} xong`));
      const { id } = await cuoi(`vua huy ${i} xong`);
      const [huy, khop] = await Promise.all([
        chu.thu('POST', `/api/chung-tu/${h.id}/huy`, HUY),
        chu.thu('POST', `/api/tien-ve/${id}/khop`, { phieu: [p] }),
      ]);
      expect(huy.status).toBe(200);
      thay.add(`${khop.status} ${khop.body.loi ?? ''}`);
    }
    for (const t of thay) expect(['200 ', '404 Có phiếu thu không còn hoặc không phải chuyển khoản ở chi nhánh này']).toContain(t);
  });
  it('gỡ khớp thì máy không tự khớp lại; bỏ qua rồi mở lại được', async () => {
    const h = await ban();
    await nhan(tin(100_000, h.qr));
    const { id } = await cuoi(h.qr);
    expect((await chu.thu('POST', `/api/tien-ve/${id}/bo-qua`, HUY)).status).toBe(409);
    expect((await chu.thu('POST', `/api/tien-ve/${id}/go`, { ly_do: ' ' })).status).toBe(400);
    await chu.post(`/api/tien-ve/${id}/go`, HUY);
    expect((await chu.thu('POST', `/api/tien-ve/${id}/go`, HUY)).status).toBe(409);
    await khopLai(m.db);
    expect((await cuoi(h.qr)).con).toBe(100_000);
    await chu.post(`/api/tien-ve/${id}/bo-qua`, { ly_do: 'Tiền chủ góp vốn' });
    expect((await tienVe('&tt=bo_qua')).find((v: { id: string }) => v.id === id)).toMatchObject({ bo_qua_ly_do: 'Tiền chủ góp vốn', ly_do: '' });
    expect((await tienVe('&tt=can_xem')).some((v: { id: string }) => v.id === id)).toBe(false);
    const p = { phieu: [(await phieu(h.id)).id] };
    expect((await chu.thu('POST', `/api/tien-ve/${id}/khop`, p)).status).toBe(409);
    await chu.post(`/api/tien-ve/${id}/mo-lai`);
    expect((await chu.thu('POST', `/api/tien-ve/${id}/khop`, { phieu: [...p.phieu, ...p.phieu] })).status).toBe(400);
    expect(await chu.post(`/api/tien-ve/${id}/khop`, p)).toEqual({ ok: true, con: 0 });
  });
});

describe('cảnh báo và quyền', () => {
  it('phiếu chuyển khoản không thấy tiền: chờ trong hạn, quá hạn thì vào cảnh báo; ghi lý do thì thôi báo, bật lại được', async () => {
    const h = await ban(456_000);
    const cua = async (loc = '') => (await canhBao(loc)).find((c: { chung_tu_id: string }) => c.chung_tu_id === h.id);
    const dem = async () => (await chu.get('/api/tien-ve/dem')).canh_bao as number;
    expect(await cua()).toMatchObject({ trang_thai: 'cho', so_tien: 456_000, ma_chung_tu: h.ma, nguoi_tao: 'chu' });
    const truoc = await dem();
    await luiNgay(m.db, `update cau_hinh_tien_ve set bat_tu = bat_tu - interval '1 hour'`, []);
    await luiNgay(m.db, `update phieu_quy set thoi_gian = thoi_gian - interval '16 minutes' where chung_tu_id = $1`, [h.id]);
    expect([(await cua()).trang_thai, await dem()]).toEqual(['chua_ve', truoc + 1]);
    const u = `/api/tien-ve/canh-bao/${(await phieu(h.id)).id}/da-xem`;
    await chu.post(u, { ly_do: 'Đã xem app ngân hàng, tiền về rồi' });
    expect([await cua(), await dem()]).toEqual([undefined, truoc]);
    expect(await cua('&tt=da_xem')).toMatchObject({ xem_ly_do: 'Đã xem app ngân hàng, tiền về rồi', xem_boi: 'chu' });
    expect((await chu.thu('DELETE', u)).status).toBe(200);
    expect(await dem()).toBe(truoc + 1);
    expect((await canhBao(`&q=${h.ma}`)).length).toBe(1);
    // Hóa đơn hủy thì hết cảnh báo.
    await chu.post(`/api/chung-tu/${h.id}/huy`, HUY);
    expect([await cua(), await dem()]).toEqual([undefined, truoc]);
  });
  it('tiền mặt, tài khoản bỏ theo dõi, phiếu trước ngày bật: không cảnh báo', async () => {
    const mat = await ban(100_000, { thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 100_000 }] });
    const phu = await ban(100_000, { thanh_toan: ck(100_000, tk2) });
    const cu = await ban();
    await luiNgay(m.db, `update phieu_quy set thoi_gian = thoi_gian - interval '2 days' where chung_tu_id = $1`, [cu.id]);
    const co = async () => new Set((await canhBao()).map((c: { chung_tu_id: string }) => c.chung_tu_id));
    const s = await co();
    expect([s.has(mat.id), s.has(phu.id), s.has(cu.id)]).toEqual([false, true, false]);
    await chu.put('/api/tien-ve/cau-hinh', { ...MO, khong_theo_doi: [tk2] });
    expect((await co()).has(phu.id)).toBe(false);
  });
  it('tắt theo dõi thì hết cảnh báo, không dán được, hóa đơn không hiện dòng tiền về', async () => {
    const x = await dung();
    try {
      const c = await x.vao('chu');
      expect(await c.get('/api/tien-ve/dem')).toEqual({ bat: false, canh_bao: 0, mat_tin: false });
      expect((await c.thu('POST', '/api/tien-ve/dan', { tin: tin(1000, 'x') })).status).toBe(409);
      expect((await c.thu('PUT', '/api/tien-ve/cau-hinh', MO)).status).toBe(409); // chưa tạo khóa
      expect((await c.thu('PUT', '/api/tien-ve/cau-hinh', { ...MO, nguoi_gui: [] })).status).toBe(400);
      await c.put('/api/tien-ve/cau-hinh', { ...MO, kenh: 'tay' });
      expect((await c.post('/api/tien-ve/dan', { tin: tin(1000, 'dán tay') })).ket_qua).toBe('da_ghi');
      expect((await c.get('/api/tien-ve')).dong[0]).toMatchObject({ nguon: 'tay', nguoi_tao: 'chu', noi_dung: 'dan tay' });
      expect((await c.post('/api/tien-ve/dan', { tin: 'xin chào bạn' })).ly_do).toBe('khong_hieu');
    } finally {
      await x.don();
    }
  });
  it('K9: thu ngân không xem, không khớp, không gạt cảnh báo; kế toán làm được nhưng không đổi cài đặt', async () => {
    const h = await ban(100_000, {}, chu);
    await nhan(tin(90_000, h.qr));
    const { id } = await cuoi(h.qr);
    const p = (await phieu(h.id)).id;
    const viec = [['GET', '/api/tien-ve'], ['GET', '/api/tien-ve/canh-bao'], ['GET', '/api/tien-ve/dem'], ['GET', `/api/tien-ve/${id}/goi-y`], ['POST', `/api/tien-ve/${id}/khop`, { phieu: [p] }], ['POST', `/api/tien-ve/canh-bao/${p}/da-xem`, HUY], ['POST', '/api/tien-ve/dan', { tin: tin(1000, 'x') }]] as const; // biome-ignore format: gọn
    for (const [mt, u, b] of viec) expect((await thuNgan.thu(mt, u, b)).status, u).toBe(403);
    for (const [mt, u, b] of viec) expect((await keToan.thu(mt, u, b)).status, u).toBe(200);
    for (const [mt, u] of [['GET', '/api/tien-ve/cau-hinh'], ['PUT', '/api/tien-ve/cau-hinh'], ['POST', '/api/tien-ve/cau-hinh/khoa']] as const) // biome-ignore format: gọn
      expect((await keToan.thu(mt, u, mt === 'GET' ? undefined : MO)).status, u).toBe(403);
  });
  it('khách đòi xóa dữ liệu cá nhân thì nội dung chuyển khoản cũng xóa', async () => {
    const k = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Trần Thị Riêng', sdt: '0913000777' })).id;
    const h = await ban(100_000, { khach_id: k });
    await nhan(tin(100_000, `TRAN THI RIENG tra ${h.ma}`));
    // Chưa khớp nhưng có mã hóa đơn hoặc số điện thoại của khách đó.
    const [a, b] = [await ban(100_000, { khach_id: k }), await ban(100_000, { khach_id: k })];
    const la = await ban();
    await nhan(tin(90_000, `TRAN THI RIENG ${a.qr.slice(0, 6)} ${a.qr.slice(6)}`));
    await nhan(tin(91_000, `TRAN THI RIENG ${b.ma}`));
    await nhan(tin(92_000, 'TRAN THI RIENG 0913 000 777'));
    await nhan(tin(93_000, `TRAN THI RIENG tra ho ${la.ma}`));
    await nhan(tin(94_000, `NGUOI KHAC ${b.ma}9`));
    await chu.post(`/api/doi-tac/${k}/xoa-du-lieu`);
    expect((await tienVe()).filter((v: { noi_dung: string }) => v.noi_dung.includes('RIENG')).map((v: { so_tien: number }) => v.so_tien)).toEqual([
      93_000,
    ]);
    expect(await cuoi('NGUOI KHAC')).toBeDefined();
    expect((await phieu(h.id)).da_ve).toBe(100_000);
    // Khoản app không biết của ai: chủ tìm rồi xóa từng khoản.
    const { id } = await cuoi('RIENG');
    expect((await keToan.thu('POST', `/api/tien-ve/${id}/xoa-noi-dung`)).status).toBe(403);
    await chu.post(`/api/tien-ve/${id}/xoa-noi-dung`);
    expect(await cuoi('RIENG')).toBeUndefined();
  });
  it('cơ sở dữ liệu tự chặn: sửa, xóa tiền về; khớp quá số; khớp với phiếu tiền mặt', async () => {
    const h = await ban(100_000, { thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 100_000 }] });
    await nhan(tin(50_000, 'chot'));
    const { id } = await cuoi('chot');
    const p = (await phieu(h.id)).id;
    const c = await ban();
    const pc = (await phieu(c.id)).id;
    for (const [sql, ts] of [
      ['update tien_ve set so_tien = 1 where id = $1', [id]],
      ['delete from tien_ve where id = $1', [id]],
      ['truncate tien_ve cascade', []],
      ['insert into khop_tien (tien_ve_id, phieu_id, so_tien) values ($1,$2,50000)', [id, p]],
      ['insert into khop_tien (tien_ve_id, phieu_id, so_tien) values ($1,$2,50001)', [id, pc]],
    ] as const)
      await expect(m.db.q(sql, [...ts]), sql).rejects.toMatchObject({ code: expect.stringMatching(/^P0S0[23]$/) });
    await m.db.q('insert into khop_tien (tien_ve_id, phieu_id, so_tien) values ($1,$2,50000)', [id, pc]);
    await expect(m.db.q('update khop_tien set so_tien = 1 where tien_ve_id = $1', [id])).rejects.toMatchObject({ code: 'P0S02' });
    await expect(m.db.q('delete from khop_tien where tien_ve_id = $1', [id])).rejects.toMatchObject({ code: 'P0S02' });
  });
});
