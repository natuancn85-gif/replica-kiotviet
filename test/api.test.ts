import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, MK, type Nguoi, taoHang, tm, ton } from './giup.ts';

let m: May;
let chu: Nguoi;
let thuNgan: Nguoi;
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  thuNgan = await m.vao('thungan');
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});
const nay = () => `tu=${homNay()}&den=${homNay()}`;
const khachMoi = (ten: string, loai = 'khach') => chu.post('/api/doi-tac', { loai, ten });
const no = async (id: string) => (await chu.get(`/api/doi-tac/${id}/so-no`)).doi_tac.no;
const tonQuy = async () => (await chu.get(`/api/so-quy?${nay()}`)).tong.ton;

describe('T001 T031 đăng nhập và quyền', () => {
  it('không phiên -> 401, sai chi nhánh -> 403, thiếu dấu ứng dụng -> 403', async () => {
    expect((await m.app.request('/api/toi')).status).toBe(401);
    expect((await (await m.vao('thungan', m.b)).thu('GET', '/api/toi')).status).toBe(403);
    expect((await m.app.request('/api/dang-nhap', { method: 'POST', body: '{}' })).status).toBe(403);
  });
  it('sai mật khẩu 5 lần thì khóa tạm', async () => {
    const vao = (mk: string) =>
      m.app.request('/api/dang-nhap', {
        method: 'POST',
        headers: { 'x-ung-dung': '1' },
        body: JSON.stringify({ ten_dang_nhap: 'thungan2', mat_khau: mk }),
      });
    for (let i = 0; i < 5; i++) expect((await vao('sai')).status).toBe(401);
    expect((await vao(MK)).status).toBe(403);
    await m.db.q(`update nguoi_dung set khoa_den = now() - interval '1 second' where ten_dang_nhap = 'thungan2'`);
    expect((await vao(MK)).status).toBe(200);
  });
  it('thu ngân không thấy giá vốn, không vào báo cáo, không sửa hàng', async () => {
    const h = await taoHang(chu, 'Hàng giấu giá', { gia_ban: 1000, ton_dau: 1, gia_von_dau: 700 });
    for (const u of [`/api/hang-hoa/${h.id}`, '/api/hang-hoa?q=giau', '/api/hang-hoa/tim?q=giau', `/api/hang-hoa/${h.id}/the-kho`])
      expect(JSON.stringify(await thuNgan.get(u))).not.toMatch(/gia_von|gia_tri|"gia_gd":700/);
    expect((await thuNgan.thu('GET', `/api/bao-cao/ban-hang?${nay()}`)).status).toBe(403);
    expect((await thuNgan.thu('POST', '/api/hang-hoa', {})).status).toBe(403);
    expect((await thuNgan.thu('GET', '/api/chung-tu?loai=PN')).status).toBe(403);
  });
  it('người dùng: mật khẩu ngắn, trùng tên, tự khóa mình', async () => {
    const b = { ten_dang_nhap: 'moi', ten: 'Mới', vai_tro: 'thu_ngan', chi_nhanh: [m.a], mat_khau: '1234567' };
    expect((await chu.thu('POST', '/api/nguoi-dung', b)).status).toBe(400);
    const { id } = await chu.post('/api/nguoi-dung', { ...b, mat_khau: 'mat-khau-nhan-vien-1' });
    expect((await chu.thu('POST', '/api/nguoi-dung', { ...b, mat_khau: 'mat-khau-nhan-vien-1' })).status).toBe(409);
    await chu.put(`/api/nguoi-dung/${id}`, { ...b, mat_khau: null, hoat_dong: false });
    const toi = await chu.get('/api/toi');
    expect(
      (await chu.thu('PUT', `/api/nguoi-dung/${toi.id}`, { ten_dang_nhap: 'chu', ten: 'chu', vai_tro: 'chu', chi_nhanh: [], hoat_dong: false }))
        .status,
    ).toBe(409);
  });
});

