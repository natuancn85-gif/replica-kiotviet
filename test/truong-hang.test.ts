import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { giaCongThuc } from '../shared/tinh.ts';
import { dung, HUY, homNay, khoa, kiemSo, type May, type Nguoi, taoHang, tm } from './giup.ts';

let m: May;
let chu: Nguoi;
let chuHai: Nguoi;
let quanLy: Nguoi;
let thuNgan: Nguoi;
let thuKho: Nguoi;
let ncc: string;
let khachDat: string;
beforeAll(async () => {
  m = await dung();
  await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'chu'`, [m.b]);
  [chu, chuHai, quanLy, thuNgan, thuKho] = await Promise.all([m.vao('chu'), m.vao('chu', m.b), m.vao('quanly'), m.vao('thungan'), m.vao('thukho')]);
  ncc = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Nguồn A' })).id;
  khachDat = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Khách đặt' })).id;
});
afterAll(async () => {
  await kiemSo(m.db);
  const lech = (await chu.get(`/api/doi-soat?tu=${homNay()}&den=${homNay()}`)).muc.filter((x: { lech: unknown[] }) => x.lech.length);
  expect(lech).toEqual([]);
  await m.don();
});
const ANH = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const xem = (id: string, n = chu) => n.get(`/api/hang-hoa/${id}`);
const gocForm = (h: Record<string, unknown>) => ({ ten: h.ten, ma: h.ma, don_vi: h.don_vi, gia_ban: h.gia_ban });
const sua = async (id: string, o: Record<string, unknown>, n = chu) => n.thu('PUT', `/api/hang-hoa/${id}`, { ...gocForm(await xem(id)), ...o });
/** Mã các hàng có tên bắt đầu bằng `q` còn lại sau khi lọc. */
const loc = async (q: string, them: string, n = chu) =>
  (await n.get(`/api/hang-hoa?co=100&q=${encodeURIComponent(q)}&${them}`)).dong.map((h: { ten: string }) => h.ten).sort();
const tim = async (q: string, them = '', n = chu) =>
  (await n.get(`/api/hang-hoa/tim?co=50&q=${encodeURIComponent(q)}${them}`))
    .map((h: { ten: string; don_vi: string }) => `${h.ten} ${h.don_vi}`)
    .sort();
const ban = (n: Nguoi, dv: string, so_luong: number, don_gia: number, o: Record<string, unknown> = {}) =>
  n.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: dv, so_luong, don_gia }], thanh_toan: tm(so_luong * don_gia), ...o });
const nhap = (dv: string, so_luong: number, don_gia: number, o: Record<string, unknown> = {}) =>
  chu.post('/api/nhap-hang', {
    cho_quy_am: true,
    khoa_lap: khoa(),
    hoan_thanh: true,
    ncc_id: ncc,
    dong: [{ don_vi_id: dv, so_luong, don_gia }],
    ...o,
  });

describe('Hàng hóa: trường mới lưu và đọc lại đúng', () => {
  it('thêm đủ trường rồi mở ra thấy y như đã ghi, sửa từng phần cũng vậy', async () => {
    const bg = await chu.post('/api/bang-gia', { ten: 'Sỉ một' });
    const h = await taoHang(chu, 'Đủ trường', {
      gia_ban: 5000,
      anh: ANH,
      anh_phu: [ANH, ANH, ANH, ANH],
      trong_luong: 12.5,
      ban_truc_tiep: true,
      goc_truc_tiep: false,
      tich_diem: false,
      mau_ghi_chu: 'Nhớ hỏi màu',
      thuoc_tinh: [
        { ten: 'Màu', gia_tri: 'Đỏ' },
        { ten: 'Cỡ', gia_tri: 'XL' },
      ],
      chi_nhanh_ids: [m.a],
      gia_bang: [{ bang_gia_id: bg.id, gia: 4500 }],
      don_vi_phu: [{ ten: 'thùng', quy_doi: 10, gia_ban: 48000, ban_truc_tiep: true, gia_bang: [{ bang_gia_id: bg.id, gia: 44000 }] }],
    });
    const r = await xem(h.id);
    expect(r).toMatchObject({
      so_anh: 5,
      ban_truc_tiep: true,
      goc_truc_tiep: false,
      tich_diem: false,
      mau_ghi_chu: 'Nhớ hỏi màu',
      thuoc_tinh: [
        { ten: 'Màu', gia_tri: 'Đỏ' },
        { ten: 'Cỡ', gia_tri: 'XL' },
      ],
      chi_nhanh_ids: [m.a],
      chi_nhanh: 'Một',
      ban_o_day: true,
    });
    expect(Number(r.trong_luong)).toBe(12.5);
    expect(r.anh_phu).toHaveLength(4);
    expect(r.don_vi_phu[0].ban_truc_tiep).toBe(true);
    expect(Object.fromEntries(r.gia_bang.map((g: { don_vi_id: string; gia: number }) => [g.don_vi_id, g.gia]))).toEqual({
      [h.dv]: 4500,
      [h.phu[0]!.id]: 44000,
    });
    // Không gửi giá theo bảng thì giá giữ nguyên; gửi trống thì về giá chung.
    const phu = { id: h.phu[0]!.id, ten: 'thùng', quy_doi: 10, gia_ban: 48000 };
    expect((await sua(h.id, { don_vi_phu: [phu] })).status).toBe(200);
    expect((await xem(h.id)).gia_bang).toHaveLength(2);
    expect((await sua(h.id, { don_vi_phu: [phu], gia_bang: [{ bang_gia_id: bg.id, gia: null }] })).status).toBe(200);
    expect((await xem(h.id)).gia_bang.map((g: { gia: number }) => g.gia)).toEqual([44000]);
  });
  it('đọc từng ảnh theo thứ tự; ảnh sai loại, quá số thì từ chối; bỏ ảnh đầu thì ảnh sau lên thay', async () => {
    const h = await taoHang(chu, 'Nhiều ảnh', { anh: ANH, anh_phu: [ANH] });
    for (const [thu, ma] of [['', 200], ['?thu=2', 200], ['?thu=3', 404], ['?thu=9', 400]] as const) // biome-ignore format: gọn
      expect((await chu.thu('GET', `/api/hang-hoa/${h.id}/anh${thu}`)).status, thu).toBe(ma);
    expect((await sua(h.id, { anh: ANH, anh_phu: [ANH, ANH, ANH, ANH, ANH] })).status).toBe(400);
    expect((await sua(h.id, { anh: ANH, anh_phu: [GIF] })).status).toBe(400);
    expect((await sua(h.id, { anh: '', anh_phu: [ANH] })).status).toBe(200);
    expect(await xem(h.id)).toMatchObject({ co_anh: true, so_anh: 1, anh_phu: [] });
  });
  it('giá trị xấu trả 400, nói rõ vì sao', async () => {
    const h = await taoHang(chu, 'Giá trị xấu');
    for (const o of [
      { thuoc_tinh: Array.from({ length: 11 }, (_, i) => ({ ten: `T${i}`, gia_tri: 'x' })) },
      { thuoc_tinh: [{ ten: 'Màu', gia_tri: '' }] },
      { thuoc_tinh: [{ ten: 'Màu', gia_tri: 'Đỏ' }, { ten: 'màu', gia_tri: 'Xanh' }] }, // biome-ignore format: gọn
      { thuoc_tinh: [{ ten: 'Mà:u', gia_tri: 'Đỏ' }] },
      { trong_luong: -1 },
      { trong_luong: 1.23456 },
      { chi_nhanh_ids: [] },
      { chi_nhanh_ids: [khoa()] },
      { mau_ghi_chu: 'x'.repeat(501) },
      { gia_bang: [{ bang_gia_id: khoa(), gia: 1 }] },
      { gia_bang: [{ bang_gia_id: khoa(), gia: -1 }] },
    ])
      expect((await sua(h.id, o)).status, JSON.stringify(o).slice(0, 80)).toBe(400);
  });
  it('người không có quyền sửa giá vẫn sửa hàng được, nhưng không đổi được giá theo bảng', async () => {
    const bg = await chu.post('/api/bang-gia', { ten: 'Sỉ hai' });
    const h = await taoHang(chu, 'Giữ giá', { gia_bang: [{ bang_gia_id: bg.id, gia: 900 }] });
    await m.db.q(
      `insert into nguoi_dung (ten_dang_nhap, ten, vai_tro, mat_khau, quyen_bot) select 'ql2', 'ql2', 'quan_ly', mat_khau, array['gia.sua'] from nguoi_dung where ten_dang_nhap = 'chu' returning id`,
    );
    await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'ql2'`, [m.a]);
    const ql2 = await m.vao('ql2');
    expect((await sua(h.id, { mo_ta: 'a', gia_bang: [{ bang_gia_id: bg.id, gia: 900 }] }, ql2)).status).toBe(200);
    expect((await sua(h.id, { gia_bang: [{ bang_gia_id: bg.id, gia: 800 }] }, ql2)).status).toBe(403);
    expect((await xem(h.id)).gia_bang[0].gia).toBe(900);
  });
});

