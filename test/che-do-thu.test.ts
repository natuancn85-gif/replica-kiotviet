// Chế độ thử: nhận mật khẩu 123456 và không hỏi mã 6 số, chỉ mở trong mạng nhà hoặc mở từ mọi nơi. Mặc định là tắt.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { taoApp } from '../server/app.ts';
import { type CauHinh, docCauHinh } from '../server/cau-hinh.ts';
import { conMatKhauThu, dangNoiThat, docMangNha, doiCheDoThu } from '../server/che-do-thu.ts';
import { ma2Buoc, taoMatKhau } from '../server/mat-khau.ts';
import { biMat, CAU_HINH, cookie, dung, type May, MK } from './giup.ts';

const NHA = '113.161.7.9';
const LA = '27.72.1.1';
const THU = '123456';
let m: May;
let thu: ReturnType<typeof taoApp>;
let that: ReturnType<typeof taoApp>;
let mo: ReturnType<typeof taoApp>;
const cauHinh = (o: Partial<CauHinh> = {}): CauHinh => ({ ...CAU_HINH, moiTruong: 'that', tinProxy: true, gioiHanMay: true, ...o });
beforeAll(async () => {
  m = await dung();
  thu = taoApp(m.db, { cauHinh: cauHinh({ cheDoThu: 'nha', mangNha: docMangNha(NHA)! }) });
  that = taoApp(m.db, { cauHinh: cauHinh() });
  mo = taoApp(m.db, { cauHinh: cauHinh({ cheDoThu: 'mo' }) });
});
afterAll(() => m.don());
beforeEach(async () => {
  await m.db.q('delete from thiet_bi');
  await m.db.q('delete from su_kien');
  await m.db.q('delete from chan_thu');
  await m.db.q(`delete from thiet_lap where khoa = 'che_do_thu'`);
  await m.db.q('update nguoi_dung set ma2_bat = false, ma2_khoa = null, ma2_buoc = 0, ma2_sai = 0, pin = null, mat_khau = $1', [
    await taoMatKhau(MK),
  ]);
});