describe('T003 T006 T007 bán hàng', () => {
  it('G-F01 ví dụ thẻ T007: 42.560, thừa 7.440, tồn và quỹ đúng', async () => {
    const a = await taoHang(chu, 'Bán A', { gia_ban: 12500, ton_dau: 10, gia_von_dau: 9000 });
    const b = await taoHang(chu, 'Bán B', { gia_ban: 7300, ton_dau: 5, gia_von_dau: 5000 });
    const truoc = await tonQuy();
    const k = khoa();
    const phieu = {
      khoa_lap: k,
      giam_gia: 2240,
      thanh_toan: tm(50000),
      dong: [
        { don_vi_id: a.dv, so_luong: 3, don_gia: 12500 },
        { don_vi_id: b.dv, so_luong: 1, don_gia: 7300 },
      ],
    };
    const { id } = await chu.post('/api/ban-hang', phieu);
    const hd = await chu.get(`/api/chung-tu/${id}`);
    expect([hd.tong, hd.khach_dua, hd.da_tra]).toEqual([42560, 50000, 42560]);
    expect(await ton(chu, a.id)).toEqual([7, 9000, 63000]);
    expect((await tonQuy()) - truoc).toBe(42560);
    // R16: gửi lại cùng khóa
    const lai = await chu.post('/api/ban-hang', phieu);
    expect([lai.id, lai.da_co]).toEqual([id, true]);
    expect((await ton(chu, a.id))[0]).toBe(7);
  });
  it('G-R05 khách lẻ không nợ, G-R06 không bán quá tồn, G-R11 quy đổi', async () => {
    const h = await taoHang(chu, 'Nước thùng', {
      don_vi: 'chai',
      gia_ban: 5000,
      ton_dau: 50,
      gia_von_dau: 3000,
      don_vi_phu: [{ ten: 'Thùng', quy_doi: 24, gia_ban: 110000 }],
    });
    const ban = (sl: number, tra: number, them = {}) =>
      chu.thu('POST', '/api/ban-hang', {
        khoa_lap: khoa(),
        dong: [{ don_vi_id: h.phu[0]!.id, so_luong: sl, don_gia: 110000 }],
        thanh_toan: tm(tra),
        ...them,
      });
    expect((await ban(1, 100000)).status).toBe(409);
    expect((await ban(3, 330000)).body.loi).toMatch(/chỉ còn 50/);
    expect((await ban(2, 220000)).status).toBe(200);
    expect((await ton(chu, h.id))[0]).toBe(2);
    await chu.put('/api/thiet-lap', { cho_ban_am: true });
    expect((await ban(1, 110000)).status).toBe(200);
    await chu.put('/api/thiet-lap', { cho_ban_am: false });
    expect((await ton(chu, h.id))[0]).toBe(-22);
  });
  it('quyền giảm giá, sửa giá và cho nợ kiểm ở máy chủ', async () => {
    const h = await taoHang(chu, 'Hàng quyền', { gia_ban: 10000, ton_dau: 10 });
    const k = await khachMoi('Khách quyền');
    const ban = (o: object, d: object = {}) =>
      thuNgan.thu('POST', '/api/ban-hang', {
        khoa_lap: khoa(),
        dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10000, ...d }],
        thanh_toan: tm(10000),
        ...o,
      });
    expect((await ban({ giam_gia: 1, thanh_toan: tm(9999) })).status).toBe(403);
    expect((await ban({}, { don_gia: 9000 })).status).toBe(403);
    expect((await ban({ khach_id: k.id, thanh_toan: [] })).status).toBe(403);
    expect((await ban({})).status).toBe(200);
  });
  it('T032 giá theo bảng giá không tính là sửa giá', async () => {
    const h = await taoHang(chu, 'Hàng sỉ', { gia_ban: 12500, ton_dau: 10 });
    const bg = await chu.post('/api/bang-gia', { ten: 'Sỉ' });
    await chu.put(`/api/bang-gia/${bg.id}/gia`, { don_vi_id: h.dv, gia: 11000 });
    expect((await thuNgan.get(`/api/hang-hoa/tim?q=hang si&bang_gia=${bg.id}`))[0].gia_ban).toBe(11000);
    const b = { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 11000 }], thanh_toan: tm(11000) };
    expect((await thuNgan.thu('POST', '/api/ban-hang', b)).status).toBe(403);
    expect((await thuNgan.thu('POST', '/api/ban-hang', { ...b, bang_gia_id: bg.id })).status).toBe(200);
  });
  it('dữ liệu xấu bị chặn', async () => {
    const h = await taoHang(chu, 'Hàng xấu', { gia_ban: 100, ton_dau: 1 });
    const d = { don_vi_id: h.dv, so_luong: 1, don_gia: 100 };
    for (const dong of [
      [],
      [{ ...d, so_luong: 0 }],
      [{ ...d, so_luong: -1 }],
      [{ ...d, so_luong: 0.0001 }],
      [{ ...d, don_gia: 1.5 }],
      [{ ...d, giam_gia: 101 }],
      [{ ...d, don_vi_id: khoa() }],
    ]) {
      expect((await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong, thanh_toan: tm(100) })).status).toBe(400);
    }
    expect((await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [d], thanh_toan: [{ phuong_thuc: 'the', so_tien: 200 }] })).status).toBe(
      400,
    );
  });
});