describe('Bán trực tiếp và chi nhánh kinh doanh', () => {
  it('món tắt bán trực tiếp: quầy không thấy, nơi khác vẫn thấy; bán và đặt đều bị chặn, kể cả đang nằm trong combo thì combo vẫn bán', async () => {
    const h = await taoHang(chu, 'Kín một', { gia_ban: 1000, ton_dau: 50, gia_von_dau: 500, ban_truc_tiep: false });
    const cb = await taoHang(chu, 'Kín combo', { gia_ban: 3000, loai: 'combo', thanh_phan: [{ hang_hoa_id: h.id, so_luong: 2 }] });
    expect(await tim('Kín', '&ban=1')).toEqual(['Kín combo cái']);
    expect(await tim('Kín')).toEqual(['Kín combo cái', 'Kín một cái']);
    expect(await tim('Kín', '&kho=1')).toEqual(['Kín một cái']);
    const r = await ban(thuNgan, h.dv, 1, 1000);
    expect([r.status, r.body.loi]).toEqual([409, 'Kín một đang tắt Bán trực tiếp nên không bán riêng được']);
    const d = { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }] };
    expect((await thuNgan.thu('POST', '/api/dat-hang', { ...d, doi_tac_id: khachDat })).body.loi).toBe(r.body.loi);
    expect((await chu.thu('POST', '/api/dat-nhap', { ...d, khoa_lap: khoa(), doi_tac_id: ncc })).status).toBe(200);
    expect((await ban(thuNgan, cb.dv, 1, 3000)).status).toBe(200);
    expect(Number((await xem(h.id)).ton)).toBe(48);
  });
  it('tắt riêng một đơn vị', async () => {
    const h = await taoHang(chu, 'Hai cỡ', {
      gia_ban: 1000,
      ton_dau: 100,
      goc_truc_tiep: false,
      don_vi_phu: [{ ten: 'hộp', quy_doi: 12, gia_ban: 11000 }],
    });
    expect(await tim('Hai cỡ', '&ban=1')).toEqual(['Hai cỡ hộp']);
    expect(await tim('Hai cỡ')).toEqual(['Hai cỡ cái', 'Hai cỡ hộp']);
    const r = await ban(thuNgan, h.dv, 1, 1000);
    expect([r.status, r.body.loi]).toEqual([409, 'Hai cỡ không bán trực tiếp theo cái. Hãy chọn đơn vị khác']);
    expect((await ban(thuNgan, h.phu[0]!.id, 1, 11000)).status).toBe(200);
  });
  it('chỉ bán ở chi nhánh Một: chi nhánh Hai không tìm ra khi bán, danh sách vẫn thấy kèm dấu', async () => {
    const h = await taoHang(chu, 'Riêng Một', { gia_ban: 1000, ton_dau: 5, chi_nhanh_ids: [m.a] });
    expect(await tim('Riêng Một', '&ban=1')).toHaveLength(1);
    expect(await tim('Riêng Một', '&ban=1', chuHai)).toEqual([]);
    expect(await tim('Riêng Một', '', chuHai)).toHaveLength(1);
    expect((await chuHai.get('/api/hang-hoa?q=Riêng Một')).dong[0].ban_o_day).toBe(false);
    expect((await chu.get('/api/hang-hoa?q=Riêng Một')).dong[0].ban_o_day).toBe(true);
    const r = await ban(chuHai, h.dv, 1, 1000);
    expect([r.status, r.body.loi]).toEqual([409, 'Riêng Một không bán ở chi nhánh này']);
    const luu = async (n: Nguoi) => (await n.get('/api/ban-luu/hang')).map((x: { ten: string }) => x.ten);
    expect(await luu(chu)).toContain('Riêng Một');
    expect(await luu(chuHai)).not.toContain('Riêng Một');
    expect(await luu(chu)).not.toContain('Kín một');
    // Đã giao cho khách lúc mất mạng thì vẫn nhận, chỉ để lại dấu cho người quản lý xem.
    expect((await ban(chuHai, h.dv, 1, 1000, { mat_mang_luc: new Date().toISOString() })).status).toBe(200);
  });
});

