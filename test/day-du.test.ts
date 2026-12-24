import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { trongGio } from '../server/routes/dang-nhap.ts';
import { tinhCong, tinhHoaHong, tinhLuong } from '../shared/cong.ts';
import { giamVoucher } from '../shared/khuyen-mai.ts';
import { docQr, vietQr } from '../shared/viet-qr.ts';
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
const ngay = (n: number) => new Date(Date.now() + (n * 24 + 7) * 3600_000).toISOString().slice(0, 10);
const loi = async (n: Nguoi, method: string, u: string, b?: unknown) => {
  const r = await n.thu(method, u, b);
  return [r.status, r.body.loi] as [number, string];
};
const mang = async (n: Nguoi, u: string) => Object.values(await n.get(u)) as any[];
const nhap = (dong: object[], o: object = {}) =>
  chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, da_tra: 0, ncc_id: ncc, dong, ...o });
const ban = (dong: { don_vi_id: string; so_luong: number; don_gia: number; [k: string]: unknown }[], o: object = {}) => ({
  khoa_lap: khoa(),
  dong,
  thanh_toan: tm(dong.reduce((a, d) => a + d.so_luong * d.don_gia, 0)),
  ...o,
});
const tonLo = async (id: string) => Object.fromEntries((await mang(chu, `/api/hang-hoa/${id}/lo`)).map((l) => [l.so_lo, Number(l.ton)]));
const no = async (id: string) => (await chu.get(`/api/doi-tac/${id}/so-no`)).doi_tac.no;
const khachMoi = async (ten: string, o: object = {}) => (await chu.post('/api/doi-tac', { loai: 'khach', ten, ...o })).id as string;
let ncc = '';
beforeAll(async () => {
  ncc = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'NCC đủ' })).id;
});

describe('T051 T052 vai trò và người dùng', () => {
  it('tạo, sao chép, đổi tên, xóa vai trò; vai trò đang dùng thì không xóa', async () => {
    const { ma } = await chu.post('/api/vai-tro', { ten: 'Trưởng ca', tu: 'thu_ngan' });
    expect((await mang(chu, '/api/vai-tro')).find((v) => v.ma === ma).quyen).toContain('ban.tao');
    await chu.put(`/api/vai-tro/${ma}`, { ten: 'Trưởng ca tối' });
    expect((await loi(chu, 'POST', '/api/vai-tro', { ten: 'trưởng ca tối' }))[1]).toBe('Tên vai trò đã có');
    const { id } = await chu.post('/api/nguoi-dung', { ten_dang_nhap: 'truongca', ten: 'Trưởng ca', vai_tro: ma, chi_nhanh: [m.a], mat_khau: MK });
    expect((await loi(chu, 'DELETE', `/api/vai-tro/${ma}`))[0]).toBe(409);
    await chu.thu('DELETE', `/api/nguoi-dung/${id}`);
    expect((await loi(chu, 'DELETE', `/api/vai-tro/${ma}`))[0]).toBe(200);
    expect((await loi(chu, 'DELETE', '/api/vai-tro/kho'))[0]).toBe(409);
    expect((await loi(thuNgan, 'POST', '/api/vai-tro', { ten: 'X' }))[0]).toBe(403);
  });
  it('một người: thu ngân ở chi nhánh Một, thủ kho ở chi nhánh Hai, thêm và bớt quyền riêng', async () => {
    await chu.post('/api/nguoi-dung', {
      ten_dang_nhap: 'haivai',
      ten: 'Hai vai',
      vai_tro: 'thu_ngan',
      chi_nhanh: [
        { id: m.a, vai_tro: null },
        { id: m.b, vai_tro: 'kho' },
      ],
      quyen_them: ['bao_cao.xem'],
      quyen_bot: ['kho.xuat_huy', 'khach.no'],
      mat_khau: MK,
      tao_nhan_vien: true,
    });
    const o1 = (await (await m.vao('haivai', m.a)).get('/api/toi')).quyen;
    const o2 = (await (await m.vao('haivai', m.b)).get('/api/toi')).quyen;
    expect([o1.includes('ban.tao'), o1.includes('kho.kiem'), o1.includes('bao_cao.xem'), o1.includes('khach.no')]).toEqual([
      true,
      false,
      true,
      false,
    ]);
    expect([o2.includes('ban.tao'), o2.includes('kho.kiem'), o2.includes('bao_cao.xem'), o2.includes('kho.xuat_huy')]).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect((await mang(chu, '/api/nhan-vien')).some((n) => n.ten === 'Hai vai')).toBe(true);
  });
  it('quản lý được giao phần thiết lập vẫn không cấp được quyền mình không có, qua mọi ngả', async () => {
    await chu.put('/api/vai-tro/quan_ly', {
      quyen: ['thiet_lap.sua', 'ban.tao', 'tra_hang.tao', 'hang.xem', 'khach.sua', 'khach.no', 'giao_hang.sua', 'bao_hanh.sua'],
    });
    const ql = await m.vao('quanly');
    const b = { ten_dang_nhap: 'leoquyen', ten: 'Leo', vai_tro: 'thu_ngan', chi_nhanh: [{ id: m.a, vai_tro: null }], mat_khau: MK };
    expect((await loi(ql, 'POST', '/api/nguoi-dung', { ...b, quyen_them: ['chung_tu.huy'] }))[0]).toBe(403);
    expect((await loi(ql, 'POST', '/api/nguoi-dung', { ...b, chi_nhanh: [{ id: m.a, vai_tro: 'kho' }] }))[0]).toBe(403);
    expect((await loi(ql, 'POST', '/api/nguoi-dung', { ...b, chi_nhanh: [{ id: m.b, vai_tro: null }] }))[0]).toBe(403);
    expect((await loi(ql, 'POST', '/api/nguoi-dung', { ...b, chi_nhanh: [{ id: m.a, vai_tro: 'chu' }] }))[0]).toBe(400);
    const toi = await ql.get('/api/toi');
    expect(
      (
        await loi(ql, 'PUT', `/api/nguoi-dung/${toi.id}`, {
          ten_dang_nhap: 'quanly',
          ten: 'quanly',
          vai_tro: 'quan_ly',
          chi_nhanh: [m.a],
          quyen_them: ['ban.tao'],
        })
      )[0],
    ).toBe(409);
    expect((await loi(ql, 'POST', '/api/nguoi-dung', b))[0]).toBe(200);
  });
  it('giờ được vào', async () => {
    const t2 = new Date('2026-12-21T01:30:00Z'); // thứ hai 08:30 giờ Việt Nam
    expect([
      trongGio(null, t2),
      trongGio({ 1: ['08:00', '17:00'] }, t2),
      trongGio({ 1: ['09:00', '17:00'] }, t2),
      trongGio({ 2: ['08:00', '17:00'] }, t2),
    ]).toEqual([true, true, false, false]);
    const nd = (await mang(chu, '/api/nguoi-dung')).find((n) => n.ten_dang_nhap === 'thungan2');
    const luu = (gio_vao: unknown) =>
      chu.put(`/api/nguoi-dung/${nd.id}`, { ten_dang_nhap: 'thungan2', ten: 'thungan2', vai_tro: 'thu_ngan', chi_nhanh: [m.a], gio_vao });
    const tn2 = await m.vao('thungan2');
    await luu({});
    expect((await tn2.thu('GET', '/api/toi')).status).toBe(401);
    expect(
      (
        await m.app.request('/api/dang-nhap', {
          method: 'POST',
          headers: { 'x-ung-dung': '1' },
          body: JSON.stringify({ ten_dang_nhap: 'thungan2', mat_khau: MK }),
        })
      ).status,
    ).toBe(403);
    await luu(null);
    expect((await tn2.thu('GET', '/api/toi')).status).toBe(200);
  });
  it('xóa người đã dùng phần mềm thì bị chặn, giữ lịch sử', async () => {
    const nd = (await mang(chu, '/api/nguoi-dung')).find((n) => n.ten_dang_nhap === 'thungan');
    expect((await loi(chu, 'DELETE', `/api/nguoi-dung/${nd.id}`))[1]).toMatch(/giữ lại để tra lịch sử/);
  });
});

