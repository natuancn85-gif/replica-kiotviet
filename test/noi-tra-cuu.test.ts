// Mã phiếu nằm trong câu, tên người, tin Zalo, máy của từng người: hỏi máy chủ thì chỉ trả lời đúng phần người hỏi mở được.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { dung, HUY, homNay, khoa, kiemSo, type May, MK, type Nguoi, taoHang, tm } from './giup.ts';

let m: May;
let chu: Nguoi;
let chuHai: Nguoi;
/** Mã của một thứ thuộc mỗi loại, và cách mở nó ra. */
const MA: Record<string, string> = {};
const ID: Record<string, string> = {};
type Ma = { ma: string; loai: string; id: string };
const TAI_KHOAN = ['chu', 'quanly', 'ketoan', 'thungan', 'thukho'];
const PHIEU = ['HD', 'TH', 'PN', 'TN', 'KK', 'CH', 'XH', 'XN', 'DH', 'DN', 'SX', 'DV'];

beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  chuHai = await m.vao('chu', m.b);
  await chu.put('/api/thiet-lap', { dung_giao_hang: true, dung_bao_hanh: true, dung_dat_hang: true, dung_san_xuat: true });
  await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 5_000_000, dien_giai: 'Vốn' });
  const h = await taoHang(chu, 'Dây thừng', { gia_ban: 10_000, ton_dau: 100, gia_von_dau: 6_000 });
  const sx = await taoHang(chu, 'Võng', { gia_ban: 90_000, san_xuat: true, thanh_phan: [{ hang_hoa_id: h.id, so_luong: 2 }] });
  const giu = (k: string, r: { id: string; ma: string }) => {
    ID[k] = r.id;
    MA[k] = r.ma;
    return r;
  };
  giu('hang', h);
  const doiTac = async (loai: string, ten: string, n = chu) => {
    const { id } = await n.post('/api/doi-tac', { loai, ten });
    return { id, ma: (await m.db.q<{ ma: string }>('select ma from doi_tac where id = $1', [id]))[0]!.ma };
  };
  giu('khach', await doiTac('khach', 'Chị Tra'));
  giu('ncc', await doiTac('ncc', 'Xưởng Tra'));
  giu('giao_hang', await doiTac('giao_hang', 'Xe Tra'));
  giu('khachHai', await doiTac('khach', 'Anh Hai', chuHai));
  const nv = await chu.post('/api/nhan-vien', { ten: 'Cô Tra', chi_nhanh_id: m.a, ma: 'NVTRA' });
  giu('nhan_vien', { id: nv.id, ma: 'NVTRA' });
  const lap = (k: string, url: string, o: object, n = chu) =>
    n.post(url, { khoa_lap: khoa(), hoan_thanh: true, cho_quy_am: true, ...o }).then((r: { id: string; ma: string }) => giu(k, r));
  const dong = (so_luong = 1, don_gia?: number, dv = h.dv) => [{ don_vi_id: dv, so_luong, ...(don_gia === undefined ? {} : { don_gia }) }];
  const goc = async (id: string) => (await chu.get(`/api/chung-tu/${id}`)).dong[0].id;
  await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: dong(3, 10_000), khach_id: ID.khach, thanh_toan: tm(20_000) }).then((r) => giu('HD', r));
  await lap('TH', '/api/tra-hang', { hoa_don_id: ID.HD, dong: [{ dong_goc_id: await goc(ID.HD!), so_luong: 1 }] });
  await lap('PN', '/api/nhap-hang', { ncc_id: ID.ncc, da_tra: 0, dong: dong(5, 6_000) });
  await lap('TN', '/api/tra-nhap', { phieu_nhap_id: ID.PN, dong: [{ dong_goc_id: await goc(ID.PN!), so_luong: 1 }] });
  const ton = Number((await chu.get(`/api/hang-hoa/${h.id}`)).ton);
  await lap('KK', '/api/kiem-kho', { dong: [{ don_vi_id: h.dv, so_luong: ton, ton_luc_dem: ton }] });
  await lap('XH', '/api/xuat-huy', { ly_do: 'Đứt', dong: dong() });
  await lap('XN', '/api/xuat-huy', { ly_do: 'Buộc hàng', loai_xuat: 'noi_bo', dong: dong() });
  await lap('DH', '/api/dat-hang', { doi_tac_id: ID.khach, dong: dong(1, 10_000), coc: 2_000 });
  await lap('DN', '/api/dat-nhap', { doi_tac_id: ID.ncc, dong: dong(1, 6_000) });
  await lap('SX', '/api/san-xuat', { dong: dong(1, undefined, sx.dv) });
  const phi = (await chu.get('/api/loai-thu-chi')).find((l: { chieu: string; hach_toan: boolean }) => l.chieu === 'chi' && l.hach_toan);
  await lap('DV', '/api/dich-vu', { loai_thu_chi_id: phi.id, doi_tuong: 'ncc', nguoi_id: ID.ncc, tong: 5_000, da_tra: 0 });
  await lap('CH', '/api/chuyen-hang', { chi_nhanh_den_id: m.b, dong: dong() });
  await lap('quy', '/api/so-quy', { chieu: 'chi', so_tien: 1_000, dien_giai: 'Mua bút' });
  await chu.post('/api/sua-chua', { doi_tac_id: ID.khach, ten_hang: 'Cân', tinh_trang: 'Lệch', phi: 0 }).then((r) => giu('sua', r));
  const sau = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const dot = await chu.post('/api/voucher/dot', { ten: 'Đợt tra', giam: 1_000, den_ngay: sau, so_luong: 1 });
  giu('dot', { id: dot.id, ma: dot.ma_dot });
  const [v] = await m.db.q<{ id: string; ma: string }>('select id, ma from voucher where dot_id = $1', [dot.id]);
  giu('voucher', v!);
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});