describe('Khách đặt, đặt nhà cung cấp, sức bán, giá nhập cuối', () => {
  it('đếm phần còn phải giao và còn chờ nhập, quy về đơn vị cơ bản, riêng từng chi nhánh', async () => {
    const h = await taoHang(chu, 'Đang đặt', {
      gia_ban: 1000,
      ton_dau: 100,
      gia_von_dau: 500,
      don_vi_phu: [{ ten: 'bó', quy_doi: 10, gia_ban: 9000 }],
    });
    const khac = await taoHang(chu, 'Đang không đặt', { ton_dau: 1 });
    const bo = h.phu[0]!.id;
    const don = await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: khachDat, dong: [{ don_vi_id: bo, so_luong: 3, don_gia: 9000 }] });
    const dn = await chu.post('/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: ncc, dong: [{ don_vi_id: h.dv, so_luong: 40, don_gia: 500 }] });
    const so = async (n = chu) => {
      const r = (await n.get('/api/hang-hoa?q=Đang đặt')).dong.find((x: { id: string }) => x.id === h.id);
      return [Number(r.dat_khach), Number(r.dat_ncc)];
    };
    expect(await so()).toEqual([30, 40]);
    expect(await so(chuHai)).toEqual([0, 0]);
    // Giao trước 1 bó, nhận trước 15 cái.
    const dDon = (await chu.get(`/api/chung-tu/${don.id}`)).dong[0].id;
    const dDn = (await chu.get(`/api/chung-tu/${dn.id}`)).dong[0].id;
    expect(
      (
        await ban(chu, bo, 1, 9000, {
          don_dat_id: don.id,
          khach_id: khachDat,
          dong: [{ don_vi_id: bo, so_luong: 1, don_gia: 9000, dong_dat_id: dDon }],
        })
      ).status,
    ).toBe(200);
    await nhap(h.dv, 15, 500, { don_dat_id: dn.id, dong: [{ don_vi_id: h.dv, so_luong: 15, don_gia: 500, dong_dat_id: dDn }] });
    expect(await so()).toEqual([20, 25]);
    const cn = (await xem(h.id)).theo_chi_nhanh.map((c: { dat_khach: string; dat_ncc: string }) => [Number(c.dat_khach), Number(c.dat_ncc)]);
    expect(cn).toEqual([
      [20, 25],
      [0, 0],
    ]);
    const t = (await chu.get('/api/hang-hoa/tim?q=Đang đặt')).find((x: { don_vi_id: string }) => x.don_vi_id === h.dv);
    expect([Number(t.dat_khach), Number(t.dat_ncc)]).toEqual([20, 25]);
    const xep = (await chu.get('/api/hang-hoa?q=Đang&sap=dat_khach:desc')).dong.map((x: { id: string }) => x.id);
    expect(xep.indexOf(h.id)).toBeLessThan(xep.indexOf(khac.id));
    await chu.post(`/api/chung-tu/${don.id}/ket-thuc`, HUY);
    await chu.post(`/api/chung-tu/${dn.id}/ket-thuc`, HUY);
    expect(await so()).toEqual([0, 0]);
  });
  it('dự kiến hết hàng: tồn chia số bán trung bình 30 ngày; không bán thì để trống; lọc đúng', async () => {
    const nhanh = await taoHang(chu, 'Sức nhanh', { gia_ban: 1000, ton_dau: 40, gia_von_dau: 1 });
    await taoHang(chu, 'Sức đứng', { gia_ban: 1000, ton_dau: 40, gia_von_dau: 1 });
    const cham = await taoHang(chu, 'Sức chậm', { gia_ban: 1000, ton_dau: 91, gia_von_dau: 1 });
    await ban(chu, nhanh.dv, 30, 1000); // còn 10, mỗi ngày bán 1
    await ban(chu, cham.dv, 1, 1000); // còn 90, mỗi ngày bán 1/30
    const ngay = Object.fromEntries(
      (await chu.get('/api/hang-hoa?q=Sức')).dong.map((h: { ten: string; con_ngay: number | null }) => [h.ten, h.con_ngay]),
    );
    expect(ngay).toEqual({ 'Sức nhanh': 10, 'Sức đứng': null, 'Sức chậm': 2700 });
    expect(await loc('Sức', 'du_kien=7')).toEqual([]);
    expect(await loc('Sức', 'du_kien=30')).toEqual(['Sức nhanh']);
    expect(await loc('Sức', 'du_kien=tren_30')).toEqual(['Sức chậm']);
    expect(await loc('Sức', 'du_kien=khong_ban')).toEqual(['Sức đứng']);
  });
  it('giá nhập cuối là giá sau giảm của lần nhập gần nhất còn hiệu lực, theo đơn vị; thu ngân, thủ kho không thấy giá vốn', async () => {
    const h = await taoHang(chu, 'Giá cuối', { gia_ban: 1000, don_vi_phu: [{ ten: 'lốc', quy_doi: 6, gia_ban: 5500 }] });
    await chu.post('/api/bang-gia', { ten: 'Sỉ ba' });
    const gia = async () => {
      const { dong } = await chu.get('/api/bang-gia/gia?q=Giá cuối');
      return dong.map((d: { gia_nhap_cuoi: string | null }) => (d.gia_nhap_cuoi === null ? null : Number(d.gia_nhap_cuoi)));
    };
    expect(await gia()).toEqual([null, null]);
    await nhap(h.dv, 10, 700);
    const p2 = await nhap(h.phu[0]!.id, 10, 6000, { giam_gia: 6000 }); // 60 cái, 54.000 đ
    expect(await gia()).toEqual([900, 5400]);
    await chu.post(`/api/chung-tu/${p2.id}/huy`, HUY);
    expect(await gia()).toEqual([700, 4200]);
    for (const n of [thuNgan, thuKho]) {
      const r = (await n.get('/api/hang-hoa?q=Giá cuối')).dong[0];
      expect([r.gia_von, r.gia_tri, r.gia_nhap_cuoi]).toEqual([undefined, undefined, undefined]);
      const [t] = await n.get('/api/hang-hoa/tim?q=Giá cuối');
      expect(t.gia_von).toBeUndefined();
      expect((await n.thu('GET', '/api/bang-gia/gia')).status).toBe(403);
    }
  });
});