describe('T053 T054 khóa sổ và tùy chọn cửa hàng', () => {
  it('khóa sổ: không hủy được hóa đơn cũ, phiếu quỹ cũ; mở khóa thì hủy được', async () => {
    const h = await taoHang(chu, 'Khóa sổ', { gia_ban: 1000, ton_dau: 5, gia_von_dau: 1 });
    const hd = await chu.post('/api/ban-hang', ban([{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }]));
    const p = await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien: 500, dien_giai: 'cũ', cho_quy_am: true });
    await luiNgay(m.db, `update chung_tu set thoi_gian = thoi_gian - interval '3 days' where id = $1`, [hd.id]);
    await luiNgay(m.db, `update phieu_quy set thoi_gian = thoi_gian - interval '3 days' where id = $1 or chung_tu_id = $2`, [p.id, hd.id]);
    expect((await loi(chu, 'PUT', `/api/chi-nhanh/${m.a}/khoa-so`, { den_ngay: homNay() }))[0]).toBe(409);
    await chu.put(`/api/chi-nhanh/${m.a}/khoa-so`, { den_ngay: ngay(-2) });
    expect(await loi(chu, 'POST', `/api/chung-tu/${hd.id}/huy`, HUY)).toEqual([
      409,
      expect.stringMatching(/Sổ đã khóa đến hết ngày \d\d\/\d\d\/\d{4}/),
    ]);
    expect((await loi(chu, 'POST', `/api/so-quy/${p.id}/huy`))[0]).toBe(409);
    expect(
      (await loi(chu, 'PUT', '/api/nhan-vien/cham-cong', { nhan_vien_id: (await mang(chu, '/api/nhan-vien'))[0].id, ngay: ngay(-3), cong: 1 }))[1],
    ).toMatch(/đã khóa/);
    expect((await loi(thuNgan, 'PUT', `/api/chi-nhanh/${m.a}/khoa-so`, { den_ngay: null }))[0]).toBe(403);
    expect(await ton(chu, h.id)).toEqual([4, 1, 4]);
    await chu.put(`/api/chi-nhanh/${m.a}/khoa-so`, { den_ngay: null });
    await chu.post(`/api/chung-tu/${hd.id}/huy`, HUY);
    expect(await ton(chu, h.id)).toEqual([5, 1, 5]);
  });
  it('hạn trả hàng: quá hạn thì chỉ người có quyền hủy chứng từ làm được', async () => {
    const h = await taoHang(chu, 'Hạn trả', { gia_ban: 1000, ton_dau: 5, gia_von_dau: 1 });
    const hd = await thuNgan.post('/api/ban-hang', ban([{ don_vi_id: h.dv, so_luong: 2, don_gia: 1000 }]));
    const dong = [{ dong_goc_id: (await chu.get(`/api/chung-tu/${hd.id}`)).dong[0].id, so_luong: 1 }];
    await luiNgay(m.db, `update chung_tu set thoi_gian = thoi_gian - interval '8 days' where id = $1`, [hd.id]);
    await chu.put('/api/thiet-lap', { han_tra_ngay: 7 });
    expect((await loi(thuNgan, 'POST', '/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong }))[1]).toMatch(/quá hạn trả hàng 7 ngày/);
    expect((await loi(chu, 'POST', '/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong }))[0]).toBe(200);
    await chu.put('/api/thiet-lap', { han_tra_ngay: 0 });
  });
  it('hạn mức nợ của khách', async () => {
    const h = await taoHang(chu, 'Nợ mức', { gia_ban: 100_000, ton_dau: 50, gia_von_dau: 1 });
    const k = await khachMoi('Khách mức nợ', { no_toi_da: 250_000 });
    const mua = (sl: number) => ban([{ don_vi_id: h.dv, so_luong: sl, don_gia: 100_000 }], { khach_id: k, thanh_toan: [] });
    await chu.post('/api/ban-hang', mua(2));
    expect((await loi(chu, 'POST', '/api/ban-hang', mua(1)))[1]).toMatch(/vượt hạn mức/);
    expect(await no(k)).toBe(200_000);
  });
  it('thiết lập: kênh trùng, giá trị lạ bị từ chối; lịch sử lọc theo loại việc', async () => {
    expect((await loi(chu, 'PUT', '/api/thiet-lap', { kenh_ban: ['A', 'a'] }))[0]).toBe(400);
    expect((await loi(chu, 'PUT', '/api/thiet-lap', { la: 1 }))[0]).toBe(400);
    for (const den_ngay of ['2020-01-01', null]) await chu.put(`/api/chi-nhanh/${m.b}/khoa-so`, { den_ngay });
    const r = await chu.get('/api/nhat-ky?viec=khoa_so');
    expect(r.dong.length).toBeGreaterThan(1);
    expect(new Set(r.dong.map((d: any) => d.viec))).toEqual(new Set(['khoa_so']));
  });
  it('chi nhánh: xóa được khi chưa dùng, đã có dữ liệu thì bị chặn', async () => {
    const { id } = await chu.post('/api/chi-nhanh', { ten: 'Tạm' });
    expect((await loi(chu, 'DELETE', `/api/chi-nhanh/${id}`))[0]).toBe(200);
    const b = await m.vao('chu', m.b);
    expect((await loi(b, 'DELETE', `/api/chi-nhanh/${m.a}`))[1]).toMatch(/dữ liệu liên quan/);
  });
});

describe('T046 combo và T064 sản xuất', () => {
  it('bán combo trừ thành phần, vốn bằng tổng thành phần; trả một phần nhận lại đúng', async () => {
    const a = await taoHang(chu, 'TP A', { ton_dau: 10, gia_von_dau: 1000 });
    const b = await taoHang(chu, 'TP B', { ton_dau: 10, gia_von_dau: 500 });
    const cb = await taoHang(chu, 'Combo AB', {
      loai: 'combo',
      gia_ban: 5000,
      thanh_phan: [
        { hang_hoa_id: a.id, so_luong: 2 },
        { hang_hoa_id: b.id, so_luong: 1 },
      ],
    });
    expect(await ton(chu, cb.id)).toEqual([5, 2500, 0]);
    const hd = await chu.post('/api/ban-hang', ban([{ don_vi_id: cb.dv, so_luong: 3, don_gia: 5000 }]));
    expect([await ton(chu, a.id), await ton(chu, b.id)]).toEqual([
      [4, 1000, 4000],
      [7, 500, 3500],
    ]);
    const ct = await chu.get(`/api/chung-tu/${hd.id}`);
    expect(Number(ct.dong[0].gia_tri_von)).toBe(7500);
    // Đổi công thức sau khi bán: trả hàng vẫn theo công thức lúc bán.
    await chu.put(`/api/hang-hoa/${cb.id}`, {
      ten: 'Combo AB',
      loai: 'combo',
      don_vi: 'cái',
      gia_ban: 5000,
      thanh_phan: [{ hang_hoa_id: b.id, so_luong: 1 }],
    });
    const th = await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong: [{ dong_goc_id: ct.dong[0].id, so_luong: 1 }] });
    expect([await ton(chu, a.id), await ton(chu, b.id)]).toEqual([
      [6, 1000, 6000],
      [8, 500, 4000],
    ]);
    await chu.post(`/api/chung-tu/${th.id}/huy`, HUY);
    await chu.post(`/api/chung-tu/${hd.id}/huy`, HUY);
    expect([await ton(chu, a.id), await ton(chu, b.id)]).toEqual([
      [10, 1000, 10000],
      [10, 500, 5000],
    ]);
    expect((await loi(chu, 'POST', '/api/ban-hang', ban([{ don_vi_id: cb.dv, so_luong: 11, don_gia: 5000 }])))[1]).toMatch(/TP B chỉ còn 10/);
    expect(
      (
        await loi(chu, 'POST', '/api/nhap-hang', {
          cho_quy_am: true,
          khoa_lap: khoa(),
          hoan_thanh: true,
          ncc_id: ncc,
          dong: [{ don_vi_id: cb.dv, so_luong: 1 }],
        })
      )[0],
    ).toBe(400);
    expect(
      (
        await loi(chu, 'POST', '/api/hang-hoa', {
          ten: 'Lồng',
          don_vi: 'bộ',
          gia_ban: 1,
          loai: 'combo',
          thanh_phan: [{ hang_hoa_id: cb.id, so_luong: 1 }],
        })
      )[0],
    ).toBe(400);
  });
  it('sản xuất 4: trừ 8 A và 2 B, giá vốn thành phẩm bằng vốn thành phần; hủy thì về như cũ', async () => {
    const a = await taoHang(chu, 'NL A', { ton_dau: 10, gia_von_dau: 1000 });
    const b = await taoHang(chu, 'NL B', { ton_dau: 10, gia_von_dau: 600 });
    const sx = await taoHang(chu, 'Thành phẩm', {
      san_xuat: true,
      thanh_phan: [
        { hang_hoa_id: a.id, so_luong: 2 },
        { hang_hoa_id: b.id, so_luong: 0.5 },
      ],
    });
    const p = await chu.post('/api/san-xuat', { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: sx.dv, so_luong: 4 }] });
    expect([await ton(chu, sx.id), await ton(chu, a.id), await ton(chu, b.id)]).toEqual([
      [4, 2300, 9200],
      [2, 1000, 2000],
      [8, 600, 4800],
    ]);
    expect((await loi(chu, 'POST', '/api/san-xuat', { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: sx.dv, so_luong: 2 }] }))[1]).toMatch(
      /NL A chỉ còn 2/,
    );
    await chu.post(`/api/chung-tu/${p.id}/huy`, HUY);
    expect([await ton(chu, sx.id), await ton(chu, a.id), await ton(chu, b.id)]).toEqual([
      [0, 2300, 0],
      [10, 1000, 10000],
      [10, 600, 6000],
    ]);
    expect((await loi(chu, 'POST', '/api/san-xuat', { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: a.dv, so_luong: 1 }] }))[0]).toBe(400);
    expect(
      (
        await loi(chu, 'PUT', `/api/hang-hoa/${a.id}`, {
          ten: 'NL A',
          don_vi: 'cái',
          gia_ban: 0,
          san_xuat: true,
          thanh_phan: [{ hang_hoa_id: sx.id, so_luong: 1 }],
        })
      )[1],
    ).toMatch(/chính nó/);
    expect((await loi(thuNgan, 'POST', '/api/san-xuat', { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: sx.dv, so_luong: 1 }] }))[0]).toBe(
      403,
    );
  });
});

