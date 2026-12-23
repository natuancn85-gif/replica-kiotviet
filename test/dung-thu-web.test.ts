// Lỗi tìm được khi bấm tay trên cửa hàng thật: sửa hóa đơn có voucher, gói kèm công thợ, kênh bán của phiếu trả, thứ tự tìm hàng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tienThuHo } from '../shared/tinh.ts';
import { giamConLai, noTruocHoaDon } from '../web/src/trang/gio-hang.ts';
import { dung, homNay, khoa, kiemSo, type May, type Nguoi, taoHang, tm, ton as tonDu } from './giup.ts';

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
const ton = async (n: Nguoi, id: string) => (await tonDu(n, id))[0];
const khop = async () => expect((await chu.get(`/api/doi-soat?${ky()}`)).muc.filter((x: { lech: unknown[] }) => x.lech.length)).toEqual([]);

describe('sửa hóa đơn có voucher', () => {
  const lap = async (dau: string, so_lan = 1) => {
    await chu.post('/api/voucher', { so_luong: 1, dau, giam: 20_000, don_tu: 100_000, den_ngay: homNay(), so_lan });
    const ma = (await chu.get(`/api/voucher?q=${dau}`)).dong[0].ma as string;
    const h = await taoHang(chu, `Hàng ${dau}`, { gia_ban: 100_000, ton_dau: 50 });
    const ban = (o: object, sl: number, giam: number, voucher: string | null) => ({
      khoa_lap: khoa(),
      giam_gia: giam,
      voucher,
      thanh_toan: tm(sl * 100_000 - giam),
      dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 100_000 }],
      ...o,
    });
    const hd = await chu.post('/api/ban-hang', ban({}, 2, 30_000, ma));
    return { ma, ban, hd };
  };

  it('mở lại hóa đơn thì có đủ voucher; phần giảm của voucher và điểm tách khỏi giảm tay', async () => {
    const { ma, hd } = await lap('MOLAI');
    const c = await chu.get(`/api/chung-tu/${hd.id}`);
    expect(c.voucher).toEqual({ ma, kieu: 'tien', giam: 20_000, giam_toi_da: 0, don_tu: 100_000 });
    expect(giamConLai(c, 1_000)).toBe(10_000);
    expect(giamConLai({ ...c, diem_dung: 4 }, 1_000)).toBe(6_000);
    expect(giamConLai({ ...c, voucher: null }, 1_000)).toBe(30_000);
    // Voucher lớn hơn phần giảm đã ghi (vì hóa đơn nhỏ) thì không ra số âm.
    expect(giamConLai({ ...c, giam_gia: 5_000 }, 0)).toBe(0);
  });

  it('sửa xong voucher vẫn tính là đã dùng, không dùng được lần nữa', async () => {
    const { ma, ban, hd } = await lap('SUA');
    const moi = await chu.post('/api/ban-hang', ban({ thay_cho_id: hd.id }, 3, 30_000, ma));
    expect((await chu.get(`/api/chung-tu/${moi.id}`)).tong).toBe(270_000);
    expect((await chu.thu('GET', `/api/voucher/tra?ma=${ma}`)).status).toBe(409);
    expect((await chu.thu('POST', '/api/ban-hang', ban({}, 2, 20_000, ma))).status).toBe(409);
    await khop();
  });

  it('voucher hết hạn sau khi mua thì vẫn sửa được hóa đơn cũ, nhưng không dùng cho hóa đơn mới', async () => {
    const { ma, ban, hd } = await lap('HETHAN', 5);
    await m.db.q(`update voucher set den_ngay = current_date - 3, hoat_dong = false where ma = $1`, [ma]);
    expect((await chu.thu('POST', '/api/ban-hang', ban({}, 2, 20_000, ma))).status).toBe(409);
    await chu.post('/api/ban-hang', ban({ thay_cho_id: hd.id }, 1, 20_000, ma));
    await khop();
  });
});

