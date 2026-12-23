// Mỗi tài khoản chỉ vào được trên 2 máy đã duyệt, chủ cửa hàng 7 máy; máy lạ phải gõ mã chủ cửa hàng đọc cho; mã gửi qua Zalo Bot.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { datGocZalo } from '../server/bot-zalo.ts';
import { docCauHinh } from '../server/cau-hinh.ts';
import { donDep } from '../server/doi-soat.ts';
import { datNoiGhi } from '../server/ghi-may.ts';
import { ma2Buoc } from '../server/mat-khau.ts';
import { biMat, cookie, dung, type May, MK, tuMay } from './giup.ts';
import { KHOA_BOT, moZaloGia } from './zalo-gia.ts';

let m: May;
let z: Awaited<ReturnType<typeof moZaloGia>>;
let ip = 0;
beforeAll(async () => {
  m = await dung({ gioiHanMay: true });
  z = await moZaloGia();
  datGocZalo(z.goc);
  biMat(KHOA_BOT);
});
afterAll(async () => {
  datGocZalo();
  await z.dong();
  await m.don();
});
// Mỗi bài bắt đầu như cửa hàng mới: chưa ai có máy nào.
beforeEach(async () => {
  await m.db.q('delete from thiet_bi');
  await m.db.q('delete from su_kien');
  await m.db.q('delete from chan_thu');
  await m.db.q('delete from zalo_bot');
  await m.db.q('update nguoi_dung set ma2_bat = false, ma2_khoa = null, ma2_buoc = 0, ma2_sai = 0');
  z.da.gui.length = 0;
  z.da.den.length = 0;
  z.da.hong = false;
});

const CHROME = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0';
const DIEN_THOAI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Version/19.0 Safari/604.1';
class TrinhDuyet {
  ck = '';
  mang = `10.21.${++ip >> 8}.${ip & 255}`;
  constructor(private ua = CHROME) {}
  async goi(method: string, url: string, body?: unknown) {
    const r = await m.app.request(url, { method, headers: { 'x-ung-dung': '1', 'x-chi-nhanh': m.a, 'user-agent': this.ua, cookie: this.ck }, body: body === undefined ? undefined : JSON.stringify(body) }, tuMay(this.mang)); // biome-ignore format: gọn
    this.ck = cookie(r, this.ck);
    biMat(...this.ck.split('; ').map((x) => x.split('=')[1] ?? ''));
    const goc = (await r.json()) as any;
    return { ...goc, goc, ma: r.status, chu: JSON.stringify(goc) };
  }
  vao = (ten: string, mk = MK, them: object = {}) => this.goi('POST', '/api/dang-nhap', { ten_dang_nhap: ten, mat_khau: mk, ...them });
  toi = async () => (await this.goi('GET', '/api/toi')).ma;
  goMa = async (ten: string, ma: string) => this.goi('POST', '/api/may-moi/ma', { nguoi_dung_id: await id(ten), ma });
}
const id = async (ten: string) => (await m.db.q('select id from nguoi_dung where ten_dang_nhap = $1', [ten]))[0]!.id as string;
/** Thêm máy đã duyệt thẳng vào cơ sở dữ liệu cho tới khi tài khoản có đủ `so` máy. */
const lapDay = async (ten: string, so: number) => {
  const nguoi = await id(ten);
  for (let o = 1; o <= so; o++)
    await m.db.q(
      `with b as (insert into thiet_bi (bam, ten) select $1, 'Máy đã duyệt' where not exists (select 1 from thiet_bi_nguoi where nguoi_dung_id = $2 and o_may = $3) returning id)
       insert into thiet_bi_nguoi (thiet_bi_id, nguoi_dung_id, o_may) select id, $2, $3 from b`,
      [randomUUID(), nguoi, o],
    );
};
const chuVao = async () => {
  const chu = new TrinhDuyet();
  expect(await chu.vao('chu')).toMatchObject({ ma: 200, ok: true });
  return chu;
};
const dsXin = async (chu: TrinhDuyet) => (await chu.goi('GET', '/api/may/xin')).goc as { ten: string; ma: string; may: string; nguoi: string; thietBi: string; toi_da: number; du_may: boolean }[]; // biome-ignore format: gọn
const sai = (ma: string) => (ma === '000000' ? '111111' : '000000');
/** Vào một máy mới và gõ mã chủ đọc cho. */
const them = async (chu: TrinhDuyet, ten: string, ua?: string) => {
  const x = new TrinhDuyet(ua);
  expect(await x.vao(ten)).toMatchObject({ ma: 200, cho_ma_may: true });
  const [xin] = await dsXin(chu);
  expect(await x.goMa(ten, xin!.ma)).toMatchObject({ ma: 200, ok: true });
  return x;
};