describe('T010 T011 hủy, sửa, trả hàng', () => {
  it('G-R09 G-R10 ví dụ thẻ T010 và trả nốt đúng tổng', async () => {
    const h = await taoHang(chu, 'Trả A', { gia_ban: 12500, ton_dau: 10, gia_von_dau: 9000 });
    const k = await khachMoi('Khách trả');
    // 3 × 12.500 giảm 5% = 35.625; trả trước 29.625, nợ 6.000
    const { id } = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      khach_id: k.id,
      giam_gia: 1875,
      dong: [{ don_vi_id: h.dv, so_luong: 3, don_gia: 12500 }],
      thanh_toan: tm(29625),
    });
    expect(await no(k.id)).toBe(6000);
    const g = (await chu.get(`/api/chung-tu/${id}`)).dong[0].id;
    const q0 = await tonQuy();
    const t1 = await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: id, phi_tra: 875, dong: [{ dong_goc_id: g, so_luong: 1 }] });
    const th = await chu.get(`/api/chung-tu/${t1.id}`);
    expect([th.tong, th.tru_no, th.da_tra]).toEqual([11000, 6000, 5000]);
    expect(await no(k.id)).toBe(0);
    expect((await tonQuy()) - q0).toBe(-5000);
    expect(await ton(chu, h.id)).toEqual([8, 9000, 72000]);
    expect((await chu.thu('POST', '/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: id, dong: [{ dong_goc_id: g, so_luong: 3 }] })).status).toBe(409);
    // R08: có phiếu trả thì không hủy hóa đơn
    expect((await chu.thu('POST', `/api/chung-tu/${id}/huy`, HUY)).status).toBe(409);
    await chu.post(`/api/chung-tu/${t1.id}/huy`, HUY);
    expect([await no(k.id), await tonQuy()]).toEqual([6000, q0]);
    await chu.post(`/api/chung-tu/${id}/huy`, HUY);
    expect(await no(k.id)).toBe(0);
    expect(await ton(chu, h.id)).toEqual([10, 9000, 90000]);
  });
  it('trả nhiều lần: tổng tiền hoàn bằng đúng tiền đã mua', async () => {
    const h = await taoHang(chu, 'Trả lẻ', { gia_ban: 10000, ton_dau: 3 });
    const { id } = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      giam_gia: 10000,
      dong: [{ don_vi_id: h.dv, so_luong: 3, don_gia: 10000 }],
      thanh_toan: tm(20000),
    });
    const g = (await chu.get(`/api/chung-tu/${id}`)).dong[0].id;
    let cong = 0;
    for (let i = 0; i < 3; i++)
      cong += (
        await chu.get(
          `/api/chung-tu/${(await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: id, dong: [{ dong_goc_id: g, so_luong: 1 }] })).id}`,
        )
      ).tong;
    expect(cong).toBe(20000);
  });
  it('R23 sửa hóa đơn: bản cũ hủy, bản mới mã .01; thu ngân không sửa được', async () => {
    const h = await taoHang(chu, 'Sửa A', { gia_ban: 1000, ton_dau: 10 });
    const b = (sl: number, o = {}) => ({
      khoa_lap: khoa(),
      dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 1000 }],
      thanh_toan: tm(sl * 1000),
      ...o,
    });
    const cu = await thuNgan.post('/api/ban-hang', b(10));
    expect((await thuNgan.thu('POST', '/api/ban-hang', b(8, { thay_cho_id: cu.id }))).status).toBe(403);
    const moi = await chu.post('/api/ban-hang', b(8, { thay_cho_id: cu.id }));
    expect(moi.ma).toBe(`${cu.ma}.01`);
    const moi2 = await chu.post('/api/ban-hang', b(9, { thay_cho_id: moi.id }));
    expect(moi2.ma).toBe(`${cu.ma}.02`);
    expect((await ton(chu, h.id))[0]).toBe(1);
    expect((await chu.thu('POST', '/api/ban-hang', b(1, { thay_cho_id: cu.id }))).status).toBe(409);
  });
  it('T025 T026 doanh thu: hủy hóa đơn hôm qua ghi âm vào hôm nay', async () => {
    const h = await taoHang(chu, 'Hủy khác ngày', { gia_ban: 100000, ton_dau: 1, gia_von_dau: 60000 });
    const { id } = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 100000 }],
      thanh_toan: tm(100000),
    });
    await luiNgay(m.db, `update chung_tu set thoi_gian = thoi_gian - interval '1 day' where id = $1`, [id]);
    const qua = new Date(Date.now() - 17 * 3600_000).toISOString().slice(0, 10);
    const thu = async (n: string) => (await chu.get(`/api/bao-cao/ban-hang?theo=ngay&tu=${n}&den=${n}`)).tong.doanh_thu;
    const [q0, n0] = [await thu(qua), await thu(homNay())];
    await chu.post(`/api/chung-tu/${id}/huy`, HUY);
    expect([await thu(qua), (await thu(homNay())) - n0]).toEqual([q0, -100000]);
    expect(q0).toBe(100000);
  });
});