describe('gói có công thợ', () => {
  const gop = async (ten: string) => {
    const nhot = await taoHang(chu, `Nhớt ${ten}`, { gia_ban: 120_000, ton_dau: 5, gia_von_dau: 90_000 });
    const cong = await taoHang(chu, `Công thay ${ten}`, { gia_ban: 50_000, loai: 'dich_vu' });
    const goi = await taoHang(chu, `Gói ${ten}`, {
      gia_ban: 160_000,
      loai: 'combo',
      thanh_phan: [
        { hang_hoa_id: nhot.id, so_luong: 1 },
        { hang_hoa_id: cong.id, so_luong: 1 },
      ],
    });
    return { nhot, cong, goi };
  };

  it('bán, trả, hủy: chỉ trừ món trong kho, công thợ in trong gói, giá vốn và đối soát đúng', async () => {
    const { nhot, goi } = await gop('bán');
    expect((await chu.get(`/api/hang-hoa/${goi.id}`)).ton).toBe('5');
    const hd = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      thanh_toan: tm(320_000),
      dong: [{ don_vi_id: goi.dv, so_luong: 2, don_gia: 160_000 }],
    });
    expect(await ton(chu, nhot.id)).toBe(3);
    const c = await chu.get(`/api/chung-tu/${hd.id}`);
    expect(Number(c.dong[0].gia_tri_von)).toBe(180_000);
    expect(c.dong[0].thanh_phan.map((x: { ten: string }) => x.ten).sort()).toEqual(['Công thay bán', 'Nhớt bán']);
    const th = await chu.post('/api/tra-hang', {
      khoa_lap: khoa(),
      hoa_don_id: hd.id,
      cho_quy_am: true,
      dong: [{ dong_goc_id: c.dong[0].id, so_luong: 1 }],
    });
    expect(await ton(chu, nhot.id)).toBe(4);
    await khop();
    await chu.post(`/api/chung-tu/${th.id}/huy`, { ly_do: 'thử' });
    await chu.post(`/api/chung-tu/${hd.id}/huy`, { ly_do: 'thử' });
    expect(await ton(chu, nhot.id)).toBe(5);
    await khop();
  });

  it('bán lúc mất mạng và trả không cần hóa đơn cũng không đụng tồn của công thợ', async () => {
    const { nhot, goi } = await gop('mất mạng');
    await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      mat_mang_luc: new Date().toISOString(),
      thanh_toan: tm(160_000),
      dong: [{ don_vi_id: goi.dv, so_luong: 1, don_gia: 160_000 }],
    });
    expect(await ton(chu, nhot.id)).toBe(4);
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), cho_quy_am: true, dong: [{ don_vi_id: goi.dv, so_luong: 1, don_gia: 160_000 }] });
    expect(await ton(chu, nhot.id)).toBe(5);
    await khop();
  });

  it('gói chỉ có dịch vụ thì không nhận; nguyên liệu sản xuất không nhận dịch vụ và nói rõ món nào', async () => {
    const { nhot, cong } = await gop('chặn');
    const tao = (o: object) => chu.thu('POST', '/api/hang-hoa', { ten: 'Thử', don_vi: 'cái', gia_ban: 1, ...o });
    const a = await tao({ loai: 'combo', thanh_phan: [{ hang_hoa_id: cong.id, so_luong: 1 }] });
    expect([a.status, a.body.loi]).toEqual([400, 'Combo phải có ít nhất một món hàng trong kho, không chỉ có dịch vụ']);
    const b = await tao({
      san_xuat: true,
      thanh_phan: [
        { hang_hoa_id: nhot.id, so_luong: 1 },
        { hang_hoa_id: cong.id, so_luong: 1 },
      ],
    });
    expect([b.status, b.body.loi]).toEqual([400, 'Công thay chặn là dịch vụ nên không làm thành phần được']);
  });
});

it('phiếu trả theo hóa đơn mang kênh bán của hóa đơn, nên phân tích theo kênh không vượt 100%', async () => {
  const h = await taoHang(chu, 'Hàng bán qua Facebook', { gia_ban: 10_000, ton_dau: 5 });
  const hd = await chu.post('/api/ban-hang', {
    khoa_lap: khoa(),
    kenh: 'Facebook',
    thanh_toan: tm(20_000),
    dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 10_000 }],
  });
  const c = await chu.get(`/api/chung-tu/${hd.id}`);
  await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, cho_quy_am: true, dong: [{ dong_goc_id: c.dong[0].id, so_luong: 1 }] });
  const { kenh } = await chu.get(`/api/phan-tich/kinh-doanh?${ky()}`);
  expect(kenh.find((k: { ten: string }) => k.ten === 'Facebook').doanh_thu).toBe(10_000);
});

it('gõ chữ đầu tên hàng thì hàng tên bắt đầu bằng chữ đó đứng trước', async () => {
  await taoHang(chu, 'Công dán decal', { gia_ban: 1_000, loai: 'dich_vu' });
  await taoHang(chu, 'Decal xe', { gia_ban: 1_000 });
  const r = await chu.get('/api/hang-hoa/tim?q=decal');
  expect(r.map((x: { ten: string }) => x.ten)).toEqual(['Decal xe', 'Công dán decal']);
  // Ký tự đặc biệt chỉ là chữ thường, không thành dấu thay thế.
  expect((await chu.thu('GET', '/api/hang-hoa/tim?q=%25_%5C')).status).toBe(200);
});

