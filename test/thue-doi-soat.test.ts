// Thuế, hóa đơn điều chỉnh, tự đối soát và báo lệch, đối chiếu cuối tháng, và số giả gửi lên (1.12, 2.15, 2.16, 2.17, 2.20).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat, doiSoatHangNgay } from '../server/doi-soat.ts';
import { thueTrong } from '../shared/tinh.ts';
import { dung, HUY, homNay, khoa, luiNgay, type May, type Nguoi, taoHang, tm } from './giup.ts';
import { type Bo, banMau, bo, chuanBi, GHI } from './mau-lenh.ts';

let m: May;
let b: Bo;
let chu: Nguoi;
const mo = async () => {
  m = await dung();
  b = await bo(m);
  chu = b.chu;
  await chu.put('/api/thiet-lap', { dung_thue: true });
};

describe('2.15 bảng kê thuế theo tháng, quý', () => {
  beforeAll(mo);
  afterAll(() => m.don());
  it('tổng theo thuế suất = tổng các dòng = doanh thu trên sổ, tháng cộng lại bằng quý', async () => {
    const hang = [];
    for (const thue of ['', 'KCT', '0', '5', '8', '10']) hang.push({ thue, ...(await taoHang(chu, `Thuế ${thue || 'trống'}`, { gia_ban: 33_333, ton_dau: 1000, thue })) }); // biome-ignore format: gọn
    const mong: Record<string, Record<string, number>> = { '2026-01': {}, '2026-02': {}, '2026-03': {} };
    for (const [t, thang] of Object.keys(mong).entries())
      for (const [i, h] of hang.entries()) {
        const sl = 1 + ((i + t) % 3);
        const { id } = await chu.post(
          '/api/ban-hang',
          banMau(b, { dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 33_333 }], thanh_toan: tm(sl * 33_333) }),
        );
        await luiNgay(m.db, 'update chung_tu set thoi_gian = $2 where id = $1', [id, `${thang}-15 10:00:00+07`]);
        mong[thang]![h.thue] = sl * 33_333;
      }
    // Một hóa đơn tháng 1 bị hủy trong tháng 3: tháng 1 giữ nguyên, tháng 3 trừ lại.
    const x = await chu.post(
      '/api/ban-hang',
      banMau(b, { dong: [{ don_vi_id: hang[5]!.dv, so_luong: 1, don_gia: 33_333 }], thanh_toan: tm(33_333) }),
    );
    await chu.post(`/api/chung-tu/${x.id}/huy`, HUY);
    await luiNgay(m.db, `update chung_tu set thoi_gian = '2026-01-20 10:00+07', huy_luc = '2026-03-20 10:00+07' where id = $1`, [x.id]);
    mong['2026-01']!['10']! += 33_333;
    mong['2026-03']!['10']! -= 33_333;

    const ke = (tu: string, den: string) => chu.get(`/api/thue/bang-ke?tu=${tu}&den=${den}`);
    const cong = (o: Record<string, number>) => Object.values(o).reduce((a, n) => a + n, 0);
    const quy: Record<string, number> = {};
    let thueQuy = 0;
    for (const [thang, theo] of Object.entries(mong)) {
      const r = await ke(`${thang}-01`, `${thang}-${thang.endsWith('02') ? 28 : 31}`);
      expect(Object.fromEntries(r.theo_thue_suat.map((d: { thue_suat: string; tong: number }) => [d.thue_suat, d.tong]))).toEqual(theo);
      expect(r.tong.tong).toBe(cong(theo));
      for (const k of ['tong', 'thue', 'chua_thue']) expect(r.dong.reduce((a: number, d: Record<string, number>) => a + d[k]!, 0)).toBe(r.tong[k]);
      const so = await chu.get(`/api/bao-cao/ban-hang?tu=${thang}-01&den=${thang}-${thang.endsWith('02') ? 28 : 31}`);
      expect(so.tong.doanh_thu).toBe(r.tong.tong);
      for (const [k, n] of Object.entries(theo)) quy[k] = (quy[k] ?? 0) + n;
      thueQuy += r.tong.thue;
    }
    const q = await ke('2026-01-01', '2026-03-31');
    // Hóa đơn đã hủy có hai dòng, cả hai đều mang trạng thái hủy để màn hình không cho ghi số hóa đơn điện tử.
    expect(q.dong.filter((d: { id: string }) => d.id === x.id).map((d: { la_huy: boolean | null; trang_thai: string }) => [!!d.la_huy, d.trang_thai])).toEqual([[false, 'huy'], [true, 'huy']]); // biome-ignore format: gọn
    expect(Object.fromEntries(q.theo_thue_suat.map((d: { thue_suat: string; tong: number }) => [d.thue_suat, d.tong]))).toEqual(quy);
    expect(q.tong.thue).toBe(thueQuy);
    // Tính tay: mỗi hóa đơn một dòng, thuế làm tròn ở từng dòng.
    const tay = Object.entries(mong).reduce((a, [thang, o]) => a + Object.entries(o).reduce((s, [k, n]) => s + (k === '10' && thang === '2026-01' ? thueTrong(n - 33_333, k) + thueTrong(33_333, k) : k === '10' && thang === '2026-03' ? thueTrong(n + 33_333, k) - thueTrong(33_333, k) : thueTrong(n, k)), 0), 0); // biome-ignore format: gọn
    expect(q.tong.thue).toBe(tay);
  });
});

