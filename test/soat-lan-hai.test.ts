// Luật bổ sung ở bản 1.0.2: đếm hóa đơn, nhóm khách khi hủy, người bán, mở ca, quỹ âm, số lẻ, tồn đầu, khóa đăng nhập, hàng bị hoàn.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cookie, dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, MK, type Nguoi, taoHang, tm, ton, tuMay } from './giup.ts';

let m: May;
let chu: Nguoi;
let thuNgan: Nguoi;
let keToan: Nguoi;
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  thuNgan = await m.vao('thungan');
  keToan = await m.vao('ketoan');
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});
const uid = async (ten: string) => (await m.db.q('select id from nguoi_dung where ten_dang_nhap = $1', [ten]))[0]!.id as string;
const khach = async () => (await chu.post('/api/doi-tac', { loai: 'khach', ten: `Khách ${khoa().slice(0, 6)}` })).id as string;
const banMot = (dv: string, o: object = {}) => ({
  khoa_lap: khoa(),
  dong: [{ don_vi_id: dv, so_luong: 1, don_gia: 100_000 }],
  thanh_toan: tm(100_000),
  ...o,
});
const no = async (id: string) => (await m.db.q('select no from doi_tac where id = $1', [id]))[0]!.no as number;

describe('đếm hóa đơn trong báo cáo', () => {
  it('hủy trong kỳ thì không đếm; hủy sau kỳ thì kỳ cũ giữ nguyên, kỳ hủy không đếm thêm', async () => {
    const x = await dung();
    try {
      const c = await x.vao('chu');
      const h = await taoHang(c, 'Đếm', { gia_ban: 100_000, ton_dau: 100 });
      const nay = homNay();
      const qua = new Date(Date.parse(nay) - 86400_000).toISOString().slice(0, 10);
      const cu = await c.post('/api/ban-hang', banMot(h.dv));
      await c.post('/api/ban-hang', banMot(h.dv));
      await luiNgay(x.db, `update chung_tu set thoi_gian = thoi_gian - interval '1 day' where loai = 'HD'`, []);
      const dem = async (tu: string, den: string) => {
        const q = `tu=${tu}&den=${den}`;
        const [pt, tq, cn, ngay] = await Promise.all([
          c.get(`/api/phan-tich/kinh-doanh?${q}`),
          c.get(`/api/bao-cao/tong-quan?${q}`),
          c.get(`/api/bao-cao/cuoi-ngay?${q}`),
          c.get(`/api/bao-cao/ban-hang?${q}&theo=ngay`),
        ]);
        const so = [pt.nay.so_hoa_don, tq.nay.so_hoa_don, cn.ban.so_hoa_don, ngay.tong.so_hoa_don];
        expect(new Set(so).size, `các báo cáo ${tu} ${den} phải bằng nhau: ${so}`).toBe(1);
        expect(pt.truoc.so_hoa_don).toBe(tq.truoc.so_hoa_don);
        expect(pt.theo_ngay.reduce((a: number, d: { so_hoa_don: number }) => a + d.so_hoa_don, 0)).toBe(so[0]);
        return [so[0], tq.truoc.so_hoa_don];
      };
      expect(await dem(qua, qua)).toEqual([2, 0]);
      await c.post(`/api/chung-tu/${cu.id}/huy`, HUY);
      await c.post('/api/ban-hang', banMot(h.dv));
      await c.post(`/api/chung-tu/${(await c.post('/api/ban-hang', banMot(h.dv))).id}/huy`, HUY);
      expect(await dem(qua, qua)).toEqual([2, 0]);
      expect(await dem(nay, nay)).toEqual([1, 2]);
      expect((await dem(qua, nay))[0]).toBe(2);
    } finally {
      await x.don();
    }
  });
});