describe('T062 lô, hạn dùng', () => {
  it('bán lấy lô gần hết hạn trước, bỏ qua lô hết hạn; trả hàng về đúng lô', async () => {
    const h = await taoHang(chu, 'Có lô', { gia_ban: 1000, theo_doi: 'lo' });
    expect(
      (
        await loi(chu, 'POST', '/api/nhap-hang', {
          cho_quy_am: true,
          khoa_lap: khoa(),
          hoan_thanh: true,
          ncc_id: ncc,
          dong: [{ don_vi_id: h.dv, so_luong: 5 }],
        })
      )[1],
    ).toMatch(/Chưa nhập số lô/);
    const pn = await nhap([
      {
        don_vi_id: h.dv,
        so_luong: 12,
        don_gia: 500,
        lo: [
          { so_lo: 'CU', han_dung: ngay(-1), so_luong: 2 },
          { so_lo: 'GAN', han_dung: ngay(10), so_luong: 4 },
          { so_lo: 'XA', han_dung: ngay(100), so_luong: 6 },
        ],
      },
    ]);
    const hd = await chu.post('/api/ban-hang', ban([{ don_vi_id: h.dv, so_luong: 5, don_gia: 1000 }]));
    expect(await tonLo(h.id)).toEqual({ CU: 2, XA: 5 });
    expect((await loi(chu, 'POST', `/api/chung-tu/${pn.id}/huy`, HUY))[0]).toBe(409);
    expect((await loi(chu, 'POST', '/api/ban-hang', ban([{ don_vi_id: h.dv, so_luong: 6, don_gia: 1000 }])))[1]).toMatch(/CU đã hết hạn/);
    const d = (await chu.get(`/api/chung-tu/${hd.id}`)).dong[0];
    expect(d.lo.map((l: any) => [l.so_lo, Number(l.so_luong)])).toEqual([
      ['GAN', 4],
      ['XA', 1],
    ]);
    await chu.post('/api/tra-hang', {
      khoa_lap: khoa(),
      hoa_don_id: hd.id,
      dong: [{ dong_goc_id: d.id, so_luong: 1, lo: [{ id: d.lo[1].id, so_luong: 1 }] }],
    });
    expect(await tonLo(h.id)).toEqual({ CU: 2, XA: 6 });
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong: [{ dong_goc_id: d.id, so_luong: 2 }] });
    expect(await tonLo(h.id)).toEqual({ CU: 2, GAN: 2, XA: 6 });
    // Xuất hủy tự lấy lô hết hạn trước; chọn lô quá số còn lại thì bị chặn.
    await chu.post('/api/xuat-huy', { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'hết hạn', dong: [{ don_vi_id: h.dv, so_luong: 2 }] });
    expect(await tonLo(h.id)).toEqual({ GAN: 2, XA: 6 });
    expect(
      (await loi(chu, 'POST', '/api/ban-hang', ban([{ don_vi_id: h.dv, so_luong: 3, don_gia: 1000, lo: [{ id: d.lo[0].id, so_luong: 3 }] }])))[1],
    ).toMatch(/lô GAN không còn đủ/);
    expect((await chu.get('/api/lo?han=sap')).dong.map((l: any) => l.so_lo)).toContain('GAN');
  });
  it('chuyển kho mang theo lô; kiểm kho theo từng lô', async () => {
    const h = await taoHang(chu, 'Lô chuyển', { theo_doi: 'lo' });
    await nhap([{ don_vi_id: h.dv, so_luong: 10, don_gia: 100, lo: [{ so_lo: 'A1', han_dung: ngay(50), so_luong: 10 }] }]);
    const ch = await chu.post('/api/chuyen-hang', {
      khoa_lap: khoa(),
      hoan_thanh: true,
      chi_nhanh_den_id: m.b,
      dong: [{ don_vi_id: h.dv, so_luong: 4 }],
    });
    const b = await m.vao('chu', m.b);
    await b.post(`/api/chuyen-hang/${ch.id}/nhan`);
    expect((await mang(b, `/api/hang-hoa/${h.id}/lo`)).map((l) => [l.so_lo, Number(l.ton)])).toEqual([['A1', 4]]);
    await chu.post('/api/kiem-kho', {
      khoa_lap: khoa(),
      hoan_thanh: true,
      dong: [
        {
          don_vi_id: h.dv,
          so_luong: 7,
          ton_luc_dem: 6,
          lo: [
            { so_lo: 'A1', han_dung: ngay(50), so_luong: 5 },
            { so_lo: 'LẠC', han_dung: null, so_luong: 2 },
          ],
        },
      ],
    });
    expect([await tonLo(h.id), (await ton(chu, h.id))[0]]).toEqual([{ A1: 5, LẠC: 2 }, 7]);
  });
  it('bật theo dõi lô khi đã có tồn: phần cũ là chưa ghi lô, vẫn bán được', async () => {
    const h = await taoHang(chu, 'Lô bật sau', { gia_ban: 10, ton_dau: 3, gia_von_dau: 1 });
    await chu.put(`/api/hang-hoa/${h.id}`, { ten: 'Lô bật sau', don_vi: 'cái', gia_ban: 10, theo_doi: 'lo' });
    await nhap([{ don_vi_id: h.dv, so_luong: 1, lo: [{ so_lo: 'M', so_luong: 1 }] }]);
    await chu.post('/api/ban-hang', ban([{ don_vi_id: h.dv, so_luong: 2, don_gia: 10 }]));
    expect([await tonLo(h.id), (await ton(chu, h.id))[0]]).toEqual([{}, 2]);
    expect((await loi(chu, 'PUT', `/api/hang-hoa/${h.id}`, { ten: 'Lô bật sau', don_vi: 'cái', gia_ban: 10 }))[0]).toBe(409);
  });
});

