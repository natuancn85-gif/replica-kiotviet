import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm } from './giup.ts';

// Kết ca, sổ quỹ, nhân viên, Tổng quan nối với nhau: con số ở nơi này mở ra đúng danh sách ở nơi kia. Số mong đợi tính tay.
// Các số này đếm cả cửa hàng, nên mỗi bài có cửa hàng riêng để không dựa vào bài chạy trước.
let m: May;
let chu: Nguoi;
let ketoan: Nguoi;
let thungan: Nguoi;
let gao: Awaited<ReturnType<typeof taoHang>>;
const THANG = homNay().slice(0, 7);
beforeEach(async () => {
  m = await dung();
  [chu, ketoan, thungan] = await Promise.all([m.vao('chu'), m.vao('ketoan'), m.vao('thungan')]);
  gao = await taoHang(chu, 'Gạo tẻ', { gia_ban: 50_000, ton_dau: 1000, gia_von_dau: 30_000 });
});
afterEach(async () => {
  await kiemSo(m.db);
  await m.don();
});
const ban = (n: Nguoi, sl: number, o: object = {}) =>
  n.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: gao.dv, so_luong: sl, don_gia: 50_000 }], thanh_toan: tm(sl * 50_000), ...o });
const ds = (n: Nguoi, dk = '') =>
  n.get(`/api/ca/danh-sach?${dk}`) as Promise<{ dong: Record<string, any>[]; tong_so: number; tong: { lech: number } }>;
const idNguoi = async (ten: string) => (await m.db.q<{ id: string }>('select id from nguoi_dung where ten_dang_nhap = $1', [ten]))[0]!.id;
const quyMat = async () => (await chu.get('/api/so-quy?quy=tien_mat')).tong.ton as number;
/** Mở ca, bán `sl` cái, đếm lệch `lech` so với tiền phải có, kết ca. Trả về mã ca. */
const motCa = async (n: Nguoi, sl: number, lech: number, dau = 100_000) => {
  const { id } = await n.post('/api/ca', { tien_dau_ca: dau });
  if (sl) await ban(n, sl);
  await n.post('/api/ca/ket', { tien_dem: dau + sl * 50_000 + lech, ly_do: lech ? 'Thối nhầm cho khách' : '' });
  return id as string;
};