const tra = (n: Nguoi, ma = Object.values(MA)) => n.get(`/api/tim-ma?ma=${ma.map(encodeURIComponent).join(',')}`) as Promise<Ma[]>;
/** Mở thật thứ vừa tra ra, bằng đúng lệnh màn hình gọi khi bấm. */
const mo = async (n: Nguoi, k: string) => {
  const url: Record<string, string> = {
    quy: `/api/so-quy/${ID.quy}`,
    sua: `/api/sua-chua/${ID.sua}`,
    hang: `/api/hang-hoa/${ID.hang}`,
    nhan_vien: `/api/nhan-vien?q=${MA.nhan_vien}`,
    dot: `/api/voucher/dot?q=${MA.dot}`,
    voucher: `/api/voucher?q=${MA.voucher}`,
  };
  return n.thu('GET', url[k] ?? (PHIEU.includes(k) ? `/api/chung-tu/${ID[k]}` : `/api/doi-tac?loai=${k}&q=${MA[k]}`));
};

describe('mã nằm trong câu', () => {
  test('chủ tra được mọi loại, mỗi mã ra đúng một thứ, đúng loại, đúng số', async () => {
    const r = await tra(chu);
    const mong = Object.keys(MA).filter((k) => k !== 'khachHai');
    expect(Object.fromEntries(r.map((t) => [t.loai, [t.ma, t.id]]))).toEqual(Object.fromEntries(mong.map((k) => [k, [MA[k], ID[k]]])));
    expect(r).toHaveLength(mong.length);
  });

  test.each(TAI_KHOAN)('%s: mã nào tra ra thì mở được, mã nào không tra ra thì đúng là không được mở', async (ten) => {
    const n = await m.vao(ten);
    const duoc = new Set((await tra(n)).map((t) => t.loai));
    for (const k of Object.keys(MA).filter((x) => x !== 'khachHai')) {
      const { status, body } = await mo(n, k);
      // Phiếu người khác lập thì mã vẫn bấm được, bấm vào máy nói rõ là chỉ xem được phiếu của mình.
      const cuaNguoiKhac = status === 403 && /người khác|của mình/.test(body.loi);
      expect([ten, k, duoc.has(k)]).toEqual([ten, k, status === 200 || (PHIEU.includes(k) && cuaNguoiKhac)]);
    }
  });

  test('chi nhánh kia chỉ thấy đồ dùng chung và phiếu chuyển tới mình; mã không có, mã quá nhiều', async () => {
    expect((await tra(chuHai)).map((t) => t.loai).sort()).toEqual(['CH', 'dot', 'hang', 'khach', 'voucher']);
    expect((await tra(chuHai)).find((t) => t.loai === 'khach')?.ma).toBe(MA.khachHai);
    expect(await tra(chu, ['KHONGCO99', 'x y'])).toEqual([]);
    expect(await chu.get('/api/tim-ma')).toEqual([]);
    expect((await chu.thu('GET', `/api/tim-ma?ma=${Array.from({ length: 101 }, (_, i) => `HD${i}`).join(',')}`)).status).toBe(400);
  });
});

