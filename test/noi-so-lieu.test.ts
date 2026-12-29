import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { LOAI_NHAP, LOAI_XUAT } from '../shared/kieu.ts';
import { dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm } from './giup.ts';

// Mỗi con số trong báo cáo bấm ra một danh sách. Danh sách đó cộng lại phải đúng bằng con số, ở kỳ này lẫn kỳ trước,
// kể cả khi phiếu kỳ trước bị hủy trong kỳ này, phiếu vừa lập vừa hủy trong ngày, và hàng bán lúc kho âm rồi mới nhập bù.
let m: May;
let chu: Nguoi;
let ketoan: Nguoi;
const ID: Record<string, string> = {};
const MA: Record<string, string> = {};
const NAY = homNay();
const CU = new Date(Date.now() + 7 * 3_600_000 - 40 * 86_400_000).toISOString().slice(0, 10);
const KY = { 'kỳ này': `tu=${NAY}&den=${NAY}`, 'kỳ trước': `tu=${CU}&den=${CU}`, 'cả hai kỳ': `tu=${CU}&den=${NAY}` };

type Dong = Record<string, any>;
interface TraVe {
  dong: Dong[];
  tong_so: number;
  tong: Dong;
}
const lay = (url: string, n = chu) => n.get(`/api/bao-cao/${url}&co=5000`) as Promise<TraVe>;
const so = (v: unknown) => Math.round(Number(v ?? 0) * 1000) / 1000 || 0;
/** Cộng lại từng dòng trả về, không tin số tổng máy chủ gửi kèm. */
const congDong = (ds: Dong[], cot: string) => so(ds.reduce((a, d) => a + Number(d[cot] ?? 0), 0));
/** Phần của riêng hàng đang lọc trong các hóa đơn, phiếu trả mở ra. */
const rieng = async (loc: string, loai: 'HD' | 'TH') => {
  const { dong, tong } = await lay(`phieu-ban?${loc}&loai=${loai}&co_tinh=1`);
  const cong = (cot: string) => so(dong.reduce((a, d) => a + d.dau * Number(d[cot]), 0));
  expect([so(tong.sl_rieng), so(tong.tien_rieng)]).toEqual([cong('sl_rieng'), cong('tien_rieng')]);
  return { so_phieu: tong.so_phieu as number, sl: cong('sl_rieng'), tien: cong('tien_rieng') };
};

beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  ketoan = await m.vao('ketoan');
  await chu.put('/api/thiet-lap', { dung_giao_hang: true, dung_bao_hanh: true, dung_dat_hang: true, cho_ban_am: true });
  const [nhomA] = await Promise.all([chu.post('/api/nhom-hang', { ten: 'Đồ khô' })]);
  ID.nhom = nhomA.id;
  const gao = await taoHang(chu, 'Gạo nếp', { gia_ban: 50_000, ton_dau: 100, gia_von_dau: 30_000, nhom_id: nhomA.id });
  const muoi = await taoHang(chu, 'Muối hột', { gia_ban: 9_000 });
  ID.gao = gao.id;
  ID.muoi = muoi.id;
  const nguoi = async (k: string, loai: string, ten: string) => {
    ID[k] = (await chu.post('/api/doi-tac', { loai, ten })).id;
  };
  await nguoi('an', 'khach', 'Chị An');
  await m.db.q(`update doi_tac set gioi_tinh = 'nu', ngay_sinh = '1990-05-01', khu_vuc = 'Cần Thơ' where id = $1`, [ID.an]);
  await nguoi('binh', 'khach', 'Anh Bình');
  await nguoi('ncc', 'ncc', 'Vựa gạo');
  await nguoi('xe', 'giao_hang', 'Xe ôm Tám');
  const phi = (await chu.get('/api/loai-thu-chi')).find((l: Dong) => l.chieu === 'chi' && l.hach_toan);
  ID.phi = phi.id;
  const ban = async (k: string, hang: { dv: string }, sl: number, gia: number, o: object = {}) => {
    const r = await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: hang.dv, so_luong: sl, don_gia: gia }], thanh_toan: [], ...o });
    ID[k] = r.id;
    MA[k] = r.ma;
  };
  const kho = async (k: string, url: string, o: object) => {
    const r = await chu.post(url, { khoa_lap: khoa(), hoan_thanh: true, cho_quy_am: true, ...o });
    ID[k] = r.id;
    MA[k] = r.ma;
  };
  const dong = (h: { dv: string }, so_luong: number, don_gia?: number) => [
    { don_vi_id: h.dv, so_luong, ...(don_gia === undefined ? {} : { don_gia }) },
  ];
  const goc = async (id: string) => (await chu.get(`/api/chung-tu/${id}`)).dong[0].id as string;
  const dv = (k: string, tong: number) => kho(k, '/api/dich-vu', { loai_thu_chi_id: phi.id, nguoi_id: ID.ncc, tong, da_tra: 1000 });

  // Kỳ trước: mỗi loại một phiếu để nguyên, một phiếu sẽ hủy ở kỳ này.
  await ban('hdCu', gao, 3, 50_000, { khach_id: ID.an });
  await ban('hdCuHuy', gao, 2, 50_000, { khach_id: ID.binh, thanh_toan: tm(40_000) });
  await ban('hdLeCuHuy', gao, 1, 50_000, { thanh_toan: tm(50_000) });
  await kho('pnCuHuy', '/api/nhap-hang', { ncc_id: ID.ncc, da_tra: 0, chi_phi: 100, dong: dong(gao, 7, 31_000) });
  await kho('xhCuHuy', '/api/xuat-huy', { ly_do: 'Ướt', dong: dong(gao, 3) });
  await kho('xnCuHuy', '/api/xuat-huy', { ly_do: 'Nấu thử', loai_xuat: 'noi_bo', dong: dong(gao, 1) });
  await dv('dvCuHuy', 7_000);
  // Hai món trên một phiếu, có giảm giá chung: số của riêng từng món phải khác số của cả phiếu.
  const haiMon = (a: number, b: number, gia?: [number, number]) => [...dong(gao, a, gia?.[0]), ...dong(muoi, b, gia?.[1])];
  await ban('hd2MonCuHuy', gao, 0, 0, { khach_id: ID.binh, giam_gia: 7_777, dong: haiMon(1, 3, [50_000, 9_000]) });
  await kho('pn2MonCuHuy', '/api/nhap-hang', { ncc_id: ID.ncc, da_tra: 0, giam_gia: 1_111, dong: haiMon(2, 5, [30_000, 4_000]) });
  await luiNgay(m.db, `update chung_tu set thoi_gian = thoi_gian - interval '40 days'`, []);
  for (const b of ['the_kho', 'so_no', 'phieu_quy']) await luiNgay(m.db, `update ${b} set thoi_gian = thoi_gian - interval '40 days'`, []);

  // Kỳ này: hủy các phiếu kỳ trước, rồi mỗi loại phiếu một tờ, thêm một hóa đơn vừa bán vừa hủy.
  for (const k of ['hdCuHuy', 'hdLeCuHuy', 'pnCuHuy', 'xhCuHuy', 'xnCuHuy', 'dvCuHuy', 'hd2MonCuHuy', 'pn2MonCuHuy'])
    await chu.post(`/api/chung-tu/${ID[k]}/huy`, HUY);
  await ban('hd1', gao, 4, 50_000, { khach_id: ID.an, giam_gia: 3_333, thanh_toan: tm(50_000), kenh: 'Zalo' });
  await ban('hd2', gao, 1, 48_000, { thanh_toan: tm(48_000) });
  await ban('hd3', gao, 2, 50_000, { khach_id: ID.binh, giao: { nguoi_nhan: 'Anh Bình', sdt: '0900000001', dia_chi: 'Ngõ 1', doi_tac_id: ID.xe, phi: 15_000 } }); // biome-ignore format: gọn
  await chu.post(`/api/giao-hang/${ID.hd3}/trang-thai`, { trang_thai: 'da_giao' });
  await ban('hdHuy', gao, 9, 50_000, { khach_id: ID.an });
  await chu.post(`/api/chung-tu/${ID.hdHuy}/huy`, HUY);
  await kho('th', '/api/tra-hang', { hoa_don_id: ID.hd1, phi_tra: 500, dong: [{ dong_goc_id: await goc(ID.hd1!), so_luong: 1 }] });
  await kho('thLe', '/api/tra-hang', { hoa_don_id: ID.hd2, dong: [{ dong_goc_id: await goc(ID.hd2!), so_luong: 0.5 }] });
  // Bán 5 lúc kho chưa có, nhập bù với giá lẻ: sổ kho ghi thêm phần chênh.
  await ban('hdAm', muoi, 5, 9_000, { thanh_toan: tm(45_000) });
  await kho('pn', '/api/nhap-hang', { ncc_id: ID.ncc, da_tra: 10_000, chi_phi: 1_000, dong: dong(muoi, 7, 4_100) });
  await kho('tn', '/api/tra-nhap', { phieu_nhap_id: ID.pn, dong: [{ dong_goc_id: await goc(ID.pn!), so_luong: 1 }] });
  await kho('xh', '/api/xuat-huy', { ly_do: 'Rách', dong: dong(muoi, 0.5) });
  await kho('xn', '/api/xuat-huy', { ly_do: 'Bếp dùng', loai_xuat: 'noi_bo', dong: dong(gao, 1.5) });
  const ton = Number((await chu.get(`/api/hang-hoa/${gao.id}`)).ton);
  await kho('kk', '/api/kiem-kho', { dong: [{ don_vi_id: gao.dv, so_luong: ton - 2, ton_luc_dem: ton }] });
  await dv('dv', 9_000);
  await kho('pn2Mon', '/api/nhap-hang', { ncc_id: ID.ncc, da_tra: 0, giam_gia: 5_555, chi_phi: 900, dong: haiMon(3, 10, [29_500, 4_250]) });
  const gocNhap = (await chu.get(`/api/chung-tu/${ID.pn2Mon}`)).dong as Dong[];
  await kho('tn2Mon', '/api/tra-nhap', { phieu_nhap_id: ID.pn2Mon, dong: gocNhap.map((d, i) => ({ dong_goc_id: d.id, so_luong: i + 0.5 })) });
  await ban('hd2Mon', gao, 0, 0, { khach_id: ID.an, giam_gia: 12_345, dong: haiMon(2, 6, [50_000, 9_000]) });
  const gocBan = (await chu.get(`/api/chung-tu/${ID.hd2Mon}`)).dong as Dong[];
  await kho('th2Mon', '/api/tra-hang', {
    hoa_don_id: ID.hd2Mon,
    phi_tra: 700,
    dong: gocBan.map((d, i) => ({ dong_goc_id: d.id, so_luong: i + 0.25 })),
  });
  await chu.post(`/api/doi-tac/${ID.an}/thanh-toan`, { khoa_lap: khoa(), so_tien: 20_000, chiet_khau: 1_500 });
  await chu.post(`/api/doi-tac/${ID.ncc}/thanh-toan`, { khoa_lap: khoa(), so_tien: 5_000, chiet_khau: 700, cho_quy_am: true });
  await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien: 6_000, dien_giai: 'Tiền rác', loai_thu_chi_id: phi.id, cho_quy_am: true });
  await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 2_500, dien_giai: 'Bán giấy vụn', loai_thu_chi_id: null });
  const sua = await chu.post('/api/sua-chua', { doi_tac_id: ID.binh, ten_hang: 'Cân đồng hồ', tinh_trang: 'Lệch kim', phi: 80_000 });
  await chu.post(`/api/sua-chua/${sua.id}/trang-thai`, { trang_thai: 'xong' });
  await chu.post(`/api/sua-chua/${sua.id}/trang-thai`, { trang_thai: 'da_tra', khach_tra: 30_000 });
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});