it('gõ đủ tên, mã hay số điện thoại khách thì khách đó đứng đầu, dù mã của khách khác cũng chứa các chữ số ấy', async () => {
  const ten = (n: number) => `Khách tìm ${String(n).padStart(3, '0')}`;
  const ds: { id: string; ma: string; ten: string; sdt: string }[] = [];
  for (let i = 1; i <= 25; i++)
    ds.push(await chu.post('/api/doi-tac', { loai: 'khach', ma: `KT${String(i + 1).padStart(6, '0')}`, ten: ten(i), sdt: `09000${10000 + i}` }));
  const tim = async (q: string) =>
    (await chu.get(`/api/doi-tac?loai=khach&co=10&q=${encodeURIComponent(q)}`)).dong.map((d: { ten: string }) => d.ten);
  expect((await tim('khach tim 001'))[0]).toBe(ten(1));
  expect((await tim(ten(2)))[0]).toBe(ten(2));
  expect((await tim(ds[0]!.ma))[0]).toBe(ten(1));
  expect((await tim(ds[2]!.sdt))[0]).toBe(ten(3));
  // Người dùng tự bấm cột để xếp thì vẫn theo cột đó.
  const xep = await chu.get(`/api/doi-tac?loai=khach&co=10&sap=ten:desc&q=${encodeURIComponent('khach tim 001')}`);
  expect(xep.dong[0].ten).toBe(
    [...xep.dong]
      .map((d: { ten: string }) => d.ten)
      .sort()
      .at(-1),
  );
});

it('khách đã trả trước: bên giao chỉ thu hộ phần còn thiếu thật, giao xong không báo lệch; trả trước đủ thì không có thu hộ', async () => {
  const h = await taoHang(chu, 'Hàng giao trả trước', { gia_ban: 100_000, ton_dau: 20 });
  const b = await chu.post('/api/doi-tac', { loai: 'giao_hang', ten: 'Bên giao trả trước' });
  const lam = async (traTruoc: number) => {
    const k = await chu.post('/api/doi-tac', { loai: 'khach', ten: `Khách trả trước ${traTruoc}` });
    await chu.post(`/api/doi-tac/${k.id}/thanh-toan`, { khoa_lap: khoa(), so_tien: traTruoc, cho_tra_truoc: true });
    const giao = { doi_tac_id: b.id, nguoi_nhan: 'A', sdt: '', dia_chi: 'B', phi: 0, thu_ho: true };
    const r = await chu.thu('POST', '/api/ban-hang', {
      khoa_lap: khoa(),
      khach_id: k.id,
      giao,
      dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 100_000 }],
    });
    return { k, r };
  };
  const { k, r } = await lam(15_000);
  expect(r.status).toBe(200);
  expect((await chu.get(`/api/chung-tu/${r.body.id}`)).giao.thu_ho).toBe(185_000);
  expect((await chu.thu('POST', `/api/giao-hang/${r.body.id}/trang-thai`, { trang_thai: 'da_giao' })).status).toBe(200);
  const no = async (id: string) => (await m.db.q<{ no: number }>('select no from doi_tac where id = $1', [id]))[0]!.no;
  expect([await no(k.id), await no(b.id)]).toEqual([0, -185_000]);
  const du = await lam(200_000);
  expect([du.r.status, du.r.body.loi]).toEqual([400, 'Khách đã trả đủ nên không có tiền thu hộ']);
  await khop();
});

it('sửa hóa đơn còn nợ: chỉ bỏ nợ của hóa đơn cũ ra khi vẫn là khách đó', () => {
  const nguoi = (id: string, no: number) => ({ id, ten: id, sdt: '', no });
  const cu = { id: 'hd', ma: 'HD000001', no: 200_000, khach: 'a' };
  const thuHo = (h: Parameters<typeof noTruocHoaDon>[0]) => tienThuHo(200_000, noTruocHoaDon(h));
  expect(thuHo({ khach: nguoi('a', 200_000), thayCho: cu })).toBe(200_000);
  expect(thuHo({ khach: nguoi('a', 170_000), thayCho: cu })).toBe(170_000);
  expect(thuHo({ khach: nguoi('b', 0), thayCho: cu })).toBe(200_000);
  expect(thuHo({ khach: nguoi('b', -50_000), thayCho: cu })).toBe(150_000);
  // Hóa đơn cũ bán cho khách lẻ, nay chọn khách; hoặc bỏ khách ra.
  expect(thuHo({ khach: nguoi('b', 0), thayCho: { ...cu, khach: null } })).toBe(200_000);
  expect(noTruocHoaDon({ khach: null, thayCho: { ...cu, khach: null } })).toBe(0);
  expect(noTruocHoaDon({ khach: nguoi('a', 5_000) })).toBe(5_000);
});