describe('T063 serial và T067 bảo hành', () => {
  it('nhập từng serial, bán phải chọn serial, không bán hai lần, trả về rồi bán lại được', async () => {
    const h = await taoHang(chu, 'Máy serial', { gia_ban: 1000, theo_doi: 'serial', bao_hanh: 12, bao_tri: 6 });
    const sn = (ds: string[]) => ds.map((so_lo) => ({ so_lo, so_luong: 1 }));
    expect(
      (
        await loi(chu, 'POST', '/api/nhap-hang', {
          cho_quy_am: true,
          khoa_lap: khoa(),
          hoan_thanh: true,
          ncc_id: ncc,
          dong: [{ don_vi_id: h.dv, so_luong: 3, lo: sn(['S1', 'S2']) }],
        })
      )[0],
    ).toBe(400);
    await nhap([{ don_vi_id: h.dv, so_luong: 3, don_gia: 500, lo: sn(['S1', 'S2', 'S3']) }]);
    expect(
      (
        await loi(chu, 'POST', '/api/nhap-hang', {
          cho_quy_am: true,
          khoa_lap: khoa(),
          hoan_thanh: true,
          ncc_id: ncc,
          dong: [{ don_vi_id: h.dv, so_luong: 1, lo: sn(['s1']) }],
        })
      )[1],
    ).toMatch(/đang có trong kho/);
    const [tim] = await mang(chu, '/api/hang-hoa/tim?q=s2');
    expect([tim.ma, tim.lo.so_lo]).toEqual([h.ma, 'S2']);
    expect((await loi(chu, 'POST', '/api/ban-hang', ban([{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }])))[1]).toMatch(/chọn serial/);
    const k = await khachMoi('Khách bảo hành');
    const mua = () => ban([{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000, lo: [{ id: tim.lo.id, so_luong: 1 }] }], { khach_id: k });
    const hd = await chu.post('/api/ban-hang', mua());
    expect((await loi(chu, 'POST', '/api/ban-hang', mua()))[1]).toMatch(/serial S2 không còn/);
    const bh = (await chu.get('/api/bao-hanh?q=s2')).dong[0];
    expect([bh.ma, bh.serial, bh.bao_hanh, bh.con_ngay > 360, bh.bao_tri_toi > homNay()]).toEqual([hd.ma, 'S2', 12, true, true]);
    // Hàng chỉ có lịch bảo trì: không có ngày hết bảo hành, cũng không nằm trong danh sách đã hết hạn.
    const bt = await taoHang(chu, 'Máy chỉ bảo trì', { gia_ban: 1000, bao_tri: 6 });
    await nhap([{ don_vi_id: bt.dv, so_luong: 1, don_gia: 500 }]);
    await chu.post('/api/ban-hang', ban([{ don_vi_id: bt.dv, so_luong: 1, don_gia: 1000 }]));
    const [chi] = (await chu.get('/api/bao-hanh?q=may+chi+bao+tri')).dong;
    expect([chi.bao_hanh, chi.het_bao_hanh, chi.con_ngay]).toEqual([0, null, null]);
    for (const tt of ['het', 'con']) expect((await chu.get(`/api/bao-hanh?q=may+chi+bao+tri&trang_thai=${tt}`)).dong).toEqual([]);
    const d = (await chu.get(`/api/chung-tu/${hd.id}`)).dong[0];
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong: [{ dong_goc_id: d.id, so_luong: 1 }] });
    expect((await chu.get('/api/bao-hanh?q=s2')).dong).toEqual([]);
    await chu.post('/api/ban-hang', mua());
    expect(await tonLo(h.id)).toEqual({ S1: 1, S3: 1 });
    expect((await mang(chu, `/api/lo/${tim.lo.id}/lich-su`)).map((x) => Number(x.so_luong))).toEqual([-1, 1, -1, 1]);
    expect(
      (
        await loi(chu, 'POST', '/api/hang-hoa', {
          ten: 'Combo serial',
          don_vi: 'bộ',
          gia_ban: 1,
          loai: 'combo',
          thanh_phan: [{ hang_hoa_id: h.id, so_luong: 1 }],
        })
      )[0],
    ).toBe(409);
  });
  it('phiếu sửa chữa: trả máy có phí thì có phiếu thu, mở lại thì hủy phiếu', async () => {
    const tien = async () => (await chu.get(`/api/so-quy?tu=${homNay()}&den=${homNay()}`)).tong.ton;
    const truoc = await tien();
    const s = await thuNgan.post('/api/sua-chua', { ten_hang: 'Máy bơm', tinh_trang: 'Không lên nguồn', phi: 150_000 });
    await thuNgan.post(`/api/sua-chua/${s.id}/trang-thai`, { trang_thai: 'da_tra' });
    expect((await tien()) - truoc).toBe(150_000);
    expect((await loi(thuNgan, 'POST', `/api/sua-chua/${s.id}/trang-thai`, { trang_thai: 'xong' }))[0]).toBe(403);
    await chu.post(`/api/sua-chua/${s.id}/trang-thai`, { trang_thai: 'xong' });
    expect((await tien()) - truoc).toBe(0);
  });
});