describe.each(Object.entries(KY))('%s', (_, ky) => {
  test('kết quả kinh doanh: mỗi khoản bằng đúng tổng các phiếu, các dòng nợ của khoản đó', async () => {
    const k = await chu.get(`/api/bao-cao/tai-chinh?${ky}`);
    // Tiền vốn của từng phiếu làm tròn riêng nên cộng tay có thể lệch mỗi dòng nửa đồng; dòng tổng thì phải đúng từng đồng.
    const phieu = async (loai: string) => {
      const { dong, tong } = await lay(`phieu-ky?${ky}&loai=${loai}`);
      expect(Math.abs(tong.so_tien - congDong(dong, 'so_tien'))).toBeLessThanOrEqual(dong.length / 2);
      return tong.so_tien as number;
    };
    const no = async (o: string) => congDong((await lay(`no-ky?${ky}&${o}`)).dong, 'so_tien');
    const quy = async (o: string) => {
      const { dong, tong } = await lay(`thu-chi?${ky}&hach_toan=1&${o}`);
      const thu = congDong(dong.filter((d) => d.chieu === 'thu'), 'so_tien'); // biome-ignore format: gọn
      const chi = congDong(dong.filter((d) => d.chieu === 'chi'), 'so_tien'); // biome-ignore format: gọn
      expect([tong.thu, tong.chi]).toEqual([thu, chi]);
      return thu - chi;
    };
    const ban = await lay(`phieu-ban?${ky}&loai=HD&co_tinh=1`);
    const tra = await lay(`phieu-ban?${ky}&loai=TH&co_tinh=1`);
    const gop = (ds: Dong[]) => so(ds.reduce((a, d) => a + d.dau * d.tong, 0));
    expect({
      doanh_thu: gop(ban.dong) - gop(tra.dong),
      xuat_huy: (await phieu('XH')) + (await phieu('XN')),
      xuat_noi_bo: await phieu('XN'),
      lech_kiem_kho: await phieu('KK'),
      chenh_gia_von: await phieu('chenh'),
      mua_dich_vu: await phieu('DV'),
      phi_giao: await no('loai=phi_giao'),
      chiet_khau_cho_khach: so(-(await no('loai=chiet_khau&doi_tuong=khach'))),
      chiet_khau_duoc_huong: so(-(await no('loai=chiet_khau&doi_tuong=ncc'))),
      tien_sua: (await quy('phia=thu&loai=sua_chua')) + (await no('loai=sua_chua')),
      thu_khac: await quy('phia=thu&bo_loai=sua_chua'),
      chi_phi: so(-(await quy('phia=chi'))),
    }).toEqual(
      Object.fromEntries(
        ['doanh_thu', 'xuat_huy', 'xuat_noi_bo', 'lech_kiem_kho', 'chenh_gia_von', 'mua_dich_vu', 'phi_giao', 'chiet_khau_cho_khach', 'chiet_khau_duoc_huong', 'tien_sua', 'thu_khac', 'chi_phi'].map((o) => [o, k[o]]),
      ),
    ); // biome-ignore format: gọn
    // Phiếu sửa, phiếu mua dịch vụ không ghi thuế suất nên không có trong bảng kê thuế. Số chưa có mà trang Thuế nói ra phải đúng bằng hai khoản trên.
    const [ra, vao] = await Promise.all([chu.get(`/api/thue/bang-ke?${ky}`), chu.get(`/api/thue/mua-vao?${ky}`)]);
    expect([ra.ngoai, vao.ngoai, ra.tong.tong]).toEqual([k.tien_sua, k.mua_dich_vu, k.doanh_thu]);
  });

  test('báo cáo bán hàng: số hóa đơn, tiền bán, tiền trả của từng dòng bằng đúng các phiếu mở ra', async () => {
    const LOC: Record<string, (r: Dong) => string> = {
      ngay: (r) => `tu=${r.ten}&den=${r.ten}`,
      // Tháng đầu, tháng cuối của kỳ có thể chỉ tính một phần.
      thang: (r) => {
        const [tu, den] = [...ky.matchAll(/\d{4}-\d\d-\d\d/g)].map((x) => x[0]) as [string, string];
        const cuoi = new Date(Date.UTC(Number(r.ten.slice(0, 4)), Number(r.ten.slice(5, 7)), 0)).toISOString().slice(0, 10);
        return `tu=${[tu, `${r.ten}-01`].sort()[1]}&den=${[den, cuoi].sort()[0]}`;
      },
      nhan_vien: (r) => `${ky}&nguoi_ban=${r.id}`,
      khach: (r) => `${ky}&khach=${r.id}`,
      kenh: (r) => `${ky}&kenh=${r.ten === 'Chưa ghi kênh' ? ':trong' : r.ten}`,
    };
    let dem = 0;
    for (const [theo, loc] of Object.entries(LOC))
      for (const r of (await lay(`ban-hang?theo=${theo}&${ky}`)).dong) {
        const hd = await lay(`phieu-ban?${loc(r)}&loai=HD&co_tinh=1`);
        const th = await lay(`phieu-ban?${loc(r)}&loai=TH&co_tinh=1`);
        const gop = (ds: Dong[]) => so(ds.reduce((a, d) => a + d.dau * d.tong, 0));
        expect([theo, r.ten, hd.tong.so_phieu, gop(hd.dong), gop(th.dong)]).toEqual([theo, r.ten, r.so_hoa_don, r.tien_ban, r.tien_tra]);
        expect(hd.dong.every((d) => d.dau !== 0)).toBe(true);
        dem++;
      }
    // Theo hàng, theo nhóm thì một hóa đơn có nhiều hàng, nên so với phần của riêng hàng đó trong từng phiếu.
    for (const [theo, loc] of [['hang', (r: Dong) => `hang=${r.id}`], ['nhom', (r: Dong) => `nhom_dung=${r.id ?? 'trong'}`]] as const) // biome-ignore format: gọn
      for (const r of (await lay(`ban-hang?theo=${theo}&${ky}`)).dong) {
        const [hd, th] = [await rieng(`${ky}&${loc(r)}`, 'HD'), await rieng(`${ky}&${loc(r)}`, 'TH')];
        expect([r.ten, hd.so_phieu, hd.tien, th.tien, so(hd.sl - th.sl)]).toEqual([r.ten, r.so_hoa_don, r.tien_ban, r.tien_tra, so(r.so_luong)]);
        dem++;
      }
    // Đang lọc theo hàng mà chia theo ngày, theo khách thì cũng chỉ tính phần của hàng đó.
    for (const loc of [`nhom=${ID.nhom}`, 'q=muoi', 'loai_hang=hang'])
      for (const theo of ['ngay', 'khach'])
        for (const r of (await lay(`ban-hang?theo=${theo}&${ky}&${loc}`)).dong) {
          const cua = `${LOC[theo]!(r)}&${loc}`;
          expect([loc, r.ten, (await rieng(cua, 'HD')).tien, (await rieng(cua, 'TH')).tien]).toEqual([loc, r.ten, r.tien_ban, r.tien_tra]);
          dem++;
        }
    expect(dem).toBeGreaterThan(10);
  });

  test('từng cặp hàng và người, hàng nhập theo nhà cung cấp, hàng trong ngày: số lượng và tiền đúng bằng phần của món đó trong các phiếu mở ra', async () => {
    let dem = 0;
    for (const [theo, loc] of [['khach', (ai: string) => `khach=${ai || 'le'}`], ['nhan_vien', (ai: string) => `nguoi_ban=${ai}`]] as const) // biome-ignore format: gọn
      for (const r of (await lay(`hang-ban?theo=${theo}&${ky}`)).dong) {
        const [mon, ai] = r.id.split(':');
        const [hd, th] = [await rieng(`${ky}&hang=${mon}&${loc(ai)}`, 'HD'), await rieng(`${ky}&hang=${mon}&${loc(ai)}`, 'TH')];
        expect([r.ten, r.nguoi, hd.so_phieu, hd.tien, th.tien, so(hd.sl - th.sl)]).toEqual([r.ten, r.nguoi, r.so_hoa_don, r.tien_ban, r.tien_tra, so(r.so_luong)]); // biome-ignore format: gọn
        dem++;
      }
    for (const r of (await lay(`hang-nhap?${ky}`)).dong) {
      const [mon, ai] = r.id.split(':');
      const cua = async (loai: string) => {
        const { dong, tong } = await lay(`phieu-ky?${ky}&loai=${loai}&hang=${mon}&khach=${ai || 'le'}`);
        expect([so(tong.so_luong), so(tong.tien_rieng)]).toEqual([congDong(dong, 'so_luong'), congDong(dong, 'tien_rieng')]);
        return [congDong(dong, 'so_luong'), congDong(dong, 'tien_rieng')];
      };
      expect([r.ten, await cua('PN'), await cua('TN')]).toEqual([r.ten, [so(r.sl_nhap), r.nhap], [so(r.sl_tra), r.tra]]);
      dem++;
    }
    for (const r of (await lay(`hang-trong-ngay?${ky}`)).dong) {
      const xuat = async (loai: string) => so((await lay(`phieu-ky?${ky}&loai=${loai}&hang=${r.id}`)).tong.so_luong);
      const [hd, th] = [await rieng(`${ky}&hang=${r.id}`, 'HD'), await rieng(`${ky}&hang=${r.id}`, 'TH')];
      expect([r.ten, hd.sl, th.sl, await xuat('XH'), await xuat('XN'), hd.tien - th.tien]).toEqual([r.ten, so(r.ban), so(r.tra), so(r.huy), so(r.dung), r.doanh_thu]); // biome-ignore format: gọn
      dem++;
    }
    expect(dem).toBeGreaterThan(6);
    // Không lọc theo hàng thì không có phần riêng, và không sắp theo nó được.
    const ca = await lay(`phieu-ban?${ky}&loai=HD&sap=tien_rieng:desc`);
    expect([ca.dong[0], ca.tong].map((d) => [d!.sl_rieng, d!.tien_rieng])).toEqual([[undefined, undefined], [undefined, undefined]]); // biome-ignore format: gọn
    expect((await lay(`phieu-ky?${ky}&loai=PN`)).tong).toMatchObject({ so_luong: null, tien_rieng: null });
    const xep = (await lay(`phieu-ban?${ky}&loai=HD&hang=${ID.gao}&sap=sl_rieng:desc`)).dong.map((d) => Number(d.sl_rieng));
    expect(xep).toEqual([...xep].sort((a, b) => b - a));
  });

  test('xuất nhập tồn: từng ô của từng hàng bằng đúng các dòng thẻ kho mở ra', async () => {
    const o = async (loc: string) => {
      const { dong, tong } = await lay(`dong-kho?${ky}&${loc}`);
      expect([so(tong.so_luong), so(tong.gt_kho)]).toEqual([congDong(dong, 'so_luong'), congDong(dong, 'gt_kho')]);
      return [congDong(dong, 'so_luong'), congDong(dong, 'gt_kho')];
    };
    const am = ([a, b]: number[]) => [so(-a!), so(-b!)];
    const gon = await lay(`kho?${ky}`);
    for (const r of [...gon.dong, gon.tong]) {
      const cua = r.id ? `&hang=${r.id}` : '';
      expect([r.ten, await o(`o=vao${cua}`), am(await o(`o=ra${cua}`))]).toEqual([r.ten, [so(r.nhap), so(r.gt_nhap)], [so(r.xuat), so(r.gt_xuat)]]);
      // Không chọn phần nào thì là mọi dòng của kỳ: cuối trừ đầu.
      expect([r.ten, (await o(cua.slice(1)))[0]]).toEqual([r.ten, so(so(r.cuoi) - so(r.dau))]);
    }
    const ky2 = await lay(`kho-chi-tiet?${ky}`);
    const coSo = new Set<string>();
    for (const r of [...ky2.dong, ky2.tong])
      for (const k of [...LOAI_NHAP, ...LOAI_XUAT]) {
        const [sl, gt] = await o(`o=${k}${r.id ? `&hang=${r.id}` : ''}`);
        const dau = LOAI_XUAT.some((z) => z === k) ? -1 : 1;
        expect([r.ten, k, so(dau * sl!), so(dau * gt!)]).toEqual([r.ten, k, so(r[k]), so(r[`gt_${k}`])]);
        if (Number(r[k])) coSo.add(k);
      }
    expect(coSo.size).toBeGreaterThan(ky === KY['kỳ trước'] ? 4 : 8);
  });

  test('công nợ: nợ tăng, nợ giảm của từng người bằng đúng các dòng sổ nợ mở ra, dòng mới nhất là nợ cuối kỳ', async () => {
    let dem = 0;
    for (const loai of ['khach', 'ncc', 'giao_hang']) {
      const { dong, tong } = await lay(`cong-no?${ky}&loai=${loai}`);
      for (const r of [...dong, tong]) {
        const no = (phia: string) => lay(`no-ky?${ky}&doi_tuong=${loai}&phia=${phia}${r.id ? `&khach=${r.id}` : ''}`);
        const [tang, giam, ca] = await Promise.all([no('tang'), no('giam'), no('')]);
        expect([r.ten, congDong(tang.dong, 'so_tien'), congDong(giam.dong, 'so_tien')]).toEqual([r.ten, r.tang, r.giam ? -r.giam : 0]);
        if (r.id && ca.dong.length) expect([r.ten, ca.dong[0]!.du_cuoi]).toEqual([r.ten, r.cuoi]);
        dem += ca.dong.length;
      }
    }
    expect(dem).toBeGreaterThan(3);
  });

  test('phân tích khách: khách mới, khách cũ, từng độ tuổi, giới tính, tỉnh mở ra đúng những khách đó; lượt khách lẻ ra đúng những phiếu đó', async () => {
    const k = await chu.get(`/api/phan-tich/khach-hang?${ky}`);
    const id = (ds: Dong[]) => ds.map((d) => d.id as string).sort();
    const moCua = async (nhom: string, { so: dem, tien, ten = '' }: { so: number; tien: number; ten?: string }) => {
      const { dong, tong_so, tong }: TraVe = await chu.get(`/api/phan-tich/khach-da-mua?${ky}&co=5000&nhom=${nhom}&ten=${encodeURIComponent(ten)}`);
      expect([nhom, ten, dong.length, congDong(dong, 'mua')]).toEqual([nhom, ten, dem, tien]);
      expect([tong_so, tong]).toEqual([dem, { so: dem, lan: congDong(dong, 'lan'), mua: tien }]);
      // Danh sách chỉ có tên và số mua, không kèm số điện thoại hay ngày sinh.
      for (const d of dong) expect(Object.keys(d).sort()).toEqual(['cuoi', 'id', 'lan', 'ma', 'mua', 'ten']);
      return id(dong);
    };
    const ca = id(k.khach);
    expect([...(await moCua('moi', k.moi)), ...(await moCua('cu', k.cu))].sort()).toEqual(ca);
    for (const nhom of ['tuoi', 'gioi_tinh', 'tinh_thanh']) {
      const ra: string[] = [];
      for (const o of k[nhom]) ra.push(...(await moCua(nhom, o)));
      expect(ra.sort()).toEqual(ca);
    }
    const nhieu = k.khach.filter((d: Dong) => d.lan > 1);
    expect(await moCua('quay_lai', { so: nhieu.length, tien: congDong(nhieu, 'mua') })).toEqual(id(nhieu));
    const le = (loai: string) => lay(`phieu-ban?${ky}&loai=${loai}&khach=le&co_tinh=1&con_hieu_luc=1`);
    const [hd, th] = [(await le('HD')).dong, (await le('TH')).dong];
    expect({ so: hd.length, tien: congDong(hd, 'tong') - congDong(th, 'tong') }).toEqual(k.le);
  });
});

