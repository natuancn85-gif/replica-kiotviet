import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import * as tinh from '../shared/tinh.ts';
import { dung, khoa, kiemSo, type May, type Nguoi, taoHang, tm } from './giup.ts';

// Lỗi tìm ra khi dùng thử nhóm hàng hóa và kho như người thật. Số mong đợi tính tay.
let m: May;
let chu: Nguoi;
let ncc: string;
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  ncc = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Đại lý phân bón' })).id;
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});
const nhap = (dong: unknown[], o: Record<string, unknown> = {}) =>
  chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ncc_id: ncc, dong, ...o });
const tep = (dong: Record<string, unknown>[], thu = false) => chu.post('/api/hang-hoa/nhap-file', { thu, dong });
const loi = async (cach: string, duong: string, b: unknown) => {
  const r = await chu.thu(cach, duong, b);
  return [r.status, r.body.loi as string] as const;
};

describe('phiếu nhập', () => {
  test('lưu tạm nhớ cách trả và tài khoản; hoàn thành thì sổ quỹ ghi, phiếu không giữ nữa', async () => {
    const h = await taoHang(chu, 'Phân lân');
    const [nh] = await m.db.q(`insert into tai_khoan_quy (loai, ten) values ('ngan_hang', 'VCB kho') returning id`);
    const b = {
      hoan_thanh: false,
      da_tra: 500_000,
      phuong_thuc: 'chuyen_khoan',
      tai_khoan_id: nh!.id,
    };
    const dong = [{ don_vi_id: h.dv, so_luong: 10, don_gia: 50_000 }];
    let { id } = await nhap(dong, b);
    expect((await chu.get(`/api/chung-tu/${id}`)).tra_tam).toEqual({ phuong_thuc: 'chuyen_khoan', tai_khoan_id: nh!.id });
    ({ id } = await nhap(dong, { ...b, id, phuong_thuc: 'tien_mat', tai_khoan_id: null }));
    expect((await chu.get(`/api/chung-tu/${id}`)).tra_tam).toEqual({ phuong_thuc: 'tien_mat', tai_khoan_id: null });
    ({ id } = await nhap(dong, { ...b, id, hoan_thanh: true }));
    const p = await chu.get(`/api/chung-tu/${id}`);
    expect([p.trang_thai, p.tra_tam]).toEqual(['hoan_thanh', null]);
  });

  test('nhận đơn đặt nhiều lần: giảm giá chia theo số lượng, cộng lại đúng bằng số của đơn', () => {
    // 10 bao giảm 50.000: nhận 6 được 30.000, nốt 4 được 20.000.
    expect([6, 10].map((sl) => tinh.giamLanNhan({ giam: 50_000, da: 0, mua: 10 }, sl))).toEqual([30_000, 50_000]);
    expect(tinh.giamLanNhan({ giam: 50_000, da: 6, mua: 10 }, 4)).toBe(20_000);
    // 100 đồng cho 3 cái, nhận từng cái: 33, 33, 34.
    expect([0, 1, 2].map((da) => tinh.giamLanNhan({ giam: 100, da, mua: '3.000' }, 1))).toEqual([33, 33, 34]);
  });

  test('chi tiết phiếu cho biết đơn vị gốc của lô khi hàng nhập theo bao', async () => {
    const h = await taoHang(chu, 'Đạm hạt vàng', { don_vi: 'kg', theo_doi: 'lo', don_vi_phu: [{ ten: 'Bao', quy_doi: 50, gia_ban: 0 }] });
    const bao = h.phu[0]!.id;
    const { id } = await nhap([{ don_vi_id: bao, so_luong: 2, don_gia: 500_000, lo: [{ so_lo: 'L01', han_dung: '2027-06-30', so_luong: 100 }] }]);
    const [d] = (await chu.get(`/api/chung-tu/${id}`)).dong;
    expect([d.ten_don_vi, d.don_vi_goc, d.lo_con.map((l: { so_luong: number }) => Number(l.so_luong))]).toEqual(['Bao', 'kg', [100]]);
    const tim = await chu.get('/api/hang-hoa/tim?q=dam+hat');
    expect(tim.map((x: { don_vi: string; don_vi_goc: string }) => [x.don_vi, x.don_vi_goc]).sort()).toEqual([
      ['Bao', 'kg'],
      ['kg', 'kg'],
    ]);
    expect((await chu.post('/api/hang-hoa/don-vi', { hang: [h.id] })).map((x: { don_vi_goc: string }) => x.don_vi_goc)).toEqual(['kg', 'kg']);
  });

  test('trả hàng lần hai chỉ còn serial chưa trả', async () => {
    const h = await taoHang(chu, 'Máy phun thuốc', { gia_ban: 900_000, theo_doi: 'serial' });
    const pn = await nhap([
      { don_vi_id: h.dv, so_luong: 4, don_gia: 700_000, lo: ['A1', 'B2', 'C3', 'D4'].map((so_lo) => ({ so_lo, so_luong: 1 })) },
    ]);
    const con = async (id: string) =>
      ((await chu.get(`/api/chung-tu/${id}`)).dong[0].lo_con ?? []).map((l: { so_lo: string }) => l.so_lo).sort() as string[];
    const dong = (await chu.get(`/api/chung-tu/${pn.id}`)).dong[0];
    const lo = (so: string) => dong.lo.find((l: { so_lo: string }) => l.so_lo === so).id as string;
    expect(await con(pn.id)).toEqual(['A1', 'B2', 'C3', 'D4']);
    const tn = await chu.post('/api/tra-nhap', {
      khoa_lap: khoa(),
      phieu_nhap_id: pn.id,
      dong: [{ dong_goc_id: dong.id, so_luong: 1, lo: [{ id: lo('A1'), so_luong: 1 }] }],
    });
    expect(await con(pn.id)).toEqual(['B2', 'C3', 'D4']);
    // Bán hai máy: đã ra khỏi kho nên không trả nhà cung cấp được; khách trả một máy thì phiếu bán chỉ còn máy kia.
    const hd = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 900_000, lo: ['B2', 'C3'].map((s) => ({ id: lo(s), so_luong: 1 })) }],
      thanh_toan: tm(1_800_000),
    });
    expect(await con(pn.id)).toEqual(['D4']);
    expect(await con(hd.id)).toEqual(['B2', 'C3']);
    const ban = (await chu.get(`/api/chung-tu/${hd.id}`)).dong[0].id;
    await chu.post('/api/tra-hang', {
      khoa_lap: khoa(),
      hoa_don_id: hd.id,
      dong: [{ dong_goc_id: ban, so_luong: 1, lo: [{ id: lo('B2'), so_luong: 1 }] }],
    });
    expect(await con(hd.id)).toEqual(['C3']);
    expect(await con(pn.id)).toEqual(['B2', 'D4']);
    // Hủy phiếu trả nhà cung cấp thì serial đó trả lại được.
    await chu.post(`/api/chung-tu/${tn.id}/huy`, { ly_do: 'Trả nhầm' });
    expect(await con(pn.id)).toEqual(['A1', 'B2', 'D4']);
  });
});