describe('T065 đổi hàng một bước', () => {
  it('trả áo 100, lấy áo 150: khách trả thêm 50, quỹ chỉ tăng 50; gửi lại không ghi hai lần', async () => {
    const a = await taoHang(chu, 'Áo cũ', { gia_ban: 100, ton_dau: 5, gia_von_dau: 60 });
    const b = await taoHang(chu, 'Áo mới', { gia_ban: 150, ton_dau: 5, gia_von_dau: 90 });
    const hd = await chu.post('/api/ban-hang', ban([{ don_vi_id: a.dv, so_luong: 1, don_gia: 100 }]));
    const d = (await chu.get(`/api/chung-tu/${hd.id}`)).dong[0];
    const quy = async () => (await chu.get(`/api/so-quy?tu=${homNay()}&den=${homNay()}&quy=tien_mat`)).tong.ton;
    const truoc = await quy();
    const goi = {
      tra: { khoa_lap: khoa(), hoa_don_id: hd.id, dong: [{ dong_goc_id: d.id, so_luong: 1 }] },
      ban: { khoa_lap: khoa(), dong: [{ don_vi_id: b.dv, so_luong: 1, don_gia: 150 }] },
      chenh: 40,
    };
    expect((await loi(chu, 'POST', '/api/doi-hang', goi))[1]).toMatch(/khách trả thêm 50/);
    expect((await ton(chu, a.id))[0]).toBe(4);
    const r = await chu.post('/api/doi-hang', { ...goi, chenh: 50 });
    expect((await chu.post('/api/doi-hang', { ...goi, chenh: 50 })).ban.id).toBe(r.ban.id);
    expect([(await quy()) - truoc, (await ton(chu, a.id))[0], (await ton(chu, b.id))[0]]).toEqual([50, 5, 4]);
    expect((await chu.get(`/api/chung-tu/${r.ban.id}`)).doi_cung.ma).toBe(r.tra.ma);
  });
});

describe('T066 giao hàng', () => {
  it('thu hộ 200, phí 30: giao xong khách hết nợ, bên giao nợ mình 170; nộp tiền thì về 0', async () => {
    const h = await taoHang(chu, 'Giao', { gia_ban: 100_000, ton_dau: 50, gia_von_dau: 1 });
    const k = await khachMoi('Khách giao');
    const gh = (await chu.post('/api/doi-tac', { loai: 'giao_hang', ten: 'Xe ôm' })).id;
    const giao = { nguoi_nhan: 'Bà Ba', dia_chi: 'Ấp 1', doi_tac_id: gh, phi: 30_000, thu_ho: true };
    const mua = (o: object) => ban([{ don_vi_id: h.dv, so_luong: 2, don_gia: 100_000 }], { khach_id: k, thanh_toan: [], giao: { ...giao, ...o } });
    expect((await loi(chu, 'POST', '/api/ban-hang', mua({ doi_tac_id: null })))[0]).toBe(400);
    const hd = await chu.post('/api/ban-hang', mua({}));
    expect([await no(k), await no(gh)]).toEqual([200_000, 0]);
    await thuNgan.post(`/api/giao-hang/${hd.id}/trang-thai`, { trang_thai: 'da_giao' });
    expect([await no(k), await no(gh)]).toEqual([0, -170_000]);
    expect((await loi(chu, 'POST', `/api/chung-tu/${hd.id}/huy`, HUY))[1]).toMatch(/đã giao xong/);
    expect((await loi(thuNgan, 'POST', `/api/giao-hang/${hd.id}/trang-thai`, { trang_thai: 'dang_giao' }))[0]).toBe(403);
    const tt = (so_tien: number) => ({ khoa_lap: khoa(), so_tien, phuong_thuc: 'tien_mat' });
    expect((await loi(chu, 'POST', `/api/doi-tac/${gh}/thanh-toan`, tt(180_000)))[0]).toBe(409);
    const p = await chu.post(`/api/doi-tac/${gh}/thanh-toan`, tt(170_000));
    expect([p.ma.slice(0, 2), await no(gh)]).toEqual(['PT', 0]);
    await chu.post(`/api/so-quy/${p.id}/huy`);
    expect(await no(gh)).toBe(-170_000);
    await chu.post(`/api/giao-hang/${hd.id}/trang-thai`, { trang_thai: 'da_hoan' });
    expect([await no(k), await no(gh)]).toEqual([200_000, 0]);
    await chu.post(`/api/chung-tu/${hd.id}/huy`, HUY);
    expect(await no(k)).toBe(0);
    expect((await chu.get(`/api/giao-hang?q=${hd.ma}`)).dong[0]).toMatchObject({ trang_thai: 'da_hoan', trang_thai_hd: 'huy', cho_xu_ly: false });
  });
});