describe('T015 T016 T022 mua hàng', () => {
  it('G-R07 G-R17 ví dụ thẻ: giá vốn 10.000, nợ NCC, trả nhập, hủy', async () => {
    const h = await taoHang(chu, 'Nhập A', { ton_dau: 10, gia_von_dau: 9000 });
    const n = await khachMoi('NCC A', 'ncc');
    const pn = await chu.post('/api/nhap-hang', {
      cho_quy_am: true,
      khoa_lap: khoa(),
      hoan_thanh: true,
      ncc_id: n.id,
      da_tra: 40000,
      dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 12000 }],
    });
    expect(await ton(chu, h.id)).toEqual([15, 10000, 150000]);
    expect(await no(n.id)).toBe(20000);
    const g = (await chu.get(`/api/chung-tu/${pn.id}`)).dong[0].id;
    const q0 = await tonQuy();
    const tn = await chu.post('/api/tra-nhap', { khoa_lap: khoa(), phieu_nhap_id: pn.id, dong: [{ dong_goc_id: g, so_luong: 2 }] });
    expect([await no(n.id), (await tonQuy()) - q0]).toEqual([0, 4000]);
    expect((await ton(chu, h.id))[0]).toBe(13);
    expect((await chu.thu('POST', `/api/chung-tu/${pn.id}/huy`, HUY)).status).toBe(409);
    await chu.post(`/api/chung-tu/${tn.id}/huy`, HUY);
    await chu.post(`/api/chung-tu/${pn.id}/huy`, HUY);
    expect(await ton(chu, h.id)).toEqual([10, 9000, 90000]);
    expect(await no(n.id)).toBe(0);
  });
  it('phiếu tạm không đụng tồn, sửa rồi hoàn thành giữ mã; chi phí và giảm giá vào giá vốn', async () => {
    const h = await taoHang(chu, 'Nhập tạm');
    const b = { hoan_thanh: false, dong: [{ don_vi_id: h.dv, so_luong: 10, don_gia: 1000 }], giam_gia: 1000, chi_phi: 3000 };
    const t = await chu.post('/api/nhap-hang', { cho_quy_am: true, ...b, khoa_lap: khoa() });
    expect((await ton(chu, h.id))[0]).toBe(0);
    expect((await chu.thu('POST', '/api/nhap-hang', { cho_quy_am: true, ...b, khoa_lap: khoa(), id: t.id, hoan_thanh: true })).status).toBe(409);
    const x = await chu.post('/api/nhap-hang', { cho_quy_am: true, ...b, khoa_lap: khoa(), id: t.id, hoan_thanh: true, da_tra: 12000 });
    expect(x.ma).toBe(t.ma);
    expect(await ton(chu, h.id)).toEqual([10, 1200, 12000]);
    expect((await chu.thu('POST', '/api/nhap-hang', { cho_quy_am: true, ...b, khoa_lap: khoa(), id: x.id })).status).toBe(409);
  });
  it('hủy phiếu nhập khi hàng đã bán: chặn', async () => {
    const h = await taoHang(chu, 'Nhập bán rồi', { gia_ban: 2000 });
    const pn = await chu.post('/api/nhap-hang', {
      cho_quy_am: true,
      khoa_lap: khoa(),
      hoan_thanh: true,
      da_tra: 2000,
      dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 1000 }],
    });
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 2000 }], thanh_toan: tm(2000) });
    expect((await chu.thu('POST', `/api/chung-tu/${pn.id}/huy`, HUY)).status).toBe(409);
    expect((await ton(chu, h.id))[0]).toBe(1);
  });
});

