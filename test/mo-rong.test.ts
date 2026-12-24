import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bangChu } from '../shared/bang-chu.ts';
import { diemCua, giamTheoDong, giamTheoHoaDon, type KhuyenMai } from '../shared/khuyen-mai.ts';
import { code128, svgMaVach } from '../shared/ma-vach.ts';
import { dung, HUY, homNay, khoa, kiemSo, type May, type Nguoi, taoHang, tm, ton } from './giup.ts';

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
const xem = (id: string) => chu.get(`/api/chung-tu/${id}`);
const km = (o: Partial<KhuyenMai>): KhuyenMai => ({
  id: '1',
  ten: 'KM',
  pham_vi: 'hoa_don',
  nhom_id: null,
  hang_hoa_id: null,
  tien_tu: 0,
  sl_tu: 0,
  kieu: 'phan_tram',
  muc: 5,
  ...o,
});

describe('T040 khuyến mại, voucher', () => {
  it('G-R26 ví dụ thẻ: từ 200.000 giảm 5%', () => {
    const k = [km({ tien_tu: 200000 })];
    expect([giamTheoHoaDon(200000, k).giam, giamTheoHoaDon(199999, k).giam, giamTheoHoaDon(0, k).giam]).toEqual([10000, 0, 0]);
  });
  it('một dòng lấy mức lợi nhất, không cộng dồn; giảm tay thì thôi; điều kiện theo đơn vị cơ bản', () => {
    const k = [
      km({ pham_vi: 'hang', hang_hoa_id: 'a', sl_tu: 10, muc: 10, ten: 'A' }),
      km({ pham_vi: 'nhom', nhom_id: 'n', kieu: 'tien', muc: 2000, ten: 'N' }),
    ];
    const d = { hang: 'a', nhom: 'n', soLuong: 5, quyDoi: '1.000', donGia: 10000 };
    expect(giamTheoDong([d], k)[0]).toEqual({ giam: 10000, ten: 'N' });
    expect(giamTheoDong([{ ...d, soLuong: 1, quyDoi: 12, donGia: 300000 }], k)[0]).toEqual({ giam: 30000, ten: 'A' });
    expect(giamTheoDong([{ ...d, giamTay: 1 }], k)[0]!.giam).toBe(0);
  });
  it('thu ngân bán đúng mức khuyến mại thì được, quá mức thì bị chặn; hết hạn thì không áp', async () => {
    const h = await taoHang(chu, 'KM hàng', { gia_ban: 100000, ton_dau: 100, gia_von_dau: 1 });
    const { id } = await chu.post('/api/khuyen-mai', {
      ten: 'Giảm 10',
      pham_vi: 'hang',
      hang_hoa_id: h.id,
      sl_tu: 2,
      kieu: 'phan_tram',
      muc: 10,
      tu_ngay: homNay(),
      den_ngay: homNay(),
    });
    const ban = (giam: number, sl = 2) =>
      thuNgan.thu('POST', '/api/ban-hang', {
        khoa_lap: khoa(),
        dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 100000, giam_gia: giam }],
        thanh_toan: tm(sl * 100000 - giam),
      });
    expect((await ban(20001)).status).toBe(403);
    expect((await ban(10000, 1)).status).toBe(403);
    const r = await ban(20000);
    expect(r.status).toBe(200);
    expect((await xem(r.body.id)).khuyen_mai).toBe('Giảm 10');
    await chu.put(`/api/khuyen-mai/${id}`, {
      ten: 'Giảm 10',
      pham_vi: 'hang',
      hang_hoa_id: h.id,
      sl_tu: 2,
      kieu: 'phan_tram',
      muc: 10,
      tu_ngay: '2020-01-01',
      den_ngay: '2020-01-02',
    });
    expect((await ban(20000)).status).toBe(403);
  });
  it('voucher dùng một lần, hủy hóa đơn thì dùng lại được', async () => {
    const h = await taoHang(chu, 'VC hàng', { gia_ban: 50000, ton_dau: 100, gia_von_dau: 1 });
    const { ma } = await chu.post('/api/voucher', { so_luong: 2, dau: 'TET', giam: 20000, don_tu: 100000, den_ngay: homNay() });
    expect(ma[0]).toMatch(/^TET[A-Z2-9]{8}$/);
    const ban = (v: string, sl = 2) =>
      thuNgan.thu('POST', '/api/ban-hang', {
        khoa_lap: khoa(),
        voucher: v.toLowerCase(),
        giam_gia: 20000,
        dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 50000 }],
        thanh_toan: tm(sl * 50000 - 20000),
      });
    expect((await ban(ma[0], 1)).body.loi).toMatch(/từ 100\.000/);
    const r = await ban(ma[0]);
    expect(r.status).toBe(200);
    expect((await ban(ma[0])).body.loi).toMatch(/đã dùng/);
    await chu.post(`/api/chung-tu/${r.body.id}/huy`, HUY);
    expect((await ban(ma[0])).status).toBe(200);
    expect((await ban('KHONGCO')).status).toBe(409);
  });
});