describe('Lọc danh sách hàng', () => {
  it('hỏi món trùng tên: khớp cả tên, không kể dấu, chữ hoa, khoảng trắng; món đã ngừng bán cũng ra', async () => {
    const trung = async (ten: string, them = '&trang_thai=tat_ca') =>
      (await chu.get(`/api/hang-hoa?trung_ten=${encodeURIComponent(ten)}${them}`)).dong.map((h: { ma: string }) => h.ma).sort();
    const a = await taoHang(chu, 'Bánh Đậu  trùng tên 100%', { ma: 'TRT-01' });
    await taoHang(chu, 'Bánh đậu trùng tên 100% loại to', { ma: 'TRT-02' });
    await taoHang(chu, 'Bánh đậu trùng tên 1000', { ma: 'TRT-03' });
    expect(await trung('banh dau TRÙNG ten 100%')).toEqual(['TRT-01']);
    expect(await trung('Bánh đậu trùng tên')).toEqual([]);
    expect(await trung('Bánh đậu trùng tên 100_')).toEqual([]);
    // Tên kèm mã là chữ dùng để tìm, không phải tên.
    expect(await trung('Bánh đậu trùng tên 100% TRT-01')).toEqual([]);
    await chu.post('/api/hang-hoa/nhieu', { hang: [a.id], viec: 'ngung' });
    expect(await trung('bánh đậu trùng tên 100%')).toEqual(['TRT-01']);
    expect(await trung('bánh đậu trùng tên 100%', '')).toEqual([]);
  });

  it('thuộc tính, giá trị, bán trực tiếp, nhà cung cấp, thời gian tạo: có dòng ra, có dòng mất', async () => {
    const a = await taoHang(chu, 'Lọc đỏ', { thuoc_tinh: [{ ten: 'Màu sơn', gia_tri: 'Đỏ' }] });
    await taoHang(chu, 'Lọc xanh', { thuoc_tinh: [{ ten: 'Màu sơn', gia_tri: 'Xanh' }], ban_truc_tiep: false });
    const c = await taoHang(chu, 'Lọc trơn');
    await nhap(a.dv, 1, 100);
    await m.db.q(`update hang_hoa set tao_luc = now() - interval '40 days' where id = $1`, [c.id]);
    expect(await loc('Lọc', `thuoc_tinh=${encodeURIComponent('Màu sơn')}`)).toEqual(['Lọc xanh', 'Lọc đỏ']);
    expect(await loc('Lọc', `thuoc_tinh=${encodeURIComponent('Màu sơn')}&gia_tri=Đỏ`)).toEqual(['Lọc đỏ']);
    expect(await loc('Lọc', 'truc_tiep=co')).toEqual(['Lọc trơn', 'Lọc đỏ']);
    expect(await loc('Lọc', 'truc_tiep=khong')).toEqual(['Lọc xanh']);
    expect(await loc('Lọc', `ncc=${ncc}`)).toEqual(['Lọc đỏ']);
    expect(await loc('Lọc', `tu=${homNay()}&den=${homNay()}`)).toEqual(['Lọc xanh', 'Lọc đỏ']);
    expect((await thuNgan.thu('GET', `/api/hang-hoa?ncc=${ncc}`)).status).toBe(403);
    expect((await chu.thu('GET', '/api/hang-hoa?du_kien=abc')).status).toBe(400);
  });
});