describe('bán hàng', () => {
  it('hủy hóa đơn, hủy phiếu trả thì nhóm khách tính lại; nhóm xếp tay giữ nguyên', async () => {
    const h = await taoHang(chu, 'Lên hạng', { gia_ban: 1_000_000, ton_dau: 100 });
    const ten = `Bạc ${khoa().slice(0, 6)}`;
    const vip = `Tay ${khoa().slice(0, 6)}`;
    await chu.post('/api/nhom-khach', { ten, giam: 10, mua_tu: 5_000_000 });
    await chu.post('/api/nhom-khach', { ten: vip, giam: 3 });
    const nhom = async (k: string) => (await m.db.q('select nhom from doi_tac where id = $1', [k]))[0]!.nhom;
    const mua = (k: string) =>
      chu.post('/api/ban-hang', {
        khoa_lap: khoa(),
        khach_id: k,
        dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 1_000_000 }],
        thanh_toan: tm(5_000_000),
      });
    const k = await khach();
    const hd = await mua(k);
    expect(await nhom(k)).toBe(ten);
    const d = (await chu.get(`/api/chung-tu/${hd.id}`)).dong[0];
    const th = await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong: [{ dong_goc_id: d.id, so_luong: 1 }] });
    expect(await nhom(k)).toBe('');
    await chu.post(`/api/chung-tu/${th.id}/huy`, HUY);
    expect(await nhom(k)).toBe(ten);
    await chu.post(`/api/chung-tu/${hd.id}/huy`, HUY);
    expect(await nhom(k)).toBe('');
    const tay = await khach();
    await m.db.q('update doi_tac set nhom = $2 where id = $1', [tay, vip]);
    await chu.post(`/api/chung-tu/${(await mua(tay)).id}/huy`, HUY);
    expect(await nhom(tay)).toBe(vip);
    await m.db.q('delete from nhom_khach where ten = any($1::text[])', [[ten, vip]]);
  });

  it('chỉ ghi doanh số cho người đang làm ở chi nhánh; sửa hóa đơn và gửi hóa đơn mất mạng thì giữ được người cũ', async () => {
    const h = await taoHang(chu, 'Người bán', { gia_ban: 100_000, ton_dau: 100 });
    const [la] = await m.db.q<{ id: string }>(
      `insert into nguoi_dung (ten_dang_nhap, ten, vai_tro, mat_khau) values ('lanhai','Lan Hai','thu_ngan','x') returning id`,
    );
    const lan = la!.id;
    const cua = async (id: string) => (await m.db.q('select nguoi_ban_id from chung_tu where id = $1', [id]))[0]!.nguoi_ban_id;
    const sai = async (nguoi: string, cau: string) => {
      const r = await thuNgan.thu('POST', '/api/ban-hang', banMot(h.dv, { nguoi_ban_id: nguoi }));
      expect([r.status, r.body.loi]).toEqual([400, expect.stringContaining(cau)]);
    };
    await sai(lan, 'Lan Hai không còn làm ở chi nhánh này');
    await sai(khoa(), 'Không thấy người bán');
    await m.db.q('insert into nguoi_dung_chi_nhanh values ($1,$2)', [lan, m.a]);
    const hd = await thuNgan.post('/api/ban-hang', banMot(h.dv, { nguoi_ban_id: lan }));
    expect(await cua(hd.id)).toBe(lan);
    expect(await cua((await thuNgan.post('/api/ban-hang', banMot(h.dv, { nguoi_ban_id: await uid('chu') }))).id)).toBe(await uid('chu'));
    await m.db.q('update nguoi_dung set hoat_dong = false where id = $1', [lan]);
    await sai(lan, 'không còn làm');
    const dat = await chu.thu('POST', '/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: await khach(), nguoi_ban_id: lan, dong: banMot(h.dv).dong });
    expect(dat.status).toBe(400);
    const moi = await chu.post('/api/ban-hang', banMot(h.dv, { thay_cho_id: hd.id, nguoi_ban_id: lan }));
    expect(await cua(moi.id)).toBe(lan);
    const muon = await chu.post('/api/ban-hang', banMot(h.dv, { nguoi_ban_id: lan, mat_mang_luc: new Date(Date.now() - 60_000).toISOString() }));
    expect(await cua(muon.id)).toBe(lan);
  });

  it('bật dùng ca: chưa mở ca thì không bán, không đổi hàng được; sửa hóa đơn và hóa đơn mất mạng thì vẫn được', async () => {
    const h = await taoHang(chu, 'Ca', { gia_ban: 100_000, ton_dau: 100 });
    const cu = await thuNgan.post('/api/ban-hang', banMot(h.dv));
    await chu.put('/api/thiet-lap', { bat_ca: true });
    try {
      const r = await thuNgan.thu('POST', '/api/ban-hang', banMot(h.dv));
      expect([r.status, r.body.can_mo_ca, r.body.loi]).toEqual([409, true, expect.stringContaining('chưa mở ca')]);
      const d = (await chu.get(`/api/chung-tu/${cu.id}`)).dong[0];
      const { thanh_toan: _, ...ban } = banMot(h.dv);
      const doi = await thuNgan.thu('POST', '/api/doi-hang', {
        tra: { khoa_lap: khoa(), hoa_don_id: cu.id, dong: [{ dong_goc_id: d.id, so_luong: 1 }] },
        ban,
        chenh: 0,
      });
      expect(doi.body.can_mo_ca).toBe(true);
      expect((await chu.thu('POST', '/api/ban-hang', banMot(h.dv, { thay_cho_id: cu.id }))).status).toBe(200);
      const luc = new Date(Date.now() - 60_000).toISOString();
      expect((await thuNgan.thu('POST', '/api/ban-hang', banMot(h.dv, { mat_mang_luc: luc }))).status).toBe(200);
      // Ca của người khác không tính.
      await chu.post('/api/ca', { tien_dau_ca: 0 });
      expect((await thuNgan.thu('POST', '/api/ban-hang', banMot(h.dv))).status).toBe(409);
      await thuNgan.post('/api/ca', { tien_dau_ca: 50_000 });
      await thuNgan.post('/api/ban-hang', banMot(h.dv));
      expect(Number((await thuNgan.get('/api/ca')).dang.tien_phai_co)).toBe(150_000);
      await thuNgan.post('/api/ca/ket', { tien_dem: 150_000 });
      expect((await thuNgan.thu('POST', '/api/ban-hang', banMot(h.dv))).status).toBe(409);
    } finally {
      await chu.put('/api/thiet-lap', { bat_ca: false });
    }
  });
});