test('chỉ người được xem thông tin riêng của khách mới mở được danh sách theo tuổi, giới tính, tỉnh thành', async () => {
  const mo = (nhom: string) => ketoan.thu('GET', `/api/phan-tich/khach-da-mua?${KY['kỳ này']}&nhom=${nhom}&ten=${encodeURIComponent('Nữ')}`);
  expect((await mo('gioi_tinh')).body.dong.map((d: Dong) => d.ten)).toEqual(['Chị An']);
  const bot = (quyen: string) => m.db.q(`update nguoi_dung set quyen_bot = $1 where ten_dang_nhap = 'ketoan'`, [quyen]);
  await bot('{khach.sua,du_lieu.xuat}');
  const sau = await Promise.all(['tuoi', 'gioi_tinh', 'tinh_thanh', 'moi', 'cu', 'quay_lai', 'khac'].map(mo));
  await bot('{}');
  expect(sau.map((r) => r.status)).toEqual([403, 403, 403, 200, 200, 200, 400]);
});

test('danh sách mở từ một con số không kể phiếu vừa lập vừa hủy trong kỳ; mở danh sách thường thì vẫn thấy', async () => {
  const ky = KY['kỳ này'];
  const ma = (r: TraVe) => r.dong.map((d) => d.ma);
  expect(ma(await lay(`phieu-ban?${ky}&loai=HD&co_tinh=1`))).not.toContain(MA.hdHuy);
  expect(ma(await lay(`phieu-ban?${ky}&loai=HD`))).toContain(MA.hdHuy);
  // Phiếu kỳ trước hủy trong kỳ này thì nằm ở cả hai kỳ, kỳ này mang dấu trừ.
  expect((await lay(`phieu-ban?${ky}&loai=HD&co_tinh=1`)).dong.find((d) => d.ma === MA.hdCuHuy)?.dau).toBe(-1);
  expect((await lay(`phieu-ban?${KY['kỳ trước']}&loai=HD&co_tinh=1`)).dong.find((d) => d.ma === MA.hdCuHuy)?.dau).toBe(1);
  expect((await lay(`phieu-ky?${ky}&loai=DV`)).dong.map((d) => [d.ma, d.so_tien])).toEqual(expect.arrayContaining([[MA.dv, 9_000], [MA.dvCuHuy, -7_000]])); // biome-ignore format: gọn
});