describe('T017 T018 T019 kho', () => {
  it('G-R12 kiểm kho: có bán trong lúc đếm thì hỏi lại, đếm trước hay sau đều ra đúng tồn', async () => {
    const h = await taoHang(chu, 'Kiểm A', { gia_ban: 1, ton_dau: 10, gia_von_dau: 1000 });
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1 }], thanh_toan: tm(1) });
    const dem = (o: object) => ({ khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: h.dv, so_luong: 8, ton_luc_dem: 10, ...o }] });
    const hoi = await chu.thu('POST', '/api/kiem-kho', dem({}));
    expect([hoi.status, hoi.body.kho_doi]).toEqual([409, [{ don_vi_id: h.dv, ten: 'Kiểm A', truoc: 10, nay: 9 }]]);
    expect((await chu.thu('POST', '/api/kiem-kho', dem({ ton_xac_nhan: 8 }))).status).toBe(409);
    expect((await ton(chu, h.id))[0]).toBe(9);
    // Đếm trước khi bán: thiếu 2 so với sổ, cái vừa bán đã được trừ riêng.
    const kk = await chu.post('/api/kiem-kho', dem({ ton_xac_nhan: 9 }));
    expect(await ton(chu, h.id)).toEqual([7, 1000, 7000]);
    expect((await chu.get(`/api/chung-tu/${kk.id}`)).tong).toBe(-2000);
    // Đếm sau khi bán: số đếm được chính là số còn trên kệ.
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1 }], thanh_toan: tm(1) });
    await chu.post('/api/kiem-kho', dem({ so_luong: 6, ton_luc_dem: 6 }));
    expect((await ton(chu, h.id))[0]).toBe(6);
    // Mốc không phải một mức tồn đã từng có thì không nhận.
    expect((await chu.thu('POST', '/api/kiem-kho', dem({ so_luong: 6, ton_luc_dem: 77, ton_xac_nhan: 6 }))).status).toBe(409);
  });
  it('G-R13 chuyển hàng: ví dụ thẻ T018, nhận đúng giá trị, hủy khi đang chuyển', async () => {
    const h = await taoHang(chu, 'Chuyển A', { ton_dau: 10, gia_von_dau: 10000 });
    const hai = await m.vao('chu', m.b);
    await hai.post('/api/nhap-hang', {
      cho_quy_am: true,
      khoa_lap: khoa(),
      hoan_thanh: true,
      da_tra: 48000,
      dong: [{ don_vi_id: h.dv, so_luong: 4, don_gia: 12000 }],
    });
    const b = () => ({ khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: m.b, dong: [{ don_vi_id: h.dv, so_luong: 4 }] });
    const c1 = await chu.post('/api/chuyen-hang', b());
    expect((await ton(chu, h.id))[0]).toBe(6);
    expect((await chu.thu('POST', `/api/chuyen-hang/${c1.id}/nhan`)).status).toBe(404);
    await hai.post(`/api/chuyen-hang/${c1.id}/nhan`);
    await hai.post(`/api/chuyen-hang/${c1.id}/nhan`);
    expect(await ton(hai, h.id)).toEqual([8, 11000, 88000]);
    expect((await chu.thu('POST', `/api/chung-tu/${c1.id}/huy`, HUY)).status).toBe(409);
    const c2 = await chu.post('/api/chuyen-hang', b());
    await chu.post(`/api/chung-tu/${c2.id}/huy`, HUY);
    expect(await ton(chu, h.id)).toEqual([6, 10000, 60000]);
    expect((await hai.thu('POST', `/api/chuyen-hang/${c2.id}/nhan`)).status).toBe(409);
  });
  it('T019 xuất hủy: bắt buộc lý do, giá trị theo giá vốn, tồn phải đủ', async () => {
    const h = await taoHang(chu, 'Hủy A', { ton_dau: 3, gia_von_dau: 10000 });
    const b = { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'Vỡ', dong: [{ don_vi_id: h.dv, so_luong: 2 }] };
    expect((await chu.thu('POST', '/api/xuat-huy', { ...b, ly_do: ' ' })).status).toBe(400);
    const x = await chu.post('/api/xuat-huy', b);
    expect((await chu.get(`/api/chung-tu/${x.id}`)).tong).toBe(20000);
    expect((await chu.thu('POST', '/api/xuat-huy', { ...b, khoa_lap: khoa() })).status).toBe(409);
  });
});

