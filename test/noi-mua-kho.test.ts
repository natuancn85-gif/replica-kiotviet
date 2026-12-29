import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { dung, HUY, homNay, khoa, kiemSo, type May, type Nguoi, taoHang, tm, ton } from './giup.ts';

// Đơn khách đặt nối với đơn đặt nhà cung cấp, phiếu sửa chữa nối với kho, hàng hóa nối với người mua người bán. Số mong đợi tính tay.
let m: May;
let chu: Nguoi;
let khach: string;
let ncc: string;
beforeAll(async () => {
  m = await dung();
  await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'chu'`, [m.b]);
  chu = await m.vao('chu');
  khach = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Anh Năm', sdt: '0901000001' })).id;
  ncc = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Đại lý Sáu' })).id;
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});
type Dong = { don_vi_id: string; so_luong: number; don_gia?: number; [k: string]: unknown };
const dat = async (dong: Dong[], o: object = {}, n = chu) =>
  (await n.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: khach, dong: dong.map((d) => ({ don_gia: 1000, ...d })), ...o })).id as string;
const datNcc = async (dong: Dong[], o: object = {}, n = chu) =>
  (await n.post('/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: ncc, dong: dong.map((d) => ({ don_gia: 700, ...d })), ...o })).id as string;
const nhap = (dong: Dong[], o: object = {}) =>
  chu.post('/api/nhap-hang', { khoa_lap: khoa(), cho_quy_am: true, hoan_thanh: true, ncc_id: ncc, dong, ...o });
const ban = (dong: Dong[], o: object = {}, n = chu) => n.post('/api/ban-hang', { khoa_lap: khoa(), dong, thanh_toan: [], khach_id: khach, ...o });
const thieu = async (don: string, n = chu) =>
  (await n.get(`/api/dat-hang/${don}/con-thieu`)) as { ma: string; doi_tac: string; dong: Record<string, any>[] };
const so = (d: Record<string, any> | undefined) => ['can', 'ton', 'dang_ve', 'khach_cho', 'thieu'].map((k) => Number(d?.[k]));
const phieu = (id: string, n = chu) => n.get(`/api/chung-tu/${id}`);
const ma = async (url: string, n = chu) => (await n.get(url)).dong.map((d: { id: string }) => d.id) as string[];
const loi = async (n: Nguoi, cach: string, url: string, b?: unknown) => {
  const r = await n.thu(cach, url, b);
  return [r.status, r.body.loi];
};

describe('đơn khách đặt và đơn đặt nhà cung cấp', () => {
  test('hai đơn khách cùng chờ một hàng: tổng số nên đặt đúng bằng số còn thiếu, đặt rồi thì thôi báo', async () => {
    const h = await taoHang(chu, 'Phân kali', { ton_dau: 3, gia_von_dau: 600, gia_ban: 1000 });
    const d1 = await dat([{ don_vi_id: h.dv, so_luong: 10 }]);
    const d2 = await dat([{ don_vi_id: h.dv, so_luong: 5 }]);
    // Khách chờ 15, trong kho 3: thiếu 12. Đơn mười cái nên đặt 10, đơn năm cái nên đặt 5; đặt cho đơn đầu xong thì đơn sau chỉ còn thiếu 2.
    expect(so((await thieu(d1)).dong[0])).toEqual([10, 3, 0, 15, 10]);
    expect(so((await thieu(d2)).dong[0])).toEqual([5, 3, 0, 15, 5]);
    const n1 = await datNcc([{ don_vi_id: h.dv, so_luong: 10 }], { cho_don_id: d1 });
    expect(so((await thieu(d1)).dong[0])).toEqual([10, 3, 10, 15, 0]);
    expect(so((await thieu(d2)).dong[0])).toEqual([5, 3, 10, 15, 2]);
    const n2 = await datNcc([{ don_vi_id: h.dv, so_luong: 2 }], { cho_don_id: d2 });
    expect(so((await thieu(d2)).dong[0])).toEqual([5, 3, 12, 15, 0]);
    // Hai bên mở được sang nhau.
    const [ct1, ct2] = [await phieu(n1), await phieu(d1)];
    expect(ct1.noi.cho_don).toEqual({ id: d1, ma: ct2.ma });
    expect(ct2.noi.dat_ncc).toEqual([{ id: n1, ma: ct1.ma, trang_thai: 'cho' }]);
    expect(await ma(`/api/chung-tu?loai=DN&cho_don=${d2}`)).toEqual([n2]);
    // Nhà cung cấp giao đủ thì hàng nằm trong kho, đơn vẫn không báo thiếu.
    const goc = (await phieu(n1)).dong[0].id;
    await nhap([{ don_vi_id: h.dv, so_luong: 10, don_gia: 700, dong_dat_id: goc }], { don_dat_id: n1 });
    expect(so((await thieu(d1)).dong[0])).toEqual([10, 13, 2, 15, 0]);
    expect((await phieu(n1)).trang_thai).toBe('hoan_thanh');
    // Hủy đơn đặt nhà cung cấp thì đơn của khách lại thiếu.
    await chu.post(`/api/chung-tu/${n2}/huy`, HUY);
    expect(so((await thieu(d2)).dong[0])).toEqual([5, 13, 0, 15, 2]);
    expect((await phieu(d2)).noi.dat_ncc).toEqual([]);
  });

  test('combo tách ra hàng có tồn, bao quy ra ký, hàng tự sản xuất được đánh dấu', async () => {
    const gao = await taoHang(chu, 'Gạo thơm', {
      don_vi: 'kg',
      gia_ban: 20,
      don_vi_phu: [{ ten: 'Bao', quy_doi: 50, gia_ban: 1000 }],
      ton_dau: 60,
      gia_von_dau: 10,
    });
    const chai = await taoHang(chu, 'Chai nước', { gia_ban: 10 });
    const qua = await taoHang(chu, 'Giỏ quà', { loai: 'combo', gia_ban: 100, thanh_phan: [{ hang_hoa_id: gao.id, so_luong: 5 }, { hang_hoa_id: chai.id, so_luong: 2 }] }); // biome-ignore format: gọn
    const banh = await taoHang(chu, 'Bánh tự làm', { gia_ban: 90, san_xuat: true, thanh_phan: [{ hang_hoa_id: gao.id, so_luong: 1 }] });
    const congSua = await taoHang(chu, 'Công sửa', { loai: 'dich_vu', gia_ban: 50 });
    const d = await dat([
      { don_vi_id: qua.dv, so_luong: 4 },
      { don_vi_id: gao.phu[0]!.id, so_luong: 2 },
      { don_vi_id: banh.dv, so_luong: 3 },
      { don_vi_id: congSua.dv, so_luong: 1 },
    ]);
    const { dong } = await thieu(d);
    // Gạo: 4 giỏ x 5 kg + 2 bao x 50 kg = 120 kg, trong kho 60. Chai: 8. Bánh: 3, thiếu thì sản xuất. Công sửa không có tồn nên không kể.
    expect(dong.map((x) => [x.ten, x.don_vi, x.san_xuat, Number(x.can), Number(x.thieu)])).toEqual([
      ['Bánh tự làm', 'cái', true, 3, 3],
      ['Chai nước', 'cái', false, 8, 8],
      ['Gạo thơm', 'kg', false, 120, 60],
    ]);
    // Giao bớt hai giỏ thì phần còn phải giao giảm theo.
    await nhap([{ don_vi_id: chai.dv, so_luong: 4, don_gia: 5 }]);
    const g = (await phieu(d)).dong.find((x: { hang_hoa_id: string }) => x.hang_hoa_id === qua.id);
    await ban([{ don_vi_id: qua.dv, so_luong: 2, don_gia: 1000, dong_dat_id: g.id }], { don_dat_id: d });
    const sau = (await thieu(d)).dong;
    expect(sau.map((x) => [x.ten, Number(x.can), Number(x.ton), Number(x.thieu)])).toEqual([
      ['Bánh tự làm', 3, 0, 3],
      ['Chai nước', 4, 0, 4],
      ['Gạo thơm', 110, 50, 60],
    ]);
  });

  test('gộp đơn khách: đơn đặt nhà cung cấp cho đơn cũ vẫn tính cho đơn mới', async () => {
    const h = await taoHang(chu, 'Đạm trắng', { gia_ban: 1000 });
    const [a, b] = [await dat([{ don_vi_id: h.dv, so_luong: 4 }]), await dat([{ don_vi_id: h.dv, so_luong: 6 }])];
    const n = await datNcc([{ don_vi_id: h.dv, so_luong: 4 }], { cho_don_id: a });
    const g = (await chu.post('/api/dat-hang/gop', { khoa_lap: khoa(), don: [a, b] })).id as string;
    expect(so((await thieu(g)).dong[0])).toEqual([10, 0, 4, 10, 6]);
    const ct = await phieu(g);
    expect(ct.noi.dat_ncc.map((x: { id: string }) => x.id)).toEqual([n]);
    expect(ct.noi.gop_tu.map((x: { id: string }) => x.id).sort()).toEqual([a, b].sort());
    expect((await phieu(a)).noi.gop_vao).toEqual({ id: g, ma: ct.ma });
  });

  test('phiếu tạm không gửi mục Đặt cho đơn thì giữ, gửi trống thì bỏ; đơn hủy, đơn nơi khác, loại phiếu khác thì báo', async () => {
    const h = await taoHang(chu, 'Lân nung chảy', { gia_ban: 1000 });
    const d = await dat([{ don_vi_id: h.dv, so_luong: 1 }]);
    const tam = async (o: object) => (await chu.post('/api/dat-nhap', { khoa_lap: khoa(), hoan_thanh: false, doi_tac_id: ncc, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 700 }], ...o })).id as string; // biome-ignore format: gọn
    let id = await tam({ cho_don_id: d });
    const cho = async () => (await phieu(id)).noi.cho_don?.id ?? null;
    expect(await cho()).toBe(d);
    id = await tam({ id });
    expect(await cho()).toBe(d);
    // Phiếu tạm chưa gửi đi nên chưa tính là hàng đang về.
    expect(so((await thieu(d)).dong[0])).toEqual([1, 0, 0, 1, 1]);
    id = await tam({ id, cho_don_id: null });
    expect(await cho()).toBeNull();
    const huy = await dat([{ don_vi_id: h.dv, so_luong: 1 }]);
    await chu.post(`/api/chung-tu/${huy}/huy`, HUY);
    const maHuy = (await phieu(huy)).ma;
    const goi = (o: object, duong = '/api/dat-nhap') => loi(chu, 'POST', duong, { khoa_lap: khoa(), doi_tac_id: duong === '/api/dat-nhap' ? ncc : khach, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 700 }], ...o }); // biome-ignore format: gọn
    expect(await goi({ cho_don_id: huy })).toEqual([409, `Đơn ${maHuy} của khách đã hủy. Hãy bỏ mục Đặt cho đơn rồi gửi lại nếu vẫn muốn nhập hàng`]);
    expect((await goi({ cho_don_id: huy, hoan_thanh: false }))[0]).toBe(200);
    expect(await goi({ cho_don_id: d }, '/api/dat-hang')).toEqual([400, 'Chỉ đơn đặt hàng nhập mới ghi đặt cho đơn nào của khách']);
    expect((await goi({ cho_don_id: khoa() }))[0]).toBe(404);
    const chuB = await m.vao('chu', m.b);
    const nccB = (await chuB.post('/api/doi-tac', { loai: 'ncc', ten: 'Đại lý bên kia' })).id;
    const benB = { khoa_lap: khoa(), doi_tac_id: nccB, cho_don_id: d, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 700 }] };
    expect(await loi(chuB, 'POST', '/api/dat-nhap', benB)).toEqual([404, 'Không thấy đơn khách đặt này ở chi nhánh này']);
  });

  test('ai xem được hàng thiếu: phải vừa được nhập hàng vừa xem được đơn khách', async () => {
    const h = await taoHang(chu, 'Vôi bột', { gia_ban: 1000 });
    const d = await dat([{ don_vi_id: h.dv, so_luong: 1 }]);
    expect((await thieu(d, await m.vao('quanly'))).dong).toHaveLength(1);
    for (const ten of ['thungan', 'thukho', 'ketoan']) expect((await (await m.vao(ten)).thu('GET', `/api/dat-hang/${d}/con-thieu`)).status).toBe(403);
    expect((await chu.thu('GET', `/api/dat-hang/${khoa()}/con-thieu`)).status).toBe(404);
    expect((await (await m.vao('chu', m.b)).thu('GET', `/api/dat-hang/${d}/con-thieu`)).status).toBeGreaterThanOrEqual(400);
  });
});

describe('phiếu sửa chữa và kho', () => {
  const nhan = async (o: object = {}, n = chu) =>
    (await n.post('/api/sua-chua', { doi_tac_id: khach, ten_hang: 'Máy bơm', tinh_trang: 'Không lên nước', phi: 0, ...o })).id as string;
  const xuat = (dong: Dong[], o: object = {}, n = chu) =>
    n.post('/api/xuat-huy', { khoa_lap: khoa(), hoan_thanh: true, loai_xuat: 'noi_bo', ly_do: 'Thay phụ tùng', dong, ...o });

  test('xuất phụ tùng cho phiếu sửa: kho giảm, phiếu sửa kể đủ món, tiền bán, giá vốn; hai bên mở được sang nhau', async () => {
    const day = await taoHang(chu, 'Dây curoa', { gia_ban: 90_000, ton_dau: 5, gia_von_dau: 40_000 });
    const dau = await taoHang(chu, 'Dầu máy', { don_vi: 'chai', gia_ban: 30_000, don_vi_phu: [{ ten: 'Thùng', quy_doi: 12, gia_ban: 300_000 }], ton_dau: 24, gia_von_dau: 20_000 }); // biome-ignore format: gọn
    const s = await nhan();
    const x1 = await xuat(
      [
        { don_vi_id: day.dv, so_luong: 2 },
        { don_vi_id: dau.dv, so_luong: 1 },
      ],
      { sua_chua_id: s },
    );
    const x2 = await xuat([{ don_vi_id: dau.phu[0]!.id, so_luong: 1 }], { sua_chua_id: s });
    expect([(await ton(chu, day.id))[0], (await ton(chu, dau.id))[0]]).toEqual([3, 11]);
    const ct = await chu.get(`/api/sua-chua/${s}`);
    expect(ct.phu_tung.map((p: Record<string, any>) => [p.ten, p.don_vi, Number(p.so_luong), p.tien_ban, p.gia_von, p.ma])).toEqual([
      ['Dây curoa', 'cái', 2, 180_000, 80_000, x1.ma],
      ['Dầu máy', 'chai', 1, 30_000, 20_000, x1.ma],
      ['Dầu máy', 'Thùng', 1, 300_000, 240_000, x2.ma],
    ]);
    expect([ct.tien_phu_tung, ct.von_phu_tung, ct.so_phieu_xuat]).toEqual([510_000, 340_000, 2]);
    expect((await phieu(x1.id)).noi.sua_chua).toEqual([{ id: s, ma: ct.ma, trang_thai: 'tiep_nhan', ten_hang: 'Máy bơm' }]);
    expect((await ma(`/api/chung-tu?loai=XN&sua_chua=${s}`)).sort()).toEqual([x1.id, x2.id].sort());
    // Người không được xem giá vốn vẫn thấy phụ tùng, không thấy vốn.
    const tn = await (await m.vao('thungan')).get(`/api/sua-chua/${s}`);
    expect([tn.tien_phu_tung, 'von_phu_tung' in tn, tn.phu_tung.some((p: object) => 'gia_von' in p)]).toEqual([510_000, false, false]);
  });

  test('phụ tùng đã rời kho thì phải trả về kho trước rồi mới hủy được phiếu sửa', async () => {
    const h = await taoHang(chu, 'Bạc đạn', { gia_ban: 50_000, ton_dau: 4, gia_von_dau: 30_000 });
    const s = await nhan();
    const x = await xuat([{ don_vi_id: h.dv, so_luong: 1 }], { sua_chua_id: s });
    expect(await loi(chu, 'POST', `/api/sua-chua/${s}/trang-thai`, { trang_thai: 'huy' })).toEqual([
      409,
      `Phụ tùng đã xuất cho phiếu này ở ${x.ma}. Hãy hủy phiếu xuất đó để hàng về kho rồi mới hủy phiếu sửa`,
    ]);
    await chu.post(`/api/chung-tu/${x.id}/huy`, HUY);
    expect((await ton(chu, h.id))[0]).toBe(4);
    expect(await chu.get(`/api/sua-chua/${s}`)).toMatchObject({ phu_tung: [], tien_phu_tung: 0, von_phu_tung: 0, so_phieu_xuat: 0 });
    await chu.post(`/api/sua-chua/${s}/trang-thai`, { trang_thai: 'huy' });
    const maSua = (await chu.get(`/api/sua-chua/${s}`)).ma;
    expect(await loi(chu, 'POST', '/api/xuat-huy', { khoa_lap: khoa(), hoan_thanh: true, loai_xuat: 'noi_bo', ly_do: 'Thử', sua_chua_id: s, dong: [{ don_vi_id: h.dv, so_luong: 1 }] })).toEqual([409, `Phiếu sửa chữa ${maSua} đã hủy nên không xuất phụ tùng cho phiếu đó được`]); // biome-ignore format: gọn
  });

  test('phiếu xuất tạm giữ phiếu sửa đang ghi, gửi trống thì bỏ; xuất hủy hay phiếu sửa nơi khác thì báo', async () => {
    const h = await taoHang(chu, 'Phốt nước', { gia_ban: 20_000, ton_dau: 9, gia_von_dau: 9_000 });
    const s = await nhan();
    const tam = async (o: object) => (await xuat([{ don_vi_id: h.dv, so_luong: 1 }], { hoan_thanh: false, ...o })).id as string;
    const sua = async (id: string) => (await phieu(id)).noi.sua_chua.map((x: { id: string }) => x.id);
    let id = await tam({ sua_chua_id: s });
    id = await tam({ id });
    expect(await sua(id)).toEqual([s]);
    // Phiếu tạm chưa trừ kho nên phiếu sửa chưa kể phụ tùng, và vẫn hủy được phiếu sửa.
    expect((await chu.get(`/api/sua-chua/${s}`)).so_phieu_xuat).toBe(0);
    id = await tam({ id, sua_chua_id: null });
    expect(await sua(id)).toEqual([]);
    const goi = (o: object, n = chu) => loi(n, 'POST', '/api/xuat-huy', { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'Thử', sua_chua_id: s, dong: [{ don_vi_id: h.dv, so_luong: 1 }], ...o }); // biome-ignore format: gọn
    expect(await goi({})).toEqual([400, 'Phụ tùng sửa chữa phải xuất bằng phiếu xuất dùng nội bộ']);
    expect(await goi({ loai_xuat: 'noi_bo' }, await m.vao('chu', m.b))).toEqual([400, 'Không thấy phiếu sửa chữa này ở chi nhánh này']);
  });

  test('phiếu sửa lọc được theo khách, hóa đơn, món đã bán, hàng, thợ; kể các lần sửa khác của đúng món đó', async () => {
    const may = await taoHang(chu, 'Máy cắt cỏ', { gia_ban: 2_000_000, theo_doi: 'serial', bao_hanh: 12 });
    const pn = await nhap([{ don_vi_id: may.dv, so_luong: 2, don_gia: 1_500_000, lo: ['MC1', 'MC2'].map((so_lo) => ({ so_lo, so_luong: 1 })) }]);
    const lo = (await phieu(pn.id)).dong[0].lo as { id: string; so_lo: string }[];
    const hd = await ban([{ don_vi_id: may.dv, so_luong: 1, don_gia: 2_000_000, lo: [{ id: lo.find((l) => l.so_lo === 'MC1')!.id, so_luong: 1 }] }]);
    const dong = (await phieu(hd.id)).dong[0].id as string;
    const [tho] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'thungan'`);
    const s1 = await nhan({ dong_id: dong, serial: 'MC1', ten_hang: 'Máy cắt cỏ', ky_thuat_id: tho!.id });
    const s2 = await nhan({ serial: 'mc1', ten_hang: 'Máy cắt cỏ của khách' });
    const s3 = await nhan({ ten_hang: 'Quạt máy' });
    expect(await ma(`/api/sua-chua?hoa_don=${hd.id}`)).toEqual([s1]);
    expect(await ma(`/api/sua-chua?dong=${dong}`)).toEqual([s1]);
    expect(await ma(`/api/sua-chua?hang=${may.id}`)).toEqual([s1]);
    expect(await ma(`/api/sua-chua?ky_thuat=${tho!.id}`)).toEqual([s1]);
    expect(await ma(`/api/sua-chua?id=${s3}`)).toEqual([s3]);
    expect(await ma(`/api/sua-chua?khach=${khach}`)).toEqual(expect.arrayContaining([s1, s2, s3]));
    const ct = await chu.get(`/api/sua-chua/${s1}`);
    expect(ct).toMatchObject({ hoa_don_id: hd.id, hang_hoa_id: may.id, ma_hang: may.ma, khach: 'Anh Năm', nguoi_tao: 'chu', ky_thuat: 'thungan' });
    expect(ct.lan_khac.map((l: { id: string }) => l.id)).toEqual([s2]);
    expect((await chu.get(`/api/sua-chua/${s3}`)).lan_khac).toEqual([]);
    expect((await phieu(hd.id)).noi.sua_chua.map((x: { id: string }) => x.id)).toEqual([s1]);
    // Bảng bảo hành cho biết món này đã sửa mấy lần, và lọc được theo khách, theo món.
    const bh = await chu.get(`/api/bao-hanh?dong=${dong}&khach=${khach}`);
    expect(bh.dong.map((d: { so_lan_sua: number }) => d.so_lan_sua)).toEqual([1]);
    const [k] = await m.db.q<{ ma: string }>('select ma from doi_tac where id = $1', [khach]);
    expect(bh.dong[0]).toMatchObject({ ma_hang: may.ma, khach_ma: k!.ma, serial: 'MC1', lo: [{ so_lo: 'MC1' }] });
    expect((await chu.thu('GET', `/api/sua-chua/${khoa()}`)).status).toBe(404);
    expect((await (await m.vao('chu', m.b)).thu('GET', `/api/sua-chua/${s1}`)).status).toBe(404);
    expect((await (await m.vao('thukho')).thu('GET', `/api/sua-chua/${s1}`)).status).toBe(403);
    // Người không được làm sửa chữa mở hóa đơn thì không thấy phiếu sửa.
    expect((await phieu(hd.id, await m.vao('ketoan'))).noi.sua_chua).toEqual([]);
  });

  test('đứng ở số máy thấy phiếu sửa, đứng ở phiếu sửa mở được lịch sử số máy; hai mặt hàng trùng số thì không lẫn', async () => {
    const nhapMay = async (h: Awaited<ReturnType<typeof taoHang>>, so: string[]) => {
      const p = await nhap([{ don_vi_id: h.dv, so_luong: so.length, don_gia: 1_000_000, lo: so.map((so_lo) => ({ so_lo, so_luong: 1 })) }]);
      const lo = (await phieu(p.id)).dong[0].lo as { id: string; so_lo: string }[];
      return (s: string) => lo.find((l) => l.so_lo === s)!.id;
    };
    const [tv, bom] = [await taoHang(chu, 'Tivi', { theo_doi: 'serial', gia_ban: 1_500_000, bao_hanh: 12 }), await taoHang(chu, 'Máy bơm', { theo_doi: 'serial', gia_ban: 1_500_000 })]; // biome-ignore format: gọn
    const [tivi, mayBom] = [await nhapMay(tv, ['TV-1', 'TV-2']), await nhapMay(bom, ['TV-1'])];
    const hd = await ban([{ don_vi_id: tv.dv, so_luong: 1, don_gia: 1_500_000, lo: [{ id: tivi('TV-1'), so_luong: 1 }] }]);
    const theoHd = await nhan({ dong_id: (await phieu(hd.id)).dong[0].id, serial: 'tv-1', ten_hang: 'Tivi' });
    const mangToi = await nhan({ serial: 'TV-1, TV-2', ten_hang: 'Hai máy khách mang tới' });
    const la = await nhan({ serial: 'LẠ-9', ten_hang: 'Máy mua nơi khác' });
    // Phiếu theo hóa đơn chỉ là của chiếc tivi. Phiếu khách mang tới thì chưa biết máy nào nên kể cả hai mặt hàng trùng số.
    expect((await ma(`/api/sua-chua?lo=${tivi('TV-1')}`)).sort()).toEqual([theoHd, mangToi].sort());
    expect(await ma(`/api/sua-chua?lo=${tivi('TV-2')}`)).toEqual([mangToi]);
    expect(await ma(`/api/sua-chua?lo=${mayBom('TV-1')}`)).toEqual([mangToi]);
    const lo = async (id: string, n = chu) => ((await n.get(`/api/sua-chua/${id}`)).lo as { id: string }[]).map((l) => l.id).sort();
    expect(await lo(theoHd)).toEqual([tivi('TV-1')]);
    expect(await lo(mangToi)).toEqual([tivi('TV-1'), tivi('TV-2'), mayBom('TV-1')].sort());
    expect(await lo(la)).toEqual([]);
    expect((await chu.get(`/api/lo/${tivi('TV-1')}/lich-su`)).map((d: { theo_doi: string }) => d.theo_doi)).toEqual(['serial', 'serial']);
    // Số máy chỉ mới ở chi nhánh khác thì người ở đây không mở được lịch sử, nên phiếu sửa không chỉ ra nó.
    const [b] = await m.db.q<{ id: string }>(`insert into lo_hang (hang_hoa_id, so_lo) values ($1, 'O-CHI-NHANH-B') returning id`, [tv.id]);
    const oB = await nhan({ serial: 'o-chi-nhanh-b', ten_hang: 'Máy bán ở chi nhánh B' });
    expect(await lo(oB)).toEqual([]);
    expect(await ma(`/api/sua-chua?lo=${b!.id}`)).toEqual([oB]);
  });
});