describe('máy lạ', () => {
  it('đúng mật khẩu vẫn chưa vào được; gõ đúng mã chủ đọc cho thì vào, lần sau không hỏi mã', async () => {
    const chu = await chuVao();
    const x = new TrinhDuyet();
    const r = await x.vao('thungan');
    expect(r).toMatchObject({ ma: 200, cho_ma_may: true, da_gui_zalo: false });
    expect(r.ok).toBeUndefined();
    expect(x.ck).not.toMatch(/phien=|lam_moi=/);
    expect(await x.toi()).toBe(401);
    const [xin] = await dsXin(chu);
    expect(xin).toMatchObject({ ten: 'thungan', may: 'Windows, Chrome', du_may: false });
    expect(xin!.ma).toMatch(/^\d{6}$/);
    // Mã không bao giờ đi về phía máy đang xin, và không nằm rõ trong cơ sở dữ liệu.
    expect(r.chu).not.toContain(xin!.ma);
    for (const { t } of await m.db.q<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public'`))
      expect(await m.db.q(`select 1 from ${t} x where to_jsonb(x)::text ~ ('"' || $1 || '"') limit 1`, [xin!.ma]), t).toEqual([]);
    expect((await x.goMa('thungan', sai(xin!.ma))).loi).toMatch(/còn 4 lần/);
    expect((await x.goMa('thungan', xin!.ma)).ma).toBe(200);
    expect(await x.toi()).toBe(200);
    expect(await dsXin(chu)).toEqual([]);
    await x.goi('POST', '/api/dang-xuat');
    expect(await x.vao('thungan')).toMatchObject({ ma: 200, ok: true });
    expect(await x.toi()).toBe(200);
  });
  it('mã của máy này không dùng được cho máy khác hay người khác; mã đã dùng không dùng lại được', async () => {
    const chu = await chuVao();
    const [a, b] = [new TrinhDuyet(), new TrinhDuyet(DIEN_THOAI)];
    await a.vao('thungan');
    const maA = (await dsXin(chu))[0]!.ma;
    await b.vao('thungan2');
    const maB = (await dsXin(chu)).find((x) => x.ten === 'thungan2')!.ma;
    if (maA !== maB) expect((await b.goMa('thungan2', maA)).ma).toBe(401);
    expect((await a.goMa('thungan2', maB)).ma).toBe(401);
    expect((await new TrinhDuyet().goMa('thungan', maA)).ma).toBe(401);
    expect((await a.goMa('thungan', maA)).ma).toBe(200);
    expect((await a.goMa('thungan', maA)).ma).toBe(401);
    expect((await b.goMa('thungan2', maB)).ma).toBe(200);
  });
  it('dò mã: 5 lần thì mã hỏng, 15 lần một giờ thì tài khoản dừng nhận mã dù đổi máy; gửi dồn dập cũng không hơn', async () => {
    const chu = await chuVao();
    const x = new TrinhDuyet();
    await x.vao('thungan');
    const { ma } = (await dsXin(chu))[0]!;
    const kq = await Promise.all(Array.from({ length: 20 }, () => x.goMa('thungan', sai(ma))));
    expect(kq.filter((r) => /Mã chưa đúng/.test(r.loi))).toHaveLength(5);
    expect((await x.goMa('thungan', ma)).ma).toBe(401);
    expect(await dsXin(chu)).toEqual([]);
    expect((await x.goi('POST', '/api/may-moi/gui-lai', { nguoi_dung_id: await id('thungan') })).ma).toBe(200);
    for (let i = 0; i < 2; i++) {
      const y = new TrinhDuyet();
      await y.vao('thungan');
      const cua = (await dsXin(chu))[0]!.ma;
      for (let j = 0; j < 5; j++) await y.goMa('thungan', sai(cua));
    }
    expect((await new TrinhDuyet().vao('thungan')).ma).toBe(429);
    const moi = (await dsXin(chu)).find((d) => d.ten === 'thungan')!.ma;
    expect((await x.goMa('thungan', moi)).ma).toBe(429);
    // Người khác không bị ảnh hưởng.
    await them(chu, 'thungan2');
  });
  it('mã hết hạn sau 15 phút thì xin mã mới ngay trên máy đó; quá 30 phút phải đăng nhập lại', async () => {
    const chu = await chuVao();
    const x = new TrinhDuyet();
    await x.vao('thungan');
    const { ma } = (await dsXin(chu))[0]!;
    const [h] = await m.db.q('select extract(epoch from ma_xin_het - now())::int as s from thiet_bi_nguoi where ma_xin is not null');
    expect(h!.s).toBeGreaterThan(880);
    expect(h!.s).toBeLessThanOrEqual(900);
    await m.db.q(`update thiet_bi_nguoi set ma_xin_het = now() - interval '1 second' where ma_xin is not null`);
    expect((await x.goMa('thungan', ma)).ma).toBe(401);
    expect(await dsXin(chu)).toEqual([]);
    const gui = async (t = x) => (await t.goi('POST', '/api/may-moi/gui-lai', { nguoi_dung_id: await id('thungan') })).ma;
    expect(await gui()).toBe(200);
    // Người chưa gõ đúng mật khẩu thì không xin mã được.
    expect(await gui(new TrinhDuyet())).toBe(401);
    expect((await x.goMa('thungan', (await dsXin(chu))[0]!.ma)).ma).toBe(200);
    const y = new TrinhDuyet();
    await y.vao('thungan');
    await m.db.q(`update thiet_bi_nguoi set xin_luc = now() - interval '31 minutes' where ma_xin is not null`);
    expect(await gui(y)).toBe(401);
  });
  it('đổi mật khẩu, khóa tài khoản trong lúc máy lạ đang chờ: mã cũ hết dùng được', async () => {
    const chu = await chuVao();
    const x = await them(chu, 'thungan');
    const la = new TrinhDuyet();
    await la.vao('thungan');
    const { ma } = (await dsXin(chu))[0]!;
    expect((await x.goi('POST', '/api/doi-mat-khau', { cu: MK, moi: MK })).ma).toBe(200);
    expect((await la.goMa('thungan', ma)).ma).toBe(401);
    expect(await x.toi()).toBe(200);
    await la.vao('thungan');
    const lai = (await dsXin(chu))[0]!.ma;
    const tt = { ten_dang_nhap: 'thungan', ten: 'thungan', vai_tro: 'thu_ngan', chi_nhanh: [m.a] };
    const uid = await id('thungan');
    expect((await chu.goi('PUT', `/api/nguoi-dung/${uid}`, { ...tt, hoat_dong: false })).ma).toBe(200);
    expect((await la.goMa('thungan', lai)).ma).toBe(401);
    await chu.goi('PUT', `/api/nguoi-dung/${uid}`, { ...tt, hoat_dong: true });
    // Khóa tài khoản thì trả lại cả hai chỗ.
    expect(await x.vao('thungan')).toMatchObject({ cho_ma_may: true });
  });
  it('chủ đặt lại mật khẩu cho nhân viên: phiên rơi, PIN hỏng, nhưng máy đã duyệt không phải xin lại', async () => {
    const chu = await chuVao();
    const x = await them(chu, 'thungan2');
    await x.goi('POST', '/api/toi/pin', { mat_khau: MK, pin: '285913' });
    const tt = { ten_dang_nhap: 'thungan2', ten: 'thungan2', vai_tro: 'thu_ngan', chi_nhanh: [m.a], mat_khau: MK };
    expect((await chu.goi('PUT', `/api/nguoi-dung/${await id('thungan2')}`, tt)).ma).toBe(200);
    expect(await x.toi()).toBe(401);
    expect((await x.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: await id('thungan2'), pin: '285913' })).ma).toBe(401);
    expect(await x.vao('thungan2')).toMatchObject({ ok: true });
  });
  it('tài khoản bật mã hai bước: thiếu mã hai bước thì chưa được xin máy', async () => {
    const chu = await chuVao();
    const x = await them(chu, 'ketoan');
    const { khoa: k } = await x.goi('POST', '/api/toi/ma2/bat-dau', { mat_khau: MK });
    biMat(k);
    const buoc = Math.floor(Date.now() / 30_000);
    expect((await x.goi('POST', '/api/toi/ma2/bat', { ma: ma2Buoc(k, buoc) })).ma).toBe(200);
    const la = new TrinhDuyet();
    expect(await la.vao('ketoan')).toMatchObject({ can_ma2: true });
    expect(await dsXin(chu)).toEqual([]);
    expect(await la.vao('ketoan', MK, { ma2: ma2Buoc(k, buoc + 1) })).toMatchObject({ cho_ma_may: true });
    expect((await la.goMa('ketoan', (await dsXin(chu))[0]!.ma)).ma).toBe(200);
  });
  it('chủ gõ đúng mã hai bước thì vào máy mới luôn, chỉ một lần hỏi mã; tối đa 7 máy và vẫn được báo', async () => {
    const chu = await chuVao();
    const { khoa: k } = await chu.goi('POST', '/api/toi/ma2/bat-dau', { mat_khau: MK });
    biMat(k);
    const buoc = Math.floor(Date.now() / 30_000);
    expect((await chu.goi('POST', '/api/toi/ma2/bat', { ma: ma2Buoc(k, buoc) })).ma).toBe(200);
    const maMoi = async () => {
      await m.db.q('update nguoi_dung set ma2_buoc = 0');
      return { ma2: ma2Buoc(k) };
    };
    const hai = new TrinhDuyet(DIEN_THOAI);
    expect(await hai.vao('chu')).toMatchObject({ can_ma2: true });
    expect(await hai.vao('chu', MK, { ma2: '000000' })).toMatchObject({ ma: 401 });
    expect(await hai.vao('chu', MK, await maMoi())).toMatchObject({ ok: true });
    expect(await hai.toi()).toBe(200);
    expect(await dsXin(chu)).toEqual([]);
    expect(await m.db.q(`select 1 from su_kien where nang and mo_ta like '%dùng máy mới bằng mã hai bước%'`)).toHaveLength(1);
    // Đủ bảy máy, máy nào cũng đang dùng được.
    const them5 = Array.from({ length: 5 }, () => new TrinhDuyet());
    for (const x of them5) expect(await x.vao('chu', MK, { ...(await maMoi()), duy_tri: true })).toMatchObject({ ok: true });
    for (const x of [chu, hai, ...them5]) expect(await x.toi()).toBe(200);
    // Máy có chọn Duy trì đăng nhập: phiên dài 30 ngày, và lấy mã vào mới được khi mã cũ hết hạn.
    expect(await m.db.q(`select 1 from phien where duy_tri and het_han > now() + interval '29 days'`)).toHaveLength(5);
    await m.db.q(`update phien set vao_het = now() - interval '1 minute', het_han = het_han - interval '20 days' where duy_tri`);
    for (const x of them5) {
      expect(await x.toi()).toBe(401);
      expect((await x.goi('POST', '/api/lam-moi')).ma).toBe(200);
      expect(await x.toi()).toBe(200);
    }
    // Máy thứ tám: không hỏi mã duyệt, nói rõ phải gỡ một máy. Gỡ xong thì vào được.
    const ba = new TrinhDuyet();
    const du = await ba.vao('chu', MK, await maMoi());
    expect(du.ma).toBe(409);
    expect(du.chu).toContain('gỡ một máy cũ');
    expect(await ba.toi()).toBe(401);
    // Bị chặn thì chủ vẫn được báo, và không bị ngập khi thử nhiều lần.
    const chan = () => m.db.q(`select mo_ta from su_kien where nang and mo_ta like '%bị chặn vì đã đủ 7 máy%'`);
    expect(await chan()).toHaveLength(1);
    for (let i = 0; i < 7; i++) expect((await ba.vao('chu', MK, await maMoi())).ma).toBe(409);
    expect(await chan()).toHaveLength(5);
    expect(await m.db.q(`select 1 from su_kien where mo_ta like '%từ hơn 5 máy trong một giờ%'`)).toHaveLength(1);
    const may = (await chu.goi('GET', '/api/may')).dung.find((d: any) => d.may.includes('iPhone'));
    expect((await chu.goi('POST', '/api/may/go', { nguoi: may.nguoi, thietBi: may.thietBi })).ma).toBe(200);
    expect(await ba.vao('chu', MK, await maMoi())).toMatchObject({ ok: true });
    expect(await hai.toi()).toBe(401);
    // Máy đang chờ mã duyệt từ trước khi bật hai bước thì cũng vào luôn, không còn chờ nữa.
    await m.db.q('delete from thiet_bi_nguoi where thiet_bi_id <> $1', [
      (await chu.goi('GET', '/api/may')).dung.find((d: any) => d.la_may_nay).thietBi,
    ]);
    await m.db.q('update nguoi_dung set ma2_bat = false');
    expect(await ba.vao('chu')).toMatchObject({ cho_ma_may: true });
    await m.db.q(`update nguoi_dung set ma2_bat = true where ten_dang_nhap = 'chu'`);
    expect(await ba.vao('chu', MK, await maMoi())).toMatchObject({ ok: true });
    expect(await dsXin(chu)).toEqual([]);
  });
  it('một tài khoản giữ nhiều nhất 5 máy đang xin', async () => {
    const chu = await chuVao();
    for (let i = 0; i < 8; i++) await new TrinhDuyet().vao('thungan');
    expect(await dsXin(chu)).toHaveLength(5);
  });
});