describe('chi quá số trong quỹ', () => {
  it('hỏi lại một lần, không ghi gì; bấm Vẫn chi thì ghi và tổng quan báo quỹ âm', async () => {
    const con = async () => (await keToan.get('/api/so-quy?quy=tien_mat')).tong.ton as number;
    // Có sẵn tiền trong quỹ, để bài không phụ thuộc các bài khác chạy trước hay sau.
    await keToan.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 50_000_000, dien_giai: 'Tiền có sẵn' });
    const quy = await con();
    expect(quy).toBeGreaterThan(0);
    const phieu = { khoa_lap: khoa(), chieu: 'chi', so_tien: quy + 500_000, dien_giai: 'Chi quá quỹ' };
    const r = await keToan.thu('POST', '/api/so-quy', phieu);
    expect([r.status, r.body.quy_am]).toEqual([409, 500_000]);
    expect(r.body.loi).toContain('âm 500.000 đ');
    expect(await con()).toBe(quy);
    // Chi vừa hết thì không hỏi.
    const vua = await keToan.post('/api/so-quy', { ...phieu, khoa_lap: khoa(), so_tien: quy });
    await chu.post(`/api/so-quy/${vua.id}/huy`);
    const p = await keToan.post('/api/so-quy', { ...phieu, cho_quy_am: true });
    expect((await keToan.post('/api/so-quy', { ...phieu, cho_quy_am: true })).id).toBe(p.id);
    expect(await con()).toBe(-500_000);
    const tq = `/api/bao-cao/tong-quan?tu=${homNay()}&den=${homNay()}`;
    expect((await chu.get(tq)).canh_bao.quy_am).toEqual([{ id: expect.any(String), ten: 'Tiền mặt', so: -500_000 }]);
    await m.db.q(`update nguoi_dung set quyen_bot = '{quy.xem}' where ten_dang_nhap = 'quanly'`);
    expect((await (await m.vao('quanly')).get(tq)).canh_bao.quy_am).toEqual([]);
    await m.db.q(`update nguoi_dung set quyen_bot = '{}' where ten_dang_nhap = 'quanly'`);
    // Thu tiền thì không bao giờ hỏi, dù quỹ đang âm.
    await keToan.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1000, dien_giai: 'Thu lẻ' });
    await chu.post(`/api/so-quy/${p.id}/huy`);
    expect((await chu.get(tq)).canh_bao.quy_am).toEqual([]);
  });
  it('trả nợ nhà cung cấp quá quỹ cũng hỏi, nợ giữ nguyên tới khi xác nhận', async () => {
    const h = await taoHang(chu, 'Nợ NCC', { gia_ban: 1000, ton_dau: 0 });
    const ncc = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'NCC quỹ' })).id;
    await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 50_000_000, dien_giai: 'Tiền có sẵn' });
    const quy = (await chu.get('/api/so-quy?quy=tien_mat')).tong.ton as number;
    const nhap = { khoa_lap: khoa(), hoan_thanh: true, ncc_id: ncc, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: quy + 1_000_000 }] };
    await chu.post('/api/nhap-hang', nhap);
    const tra = { khoa_lap: khoa(), so_tien: quy + 1_000_000 };
    expect((await chu.thu('POST', `/api/doi-tac/${ncc}/thanh-toan`, tra)).body.quy_am).toBe(1_000_000);
    expect(await no(ncc)).toBe(quy + 1_000_000);
    const p = await chu.post(`/api/doi-tac/${ncc}/thanh-toan`, { ...tra, cho_quy_am: true });
    expect(await no(ncc)).toBe(0);
    await chu.post(`/api/so-quy/${p.id}/huy`);
  });
});