describe('Nhóm hàng nhiều cấp', () => {
  let ong: string;
  let cha: string;
  let con: string;
  const them = async (ten: string, cha_id?: string) => (await chu.post('/api/nhom-hang', { ten, cha_id })).id as string;
  beforeAll(async () => {
    ong = await them('Cây ông');
    cha = await them('Cây cha', ong);
    con = await them('Cây con', cha);
  });
  it('tối đa 3 cấp, không vòng lặp', async () => {
    const ds = (await chu.get('/api/nhom-hang')).filter((n: { ten: string }) => n.ten.startsWith('Cây'));
    expect(ds.map((n: { duong: string; cap: number }) => [n.duong, n.cap])).toEqual([
      ['Cây ông', 1],
      ['Cây ông / Cây cha', 2],
      ['Cây ông / Cây cha / Cây con', 3],
    ]);
    expect((await chu.thu('POST', '/api/nhom-hang', { ten: 'Cấp bốn', cha_id: con })).status).toBe(409);
    for (const c of [ong, cha, con]) expect((await chu.thu('PUT', `/api/nhom-hang/${ong}`, { ten: 'Cây ông', cha_id: c })).status).toBe(409);
    // Chuyển cả cây hai cấp xuống dưới một nhóm cấp hai thì thành bốn cấp.
    const khac = await them('Khác hai', await them('Khác một'));
    expect((await chu.thu('PUT', `/api/nhom-hang/${cha}`, { ten: 'Cây cha', cha_id: khac })).status).toBe(409);
    expect((await chu.thu('POST', '/api/nhom-hang', { ten: 'Mồ côi', cha_id: khoa() })).status).toBe(400);
    // Đổi tên mà không gửi nhóm cha thì vẫn ở chỗ cũ.
    await chu.put(`/api/nhom-hang/${con}`, { ten: 'Cây con' });
    expect((await chu.get('/api/nhom-hang')).find((n: { id: string }) => n.id === con).cha_id).toBe(cha);
  });
  it('lọc nhóm cha ra cả hàng nhóm con ở danh sách, ô tìm và bảng giá; đếm cộng dồn; còn nhóm con thì chưa xóa được', async () => {
    await taoHang(chu, 'Lá ông', { nhom_id: ong });
    await taoHang(chu, 'Lá con', { nhom_id: con });
    await taoHang(chu, 'Lá rời');
    expect(await loc('Lá', `nhom=${ong}`)).toEqual(['Lá con', 'Lá ông']);
    expect(await loc('Lá', `nhom=${cha}`)).toEqual(['Lá con']);
    expect(await tim('Lá', `&nhom=${ong}`)).toEqual(['Lá con cái', 'Lá ông cái']);
    expect((await chu.get(`/api/bang-gia/gia?nhom=${ong}`)).tong_so).toBe(2);
    const n = (await chu.get('/api/nhom-hang')).find((x: { id: string }) => x.id === ong);
    expect([n.so_hang, n.so_hang_ca]).toEqual([1, 2]);
    expect((await chu.thu('DELETE', `/api/nhom-hang/${cha}`)).status).toBe(409);
  });
});

describe('Danh mục thuộc tính, đơn vị tính', () => {
  it('liệt kê, đổi tên, gộp; gộp mà mất chữ của ai thì không làm', async () => {
    const a = await taoHang(chu, 'Nhãn a', { don_vi: 'chaii', thuoc_tinh: [{ ten: 'Chất liêu', gia_tri: 'Nhôm' }] });
    const b = await taoHang(chu, 'Nhãn b', { don_vi: 'chai', thuoc_tinh: [{ ten: 'Chất liệu', gia_tri: 'nhom' }] });
    const c = await taoHang(chu, 'Nhãn c', { thuoc_tinh: [{ ten: 'Chất liêu', gia_tri: 'Sắt' }, { ten: 'Chất liệu', gia_tri: 'Gỗ' }] }); // biome-ignore format: gọn
    const dm = await chu.get('/api/nhan-hang');
    expect(dm.thuoc_tinh.find((t: { ten: string }) => t.ten === 'Chất liêu')).toEqual({
      ten: 'Chất liêu',
      so_hang: 2,
      gia_tri: [
        { ten: 'Nhôm', so_hang: 1 },
        { ten: 'Sắt', so_hang: 1 },
      ],
    });
    expect(dm.don_vi.find((t: { ten: string }) => t.ten === 'chaii').so_hang).toBe(1);
    const doi = (o: object) => chu.thu('PUT', '/api/nhan-hang', o);
    const r = await doi({ loai: 'thuoc_tinh', cu: 'Chất liêu', moi: 'Chất liệu' });
    expect([r.status, r.body.loi]).toEqual([409, 'Nhãn c đang ghi Chất liêu và Chất liệu khác nhau nên không gộp được. Hãy sửa hàng đó trước']);
    expect((await sua(c.id, { thuoc_tinh: [{ ten: 'Chất liệu', gia_tri: 'Gỗ' }] })).status).toBe(200);
    expect((await doi({ loai: 'thuoc_tinh', cu: 'Chất liêu', moi: 'Chất liệu' })).body.so_hang).toBe(1);
    expect((await doi({ loai: 'gia_tri', thuoc_tinh: 'Chất liệu', cu: 'nhom', moi: 'Nhôm' })).body.so_hang).toBe(1);
    expect(await loc('Nhãn', 'thuoc_tinh=Chất liệu&gia_tri=Nhôm')).toEqual(['Nhãn a', 'Nhãn b']);
    expect((await doi({ loai: 'don_vi', cu: 'chaii', moi: 'chai' })).body.so_hang).toBe(1);
    expect([(await xem(a.id)).don_vi, (await xem(b.id)).don_vi]).toEqual(['chai', 'chai']);
    expect((await doi({ loai: 'don_vi', cu: 'chai', moi: '' })).status).toBe(400);
    expect((await doi({ loai: 'thuoc_tinh', cu: 'Chất liệu', moi: 'a:b' })).status).toBe(400);
    expect((await thuNgan.thu('PUT', '/api/nhan-hang', { loai: 'don_vi', cu: 'chai', moi: 'lọ' })).status).toBe(403);
  });
});