describe('2.16 hóa đơn đã phát hành rồi trả hàng hoặc hủy', () => {
  beforeAll(mo);
  afterAll(() => m.don());
  it('vào danh sách phải điều chỉnh kèm số hóa đơn gốc; hóa đơn chưa phát hành thì không', async () => {
    const lap = async (so?: string) => {
      const h = await chu.post('/api/ban-hang', banMau(b, { dong: [{ don_vi_id: b.n.hang.dv, so_luong: 2, don_gia: 1000 }], thanh_toan: tm(2000) }));
      if (so) await chu.put(`/api/thue/hoa-don/${h.id}`, { ky_hieu: '1C26TAA', so, ngay: homNay() });
      return { ...h, goc: (await chu.get(`/api/chung-tu/${h.id}`)).dong[0].id };
    };
    const [traLai, huy, khong] = [await lap('00000101'), await lap('00000102'), await lap()];
    const tra = (h: { id: string; goc: string }) => chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: h.id, dong: [{ dong_goc_id: h.goc, so_luong: 1 }] }); // biome-ignore format: gọn
    const th = await tra(traLai);
    await tra(khong);
    await chu.post(`/api/chung-tu/${huy.id}/huy`, HUY);
    const ds = await chu.get(`/api/thue/dieu-chinh?tu=${homNay()}&den=${homNay()}`);
    expect(ds.map((d: Record<string, unknown>) => [d.ma, d.ma_goc, d.ky_hieu_goc, d.so_goc, d.so]).sort()).toEqual(
      [[th.ma, traLai.ma, '1C26TAA', '00000101', null], [huy.ma, huy.ma, '1C26TAA', '00000102', null]].sort(), // biome-ignore format: gọn
    );
    // Lập xong hóa đơn điều chỉnh thì ghi số vào phiếu trả, danh sách hiện số mới.
    await chu.put(`/api/thue/hoa-don/${th.id}`, { ky_hieu: '1C26TAA', so: '00000103', ngay: homNay() });
    expect((await chu.get('/api/thue/dieu-chinh')).find((d: { id: string }) => d.id === th.id).so).toBe('00000103');
  });
});