describe('hàng hóa', () => {
  it('số lượng và quy đổi quá 3 số lẻ thì báo lỗi, không tự làm tròn', async () => {
    const h = (o: object) => chu.thu('POST', '/api/hang-hoa', { ten: `Lẻ ${khoa().slice(0, 6)}`, don_vi: 'kg', gia_ban: 1000, ...o });
    const phu = (quy_doi: number) => h({ don_vi_phu: [{ ten: 'bao', quy_doi, gia_ban: 1, ma_vach: null }] });
    expect((await phu(1.33335)).body.loi).toContain('tối đa 3 số lẻ');
    for (const dung of [1.333, 2.001, 99_999.999, 0.1 + 0.2 + 1]) expect((await phu(dung)).status, String(dung)).toBe(200);
    expect((await h({ ton_dau: 1.0005 })).status).toBe(400);
    const tp = await taoHang(chu, 'Thành phần', { gia_ban: 1, ton_dau: 1 });
    const combo = (so_luong: number) => h({ loai: 'combo', thanh_phan: [{ hang_hoa_id: tp.id, so_luong }] });
    expect([(await combo(0.0004)).status, (await combo(0.125)).status]).toEqual([400, 200]);
  });
  it('khai tồn đầu cần quyền kho; thiếu quyền vẫn thêm được hàng với tồn bằng 0', async () => {
    await m.db.q(`update nguoi_dung set quyen_them = '{hang.xem,hang.sua}' where ten_dang_nhap = 'thungan2'`);
    const x = await m.vao('thungan2');
    const h = (o: object) => ({ ten: `Khai ${khoa().slice(0, 6)}`, don_vi: 'cái', gia_ban: 1000, ...o });
    const r = await x.thu('POST', '/api/hang-hoa', h({ ton_dau: 1000, gia_von_dau: 1 }));
    expect([r.status, r.body.loi]).toEqual([403, expect.stringContaining('quyền kiểm kho')]);
    expect((await x.thu('POST', '/api/hang-hoa', h({ ton_dau: 0, gia_von_dau: 5 }))).status).toBe(200);
    const tep = (thu: boolean, so: string) => x.thu('POST', '/api/hang-hoa/nhap-file', { thu, dong: [{ ma: '', ten: `Tệp ${khoa()}`, ton: so }] });
    expect([(await tep(true, '5')).status, (await tep(false, '5')).status, (await tep(false, '0')).status]).toEqual([403, 403, 200]);
    await m.db.q(`update nguoi_dung set quyen_them = '{hang.xem,hang.sua,nhap.tao}' where ten_dang_nhap = 'thungan2'`);
    expect((await x.thu('POST', '/api/hang-hoa', h({ ton_dau: 5, gia_von_dau: 1 }))).status).toBe(200);
    await m.db.q(`update nguoi_dung set quyen_them = '{}' where ten_dang_nhap = 'thungan2'`);
  });
});