describe('Bảng giá', () => {
  it('công thức: tính từ giá gốc rồi làm tròn', () => {
    expect(giaCongThuc(10_000, 'phan_tram', 5, 1)).toBe(10_500);
    expect(giaCongThuc(10_250, 'phan_tram', -10, 1000)).toBe(9000);
    expect(giaCongThuc('3333.3333', 'phan_tram', 12.5, 100)).toBe(3800);
    expect(giaCongThuc(10_000, 'tien', -1500, 500)).toBe(8500);
    expect(giaCongThuc(100, 'tien', -500, 1)).toBeLessThan(0);
  });
  it('nhiều bảng cạnh nhau, lọc tồn và so giá, tối đa 5 bảng', async () => {
    const [x, y] = [(await chu.post('/api/bang-gia', { ten: 'Cạnh x' })).id, (await chu.post('/api/bang-gia', { ten: 'Cạnh y' })).id];
    const lo = await taoHang(chu, 'So lỗ', { gia_ban: 900, ton_dau: 5, gia_von_dau: 1000, gia_bang: [{ bang_gia_id: y, gia: 1200 }] });
    const lai = await taoHang(chu, 'So lãi', { gia_ban: 2000, gia_bang: [{ bang_gia_id: x, gia: 1800 }] });
    const goi = async (o: string) =>
      (await chu.get(`/api/bang-gia/gia?q=So l&${o}`)).dong as { don_vi_id: string; ten: string; gia: Record<string, number | null>; ton: string }[];
    const r = await goi(`bang=${x},${y}`);
    expect(Object.fromEntries(r.map((d) => [d.don_vi_id, d.gia]))).toEqual({ [lo.dv]: { [x]: null, [y]: 1200 }, [lai.dv]: { [x]: 1800, [y]: null } });
    const ten = async (o: string) => (await goi(o)).map((d) => d.ten).sort();
    expect(await ten('ton=con')).toEqual(['So lỗ']);
    expect(await ten('ton=het')).toEqual(['So lãi']);
    expect(await ten('so_gia=chung&so_phep=nho&so_voi=von')).toEqual(['So lỗ']);
    expect(await ten(`so_gia=${y}&so_phep=nho&so_voi=von`)).toEqual([]);
    expect(await ten('so_gia=chung&so_phep=lon&so_voi=von')).toEqual(['So lãi']);
    await nhap(lai.dv, 1, 2500);
    const cb = await taoHang(chu, 'So combo', { loai: 'combo', gia_ban: 5000, thanh_phan: [{ hang_hoa_id: lo.id, so_luong: 2 }] });
    const c = (await chu.get('/api/bang-gia/gia?q=So combo')).dong[0];
    expect([c.don_vi_id, Number(c.ton), Number(c.gia_von)]).toEqual([cb.dv, 2, 2000]);
    expect(await ten('so_gia=chung&so_phep=nho&so_voi=nhap_cuoi')).toEqual(['So lãi']);
    expect((await chu.thu('GET', `/api/bang-gia/gia?bang=${Array(6).fill(x).join()}`)).status).toBe(400);
    expect((await chu.thu('GET', `/api/bang-gia/gia?bang=${khoa()}`)).status).toBe(404);
  });
  it('đổi giá hàng loạt: xem trước không ghi, ghi đúng những dòng đang lọc', async () => {
    const id = (await chu.post('/api/bang-gia', { ten: 'Loạt' })).id;
    const a = await taoHang(chu, 'Loạt một', { gia_ban: 10_000 });
    await taoHang(chu, 'Loạt không giá');
    await taoHang(chu, 'Ngoài đợt', { gia_ban: 10_000 });
    const goi = (o: object, n = chu) =>
      n.thu('POST', `/api/bang-gia/${id}/cong-thuc`, { thu: false, goc: 'chung', kieu: 'phan_tram', muc: -5, tron: 1000, loc: { q: 'loạt' }, ...o });
    const thu = (await goi({ thu: true })).body;
    expect(thu).toMatchObject({ so_dong: 1, bo_qua: 1, da_ghi: false, dong: [{ ten: 'Loạt một', cu: 10_000, moi: 10_000 }] });
    const dem = async () =>
      (await m.db.q('select don_vi_id, gia from bang_gia_dong where bang_gia_id = $1', [id])).map((d) => [d.don_vi_id, Number(d.gia)]);
    expect(await dem()).toEqual([]);
    expect((await goi({ tron: 100 })).body.da_ghi).toBe(true);
    expect(await dem()).toEqual([[a.dv, 9500]]);
    expect((await goi({ goc: 'bang', kieu: 'tien', muc: 500, tron: 1 })).body.so_dong).toBe(1);
    expect(await dem()).toEqual([[a.dv, 10_000]]);
    for (const o of [{ muc: -101 }, { muc: 1.234 }, { kieu: 'tien', muc: 0.5 }, { tron: 7 }])
      expect((await goi(o)).status, JSON.stringify(o)).toBe(400);
    expect((await goi({}, thuNgan)).status).toBe(403);
  });
});

