// Lỗi tìm được khi dùng thử mỗi tính năng 50 lần, phần tiền: hủy phiếu có chiết khấu, chi phí đã hủy, đếm quá 200, tìm phiếu quỹ, dán tin.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { boDau } from '../shared/tinh.ts';
import { dung, homNay, khoa, kiemSo, type May, type Nguoi, taoHang } from './giup.ts';

let m: May;
let chu: Nguoi;
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});
const ky = () => `tu=${homNay()}&den=${homNay()}`;
const no = async (id: string) => (await chu.get(`/api/doi-tac/${id}/so-no`)).doi_tac.no as number;
const taiChinh = () => chu.get(`/api/bao-cao/tai-chinh?${ky()}`);
const lech = async () => (await chu.get(`/api/doi-soat?${ky()}`)).muc.filter((x: { lech: unknown[] }) => x.lech.length);
const chi = (dien_giai: string, so_tien: number, o: object = {}) =>
  chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien, dien_giai, cho_quy_am: true, ...o });

describe('hủy phiếu thu nợ, trả nợ có chiết khấu', () => {
  const nguoiNo = {
    khach: async () => {
      const h = await taoHang(chu, `Hàng nợ ${khoa().slice(0, 6)}`, { gia_ban: 138_000, ton_dau: 10 });
      const k = await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Khách chiết khấu' });
      await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: k.id, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 138_000 }] });
      return k.id as string;
    },
    ncc: async () => {
      const n = await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Đại lý chiết khấu' });
      await chu.post(`/api/doi-tac/${n.id}/dieu-chinh`, { no_cu: 0, no_moi: 138_000, ghi_chu: 'nợ cũ' });
      return n.id as string;
    },
  };
  const tra = (id: string, so_tien: number, chiet_khau: number) =>
    chu.post(`/api/doi-tac/${id}/thanh-toan`, { khoa_lap: khoa(), so_tien, chiet_khau, cho_quy_am: true });

  it.each([
    ['khach', 'chiet_khau_cho_khach'],
    ['ncc', 'chiet_khau_duoc_huong'],
  ] as const)('%s: nợ về đúng số trước khi trả, báo cáo và đối soát vẫn khớp', async (loai, o) => {
    const id = await nguoiNo[loai]();
    const dau = await taiChinh();
    const p = await tra(id, 135_374, 2_626);
    expect(await no(id)).toBe(0);
    expect((await taiChinh())[o] - dau[o]).toBe(2_626);
    await chu.post(`/api/so-quy/${p.id}/huy`);
    expect(await no(id)).toBe(138_000);
    expect(await taiChinh()).toEqual(dau);
    expect(await lech()).toEqual([]);
  });

  it('hủy một phiếu thì chỉ trả lại chiết khấu của phiếu đó; chiết khấu không kèm tiền thì giữ', async () => {
    const id = await nguoiNo.khach();
    const p1 = await tra(id, 50_000, 1_000);
    await tra(id, 40_000, 2_000);
    await tra(id, 0, 5_000); // không có phiếu nên không có gì để hủy
    expect(await no(id)).toBe(40_000);
    await chu.post(`/api/so-quy/${p1.id}/huy`);
    expect(await no(id)).toBe(91_000);
    expect((await chu.thu('POST', `/api/so-quy/${p1.id}/huy`)).status).toBe(409);
    expect(await no(id)).toBe(91_000);
  });

  it('bên giao hàng: phiếu quyết toán hủy thì về số cũ, không lẫn chiết khấu', async () => {
    const g = await chu.post('/api/doi-tac', { loai: 'giao_hang', ten: 'Xe ôm Tư' });
    await chu.post(`/api/doi-tac/${g.id}/dieu-chinh`, { no_cu: 0, no_moi: -90_000, ghi_chu: 'giữ tiền thu hộ' });
    const p = await tra(g.id, 90_000, 0);
    await chu.post(`/api/so-quy/${p.id}/huy`);
    expect(await no(g.id)).toBe(-90_000);
    expect(await lech()).toEqual([]);
  });
});

describe('phân tích', () => {
  it('chi phí trừ phiếu đã hủy, bằng dòng chi phí ở báo cáo Kết quả kinh doanh, kể cả khi có hơn 12 khoản', async () => {
    const doc = async () => {
      const ds = (await chu.get(`/api/phan-tich/kinh-doanh?${ky()}`)).chi_phi as { ten: string; so_tien: number }[];
      return { ds, tong: ds.reduce((a, x) => a + x.so_tien, 0) };
    };
    const p = await chi('Tiền điện tháng này', 99_000);
    await chi('Tiền điện tháng này', 20_000);
    const q = await chi('Phiếu ghi nhầm', 50_000);
    expect((await doc()).tong).toBe(169_000);
    await chu.post(`/api/so-quy/${p.id}/huy`);
    await chu.post(`/api/so-quy/${q.id}/huy`);
    const sau = await doc();
    expect(sau.ds).toEqual([{ ten: 'Tiền điện tháng này', khoa: 'khac', so_tien: 20_000 }]);
    expect(sau.tong).toBe((await taiChinh()).chi_phi);
    for (let i = 1; i <= 13; i++) await chi(`Khoản lẻ ${i}`, i * 1000);
    const nhieu = await doc(); // 20.000 + (1 + 2 + … + 13) nghìn = 111.000
    expect(nhieu.tong).toBe(111_000);
    expect(nhieu.ds).toHaveLength(13);
    expect(nhieu.ds.at(-1)).toEqual({ ten: 'Các khoản nhỏ khác', khoa: '', so_tien: 3_000 });
    expect((await taiChinh()).chi_phi).toBe(111_000);
  });

  it('số ngày còn bán không mất một ngày vì làm tròn, số đếm không dừng ở 200', async () => {
    const h = await taoHang(chu, 'Bán chậm', { gia_ban: 1000, ton_dau: 550 });
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 11, don_gia: 1000 }], thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 11_000 }] }); // biome-ignore format: gọn
    for (let i = 0; i < 203; i++) await taoHang(chu, `Nằm yên ${i}`, { ton_dau: 1 });
    await m.db.q(`update hang_hoa set tao_luc = now() - interval '40 days' where ten like 'Nằm yên%'`);
    const d = await chu.get(`/api/phan-tich/hang-hoa?${ky()}`);
    // 30 ngày bán 11 cái, còn 539 cái: 539 × 30 / 11 = 1.470 ngày.
    expect(d.ton_nhieu.find((x: { id: string }) => x.id === h.id).con_ngay).toBe(1470);
    expect([d.nam_yen.length, d.so.nam_yen]).toEqual([200, 203]);
    expect(['ngoi_sao', 'ban_chay', 'tiem_nang', 'can_xem'].reduce((a, k) => a + (d.so[k] ?? 0), 0)).toBe(d.so.phan_loai);
  });
});