describe('khóa đăng nhập', () => {
  let mang = 0;
  const may = () => {
    let ck = '';
    return {
      boPhien: () => (ck = ck.split('; ').filter((x) => x.startsWith('may=')).join('; ')), // biome-ignore format: gọn
      goi: async (method: string, url: string, body?: unknown) => {
        const r = await m.app.request(url, { method, headers: { 'x-ung-dung': '1', cookie: ck }, body: body === undefined ? undefined : JSON.stringify(body) }, tuMay(`10.77.${Math.floor(++mang / 250)}.${(mang % 250) + 1}`)); // biome-ignore format: gọn
        ck = cookie(r, ck);
        return r.status;
      },
      vao(mat_khau: string, ten = 'thukho') {
        return this.goi('POST', '/api/dang-nhap', { ten_dang_nhap: ten, mat_khau });
      },
    };
  };
  it('người lạ nhập sai làm khóa máy lạ, không khóa máy chủ tài khoản vẫn dùng', async () => {
    const quen = may();
    expect(await quen.vao(MK)).toBe(200);
    for (let i = 0; i < 5; i++) expect(await may().vao(`sai-${i}-xxxxxx`)).toBe(401);
    expect(await may().vao(MK)).toBe(403);
    quen.boPhien();
    expect(await quen.vao(MK)).toBe(200);
    expect(await quen.goi('POST', '/api/toi/pin', { mat_khau: MK, pin: '582914' })).toBe(200);
    // Chủ vào được không có nghĩa là người đang dò được thử thêm.
    expect(await may().vao(MK)).toBe(403);
    const [bao] = await m.db.q(`select mo_ta from su_kien where loai = 'sai_mat_khau' order by stt desc limit 1`);
    expect(bao!.mo_ta).toContain('các máy chưa từng dùng tài khoản này');
    await m.db.q('update nguoi_dung set khoa_den = null');
  });
  it('máy quen nhập sai 5 lần thì chính máy đó bị khóa, kể cả khi gửi cùng lúc hoặc hỏi lại mật khẩu trong app', async () => {
    const quen = may();
    await quen.vao(MK);
    const phien = may();
    await phien.vao(MK);
    quen.boPhien();
    const kq = await Promise.all(Array.from({ length: 12 }, (_, i) => quen.vao(`dò-${i}-xxxxxx`)));
    expect(kq.filter((s) => s === 401)).toHaveLength(5);
    expect(await quen.vao(MK)).toBe(403);
    expect(await may().vao(MK)).toBe(200);
    // Đang ngồi trong app mà đoán mật khẩu cũng chỉ được 5 lần.
    const doan = () => phien.goi('POST', '/api/toi/pin', { mat_khau: 'đoán-bừa-xxxx', pin: '1234' });
    for (let i = 0; i < 5; i++) expect(await doan()).toBe(400);
    expect(await phien.goi('POST', '/api/toi/pin', { mat_khau: MK, pin: '582914' })).toBe(403);
    await m.db.q(`update thiet_bi_nguoi set mk_khoa_den = now() - interval '1 second' where mk_khoa_den is not null`);
    expect(await quen.vao(MK)).toBe(200);
  });
});

