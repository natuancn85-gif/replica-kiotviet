// Phần 1: đăng nhập, phiên, mã hai bước, PIN, giới hạn tần suất, đầu mục bảo mật, dữ liệu cá nhân, nhật ký.
import { readdirSync, readFileSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { serve } from '@hono/node-server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { datGuiCanhBao } from '../server/an-ninh.ts';
import { docCauHinh } from '../server/cau-hinh.ts';
import { CONG_KHAI } from '../server/chan.ts';
import { doiSoat, doiSoatHangNgay, donDep, kiemNhatKy } from '../server/doi-soat.ts';
import { MUC_BAM, ma2Buoc, taoMatKhau } from '../server/mat-khau.ts';
import { MOI_QUYEN } from '../shared/quyen.ts';
import { biMat, cookie, dung, HUY, khoa, luiNgay, type May, MK, taoHang, tm, tuMay } from './giup.ts';
import { banMau, bo, chuanBi, moiDuong } from './mau-lenh.ts';

let m: May;
let ip = 0;
beforeAll(async () => {
  m = await dung();
});
afterAll(() => m.don());

/** Một trình duyệt: giữ cookie qua các lần gọi, có địa chỉ mạng riêng. */
class TrinhDuyet {
  ck = '';
  mang = `10.1.${++ip >> 8}.${ip & 255}`;
  constructor(private app = m.app) {}
  async goi(method: string, url: string, body?: unknown, them: Record<string, string> = {}) {
    const r = await this.app.request(url, { method, headers: { 'x-ung-dung': '1', 'x-chi-nhanh': m.a, cookie: this.ck, ...them }, body: body === undefined ? undefined : JSON.stringify(body) }, tuMay(this.mang)); // biome-ignore format: gọn
    this.ck = cookie(r, this.ck);
    biMat(...this.ck.split('; ').map((x) => x.split('=')[1] ?? ''));
    const goc = (await r.json()) as any;
    return { ...goc, goc, dau: r.headers, ma: r.status };
  }
  vao(ten: string, mk = MK, them: object = {}) {
    return this.goi('POST', '/api/dang-nhap', { ten_dang_nhap: ten, mat_khau: mk, ...them });
  }
}
const suKien = async (loai: string) => (await m.db.q('select * from su_kien where loai = $1 order by stt desc', [loai])) as any[];
const id = async (ten: string) => (await m.db.q('select id from nguoi_dung where ten_dang_nhap = $1', [ten]))[0]!.id as string;
const moKhoa = () => m.db.q(`update nguoi_dung set khoa_den = null, sai_lien_tiep = 0, ma2_sai = 0`);
afterEach(moKhoa);

describe('mật khẩu', () => {
  it('1.1 lưu bằng argon2id đúng mức đã chọn, không có mật khẩu rõ ở bất cứ bảng nào', async () => {
    const [n] = await m.db.q(`select mat_khau from nguoi_dung where ten_dang_nhap = 'chu'`);
    expect(n!.mat_khau).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    for (const { t } of await m.db.q<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public'`))
      expect(await m.db.q(`select 1 from ${t} x where x::text like $1 limit 1`, [`%${MK}%`]), t).toEqual([]);
  });
  it('1.32 mật khẩu băm kiểu cũ được băm lại sau lần đăng nhập đúng', async () => {
    const yeu = await taoMatKhau(MK, { ...MUC_BAM, memorySize: 1024 });
    await m.db.q(`update nguoi_dung set mat_khau = $1 where ten_dang_nhap = 'thungan2'`, [yeu]);
    expect((await new TrinhDuyet().vao('thungan2', 'sai-hoan-toan')).ma).toBe(401);
    expect((await m.db.q(`select mat_khau from nguoi_dung where ten_dang_nhap = 'thungan2'`))[0]!.mat_khau).toBe(yeu);
    expect((await new TrinhDuyet().vao('thungan2')).ma).toBe(200);
    expect((await m.db.q(`select mat_khau from nguoi_dung where ten_dang_nhap = 'thungan2'`))[0]!.mat_khau).toContain('$m=19456,');
    expect((await new TrinhDuyet().vao('thungan2')).ma).toBe(200);
  });
  it('1.21 chặn mật khẩu ngắn, phổ biến, trùng tên đăng nhập ở cả ba nơi đặt mật khẩu', async () => {
    const chu = new TrinhDuyet();
    await chu.vao('chu');
    for (const mk of ['ngan', '123456789', 'matkhau123', 'thungan1234', '1111111111']) {
      expect((await chu.goi('POST', '/api/nguoi-dung', { ten_dang_nhap: 'nguoimoi99', ten: 'A', vai_tro: 'thu_ngan', chi_nhanh: [m.a], mat_khau: mk })).ma, mk).toBe(400); // biome-ignore format: gọn
      expect((await chu.goi('POST', '/api/doi-mat-khau', { cu: MK, moi: mk })).ma, mk).toBe(400);
    }
    expect((await chu.goi('POST', '/api/nguoi-dung', { ten_dang_nhap: 'nguoimoi99', ten: 'A', vai_tro: 'thu_ngan', chi_nhanh: [m.a], mat_khau: 'nguoimoi99' })).ma).toBe(400); // biome-ignore format: gọn
    const { goc } = await chu.goi('POST', `/api/nguoi-dung/${await id('ketoan')}/ma-dat-lai`, {});
    const dat = (moi: string) => new TrinhDuyet().goi('POST', '/api/dat-lai-mat-khau', { ten_dang_nhap: 'ketoan', ma: goc.ma, moi });
    expect((await dat('matkhau123')).ma).toBe(400);
    expect((await dat(MK)).ma).toBe(200);
  });
  it('1.3 sai 5 lần thì khóa tài khoản; 20 lần từ một mạng thì chặn cả mạng; máy ở mạng khác vẫn vào được tài khoản khác', async () => {
    const x = new TrinhDuyet();
    for (let i = 0; i < 5; i++) expect((await x.vao('thukho', 'sai-mat-khau')).ma).toBe(401);
    expect((await x.vao('thukho')).ma).toBe(403);
    expect((await suKien('sai_mat_khau'))[0].mo_ta).toContain('thukho');
    for (let i = 0; i < 15; i++) await x.vao(`nguoi-la-${i}`, 'sai-mat-khau');
    expect((await x.vao('chu')).ma).toBe(429);
    expect((await new TrinhDuyet().vao('chu')).ma).toBe(200);
  });
});

describe('phiên và máy', () => {
  it('1.4 cookie HttpOnly, SameSite=Strict, Secure khi chạy thật; mã vào sống 15 phút rồi phải làm mới', async () => {
    const that = await dung({ moiTruong: 'that' });
    try {
      const r = await that.app.request('/api/dang-nhap', { method: 'POST', headers: { 'x-ung-dung': '1' }, body: JSON.stringify({ ten_dang_nhap: 'thungan', mat_khau: MK }) }); // biome-ignore format: gọn
      const ds = r.headers.getSetCookie();
      expect(ds).toHaveLength(3);
      for (const c of ds) expect(c).toMatch(/HttpOnly; Secure; SameSite=Strict/);
      expect(ds.find((c) => c.startsWith('lam_moi='))).toContain('Path=/api/lam-moi');
    } finally {
      await that.don();
    }
    const x = new TrinhDuyet();
    await x.vao('thungan');
    const [p] = await m.db.q('select extract(epoch from vao_het - now())::int as s from phien order by tao_luc desc limit 1');
    expect(p!.s).toBeGreaterThan(800);
    expect(p!.s).toBeLessThanOrEqual(900);
    await m.db.q(`update phien set vao_het = now() - interval '1 second'`);
    expect((await x.goi('GET', '/api/toi')).ma).toBe(401);
    expect((await x.goi('POST', '/api/lam-moi')).ma).toBe(200);
    expect((await x.goi('GET', '/api/toi')).ma).toBe(200);
    await m.db.q(`update phien set het_han = now() - interval '1 second', vao_het = now() - interval '1 second'`);
    expect((await x.goi('POST', '/api/lam-moi')).ma).toBe(401);
  });
  it('1.36 dùng lại mã làm mới cũ: hủy cả phiên của kẻ trộm lẫn của chủ phiên, và báo chủ cửa hàng', async () => {
    const that = new TrinhDuyet();
    await that.vao('thungan');
    const trom = new TrinhDuyet();
    trom.ck = that.ck;
    expect((await that.goi('POST', '/api/lam-moi')).ma).toBe(200);
    expect((await that.goi('GET', '/api/toi')).ma).toBe(200);
    expect((await trom.goi('POST', '/api/lam-moi')).ma).toBe(401);
    expect((await that.goi('GET', '/api/toi')).ma).toBe(401);
    expect((await that.goi('POST', '/api/lam-moi')).ma).toBe(401);
    const [s] = await suKien('ma_lam_moi_dung_lai');
    expect(s).toMatchObject({ nang: true, nguoi_dung_id: await id('thungan') });
  });
  it('1.4 đổi mật khẩu thì phiên khác rơi; chủ đăng xuất máy từ xa, máy đó không vào lại bằng PIN được', async () => {
    const mot = new TrinhDuyet();
    const hai = new TrinhDuyet();
    await mot.vao('thungan');
    await hai.vao('thungan');
    expect((await mot.goi('POST', '/api/doi-mat-khau', { cu: MK, moi: MK })).ma).toBe(200);
    expect((await hai.goi('GET', '/api/toi')).ma).toBe(401);
    expect((await mot.goi('GET', '/api/toi')).ma).toBe(200);
    await mot.goi('POST', '/api/toi/pin', { mat_khau: MK, pin: '285913' });
    const chu = new TrinhDuyet();
    await chu.vao('chu');
    const ds = Object.values(await chu.goi('GET', '/api/toi/phien?tat_ca=1&het=1')) as any[];
    const cua = ds.filter((p) => p?.nguoi === 'thungan');
    expect(cua.length).toBeGreaterThan(0);
    for (const p of cua) expect((await chu.goi('POST', `/api/toi/phien/${p.id}/dang-xuat`)).ma).toBe(200);
    expect((await mot.goi('GET', '/api/toi')).ma).toBe(401);
    expect((await mot.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: await id('thungan'), pin: '285913' })).ma).toBe(401);
  });
  it('1.10 ngừng tài khoản thì phiên đang mở mất hiệu lực ngay, không làm mới được, không vào lại được', async () => {
    const x = new TrinhDuyet();
    await x.vao('thungan2');
    await x.goi('POST', '/api/toi/pin', { mat_khau: MK, pin: '285913' });
    const chu = new TrinhDuyet();
    await chu.vao('chu');
    const tt = { ten_dang_nhap: 'thungan2', ten: 'thungan2', vai_tro: 'thu_ngan', chi_nhanh: [m.a] };
    expect((await chu.goi('PUT', `/api/nguoi-dung/${await id('thungan2')}`, { ...tt, hoat_dong: false })).ma).toBe(200);
    expect((await x.goi('GET', '/api/toi')).ma).toBe(401);
    expect((await x.goi('POST', '/api/lam-moi')).ma).toBe(401);
    expect((await x.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: await id('thungan2'), pin: '285913' })).ma).toBe(401);
    expect((await x.vao('thungan2')).ma).toBe(403);
    await chu.goi('PUT', `/api/nguoi-dung/${await id('thungan2')}`, { ...tt, hoat_dong: true });
  });
  it('1.24 đăng nhập máy lạ và đổi quyền đều báo chủ; có gửi cảnh báo ra ngoài, không kèm tên người', async () => {
    const gui: string[] = [];
    datGuiCanhBao((c) => gui.push(c));
    try {
      const x = new TrinhDuyet();
      await x.vao('quanly');
      const truoc = (await suKien('may_la')).length;
      await new TrinhDuyet().vao('quanly');
      expect((await suKien('may_la')).length).toBe(truoc + 1);
      await x.vao('quanly');
      expect((await suKien('may_la')).length).toBe(truoc + 1);
      const chu = new TrinhDuyet();
      await chu.vao('chu');
      const q = (await suKien('doi_quyen')).length;
      const tt = { ten_dang_nhap: 'thukho', ten: 'thukho', chi_nhanh: [m.a] };
      await chu.goi('PUT', `/api/nguoi-dung/${await id('thukho')}`, { ...tt, vai_tro: 'quan_ly' });
      expect((await suKien('doi_quyen')).length).toBe(q + 1);
      await chu.goi('PUT', `/api/nguoi-dung/${await id('thukho')}`, { ...tt, vai_tro: 'kho' });
      expect(gui.some((c) => c.includes('may_la'))).toBe(true);
      expect(gui.join()).not.toMatch(/quanly|thukho|10\.1\./);
      const an = await chu.goi('GET', '/api/an-ninh');
      expect(an.dong.length).toBeGreaterThan(1);
    } finally {
      datGuiCanhBao(undefined);
    }
  });
});