describe('T041 tích điểm', () => {
  it('G-R27 42.560 được 4 điểm, trả còn 9.999 thì 0 điểm, hủy thì trả lại điểm', async () => {
    expect([diemCua(42560, 10000), diemCua(9999, 10000), diemCua(5, 0)]).toEqual([4, 0, 0]);
    await chu.put('/api/thiet-lap', { diem_muc: 10000 });
    const h = await taoHang(chu, 'Điểm hàng', { gia_ban: 1, ton_dau: 100000, gia_von_dau: 1 });
    const k = await khachMoi('Khách điểm');
    const diem = async () => (await chu.get('/api/doi-tac?loai=khach&q=khach diem')).dong[0].diem;
    const { id } = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      khach_id: k.id,
      dong: [{ don_vi_id: h.dv, so_luong: 42560, don_gia: 1 }],
      thanh_toan: tm(42560),
    });
    expect(await diem()).toBe(4);
    const goc = (await xem(id)).dong[0].id;
    const t = await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: id, dong: [{ dong_goc_id: goc, so_luong: 32561 }] });
    expect(await diem()).toBe(0);
    await chu.post(`/api/chung-tu/${t.id}/huy`, HUY);
    expect(await diem()).toBe(4);
    expect((await chu.thu('POST', `/api/doi-tac/${k.id}/diem`, { diem: -5, diem_cu: 4, ghi_chu: 'Đổi quà' })).status).toBe(409);
    await chu.post(`/api/doi-tac/${k.id}/diem`, { diem: -3, diem_cu: 4, ghi_chu: 'Đổi quà' });
    await chu.post(`/api/chung-tu/${id}/huy`, HUY);
    expect(await diem()).toBe(-3);
    expect((await chu.get(`/api/doi-tac/${k.id}/so-diem`)).tong_so).toBe(5);
    await chu.put('/api/thiet-lap', { diem_muc: 0 });
  });
});