describe('kết ca ghi vào sổ quỹ', () => {
  test('đếm thiếu thì ghi phiếu chi, quỹ tiền mặt giảm đúng bằng số thiếu, ca và phiếu chỉ sang nhau', async () => {
    const truoc = await quyMat();
    const ca = await motCa(thungan, 2, -7_000);
    // Kết ca xong mà chưa ghi thì sổ vẫn theo số phải có.
    expect(await quyMat()).toBe(truoc + 100_000);
    const [chua] = (await ds(ketoan, 'trang_thai=chua_ghi')).dong;
    expect(chua).toMatchObject({ id: ca, nguoi: 'thungan', tien_phai_co: 200_000, tien_dem: 193_000, lech: -7_000, phieu_lech: null });
    const p = await ketoan.post(`/api/ca/${ca}/ghi-lech`);
    expect(await quyMat()).toBe(truoc + 93_000);
    const ct = await ketoan.get(`/api/so-quy/${p.id}`);
    expect(ct).toMatchObject({ ma: p.ma, chieu: 'chi', so_tien: 7_000, loai: 'lech_ca', phuong_thuc: 'tien_mat', hach_toan: true, nguoi: 'thungan', ghi_chu: 'Thối nhầm cho khách' }); // biome-ignore format: gọn
    expect(ct.noi.ca).toMatchObject({ id: ca, nguoi: 'thungan', lech: -7_000 });
    const [xong] = (await ds(ketoan, 'trang_thai=lech')).dong;
    expect([xong!.id, xong!.phieu_lech]).toEqual([ca, { id: p.id, ma: p.ma }]);
    expect((await ds(ketoan, 'trang_thai=chua_ghi')).tong_so).toBe(0);
    // Hồ sơ của người giữ ca liệt kê được phiếu này.
    const cua = await ketoan.get(`/api/so-quy?ho_so_nv=${await idNguoi('thungan')}`);
    expect(cua.dong.map((d: { ma: string }) => d.ma)).toEqual([p.ma]);
  });

  test('đếm thừa thì ghi phiếu thu; bấm lần hai bị chặn; hủy phiếu thì ghi lại được', async () => {
    const truoc = await quyMat();
    const ca = await motCa(thungan, 0, 3_000);
    const p = await ketoan.post(`/api/ca/${ca}/ghi-lech`);
    expect(await quyMat()).toBe(truoc + 3_000);
    expect((await ketoan.get(`/api/so-quy/${p.id}`)).chieu).toBe('thu');
    const lai = await ketoan.thu('POST', `/api/ca/${ca}/ghi-lech`, {});
    expect([lai.status, lai.body.loi]).toEqual([409, `Tiền lệch của ca này đã ghi ở phiếu ${p.ma}`]);
    await chu.post(`/api/so-quy/${p.id}/huy`, { ...HUY, cho_quy_am: true });
    expect(await quyMat()).toBe(truoc);
    expect((await ds(ketoan, 'trang_thai=chua_ghi')).dong.map((d) => [d.id, d.phieu_lech])).toEqual([[ca, null]]);
    const moi = await ketoan.post(`/api/ca/${ca}/ghi-lech`);
    expect(moi.ma).not.toBe(p.ma);
    expect((await ds(ketoan, 'trang_thai=lech')).dong.find((d) => d.id === ca)!.phieu_lech.ma).toBe(moi.ma);
  });

  test('người ghi tự hủy được phiếu lệch của mình; phiếu nào không hủy được thì app nói trước, khớp với lúc bấm hủy', async () => {
    const ca = await motCa(thungan, 1, -2_000);
    const p = await ketoan.post(`/api/ca/${ca}/ghi-lech`);
    await ketoan.post(`/api/so-quy/${p.id}/huy`, HUY);
    expect((await ds(ketoan, 'trang_thai=chua_ghi')).dong.map((d) => d.id)).toEqual([ca]);
    const khach = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Khách nợ' })).id;
    await ban(chu, 2, { khach_id: khach, thanh_toan: [] });
    const phieu = { khoa_lap: khoa(), chieu: 'chi', so_tien: 1_000, dien_giai: 'Mua dây', cho_quy_am: true };
    const thu: Record<string, string> = {
      'lệch ca của chủ': (await chu.post(`/api/ca/${ca}/ghi-lech`)).id,
      'lập tay của mình': (await ketoan.post('/api/so-quy', phieu)).id,
      'lập tay của chủ': (await chu.post('/api/so-quy', { ...phieu, khoa_lap: khoa() })).id,
      'thu nợ của mình': (await ketoan.post(`/api/doi-tac/${khach}/thanh-toan`, { khoa_lap: khoa(), so_tien: 30_000, phuong_thuc: 'tien_mat' })).id,
    };
    const huyDuoc: Record<string, boolean> = {};
    for (const [ten, id] of Object.entries(thu)) {
      const [cuaKeToan, cuaChu] = [await ketoan.get(`/api/so-quy/${id}`), await chu.get(`/api/so-quy/${id}`)];
      huyDuoc[ten] = cuaKeToan.duoc_huy;
      expect([ten, cuaChu.duoc_huy]).toEqual([ten, true]);
      const r = await ketoan.thu('POST', `/api/so-quy/${id}/huy`, { ...HUY, cho_quy_am: true });
      expect([ten, r.status, r.body.loi]).toEqual(huyDuoc[ten] ? [ten, 200, undefined] : [ten, 403, 'Bạn không có quyền hủy phiếu này']);
    }
    expect(huyDuoc).toEqual({ 'lệch ca của chủ': false, 'lập tay của mình': true, 'lập tay của chủ': false, 'thu nợ của mình': false });
  });

  test('ca chưa kết, ca đếm đủ, ca nơi khác, người không được lập phiếu thu chi: không ghi được', async () => {
    const du = await motCa(thungan, 1, 0);
    const goi = async (n: Nguoi, id: string) => {
      const r = await n.thu('POST', `/api/ca/${id}/ghi-lech`, {});
      return [r.status, r.body.loi];
    };
    expect(await goi(ketoan, du)).toEqual([409, 'Ca này đếm đủ tiền, không có gì để ghi']);
    const { id: mo } = await thungan.post('/api/ca', { tien_dau_ca: 0 });
    expect(await goi(ketoan, mo)).toEqual([409, 'Ca này chưa kết. Hãy đếm tiền và kết ca trước']);
    await thungan.post('/api/ca/ket', { tien_dem: 1_000, ly_do: 'Tiền lẻ' });
    expect((await goi(thungan, mo))[0]).toBe(403);
    await m.db.q('insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = $2 on conflict do nothing', [m.b, 'ketoan']);
    expect(await goi(await m.vao('ketoan', m.b), mo)).toEqual([404, 'Không thấy ca này ở chi nhánh này']);
    // Được lập phiếu thu chi mà không được xem báo cáo thì chỉ ghi được cho ca của mình.
    const { ma } = await chu.post('/api/vai-tro', { ten: 'Giữ két' });
    await chu.put(`/api/vai-tro/${ma}`, { quyen: ['ban.tao', 'quy.lap', 'quy.xem'] });
    await m.db.q('update nguoi_dung set vai_tro = $1 where ten_dang_nhap = $2', [ma, 'thungan2']);
    const giuKet = await m.vao('thungan2');
    expect((await goi(giuKet, mo))[0]).toBe(404);
    const cuaMinh = await motCa(giuKet, 0, -500);
    expect((await goi(giuKet, cuaMinh))[0]).toBe(200);
    expect((await ds(giuKet)).dong.map((d) => d.id)).toEqual([cuaMinh]);
    expect((await goi(ketoan, mo))[0]).toBe(200);
  });

  test('phiếu ghi lệch không lẫn vào ca đang mở của người bấm, và ca của người đó vẫn đếm đủ', async () => {
    const { id: caChu } = await chu.post('/api/ca', { tien_dau_ca: 200_000 });
    const ca = await motCa(thungan, 0, -4_000);
    await chu.post(`/api/ca/${ca}/ghi-lech`);
    const cua = (await ds(chu, `nguoi=${await idNguoi('chu')}&trang_thai=dang_mo`)).dong;
    expect(cua.map((d) => [d.id, d.tien_phai_co])).toEqual([[caChu, 200_000]]);
    await ban(chu, 3);
    await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien: 20_000, dien_giai: 'Mua nước', cho_quy_am: true });
    // Bấm vào Tiền mặt phải có thì sổ quỹ mở đúng những phiếu làm nên số đó.
    const phieu = await chu.get(`/api/so-quy?ca=${caChu}`);
    const cong = phieu.dong.reduce((a: number, p: { chieu: string; so_tien: number }) => a + (p.chieu === 'thu' ? 1 : -1) * p.so_tien, 0);
    expect([phieu.tong_so, cong]).toEqual([2, 130_000]);
    const [r] = (await ds(chu, 'trang_thai=dang_mo')).dong;
    expect(r!.tien_phai_co).toBe(200_000 + cong);
    expect(await chu.post('/api/ca/ket', { tien_dem: 330_000 })).toMatchObject({ lech: 0 });
    // Phiếu sinh ra sau lúc kết không lọt vào danh sách của ca đã kết.
    await ban(chu, 1);
    expect((await chu.get(`/api/so-quy?ca=${caChu}`)).tong_so).toBe(2);
  });

  test('đối soát tính cả phiếu ghi lệch, và bảng ca lệch chỉ sang phiếu đã ghi', async () => {
    const ghi = async (lech: number) => {
      const ca = await motCa(thungan, 0, lech);
      return (await ketoan.post(`/api/ca/${ca}/ghi-lech`)).id as string;
    };
    await ghi(-7_000);
    await ghi(3_000);
    const bo = await ghi(-500);
    await chu.post(`/api/so-quy/${bo}/huy`, { ...HUY, cho_quy_am: true });
    await motCa(thungan, 1, 0);
    await motCa(thungan, 0, 1_000);
    const d = await chu.get(`/api/doi-soat?tu=${homNay()}&den=${homNay()}`);
    expect(d.muc.filter((k: { lech: unknown[] }) => k.lech.length)).toEqual([]);
    // Còn hai phiếu có hiệu lực: thiếu 7.000 và thừa 3.000. Ca đếm đủ không nằm trong bảng ca lệch.
    expect(d.muc.find((k: { ma: string }) => k.ma === 'lech_ca')).toMatchObject({ so_sach: -4_000, chung_tu: -4_000 });
    expect(d.ca.map((a: { lech: number; phieu_lech: object | null }) => [a.lech, !!a.phieu_lech])).toEqual([
      [1_000, false],
      [-500, false],
      [3_000, true],
      [-7_000, true],
    ]);
  });
});