describe('PIN và mã hai bước', () => {
  it('1.2 1.3 1.37 PIN: chỉ dùng trên máy đã vào bằng mật khẩu; sai 5 lần thì quay về mật khẩu, kể cả gửi 30 lần cùng lúc', async () => {
    const x = new TrinhDuyet();
    await x.vao('thungan');
    for (const p of ['123', '1234', '111111', 'abcd12']) expect((await x.goi('POST', '/api/toi/pin', { mat_khau: MK, pin: p })).ma, p).toBe(400);
    expect((await x.goi('POST', '/api/toi/pin', { mat_khau: MK, pin: '285913' })).ma).toBe(200);
    await x.goi('POST', '/api/dang-xuat');
    const uid = await id('thungan');
    expect(JSON.stringify(await x.goi('GET', '/api/may-nay'))).toContain(uid);
    expect((await x.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: uid, pin: '285913' })).ma).toBe(200);
    const la = new TrinhDuyet();
    expect(JSON.stringify(await la.goi('GET', '/api/may-nay'))).not.toContain(uid);
    expect((await la.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: uid, pin: '285913' })).ma).toBe(401);
    const cau = (await Promise.all(Array.from({ length: 25 }, (_, i) => x.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: uid, pin: `28591${i % 3}` })))).map((r) => r.loi); // biome-ignore format: gọn
    expect(cau.filter((c) => /^PIN chưa đúng/.test(c))).toHaveLength(4);
    expect((await x.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: uid, pin: '285913' })).ma).toBe(401);
    x.mang = '10.77.0.1';
    expect((await x.vao('thungan')).ma).toBe(200);
    expect((await x.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: uid, pin: '285913' })).ma).toBe(200);
  });

  const batMa2 = async (ten: string) => {
    const x = new TrinhDuyet();
    await x.vao(ten);
    const { khoa: k } = await x.goi('POST', '/api/toi/ma2/bat-dau', { mat_khau: MK });
    const buoc = Math.floor(Date.now() / 30_000);
    const r = await x.goi('POST', '/api/toi/ma2/bat', { ma: ma2Buoc(k, buoc) });
    expect(r.ma).toBe(200);
    const du = (Object.values(r).find((v) => Array.isArray(v)) as string[]) ?? [];
    biMat(k, ...du);
    return { x, k, du, buoc };
  };
  beforeEach(() => m.db.q('update nguoi_dung set ma2_bat = false, ma2_khoa = null, ma2_buoc = 0, ma2_sai = 0'));
  afterAll(() => m.db.q('update nguoi_dung set ma2_bat = false, ma2_khoa = null, ma2_buoc = 0, ma2_sai = 0'));

  it('1.5 1.37 mã hai bước: thiếu mã không vào, mã đã dùng không dùng lại được, hai máy cùng một mã chỉ một máy vào', async () => {
    const { k, buoc } = await batMa2('chu');
    const [luu] = await m.db.q(`select ma2_khoa from nguoi_dung where ten_dang_nhap = 'chu'`);
    expect(luu!.ma2_khoa).not.toContain(k);
    const y = new TrinhDuyet();
    expect(await y.vao('chu')).toMatchObject({ can_ma2: true });
    expect((await y.goi('GET', '/api/toi')).ma).toBe(401);
    // Mã vừa dùng để bật thì không dùng lại để đăng nhập được.
    expect((await y.vao('chu', MK, { ma2: ma2Buoc(k, buoc) })).ma).toBe(401);
    const sau = ma2Buoc(k, buoc + 1);
    const kq = await Promise.all([new TrinhDuyet(), new TrinhDuyet(), new TrinhDuyet()].map((t) => t.vao('chu', MK, { ma2: sau })));
    expect(kq.filter((r) => r.ma === 200 && r.ok)).toHaveLength(1);
    expect((await y.vao('chu', MK, { ma2: sau })).ma).toBe(401);
  });
  it('1.37 dò mã hai bước: quá 5 lần thì mã đúng cũng không nhận, chỉ còn mã dự phòng dùng một lần; gửi dồn dập cũng không thử được hơn 10 mã', async () => {
    const { k, du, buoc } = await batMa2('ketoan');
    expect(du.length).toBeGreaterThanOrEqual(8);
    for (let i = 0; i < 5; i++) expect((await new TrinhDuyet().vao('ketoan', MK, { ma2: '000000' })).ma).toBe(401);
    expect((await new TrinhDuyet().vao('ketoan', MK, { ma2: ma2Buoc(k, buoc + 1) })).ma).toBe(401);
    expect((await suKien('khoa_tam')).some((s) => /hai bước/.test(s.mo_ta))).toBe(true);
    expect((await new TrinhDuyet().vao('ketoan', MK, { ma2: du[0] })).ma).toBe(200);
    expect((await new TrinhDuyet().vao('ketoan', MK, { ma2: du[0] })).ma).toBe(401);
    await m.db.q('update nguoi_dung set ma2_sai = 0');
    await Promise.all(Array.from({ length: 40 }, () => new TrinhDuyet().vao('ketoan', MK, { ma2: '000000' })));
    expect((await m.db.q(`select ma2_sai from nguoi_dung where ten_dang_nhap = 'ketoan'`))[0]!.ma2_sai).toBe(10);
    expect((await new TrinhDuyet().vao('ketoan', MK, { ma2: du[1] })).ma).toBe(403);
    // Chủ cửa hàng mở lại được.
    await m.db.q(`update nguoi_dung set ma2_bat = false where ten_dang_nhap = 'chu'`);
    const chu = new TrinhDuyet();
    await chu.vao('chu');
    expect((await chu.goi('POST', `/api/nguoi-dung/${await id('ketoan')}/bo-ma2`, {})).ma).toBe(200);
    expect((await new TrinhDuyet().vao('ketoan')).ok).toBe(true);
  });
  it('1.5 chạy thật: chủ, quản lý, kế toán chưa bật hai bước thì không làm được việc gì ngoài bật', async () => {
    const that = await dung({ moiTruong: 'that' });
    try {
      for (const ten of ['chu', 'quanly', 'ketoan', 'thungan']) {
        const x = new TrinhDuyet(that.app);
        const goi = (u: string) => x.goi('GET', u, undefined, { 'x-chi-nhanh': that.a });
        expect((await x.vao(ten)).ma).toBe(200);
        expect((await goi('/api/toi')).ma).toBe(200);
        expect((await goi('/api/hang-hoa')).ma, ten).toBe(ten === 'thungan' ? 200 : 403);
      }
    } finally {
      await that.don();
    }
  });
});