it('chưa nói rõ tài khoản: máy chủ chọn đúng tài khoản mà ô Tài khoản trên màn hình đang hiện, không phải tên đứng đầu', async () => {
  const taiKhoan = (ten: string, o: object = {}) => chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten, ...o });
  // Tên xếp trước nhưng chưa khai số, nên không hiện mã QR.
  const chuaSo = await taiKhoan('A thử chưa khai số');
  const coSo = await taiKhoan('B thử có số', { ngan_hang: '970436', so_tai_khoan: '0123456789' });
  const thu = (o: object) =>
    chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1_000, dien_giai: 'Thử tài khoản', phuong_thuc: 'chuyen_khoan', ...o });
  const vao = async (id: string) => (await m.db.q<{ tk: string }>('select tai_khoan_id as tk from phieu_quy where id = $1', [id]))[0]!.tk;
  expect(await vao((await thu({})).id)).toBe(coSo.id);
  expect(await vao((await thu({ tai_khoan_id: chuaSo.id })).id)).toBe(chuaSo.id);
  await khop();
});

describe('đổi loại một món đang nằm trong combo hoặc công thức', () => {
  const doi = async (id: string, o: object) => {
    const h = await chu.get(`/api/hang-hoa/${id}`);
    return chu.thu('PUT', `/api/hang-hoa/${id}`, { ...h, thanh_phan: [], ...o });
  };

  it('nằm trong combo hay công thức sản xuất thì không đổi được, câu báo nói đúng tên gói; bỏ ra rồi thì đổi được', async () => {
    const nl = await taoHang(chu, 'Nguyên liệu đổi loại', { gia_ban: 1_000 });
    const con = await taoHang(chu, 'Nguyên liệu giữ', { gia_ban: 1_000, ton_dau: 50, gia_von_dau: 500 });
    const cong = await taoHang(chu, 'Công đổi loại', { loai: 'dich_vu', gia_ban: 5_000 });
    const tp = (...ds: { id: string }[]) => ds.map((h) => ({ hang_hoa_id: h.id, so_luong: 1 }));
    const sp = await taoHang(chu, 'Thành phẩm thử', { gia_ban: 9_000, san_xuat: true, thanh_phan: tp(nl, con) });
    const goi = await taoHang(chu, 'Gói thử đổi', { loai: 'combo', gia_ban: 9_000, thanh_phan: tp(con, cong) });
    for (const [h, o, ten] of [
      [nl, { loai: 'dich_vu' }, 'Thành phẩm thử'],
      [nl, { loai: 'combo', thanh_phan: tp(con) }, 'Thành phẩm thử'],
      [cong, { loai: 'hang' }, 'Gói thử đổi'],
    ] as const) {
      const x = await doi(h.id, o);
      expect([x.status, x.body.loi]).toEqual([409, `Món này đang nằm trong ${ten} nên không đổi loại được. Hãy bỏ món này ra khỏi đó trước`]);
    }
    expect((await doi(cong.id, { ten: 'Công đổi tên' })).status).toBe(200);
    expect((await chu.thu('POST', '/api/san-xuat', { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: sp.dv, so_luong: 1 }] })).status).toBe(
      409,
    );
    expect((await doi(sp.id, { thanh_phan: tp(con) })).status).toBe(200);
    expect((await doi(nl.id, { loai: 'dich_vu' })).status).toBe(200);

    // Đã bán trong gói rồi thì bỏ ra khỏi gói cũng không đổi loại được, để lúc khách trả gói kho không mọc thêm hàng.
    const hd = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      thanh_toan: tm(9_000),
      dong: [{ don_vi_id: goi.dv, so_luong: 1, don_gia: 9_000 }],
    });
    expect((await doi(goi.id, { thanh_phan: tp(con) })).status).toBe(200);
    expect((await doi(cong.id, { loai: 'hang' })).body.loi).toContain('đã bán trong combo');
    const { dong } = await chu.get(`/api/chung-tu/${hd.id}`);
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: hd.id, dong: [{ dong_goc_id: dong[0].id, so_luong: 1 }] });
    expect((await ton(chu, cong.id)) ?? 0).toBe(0);
    await khop();
  });
});