describe('hàng giao bị hoàn', () => {
  const giao = { nguoi_nhan: 'Bà Ba', dia_chi: 'Ấp 1' };
  const cho = async (id: string) => ((await chu.get('/api/giao-hang?cho_xu_ly=1')).dong as { id: string }[]).some((d) => d.id === id);
  const soCho = async () => (await chu.get(`/api/bao-cao/tong-quan?tu=${homNay()}&den=${homNay()}`)).canh_bao.hoan_cho_xu_ly as number;
  it('về đủ: hủy hóa đơn trong cùng một lần bấm, kho cộng lại, khách hết nợ, tiền đã trả được ghi trả lại', async () => {
    const h = await taoHang(chu, 'Hoàn', { gia_ban: 100_000, ton_dau: 10, gia_von_dau: 60_000 });
    const k = await khach();
    const quy = async () => (await chu.get('/api/so-quy?quy=tien_mat')).tong.ton as number;
    const [t0, q0] = [await ton(chu, h.id), await quy()];
    const lap = () => chu.post('/api/ban-hang', banMot(h.dv, { khach_id: k, giao, thanh_toan: tm(30_000) }));
    const hd = await lap();
    expect([await no(k), (await quy()) - q0]).toEqual([70_000, 30_000]);
    const doi = (n: Nguoi, id: string, trang_thai: string, huy_hoa_don?: boolean) =>
      n.thu('POST', `/api/giao-hang/${id}/trang-thai`, { trang_thai, huy_hoa_don });
    expect((await doi(chu, hd.id, 'dang_hoan', true)).status).toBe(400);
    await doi(chu, hd.id, 'dang_hoan');
    // Thu ngân không có quyền hủy: cả lệnh bị từ chối, trạng thái giao cũng không đổi.
    expect((await doi(thuNgan, hd.id, 'da_hoan', true)).status).toBe(403);
    expect((await chu.get(`/api/giao-hang?q=${hd.ma}`)).dong[0].trang_thai).toBe('dang_hoan');
    expect((await doi(chu, hd.id, 'da_hoan', true)).status).toBe(200);
    expect([await no(k), await ton(chu, h.id), await quy()]).toEqual([0, t0, q0]);
    expect((await chu.get(`/api/giao-hang?q=${hd.ma}`)).dong[0]).toMatchObject({ trang_thai: 'da_hoan', trang_thai_hd: 'huy', cho_xu_ly: false });
    expect((await doi(chu, hd.id, 'dang_giao')).status).toBe(409);
  });
  it('để xử lý sau: tổng quan và màn giao hàng nhắc cho tới khi trả hàng hoặc hủy', async () => {
    const h = await taoHang(chu, 'Hoàn sau', { gia_ban: 100_000, ton_dau: 10 });
    const k = await khach();
    const dau = await soCho();
    const lap = async () => {
      const hd = await chu.post('/api/ban-hang', banMot(h.dv, { khach_id: k, giao, thanh_toan: [] }));
      await thuNgan.post(`/api/giao-hang/${hd.id}/trang-thai`, { trang_thai: 'da_hoan' });
      return hd;
    };
    const [a, b, c] = [await lap(), await lap(), await lap()];
    expect([await soCho(), await no(k), await cho(a.id)]).toEqual([dau + 3, 300_000, true]);
    const d = (await chu.get(`/api/chung-tu/${a.id}`)).dong[0];
    const th = await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: a.id, dong: [{ dong_goc_id: d.id, so_luong: 1 }] });
    expect([await soCho(), await cho(a.id)]).toEqual([dau + 2, false]);
    await chu.post(`/api/chung-tu/${th.id}/huy`, HUY);
    expect(await cho(a.id)).toBe(true);
    await chu.post(`/api/chung-tu/${b.id}/huy`, HUY);
    // Đã ghi hoàn rồi vẫn bấm Hàng về đủ được.
    for (const x of [a, c]) await chu.post(`/api/giao-hang/${x.id}/trang-thai`, { trang_thai: 'da_hoan', huy_hoa_don: true });
    expect([await soCho(), await no(k), (await ton(chu, h.id))[0]]).toEqual([dau, 0, 10]);
  });
});