describe('1.6 quên mật khẩu', () => {
  it('trả lời giống nhau dù tài khoản có thật hay không; mã một lần, sai 5 lần thì hỏng, hết hạn sau 15 phút', async () => {
    const x = new TrinhDuyet();
    const co = await x.goi('POST', '/api/quen-mat-khau', { ten_dang_nhap: 'thungan' });
    const khong = await x.goi('POST', '/api/quen-mat-khau', { ten_dang_nhap: 'khong-co-that' });
    expect([co.ma, co.cau]).toEqual([khong.ma, khong.cau]);
    expect(await suKien('quen_mat_khau')).toHaveLength(1);
    const chu = new TrinhDuyet();
    await chu.vao('chu');
    const xin = async () => {
      const { goc } = await chu.goi('POST', `/api/nguoi-dung/${await id('thungan')}/ma-dat-lai`, {});
      biMat(goc.ma);
      return goc.ma as string;
    };
    const mot = await xin();
    const dat = (ma: string, moi: string, ten = 'thungan') => new TrinhDuyet().goi('POST', '/api/dat-lai-mat-khau', { ten_dang_nhap: ten, ma, moi });
    const saiMa = await dat('SAISAISAI', 'mot-mon-pho-ngon-9');
    const laNguoi = await dat('SAISAISAI', 'mot-mon-pho-ngon-9', 'khong-co-that');
    expect([saiMa.ma, saiMa.loi]).toEqual([laNguoi.ma, laNguoi.loi]);
    const cu = new TrinhDuyet();
    await cu.vao('thungan');
    expect((await dat(mot, 'mot-mon-pho-ngon-9')).ma).toBe(200);
    expect((await cu.goi('GET', '/api/toi')).ma).toBe(401);
    expect((await dat(mot, 'mot-mon-pho-ngon-8')).ma).toBe(400);
    expect((await new TrinhDuyet().vao('thungan', 'mot-mon-pho-ngon-9')).ma).toBe(200);
    const hai = await xin();
    for (let i = 0; i < 5; i++) await dat('SAISAISAI', MK);
    expect((await dat(hai, MK)).ma).toBe(400);
    const ba = await xin();
    const [h] = await m.db.q('select extract(epoch from max(het_han) - now())::int as s from dat_lai_mk');
    expect(h!.s).toBeLessThanOrEqual(900);
    await m.db.q(`update dat_lai_mk set het_han = now() - interval '1 second'`);
    expect((await dat(ba, MK)).ma).toBe(400);
    expect((await dat(await xin(), MK)).ma).toBe(200);
  });
});