describe('T021 T023 T024 công nợ và quỹ', () => {
  it('G-R14 thu nợ, chiết khấu, hủy phiếu thu', async () => {
    const h = await taoHang(chu, 'Nợ A', { gia_ban: 500000, ton_dau: 1 });
    const k = await khachMoi('Khách nợ');
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: k.id, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 500000 }] });
    const q0 = await tonQuy();
    const kl = khoa();
    const p = await chu.post(`/api/doi-tac/${k.id}/thanh-toan`, { khoa_lap: kl, so_tien: 200000, chiet_khau: 10000 });
    await chu.post(`/api/doi-tac/${k.id}/thanh-toan`, { khoa_lap: kl, so_tien: 200000, chiet_khau: 10000 });
    expect([await no(k.id), (await tonQuy()) - q0]).toEqual([290000, 200000]);
    expect((await chu.thu('POST', `/api/doi-tac/${k.id}/thanh-toan`, { khoa_lap: khoa(), so_tien: 300000 })).status).toBe(409);
    await chu.post(`/api/so-quy/${p.id}/huy`);
    // Hủy phiếu là coi như lần thu chưa xảy ra: trả lại cả 200.000 tiền thu lẫn 10.000 chiết khấu.
    expect([await no(k.id), await tonQuy()]).toEqual([500000, q0]);
    expect((await chu.thu('POST', `/api/so-quy/${p.id}/huy`)).status).toBe(409);
    await chu.post(`/api/doi-tac/${k.id}/dieu-chinh`, { no_cu: 500000, no_moi: 0, ghi_chu: 'xóa nợ' });
    expect(await no(k.id)).toBe(0);
    expect((await chu.thu('DELETE', `/api/doi-tac/${k.id}`)).status).toBe(409);
  });
  it('G-R15 sổ quỹ và phiếu tay; phiếu của hóa đơn không hủy tay', async () => {
    const q0 = await tonQuy();
    const p = await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien: 350000, dien_giai: 'Tiền điện', cho_quy_am: true });
    expect((await tonQuy()) - q0).toBe(-350000);
    const tc = async () => (await chu.get(`/api/bao-cao/tai-chinh?${nay()}`)).chi_phi;
    const c0 = await tc();
    await chu.post(`/api/so-quy/${p.id}/huy`);
    expect([await tonQuy(), (await tc()) - c0]).toEqual([q0, -350000]);
    expect((await chu.thu('POST', '/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien: 0, dien_giai: 'x' })).status).toBe(400);
    const h = await taoHang(chu, 'Bán để có phiếu thu', { ton_dau: 1 });
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }], thanh_toan: tm(1000) });
    const ban = (await chu.get(`/api/so-quy?${nay()}&co=100`)).dong.find((d: any) => d.loai === 'ban_hang' && !d.da_huy && !d.dao_cua_id);
    expect((await chu.thu('POST', `/api/so-quy/${ban.id}/huy`)).status).toBe(409);
  });
  it('SĐT trùng trong chi nhánh bị chặn, tìm được theo SĐT', async () => {
    await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Có số', sdt: '0912 000 001' });
    expect((await chu.thu('POST', '/api/doi-tac', { loai: 'khach', ten: 'Trùng', sdt: '0912000001' })).status).toBe(409);
    expect((await chu.get('/api/doi-tac?loai=khach&q=0912000')).dong[0].ten).toBe('Có số');
  });
});