test('người không được xem giá vốn thì danh sách mở ra không có cột tiền vốn, và không mở được phiếu nhập, sổ nợ nhà cung cấp', async () => {
  const quanly = await m.vao('quanly');
  await m.db.q(`update nguoi_dung set quyen_bot = '{gia_von.xem,nhap.tao}' where ten_dang_nhap = 'quanly'`);
  const ky = KY['kỳ này'];
  const kho = await lay(`dong-kho?${ky}&o=ra`, quanly);
  expect(kho.dong.length).toBeGreaterThan(0);
  expect(JSON.stringify([kho.dong, kho.tong])).not.toContain('gt_kho');
  const xh = await lay(`phieu-ky?${ky}&loai=XH`, quanly);
  expect(xh.dong[0]).toMatchObject({ ma: expect.stringMatching(/^XH/), so_luong: expect.any(String) });
  expect(xh.dong.concat(xh.tong).every((d) => d.so_tien === undefined)).toBe(true);
  // Sổ nợ nhà cung cấp có tiền của từng phiếu nhập. Không chọn của ai thì có cả nhà cung cấp trong đó.
  for (const url of [`phieu-ky?${ky}&loai=PN`, `phieu-ky?${ky}&loai=chenh`, `no-ky?${ky}&doi_tuong=ncc`, `no-ky?${ky}&phia=tang`])
    expect((await quanly.thu('GET', `/api/bao-cao/${url}`)).status, url).toBe(403);
  const duoc = ['doi_tuong=khach', 'doi_tuong=giao_hang', 'loai=chiet_khau&doi_tuong=ncc', 'loai=phi_giao', 'loai=sua_chua'];
  const viec = (await Promise.all(duoc.map((loc) => lay(`no-ky?${ky}&${loc}`, quanly)))).flatMap((r) => r.dong.map((d) => d.loai));
  expect(viec).toContain('ban_hang');
  expect(viec).not.toContain('nhap_hang');
  expect((await lay(`no-ky?${ky}&doi_tuong=ncc`, ketoan)).dong.map((d) => d.loai)).toContain('nhap_hang');
  expect((await lay(`phieu-ky?${ky}&loai=PN`, ketoan)).dong.length).toBeGreaterThan(0);
});