describe('máy chủ tự bảo vệ', () => {
  it('1.27 1.31 mọi trả lời đều có đầu mục bảo mật, kể cả lỗi; CSP không cho mã và kiểu chèn thẳng; không mở cho trang khác', async () => {
    for (const u of ['/api/song', '/api/toi', '/api/khong-co', '/']) {
      const r = await m.app.request(u, { headers: { origin: 'https://trang-la.example' } });
      const csp = r.headers.get('content-security-policy') ?? '';
      expect(csp, u).toContain("default-src 'self'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toMatch(/unsafe-|\*/);
      expect(r.headers.get('strict-transport-security')).toMatch(/max-age=\d{8}/);
      expect(r.headers.get('x-content-type-options')).toBe('nosniff');
      expect(r.headers.get('x-frame-options')).toBeTruthy();
      expect(r.headers.get('referrer-policy')).toBe('same-origin');
      expect(r.headers.get('access-control-allow-origin')).toBeNull();
    }
  });
  it('1.13 lệnh ghi từ trang khác (thiếu dấu của app) bị chặn dù có cookie; dữ liệu độc trả về dạng JSON', async () => {
    const x = new TrinhDuyet();
    await x.vao('chu');
    expect((await x.goi('POST', '/api/nhom-hang', { ten: 'Từ trang lạ' }, { 'x-ung-dung': '' })).ma).toBe(403);
    const ten = '<img src=x onerror=alert(1)>';
    const h = await x.goi('POST', '/api/hang-hoa', { ten, don_vi: 'cái', gia_ban: 1 });
    const r = await x.goi('GET', `/api/hang-hoa/${h.id}`);
    expect(r.ten).toBe(ten);
    expect(r.dau.get('content-type')).toContain('application/json');
    for (const f of readdirSync('web/src', { recursive: true }) as string[])
      if (/\.tsx?$/.test(f)) expect(readFileSync(`web/src/${f}`, 'utf8'), f).not.toMatch(/dangerouslySetInnerHTML|\.innerHTML\s*=|\beval\(|new Function\(/); // biome-ignore format: gọn
  });
  it('1.23 ảnh: giả đuôi, quá lớn, SVG có mã đều bị từ chối; ảnh thật trả về đúng loại, không cho chạy', async () => {
    const x = new TrinhDuyet();
    await x.vao('chu');
    const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64');
    const PNG = Buffer.from('89504e470d0a1a0a0000000d', 'hex');
    const gui = (anh: string) => x.goi('POST', '/api/hang-hoa', { ten: 'Có ảnh', don_vi: 'cái', gia_ban: 1, anh });
    for (const a of [
      `data:image/png;base64,${b64('<html><script>alert(1)</script>')}`,
      `data:image/svg+xml;base64,${b64('<svg onload="alert(1)"/>')}`,
      `data:text/html;base64,${b64('<script>')}`,
      `data:image/jpeg;base64,${b64(PNG)}`,
      `data:image/png;base64,${b64(Buffer.concat([PNG, Buffer.alloc(200_000)]))}`,
      'https://trang-la.example/a.png',
    ])
      expect((await gui(a)).ma, a.slice(0, 40)).toBe(400);
    const { id: h } = await gui(`data:image/png;base64,${b64(PNG)}`);
    const r = await m.app.request(`/api/hang-hoa/${h}/anh`, { headers: { cookie: x.ck, 'x-chi-nhanh': m.a } });
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });
  it('1.19 1.38 giới hạn tần suất mọi đường dẫn, trả 429 tiếng Việt; đường công khai có mức riêng và chỉ nhận gói dưới 8 KB', async () => {
    const it2 = await dung({ gioiHanPhut: 60 });
    try {
      const goi = (u: string, mang: string, init: RequestInit = {}) => it2.app.request(u, init, tuMay(mang));
      for (const u of ['/api/hang-hoa', '/', '/api/khong-co']) {
        const kq = [];
        for (let i = 0; i < 125; i++) kq.push((await goi(u, `10.2.0.${u.length}`)).status);
        expect(kq.at(-1), u).toBe(429);
      }
      let n = 0;
      for (const [d, muc] of Object.entries(CONG_KHAI)) {
        const [method, u] = d.split(' ') as [string, string];
        const init = { method, headers: { 'x-ung-dung': '1' }, body: method === 'GET' ? undefined : '{}' };
        const ma: number[] = [];
        for (let i = 0; i <= Math.min(muc, 60); i++) ma.push((await goi(u, `10.3.0.${n}`, init)).status);
        expect(
          ma.filter((x) => x === 429),
          d,
        ).toHaveLength(1);
        const cuoi = await goi(u, `10.3.0.${n}`, init);
        expect(((await cuoi.json()) as any).loi).toMatch(/quá nhanh/);
        expect(Number(cuoi.headers.get('retry-after'))).toBeGreaterThan(0);
        if (method === 'POST') expect((await goi(u, `10.4.0.${n}`, { ...init, body: JSON.stringify({ x: 'x'.repeat(9000) }) })).status).toBeOneOf([400, 401]); // biome-ignore format: gọn
        n++;
      }
      // Nhiều máy quầy chung một đường mạng: mỗi phiên có mức riêng.
      const vao = async (ten: string) => cookie(await it2.app.request('/api/dang-nhap', { method: 'POST', headers: { 'x-ung-dung': '1' }, body: JSON.stringify({ ten_dang_nhap: ten, mat_khau: MK }) }, tuMay('10.5.0.1'))); // biome-ignore format: gọn
      const [a, b] = [await vao('thungan'), await vao('thungan2')];
      const dau = (ck: string) => ({ headers: { cookie: ck, 'x-chi-nhanh': it2.a } });
      for (let i = 0; i < 61; i++) await goi('/api/toi', '10.5.0.1', dau(a));
      expect((await goi('/api/toi', '10.5.0.1', dau(a))).status).toBe(429);
      expect((await goi('/api/toi', '10.5.0.1', dau(b))).status).toBe(200);
    } finally {
      await it2.don();
    }
  });
  it('1.38 đường công khai không lộ dữ liệu bên trong và không lặp lại chữ người gửi', async () => {
    for (const d of Object.keys(CONG_KHAI)) {
      const [method, u] = d.split(' ') as [string, string];
      const doc = '<script>alert(9)</script>';
      const r = await m.app.request(`${u}?x=${encodeURIComponent(doc)}`, { method, headers: { 'x-ung-dung': '1' }, body: method === 'GET' ? undefined : JSON.stringify({ ten_dang_nhap: doc, mat_khau: doc, ma: doc, moi: `${doc}123456`, nguoi_dung_id: doc, pin: doc }) }, tuMay('10.6.0.1')); // biome-ignore format: gọn
      const chu = await r.text();
      expect(chu, d).not.toMatch(/<script|postgres|argon|node_modules|thungan|Khách/);
      expect(r.headers.get('content-type')).toContain('application/json');
    }
  });
  it('1.29 cấu hình sai thì không chạy, nói rõ bằng tiếng Việt', () => {
    const dungCH = {
      MOI_TRUONG: 'that',
      DATABASE_URL: 'postgres://app:mat-khau-dai-va-la-7788@db/app',
      KHOA_MA_HOA: '4f1c9ab2d3e47781a0b5c6d7e8f90123456789abcdef00112233445566778899',
    };
    expect(docCauHinh(dungCH)).toMatchObject({ moiTruong: 'that' });
    for (const [doi, cau] of [
      [{ KHOA_MA_HOA: undefined }, /Thiếu KHOA_MA_HOA/],
      [{ KHOA_MA_HOA: '0'.repeat(64) }, /KHOA_MA_HOA yếu/],
      [{ KHOA_MA_HOA: 'abc' }, /KHOA_MA_HOA yếu/],
      [{ DATABASE_URL: undefined }, /Thiếu DATABASE_URL/],
      [{ DATABASE_URL: 'postgres://postgres:postgres@db/app' }, /mật khẩu mặc định/],
      [{ DATABASE_URL: 'postgres://app:ngan@db/app' }, /dưới 12 ký tự/],
      [{ MOI_TRUONG: 'production' }, /MOI_TRUONG chỉ nhận/],
      [{ PORT: 'abc' }, /PORT/],
      [{ GIOI_HAN_PHUT: '0' }, /GIOI_HAN_PHUT/],
      [{ CANH_BAO_URL: 'http://a.b' }, /https/],
    ] as const)
      expect(() => docCauHinh({ ...dungCH, ...doi }), JSON.stringify(doi)).toThrow(cau);
  });
});

describe('dữ liệu cá nhân và nhật ký', () => {
  it('1.18 thủ kho chỉ thấy 3 số cuối điện thoại khách; lấy hơn 200 dòng cần quyền xuất và để lại nhật ký ở mọi đường có phân trang', async () => {
    const chu = await m.vao('chu');
    const kho = await m.vao('thukho');
    const kt = await m.vao('ketoan');
    const tn = await m.vao('thungan');
    const k = await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Khách có số', sdt: '0912345678' });
    // Đủ mọi quyền xem, chỉ thiếu quyền sửa khách và quyền xuất: quét mọi đường xem, không nơi nào lộ đủ số.
    const b = await bo(m);
    await m.db.q(`update vai_tro set quyen = $1 where ma = 'kho'`, [MOI_QUYEN.filter((q) => !['khach.sua', 'du_lieu.xuat'].includes(q))]);
    await chu.post('/api/ban-hang', { ...banMau(b), khach_id: k.id, thanh_toan: [] });
    b.n.khach = k.id;
    expect(JSON.stringify(await kho.get('/api/doi-tac?loai=khach'))).toContain('•••••••678');
    const lo: string[] = [];
    for (const d of moiDuong(m.app)) {
      if (CONG_KHAI[d] || !d.startsWith('GET')) continue;
      const { url } = await chuanBi(b, d);
      if (JSON.stringify((await kho.thu('GET', url)).body).includes('0912345678')) lo.push(d);
    }
    const { id: hd } = await chu.post('/api/ban-hang', { ...banMau(b), khach_id: k.id, thanh_toan: [] });
    if (JSON.stringify(await kho.get(`/api/chung-tu/${hd}`)).includes('0912345678')) lo.push('chi tiết hóa đơn');
    expect(lo).toEqual([]);
    expect(JSON.stringify(await kt.get('/api/doi-tac?loai=khach'))).toContain('0912345678');
    expect((await tn.thu('GET', '/api/doi-tac?loai=khach&co=201')).status).toBe(403);
    expect((await tn.thu('GET', '/api/doi-tac?loai=khach&co=200')).status).toBe(200);
    await kt.get('/api/doi-tac?loai=khach&co=5000');
    expect((await m.db.q(`select mo_ta from nhat_ky where viec = 'xuat_du_lieu' order by stt desc limit 1`))[0]!.mo_ta).toContain('/api/doi-tac');
    expect(k.id).toBeTruthy();
  });
  it('1.25 khách yêu cầu xóa: tên, số, địa chỉ biến mất ở mọi bảng; hóa đơn còn; khách còn nợ thì chưa xóa', async () => {
    const chu = await m.vao('chu');
    const h = await taoHang(chu, 'Hàng của khách', { gia_ban: 1000, ton_dau: 10 });
    const k = await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Trần Văn Quên', sdt: '0987000111', dia_chi: 'Ngõ Xóa Tên' });
    const ban = (tt: unknown[]) => chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: k.id, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }], thanh_toan: tt, giao: { nguoi_nhan: 'Trần Văn Quên', dia_chi: 'Ngõ Xóa Tên', sdt: '0987000111' } }); // biome-ignore format: gọn
    const hd = await ban([]);
    expect((await chu.thu('POST', `/api/doi-tac/${k.id}/xoa-du-lieu`, {})).status).toBe(409);
    await chu.post(`/api/doi-tac/${k.id}/thanh-toan`, { khoa_lap: khoa(), so_tien: 1000 });
    await chu.post(`/api/doi-tac/${k.id}/xoa-du-lieu`, {});
    for (const { t } of await m.db.q<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public'`))
      expect(await m.db.q(`select x::text as x from ${t} x where x::text ~ 'Trần Văn Quên|0987000111|Ngõ Xóa Tên' limit 1`), t).toEqual([]);
    expect((await chu.get(`/api/chung-tu/${hd.id}`)).tong).toBe(1000);
    // Số căn cước chỉ nằm ở hồ sơ khách, nhà cung cấp và nhân viên; thêm ở bảng khác phải xem lại cách giấu và cách xóa.
    expect(
      await m.db.q(
        `select table_name as t from information_schema.columns where table_schema = 'public' and column_name ~ 'cccd|cmnd|can_cuoc' order by 1`,
      ),
    ).toEqual([{ t: 'doi_tac' }, { t: 'nhan_vien' }]);
  });
  it('1.17 1.30 nhật ký nối băm: hủy hóa đơn, đổi giá, đổi quyền đều có người và giờ; sửa tay, xóa giữa, xóa cuối đều bị phát hiện', async () => {
    const chu = await m.vao('chu');
    const h = await taoHang(chu, 'Để hủy', { gia_ban: 1000, ton_dau: 10 });
    const hd = await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }], thanh_toan: tm(1000) });
    await chu.post(`/api/chung-tu/${hd.id}/huy`, HUY);
    await chu.put(`/api/hang-hoa/${h.id}`, { ten: 'Để hủy', ma: h.ma, don_vi: 'cái', gia_ban: 2000 });
    const nk = await m.db.q(`select viec, nguoi_dung_id, thoi_gian, mo_ta from nhat_ky order by stt desc limit 5`);
    expect(nk.find((x) => x.viec === 'huy')?.mo_ta ?? nk.map((x) => x.mo_ta).join()).toContain(HUY.ly_do);
    for (const x of nk) expect(x.nguoi_dung_id && x.thoi_gian).toBeTruthy();
    expect((await kiemNhatKy(m.db)).sai).toBeNull();
    for (const sql of ['update nhat_ky set mo_ta = mo_ta', 'delete from nhat_ky', 'truncate nhat_ky cascade'])
      await expect(m.db.q(sql), sql).rejects.toMatchObject({ code: 'P0S02' });
    // Kẻ có toàn quyền cơ sở dữ liệu tắt được chốt chặn, nhưng chuỗi băm vẫn tố cáo.
    const [gia] = await m.db.q('select * from nhat_ky where noi is not null order by noi offset 3 limit 1');
    await luiNgay(m.db, `update nhat_ky set mo_ta = 'sửa lén' where stt = $1`, [gia!.stt]);
    expect((await kiemNhatKy(m.db)).sai).toBe(gia!.stt);
    expect(await doiSoatHangNgay(m.db)).toMatchObject({ nhat_ky_sai: gia!.stt });
    expect((await suKien('nhat_ky_sai')).length).toBe(1);
    await luiNgay(m.db, `update nhat_ky set mo_ta = $2 where stt = $1`, [gia!.stt, gia!.mo_ta]);
    expect((await kiemNhatKy(m.db)).sai).toBeNull();
    const [cuoi] = await m.db.q('select * from nhat_ky order by noi desc limit 1');
    await m.db.q('create table giu_nk as select * from nhat_ky order by noi desc limit 1');
    await luiNgay(m.db, 'delete from nhat_ky where stt = $1', [cuoi!.stt]);
    expect((await kiemNhatKy(m.db)).sai).not.toBeNull();
    await luiNgay(m.db, 'insert into nhat_ky select * from giu_nk', []);
    expect((await kiemNhatKy(m.db)).sai).toBeNull();
  });
  it('sổ lệch hơn 100 chỗ: đếm đủ số chỗ, đưa ra 100 chỗ lệch nhiều nhất, báo chủ đúng chỗ nặng nhất', async () => {
    await m.db.q(
      `insert into doi_tac (loai, chi_nhanh_id, ma, ten, ten_tim, diem) select 'khach', $1, 'LECH' || g, 'Khách ' || g, 'khach ' || g, g from generate_series(1, 130) g`,
      [m.a],
    );
    try {
      const d = (await doiSoat(m.db, m.a)).find((x) => x.ma === 'diem')!;
      expect([d.so_lech, d.lech.length]).toEqual([130, 100]);
      expect([d.lech[0], d.lech[99]]).toEqual([130, 31].map((n) => ({ ten: `LECH${n}`, so_sach: String(n), chung_tu: '0' })));
      expect(await doiSoatHangNgay(m.db)).toMatchObject({ lech: 1 });
      expect((await suKien('doi_soat_lech')).map((x) => x.mo_ta).join()).toContain('lệch 130 chỗ, nhiều nhất là LECH130 (sổ 130, chứng từ 0)');
    } finally {
      await m.db.q(`delete from doi_tac where ma like 'LECH%'`);
    }
    expect((await doiSoat(m.db, m.a)).filter((x) => x.so_lech)).toEqual([]);
  });
  it('kiểm nhật ký đúng lúc cửa hàng đang ghi thì không báo động giả', async () => {
    const chu = await m.vao('chu');
    let lan = 0;
    // Cứ sau một câu lệnh của phép kiểm lại có một dòng nhật ký mới, như lúc đông khách.
    const dangBan = {
      ...m.db,
      q: async (sql: string, ts?: unknown[]) => {
        const r = await m.db.q(sql, ts);
        await chu.post('/api/doi-tac', { loai: 'khach', ten: `Khách ghi chen ${++lan}` });
        return r;
      },
    } as typeof m.db;
    const truoc = await kiemNhatKy(m.db);
    expect(await kiemNhatKy(dangBan)).toEqual(truoc);
    expect(lan).toBeGreaterThan(0);
    expect(await kiemNhatKy(m.db)).toEqual({ so_dong: truoc.so_dong + lan, sai: null });
  });
  it('3.12 dọn đồ hết hạn, không đụng nhật ký, chứng từ, sổ', async () => {
    const dem = async () =>
      (
        await m.db.q(
          'select (select count(*) from nhat_ky)::int as nk, (select count(*) from chung_tu)::int as ct, (select count(*) from the_kho)::int as tk',
        )
      )[0];
    await (await m.vao('chu')).post('/api/doi-tac', { loai: 'khach', ten: 'Để có phiên và lệnh đã ghi' });
    const truoc = await dem();
    await m.db.q(`update phien set het_han = now() - interval '1 day'`);
    await m.db.q(`update lenh_da_ghi set luc = now() - interval '8 days'`);
    await m.db.q(`insert into chan_thu values ('1.1.1.1', 1, now() - interval '3 days')`);
    await m.db.q('create table giu_cu as select * from nhat_ky where stt < 5');
    await luiNgay(m.db, `update nhat_ky set thoi_gian = now() - interval '9 years' where stt < 5`, []);
    const r = await donDep(m.db);
    await luiNgay(m.db, 'update nhat_ky k set thoi_gian = g.thoi_gian from giu_cu g where g.stt = k.stt', []);
    expect(r.phien).toBeGreaterThan(0);
    expect(r.lenh + r.chan_thu).toBeGreaterThan(0);
    expect(await dem()).toEqual(truoc);
    expect((await m.db.q('select count(*)::int as n from phien'))[0]!.n).toBe(0);
  });
});