describe('hai máy', () => {
  it('đủ 2 máy thì mã đúng cũng chưa vào được; chủ gỡ một máy thì vào được, máy bị gỡ rơi ngay kể cả PIN', async () => {
    const chu = await chuVao();
    const mot = await them(chu, 'thungan');
    const hai = await them(chu, 'thungan', DIEN_THOAI);
    await mot.goi('POST', '/api/toi/pin', { mat_khau: MK, pin: '285913' });
    const uid = await id('thungan');
    const ba = new TrinhDuyet();
    await ba.vao('thungan');
    const [xin] = await dsXin(chu);
    expect(xin!.du_may).toBe(true);
    const r = await ba.goMa('thungan', xin!.ma);
    expect([r.ma, r.loi]).toEqual([409, expect.stringContaining('đủ 2 máy')]);
    expect(await ba.toi()).toBe(401);
    const { dung: ds, toi_da } = await chu.goi('GET', '/api/may');
    expect(toi_da).toBe(2);
    expect(xin!.toi_da).toBe(2);
    const cua = ds.filter((d: any) => d.nguoi === uid);
    expect(cua.map((d: any) => d.may)).toEqual(['Windows, Chrome', 'iPhone, iPad, Safari']);
    expect((await chu.goi('POST', '/api/may/go', { nguoi: uid, thietBi: cua[0].thietBi })).ma).toBe(200);
    expect(await mot.toi()).toBe(401);
    expect((await mot.goi('POST', '/api/lam-moi')).ma).toBe(401);
    expect((await mot.goi('GET', '/api/may-nay')).goc).toEqual([]);
    expect((await mot.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: uid, pin: '285913' })).ma).toBe(401);
    expect(await hai.toi()).toBe(200);
    expect((await ba.goMa('thungan', xin!.ma)).ma).toBe(200);
    expect(await mot.vao('thungan')).toMatchObject({ cho_ma_may: true });
  });
  it('nhiều máy cùng gõ mã một lúc cũng chỉ hai máy vào; cơ sở dữ liệu cũng chặn trùng chỗ và chỗ thứ tám', async () => {
    const chu = await chuVao();
    const may = Array.from({ length: 5 }, () => new TrinhDuyet());
    const ma: string[] = [];
    for (const x of may) {
      await x.vao('thungan');
      ma.push((await dsXin(chu))[0]!.ma);
    }
    const kq = await Promise.all(may.map((x, i) => x.goMa('thungan', ma[i]!)));
    expect(kq.map((r) => r.ma).sort()).toEqual([200, 200, 409, 409, 409]);
    await expect(m.db.q('update thiet_bi_nguoi set o_may = 8 where o_may is null')).rejects.toMatchObject({ code: '23514' });
    await expect(m.db.q('update thiet_bi_nguoi set o_may = 1 where o_may is null')).rejects.toMatchObject({ code: '23505' });
  });
  it('phiên đang mở trên máy chưa duyệt không dùng được, dù cookie còn hạn', async () => {
    const chu = await chuVao();
    const x = await them(chu, 'thungan');
    await m.db.q('update thiet_bi_nguoi set o_may = null where nguoi_dung_id = $1', [await id('thungan')]);
    expect(await x.toi()).toBe(401);
    expect((await x.goi('POST', '/api/lam-moi')).ma).toBe(401);
  });
  it('đăng xuất từ xa thì máy vẫn giữ chỗ nhưng mất PIN; máy cũ lâu không dùng không bị dọn mất chỗ', async () => {
    const chu = await chuVao();
    const x = await them(chu, 'thungan');
    await x.goi('POST', '/api/toi/pin', { mat_khau: MK, pin: '285913' });
    const uid = await id('thungan');
    const [p] = await m.db.q('select id from phien where nguoi_dung_id = $1', [uid]);
    expect((await chu.goi('POST', `/api/toi/phien/${p!.id}/dang-xuat`)).ma).toBe(200);
    expect((await x.goi('POST', '/api/dang-nhap-pin', { nguoi_dung_id: uid, pin: '285913' })).ma).toBe(401);
    await m.db.q(`update thiet_bi set dung_luc = now() - interval '400 days'`);
    const cho = new TrinhDuyet();
    await cho.vao('thukho');
    await m.db.q(`update thiet_bi_nguoi set xin_luc = now() - interval '2 days' where xin_luc is not null`);
    expect(await donDep(m.db)).toMatchObject({ may: 0, may_cho: 1 });
    expect(await x.vao('thungan')).toMatchObject({ ok: true });
  });
  it('chép dấu nhận máy sang máy khác: hai bên không cùng dùng được, và chủ nhận báo', async () => {
    const chu = await chuVao();
    const goc = await them(chu, 'thungan');
    const chep = new TrinhDuyet(DIEN_THOAI);
    chep.ck = goc.ck;
    expect(await chep.vao('thungan')).toMatchObject({ ok: true });
    expect(await goc.toi()).toBe(401);
    expect((await goc.goi('POST', '/api/lam-moi')).ma).toBe(401);
    const bao = async () => (await m.db.q(`select mo_ta from su_kien where nang and mo_ta like '%dấu nhận máy cũ%'`)).length;
    // Khác loại máy thì báo ngay, không đợi máy gốc vào lại.
    const khac = await m.db.q(`select mo_ta from su_kien where nang and mo_ta like '%nhưng từ iPhone%'`);
    expect(khac).toHaveLength(1);
    expect(await goc.vao('thungan')).toMatchObject({ ok: true });
    expect(await bao()).toBe(1);
    expect(await chep.toi()).toBe(401);
    expect(await chep.vao('thungan')).toMatchObject({ cho_ma_may: true });
  });
  it('dấu cũ từ máy cùng loại: trong một phút là rớt mạng, không báo động; muộn hơn thì báo chủ', async () => {
    const chu = await chuVao();
    const x = await them(chu, 'thungan');
    const bao = async () =>
      (await m.db.q<{ nang: boolean }>(`select nang from su_kien where mo_ta like '%dấu nhận máy cũ%' order by stt`)).map((r) => r.nang);
    const truoc = await bao();
    // Rớt mạng: máy chủ đã đổi dấu mà trình duyệt không nhận được.
    for (const phut of [0, 2, 0, 0]) {
      const cu = x.ck;
      await x.vao('thungan');
      x.ck = cu;
      await m.db.q('update thiet_bi set dung_luc = dung_luc - make_interval(mins => $1)', [phut]);
      expect(await x.vao('thungan')).toMatchObject({ ok: true });
      expect(await x.toi()).toBe(200);
    }
    expect((await bao()).slice(truoc.length)).toEqual([false, true, false, true]); // Lần rớt mạng thứ ba trong một giờ thì báo.
  });
  it('bấm Đăng nhập hai lần liền: trả lời tới trước hay sau thì máy vẫn giữ được dấu, không báo động', async () => {
    const chu = await chuVao();
    const x = await them(chu, 'thungan');
    const [dau] = await m.db.q('select max(stt) as s from su_kien');
    for (let i = 0; i < 2; i++) {
      const hai = [0, 1].map(() => Object.assign(new TrinhDuyet(), { ck: x.ck }));
      for (const h of await Promise.all(hai.map(async (h) => ((await h.vao('thungan')).ok ? h : undefined)))) expect(h).toBeDefined();
      x.ck = hai[i % 2]!.ck;
      expect(await x.vao('thungan')).toMatchObject({ ok: true });
    }
    expect(await m.db.q('select mo_ta from su_kien where nang and stt > $1', [dau!.s])).toEqual([]);
  });
  it('máy chỉ phải xóa dữ liệu đã lưu khi bị gỡ, bị đăng xuất từ xa hay tài khoản bị khóa; phiên hết hạn thì không', async () => {
    const chu = await chuVao();
    const uid = await id('thungan');
    const hoi = async (x: TrinhDuyet, nguoi = uid) => {
      const r = await m.app.request(
        '/api/lam-moi',
        { method: 'POST', headers: { 'x-ung-dung': '1', 'x-nguoi': nguoi, cookie: x.ck } },
        tuMay(x.mang),
      );
      return [r.status, ((await r.json()) as { xoa_luu?: boolean }).xoa_luu];
    };
    const x = await them(chu, 'thungan');
    await m.db.q('delete from phien where nguoi_dung_id = $1', [uid]);
    expect(await hoi(x)).toEqual([401, false]);
    expect(await hoi(x, 'khong-phai-ma')).toEqual([401, false]);
    // Đăng xuất từ xa, rồi chủ đặt lại mật khẩu: vẫn phải xóa. Vào lại được thì thôi.
    await x.vao('thungan');
    const [p] = await m.db.q('select id from phien where nguoi_dung_id = $1', [uid]);
    expect((await chu.goi('POST', `/api/toi/phien/${p!.id}/dang-xuat`)).ma).toBe(200);
    const tt = { ten_dang_nhap: 'thungan', ten: 'thungan', vai_tro: 'thu_ngan', chi_nhanh: [m.a] };
    await chu.goi('PUT', `/api/nguoi-dung/${uid}`, { ...tt, mat_khau: MK });
    expect(await hoi(x)).toEqual([401, true]);
    expect(await x.vao('thungan')).toMatchObject({ ok: true });
    await m.db.q('delete from phien where nguoi_dung_id = $1', [uid]);
    expect(await hoi(x)).toEqual([401, false]);
    await chu.goi('PUT', `/api/nguoi-dung/${uid}`, { ...tt, hoat_dong: false });
    expect(await hoi(x)).toEqual([401, true]);
    await chu.goi('PUT', `/api/nguoi-dung/${uid}`, { ...tt, hoat_dong: true });
    // Máy dùng chung: gỡ một người thì chỉ dữ liệu người đó để lại mới phải xóa.
    const y = await them(chu, 'thungan2');
    await y.goi('POST', '/api/dang-xuat');
    const u2 = await id('thungan2');
    const [d] = await m.db.q('select thiet_bi_id as t from thiet_bi_nguoi where nguoi_dung_id = $1 and o_may is not null', [u2]);
    await m.db.q('insert into thiet_bi_nguoi (thiet_bi_id, nguoi_dung_id, o_may) values ($1,$2,1)', [d!.t, uid]);
    await chu.goi('POST', '/api/may/go', { nguoi: u2, thietBi: d!.t });
    expect(await hoi(y, u2)).toEqual([401, true]);
    expect(await hoi(y, uid)).toEqual([401, false]);
  });
  it('mỗi lần vào, máy được gia hạn dấu nhận ra máy thêm một năm', async () => {
    const chu = await chuVao();
    const x = await them(chu, 'thungan');
    const r = await m.app.request('/api/dang-nhap', { method: 'POST', headers: { 'x-ung-dung': '1', cookie: x.ck }, body: JSON.stringify({ ten_dang_nhap: 'thungan', mat_khau: MK }) }, tuMay('10.22.0.1')); // biome-ignore format: gọn
    expect(r.headers.getSetCookie().find((c) => c.startsWith('may='))).toContain('Max-Age=31536000');
  });
});