describe('hàng hóa', () => {
  test('nhập lại file vừa xuất: giá vốn, tồn của hàng đã có được bỏ qua; hàng mới thì làm tròn giá vốn', async () => {
    const h = await taoHang(chu, 'Lúa giống', { ma: 'LUA1', gia_ban: 20_000 });
    await nhap([{ don_vi_id: h.dv, so_luong: 3, don_gia: 10_000 }], { chi_phi: 1000 });
    const cu = await chu.get(`/api/hang-hoa/${h.id}`);
    expect([Number(cu.ton), Math.round(Number(cu.gia_von) * 100)]).toEqual([3, 1_033_333]); // 31.000 / 3
    const r = await tep([
      { ma: 'LUA1', ten: 'Lúa giống mới', gia_ban: 21_000, gia_von: Number(cu.gia_von), ton: 'mười', dong_file: 2 },
      { ma: 'LUA2', ten: 'Lúa thơm', gia_ban: 30_000, gia_von: 15_000.6, ton: 2, dong_file: 3 },
    ]);
    expect(r).toMatchObject({ loi: [], moi: 1, sua: 1, da_ghi: true });
    const sau = await chu.get(`/api/hang-hoa/${h.id}`);
    expect([sau.ten, sau.gia_ban, sau.ton, sau.gia_von]).toEqual(['Lúa giống mới', 21_000, cu.ton, cu.gia_von]);
    const [moi] = (await chu.get('/api/hang-hoa?q=LUA2')).dong;
    expect([Number(moi.ton), Number(moi.gia_von), Number(moi.gia_tri)]).toEqual([2, 15_001, 30_002]);
  });

  test('trùng mã trong file báo đúng số dòng của Excel, kể cả khi có dòng trống xen giữa', async () => {
    const r = await tep(
      [
        { ma: 'TR1', ten: 'Một', dong_file: 2 },
        { ma: 'tr1', ten: 'Hai', dong_file: 5 },
      ],
      true,
    );
    expect(r.loi).toEqual([{ dong: 1, loi: 'Mã hàng trùng với dòng 2 trong file' }]);
  });

  test('mã chỉ khác chữ hoa, chữ thường bị chặn khi thêm và khi sửa', async () => {
    await taoHang(chu, 'Kali đỏ', { ma: 'KALI' });
    const khac = await taoHang(chu, 'Kali trắng', { ma: 'KT01' });
    const bao = 'Mã hàng đã có: KALI, Kali đỏ. Chữ hoa và chữ thường tính là một mã';
    const h = { ten: 'Kali trắng', don_vi: 'cái', gia_ban: 0 };
    expect(await loi('POST', '/api/hang-hoa', { ...h, ma: 'kali' })).toEqual([409, bao]);
    expect(await loi('POST', '/api/hang-hoa', { ...h, ma: 'KALI' })).toEqual([409, 'Mã hàng đã có: KALI, Kali đỏ']);
    expect(await loi('PUT', `/api/hang-hoa/${khac.id}`, { ...h, ma: 'Kali' })).toEqual([409, bao]);
    // Đổi hoa, thường của chính mã mình thì được. Nhập file bằng chữ thường là sửa đúng hàng đó, không thêm hàng.
    await chu.put(`/api/hang-hoa/${khac.id}`, { ...h, ma: 'kt01' });
    expect(await tep([{ ma: 'kali', ten: 'Kali đỏ Nga' }])).toMatchObject({ moi: 0, sua: 1 });
    // Hai máy thêm cùng lúc: chỉ một máy được.
    const hai = await Promise.all(['Cung1', 'CUNG1'].map((ma) => chu.thu('POST', '/api/hang-hoa', { ...h, ma })));
    expect(hai.map((x) => x.status).sort()).toEqual([200, 409]);
  });

  test('mã tự sinh bỏ qua số mà file nhập đã dùng', async () => {
    const so = Number((await taoHang(chu, 'Trước file')).ma.slice(2));
    const ma = (n: number) => `SP${String(n).padStart(6, '0')}`;
    await tep([
      { ma: ma(so + 1), ten: 'Từ file 1' },
      { ma: ma(so + 2).toLowerCase(), ten: 'Từ file 2' },
    ]);
    expect((await taoHang(chu, 'Sau file')).ma).toBe(ma(so + 3));
  });

  test('lọc còn hàng và sắp theo tồn kho tính cả combo', async () => {
    const [chai, nap] = [await taoHang(chu, 'Bộ thử chai'), await taoHang(chu, 'Bộ thử nắp')];
    await nhap([
      { don_vi_id: chai.dv, so_luong: 9, don_gia: 1000 },
      { don_vi_id: nap.dv, so_luong: 20, don_gia: 100 },
    ]);
    // 9 chai và 20 nắp: ghép được 4 bộ gồm 2 chai, 1 nắp. Bộ cần 30 nắp thì không ghép được bộ nào.
    const combo = (ten: string, sl: number[]) =>
      taoHang(chu, ten, { loai: 'combo', thanh_phan: [chai, nap].map((t, i) => ({ hang_hoa_id: t.id, so_luong: sl[i] })) });
    await combo('Bộ thử đôi', [2, 1]);
    await combo('Bộ thử hết', [1, 30]);
    const ds = async (o: string) =>
      (await chu.get(`/api/hang-hoa?q=${encodeURIComponent('Bộ thử')}&${o}`)).dong.map((h: { ten: string; ton: string }) => [h.ten, Number(h.ton)]);
    const con = [
      ['Bộ thử đôi', 4],
      ['Bộ thử chai', 9],
      ['Bộ thử nắp', 20],
    ];
    expect(await ds('ton=con&sap=ton:asc')).toEqual(con);
    expect(await ds('sap=ton:desc')).toEqual([...con.toReversed(), ['Bộ thử hết', 0]]);
  });

  test('đổi ảnh thì số phiên bản ảnh ở danh sách và ở ô tìm đều đổi', async () => {
    const anh = (s: string) => `data:image/png;base64,${Buffer.from(`\x89PNG\r\n\x1a\n${s.repeat(9)}`, 'latin1').toString('base64')}`;
    const h = await taoHang(chu, 'Thuốc có ảnh', { anh: anh('mot') });
    const ban = async () => [
      (await chu.get('/api/hang-hoa?q=thuoc+co+anh')).dong[0].anh_ban,
      (await chu.get('/api/hang-hoa/tim?q=thuoc+co+anh'))[0].anh_ban,
    ];
    const [a, a2] = await ban();
    expect(a).toBeGreaterThan(0);
    expect(a2).toBe(a);
    await chu.put(`/api/hang-hoa/${h.id}`, { ten: 'Thuốc có ảnh', don_vi: 'cái', gia_ban: 0, anh: anh('hai') });
    const [b, b2] = await ban();
    expect(b).toBeGreaterThan(a);
    expect(b2).toBe(b);
  });
});