describe('T012 T013 T014 hàng hóa', () => {
  it('G-R20 tìm không dấu và mã vạch; mã trùng; không xóa hàng có giao dịch', async () => {
    const h = await taoHang(chu, 'Phân Urê 46%', { ma_vach: '893800000001', ton_dau: 10, gia_von_dau: 9000 });
    expect((await chu.get('/api/hang-hoa/tim?q=ure phan'))[0].hang_hoa_id).toBe(h.id);
    expect((await chu.get('/api/hang-hoa/tim?q=893800000001'))[0]).toMatchObject({ hang_hoa_id: h.id, trung_ma: true });
    expect(await chu.get('/api/hang-hoa/tim?q=%25')).toHaveLength(1);
    expect((await chu.thu('POST', '/api/hang-hoa', { ten: 'x', don_vi: 'c', gia_ban: 0, ma: h.ma })).body.loi).toBe(
      `Mã hàng đã có: ${h.ma}, Phân Urê 46%`,
    );
    expect((await chu.thu('DELETE', `/api/hang-hoa/${h.id}`)).status).toBe(409);
    const tk = await chu.get(`/api/hang-hoa/${h.id}/the-kho`);
    expect(tk.dong[0]).toMatchObject({ loai: 'dau_ky', ton_cuoi: '10.000' });
    const moi = await taoHang(chu, 'Chưa bán');
    expect((await chu.thu('DELETE', `/api/hang-hoa/${moi.id}`)).status).toBe(200);
  });
  it('sửa hàng: giữ đơn vị phụ, không đổi quy đổi khi đã bán; ngừng bán thì không bán được', async () => {
    const goc = { ten: 'Sửa đơn vị', don_vi: 'kg', gia_ban: 10, ton_dau: 100 };
    const h = await taoHang(chu, goc.ten, { ...goc, don_vi_phu: [{ ten: 'Bao', quy_doi: 50, gia_ban: 450 }] });
    const ban = () =>
      chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.phu[0]!.id, so_luong: 1, don_gia: 450 }], thanh_toan: tm(450) });
    expect((await ban()).status).toBe(200);
    const sua = (quy_doi: number) =>
      chu.thu('PUT', `/api/hang-hoa/${h.id}`, { ...goc, ton_dau: 0, don_vi_phu: [{ id: h.phu[0]!.id, ten: 'Bao', quy_doi, gia_ban: 450 }] });
    expect((await sua(50)).status).toBe(200);
    expect((await sua(25)).status).toBe(409);
    await chu.post(`/api/hang-hoa/${h.id}/trang-thai`, { hoat_dong: false });
    expect((await ban()).status).toBe(409);
  });
  it('T030 phân trang và tổng trên toàn bộ kết quả lọc', async () => {
    for (let i = 0; i < 4; i++) await taoHang(chu, `Trang ${i}`, { ton_dau: 1 });
    const r = await chu.get('/api/hang-hoa?q=trang&co=3&trang=2');
    expect([r.dong.length, r.tong_so, Number(r.tong.ton)]).toEqual([1, 4, 4]);
  });
});