describe('chủ cửa hàng', () => {
  it('chủ chưa bật hai bước: máy lạ vẫn chờ mã duyệt, 7 máy là đủ; nhiều máy tranh một chỗ thì chỉ một máy vào', async () => {
    const chu = await chuVao();
    await lapDay('chu', 6);
    const may = Array.from({ length: 4 }, () => new TrinhDuyet());
    const ma: string[] = [];
    for (const x of may) {
      expect(await x.vao('chu')).toMatchObject({ cho_ma_may: true });
      ma.push((await dsXin(chu))[0]!.ma);
    }
    expect((await dsXin(chu))[0]).toMatchObject({ du_may: false, toi_da: 7 });
    const kq = await Promise.all(may.map((x, i) => x.goMa('chu', ma[i]!)));
    expect(kq.map((r) => r.ma).sort()).toEqual([200, 409, 409, 409]);
    expect(kq.find((r) => r.ma === 409)!.loi).toContain('đủ 7 máy');
    expect((await dsXin(chu))[0]).toMatchObject({ du_may: true });
    expect(await chu.goi('GET', '/api/may')).toMatchObject({ toi_da: 2, toi_da_chu: 7 });
  });
  it('chủ đổi sang vai trò khác thì chỉ giữ 2 máy dùng gần nhất, máy còn lại rơi ngay', async () => {
    const chu = await chuVao();
    await m.db.q(`update nguoi_dung set vai_tro = 'chu' where ten_dang_nhap = 'quanly'`);
    const may = [];
    for (let i = 0; i < 4; i++) may.push(await them(chu, 'quanly'));
    expect(await Promise.all(may.map((x) => x.toi()))).toEqual([200, 200, 200, 200]);
    // Máy đầu gõ mật khẩu lâu nhất nhưng vẫn giữ phiên mỗi ngày: phải tính là đang dùng, và màn An ninh ghi đúng ngày.
    const nguoi = await id('quanly');
    const lui = (o: number[], ngay: number) =>
      m.db.q('update thiet_bi set dung_luc = now() - make_interval(days => $3) where id in (select thiet_bi_id from thiet_bi_nguoi where nguoi_dung_id = $1 and o_may = any($2))', [nguoi, o, ngay]); // biome-ignore format: gọn
    await lui([1], 20);
    await lui([2, 3], 10);
    await m.db.q(`update phien set dung_luc = now() - interval '10 days' where nguoi_dung_id = $1`, [nguoi]);
    expect((await may[0]!.goi('POST', '/api/lam-moi')).ma).toBe(200);
    const ngay = (await chu.goi('GET', '/api/may')).dung
      .filter((d: any) => d.ten === 'quanly')
      .map((d: any) => Date.now() - Date.parse(d.dung_luc) < 60_000);
    expect(ngay).toEqual([true, false, false, true]);
    const doi = { ten_dang_nhap: 'quanly', ten: 'quanly', vai_tro: 'quan_ly', chi_nhanh: [m.a] };
    expect((await chu.goi('PUT', `/api/nguoi-dung/${await id('quanly')}`, doi)).ma).toBe(200);
    expect(await Promise.all(may.map((x) => x.toi()))).toEqual([200, 401, 401, 200]);
    expect(await may[1]!.vao('quanly')).toMatchObject({ cho_ma_may: true });
    expect((await may[1]!.goMa('quanly', (await dsXin(chu))[0]!.ma)).loi).toContain('đủ 2 máy');
  });
  it('máy đầu tiên của chủ vào thẳng đúng một lần, kể cả hai máy vào cùng lúc; máy sau phải có mã', async () => {
    const hai = [new TrinhDuyet(), new TrinhDuyet()];
    const kq = await Promise.all(hai.map((x) => x.vao('chu')));
    expect(kq.filter((r) => r.ok)).toHaveLength(1);
    expect(kq.filter((r) => r.cho_ma_may)).toHaveLength(1);
    const i = kq.findIndex((r) => r.ok);
    expect((await hai[1 - i]!.goMa('chu', (await dsXin(hai[i]!))[0]!.ma)).ma).toBe(200);
  });
  it('nhân viên vào trước chủ thì vẫn phải chờ mã', async () => {
    expect(await new TrinhDuyet().vao('thungan')).toMatchObject({ cho_ma_may: true });
  });
  it('chủ không gỡ được máy đang dùng; người khác không xem được mã, không gỡ được máy', async () => {
    const chu = await chuVao();
    const uid = await id('chu');
    const { dung: ds } = await chu.goi('GET', '/api/may');
    expect(ds[0].la_may_nay).toBe(true);
    expect((await chu.goi('POST', '/api/may/go', { nguoi: uid, thietBi: ds[0].thietBi })).ma).toBe(409);
    expect((await chu.goi('POST', '/api/may/go', { nguoi: uid, thietBi: randomUUID() })).ma).toBe(404);
    const ql = await them(chu, 'quanly');
    for (const [c, u, b] of [
      ['GET', '/api/may'],
      ['GET', '/api/may/xin'],
      ['POST', '/api/may/go', { nguoi: uid, thietBi: ds[0].thietBi }],
      ['POST', '/api/toi/zalo', { mat_khau: MK, khoa_bot: KHOA_BOT }],
    ] as const)
      expect((await ql.goi(c, u, b)).ma, u).toBe(403);
    expect(await chu.toi()).toBe(200);
  });
  it('từ chối máy đang xin: mã hỏng ngay', async () => {
    const chu = await chuVao();
    const x = new TrinhDuyet();
    await x.vao('thungan');
    const [xin] = await dsXin(chu);
    expect((await chu.goi('POST', '/api/may/go', { nguoi: xin!.nguoi, thietBi: xin!.thietBi })).ma).toBe(200);
    expect((await x.goMa('thungan', xin!.ma)).ma).toBe(401);
    const [n] = await m.db.q(`select mo_ta from nhat_ky order by stt desc limit 1`);
    expect(n!.mo_ta).toContain('Từ chối máy');
  });
  it('bản chạy thật luôn bật giới hạn, không tắt được bằng cấu hình', () => {
    const that = { MOI_TRUONG: 'that', DATABASE_URL: 'postgres://app:mat-khau-dai-va-la-7788@db/app', KHOA_MA_HOA: '4f1c9ab2d3e47781a0b5c6d7e8f90123456789abcdef00112233445566778899' }; // biome-ignore format: gọn
    expect(docCauHinh({ ...that, GIOI_HAN_MAY: '0' }).gioiHanMay).toBe(true);
    expect(() => docCauHinh({ ...that, GOC_ZALO: 'http://127.0.0.1:1' })).toThrow(/GOC_ZALO/);
  });
});