class Khach {
  ck = '';
  constructor(
    public app = thu,
    private ip: string | null = NHA,
  ) {}
  async goi(method: string, url: string, body?: unknown) {
    const r = await this.app.request(url, {
      method,
      headers: { 'x-ung-dung': '1', cookie: this.ck, ...(this.ip === null ? {} : { 'x-forwarded-for': this.ip, 'x-forwarded-proto': 'https' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    this.ck = cookie(r, this.ck);
    biMat(...this.ck.split('; ').map((x) => x.split('=')[1] ?? ''));
    return { ...((await r.json()) as any), ma: r.status };
  }
  vao = (ten: string, mk = MK, them: object = {}) => this.goi('POST', '/api/dang-nhap', { ten_dang_nhap: ten, mat_khau: mk, ...them });
  toi = async () => (await this.goi('GET', '/api/toi')).ma;
}

describe('khóa mạng nhà', () => {
  it('máy ngoài mạng nhà bị chặn ở mọi đường, kể cả khi tự khai địa chỉ nhà; máy trong nhà vào được', async () => {
    const hoi = (duong: string, xff?: string, method = 'GET') =>
      thu.request(duong, {
        method,
        headers: { 'x-ung-dung': '1', 'x-forwarded-proto': 'https', ...(xff === undefined ? {} : { 'x-forwarded-for': xff }) },
      });
    const duong = ['/', '/api/toi', '/api/may-nay', '/api/song', '/diem/abc', '/assets/a.js', '/API/song', '//api/song'];
    for (const xff of [LA, `${NHA}, ${LA}`, `${NHA},`, '', '10.0.0.5', '172.18.0.1', '127.0.0.1', 'unknown', `${NHA}:443`, '2405:4800::1'])
      for (const d of duong) expect((await hoi(d, xff)).status, `${d} từ "${xff}"`).toBe(403);
    for (const d of ['/api/dang-nhap', '/api/lam-moi', '/api/tien-ve/nhan']) expect((await hoi(d, LA, 'POST')).status, d).toBe(403);
    for (const xff of [NHA, `${LA}, ${NHA}`, `::ffff:${NHA}`]) expect((await hoi('/api/may-nay', xff)).status, xff).toBe(200);
    // Không qua máy trung gian nào: chỉ hỏi được app còn sống không.
    expect((await hoi('/api/song')).status).toBe(200);
    expect((await hoi('/api/san-sang')).status).toBe(200);
    expect(await (await hoi('/api/tien-ve/nhan', undefined, 'POST')).json()).not.toEqual({ loi: expect.stringContaining('mạng nhà') });
    for (const d of ['/', '/api/may-nay', '/api/toi', '/api/dang-nhap']) expect((await hoi(d)).status, d).toBe(403);
    const trang = await hoi('/', LA);
    expect(trang.headers.get('cache-control')).toBe('no-store');
    expect(await trang.text()).toContain('Mo-Lai-Mang-Nha');
    expect((await (await hoi('/api/toi', LA)).json()) as object).toEqual({ loi: expect.stringContaining('mạng nhà') });
    // Tắt thì không chặn ai.
    expect((await that.request('/api/may-nay', { headers: { 'x-forwarded-for': LA } })).status).toBe(200);
  });
  it('IPv6: cả nhà chung 64 bit đầu; địa chỉ riêng, viết sai hay để trống thì không nhận', () => {
    const nha = docMangNha(` ${NHA} , 2405:4800:12:34:aaaa::1`)!;
    expect(nha.check(NHA)).toBe(true);
    expect(nha.check('2405:4800:12:34:bbbb::9', 'ipv6')).toBe(true);
    expect(nha.check('2405:4800:12:35::1', 'ipv6')).toBe(false);
    for (const s of [
      '',
      ' , ',
      '10.0.0.1',
      '192.168.1.9',
      '172.20.0.1',
      '100.70.0.1',
      '127.0.0.1',
      '0.0.0.0',
      '::1',
      'fe80::1',
      'fd00::1',
      '::',
      `${NHA}/0`,
      'abc',
      `${NHA},x`,
    ])
      expect(docMangNha(s), s).toBeNull();
  });
  it('mặc định là tắt; bật mà thiếu địa chỉ mạng nhà thì máy chủ không chạy', () => {
    const env = {
      MOI_TRUONG: 'that',
      DATABASE_URL: 'postgres://app:mat-khau-dai-va-la-7788@db/app',
      KHOA_MA_HOA: '4f1c9ab2d3e47781a0b5c6d7e8f90123456789abcdef00112233445566778899',
      TIN_PROXY: '1',
    };
    for (const o of [{}, { CHE_DO_THU: '' }, { CHE_DO_THU: '', MANG_NHA: NHA }]) expect(docCauHinh({ ...env, ...o }).mangNha).toBeUndefined();
    expect(docCauHinh({ ...env, CHE_DO_THU: '1', MANG_NHA: NHA }).mangNha?.check(NHA)).toBe(true);
    expect(docCauHinh({ ...env, CHE_DO_THU: '1', MANG_NHA: NHA }).cheDoThu).toBe('nha');
    // Mở từ mọi nơi phải ghi hẳn chữ mo; địa chỉ nhà còn sót lại thì không dùng tới.
    for (const o of [{}, { MANG_NHA: NHA }]) {
      const ch = docCauHinh({ ...env, CHE_DO_THU: 'mo', ...o });
      expect([ch.cheDoThu, ch.mangNha]).toEqual(['mo', undefined]);
    }
    for (const o of [
      { CHE_DO_THU: '1' },
      { CHE_DO_THU: 'mo', TIN_PROXY: '0' },
      { CHE_DO_THU: '1', MANG_NHA: '192.168.1.1' },
      { CHE_DO_THU: '1', MANG_NHA: NHA, TIN_PROXY: '0' },
      { CHE_DO_THU: 'co', MANG_NHA: NHA },
    ])
      expect(() => docCauHinh({ ...env, ...o }), JSON.stringify(o)).toThrow(/CHE_DO_THU/);
  });
});

describe('đăng nhập lúc thử', () => {
  it('đổi được sang 123456, máy mới vào không hỏi mã nào, chủ được báo; hạn số máy vẫn giữ', async () => {
    const chu = new Khach();
    expect(await chu.vao('chu')).toMatchObject({ ma: 200, ok: true });
    // Chủ chưa cài mã hai bước cũng làm việc được.
    expect(await chu.goi('GET', '/api/toi')).toMatchObject({ ma: 200, che_do_thu: 'nha', can_ma2: false, nen_ma2: false });
    expect((await chu.goi('POST', '/api/doi-mat-khau', { cu: MK, moi: '1234567' })).ma).toBe(400);
    expect((await chu.goi('POST', '/api/doi-mat-khau', { cu: MK, moi: THU })).ma).toBe(200);
    await m.db.q(`update nguoi_dung set ma2_bat = true where vai_tro = 'chu'`);
    const hai = new Khach();
    expect(await hai.vao('chu', THU)).toMatchObject({ ma: 200, ok: true });
    expect(await hai.toi()).toBe(200);
    expect((await hai.vao('chu', '123457')).ma).toBe(401);
    expect(await m.db.q(`select 1 from su_kien where nang and mo_ta like '%dùng máy mới lúc đang thử%'`)).toHaveLength(2);
    // Nhân viên vẫn 2 máy, chủ 7 máy.
    for (const ma of [200, 200, 409]) expect((await new Khach().vao('thungan')).ma).toBe(ma);
    for (const ma of [200, 200, 200, 200, 200, 409]) expect((await new Khach().vao('chu', THU)).ma).toBe(ma);
    expect(await m.db.q(`select 1 from su_kien where mo_ta like '%mã hai bước%'`)).toEqual([]);
    // Vào nhanh bằng PIN cũng không hỏi mã.
    expect((await hai.goi('POST', '/api/toi/pin', { mat_khau: THU, pin: '285913' })).ma).toBe(200);
    const [n] = await m.db.q(`select id from nguoi_dung where ten_dang_nhap = 'chu'`);
    expect(await hai.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: n!.id, pin: '285913' })).toMatchObject({ ma: 200, ok: true });
  });
  it('chủ đặt 123456 cho nhân viên được; khi tắt thì cả hai nơi đều không nhận', async () => {
    const chu = new Khach();
    await chu.vao('chu');
    const nv = (ten: string) => ({
      ten_dang_nhap: ten,
      ten,
      vai_tro: 'thu_ngan',
      chi_nhanh: [{ id: m.a, vai_tro: null }],
      hoat_dong: true,
      mat_khau: THU,
    });
    expect((await chu.goi('POST', '/api/nguoi-dung', nv('nvthu'))).ma).toBe(200);
    expect((await new Khach().vao('nvthu', THU)).ma).toBe(200);
    await m.db.q(`update nguoi_dung set ma2_bat = true where vai_tro = 'chu'`);
    chu.app = that;
    expect((await chu.goi('POST', '/api/nguoi-dung', nv('nvthu2'))).ma).toBe(400);
    expect((await chu.goi('POST', '/api/doi-mat-khau', { cu: MK, moi: THU })).ma).toBe(400);
    await m.db.q(`update nguoi_dung set hoat_dong = false where ten_dang_nhap = 'nvthu'`);
  });
});

describe('tắt chế độ thử', () => {
  it('123456 không vào được nữa, phiên và PIN lúc thử bị bỏ, mã hai bước đã cài được hỏi lại', async () => {
    const chu = new Khach();
    await doiCheDoThu(m.db, 'nha');
    await doiCheDoThu(m.db, 'nha');
    expect(await m.db.q(`select 1 from su_kien where mo_ta like 'Bật chế độ thử%'`)).toHaveLength(1);
    await chu.vao('chu');
    const { khoa } = await chu.goi('POST', '/api/toi/ma2/bat-dau', { mat_khau: MK });
    biMat(khoa);
    const buoc = Math.floor(Date.now() / 30_000);
    expect((await chu.goi('POST', '/api/toi/ma2/bat', { ma: ma2Buoc(khoa, buoc) })).ma).toBe(200);
    await chu.goi('POST', '/api/toi/pin', { mat_khau: MK, pin: '285913' });
    const tn = new Khach();
    await tn.vao('thungan');
    await tn.goi('POST', '/api/doi-mat-khau', { cu: MK, moi: THU });
    expect(await conMatKhauThu(m.db)).toMatchObject([{ ten_dang_nhap: 'thungan' }]);

    await doiCheDoThu(m.db, undefined);
    for (const x of [chu, tn]) {
      x.app = that;
      expect(await x.toi()).toBe(401);
      expect((await x.goi('POST', '/api/lam-moi')).ma).toBe(401);
    }
    expect(await m.db.q('select 1 from nguoi_dung where pin is not null')).toEqual([]);
    expect(await tn.vao('thungan', THU)).toMatchObject({ ma: 403, loi: expect.stringContaining('chỉ dùng được lúc thử') });
    expect(await chu.vao('chu')).toMatchObject({ can_ma2: true });
    expect(await chu.vao('chu', MK, { ma2: ma2Buoc(khoa, buoc + 1) })).toMatchObject({ ok: true });
    // Máy lạ của nhân viên lại phải có mã chủ đọc.
    expect(await new Khach(that).vao('thungan2')).toMatchObject({ cho_ma_may: true });
    // Khởi động lại lần nữa thì không đuổi ai.
    await doiCheDoThu(m.db, undefined);
    expect(await chu.toi()).toBe(200);
  });
});

describe('mở từ mọi nơi', () => {
  const la = () => new Khach(mo, LA);
  it('máy ở mạng khác vào bằng 123456, không hỏi mã; hạn số máy và báo động máy mới vẫn giữ', async () => {
    await m.db.q(`update nguoi_dung set ma2_bat = true, mat_khau = $1 where vai_tro = 'chu'`, [await taoMatKhau(THU)]);
    const x = la();
    expect(await x.vao('chu', THU)).toMatchObject({ ma: 200, ok: true });
    expect(await x.goi('GET', '/api/toi')).toMatchObject({ ma: 200, che_do_thu: 'mo', can_ma2: false });
    for (const ma of [200, 200, 200, 200, 200, 200, 409]) expect((await la().vao('chu', THU)).ma).toBe(ma);
    expect(await m.db.q(`select 1 from su_kien where nang and mo_ta like '%dùng máy mới lúc đang thử%'`)).toHaveLength(7);
  });
  it('người lạ vào quyền chủ không khóa được chủ ở ngoài, không để lại đường vào', async () => {
    const x = la();
    await x.vao('chu');
    const nguoi = (ten: string, vai_tro: string) => ({ ten_dang_nhap: ten, ten, vai_tro, chi_nhanh: [{ id: m.a, vai_tro: null }], hoat_dong: true });
    const [chu] = await m.db.q(`select id from nguoi_dung where ten_dang_nhap = 'chu'`);
    const [tn] = await m.db.q(`select id from nguoi_dung where ten_dang_nhap = 'thungan'`);
    for (const [cach, duong, than] of [
      ['POST', '/api/doi-mat-khau', { cu: MK, moi: 'mat-khau-cua-nguoi-la' }],
      ['POST', '/api/toi/ma2/bat-dau', { mat_khau: MK }],
      ['POST', '/api/toi/ma2/tat', { mat_khau: MK }],
      ['POST', '/api/toi/zalo', { mat_khau: MK, khoa_bot: '123456789:abcdefghijklmnop' }],
      ['POST', '/api/toi/zalo/bo', { mat_khau: MK }],
      ['PUT', '/api/zalo/ket-noi', { ma_ung_dung: '1234567', khoa_ung_dung: 'x'.repeat(30), ma_lam_moi: 'y'.repeat(40) }],
      ['POST', '/api/tien-ve/cau-hinh/khoa', {}],
      ['PUT', '/api/tien-ve/cau-hinh', { kenh: 'sms', nguoi_gui: ['VCB'], khong_theo_doi: [], cho_phut: 15 }],
      ['POST', `/api/nguoi-dung/${tn!.id}/bo-ma2`, {}],
      ['POST', '/api/nguoi-dung', { ...nguoi('chu2', 'chu'), mat_khau: THU }],
      ['PUT', `/api/nguoi-dung/${tn!.id}`, nguoi('thungan', 'chu')],
      ['PUT', `/api/nguoi-dung/${chu!.id}`, nguoi('doiten', 'chu')],
    ] as const)
      expect(await x.goi(cach, duong, than), `${cach} ${duong}`).toMatchObject({ ma: 403, loi: expect.stringContaining('Đang mở thử') });
    // Việc thường ngày và đổi sang 123456 thì vẫn làm được.
    expect((await x.goi('GET', '/api/toi/zalo')).ma).not.toBe(403);
    expect((await x.goi('GET', '/api/tien-ve/cau-hinh')).ma).toBe(200);
    expect((await x.goi('POST', '/api/nguoi-dung', { ...nguoi('nvmo', 'thu_ngan'), mat_khau: THU })).ma).toBe(200);
    expect((await x.goi('POST', '/api/doi-mat-khau', { cu: MK, moi: THU })).ma).toBe(200);
    await m.db.q(`update nguoi_dung set hoat_dong = false where ten_dang_nhap = 'nvmo'`);
  });
  it('khóa về mạng nhà thì đăng xuất hết và gỡ máy nhận lúc mở, giữ máy có từ trước; tắt thì nêu tên tài khoản thêm lúc thử', async () => {
    const cu = new Khach(that);
    expect((await cu.vao('chu')).ma).toBe(200);
    await m.db.q(`update thiet_bi_nguoi set duyet_luc = now() - interval '1 day'`);
    await doiCheDoThu(m.db, 'nha');
    await doiCheDoThu(m.db, 'mo');
    const x = la();
    await x.vao('chu');
    expect(await x.toi()).toBe(200);
    await doiCheDoThu(m.db, 'mo');
    expect(await x.toi()).toBe(200);
    await m.db.q(`insert into nguoi_dung (ten_dang_nhap, ten, mat_khau, vai_tro) values ('nvla', 'Người lạ', 'x', 'thu_ngan')`);

    await doiCheDoThu(m.db, 'nha');
    x.app = that;
    expect(await x.toi()).toBe(401);
    expect(await m.db.q('select 1 from thiet_bi_nguoi where o_may is not null')).toHaveLength(1);
    // Máy vào lại lúc đã khóa về mạng nhà cũng phải xin mã khi hết thử.
    await x.vao('thungan');
    const trongNha = new Khach();
    expect((await trongNha.vao('thungan')).ma).toBe(200);
    await doiCheDoThu(m.db, undefined);
    trongNha.app = that;
    expect(await trongNha.vao('thungan')).toMatchObject({ cho_ma_may: true });
    expect(await m.db.q(`select 1 from su_kien where mo_ta like 'Tắt chế độ thử%nvla%'`)).toHaveLength(1);
    expect(await cu.vao('chu')).toMatchObject({ ma: 200, ok: true });
    await m.db.q(`delete from nguoi_dung where ten_dang_nhap = 'nvla'`);
  });
  it('đang nối Zalo gửi khách hay đọc tin ngân hàng thì báo để không mở', async () => {
    expect(await dangNoiThat(m.db)).toEqual([]);
    await m.db.q(`update cau_hinh_tien_ve set khoa = 'x', nguoi_gui = '{VCB}', kenh = 'sms'`);
    expect(await dangNoiThat(m.db)).toEqual(['đọc tin ngân hàng']);
    await m.db.q(`update cau_hinh_tien_ve set kenh = 'tat', khoa = ''`);
    await m.db.q(`update zalo_ket_noi set ma_lam_moi = 'x'`);
    expect(await dangNoiThat(m.db)).toEqual(['Zalo gửi khách']);
    await m.db.q(`update zalo_ket_noi set ma_lam_moi = ''`);
  });
});