describe('danh sách ca', () => {
  /** Hai người, mỗi người vài ca: thu ngân lệch -2.000, đủ, +5.000 rồi mở ca mới; chủ lệch -300. */
  const vaiCa = async () => {
    const [c1, c2, c3] = [await motCa(thungan, 0, -2_000), await motCa(thungan, 1, 0), await motCa(thungan, 0, 5_000)];
    const c4 = await motCa(chu, 0, -300);
    const { id: mo } = await thungan.post('/api/ca', { tien_dau_ca: 0 });
    return { c1, c2, c3, c4, mo: mo as string };
  };
  const cac = async (n: Nguoi, dk = '') => new Set((await ds(n, dk)).dong.map((d) => d.id));

  test('lọc theo người, ngày, trạng thái; dòng tổng cộng đúng các ca đang lọc; người bán chỉ thấy ca của mình', async () => {
    const { c1, c2, c3, c4, mo } = await vaiCa();
    expect(await cac(ketoan)).toEqual(new Set([c1, c2, c3, c4, mo]));
    expect(await cac(ketoan, `nguoi=${await idNguoi('thungan')}`)).toEqual(new Set([c1, c2, c3, mo]));
    const tat = await ds(ketoan, 'trang_thai=da_ket');
    expect([tat.tong_so, tat.tong.lech]).toEqual([4, 2_700]);
    expect((await ds(ketoan, 'trang_thai=da_ket&den=2020-01-01')).tong_so).toBe(0);
    expect((await ds(ketoan, 'trang_thai=lech&sap=lech')).dong.map((d) => d.lech)).toEqual([-2_000, -300, 5_000]);
    expect(await cac(ketoan, 'trang_thai=dang_mo')).toEqual(new Set([mo]));
    expect(await cac(thungan)).toEqual(new Set([c1, c2, c3, mo]));
    expect((await (await m.vao('thukho')).thu('GET', '/api/ca/danh-sach')).status).toBe(403);
    expect((await ketoan.thu('GET', '/api/ca/danh-sach?trang_thai=la')).status).toBe(400);
  });

  test('Cuối ngày bày ca của ngày đó; đang lọc theo người bán thì không bày', async () => {
    const { c1, c2, c3, c4, mo } = await vaiCa();
    const goi = async (o = '', n = chu) =>
      new Set(((await n.get(`/api/bao-cao/cuoi-ngay?tu=${homNay()}&den=${homNay()}${o}`)).ca as { id: string }[]).map((a) => a.id));
    expect(await goi()).toEqual(new Set([c1, c2, c3, c4, mo]));
    expect(await goi(`&nguoi_ban=${await idNguoi('chu')}`)).toEqual(new Set());
    expect(await goi('', thungan)).toEqual(new Set([c1, c2, c3, mo]));
  });
});