describe('tìm trong sổ quỹ', () => {
  const tim = async (q: string) =>
    ((await chu.get(`/api/so-quy?q=${encodeURIComponent(q)}`)).dong as { dien_giai: string }[]).map((x) => x.dien_giai).sort();
  it('tìm theo nội dung và người nộp, có dấu hay không dấu đều ra', async () => {
    const p = await chi('Sửa mái tôn kho', 30_000, { nguoi: 'Thợ Đức', hach_toan: false });
    await chi('Mua chổi 50% giá', 5_000, { nguoi: 'Bà Tám', hach_toan: false });
    for (const q of ['sua mai ton', 'Sửa mái', 'tho duc', 'THỢ ĐỨC', 'duc ton', p.ma.toLowerCase()])
      expect(await tim(q), q).toEqual(['Sửa mái tôn kho']);
    expect(await tim('50%')).toEqual(['Mua chổi 50% giá']);
    expect(await tim('khong co phieu nay')).toEqual([]);
  });
  it('hủy phiếu và xóa tên khách vẫn được; tên đã xóa thì tìm không ra', async () => {
    const h = await taoHang(chu, 'Hàng của khách kín', { gia_ban: 10_000, ton_dau: 5 });
    const k = await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Phạm Kín Tiếng' });
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: k.id, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000 }], thanh_toan: [{ phuong_thuc: 'tien_mat', so_tien: 10_000 }] }); // biome-ignore format: gọn
    expect(await tim('pham kin tieng')).toHaveLength(1);
    await chu.post(`/api/doi-tac/${k.id}/xoa-du-lieu`);
    expect(await tim('pham kin tieng')).toEqual([]);
  });
  it('bỏ dấu ở cơ sở dữ liệu giống hệt ở app, tìm không gửi thêm cột ra ngoài', async () => {
    for (const s of ['Đặng  Thị\tÁnh', 'NGUYỄN văn Ươm', 'e\u0302\u0301 ộ ữ ỹ', "Tạp hóa <b> 100% _x\\y's ", 'Müller Ñandú', ''])
      expect((await m.db.q<{ x: string }>('select bo_dau($1) as x', [s]))[0]!.x, s).toBe(boDau(s));
    await chi('Phiếu để xem cột', 1_000, { hach_toan: false });
    expect((await chu.get('/api/so-quy')).dong[0]).not.toHaveProperty('tim');
  });
});

describe('dán tin chuyển khoản', () => {
  it('nói ngay đã khớp hóa đơn nào, chưa khớp thì vì sao', async () => {
    const tk = await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'NH dán tin', so_tai_khoan: '0011223344' });
    await chu.put('/api/tien-ve/cau-hinh', { kenh: 'tay', nguoi_gui: [], khong_theo_doi: [], cho_phut: 15 });
    const h = await taoHang(chu, 'Hàng chuyển khoản', { gia_ban: 70_000, ton_dau: 5 });
    const hd = await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 70_000 }], thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: 70_000, tai_khoan_id: tk.id }] }); // biome-ignore format: gọn
    const dan = (tien: string, nd: string, phut: number) =>
      chu.post('/api/tien-ve/dan', { tin: `SD TK 0011223344 +${tien}VND luc 22-12-2026 10:${phut}:30. SD 1,234,567VND. Ref ${nd}` });
    expect(await dan('70,000', `TT ${hd.ma}`, 20)).toMatchObject({ ket_qua: 'da_ghi', khop: hd.ma });
    const la = await dan('55,000', 'cam on', 21);
    expect(la).toMatchObject({ ket_qua: 'da_ghi', chua_khop: 'Nội dung không có mã hóa đơn' });
    expect(la).not.toHaveProperty('khop');
  });
});

it('khách đã có giao dịch thì câu báo chỉ đúng ô có trên màn', async () => {
  const k = await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Không xóa được' });
  await chu.post(`/api/doi-tac/${k.id}/dieu-chinh`, { no_cu: 0, no_moi: 1000, ghi_chu: 'nợ cũ' });
  const r = await chu.thu('DELETE', `/api/doi-tac/${k.id}`);
  expect(r.status).toBe(409);
  expect(r.body.loi).toContain('Đang giao dịch');
});