it('1.11 không câu SQL nào ghép thẳng dữ liệu người gửi: mọi chỗ ghép chuỗi trong SQL đều nằm trong danh sách đã xem', () => {
  // Bắt mọi ${...} nằm trong chuỗi SQL. Biến được phép là mảnh câu do mã tự viết, không bao giờ là giá trị.
  const DUOC = /^([A-Z_]+$|k\.(sql|cot|tu|nhom|chiHang)\b|soBanDen\(l\)$|nen$|noi$|theo$|theo === '1'|gh$|[qhps]\.sql|gh\.sql|am\.sql|c\.req\.query\('tat_ca'\) \? ''|b\.loai$|tu(\.replace\([^)]*\))?|l\.sql|l2?\.sql|sx|mua|sql|trang\(c\)|bang|b\.ma|loai|ban\[[01]\]|CN\([^)]*\)|c\.sql|k\.(join|map)\(.*|Object\.keys\(.*|cot|dk|nen\(\)\.sql|t\.sql|x\.sql|phieu\(ban\)$|benKia$|hang$|cung$|goc$|cu$|l\.ts\.length( \+ 1)?$|PHEP\[o\.so_phep\]$|COT\.(join|map)\(.*|COT\[(b\.)?loai\]$|kho \? '' : 'y\.don_gia, |zCo\.parse\(c\.req\.query\('giao'\)\) === 'co' \? '' : 'not '|soBan\((hetNgay\(3\)|DEN)\)$|ky\('[a-z_.]+'\)$|tenNguoi\('(coalesce\()?[a-z_., ]+\)?'\)$|(phanKy|trongKy)\(TU, DEN\)$|hetNgay\(l\.ts\.push\(ngay\)\)$|NOI_GOP\(b\)$|sapXep\(c, |LOAI_(NHAP|XUAT)\.flatMap\(|cong(\(.*\))?$|coHang$|trong$|gia$|ton$|dau$|v\.sql$|loc\.sql$|\[\.\.\.o\.cot, |o\.(noi|nhom|xep|trang|duoi)$|mang(\('.*)?$|goi\('[a-z]'\)$|(phieu|don|di|k)$|a\.sql$|cuoi\('[a-z]+'\)$|DON_HEN_GIAO\('[a-z_]+'\)$|chi\('[a-z]'\)$|minh$|kho\[1\]$|NOI_NGUOI\('[a-z]'\)$|tatCa \? '' : 'where |DONG_VA_TRA\('(y\.id|\$1::uuid)'\)$|phan \? (l\.danhSo\(phan\.sql, \.\.\.phan\.ts\)|'[^'?$]*') : '[^'?$]*'$)/s; // biome-ignore format: gọn
  const la: string[] = [];
  for (const f of readdirSync('server', { recursive: true }) as string[]) {
    if (!f.endsWith('.ts')) continue;
    const s = readFileSync(`server/${f}`, 'utf8');
    for (const k of s.matchAll(/`[^`]*\b(select|insert into|update|delete from)\b[^`]*`/g)) {
      if (!/\b(from|into|set|values|select 1)\b/.test(k[0])) continue;
      for (const g of k[0].matchAll(/\$\{([^}]*)\}/g)) if (!DUOC.test(g[1]!.trim())) la.push(`${f}: ${g[1]}`);
    }
  }
  expect(la).toEqual([]);
});