describe('Tổng quan', () => {
  const canh = async (n: Nguoi = chu) => (await n.get(`/api/bao-cao/tong-quan?tu=${homNay()}&den=${homNay()}`)).canh_bao as Record<string, any>;
  const luiCa = (id: string, ngay: number) =>
    luiNgay(m.db, `update ca_lam set mo_luc = mo_luc - make_interval(days => $2), ket_luc = ket_luc - make_interval(days => $2) where id = $1`, [
      id,
      ngay,
    ]);

  test('ca lệch chưa ghi, ca quên kết: số ở Tổng quan bằng số dòng khi bấm vào', async () => {
    const goc = await canh();
    expect([goc.ca_lech, goc.ca_mo_lau]).toEqual([0, 0]);
    const lech = await motCa(thungan, 0, -2_000);
    expect((await canh()).ca_lech).toBe(1);
    // Tròn 30 ngày trước thì thôi nhắc, và danh sách mở ra cùng khoảng ngày cũng không còn.
    await luiCa(lech, 29);
    const tu = new Date(Date.now() + 7 * 3600_000 - 29 * 86_400_000).toISOString().slice(0, 10);
    expect([(await canh()).ca_lech, (await ds(chu, `trang_thai=chua_ghi&tu=${tu}&den=${homNay()}`)).tong_so]).toEqual([1, 1]);
    await luiCa(lech, 1);
    expect([(await canh()).ca_lech, (await ds(chu, `trang_thai=chua_ghi&tu=${tu}&den=${homNay()}`)).tong_so]).toEqual([0, 0]);
    const { id } = await thungan.post('/api/ca', { tien_dau_ca: 0 });
    expect((await canh()).ca_mo_lau).toBe(0);
    await luiCa(id, 2);
    expect([(await canh()).ca_mo_lau, (await ds(chu, 'trang_thai=mo_lau')).tong_so]).toEqual([1, 1]);
    expect((await ds(chu, 'trang_thai=mo_lau')).dong[0]).toMatchObject({ id, qua_ngay: true });
    await luiCa(id, 40);
    expect([(await canh()).ca_mo_lau, (await ds(chu, 'trang_thai=mo_lau')).tong_so]).toEqual([0, 0]);
    await thungan.post('/api/ca/ket', { tien_dem: 0, ly_do: 'Ca bỏ quên' });
  });

  test('đơn trễ hẹn, phiếu sửa trễ hẹn, khách nợ lâu, lương chưa trả: đúng số và mở đúng danh sách', async () => {
    await chu.put('/api/thiet-lap', { no_canh_bao_ngay: 10 });
    const truoc = await canh();
    const khach = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Anh Bảy' })).id as string;
    const ncc = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Kho gạo' })).id as string;
    const mai = new Date(Date.now() + 31 * 3600_000).toISOString().slice(0, 10);
    const dat = async (duong: string, doi: string, hen: string) =>
      (await chu.post(duong, { khoa_lap: khoa(), doi_tac_id: doi, hen_ngay: hen, dong: [{ don_vi_id: gao.dv, so_luong: 1, don_gia: 50_000 }] }))
        .id as string;
    const lui = (bang: string, cot: string, id: string) => luiNgay(m.db, `update ${bang} set ${cot} = ${cot} - 2 where id = $1`, [id]);
    const dh = await dat('/api/dat-hang', khach, homNay());
    const dn = await dat('/api/dat-nhap', ncc, homNay());
    await dat('/api/dat-hang', khach, mai);
    const sua = (await chu.post('/api/sua-chua', { doi_tac_id: khach, ten_hang: 'Cân điện tử', tinh_trang: 'Không lên', hen_tra: homNay(), phi: 0 }))
      .id as string;
    expect(await canh()).toMatchObject({ don_khach_tre: 0, don_nhap_tre: 0, sua_tre: 0 });
    await lui('chung_tu', 'hen_ngay', dh);
    await lui('chung_tu', 'hen_ngay', dn);
    await lui('sua_chua', 'hen_tra', sua);
    // Khách mua nợ 12 ngày trước, quá mức nhắc 10 ngày.
    const hd = await ban(chu, 1, { khach_id: khach, thanh_toan: [] });
    expect((await canh()).no_lau).toBe(truoc.no_lau);
    await luiNgay(m.db, `update so_no set thoi_gian = thoi_gian - interval '12 days' where chung_tu_id = $1`, [hd.id]);
    const sau = await canh();
    expect([sau.don_khach_tre, sau.don_nhap_tre, sau.sua_tre, sau.no_lau]).toEqual([1, 1, 1, truoc.no_lau + 1]);
    const ma = async (url: string) => (await chu.get(url)).dong.map((d: { id: string }) => d.id);
    expect(await ma('/api/chung-tu?loai=DH&tre=1')).toEqual([dh]);
    expect(await ma('/api/chung-tu?loai=DN&tre=1')).toEqual([dn]);
    expect(await ma('/api/sua-chua?qua_hen=1')).toEqual([sua]);
    expect(await ma('/api/doi-tac?loai=khach&no=co&ngay_no_tu=11')).toEqual([khach]);
    await chu.put('/api/thiet-lap', { no_canh_bao_ngay: 0 });
    expect(await canh()).not.toHaveProperty('no_lau');
  });

  test('mỗi người chỉ thấy việc mình mở được danh sách; tắt tính năng nào thì thôi nhắc việc đó', async () => {
    await chu.put('/api/thiet-lap', { no_canh_bao_ngay: 10 });
    const quanly = await m.vao('quanly');
    expect(Object.keys(await canh(quanly))).toEqual(
      expect.arrayContaining(['don_khach_tre', 'don_nhap_tre', 'sua_tre', 'no_lau', 'ca_lech', 'ca_mo_lau']),
    );
    expect(await canh(quanly)).not.toHaveProperty('luong_chua_tra');
    const kt = await canh(ketoan);
    expect(kt).toHaveProperty('luong_chua_tra');
    for (const k of ['sua_tre', 'don_nhap_tre']) expect(kt).not.toHaveProperty(k);
    await chu.put('/api/thiet-lap', { dung_dat_hang: false, dung_bao_hanh: false, dung_nhan_vien: false });
    const tat = await canh();
    for (const k of ['don_khach_tre', 'sua_tre', 'luong_chua_tra', 'luong_thang']) expect(tat).not.toHaveProperty(k);
    expect(tat).toHaveProperty('don_nhap_tre');
    await chu.put('/api/thiet-lap', { dung_dat_hang: true, dung_bao_hanh: true, dung_nhan_vien: true, no_canh_bao_ngay: 0 });
  });

  test('hoạt động gần đây mở được phiếu; loại phiếu người xem không được mở thì chỉ còn chữ', async () => {
    const h = await ban(chu, 1);
    const pn = await chu.post('/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, cho_quy_am: true, da_tra: 30_000, dong: [{ don_vi_id: gao.dv, so_luong: 1, don_gia: 30_000 }] }); // biome-ignore format: gọn
    const mo = async (n: Nguoi) => {
      const { gan_day } = await n.get(`/api/bao-cao/tong-quan?tu=${homNay()}&den=${homNay()}`);
      expect([gan_day[0].mo_ta, gan_day[1].mo_ta]).toEqual([expect.stringContaining(pn.ma), expect.stringContaining(h.ma)]);
      return (await n.get(`/api/tim-ma?ma=${pn.ma},${h.ma}`)).map((t: { id: string }) => t.id).sort();
    };
    expect(await mo(chu)).toEqual([pn.id, h.id].sort());
    expect(await mo(ketoan)).toEqual([h.id]);
  });
});

describe('nhân viên và sổ quỹ', () => {
  test('phiếu chi lương hiện ở bảng lương, ở hồ sơ, ở sổ quỹ; hủy phiếu thì ba nơi cùng trở lại chưa trả', async () => {
    const nv = (await chu.post('/api/nhan-vien', { ten: 'Chị Tư', chi_nhanh_id: m.a })).id as string;
    await chu.put(`/api/nhan-vien/${nv}/muc`, { muc_luong: 300_000, loai_luong: 'cong' });
    await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: nv, ngay: homNay(), loai: 'lam', cong: 1 });
    await chu.post(`/api/nhan-vien/${nv}/chot-luong`, { thang: THANG });
    const bang = async () =>
      (await chu.get(`/api/nhan-vien/${nv}/bang-luong`)) as { thang: string; thuc_nhan: number; da_tra: number; phieu: object[] }[];
    const canh = async () => (await chu.get(`/api/bao-cao/tong-quan?tu=${homNay()}&den=${homNay()}`)).canh_bao;
    expect(await bang()).toMatchObject([{ thang: `${THANG}-01`, thuc_nhan: 300_000, da_tra: 0, phieu: [] }]);
    expect(await canh()).toMatchObject({ luong_chua_tra: 1, luong_thang: `${THANG}-01` });
    const p1 = await chu.post(`/api/nhan-vien/${nv}/tra-luong`, { thang: THANG, so_tien: 100_000, khoa_lap: khoa(), cho_quy_am: true });
    const p2 = await chu.post(`/api/nhan-vien/${nv}/tra-luong`, { thang: THANG, khoa_lap: khoa(), cho_quy_am: true });
    expect(await bang()).toMatchObject([{ da_tra: 300_000, phieu: [p1, p2].map((p) => ({ id: p.id, ma: p.ma })) }]);
    expect(await canh()).toMatchObject({ luong_chua_tra: 0, luong_thang: null });
    const luong = async () => (await chu.get(`/api/nhan-vien/luong?thang=${THANG}`)).find((l: { id: string }) => l.id === nv);
    expect((await luong()).phieu.map((p: { ma: string }) => p.ma)).toEqual([p1.ma, p2.ma]);
    expect((await chu.get(`/api/so-quy?ho_so_nv=${nv}`)).tong.loc_chi).toBe(300_000);
    expect((await chu.get(`/api/so-quy/${p1.id}`)).noi.bang_luong).toEqual({ ky: `${THANG.slice(5)}/${THANG.slice(0, 4)}` });
    await chu.post(`/api/so-quy/${p2.id}/huy`, HUY);
    expect(await bang()).toMatchObject([{ da_tra: 100_000, phieu: [{ ma: p1.ma }] }]);
    expect(await canh()).toMatchObject({ luong_chua_tra: 1 });
    // Phiếu hủy và phiếu bị hủy chỉ sang nhau.
    const huy = await chu.get(`/api/so-quy/${p2.id}`);
    expect([huy.da_huy, huy.noi.huy_cua]).toEqual([true, null]);
    expect((await chu.get(`/api/so-quy/${huy.noi.huy_boi.id}`)).noi.huy_cua).toEqual({ id: p2.id, ma: p2.ma });
    expect((await (await m.vao('quanly')).thu('GET', `/api/nhan-vien/${nv}/bang-luong`)).status).toBe(403);
    expect((await (await m.vao('chu', m.a)).thu('GET', `/api/nhan-vien/${khoa()}/bang-luong`)).status).toBe(404);
  });

  test('người trong danh bạ và khách: sổ quỹ liệt kê đúng phiếu của từng người', async () => {
    const nguoi = (await chu.post('/api/nguoi-nop-nhan', { ten: 'Chủ nhà' })).id as string;
    const khach = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Cô Tám' })).id as string;
    const lap = (o: object) => chu.post('/api/so-quy', { khoa_lap: khoa(), cho_quy_am: true, dien_giai: 'Bài thử', ...o });
    const a = await lap({ chieu: 'chi', so_tien: 9_000, doi_tuong: 'khac', nguoi_id: nguoi });
    await ban(chu, 2, { khach_id: khach });
    await ban(chu, 1, { khach_id: khach, thanh_toan: [] });
    await chu.post(`/api/doi-tac/${khach}/thanh-toan`, { khoa_lap: khoa(), so_tien: 20_000 });
    expect((await chu.get(`/api/so-quy?nguoi_nop=${nguoi}`)).dong.map((d: { ma: string }) => d.ma)).toEqual([a.ma]);
    const cua = await chu.get(`/api/so-quy?doi_tac=${khach}`);
    expect([cua.tong_so, cua.tong.loc_thu]).toEqual([2, 120_000]);
    expect(cua.dong.map((d: { loai: string }) => d.loai).sort()).toEqual(['ban_hang', 'thu_no']);
  });
});