describe('T068 T069 T070 T071 T072 nhóm khách, coupon, điểm, QR, kênh', () => {
  it('nhóm khách giảm 5%: thu ngân được áp mức nhóm, giảm hơn thì bị chặn; đủ mức mua thì tự lên nhóm', async () => {
    const h = await taoHang(chu, 'Nhóm', { gia_ban: 100_000, ton_dau: 100, gia_von_dau: 1 });
    await chu.post('/api/nhom-khach', { ten: 'Thân thiết', giam: 5, mua_tu: 500_000 });
    const k = await khachMoi('Khách nhóm');
    const mua = (giam: number) => ({
      khoa_lap: khoa(),
      khach_id: k,
      dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 100_000 }],
      giam_gia: giam,
      thanh_toan: tm(500_000 - giam),
    });
    expect((await loi(thuNgan, 'POST', '/api/ban-hang', mua(25_000)))[0]).toBe(403);
    await thuNgan.post('/api/ban-hang', mua(0));
    expect((await thuNgan.get('/api/doi-tac?loai=khach&q=khach nhom')).dong[0]).toMatchObject({ nhom: 'Thân thiết', nhom_giam: '5.00' });
    await thuNgan.post('/api/ban-hang', mua(25_000));
    expect((await loi(thuNgan, 'POST', '/api/ban-hang', mua(25_001)))[0]).toBe(403);
  });
  it('coupon 10% tối đa 15.000, dùng 2 lần; hủy hóa đơn thì trả lại lượt', async () => {
    expect([
      giamVoucher({ kieu: 'phan_tram', giam: 10, giam_toi_da: 15_000 }, 100_000),
      giamVoucher({ kieu: 'phan_tram', giam: 10, giam_toi_da: 15_000 }, 200_000),
      giamVoucher({ kieu: 'tien', giam: 50, giam_toi_da: 0 }, 30),
    ]).toEqual([10_000, 15_000, 30]);
    const h = await taoHang(chu, 'Coupon', { gia_ban: 200_000, ton_dau: 100, gia_von_dau: 1 });
    await chu.post('/api/voucher', { ma: 'TET10', so_luong: 1, giam: 10, kieu: 'phan_tram', giam_toi_da: 15_000, so_lan: 2, den_ngay: ngay(3) });
    const mua = (giam: number) => ({
      khoa_lap: khoa(),
      voucher: 'tet10',
      dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 200_000 }],
      giam_gia: giam,
      thanh_toan: tm(200_000 - giam),
    });
    expect((await loi(thuNgan, 'POST', '/api/ban-hang', mua(20_000)))[0]).toBe(403);
    const a = await thuNgan.post('/api/ban-hang', mua(15_000));
    await thuNgan.post('/api/ban-hang', mua(15_000));
    expect((await loi(thuNgan, 'POST', '/api/ban-hang', mua(15_000)))[1]).toMatch(/hết lượt/);
    expect((await loi(thuNgan, 'GET', '/api/voucher/tra?ma=TET10'))[1]).toMatch(/hết lượt/);
    await chu.post(`/api/chung-tu/${a.id}/huy`, HUY);
    await thuNgan.post('/api/ban-hang', mua(15_000));
  });
  it('trả bằng điểm: 10 điểm × 1.000, thiếu điểm bị chặn, hủy trả lại điểm', async () => {
    await chu.put('/api/thiet-lap', { diem_muc: 10_000, diem_gia: 1000 });
    const h = await taoHang(chu, 'Điểm', { gia_ban: 100_000, ton_dau: 100, gia_von_dau: 1 });
    const k = await khachMoi('Khách điểm');
    const mua = (diem: number, giam = diem * 1000) => ({
      khoa_lap: khoa(),
      khach_id: k,
      diem_dung: diem,
      giam_gia: giam,
      dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 100_000 }],
      thanh_toan: tm(100_000 - giam),
    });
    const diem = async () => (await chu.get(`/api/doi-tac/${k}/so-no`)).doi_tac.diem;
    expect((await loi(thuNgan, 'POST', '/api/ban-hang', mua(5)))[1]).toMatch(/chỉ có 0 điểm/);
    await thuNgan.post('/api/ban-hang', mua(0));
    expect(await diem()).toBe(10);
    expect((await loi(thuNgan, 'POST', '/api/ban-hang', mua(10, 5000)))[0]).toBe(400);
    const hd = await thuNgan.post('/api/ban-hang', mua(10));
    expect(await diem()).toBe(9);
    await chu.post(`/api/chung-tu/${hd.id}/huy`, HUY);
    expect(await diem()).toBe(10);
    await chu.put('/api/thiet-lap', { diem_muc: 0, diem_gia: 0 });
  });
  it('mã QR chuyển khoản: đủ trường, CRC đúng', () => {
    // CRC-16/CCITT-FALSE của "123456789" là 29B1.
    expect(docQr.crc('123456789')).toBe('29B1');
    const s = vietQr({ nganHang: '970436', taiKhoan: '0123456789', soTien: 150000, noiDung: 'Thanh toán HD000001' });
    expect(s.startsWith('00020101021238')).toBe(true);
    expect(s).toContain('0010A000000727');
    expect(s).toContain('0006970436');
    expect(s).toContain('01100123456789');
    expect(s).toContain('0208QRIBFTTA');
    expect(s).toContain('5303704');
    expect(s).toContain('5406150000');
    expect(s).toContain('Thanh toan HD000001');
    expect(docQr.crc(s.slice(0, -4))).toBe(s.slice(-4));
  });
  it('kênh bán vào báo cáo; chi phí nhập khác vào giá vốn, không vào nợ nhà cung cấp', async () => {
    const h = await taoHang(chu, 'Kênh', { gia_ban: 7000 });
    const truoc = await no(ncc);
    await nhap([{ don_vi_id: h.dv, so_luong: 10, don_gia: 1000 }], { chi_phi: 1000, chi_phi_khac: 4000 });
    expect([(await no(ncc)) - truoc, await ton(chu, h.id)]).toEqual([11_000, [10, 1500, 15000]]);
    await chu.post('/api/ban-hang', ban([{ don_vi_id: h.dv, so_luong: 1, don_gia: 7000 }], { kenh: 'Zalo' }));
    const r = await chu.get(`/api/bao-cao/ban-hang?theo=kenh&tu=${homNay()}&den=${homNay()}`);
    expect(r.dong.find((d: any) => d.ten === 'Zalo').doanh_thu).toBe(7000);
  });
});