describe('T035 đặt hàng, cọc', () => {
  it('G-R24 đơn 100.000 cọc 30.000: tồn không đổi, hóa đơn còn thu 70.000', async () => {
    const h = await taoHang(chu, 'Đặt A', { gia_ban: 10000, ton_dau: 20, gia_von_dau: 5000 });
    const k = await khachMoi('Khách đặt');
    const truoc = await tonQuy();
    expect((await chu.thu('POST', '/api/dat-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10000 }] })).status).toBe(409);
    const don = await thuNgan.post('/api/dat-hang', {
      khoa_lap: khoa(),
      doi_tac_id: k.id,
      coc: 30000,
      dong: [{ don_vi_id: h.dv, so_luong: 10, don_gia: 10000 }],
    });
    expect(don.ma).toMatch(/^DH/);
    expect((await ton(chu, h.id))[0]).toBe(20);
    expect((await tonQuy()) - truoc).toBe(30000);
    const dd = (await xem(don.id)).dong[0].id;
    const giao = (sl: number, tra: number) =>
      thuNgan.thu('POST', '/api/ban-hang', {
        khoa_lap: khoa(),
        khach_id: k.id,
        don_dat_id: don.id,
        dong: [{ don_vi_id: h.dv, dong_dat_id: dd, so_luong: sl, don_gia: 10000 }],
        thanh_toan: tm(tra),
      });
    expect((await giao(11, 80000)).body.loi).toMatch(/chỉ còn 10/);
    const a = await giao(2, 0); // 20.000, cọc trừ hết 20.000
    expect(a.status).toBe(200);
    expect(await xem(don.id)).toMatchObject({ trang_thai: 'mot_phan', coc_con: 10000 });
    const b = await giao(8, 70000);
    expect(await xem(b.body.id)).toMatchObject({ tong: 80000, da_tra: 80000, tru_coc: 10000 });
    expect(await xem(don.id)).toMatchObject({ trang_thai: 'hoan_thanh', coc_con: 0 });
    expect((await tonQuy()) - truoc).toBe(100000);
    expect(await no(k.id)).toBe(0);
    // còn hóa đơn thì chưa hủy đơn được; hủy hóa đơn thì số chưa giao và cọc trở lại đơn
    expect((await chu.thu('POST', `/api/chung-tu/${don.id}/huy`, HUY)).status).toBe(409);
    await chu.post(`/api/chung-tu/${b.body.id}/huy`, HUY);
    expect(await xem(don.id)).toMatchObject({ trang_thai: 'mot_phan', coc_con: 10000 });
    await chu.post(`/api/chung-tu/${a.body.id}/huy`, HUY);
    expect(await xem(don.id)).toMatchObject({ trang_thai: 'cho', coc_con: 30000 });
    await chu.post(`/api/chung-tu/${don.id}/huy`, HUY);
    expect((await tonQuy()) - truoc).toBe(0);
    expect((await ton(chu, h.id))[0]).toBe(20);
  });
  it('kết thúc đơn giao dở thì hoàn cọc còn lại, sau đó không giao tiếp', async () => {
    const h = await taoHang(chu, 'Đặt B', { gia_ban: 10000, ton_dau: 20, gia_von_dau: 5000 });
    const k = await khachMoi('Khách đặt B');
    const truoc = await tonQuy();
    const don = await chu.post('/api/dat-hang', {
      khoa_lap: khoa(),
      doi_tac_id: k.id,
      coc: 30000,
      giam_gia: 0,
      dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 10000 }],
    });
    expect((await chu.post(`/api/chung-tu/${don.id}/ket-thuc`)).hoan).toBe(30000);
    expect((await tonQuy()) - truoc).toBe(0);
    expect((await chu.thu('POST', `/api/chung-tu/${don.id}/ket-thuc`, {})).status).toBe(409);
    const dd = (await xem(don.id)).dong[0].id;
    expect(
      (
        await chu.thu('POST', '/api/ban-hang', {
          khoa_lap: khoa(),
          khach_id: k.id,
          don_dat_id: don.id,
          dong: [{ don_vi_id: h.dv, dong_dat_id: dd, so_luong: 1, don_gia: 10000 }],
          thanh_toan: tm(10000),
        })
      ).status,
    ).toBe(409);
  });
});

describe('T044 đặt hàng nhập', () => {
  it('đặt 10, nhập 6, còn 4; hủy phiếu nhập thì đơn mở lại', async () => {
    const h = await taoHang(chu, 'Đặt nhập', { gia_ban: 10000 });
    const n = await khachMoi('NCC đặt', 'ncc');
    const don = await chu.post('/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: n.id, dong: [{ don_vi_id: h.dv, so_luong: 10, don_gia: 7000 }] });
    expect([(await ton(chu, h.id))[0] || 0, await no(n.id)]).toEqual([0, 0]);
    const dd = (await xem(don.id)).dong[0].id;
    const nhap = (sl: number, xong = true, id?: string) =>
      chu.thu('POST', '/api/nhap-hang', {
        cho_quy_am: true,
        khoa_lap: khoa(),
        id,
        hoan_thanh: xong,
        ncc_id: n.id,
        don_dat_id: don.id,
        dong: [{ don_vi_id: h.dv, dong_dat_id: dd, so_luong: sl, don_gia: 7000 }],
      });
    const a = await nhap(6);
    let d = await xem(don.id);
    expect([d.trang_thai, Number(d.dong[0].so_luong) - Number(d.dong[0].so_da_tra)]).toEqual(['mot_phan', 4]);
    expect((await nhap(5)).status).toBe(409);
    const tam = await nhap(4, false);
    expect((await xem(don.id)).trang_thai).toBe('mot_phan');
    expect((await nhap(4, true, tam.body.id)).status).toBe(200);
    expect((await xem(don.id)).trang_thai).toBe('hoan_thanh');
    await chu.post(`/api/chung-tu/${a.body.id}/huy`, HUY);
    d = await xem(don.id);
    expect([d.trang_thai, Number(d.dong[0].so_da_tra)]).toEqual(['mot_phan', 4]);
  });
});

describe('T039 bán lúc mất mạng', () => {
  it('gửi hai lần vẫn một hóa đơn, tồn âm vẫn nhận và ghi cảnh báo', async () => {
    const h = await taoHang(chu, 'Mất mạng', { gia_ban: 10000, ton_dau: 1, gia_von_dau: 5000 });
    const p = {
      khoa_lap: khoa(),
      mat_mang_luc: new Date(Date.now() - 3600_000).toISOString(),
      dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10000 }],
      thanh_toan: tm(10000),
    };
    // Trong lúc quầy mất mạng, chủ tăng giá và quầy khác bán mất cái cuối.
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: p.dong, thanh_toan: p.thanh_toan });
    await m.db.q('update don_vi_tinh set gia_ban = 11000 where id = $1', [h.dv]);
    const { mat_mang_luc: _, ...coMang } = p;
    expect((await thuNgan.thu('POST', '/api/ban-hang', { ...coMang, khoa_lap: khoa() })).status).toBe(403);
    const a = await thuNgan.post('/api/ban-hang', p);
    const b = await thuNgan.post('/api/ban-hang', p);
    expect([b.id, b.da_co]).toEqual([a.id, true]);
    expect((await ton(chu, h.id))[0]).toBe(-1);
    const nk = (await chu.get(`/api/nhat-ky?q=mất mạng`)).dong[0].mo_ta;
    expect(nk).toMatch(/giá khác giá hiện hành ở 1 dòng; tồn âm: Mất mạng/);
    // giảm giá thêm vẫn cần quyền, và giờ bán vô lý bị từ chối
    expect((await thuNgan.thu('POST', '/api/ban-hang', { ...p, khoa_lap: khoa(), giam_gia: 1000, thanh_toan: tm(9000) })).status).toBe(403);
    expect((await thuNgan.thu('POST', '/api/ban-hang', { ...p, khoa_lap: khoa(), mat_mang_luc: '2020-01-01T00:00:00Z' })).status).toBe(400);
  });
});