describe('Làm một việc cho nhiều hàng', () => {
  it('đổi nhóm, ngừng, mở, bật tắt; xóa thì món có giao dịch được giữ lại và nói rõ', async () => {
    const [a, b] = [await taoHang(chu, 'Nhiều a', { ton_dau: 1 }), await taoHang(chu, 'Nhiều b')];
    const n = (await chu.post('/api/nhom-hang', { ten: 'Nhóm nhiều' })).id;
    const lam = (viec: string, o: object = {}) => quanLy.post('/api/hang-hoa/nhieu', { hang: [a.id, b.id], viec, ...o });
    const cot = async (k: string) => [(await xem(a.id))[k], (await xem(b.id))[k]];
    expect(await lam('nhom', { nhom_id: n })).toMatchObject({ so_hang: 2, bo_qua: [] });
    expect(await cot('nhom')).toEqual(['Nhóm nhiều', 'Nhóm nhiều']);
    for (const [viec, k, v] of [
      ['ngung', 'hoat_dong', false],
      ['mo', 'hoat_dong', true],
      ['tat_truc_tiep', 'ban_truc_tiep', false],
      ['bat_truc_tiep', 'ban_truc_tiep', true],
      ['tat_diem', 'tich_diem', false],
      ['bat_diem', 'tich_diem', true],
    ] as const) {
      // biome-ignore format: gọn
      await lam(viec);
      expect(await cot(k), viec).toEqual([v, v]);
    }
    expect(await lam('nhom')).toMatchObject({ so_hang: 2 });
    expect(await cot('nhom_id')).toEqual([null, null]);
    expect(await lam('xoa')).toEqual({
      so_hang: 1,
      bo_qua: [{ ma: a.ma, ten: 'Nhiều a', ly_do: 'Hàng đã có giao dịch nên không xóa được. Hãy chọn Ngừng bán' }],
    });
    expect((await chu.thu('GET', `/api/hang-hoa/${b.id}`)).status).toBe(404);
    const [nk] = await m.db.q(`select mo_ta from nhat_ky where mo_ta like 'Xóa 1 hàng%'`);
    expect(nk!.mo_ta).toBe(`Xóa 1 hàng: ${b.ma}`);
    expect((await thuNgan.thu('POST', '/api/hang-hoa/nhieu', { hang: [a.id], viec: 'ngung' })).status).toBe(403);
    expect((await chu.thu('POST', '/api/hang-hoa/nhieu', { hang: [a.id], viec: 'nhom', nhom_id: khoa() })).status).toBe(400);
    expect((await chu.thu('POST', '/api/hang-hoa/nhieu', { hang: [khoa()], viec: 'ngung' })).status).toBe(404);
  });
});

describe('Hàng không tích điểm', () => {
  let khach: string;
  let co: Awaited<ReturnType<typeof taoHang>>;
  let khong: Awaited<ReturnType<typeof taoHang>>;
  const diem = async () => (await chu.get(`/api/doi-tac/${khach}/so-no`)).doi_tac.diem as number;
  const hoaDon = async (dong: [string, number, number][], o: Record<string, unknown> = {}) => {
    const tong = dong.reduce((a, [, s, g]) => a + s * g, 0) - ((o.giam_gia as number) ?? 0) + ((o.thu_khac as number) ?? 0);
    return chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      khach_id: khach,
      dong: dong.map(([don_vi_id, so_luong, don_gia]) => ({ don_vi_id, so_luong, don_gia })),
      thanh_toan: tm(tong),
      ...o,
    });
  };
  beforeAll(async () => {
    await chu.put('/api/thiet-lap', { diem_muc: 10_000 });
    co = await taoHang(chu, 'Điểm có', { gia_ban: 100_000, ton_dau: 100, gia_von_dau: 1 });
    khong = await taoHang(chu, 'Điểm không', { gia_ban: 100_000, ton_dau: 100, gia_von_dau: 1, tich_diem: false });
  });
  // Mỗi bài một khách mới, điểm bắt đầu từ 0.
  beforeEach(async () => {
    khach = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Khách điểm' })).id;
    await chu.post('/api/hang-hoa/nhieu', { hang: [co.id], viec: 'bat_diem' });
  });
  it('chỉ tính phần dòng có điểm sau giảm giá phân bổ; hủy thì trả lại hết', async () => {
    const hd = await hoaDon([[co.dv, 2, 100_000], [khong.dv, 2, 100_000]], { giam_gia: 40_000 }); // biome-ignore format: gọn
    expect(await diem()).toBe(18); // (200.000 - 20.000) / 10.000
    const dong = (await m.db.q('select khong_diem from chung_tu_dong where chung_tu_id = $1 order by thu_tu', [hd.id])).map((d) => d.khong_diem);
    expect(dong).toEqual([false, true]);
    await chu.post(`/api/chung-tu/${hd.id}/huy`, HUY);
    expect(await diem()).toBe(0);
  });
  it('trả món không điểm thì điểm giữ nguyên, trả món có điểm thì trừ đúng phần đó', async () => {
    const hd = await hoaDon([[co.dv, 2, 100_000], [khong.dv, 2, 100_000]]); // biome-ignore format: gọn
    expect(await diem()).toBe(20);
    const d = (await chu.get(`/api/chung-tu/${hd.id}`)).dong as { id: string; don_vi_id: string }[];
    const tra = (dv: string) =>
      chu.post('/api/tra-hang', {
        khoa_lap: khoa(),
        hoa_don_id: hd.id,
        dong: [{ dong_goc_id: d.find((x) => x.don_vi_id === dv)!.id, so_luong: 1, don_gia: 100_000 }],
      });
    await tra(khong.dv);
    expect(await diem()).toBe(20);
    await tra(co.dv);
    expect(await diem()).toBe(10);
  });
  it('đổi cờ sau khi bán không làm đổi điểm hóa đơn cũ; cả hóa đơn không điểm thì tiền thu thêm cũng không tính', async () => {
    const hd = await hoaDon([[co.dv, 1, 100_000]], { thu_khac: 30_000 });
    expect(await diem()).toBe(13); // mọi hàng đều tích điểm: y như trước nay, tính cả thu khác
    await chu.post('/api/hang-hoa/nhieu', { hang: [co.id], viec: 'tat_diem' });
    const d = (await chu.get(`/api/chung-tu/${hd.id}`)).dong[0].id;
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong: [{ dong_goc_id: d, so_luong: 0.5, don_gia: 100_000 }] });
    expect(await diem()).toBe(8);
    await hoaDon([[khong.dv, 1, 100_000]], { thu_khac: 50_000 });
    expect(await diem()).toBe(8);
  });
});