describe('2.17 tự đối soát hằng ngày, lệch thì báo chủ', () => {
  beforeAll(async () => {
    await mo();
    await chu.post('/api/ban-hang', banMau(b, { khach_id: b.n.khach, thanh_toan: tm(300) }));
    await chu.post(`/api/doi-tac/${b.n.khach}/thanh-toan`, { khoa_lap: khoa(), so_tien: 100 });
    await chu.post('/api/dat-hang', {
      khoa_lap: khoa(),
      doi_tac_id: b.n.khach,
      dong: [{ don_vi_id: b.n.hang.dv, so_luong: 1, don_gia: 1000 }],
      coc: 200,
    });
    for (const d of ['POST /api/dich-vu', 'POST /api/so-quy/chuyen', 'POST /api/voucher/phat-hanh', 'POST /api/ca/:id/ghi-lech']) {
      const l = await chuanBi(b, d);
      await chu.post(l.url, l.body);
    }
    for (const [theo_doi, so_lo] of [
      ['lo', 'LO1'],
      ['serial', 'SK1'],
    ]) {
      const h = await taoHang(chu, `Theo ${theo_doi}`, { theo_doi });
      await chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ncc_id: b.n.ncc, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 100, lo: [{ so_lo, so_luong: 1 }] }] }); // biome-ignore format: gọn
    }
  });
  // Khách lấy máy sửa khi mới trả một phần tiền: một phần nằm ở phiếu thu, phần còn lại ở sổ nợ.
  beforeAll(async () => {
    const { id } = await chu.post('/api/sua-chua', { doi_tac_id: b.n.khach, ten_hang: 'Máy khoan', tinh_trang: 'Không quay', phi: 500 });
    await chu.post(`/api/sua-chua/${id}/trang-thai`, { trang_thai: 'xong' });
    await chu.post(`/api/sua-chua/${id}/trang-thai`, { trang_thai: 'da_tra', khach_tra: 200 });
  });
  // Một người vừa là khách vừa là nhà cung cấp, đã cấn trừ nợ hai bên.
  beforeAll(async () => {
    await chu.post(`/api/doi-tac/${b.n.khach}/cung-la`, { ncc_id: b.n.ncc });
    await chu.post(`/api/doi-tac/${b.n.khach}/can-tru`, { so_tien: 50 });
  });
  afterAll(() => m.don());
  const canh = async () =>
    (await m.db.q(`select mo_ta from su_kien where loai in ('doi_soat_lech', 'nhat_ky_sai') order by thoi_gian`)).map((r) => r.mo_ta as string);
  /** Làm hỏng từng thứ, như khi có người sửa thẳng trong cơ sở dữ liệu. Hỏng xong sửa lại. */
  const HONG: Record<string, [string, string]> = {
    ton: ['update ton_kho set so_luong = so_luong + 1', 'update ton_kho set so_luong = so_luong - 1'],
    gia_tri_ton: ['update ton_kho set gia_tri = gia_tri + 1', 'update ton_kho set gia_tri = gia_tri - 1'],
    lo: ['update ton_lo set so_luong = so_luong + 1', 'update ton_lo set so_luong = so_luong - 1'],
    serial: [`update ton_kho k set so_luong = so_luong + 1 from hang_hoa h where h.id = k.hang_hoa_id and h.theo_doi = 'serial'`, `update ton_kho k set so_luong = so_luong - 1 from hang_hoa h where h.id = k.hang_hoa_id and h.theo_doi = 'serial'`],
    no_khach: [`update doi_tac set no = no + 1 where loai = 'khach'`, `update doi_tac set no = no - 1 where loai = 'khach'`],
    no_ncc: [`update doi_tac set no = no + 1 where loai = 'ncc'`, `update doi_tac set no = no - 1 where loai = 'ncc'`],
    no_giao_hang: [`update doi_tac set no = no + 1 where loai = 'giao_hang'`, `update doi_tac set no = no - 1 where loai = 'giao_hang'`],
    quy_chung_tu: [`update phieu_quy set so_tien = so_tien + 1 where loai = 'ban_hang'`, `update phieu_quy set so_tien = so_tien - 1 where loai = 'ban_hang'`],
    quy_no: [`update phieu_quy set so_tien = so_tien + 1 where loai = 'thu_no'`, `update phieu_quy set so_tien = so_tien - 1 where loai = 'thu_no'`],
    can_tru: [`update so_no s set so_tien = s.so_tien + 1 from doi_tac d where d.id = s.doi_tac_id and d.loai = 'ncc' and s.loai = 'can_tru'`, `update so_no s set so_tien = s.so_tien - 1 from doi_tac d where d.id = s.doi_tac_id and d.loai = 'ncc' and s.loai = 'can_tru'`],
    coc: [`update chung_tu set coc_con = coc_con + 1 where loai = 'DH'`, `update chung_tu set coc_con = coc_con - 1 where loai = 'DH'`],
    no_dich_vu: [`update chung_tu set tong = tong + 1 where loai = 'DV'`, `update chung_tu set tong = tong - 1 where loai = 'DV'`],
    chuyen_quy: [`update phieu_quy set so_tien = so_tien + 1 where loai = 'chuyen_quy' and chieu = 'thu'`, `update phieu_quy set so_tien = so_tien - 1 where loai = 'chuyen_quy' and chieu = 'thu'`],
    ban_voucher: [`update phieu_quy set so_tien = so_tien + 1 where loai = 'ban_voucher'`, `update phieu_quy set so_tien = so_tien - 1 where loai = 'ban_voucher'`],
    lech_ca: [`update phieu_quy set so_tien = so_tien + 1 where loai = 'lech_ca'`, `update phieu_quy set so_tien = so_tien - 1 where loai = 'lech_ca'`],
    diem: [`update doi_tac set diem = diem + 1 where loai = 'khach'`, `update doi_tac set diem = diem - 1 where loai = 'khach'`],
    sl_da_tra: [`update chung_tu_dong d set so_da_tra = d.so_da_tra + 0.001 from chung_tu c where c.id = d.chung_tu_id and c.loai = 'HD'`, `update chung_tu_dong d set so_da_tra = d.so_da_tra - 0.001 from chung_tu c where c.id = d.chung_tu_id and c.loai = 'HD'`],
    tien_da_tra: [`update chung_tu_dong d set tien_da_tra = d.tien_da_tra + 1 from chung_tu c where c.id = d.chung_tu_id and c.loai = 'PN'`, `update chung_tu_dong d set tien_da_tra = d.tien_da_tra - 1 from chung_tu c where c.id = d.chung_tu_id and c.loai = 'PN'`],
    dong: [`update chung_tu set tong = tong + 1 where loai = 'HD'`, `update chung_tu set tong = tong - 1 where loai = 'HD'`],
    tien_sua: [`update sua_chua set phi = phi + 1 where trang_thai = 'da_tra'`, `update sua_chua set phi = phi - 1 where trang_thai = 'da_tra'`],
  }; // biome-ignore format: gọn
  it('mọi mục đối soát đều có cách làm hỏng ở đây', async () => {
    expect((await doiSoat(m.db)).map((x) => x.ma).sort()).toEqual(Object.keys(HONG).sort());
  });
  it('sổ đang đúng thì không báo gì', async () => {
    const truoc = await canh();
    expect(await doiSoatHangNgay(m.db)).toEqual({ lech: 0, nhat_ky_sai: null });
    expect(await canh()).toEqual(truoc);
  });
  it.each(Object.entries(HONG))('hỏng %s: đúng mục đó báo lệch, chủ thấy cảnh báo trong app', async (ma, [pha, sua]) => {
    const truoc = (await canh()).length;
    await luiNgay(m.db, pha, []);
    const muc = await doiSoat(m.db);
    expect(muc.find((x) => x.ma === ma)!.lech.length).toBeGreaterThan(0);
    // Xem riêng từng chi nhánh: cộng lại đúng bằng cả cửa hàng, từng con số lẫn từng chỗ lệch.
    const cn = (await m.db.q<{ id: string }>('select id from chi_nhanh')).map((r) => r.id);
    const tung = await Promise.all(cn.map((id) => doiSoat(m.db, id)));
    const cong = (o: 'so_sach' | 'chung_tu', i: number) => tung.reduce((a, r) => a + r[i]![o], 0);
    muc.forEach((x, i) => {
      expect([x.ma, cong('so_sach', i), cong('chung_tu', i)]).toEqual([x.ma, expect.closeTo(x.so_sach, 3), expect.closeTo(x.chung_tu, 3)]);
      const chuoi = (ds: object[]) => ds.map((d) => JSON.stringify(d)).sort();
      expect([x.ma, chuoi(tung.flatMap((r) => r[i]!.lech))]).toEqual([x.ma, chuoi(x.lech)]);
    });
    expect((await doiSoatHangNgay(m.db)).lech).toBeGreaterThan(0);
    const moi = (await canh()).slice(truoc);
    expect(moi.join('\n')).toContain(muc.find((x) => x.ma === ma)!.ten);
    expect(JSON.stringify(await chu.get('/api/an-ninh'))).toContain(muc.find((x) => x.ma === ma)!.ten);
    await luiNgay(m.db, sua, []);
    expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
  });
  it('két lệch lúc kết ca: hiện trong đối soát kèm số lệch và lý do', async () => {
    await chu.post('/api/ca', { tien_dau_ca: 100_000 });
    const ca = await chu.thu('POST', '/api/ca/ket', { tien_dem: 99_000 });
    expect(ca.status).toBe(409); // lệch mà không ghi lý do thì không cho kết
    await chu.post('/api/ca/ket', { tien_dem: 99_000, ly_do: 'Thối nhầm' });
    const r = await chu.get(`/api/doi-soat?tu=${homNay()}&den=${homNay()}`);
    // Ca kết trước còn lại từ đầu bài đã ghi phiếu trên sổ quỹ, ca vừa kết thì chưa.
    const chung = { lech: -1000, ly_do: 'Thối nhầm', nguoi: 'chu' };
    expect(r.ca).toEqual([
      expect.objectContaining({ ...chung, phieu_lech: null }),
      expect.objectContaining({ ...chung, phieu_lech: expect.objectContaining({ ma: expect.any(String) }) }),
    ]);
  });
  it('2.20 đối chiếu cuối tháng: giá trị tồn, nợ, quỹ bằng đúng số cộng tay từ sổ', async () => {
    const r = await chu.get(`/api/doi-soat?tu=${homNay()}&den=${homNay()}`);
    const muc = Object.fromEntries(r.muc.map((x: { ma: string }) => [x.ma, x]));
    const mot = async (sql: string) => Number((await m.db.q(sql, [b.cn]))[0]!.n);
    expect(muc.gia_tri_ton.so_sach).toBe(await mot('select sum(gia_tri + dieu_chinh) as n from the_kho where chi_nhanh_id = $1'));
    for (const loai of ['khach', 'ncc', 'giao_hang'])
      expect(muc[`no_${loai}`].so_sach).toBe(await mot(`select coalesce(sum(s.so_tien), 0) as n from so_no s join doi_tac d on d.id = s.doi_tac_id where d.chi_nhanh_id = $1 and d.loai = '${loai}'`)); // biome-ignore format: gọn
    const quy = await chu.get('/api/so-quy');
    expect(r.quy.reduce((a: number, q: { ton: number }) => a + q.ton, 0)).toBe(quy.tong.ton);
    expect(r.muc.flatMap((x: { lech: unknown[] }) => x.lech)).toEqual([]);
  });
});