describe('hàng hóa nối với người mua, người bán', () => {
  test('đã bán cho ai, nhập của ai: trừ hàng trả, quy ra đơn vị nhỏ, giá lần gần nhất sau giảm; khách lẻ gộp một dòng', async () => {
    const h = await taoHang(chu, 'Thuốc trừ sâu', { don_vi: 'chai', gia_ban: 10_000, don_vi_phu: [{ ten: 'Thùng', quy_doi: 10, gia_ban: 90_000 }] });
    const thung = h.phu[0]!.id;
    const ncc2 = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Nhà máy Bảy' })).id as string;
    const khach2 = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Chị Chín' })).id as string;
    await nhap([{ don_vi_id: thung, so_luong: 10, don_gia: 70_000 }]);
    const p2 = await nhap([{ don_vi_id: h.dv, so_luong: 20, don_gia: 6_000 }], { ncc_id: ncc2, giam_gia: 20_000 });
    await chu.post('/api/tra-nhap', {
      khoa_lap: khoa(),
      phieu_nhap_id: p2.id,
      dong: [{ dong_goc_id: (await phieu(p2.id)).dong[0].id, so_luong: 5 }],
    });
    await ban([{ don_vi_id: thung, so_luong: 1, don_gia: 90_000 }]);
    const h2 = await ban([{ don_vi_id: h.dv, so_luong: 4, don_gia: 10_000 }], { giam_gia: 4_000 });
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: h2.id, dong: [{ dong_goc_id: (await phieu(h2.id)).dong[0].id, so_luong: 1 }] });
    await ban([{ don_vi_id: h.dv, so_luong: 2, don_gia: 10_000 }], { khach_id: khach2 });
    await ban([{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000 }], { khach_id: null, thanh_toan: tm(10_000) });
    const doi = async (loai: string, q = '', n = chu) => (await n.get(`/api/hang-hoa/${h.id}/doi-tac?loai=${loai}${q}`)) as { dong: Record<string, any>[]; tong_so: number; tong: { tien: number } }; // biome-ignore format: gọn
    const k = await doi('khach', '&sap=tien:desc');
    // Anh Năm: 90.000 + (40.000 - 4.000) - 9.000 = 117.000, 10 + 4 - 1 = 13 chai, lần gần nhất 9.000 một chai.
    expect(k.dong.map((d) => [d.ten, d.so_lan, Number(d.so_luong), d.tien, d.gia_cuoi, d.ma_phieu === h2.ma])).toEqual([
      ['Anh Năm', 2, 13, 117_000, 9_000, true],
      ['Chị Chín', 1, 2, 20_000, 10_000, false],
      ['Khách lẻ', 1, 1, 10_000, 10_000, false],
    ]);
    expect([k.tong_so, k.tong.tien, k.dong[2]!.id, k.dong[0]!.don_vi]).toEqual([3, 147_000, null, 'chai']);
    expect((await doi('khach', '&q=chin')).dong.map((d) => d.ten)).toEqual(['Chị Chín']);
    const n = await doi('ncc', '&sap=ten');
    // Đại lý Sáu: 700.000 cho 100 chai. Nhà máy Bảy: (120.000 - 20.000) / 20 = 5.000 một chai, trả 5 chai còn 15.
    expect(n.dong.map((d) => [d.ten, Number(d.so_luong), d.tien, d.gia_cuoi])).toEqual([
      ['Đại lý Sáu', 100, 700_000, 7_000],
      ['Nhà máy Bảy', 15, 75_000, 5_000],
    ]);
    // Đứng ở khách, ở nhà cung cấp cũng ra đúng các số đó.
    const cua = async (id: string) => (await chu.get(`/api/doi-tac/${id}/hang-hoa?q=thuoc`)).dong.map((d: Record<string, any>) => [d.ma, Number(d.so_luong), d.tien, d.gia_cuoi]); // biome-ignore format: gọn
    expect(await cua(khach)).toEqual([[h.ma, 13, 117_000, 9_000]]);
    expect(await cua(ncc2)).toEqual([[h.ma, 15, 75_000, 5_000]]);
    // Người chỉ xem phiếu của mình thì chỉ cộng phiếu của mình; người không được xem phiếu nhập thì không hỏi được.
    const tn = await m.vao('thungan');
    expect((await doi('khach', '', tn)).dong).toEqual([]);
    await ban([{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000 }], { khach_id: khach2, thanh_toan: tm(10_000) }, tn);
    expect((await doi('khach', '', tn)).dong.map((d) => [d.ten, Number(d.so_luong)])).toEqual([['Chị Chín', 1]]);
    expect((await tn.thu('GET', `/api/hang-hoa/${h.id}/doi-tac?loai=ncc`)).status).toBe(403);
    expect((await chu.thu('GET', `/api/hang-hoa/${h.id}/doi-tac?loai=la`)).status).toBe(400);
    expect((await chu.thu('GET', `/api/hang-hoa/${khoa()}/doi-tac?loai=khach`)).status).toBe(404);
  });

  test('đơn đang chờ của một hàng cộng lại đúng bằng số Khách đặt, Đặt nhà cung cấp ở danh sách hàng hóa', async () => {
    const h = await taoHang(chu, 'Ống nhựa', {
      don_vi: 'cây',
      gia_ban: 5_000,
      don_vi_phu: [{ ten: 'Bó', quy_doi: 10, gia_ban: 45_000 }],
      ton_dau: 100,
      gia_von_dau: 3_000,
    });
    const tn = await m.vao('thungan');
    const [d1, d2, n1] = [
      await dat([{ don_vi_id: h.dv, so_luong: 3, don_gia: 5_000 }], { hen_ngay: homNay() }),
      await dat([{ don_vi_id: h.phu[0]!.id, so_luong: 2, don_gia: 45_000 }], {}, tn),
      await datNcc([{ don_vi_id: h.dv, so_luong: 7 }]),
    ];
    const cho = async (n = chu) => (await n.get(`/api/hang-hoa/${h.id}/don-cho`)) as { dong: Record<string, any>[]; an: number };
    const k = await cho();
    expect([k.an, k.dong.map((d) => [d.id, d.loai, d.don_vi, Number(d.con), Number(d.con_goc), d.tre])]).toEqual([
      0,
      [
        [d1, 'DH', 'cây', 3, 3, false],
        [d2, 'DH', 'Bó', 2, 20, false],
        [n1, 'DN', 'cây', 7, 7, false],
      ],
    ]);
    const [r] = (await chu.get(`/api/hang-hoa?q=${h.ma}`)).dong;
    const cong = (loai: string) => k.dong.filter((d) => d.loai === loai).reduce((a, d) => a + Number(d.con_goc), 0);
    expect([Number(r.dat_khach), Number(r.dat_ncc)]).toEqual([cong('DH'), cong('DN')]);
    // Thu ngân chỉ mở được đơn của mình: hai đơn kia đếm vào số bị giấu.
    const t = await cho(tn);
    expect([t.dong.map((d) => d.id), t.an]).toEqual([[d2], 2]);
    // Giao bớt thì số còn chờ giảm, giao đủ thì đơn rời danh sách.
    const goc = (await phieu(d1)).dong[0].id;
    await ban([{ don_vi_id: h.dv, so_luong: 1, don_gia: 5_000, dong_dat_id: goc }], { don_dat_id: d1 });
    expect((await cho()).dong.map((d) => Number(d.con_goc))).toEqual([2, 20, 7]);
    await chu.post(`/api/chung-tu/${d1}/ket-thuc`, {});
    expect((await cho()).dong.map((d) => d.id)).toEqual([d2, n1]);
  });

  test('màn lập phiếu nhập nhắc giá lần trước, của mọi nơi và của đúng nhà cung cấp đang chọn', async () => {
    const h = await taoHang(chu, 'Bạt nhựa', { don_vi: 'm', gia_ban: 9_000, don_vi_phu: [{ ten: 'Cuộn', quy_doi: 100, gia_ban: 800_000 }] });
    const khac = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Xưởng Tám' })).id as string;
    const p1 = await nhap([{ don_vi_id: h.phu[0]!.id, so_luong: 1, don_gia: 600_000 }]);
    const p2 = await nhap([{ don_vi_id: h.dv, so_luong: 10, don_gia: 5_000 }], { ncc_id: khac });
    const hoi = async (o: object = {}, n = chu) =>
      ((await n.post('/api/phieu/hang', { hang: [h.id], ...o })) as Record<string, any>[]).find((d) => d.la_goc)!;
    const d = await hoi({ ncc_id: ncc });
    expect([d.nhap_cuoi.ma, Number(d.nhap_cuoi.gia), d.nhap_cuoi.ncc]).toEqual([p2.ma, 5_000, 'Xưởng Tám']);
    expect([d.ncc_cuoi.ma, Number(d.ncc_cuoi.gia)]).toEqual([p1.ma, 6_000]);
    expect(await hoi()).not.toHaveProperty('ncc_cuoi');
    expect((await hoi({ ncc_id: (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Chưa nhập bao giờ' })).id })).ncc_cuoi).toBeNull();
    // Người được làm kho mà không được nhập hàng thì không thấy giá nhập.
    const { ma: vt } = await chu.post('/api/vai-tro', { ten: 'Chỉ kiểm kho' });
    await chu.put(`/api/vai-tro/${vt}`, { quyen: ['hang.xem', 'kho.kiem', 'chung_tu.xem_het'] });
    await m.db.q('update nguoi_dung set vai_tro = $1 where ten_dang_nhap = $2', [vt, 'thungan2']);
    const r = await hoi({ ncc_id: ncc }, await m.vao('thungan2'));
    for (const o of ['nhap_cuoi', 'ncc_cuoi', 'gia_von']) expect(r).not.toHaveProperty(o);
  });
});