describe('T057 đến T061 nhân viên', () => {
  const N = { muon_tu: 5, som_tu: 5, them_tu: 30, gio_chuan: 8 };
  const ca = { bat_dau: '08:00', ket_thuc: '17:00', cong: 1 };
  it('đi muộn, về sớm, làm thêm, ca đêm', () => {
    expect(tinhCong('lam', ca, null, null, N)).toEqual({ cong: 1, phut_lam: 540, phut_muon: 0, phut_som: 0, phut_them: 0 });
    expect(tinhCong('lam', ca, '08:05', '16:55', N)).toMatchObject({ phut_muon: 0, phut_som: 0, phut_lam: 530 });
    expect(tinhCong('lam', ca, '08:20', '18:00', N)).toEqual({ cong: 1, phut_lam: 520, phut_muon: 20, phut_som: 0, phut_them: 60 });
    expect(tinhCong('lam', ca, '08:00', '17:20', N).phut_them).toBe(0);
    expect(tinhCong('lam', { bat_dau: '22:00', ket_thuc: '06:00', cong: 1 }, '00:30', '07:00', N)).toEqual({
      cong: 1,
      phut_lam: 330,
      phut_muon: 150,
      phut_som: 0,
      phut_them: 60,
    });
    expect(tinhCong('nghi', ca, null, null, N)).toMatchObject({ cong: 0, phut_lam: 0 });
    expect(tinhCong('phep', ca, null, null, N)).toMatchObject({ cong: 1, phut_lam: 540 });
  });
  const cham = (o: object = {}) => ({
    ngay: '2026-12-01',
    loai: 'lam' as const,
    cong: 1,
    phut_lam: 480,
    phut_muon: 0,
    phut_som: 0,
    phut_them: 0,
    ca_id: null,
    ...o,
  });
  const muc = {
    loai_luong: 'cong' as const,
    muc_luong: 240_000,
    he_so_them: 150,
    hoa_hong: 0,
    phu_cap: [
      { ten: 'Xăng', kieu: 'thang' as const, so: 200_000 },
      { ten: 'Cơm', kieu: 'cong' as const, so: 30_000 },
    ],
    giam_tru: [{ ten: 'Đi muộn', kieu: 'lan_muon' as const, so: 20_000 }],
    thuong_muc: [
      { tu: 1_000_000, thuong: 50_000 },
      { tu: 5_000_000, thuong: 300_000 },
    ],
  };
  const o = { gio_chuan: 8, cong_chuan: 0, ngay_le: [{ ngay: '2026-12-02', he_so: 3 }], noi_tra: true };
  it('lương: ngày lễ hệ số 3, làm thêm 150%, phụ cấp, giảm trừ, thưởng theo mức doanh thu', () => {
    const l = tinhLuong(muc, [cham(), cham({ ngay: '2026-12-02' }), cham({ ngay: '2026-12-03', phut_them: 120, phut_muon: 10 })], 2_000_000, o);
    // 5 công quy đổi × 240.000; 2 giờ × 30.000 × 150%.
    expect(l).toMatchObject({ cong: 3, gio: 24, luong_chinh: 1_200_000, lam_them: 90_000, phu_cap: 290_000, giam_tru: 20_000, thuong_muc: 50_000 });
    expect(tinhLuong({ ...muc, loai_luong: 'thang', muc_luong: 5_200_000 }, [cham()], 0, { ...o, cong_chuan: 26 }).luong_chinh).toBe(200_000);
    expect(tinhLuong({ ...muc, loai_luong: 'thang', muc_luong: 5_200_000 }, [cham()], 0, { ...o, noi_tra: false })).toMatchObject({
      luong_chinh: 0,
      phu_cap: 30_000,
    });
    expect(tinhLuong({ ...muc, loai_luong: 'gio', muc_luong: 30_000 }, [cham({ phut_lam: 450 })], 0, o).luong_chinh).toBe(225_000);
  });
  it('hoa hồng: hàng trước, nhóm sau, rồi mức chung', () => {
    const b = {
      muc_chung: 1,
      dong: [
        { nhom_id: 'n', hang_hoa_id: null, kieu: 'phan_tram' as const, muc: 5 },
        { nhom_id: null, hang_hoa_id: 'h', kieu: 'tien' as const, muc: 2000 },
      ],
    };
    const ds = [
      { hang_hoa_id: 'h', nhom_id: 'n', doanh_thu: 100_000, so_luong: 3 },
      { hang_hoa_id: 'x', nhom_id: 'n', doanh_thu: 100_000, so_luong: 1 },
      { hang_hoa_id: 'y', nhom_id: null, doanh_thu: 100_000, so_luong: 1 },
    ];
    expect([tinhHoaHong(ds, b, 9), tinhHoaHong(ds, null, 2)]).toEqual([12_000, 6000]);
  });
  it('hồ sơ, ca, lịch lặp tuần, chấm theo lịch, bảng lương, ứng dư sang tháng sau, trả nhiều lần', async () => {
    const { id } = await chu.post('/api/nhan-vien', { ten: 'Chị Tư', phong_ban: 'Kho', chi_nhanh_id: m.a });
    expect((await mang(chu, '/api/nhan-vien')).find((n) => n.id === id)).toMatchObject({
      ten: 'Chị Tư',
      ma: expect.stringMatching(/^NV/),
      ten_dang_nhap: null,
    });
    await chu.put(`/api/nhan-vien/${id}/muc`, { loai_luong: 'ca', muc_luong: 100_000 });
    const c1 = await chu.post('/api/ca-truc', { ten: 'Sáng', bat_dau: '07:00', ket_thuc: '11:00', cong: 0.5 });
    const thang = homNay().slice(0, 7);
    expect(await chu.post('/api/lich-lam', { nhan_vien: [id], ca_id: c1.id, ngay: [homNay()], lap_den: ngay(21) })).toEqual({ them: 4, trung: [] });
    expect(await chu.post('/api/lich-lam', { nhan_vien: [id], ca_id: c1.id, ngay: [homNay()] })).toEqual({ them: 0, trung: [] });
    expect(await chu.post('/api/nhan-vien/cham-hang-loat', { tu: homNay(), den: ngay(21) })).toEqual({ cham: 1, bo_qua: [] });
    expect(await chu.post('/api/lich-lam/xoa', { nhan_vien_id: id, ca_id: c1.id, ngay: ngay(7), ca_sau: true })).toEqual({ bo: 3 });
    await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: id, ngay: homNay(), ca_id: c1.id, vao: '07:30', ra: '11:00' });
    expect((await chu.get(`/api/lich-lam?tu=${homNay()}&den=${homNay()}`)).cham.find((k: any) => k.nhan_vien_id === id)).toMatchObject({
      phut_muon: 30,
      cong: 0.5,
    });
    expect((await loi(chu, 'DELETE', `/api/ca-truc/${c1.id}`))[1]).toMatch(/dữ liệu liên quan/);
    const luong = async () => (await mang(chu, `/api/nhan-vien/luong?thang=${thang}`)).find((n) => n.id === id);
    await chu.post(`/api/nhan-vien/${id}/tam-ung`, { khoa_lap: khoa(), so_tien: 130_000, cho_quy_am: true });
    expect(await luong()).toMatchObject({ luong_chinh: 100_000, no_ung: 130_000, tam_ung: 100_000, thuc_nhan: 0 });
    await chu.post(`/api/nhan-vien/${id}/chot-luong`, { thang, thuong: 80_000 });
    expect(await luong()).toMatchObject({ tam_ung: 130_000, thuc_nhan: 50_000, trang_thai: 'da_chot' });
    const tra = (so_tien?: number) => chu.thu('POST', `/api/nhan-vien/${id}/tra-luong`, { thang, so_tien, cho_quy_am: true });
    expect((await tra(20_000)).status).toBe(200);
    expect(await luong()).toMatchObject({ da_tra: 20_000, trang_thai: 'tra_mot_phan' });
    expect((await tra(40_000)).status).toBe(409);
    expect((await loi(chu, 'POST', `/api/nhan-vien/${id}/bo-chot`, { thang }))[0]).toBe(409);
    await tra();
    expect((await luong()).trang_thai).toBe('da_tra');
    expect((await loi(chu, 'DELETE', `/api/nhan-vien/${id}`))[1]).toMatch(/dữ liệu liên quan/);
    expect((await loi(thuNgan, 'GET', '/api/nhan-vien'))[0]).toBe(403);
  });
  it('người chỉ có quyền chấm công thì không thấy mức lương', async () => {
    await chu.post('/api/nguoi-dung', {
      ten_dang_nhap: 'totruong',
      ten: 'Tổ trưởng',
      vai_tro: 'kho',
      chi_nhanh: [m.a],
      quyen_them: ['cham_cong.sua'],
      mat_khau: MK,
    });
    const tt = await m.vao('totruong');
    expect(JSON.stringify(await tt.get('/api/nhan-vien'))).not.toMatch(/muc_luong|hoa_hong"/);
    expect((await loi(tt, 'GET', `/api/nhan-vien/luong?thang=${homNay().slice(0, 7)}`))[0]).toBe(403);
    expect((await loi(tt, 'GET', '/api/hoa-hong'))[0]).toBe(403);
  });
});