describe('tên người trên phiếu', () => {
  const xem = (n: Nguoi, ten: string) => n.get(`/api/nguoi?ten=${encodeURIComponent(ten)}`) as Promise<Record<string, unknown>[]>;
  const them = async (ten_dang_nhap: string, ten: string, chi_nhanh: string[]) =>
    (await chu.post('/api/nguoi-dung', { ten_dang_nhap, ten, vai_tro: 'thu_ngan', chi_nhanh, mat_khau: MK })).id as string;

  test('hai người trùng tên thì ra cả hai; người chỉ xem được phần mình thì chỉ thấy mình', async () => {
    const [mot, hai] = [await them('trung1', 'Bạn Trùng', [m.a]), await them('trung2', 'Bạn Trùng', [m.a])];
    expect((await xem(chu, 'Bạn Trùng')).map((n) => [n.id, n.ten_dang_nhap])).toEqual([[mot, 'trung1'], [hai, 'trung2']]); // biome-ignore format: gọn
    // Kế toán xem được người đó là ai nhưng không thấy tên đăng nhập.
    expect((await xem(await m.vao('ketoan'), 'Bạn Trùng')).map((n) => [n.id, n.ten_dang_nhap])).toEqual([[mot, null], [hai, null]]); // biome-ignore format: gọn
    const minh = await m.vao('trung2');
    expect((await xem(minh, 'Bạn Trùng')).map((n) => n.id)).toEqual([hai]);
    expect((await minh.thu('GET', `/api/nguoi?ten=${encodeURIComponent('chu')}`)).status).toBe(403);
    expect((await minh.thu('GET', `/api/nguoi/${mot}/phieu`)).status).toBe(403);
    expect(await minh.get(`/api/nguoi/${hai}/phieu`)).toEqual([]);
  });

  test('người chỉ làm ở chi nhánh kia thì ở đây không thấy; từng làm gì ở đây thì vẫn thấy', async () => {
    const id = await them('benkia', 'Bạn Bên Kia', [m.b]);
    expect(await xem(chu, 'Bạn Bên Kia')).toEqual([]);
    expect((await xem(chuHai, 'Bạn Bên Kia')).map((n) => n.id)).toEqual([id]);
    await m.db.q('insert into nguoi_dung_chi_nhanh values ($1,$2)', [id, m.a]);
    const n = await m.vao('benkia');
    const [d] = await m.db.q<{ id: string }>('select id from don_vi_tinh where hang_hoa_id = $1', [ID.hang]);
    await n.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: d!.id, so_luong: 1, don_gia: 10_000 }], thanh_toan: tm(10_000) });
    await m.db.q('delete from nguoi_dung_chi_nhanh where nguoi_dung_id = $1 and chi_nhanh_id = $2', [id, m.a]);
    expect((await xem(chu, 'Bạn Bên Kia')).map((r) => r.id)).toEqual([id]);
    expect(await chu.get(`/api/nguoi/${id}/phieu`)).toEqual([{ loai: 'HD', so: 1 }]);
  });

  test('số phiếu từng loại bằng đúng số dòng danh sách khi lọc theo người đó', async () => {
    const [c] = await xem(chu, 'chu');
    for (const ten of ['chu', 'quanly', 'ketoan']) {
      const n = await m.vao(ten);
      const ds = (await n.get(`/api/nguoi/${c!.id}/phieu`)) as { loai: string; so: number }[];
      expect(ds.length, ten).toBeGreaterThan(1);
      for (const { loai, so } of ds)
        expect([ten, loai, (await n.get(`/api/chung-tu?loai=${loai}&nguoi_lap=${c!.id}`)).tong_so]).toEqual([ten, loai, so]);
    }
  });
});