describe('Zalo', () => {
  const noi = async (chu: TrinhDuyet) => {
    const r = await chu.goi('POST', '/api/toi/zalo', { mat_khau: MK, khoa_bot: KHOA_BOT });
    expect(r).toMatchObject({ ma: 200, co: true, noi: false, ten: 'Bot Cửa Hàng' });
    return r.ma_noi as string;
  };
  it('nối bot: mã sai bị từ chối; chỉ tin nhắn riêng có đúng chữ nối mới được nhận; khóa bot được mã hóa, không trả ra ngoài', async () => {
    const chu = await chuVao();
    expect((await chu.goi('POST', '/api/toi/zalo', { mat_khau: MK, khoa_bot: '999:sai-hoan-toan-sai' })).ma).toBe(400);
    expect((await chu.goi('POST', '/api/toi/zalo', { mat_khau: 'sai', khoa_bot: KHOA_BOT })).ma).toBe(400);
    const chuNoi = await noi(chu);
    z.nhan('xin chào', 'nguoi-la');
    z.nhan(chuNoi, 'nhom', 'GROUP');
    expect((await chu.goi('POST', '/api/toi/zalo/kiem')).ma).toBe(409);
    z.nhan(` ${chuNoi.toLowerCase()} `);
    const r = await chu.goi('POST', '/api/toi/zalo/kiem');
    expect(r).toMatchObject({ ma: 200, noi: true, ma_noi: '' });
    expect(r.chu).not.toContain(KHOA_BOT);
    expect(z.da.gui).toEqual([{ chat_id: 'chu-1', text: expect.stringContaining('nối xong') }]);
    const [b] = await m.db.q('select * from zalo_bot');
    expect(JSON.stringify(b)).not.toContain(KHOA_BOT);
  });
  it('máy lạ: chủ nhận tên người, loại máy, giờ và đúng mã; bấm lấy lại dồn dập không gửi dồn dập', async () => {
    const chu = await chuVao();
    z.nhan(await noi(chu));
    await chu.goi('POST', '/api/toi/zalo/kiem');
    z.da.gui.length = 0;
    const x = new TrinhDuyet(DIEN_THOAI);
    expect(await x.vao('thungan')).toMatchObject({ cho_ma_may: true, da_gui_zalo: true });
    for (let i = 0; i < 4; i++) await x.goi('POST', '/api/may-moi/gui-lai', { nguoi_dung_id: await id('thungan') });
    expect(z.da.gui).toHaveLength(1);
    const { text } = z.da.gui[0]!;
    expect(text).toMatch(/thungan \(thungan\)[\s\S]*iPhone[\s\S]*Lúc: \d\d:\d\d/);
    const ma = /Mã: (\d{6})/.exec(text)![1]!;
    expect((await x.goMa('thungan', ma)).ma).toBe(200);
  });
  it('người lạ có mật khẩu xin mã liên tục từ nhiều máy: chủ nhận nhiều nhất 5 tin một giờ, nhân viên vẫn vào được', async () => {
    const chu = await chuVao();
    const x = await them(chu, 'thungan');
    z.nhan(await noi(chu));
    await chu.goi('POST', '/api/toi/zalo/kiem');
    z.da.gui.length = 0;
    const [dau] = await m.db.q('select coalesce(max(stt), 0) as s from su_kien');
    for (let i = 0; i < 12; i++) await new TrinhDuyet().vao('thungan');
    expect(z.da.gui).toHaveLength(5);
    // Mục An ninh cũng không bị ngập: tối đa 5 dòng cho từng máy và 1 dòng gộp mỗi giờ (máy đầu ở trên đã dùng 1).
    const bao = await m.db.q<{ mo_ta: string }>('select mo_ta from su_kien where nang and stt > $1 order by stt', [dau!.s]);
    expect(bao).toHaveLength(5);
    expect(bao.at(-1)!.mo_ta).toContain('từ hơn 5 máy trong một giờ');
    expect(await x.vao('thungan')).toMatchObject({ ok: true });
    const y = new TrinhDuyet();
    expect(await y.vao('thungan')).toMatchObject({ cho_ma_may: true, da_gui_zalo: false });
    expect((await y.goMa('thungan', (await dsXin(chu))[0]!.ma)).ma).toBe(200);
  });
  it('nhật ký máy chủ không có mã, không có khóa bot', async () => {
    const chu = await chuVao();
    const dong: string[] = [];
    datNoiGhi((d) => void dong.push(d));
    await noi(chu);
    z.da.hong = true;
    const ma: string[] = [];
    for (const ten of ['thungan', 'thungan2', 'thukho']) {
      const x = new TrinhDuyet();
      await x.vao(ten);
      ma.push((await dsXin(chu))[0]!.ma);
      await x.goMa(ten, ma.at(-1)!);
    }
    expect(dong.length).toBeGreaterThan(5);
    for (const k of [...ma, KHOA_BOT]) expect(dong.join('\n')).not.toMatch(new RegExp(`(?<![\\w-])${k}(?![\\w-])`));
  });
  it('chủ vào máy mới bằng mã hai bước, hay bị chặn vì đủ máy: có tin Zalo, tin không kèm mã nào', async () => {
    const chu = await chuVao();
    z.nhan(await noi(chu));
    await chu.goi('POST', '/api/toi/zalo/kiem');
    const { khoa: k } = await chu.goi('POST', '/api/toi/ma2/bat-dau', { mat_khau: MK });
    biMat(k);
    expect((await chu.goi('POST', '/api/toi/ma2/bat', { ma: ma2Buoc(k) })).ma).toBe(200);
    z.da.gui.length = 0;
    for (const [i, ma] of [200, 409].entries()) {
      if (i) await lapDay('chu', 7);
      await m.db.q('update nguoi_dung set ma2_buoc = 0');
      expect((await new TrinhDuyet().vao('chu', MK, { ma2: ma2Buoc(k) })).ma).toBe(ma);
      await expect.poll(() => z.da.gui.length).toBe(i + 1);
    }
    expect(z.da.gui[0]!.text).toContain('vừa vào máy mới bằng mã hai bước');
    expect(z.da.gui[1]!.text).toContain('bị chặn vì đã đủ 7 máy');
    for (const t of z.da.gui) expect(t.text).not.toMatch(/\d{6}/);
  });
  it('Zalo hỏng thì đăng nhập không hỏng: mã vẫn hiện trong app và chủ thấy lỗi', async () => {
    const chu = await chuVao();
    z.nhan(await noi(chu));
    await chu.goi('POST', '/api/toi/zalo/kiem');
    for (const lam of [() => (z.da.hong = true), () => datGocZalo('http://127.0.0.1:1')]) {
      lam();
      const x = new TrinhDuyet();
      expect(await x.vao('thungan')).toMatchObject({ ma: 200, cho_ma_may: true, da_gui_zalo: false });
      expect((await x.goMa('thungan', (await dsXin(chu))[0]!.ma)).ma).toBe(200);
      const { zalo } = await chu.goi('GET', '/api/may');
      expect(zalo.loi).toMatch(/Zalo/);
      expect(zalo.loi).not.toContain(KHOA_BOT);
      expect((await chu.goi('POST', '/api/toi/zalo/thu')).ma).toBe(409);
    }
    datGocZalo(z.goc);
    z.da.hong = false;
    expect((await chu.goi('POST', '/api/toi/zalo/thu')).ma).toBe(200);
    expect((await chu.goi('POST', '/api/toi/zalo/bo', { mat_khau: MK })).ma).toBe(200);
    expect((await chu.goi('GET', '/api/may')).zalo).toMatchObject({ co: false, noi: false });
  });
});