describe('T033 nhập file, T034 mã vạch, T045 mẫu in', () => {
  it('dòng giá abc: báo lỗi đúng dòng, không ghi hàng nào', async () => {
    const dem = async () => (await chu.get('/api/hang-hoa')).tong_so;
    const n = await dem();
    const dong = [
      { ma: 'F1', ten: 'File một', gia_ban: '12.500', ton: 5, gia_von: 9000 },
      { ma: 'F2', ten: 'File hai', gia_ban: 'abc' },
      { ma: 'F3', ten: 'File ba', gia_ban: 7000, nhom: 'Nhóm file' },
    ];
    const r = await chu.post('/api/hang-hoa/nhap-file', { thu: false, dong });
    expect(r).toMatchObject({ da_ghi: false, loi: [{ dong: 1, loi: 'Ô Giá bán phải là số' }] });
    expect(await dem()).toBe(n);
    dong[1]!.gia_ban = '8000';
    expect(await chu.post('/api/hang-hoa/nhap-file', { thu: true, dong })).toMatchObject({ loi: [], moi: 3, sua: 0, da_ghi: false });
    expect(await dem()).toBe(n);
    expect((await chu.post('/api/hang-hoa/nhap-file', { thu: false, dong })).da_ghi).toBe(true);
    const f1 = (await chu.get('/api/hang-hoa?q=file mot')).dong[0];
    expect([f1.gia_ban, Number(f1.ton), Number(f1.gia_von)]).toEqual([12500, 5, 9000]);
    // Nhập lại: sửa giá, không đụng tồn
    expect(
      await chu.post('/api/hang-hoa/nhap-file', { thu: false, dong: [{ ma: 'f1', ten: 'File một mới', gia_ban: 13000, ton: 999 }] }),
    ).toMatchObject({ sua: 1, moi: 0, da_ghi: true });
    const lai = (await chu.get('/api/hang-hoa?q=file mot')).dong[0];
    expect([lai.ten, lai.gia_ban, Number(lai.ton), lai.ma]).toEqual(['File một mới', 13000, 5, 'F1']);
    expect((await chu.post('/api/hang-hoa/nhap-file', { thu: false, dong: [dong[0], dong[0]] })).loi[0].loi).toMatch(/trùng với dòng 1/);
    expect((await thuNgan.thu('POST', '/api/hang-hoa/nhap-file', { thu: true, dong })).status).toBe(403);
  });
  it('Code 128: tổng kiểm đúng, mỗi ký tự 11 vạch đơn vị', () => {
    // "PJJ123C": ví dụ chuẩn dùng bộ A có ký tự kiểm 54; bộ B bắt đầu bằng 104 nên là 55.
    const v = code128('PJJ123C');
    expect(v.reduce((a, x) => a + x, 0)).toBe(11 * 9 + 13);
    expect(v.slice(-13, -7).join('')).toBe('311321');
    expect(code128('8930000000')).toHaveLength(6 * 7 + 7);
    expect(() => code128('mã')).toThrow();
    expect(svgMaVach('A&<')).not.toContain('A&<');
  });
  it('mẫu in: một mẫu mặc định mỗi loại, chỉ nhận lựa chọn có sẵn', async () => {
    const cau_hinh = { kho: 'A5', co_chu: 12, tieu_de: '<script>x</script>', dau: '', cuoi: '', hien: ['bang_chu'] };
    const a = await chu.post('/api/mau-in', { loai: 'HD', ten: 'Mẫu 1', mac_dinh: true, cau_hinh });
    await chu.post('/api/mau-in', { loai: 'HD', ten: 'Mẫu 2', mac_dinh: true, cau_hinh });
    const ds = (await chu.get('/api/mau-in').then((x: object) => Object.values(x))) as any[];
    expect(ds.filter((x) => x.mac_dinh).map((x) => x.ten)).toEqual(['Mẫu 2']);
    expect(
      (await chu.thu('PUT', `/api/mau-in/${a.id}`, { loai: 'HD', ten: 'Mẫu 1', mac_dinh: false, cau_hinh: { ...cau_hinh, hien: ['ma_lenh'] } }))
        .status,
    ).toBe(400);
    expect((await thuNgan.thu('POST', '/api/mau-in', { loai: 'HD', ten: 'X', mac_dinh: false, cau_hinh })).status).toBe(403);
  });
  it('số tiền bằng chữ', () => {
    expect([0, 42560, 1000001, 105, 21000, 15_000_000_000, 1_000_005_000].map(bangChu)).toEqual([
      'Không đồng',
      'Bốn mươi hai nghìn năm trăm sáu mươi đồng',
      'Một triệu không trăm lẻ một đồng',
      'Một trăm lẻ năm đồng',
      'Hai mươi mốt nghìn đồng',
      'Mười lăm tỷ đồng',
      'Một tỷ không trăm lẻ năm nghìn đồng',
    ]);
  });
});