describe('T036 T038 T042 ca, thiết lập, lịch sử', () => {
  it('kết ca lệch phải có lý do', async () => {
    const n = await m.vao('quanly');
    await n.post('/api/ca', { tien_dau_ca: 500000 });
    const h = await taoHang(chu, 'Bán ca', { gia_ban: 42560, ton_dau: 1 });
    await n.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 42560 }], thanh_toan: tm(42560) });
    expect((await n.get('/api/ca')).dang.tien_phai_co).toBe(542560);
    expect((await n.thu('POST', '/api/ca/ket', { tien_dem: 540000 })).status).toBe(409);
    expect((await n.post('/api/ca/ket', { tien_dem: 540000, ly_do: 'Thối nhầm' })).lech).toBe(-2560);
  });
  it('lịch sử ghi lại việc hủy và đổi thiết lập', async () => {
    const h = await taoHang(chu, 'Bán rồi hủy để xem lịch sử', { ton_dau: 1 });
    const { id } = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }],
      thanh_toan: tm(1000),
    });
    await chu.post(`/api/chung-tu/${id}/huy`, { ly_do: 'Bấm nhầm' });
    const r = await chu.get('/api/nhat-ky?q=hủy hd&co=5');
    expect(r.dong[0].mo_ta).toMatch(/^Hủy HD/);
    expect((await thuNgan.thu('GET', '/api/nhat-ky')).status).toBe(403);
  });
});

describe('T027 T028 T037 báo cáo khớp sổ', () => {
  it('tổng theo mọi chiều bằng nhau; kho cuối kỳ bằng tồn; tổng quan chạy được', async () => {
    // Chủ tự bán một đơn: số của thu ngân phải đứng yên.
    const truoc = await thuNgan.get(`/api/bao-cao/cuoi-ngay?${nay()}`);
    const h = await taoHang(chu, 'Chủ bán', { ton_dau: 5 });
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 7000 }], thanh_toan: tm(7000) });
    const lay = async (theo: string) => await chu.get(`/api/bao-cao/ban-hang?theo=${theo}&${nay()}&co=200`);
    const ngay = await lay('ngay');
    for (const t of ['ngay', 'thang', 'nhan_vien', 'khach']) {
      const r = await lay(t);
      expect(r.dong.reduce((s: number, d: any) => s + d.doanh_thu, 0)).toBe(ngay.tong.doanh_thu);
    }
    for (const t of ['hang', 'nhom']) {
      const r = await lay(t);
      expect(r.dong.reduce((s: number, d: any) => s + d.doanh_thu, 0)).toBe(r.tong.doanh_thu);
    }
    const kho = await chu.get(`/api/bao-cao/kho?${nay()}`);
    const [s] = await m.db.q('select sum(so_luong) as sl, sum(gia_tri) as gt from ton_kho where chi_nhanh_id = $1', [m.a]);
    expect([Number(kho.tong.cuoi), Number(kho.tong.gt_cuoi)]).toEqual([Number(s!.sl), Number(s!.gt)]);
    const cn = await chu.get(`/api/bao-cao/cong-no?loai=khach&${nay()}`);
    expect(cn.tong.cuoi).toBe((await chu.get('/api/doi-tac?loai=khach')).tong.no);
    const tq = await chu.get(`/api/bao-cao/tong-quan?${nay()}`);
    expect(tq.nay.doanh_thu).toBe(ngay.tong.doanh_thu);
    const cuoi = await thuNgan.get(`/api/bao-cao/cuoi-ngay?${nay()}`);
    expect(cuoi.chi_cua_minh).toBe(true);
    expect(cuoi.ban.doanh_thu).toBe(truoc.ban.doanh_thu);
    const caQuay = await chu.get(`/api/bao-cao/cuoi-ngay?${nay()}`);
    expect([caQuay.chi_cua_minh, caQuay.ban.doanh_thu]).toEqual([false, ngay.tong.doanh_thu]);
  });
});