describe('T056 ảnh hàng, hàng cùng mẫu; T063 danh sách serial', () => {
  it('ảnh trả riêng theo địa chỉ, danh sách chỉ báo có ảnh; bản sao cùng mẫu nối được với hàng gốc', async () => {
    const anh = `data:image/png;base64,${'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='}`;
    const goc = await chu.post('/api/hang-hoa', { ten: 'Áo mẫu đỏ', don_vi: 'cái', gia_ban: 1000, anh });
    const xanh = await chu.post('/api/hang-hoa', { ten: 'Áo mẫu xanh', don_vi: 'cái', gia_ban: 1000, cung_loai: goc.id });
    const [t] = await mang(chu, `/api/hang-hoa/tim?q=${encodeURIComponent('áo mẫu đỏ')}`);
    expect([t.co_anh, t.anh]).toEqual([true, undefined]);
    expect((await chu.thu('GET', `/api/hang-hoa/${goc.id}/anh`)).status).toBe(200);
    expect((await chu.thu('GET', `/api/hang-hoa/${xanh.id}/anh`)).status).toBe(404);
    expect((await chu.get(`/api/hang-hoa/${goc.id}`)).hang_cung_loai.map((h: any) => h.ten)).toEqual(['Áo mẫu xanh']);
    expect(
      (await loi(chu, 'POST', '/api/hang-hoa', { ten: 'Ảnh lạ', don_vi: 'cái', gia_ban: 1, anh: 'data:text/html;base64,PHNjcmlwdD4=' }))[0],
    ).toBe(400);
  });
  it('lọc serial còn trong kho và đã xuất', async () => {
    const h = await taoHang(chu, 'Máy để lọc', { theo_doi: 'serial' });
    await nhap([{ don_vi_id: h.dv, so_luong: 2, don_gia: 500, lo: ['LOC1', 'LOC2'].map((so_lo) => ({ so_lo, so_luong: 1 })) }]);
    const [tim] = await mang(chu, '/api/hang-hoa/tim?q=loc1');
    await chu.post('/api/ban-hang', ban([{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000, lo: [{ id: tim.lo.id, so_luong: 1 }] }]));
    const con = (await chu.get('/api/lo?loai=serial&co=200')).dong;
    const xuat = (await chu.get('/api/lo?loai=serial&da_xuat=1&co=200')).dong;
    expect(con.every((l: any) => Number(l.ton) > 0)).toBe(true);
    expect(con.some((l: any) => l.so_lo === 'LOC2')).toBe(true);
    expect(xuat.some((l: any) => l.so_lo === 'LOC1')).toBe(true);
    expect(xuat.every((l: any) => Number(l.ton) === 0)).toBe(true);
  });
});

describe('T048 phân tích', () => {
  it('ba trang trả số, tổng theo kênh bằng doanh thu', async () => {
    for (const ten of ['PT 1', 'PT 2', 'PT 3', 'PT 4']) {
      const h = await taoHang(chu, ten, { ton_dau: 5 });
      await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 7000 }], thanh_toan: tm(7000) });
    }
    const ky = `tu=${homNay()}&den=${homNay()}`;
    const kd = await chu.get(`/api/phan-tich/kinh-doanh?${ky}`);
    expect(kd.kenh.reduce((a: number, k: any) => a + k.doanh_thu, 0)).toBe(kd.nay.doanh_thu);
    expect(kd.nay.doanh_thu).toBe((await chu.get(`/api/bao-cao/tong-quan?${ky}`)).nay.doanh_thu);
    const hh = await chu.get(`/api/phan-tich/hang-hoa?${ky}`);
    expect(hh.phan_loai.length).toBeGreaterThan(3);
    const k = await chu.get(`/api/phan-tich/khach-hang?${ky}`);
    expect(k.no.tuoi.reduce((a: number, t: any) => a + t.tien, 0)).toBe(k.no.tong);
    expect((await loi(thuNgan, 'GET', `/api/phan-tich/hang-hoa?${ky}`))[0]).toBe(403);
  });
});