describe('thứ đang mở vừa bị người khác làm xong hoặc xóa', () => {
  it('phiếu tạm: người mở sau xem, xóa hay lưu đều được chỉ sang danh sách phiếu', async () => {
    const h = await taoHang(chu, 'Phiếu tạm hai người', { ton_dau: 10 });
    const than = { khoa_lap: khoa(), hoan_thanh: false, ly_do: 'Hỏng', dong: [{ don_vi_id: h.dv, so_luong: 1 }] };
    const { id } = await chu.post('/api/xuat-huy', than);
    await chu.post('/api/xuat-huy', { ...than, khoa_lap: khoa(), id, hoan_thanh: true });
    for (const [cach, duong, body] of [
      ['GET', `/api/chung-tu/${id}`],
      ['POST', `/api/chung-tu/${id}/huy`, HUY],
      ['POST', '/api/xuat-huy', { ...than, khoa_lap: khoa(), id }],
    ] as const) {
      const r = await chu.thu(cach, duong, body);
      expect([404, 409]).toContain(r.status);
      expect(r.body.loi).toMatch(/người khác (vừa )?hoàn thành hoặc xóa.*mở lại danh sách phiếu/);
    }
  });
  it('nhà cung cấp, khách vừa bị xóa thì bảo chọn lại', async () => {
    const h = await taoHang(chu, 'Người vừa bị xóa', { gia_ban: 100_000, ton_dau: 10 });
    const ncc = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Nguồn sắp xóa' })).id;
    const k = await khach();
    for (const x of [ncc, k]) expect((await chu.thu('DELETE', `/api/doi-tac/${x}`)).status).toBe(200);
    const nhap = await chu.thu('POST', '/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, ncc_id: ncc, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }] }); // biome-ignore format: gọn
    expect([nhap.status, nhap.body.loi]).toEqual([400, 'Nhà cung cấp này không có hoặc không thuộc chi nhánh này. Hãy chọn lại']);
    for (const [duong, body] of [
      ['/api/ban-hang', banMot(h.dv, { khach_id: k })],
      ['/api/sua-chua', { doi_tac_id: k, ten_hang: 'Quạt', tinh_trang: 'Kêu', phi: 0 }],
    ] as const) {
      const r = await chu.thu('POST', duong, body);
      expect([r.status, r.body.loi]).toEqual([400, 'Khách này không có hoặc không thuộc chi nhánh này. Hãy chọn lại']);
    }
  });
  it('điểm xuống dưới 0 vì hủy hóa đơn đã tích điểm: nói rõ đang âm, không cho dùng thêm', async () => {
    await chu.put('/api/thiet-lap', { diem_muc: 1000, diem_gia: 100 });
    try {
      const h = await taoHang(chu, 'Điểm âm', { gia_ban: 100_000, ton_dau: 10 });
      const k = await khach();
      const dau = await chu.post('/api/ban-hang', banMot(h.dv, { khach_id: k }));
      await chu.post('/api/ban-hang', banMot(h.dv, { khach_id: k, diem_dung: 100, giam_gia: 10_000, thanh_toan: tm(90_000) }));
      await chu.post(`/api/chung-tu/${dau.id}/huy`, HUY);
      const [d] = await m.db.q<{ diem: number }>('select diem from doi_tac where id = $1', [k]);
      expect(d!.diem).toBeLessThan(0);
      const dung1 = await chu.thu('POST', '/api/ban-hang', banMot(h.dv, { khach_id: k, diem_dung: 1, giam_gia: 100, thanh_toan: tm(99_900) }));
      const tru = await chu.thu('POST', `/api/doi-tac/${k}/diem`, { diem_cu: d!.diem, diem: -1, ghi_chu: 'Đổi quà' });
      for (const r of [dung1, tru]) expect([r.status, r.body.loi]).toEqual([409, `Khách đang âm ${-d!.diem} điểm nên chưa dùng điểm được`]);
    } finally {
      await chu.put('/api/thiet-lap', { diem_muc: 0, diem_gia: 0 });
    }
  });
});

it('lệnh của màn thuộc người trước bị từ chối khi trình duyệt đã đổi sang người khác, kể cả lệnh chỉ đọc', async () => {
  const [truoc, sau] = [await m.vao('chu'), await m.vao('thungan')];
  const idCua = async (n: Nguoi) => (await n.get('/api/toi')).id as string;
  const goi = (cachGoi: string, u: string, lam: string) =>
    m.app.request(u, {
      method: cachGoi,
      headers: { cookie: sau.cookie, 'x-ung-dung': '1', 'x-chi-nhanh': m.a, 'x-nguoi-lam': lam, 'content-type': 'application/json' },
      body: cachGoi === 'GET' ? undefined : '{}',
    });
  for (const [cachGoi, u] of [
    ['GET', '/api/chung-tu?loai=HD'],
    ['POST', '/api/ban-hang'],
  ] as const) {
    const r = await goi(cachGoi, u, await idCua(truoc));
    expect([r.status, (await r.json()).loi]).toEqual([401, 'Trình duyệt này vừa đổi sang người khác. Hãy đăng nhập lại']);
    expect((await goi(cachGoi, u, await idCua(sau))).status).toBe(cachGoi === 'GET' ? 200 : 400);
  }
});