describe('Nhập hàng từ Excel với cột mới', () => {
  const gui = (dong: object[], thu = false) => chu.post('/api/hang-hoa/nhap-file', { thu, dong });
  it('file cũ vẫn nhập được; cột mới ghi đúng; ô trống giữ nguyên hàng đã có', async () => {
    expect(await gui([{ ten: 'Tệp cũ', don_vi: 'cái', gia_ban: 1000 }])).toMatchObject({ moi: 1, da_ghi: true });
    expect(await xem((await chu.get('/api/hang-hoa?q=Tệp cũ')).dong[0].id)).toMatchObject({ loai: 'hang', ban_truc_tiep: true, tich_diem: true, chi_nhanh_ids: null, thuoc_tinh: [] }); // biome-ignore format: gọn
    const moi = { ma: 'TEPMOI', ten: 'Tệp mới', loai: 'Hàng hóa', ton_min: 5, ton_max: '1.000', trong_luong: '12,5', thuoc_tinh: 'Màu: Đỏ; Tỉ lệ: 1:2', ban_truc_tiep: 'Không', tich_diem: 'không', chi_nhanh: 'một', mau_ghi_chu: 'ghi', mo_ta: 'tả' }; // biome-ignore format: gọn
    expect(await gui([moi, { ten: 'Tệp công', loai: 'Dịch vụ', gia_ban: 5 }])).toMatchObject({ moi: 2, da_ghi: true });
    const { id } = (await chu.get('/api/hang-hoa?q=TEPMOI')).dong[0];
    const dung = {
      ban_truc_tiep: false,
      tich_diem: false,
      chi_nhanh_ids: [m.a],
      mau_ghi_chu: 'ghi',
      mo_ta: 'tả',
      thuoc_tinh: [
        { ten: 'Màu', gia_tri: 'Đỏ' },
        { ten: 'Tỉ lệ', gia_tri: '1:2' },
      ],
    };
    const r = await xem(id);
    expect(r).toMatchObject(dung);
    expect([r.ton_min, r.ton_max, r.trong_luong].map(Number)).toEqual([5, 1000, 12.5]);
    expect((await chu.get('/api/hang-hoa?q=Tệp công')).dong[0].loai).toBe('dich_vu');
    expect(await gui([{ ma: 'TEPMOI', ten: 'Tệp mới đổi tên', loai: 'Combo' }])).toMatchObject({ sua: 1, da_ghi: true });
    expect(await xem(id)).toMatchObject({ ...dung, ten: 'Tệp mới đổi tên', loai: 'hang' });
    await gui([{ ma: 'TEPMOI', ten: 'Tệp mới', chi_nhanh: 'Tất cả', tich_diem: 'Có' }]);
    expect(await xem(id)).toMatchObject({ chi_nhanh_ids: null, tich_diem: true, ban_truc_tiep: false });
  });
  it('ô sai thì báo đúng dòng, không ghi gì', async () => {
    const r = await gui([
      { ten: 'Sai a', loai: 'Combo' },
      { ten: 'Sai b', tich_diem: 'có lẽ' },
      { ten: 'Sai c', chi_nhanh: 'Một; Ba' },
      { ten: 'Sai d', thuoc_tinh: 'Màu' },
      { ten: 'Sai e', loai: 'constructor' },
      { ten: 'Sai g', loai: 'Dịch vụ', ton: 3 },
      { ten: 'Đúng' },
    ]);
    expect(r.da_ghi).toBe(false);
    expect(r.loi.map((l: { dong: number }) => l.dong)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(await loc('Sai', '')).toEqual([]);
  });
});