describe('1.12 số giả gửi lên không bao giờ được dùng', () => {
  beforeAll(mo);
  afterAll(() => m.don());
  const LOAI = Object.keys(GHI).filter((d) =>
    /^POST \/api\/(ban-hang|tra-hang|doi-hang|san-xuat|nhap-hang|tra-nhap|kiem-kho|xuat-huy|chuyen-hang|dat-hang|dat-nhap|dich-vu)$/.test(d),
  );
  // Mọi tên cột tiền của chứng từ và của dòng: gửi kèm số 1 đồng xem máy chủ có lỡ tin không.
  const gia = async () => {
    const cot = async (t: string) => Object.fromEntries((await m.db.q(`select column_name as c from information_schema.columns where table_name = $1 and data_type in ('bigint', 'numeric')`, [t])).map((r) => [r.c, 1])); // biome-ignore format: gọn
    return { ct: await cot('chung_tu'), dong: await cot('chung_tu_dong') };
  };
  it('đủ mọi loại chứng từ có trong cơ sở dữ liệu', async () => {
    const loai = new Set<string>();
    for (const d of LOAI) {
      const l = await chuanBi(b, d);
      const r = await chu.post(l.url, l.body);
      for (const id of [r.id, r.ban?.id, r.tra?.id].filter(Boolean)) loai.add((await chu.get(`/api/chung-tu/${id}`)).loai);
    }
    expect([...loai].sort()).toEqual(['CH', 'DH', 'DN', 'DV', 'HD', 'KK', 'PN', 'SX', 'TH', 'TN', 'XH']);
  });
  it.each(LOAI)('%s: gửi kèm tổng, thành tiền, giá vốn, thuế giả thì kết quả y như không gửi', async (d) => {
    const g = await gia();
    const xem = async (id: string) => {
      const c = await chu.get(`/api/chung-tu/${id}`);
      return { ...Object.fromEntries(Object.keys(g.ct).map((k) => [k, c[k]])), dong: c.dong.map((x: Record<string, unknown>) => Object.fromEntries([d.endsWith('kiem-kho') ? 'don_gia' : 'so_luong', 'don_gia', 'giam_gia', 'thanh_tien', 'giam_phan_bo', 'tien_thue'].map((k) => [k, x[k]]))) }; // biome-ignore format: gọn
    };
    const that = await chuanBi(b, d);
    const x = await chu.post(that.url, that.body);
    const lua = await chuanBi(b, d);
    type O = Record<string, unknown>;
    // Chỉ chèn những ô mà lệnh không có: ô có thật (giảm giá, đơn giá, số tiền trả nhà cung cấp, số cần thanh toán của phiếu dịch vụ, thu khác hoàn lại) là thứ người dùng gõ, có quyền riêng.
    const doc = (x: O): O => ({ ...g.ct, ...x, ...(Array.isArray(x.dong) ? { dong: (x.dong as O[]).map((y) => ({ ...g.dong, ...y, don_gia: y.don_gia ?? undefined, giam_gia: y.giam_gia ?? undefined, ton_luc_dem: y.ton_luc_dem ?? undefined })) } : {}), giam_gia: x.giam_gia ?? undefined, tru_no: 1, tong: 1, diem_dung: undefined, thu_khac_hoan: undefined, ...(d.endsWith('nhap-hang') ? { da_tra: 0, chi_phi_khac: 0 } : {}), ...(d.endsWith('dich-vu') ? { tong: x.tong } : {}) }); // biome-ignore format: gọn
    const than = (d.endsWith('doi-hang') ? { ...(lua.body as O), tra: doc((lua.body as { tra: O }).tra), ban: doc((lua.body as { ban: O }).ban), tong: 1 } : doc(lua.body as O)) as O; // biome-ignore format: gọn
    const y = await chu.post(lua.url, than);
    const id = (r: O) => [r.id, (r.ban as O)?.id, (r.tra as O)?.id].filter(Boolean) as string[];
    expect(id(x).length).toBeGreaterThan(0);
    const [a, c] = [await Promise.all(id(x).map(xem)), await Promise.all(id(y).map(xem))];
    expect(c).toEqual(a);
  });
  it('thu ngân sửa giá thấp hơn, giảm giá, chiết khấu quá quyền đều bị chặn', async () => {
    const thuNgan = await m.vao('thungan');
    const ban = (o: object) => thuNgan.thu('POST', '/api/ban-hang', banMau(b, o));
    const dong = (o: object) => [{ don_vi_id: b.n.hang.dv, so_luong: 1, don_gia: 1000, ...o }];
    for (const o of [{ dong: dong({ don_gia: 1 }), thanh_toan: tm(1) }, { dong: dong({ giam_gia: 999 }), thanh_toan: tm(1) }, { giam_gia: 999, thanh_toan: tm(1) }]) // biome-ignore format: gọn
      expect((await ban(o)).status).toBe(403);
    // Khai trả đủ nhưng tiền ít hơn: khách lẻ không được nợ.
    expect((await ban({ thanh_toan: tm(999) })).status).toBe(409);
    expect((await ban({})).status).toBe(200);
  });
});