it('1.12 địa chỉ đi lùi như /diem/../api bị từ chối, không lọt sang phần khác của app', async () => {
  const may = serve({ fetch: m.app.fetch, port: 0, hostname: '127.0.0.1' });
  await new Promise((xong) => may.once('listening', xong));
  // http.request gửi nguyên địa chỉ, còn fetch thì tự rút gọn trước.
  const goi = (path: string) =>
    new Promise<number>((xong, hong) => {
      request({ port: (may.address() as AddressInfo).port, path }, (r) => {
        r.resume();
        xong(r.statusCode!);
      })
        .on('error', hong)
        .end();
    });
  for (const x of ['/diem/../api/song', '/diem/%2e%2e/api/song', '/diem/.%2E/api/song', '/diem/..\\api/song', '/diem/./../api/song', '/diem/..?a=1'])
    expect(await goi(x), x).toBe(400);
  for (const x of ['/api/song', '/api/song?a=../b', '/api/song?tu=2026..']) expect(await goi(x), x).toBe(200);
  await new Promise((xong) => may.close(xong));
});

it('1.13 mở bằng http từ internet thì được đưa sang https, gửi mật khẩu bằng http thì bị từ chối', async () => {
  const x = await dung({ tinProxy: true });
  try {
    const goi = (method: string, url: string, dau: Record<string, string>) =>
      x.app.request(
        url,
        { method, headers: { host: 'tiem.example.vn', 'x-ung-dung': '1', ...dau }, body: method === 'POST' ? '{}' : undefined },
        tuMay('10.9.9.1'),
      );
    const http = { 'x-forwarded-proto': 'http' };
    const r = await goi('GET', '/hang-hoa?tim=a%20b', http);
    expect([r.status, r.headers.get('location')]).toEqual([301, 'https://tiem.example.vn/hang-hoa?tim=a%20b']);
    expect((await goi('GET', '//la.example.com/a', http)).headers.get('location')).toMatch(/^https:\/\/tiem\.example\.vn\//);
    expect((await goi('POST', '/api/dang-nhap', http)).status).toBe(403);
    expect((await goi('GET', '/', { ...http, host: 'tiem.example.vn/@la.example.com' })).status).toBe(403);
    // Qua https, và gọi thẳng trong máy chủ để kiểm sức khỏe, thì vẫn như cũ.
    expect((await goi('GET', '/api/song', { 'x-forwarded-proto': 'https' })).status).toBe(200);
    expect((await goi('GET', '/api/song', {})).status).toBe(200);
  } finally {
    await x.don();
  }
  // Không đứng sau máy trung gian thì đầu mục này do khách tự viết, không tin.
  expect((await m.app.request('/api/song', { headers: { 'x-forwarded-proto': 'http' } }, tuMay('10.9.9.2'))).status).toBe(200);
});