describe('T043 nhân viên', () => {
  it('ví dụ thẻ: 26 công × 250.000 + hoa hồng 300.000 − ứng 1.000.000 = 5.800.000', async () => {
    const thang = homNay().slice(0, 7);
    const luong = async () => (Object.values(await chu.get(`/api/nhan-vien/luong?thang=${thang}`)) as any[]).find((x) => x.ten === 'thungan2');
    const nv = await luong();
    await chu.put(`/api/nhan-vien/${nv.id}/muc`, { muc_luong: 250000, hoa_hong: 3 });
    await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: nv.id, ngay: `${thang}-01`, cong: 1 });
    // Ngày chưa tới không chấm qua màn hình được, nên ghi thẳng 25 ngày còn lại.
    await m.db.q(
      `insert into cham_cong (chi_nhanh_id, nhan_vien_id, ngay, cong, phut_lam) select $1, $2, ($3::date + i), 1, 480 from generate_series(1, 25) i`,
      [m.a, nv.id, `${thang}-01`],
    );
    const h = await taoHang(chu, 'Hoa hồng', { gia_ban: 1_000_000, ton_dau: 100, gia_von_dau: 1 });
    await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      nguoi_ban_id: nv.id,
      dong: [{ don_vi_id: h.dv, so_luong: 10, don_gia: 1_000_000 }],
      thanh_toan: tm(10_000_000),
    });
    const truoc = await tonQuy();
    const ung = await chu.post(`/api/nhan-vien/${nv.id}/tam-ung`, { khoa_lap: khoa(), so_tien: 1_000_000, cho_quy_am: true });
    expect(await luong()).toMatchObject({ hoa_hong: 300000, tam_ung: 1_000_000, thuc_nhan: 5_800_000, trang_thai: 'tam_tinh' });
    expect((await chu.thu('POST', `/api/nhan-vien/${nv.id}/tra-luong`, { thang, cho_quy_am: true })).status).toBe(409);
    await chu.post(`/api/nhan-vien/${nv.id}/chot-luong`, { thang });
    expect((await chu.thu('PUT', '/api/nhan-vien/cham-cong', { nhan_vien_id: nv.id, ngay: `${thang}-01`, cong: 2 })).status).toBe(409);
    expect((await chu.thu('POST', `/api/so-quy/${ung.id}/huy`)).status).toBe(409);
    await chu.post(`/api/nhan-vien/${nv.id}/tra-luong`, { thang, cho_quy_am: true });
    expect((await luong()).trang_thai).toBe('da_tra');
    expect((await tonQuy()) - truoc).toBe(-6_800_000);
    expect((await chu.thu('POST', `/api/nhan-vien/${nv.id}/tra-luong`, { thang, cho_quy_am: true })).status).toBe(409);
    expect((await thuNgan.thu('GET', `/api/nhan-vien/luong?thang=${thang}`)).status).toBe(403);
  });
});