describe('tin Zalo, máy và báo động theo từng người', () => {
  test('tin Zalo của một khách: đúng khách đó, đúng chi nhánh, đúng người được xem', async () => {
    const hd = await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: ID.khach, dong: [{ don_vi_id: (await chu.get(`/api/hang-hoa/${ID.hang}`)).don_vi_id, so_luong: 1, don_gia: 10_000 }], thanh_toan: tm(10_000) }); // biome-ignore format: gọn
    // Tin gắn với số hóa đơn, không kể lần sửa.
    for (const [ma, ct] of [[MA.HD, ID.HD], [hd.ma, hd.id]]) await m.db.q(`insert into tin_zalo (so_goc, chung_tu_id, doi_tac_id, trang_thai) values ($1, $2, $3, 'da_gui')`, [ma, ct, ID.khach]); // biome-ignore format: gọn
    const thungan = await m.vao('thungan');
    for (const n of [chu, thungan]) {
      const r = await n.get(`/api/zalo/tin?khach=${ID.khach}`);
      expect([r.tong_so, r.dong.map((d: { khach_ma: string }) => d.khach_ma)]).toEqual([2, [MA.khach, MA.khach]]);
    }
    expect((await chu.get(`/api/zalo/khach/${ID.khach}`)).so_tin).toBe(2);
    expect((await chuHai.thu('GET', `/api/zalo/tin?khach=${ID.khach}`)).status).toBe(404);
    expect((await chuHai.get(`/api/zalo/tin?khach=${ID.khachHai}`)).tong_so).toBe(0);
    expect((await (await m.vao('thukho')).thu('GET', `/api/zalo/tin?khach=${ID.khach}`)).status).toBe(403);
    // Danh sách tin của mọi khách thì chỉ chủ xem.
    expect((await thungan.thu('GET', '/api/zalo/tin')).status).toBe(403);
    expect((await chu.get(`/api/chung-tu/${hd.id}`)).noi.tin_zalo).toMatchObject({ trang_thai: 'da_gui' });
  });

  test('báo động lọc theo tên người: chỉ của người đó, và chỉ chủ xem được', async () => {
    const [q] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'quanly'`);
    await m.db.q(`insert into su_kien (loai, nguoi_dung_id, mo_ta) values ('thu', $1, 'Việc của quản lý'), ('thu', null, 'Không rõ ai')`, [q!.id]);
    const r = await chu.get('/api/an-ninh?nguoi=quanly');
    expect(r.dong.some((d: { mo_ta: string }) => d.mo_ta === 'Việc của quản lý')).toBe(true);
    expect(r.dong.every((d: { nguoi: string }) => d.nguoi === 'quanly')).toBe(true);
    expect(r.tong_so).toBe(r.dong.length);
    expect((await chu.get('/api/an-ninh')).tong_so).toBeGreaterThan(r.tong_so);
    expect((await (await m.vao('quanly')).thu('GET', '/api/an-ninh?nguoi=quanly')).status).toBe(403);
  });
});

describe('số và danh sách mở từ nó', () => {
  test('phân tích hàng hóa: số mặt hàng, tồn, tiền nằm trong kho bằng đúng danh sách hàng còn tồn', async () => {
    const d = await chu.get(`/api/phan-tich/hang-hoa?tu=${homNay()}&den=${homNay()}`);
    const ds = await chu.get('/api/hang-hoa?ton=con&loai=hang&co=5000');
    expect([ds.tong_so, Number(ds.tong.ton), Math.round(Number(ds.tong.gia_tri))]).toEqual([d.so_mat_hang, d.tong_ton, d.gia_tri]);
    expect((await chu.get('/api/hang-hoa?du_kien=30')).tong_so).toBe(d.so.sap_het);
  });

  test('phân tích khách: nợ theo tuổi bằng đúng danh sách khách lọc theo số ngày nợ', async () => {
    const lui = async (id: string, ngay: number) => {
      await m.db.q('alter table so_no disable trigger user');
      await m.db.q(`update so_no set thoi_gian = thoi_gian - make_interval(days => $2) where doi_tac_id = $1`, [id, ngay]);
      await m.db.q('alter table so_no enable trigger user');
    };
    const dv = (await chu.get(`/api/hang-hoa/${ID.hang}`)).don_vi_id;
    const xem = async () => (await chu.get(`/api/phan-tich/khach-hang?tu=${homNay()}&den=${homNay()}`)).no;
    // Bài khác trong tệp có thể đã để lại khách nợ, nên chỉ đếm phần thêm vào.
    const truoc = (await xem()).tuoi as { so: number }[];
    for (const [i, ngay] of [0, 30, 31, 90, 91, 120, 121, 400].entries()) {
      const { id } = await chu.post('/api/doi-tac', { loai: 'khach', ten: `Nợ ${ngay} ngày` });
      await chu.post('/api/ban-hang', {
        khoa_lap: khoa(),
        khach_id: id,
        dong: [{ don_vi_id: dv, so_luong: 1, don_gia: 1_000 * (i + 1) }],
        thanh_toan: [],
      });
      await lui(id, ngay);
    }
    const no = await xem();
    expect(no.tuoi.map((t: { so: number }, i: number) => t.so - truoc[i]!.so)).toEqual([2, 2, 2, 2]);
    let cong = 0;
    for (const t of no.tuoi) {
      const ds = await chu.get(`/api/doi-tac?loai=khach&no=co&ngay_no_tu=${t.tu || ''}&ngay_no_den=${t.den ?? ''}`);
      expect([t.ten, ds.tong_so, ds.tong.no]).toEqual([t.ten, t.so, t.tien]);
      cong += t.tien;
    }
    expect(cong).toBe(no.tong);
  });

  test('lọc hàng theo đơn vị tính: cả đơn vị chính lẫn đơn vị phụ đang dùng', async () => {
    const a = await taoHang(chu, 'Bia lon', { don_vi: 'lon', don_vi_phu: [{ ten: 'thùng tra', quy_doi: 24, gia_ban: 0 }] });
    const b = await taoHang(chu, 'Thùng rỗng', { don_vi: 'thùng tra' });
    const loc = async (v: string) => (await chu.get(`/api/hang-hoa?don_vi=${encodeURIComponent(v)}`)).dong.map((h: { id: string }) => h.id).sort();
    expect(await loc('thùng tra')).toEqual([a.id, b.id].sort());
    expect(await loc('lon')).toEqual([a.id]);
    expect(await loc('khong co')).toEqual([]);
  });
});

test('bảng giá ngừng dùng rồi dùng lại: giá cũ còn nguyên, lịch sử ghi rõ từng lần', async () => {
  const { id } = await chu.post('/api/bang-gia', { ten: 'Giá quen' });
  const dv = (await chu.get(`/api/hang-hoa/${ID.hang}`)).don_vi_id;
  await chu.put(`/api/bang-gia/${id}/gia`, { don_vi_id: dv, gia: 8_500 });
  const doi = (hoat_dong: boolean) => chu.put(`/api/bang-gia/${id}`, { ten: 'Giá quen', hoat_dong });
  const dang = async (u = '') => (await chu.get(`/api/bang-gia${u}`)).some((b: { id: string }) => b.id === id);
  await doi(false);
  expect([await dang(), await dang('?tat_ca=1')]).toEqual([false, true]);
  await doi(true);
  expect(await dang()).toBe(true);
  const { dong } = await chu.get(`/api/bang-gia/gia?bang=${id}&q=${MA.hang}`);
  expect(dong.find((d: { don_vi_id: string }) => d.don_vi_id === dv).gia[id]).toBe(8_500);
  // Món chưa đặt giá thì bảng vẫn có mặt với giá trị null, để màn Bảng giá phân biệt với bảng chưa tải xong.
  const het = (await chu.get(`/api/bang-gia/gia?bang=${id}&co=200`)).dong as { don_vi_id: string; gia: Record<string, number | null> }[];
  expect(het.filter((d) => d.don_vi_id !== dv).length).toBeGreaterThan(0);
  for (const d of het) expect(d.gia[id]).toBe(d.don_vi_id === dv ? 8_500 : null);
  const cau = (await m.db.q<{ mo_ta: string }>(`select mo_ta from nhat_ky where mo_ta like '%bảng giá Giá quen' order by stt`)).map((n) => n.mo_ta);
  expect(cau).toEqual(['Thêm bảng giá Giá quen', 'Ngừng dùng bảng giá Giá quen', 'Dùng lại bảng giá Giá quen']);
  expect((await (await m.vao('thungan')).thu('PUT', `/api/bang-gia/${id}`, { ten: 'Giá quen', hoat_dong: true })).status).toBe(403);
});

test('hủy hóa đơn thì câu trong lịch sử thao tác nhắc đúng mã, tra mã đó ra lại phiếu', async () => {
  await chu.post(`/api/chung-tu/${ID.TH}/huy`, HUY);
  const { dong } = await chu.get('/api/nhat-ky?co=1');
  expect(dong[0].mo_ta).toContain(MA.TH);
  expect((await tra(chu, [MA.TH!]))[0]).toEqual({ ma: MA.TH, loai: 'TH', id: ID.TH });
});
