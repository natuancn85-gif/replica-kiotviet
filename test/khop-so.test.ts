// Số khớp từng đồng ở mọi nơi (2.2, 2.23, 2.12), hủy là về không (2.24), ranh giới ngày (2.25, 3.6), khóa sổ chặn mọi lệnh ghi (2.14).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CONG_KHAI } from '../server/chan.ts';
import { doiSoat } from '../server/doi-soat.ts';
import { thueTrong } from '../shared/tinh.ts';
import { mauIn } from '../web/src/in.ts';
import { dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm } from './giup.ts';
import { type Bo, banMau, bo, chuanBi, dvMau, GHI, loaiChi, moiDuong, nhapMau, XEM } from './mau-lenh.ts';

// Tệp in của giao diện đọc chi nhánh đang chọn từ bộ nhớ trình duyệt.
vi.hoisted(() => {
  globalThis.localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } as never;
});

const KHO_IN = ['K58', 'K80', 'A5', 'A4'] as const;
let m: May;
let chu: Nguoi;
const moLai = async () => {
  m = await dung();
  chu = await m.vao('chu');
};

describe('2.23 một hóa đơn, mọi nơi cùng một số', () => {
  beforeAll(moLai);
  afterAll(async () => (await kiemSo(m.db), await m.don()));
  const SO_HD = 40;
  const so = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
  /** Đọc lại con số trên tờ giấy in ra, như người cầm tờ giấy. */
  const tren = (html: string, nhan: string) => {
    const r = new RegExp(`<td>${nhan}</td><td class="p">(-?[\\d.]+)</td>`).exec(html);
    return r ? so(r[1]!) : null;
  };

  it(`${SO_HD} hóa đơn ngẫu nhiên, có thuế, giảm giá, nhiều cách trả, trả hàng một phần`, async () => {
    const r = (n: number) => Math.floor(Math.random() * n);
    await chu.put('/api/thiet-lap', { dung_thue: true });
    const tl = (await chu.get('/api/toi')).thiet_lap;
    const hang: { id: string; dv: string; gia: number; thue: string }[] = [];
    for (const [i, thue] of ['', 'KCT', '0', '5', '8', '10', '10'].entries()) {
      const gia = 1000 + r(300_000);
      const h = await taoHang(chu, `Khớp ${i}`, { gia_ban: gia, ton_dau: 100_000, gia_von_dau: 500 + r(500), thue });
      hang.push({ id: h.id, dv: h.dv, gia, thue });
    }
    const khach = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Khớp số' })).id as string;
    const cong = { ban: 0, tra: 0, thue: 0, thu: 0, no: 0, soHd: 0 };
    const ky = `tu=${homNay()}&den=${homNay()}`;
    const soat = async (noi: string) => {
      const [cn, tq, kd, bh, tc, thue, quy, dt, ds, dsTra] = await Promise.all([
        chu.get(`/api/bao-cao/cuoi-ngay?${ky}`),
        chu.get(`/api/bao-cao/tong-quan?${ky}`),
        chu.get(`/api/phan-tich/kinh-doanh?${ky}`),
        chu.get(`/api/bao-cao/ban-hang?${ky}&theo=hang`),
        chu.get(`/api/bao-cao/tai-chinh?${ky}`),
        chu.get(`/api/thue/bang-ke?${ky}`),
        chu.get(`/api/so-quy?${ky}`),
        chu.get('/api/doi-tac?loai=khach'),
        chu.get(`/api/chung-tu?loai=HD&${ky}`),
        chu.get(`/api/chung-tu?loai=TH&${ky}`),
      ]);
      const dtThuan = cong.ban - cong.tra;
      expect([cn.ban.doanh_thu, tq.nay.doanh_thu, kd.nay.doanh_thu, tc.doanh_thu, thue.tong.tong], noi).toEqual(Array(5).fill(dtThuan));
      expect([cn.ban.tien_ban, tq.nay.tien_ban, tc.tien_ban, ds.tong.tong], noi).toEqual(Array(4).fill(cong.ban));
      expect([cn.ban.tien_tra, tq.nay.tien_tra, kd.nay.tien_tra, tc.tien_tra, dsTra.tong.tong], noi).toEqual(Array(5).fill(cong.tra));
      expect([thue.tong.thue, thue.tong.chua_thue], noi).toEqual([cong.thue, dtThuan - cong.thue]);
      expect(
        thue.theo_thue_suat.reduce((a: number, x: { thue: number }) => a + x.thue, 0),
        noi,
      ).toBe(cong.thue);
      expect([quy.tong.thu - quy.tong.chi, cn.quy.reduce((a: number, q: { thu: number; chi: number }) => a + q.thu - q.chi, 0)], noi).toEqual([cong.thu, cong.thu]); // biome-ignore format: gọn
      expect(dt.dong[0].no, noi).toBe(cong.no);
      expect(cn.ban.so_hoa_don, noi).toBe(cong.soHd);
      // Cộng từng dòng của báo cáo theo hàng, thêm phần thu khác không gắn với hàng nào.
      expect(
        bh.dong.reduce((a: number, d: { doanh_thu: number }) => a + d.doanh_thu, 0),
        noi,
      ).toBe(bh.tong.doanh_thu);
    };

    for (let i = 0; i < SO_HD; i++) {
      const ds = Array.from({ length: 1 + r(6) }, () => hang[r(hang.length)]!);
      const dong = ds.map((h) => {
        const so_luong = [1, 2, 3, 0.5, 1.255, 0.333, 12][r(7)]!;
        // Món rẻ mua lẻ có thể chỉ vài trăm đồng; giảm quá số đó thì app từ chối, đúng luật.
        const thanhTien = Math.round((Math.round(so_luong * 1000) * h.gia) / 1000);
        return { don_vi_id: h.dv, so_luong, don_gia: h.gia, giam_gia: r(3) ? 0 : r(Math.min(500, thanhTien + 1)) };
      });
      const tienHang = dong.reduce((a, d) => a + Math.round((Math.round(d.so_luong * 1000) * d.don_gia) / 1000) - d.giam_gia, 0);
      const giam = r(2) ? r(Math.min(tienHang, 20_000)) : 0;
      const tong = tienHang - giam;
      const ck = r(tong + 1);
      const the = r(tong - ck + 1);
      const mat = r(3) ? tong - ck - the : r(tong - ck - the + 1);
      const { id } = await chu.post('/api/ban-hang', {
        khoa_lap: khoa(),
        khach_id: khach,
        dong,
        giam_gia: giam,
        thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: ck }, { phuong_thuc: 'the', so_tien: the }, { phuong_thuc: 'tien_mat', so_tien: mat }].filter((x) => x.so_tien), // biome-ignore format: gọn
      });
      const ct = await chu.get(`/api/chung-tu/${id}`);
      expect(ct.tong).toBe(tong);
      expect(ct.dong.reduce((a: number, d: Record<string, number>) => a + d.thanh_tien! - d.giam_phan_bo!, 0)).toBe(tong);
      const thue = ct.dong.reduce((a: number, d: Record<string, never>, j: number) => a + thueTrong(d.thanh_tien - d.giam_phan_bo, ds[j]!.thue), 0);
      expect(ct.tien_thue).toBe(thue);
      const mot = (await chu.get(`/api/chung-tu?loai=HD&q=${ct.ma}`)).dong;
      expect(mot).toHaveLength(1);
      expect([mot[0].tong, mot[0].da_tra, mot[0].tien_thue]).toEqual([tong, ck + the + mat, thue]);
      for (const kho of KHO_IN) {
        const html = mauIn(ct, tl, { mau: { kho, co_chu: 12, tieu_de: '', dau: '', cuoi: '', hien: ['don_gia', 'giam_gia'] } as never });
        expect([tren(html, 'Khách phải trả'), tren(html, 'Tiền hàng'), tren(html, 'Trong đó thuế GTGT') ?? 0], `${ct.ma} khổ ${kho}`).toEqual([tong, tienHang, thue]); // biome-ignore format: gọn
        expect(Math.abs(tren(html, 'Giảm giá') ?? 0)).toBe(giam);
        expect(tren(html, 'Còn nợ') ?? 0).toBe(tong - ck - the - mat);
      }
      cong.ban += tong;
      cong.thue += thue;
      cong.thu += ck + the + mat;
      cong.no += tong - ck - the - mat;
      cong.soHd++;
      await soat(`${ct.ma}, sau khi bán`);

      if (r(2)) {
        const d = ct.dong[r(ct.dong.length)];
        const t = await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: id, dong: [{ dong_goc_id: d.id, so_luong: Math.max(0.001, Math.round(Number(d.so_luong) * Math.random() * 1000) / 1000) }] }); // biome-ignore format: gọn
        const th = await chu.get(`/api/chung-tu/${t.id}`);
        expect(th.tong).toBeLessThanOrEqual(d.thanh_tien - d.giam_phan_bo);
        for (const kho of KHO_IN) expect(tren(mauIn(th, { ...tl, kho_in: kho }), 'Tổng cộng')).toBe(th.tong);
        expect(th.da_tra + th.tru_no).toBe(th.tong);
        cong.tra += th.tong;
        cong.thue -= th.tien_thue;
        cong.thu -= th.da_tra;
        cong.no -= th.tru_no;
        await soat(`${th.ma}, sau khi trả hàng`);
      }
    }
    expect(cong.tra).toBeGreaterThan(0);
  });
});

describe('2.24 lập rồi hủy thì mọi số về như trước', () => {
  let b: Bo;
  beforeAll(async () => {
    m = await dung();
    b = await bo(m);
    chu = b.chu;
    await chu.put('/api/thiet-lap', { dung_thue: true, diem_muc: 100, diem_gia: 10 });
  });
  afterAll(async () => (await kiemSo(m.db), await m.don()));

  /** Mọi số dư của cửa hàng. Giá trị kho so tới 1/10.000 đồng. */
  const anh = async () => ({
    ton: await m.db.q('select chi_nhanh_id, hang_hoa_id, so_luong, gia_tri from ton_kho where so_luong <> 0 or gia_tri <> 0 order by 1, 2'),
    lo: await m.db.q('select chi_nhanh_id, lo_id, so_luong from ton_lo where so_luong <> 0 order by 1, 2'),
    no: await m.db.q('select id, no, diem from doi_tac where no <> 0 or diem <> 0 order by 1'),
    coc: await m.db.q('select id, coc_con from chung_tu where coc_con <> 0 order by 1'),
    voucher: await m.db.q('select id from voucher where chung_tu_id is not null order by 1'),
    don: await m.db.q('select id, so_da_tra, tien_da_tra from chung_tu_dong where so_da_tra <> 0 order by 1'),
    quy: await m.db.q(
      `select tai_khoan_id, chi_nhanh_id, sum(case chieu when 'thu' then so_tien else -so_tien end)::bigint as so from phieu_quy group by 1, 2 having sum(case chieu when 'thu' then so_tien else -so_tien end) <> 0 order by 1, 2`,
    ),
  });
  const huy = (id: string) => chu.post(`/api/chung-tu/${id}/huy`, HUY);
  type Viec = () => Promise<string>;
  /** Trả về id chứng từ vừa lập, để hủy. Phần chuẩn bị chạy trước khi chụp số dư. */
  const lap =
    (d: string, sua: object = {}) =>
    async (): Promise<Viec> => {
      const l = await chuanBi(b, d);
      return async () => (await chu.post(l.url, { ...(l.body as object), ...sua })).id;
    };
  const LOAI: Record<string, Record<string, () => Promise<Viec>>> = {
    HD: {
      'tiền mặt': lap('POST /api/ban-hang'),
      'ghi nợ, có điểm, giảm giá': async () => async () =>
        (await chu.post('/api/ban-hang', banMau(b, { khach_id: b.n.khach, giam_gia: 77, dong: [{ don_vi_id: b.n.hang.dv, so_luong: 3.333, don_gia: 1000 }], thanh_toan: tm(500) }))).id, // biome-ignore format: gọn
      'giao từ đơn đặt có cọc': async () => {
        const d = await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: b.n.khach, dong: [{ don_vi_id: b.n.hang.dv, so_luong: 2, don_gia: 1000 }], coc: 700 }); // biome-ignore format: gọn
        const g = (await chu.get(`/api/chung-tu/${d.id}`)).dong[0].id;
        return async () => (await chu.post('/api/ban-hang', banMau(b, { khach_id: b.n.khach, don_dat_id: d.id, dong: [{ don_vi_id: b.n.hang.dv, so_luong: 1, don_gia: 1000, dong_dat_id: g }], thanh_toan: tm(300) }))).id; // biome-ignore format: gọn
      },
    },
    TH: {
      'hoàn tiền mặt': lap('POST /api/tra-hang'),
      'cấn vào nợ': async () => {
        const h = await chu.post('/api/ban-hang', banMau(b, { khach_id: b.n.khach, thanh_toan: [] }));
        const g = (await chu.get(`/api/chung-tu/${h.id}`)).dong[0].id;
        return async () => (await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: h.id, phi_tra: 50, dong: [{ dong_goc_id: g, so_luong: 0.5 }] })).id; // biome-ignore format: gọn
      },
    },
    PN: {
      'ghi nợ': lap('POST /api/nhap-hang'),
      'trả ngay, có chi phí, giá khác giá vốn': async () => async () =>
        (await chu.post('/api/nhap-hang', nhapMau(b, { chi_phi: 333, chi_phi_khac: 111, giam_gia: 100, da_tra: 400, dong: [{ don_vi_id: b.n.hang.dv, so_luong: 7, don_gia: 977 }] }))).id, // biome-ignore format: gọn
    },
    TN: { 'cấn nợ': lap('POST /api/tra-nhap') },
    KK: { 'thừa hàng': lap('POST /api/kiem-kho') },
    XH: { 'hỏng vỡ': lap('POST /api/xuat-huy') },
    CH: { 'đang trên đường': lap('POST /api/chuyen-hang') },
    DH: { 'có cọc': lap('POST /api/dat-hang') },
    DN: { 'chưa nhận': lap('POST /api/dat-nhap') },
    SX: { 'một mẻ': lap('POST /api/san-xuat') },
    DV: { 'trả một phần': lap('POST /api/dich-vu'), 'trả đủ cho người ngoài': lap('POST /api/dich-vu', { doi_tuong: 'khac', nguoi_id: null, nguoi: 'Thợ điện', da_tra: 5000 }) }, // biome-ignore format: gọn
  };
  /** Phiếu quỹ theo loại. Hủy ở màn sổ quỹ, trừ các loại sống theo chứng từ. */
  const suaNo = async (loai: 'khach' | 'ncc') => {
    if (loai === 'khach') await chu.post('/api/ban-hang', banMau(b, { khach_id: b.n.khach, thanh_toan: [] }));
    else await chu.post('/api/nhap-hang', nhapMau(b));
    return async () => (await chu.post(`/api/doi-tac/${b.n[loai]}/thanh-toan`, { khoa_lap: khoa(), so_tien: 400, cho_quy_am: true })).id as string;
  };
  const theoLenh = (d: string) => async (): Promise<Viec> => {
    const l = await chuanBi(b, d);
    return async () => (await chu.post(l.url, l.body)).id;
  };
  const PHIEU: Record<string, (() => Promise<Viec>) | string> = {
    khac: theoLenh('POST /api/so-quy'),
    thu_no: () => suaNo('khach'),
    tra_no: () => suaNo('ncc'),
    tam_ung: theoLenh('POST /api/nhan-vien/:id/tam-ung'),
    luong: theoLenh('POST /api/nhan-vien/:id/tra-luong'),
    chuyen_quy: theoLenh('POST /api/so-quy/chuyen'),
    lech_ca: theoLenh('POST /api/ca/:id/ghi-lech'),
    ban_hang: 'sinh theo hóa đơn, hủy cùng hóa đơn (đã thử ở HD)',
    tra_hang: 'sinh theo phiếu trả, hủy cùng phiếu trả (đã thử ở TH)',
    nhap_hang: 'sinh theo phiếu nhập (đã thử ở PN)',
    tra_nhap: 'sinh theo phiếu trả nhập (đã thử ở TN)',
    chi_phi_nhap: 'sinh theo phiếu nhập (đã thử ở PN)',
    mua_dich_vu: 'sinh theo phiếu mua dịch vụ (đã thử ở DV)',
    ban_voucher: 'sinh theo lần bán voucher, hủy cùng voucher (thử ở truong-km.test.ts)',
    dat_coc: 'sinh theo đơn đặt (đã thử ở DH và HD giao từ đơn)',
    sua_chua: 'hủy bằng cách đổi trạng thái phiếu sửa chữa, thử riêng bên dưới',
  };
  const loaiTrongCsdl = async (bang: string) => {
    const [r] = await m.db.q(
      `select pg_get_constraintdef(c.oid) as d from pg_constraint c where c.conrelid = $1::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) ~ '\\(loai = ANY'`,
      [bang],
    );
    return [...(r!.d as string).matchAll(/'([A-Za-z_]+)'/g)].map((x) => x[1]!).sort();
  };

  it('danh sách loại đọc từ cơ sở dữ liệu, không sót loại nào', async () => {
    expect(Object.keys(LOAI).sort()).toEqual(await loaiTrongCsdl('chung_tu'));
    const dang = await loaiTrongCsdl('phieu_quy');
    const thieu = dang.filter((l) => !(l in PHIEU));
    expect(thieu).toEqual([]);
    expect(Object.keys(PHIEU).filter((l) => !dang.includes(l))).toEqual([]);
  });
  it.each(Object.entries(LOAI).flatMap(([l, o]) => Object.entries(o).map(([t, v]) => [`${l}: ${t}`, v] as const)))('%s', async (_, chuan) => {
    const lam = await chuan();
    const truoc = await anh();
    const id = (await lam()) as string;
    if (!_.startsWith('DN')) expect(await anh()).not.toEqual(truoc);
    await huy(id);
    expect(await anh()).toEqual(truoc);
    // Hủy lần hai phải bị từ chối và không đổi gì.
    expect((await chu.thu('POST', `/api/chung-tu/${id}/huy`, HUY)).status).toBe(409);
    expect(await anh()).toEqual(truoc);
  });
  it.each(Object.entries(PHIEU).filter((x): x is [string, () => Promise<Viec>] => typeof x[1] !== 'string'))('phiếu quỹ %s', async (_, chuan) => {
    const lam = await chuan();
    const truoc = await anh();
    const id = (await lam()) as string;
    expect(await anh()).not.toEqual(truoc);
    await chu.post(`/api/so-quy/${id}/huy`, HUY);
    expect(await anh()).toEqual(truoc);
  });
  it('phiếu chuyển đã nhận không hủy được: hàng đã ở kho khác, phải lập phiếu chuyển ngược', async () => {
    const p = await chuanBi(b, 'POST /api/chuyen-hang/:id/nhan');
    await chu.post(p.url, {});
    const kia = await m.vao('chu', b.kia);
    const r = await kia.thu('POST', `/api/chung-tu/${p.url.split('/')[3]}/huy`, HUY);
    expect([r.status, r.body.loi]).toEqual([409, expect.stringMatching(/lập phiếu chuyển ngược lại/)]);
  });
  it('sửa chữa: thu tiền rồi mở lại thì tiền về như trước', async () => {
    const l = await chuanBi(b, 'POST /api/sua-chua/:id/trang-thai');
    const truoc = await anh();
    await chu.post(l.url, l.body);
    expect(await anh()).not.toEqual(truoc);
    await chu.post(l.url, { trang_thai: 'xong' });
    expect(await anh()).toEqual(truoc);
  });
  it('giao hàng thu hộ: báo đã giao rồi đổi lại thì nợ của khách và bên giao về như trước', async () => {
    const l = await chuanBi(b, 'POST /api/giao-hang/:id/trang-thai');
    const truoc = await anh();
    await chu.post(l.url, l.body);
    expect(await anh()).not.toEqual(truoc);
    await chu.post(l.url, { trang_thai: 'dang_giao' });
    expect(await anh()).toEqual(truoc);
  });
  it('đổi hàng: hủy hóa đơn mới rồi hủy phiếu trả thì về như trước', async () => {
    const l = await chuanBi(b, 'POST /api/doi-hang');
    const truoc = await anh();
    const r = await chu.post(l.url, l.body);
    for (const id of [r.ban?.id ?? r.id, r.tra?.id ?? r.tra_id].filter(Boolean)) await huy(id);
    expect(await anh()).toEqual(truoc);
  });
});

describe('2.14 khóa sổ chặn mọi lệnh ghi vào ngày đã khóa', () => {
  it('lệnh nào làm sổ dài thêm thì khi khóa đều bị chặn, sổ không thêm dòng nào', async () => {
    m = await dung();
    const b = await bo(m);
    const SO = ['chung_tu', 'the_kho', 'phieu_quy', 'so_no', 'so_diem'];
    const dai = async () => (await m.db.q(`select ${SO.map((s) => `(select count(*)::int from ${s}) as ${s}`).join(', ')}`))[0]!;
    let soLenh = 0;
    for (const d of Object.keys(GHI).filter((x) => !/\/api\/(toi|doi-mat-khau)|DELETE|khoa-so/.test(x))) {
      const thu = await chuanBi(b, d);
      const t0 = await dai();
      expect((await b.chu.thu(thu.method, thu.url, thu.body)).status, d).toBe(200);
      const ghiSo = JSON.stringify(await dai()) !== JSON.stringify(t0);
      if (!ghiSo) continue;
      soLenh++;
      const l = await chuanBi(b, d);
      await m.db.q('update chi_nhanh set khoa_so = $1', [homNay()]);
      const truoc = await dai();
      const r = await b.chu.thu(l.method, l.url, l.body);
      const sau = await dai();
      await m.db.q('update chi_nhanh set khoa_so = null');
      expect([d, r.status, r.body.loi]).toEqual([d, 409, expect.stringMatching(/Sổ đã khóa đến hết ngày/)]);
      expect(sau, d).toEqual(truoc);
    }
    expect(soLenh).toBeGreaterThan(20);
    await kiemSo(m.db);
    await m.don();
  });
});

describe('2.25 ranh giới ngày và kỳ, giờ Việt Nam', () => {
  // Hai hóa đơn cách nhau một phần nghìn giây, nằm ở hai ngày, hai tháng, hai quý khác nhau.
  const CUOI = '2026-03-31';
  const DAU = '2026-04-01';
  let b: Bo;
  const id: Record<string, string> = {};
  const nen = async () => {
    m = await dung();
    b = await bo(m);
    chu = b.chu;
    // Ngày 1/4 trả gấp đôi, để lương dự kiến của hai ngày khác nhau dù cùng xếp một ca.
    await chu.put('/api/thiet-lap', { dung_thue: true, ngay_le: [{ ngay: DAU, ten: 'Lễ', he_so: 2 }] });
    const h = await taoHang(chu, 'Nửa đêm', { gia_ban: 111_000, thue: '10' });
    const huy = await taoHang(chu, 'Nửa đêm vỡ', { ton_dau: 100 });
    const k = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Nửa đêm' })).id;
    await m.db.q(`update hang_hoa set tao_luc = '2026-01-01'`);
    await m.db.q(`update cau_hinh_tien_ve set kenh = 'tay', bat_tu = '2026-01-01'`);
    const tk = (await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'Nửa đêm' })).id;
    for (const [ngay, luc, sl] of [
      [CUOI, `${CUOI} 23:59:59.999+07`, 1],
      [DAU, `${DAU} 00:00:00+07`, 2],
    ] as const) {
      const p = await chu.post('/api/nhap-hang', nhapMau(b, { dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 50_000, thue: '5' }] }));
      const x = await chu.post('/api/ban-hang', banMau(b, { khach_id: k, dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 111_000 }], thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: sl * 11_000, tai_khoan_id: tk }], giao: { doi_tac_id: b.n.giao, nguoi_nhan: 'A', dia_chi: 'B', phi: sl * 1000, thu_ho: false } })); // biome-ignore format: gọn
      const v = await chu.post('/api/dich-vu', dvMau(await loaiChi(b), { nguoi_id: b.n.ncc, tong: sl * 1000, da_tra: 0 }));
      const s = await chu.post('/api/sua-chua', { doi_tac_id: k, ten_hang: 'Máy', tinh_trang: `lần ${sl}`, phi: 0 });
      id[ngay] = x.id;
      const d = await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k, dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 111_000 }] });
      const xh = await chu.post('/api/xuat-huy', { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'Vỡ', dong: [{ don_vi_id: huy.dv, so_luong: sl }] });
      for (const c of [p.id, x.id, v.id, d.id, xh.id]) {
        await luiNgay(m.db, 'update chung_tu set thoi_gian = $2 where id = $1', [c, luc]);
        await luiNgay(m.db, 'update the_kho set thoi_gian = $2 where chung_tu_id = $1', [c, luc]);
        await luiNgay(m.db, 'update so_no set thoi_gian = $2 where chung_tu_id = $1', [c, luc]);
        await luiNgay(m.db, 'update phieu_quy set thoi_gian = $2 where chung_tu_id = $1', [c, luc]);
        await luiNgay(m.db, 'update nhat_ky set thoi_gian = $2 where chung_tu_id = $1', [c, luc]);
      }
      await m.db.q(`insert into tien_ve (nguon, ma_ngoai, so_tien, luc_ngan_hang) values ('tay', $1, $2, $3)`, [luc, sl * 1000, luc]);
      await luiNgay(m.db, 'update sua_chua set tao_luc = $2 where id = $1', [s.id, luc]);
      await luiNgay(m.db, `insert into ca_lam (chi_nhanh_id, nguoi_dung_id, tien_dau_ca, mo_luc, ket_luc, tien_phai_co, tien_dem, ly_do) select $1, id, 0, $2::timestamptz - interval '1 hour', $2, 0, $3, 'Lệch' from nguoi_dung where ten_dang_nhap = 'chu'`, [b.cn, luc, sl]); // biome-ignore format: gọn
      await m.db.q('update hang_hoa set tao_luc = $2 where id = $1', [(await taoHang(chu, `Hàng tạo ${sl}`)).id, luc]);
      await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: b.n.nv, ngay, loai: 'lam', cong: sl / 2 });
      await chu.post('/api/lich-lam', { nhan_vien: [b.n.nv], ca_id: b.n.ca, ngay: [ngay] });
      const dot = await chu.post('/api/voucher/dot', { ten: `Đợt ${sl}`, giam: 1000, den_ngay: '2099-12-31', so_luong: 1 });
      await chu.post('/api/voucher/phat-hanh', { dot_id: dot.id, khach_id: k });
      await m.db.q('update voucher set phat_hanh_luc = $2 where dot_id = $1', [dot.id, luc]);
    }
  };
  describe('xem', () => {
    beforeAll(nen);
    afterAll(() => m.don());

    // Mỗi đường có lọc theo ngày: đọc ra một con số bằng 1 ở ngày 31/3 và bằng 2 ở ngày 1/4.
    type Doc = (x: any) => number;
    const doanhThu = (n: number) => n / 111_000;
    const dem1 = (ds: unknown[], n: number) => (ds.length === 1 ? n : Number.NaN);
    const DOC: Record<string, Doc> = {
      'GET /api/tien-ve': (x) => dem1(x.dong, x.tong.so_tien / 1000),
      'GET /api/tien-ve/canh-bao': (x) => dem1(x.dong, x.tong.so_tien / 11_000),
      'GET /api/chung-tu': (x) => dem1(x.dong, doanhThu(x.tong.tong)),
      'GET /api/chung-tu-dong': (x) => dem1(x.dong, doanhThu(x.dong[0]?.thanh_tien)),
      'GET /api/dich-vu': (x) => dem1(x.dong, x.tong.tong / 1000),
      'GET /api/hang-hoa': (x) => dem1(x.dong, Number(x.dong[0].ten.slice(9))),
      'GET /api/giao-hang': (x) => dem1(x.dong, x.tong.phi / 1000),
      'GET /api/so-quy': (x) => dem1(x.dong, x.tong.thu / 11_000),
      'GET /api/sua-chua': (x) => dem1(x.dong, Number(x.dong[0].tinh_trang.slice(4))),
      'GET /api/voucher': (x) => dem1(x.dong, Number(x.dong[0].dot.slice(4))),
      'GET /api/nhat-ky': (x) =>
        dem1(
          x.dong.filter((d: { viec: string }) => d.viec === 'ban_hang'),
          /111\.000/.test(JSON.stringify(x)) ? 1 : 2,
        ),
      'GET /api/bao-cao/ban-hang': (x) => dem1(x.dong, doanhThu(x.tong.doanh_thu)),
      // Bán và xuất hủy mỗi bên một nửa.
      'GET /api/bao-cao/kho': (x) => Number(x.tong.xuat) / 2,
      'GET /api/bao-cao/cong-no': (x) => x.tong.tang / 100_000,
      'GET /api/bao-cao/tai-chinh': (x) => doanhThu(x.doanh_thu),
      'GET /api/bao-cao/tong-quan': (x) => dem1(x.bieu_do, doanhThu(x.nay.doanh_thu)),
      'GET /api/bao-cao/cuoi-ngay': (x) => dem1(x.phieu, doanhThu(x.ban.doanh_thu)) + (x.quy[0].thu / 11_000 - doanhThu(x.ban.doanh_thu)),
      'GET /api/bao-cao/phieu-ban': (x) => dem1(x.dong, doanhThu(x.tong.tong)),
      'GET /api/bao-cao/thu-chi': (x) => dem1(x.dong, x.tong.thu / 11_000),
      'GET /api/bao-cao/hang-trong-ngay': (x) => (x.dong.length === 2 && Number(x.tong.ban) === Number(x.tong.huy) ? Number(x.tong.ban) : Number.NaN),
      'GET /api/bao-cao/hang-ban': (x) => dem1(x.dong, doanhThu(x.tong.doanh_thu)),
      'GET /api/bao-cao/nhap-hang': (x) => dem1(x.dong, x.tong.thuan / 50_000),
      'GET /api/bao-cao/hang-nhap': (x) => dem1(x.dong, Number(x.tong.sl_nhap)),
      'GET /api/bao-cao/kho-chi-tiet': (x) => Number(x.tong.ban),
      'GET /api/bao-cao/xuat-huy': (x) => dem1(x.dong, Number(x.tong.huy)),
      'GET /api/bao-cao/dat-hang': (x) => dem1(x.dong, Number(x.tong.dat)),
      'GET /api/bao-cao/phieu-ky': (x) => dem1(x.dong, Number(x.tong.so_luong)),
      'GET /api/bao-cao/no-ky': (x) => dem1(x.dong, x.tong.so_tien / 100_000),
      'GET /api/bao-cao/dong-kho': (x) => dem1(x.dong, Number(x.tong.so_luong)),
      'GET /api/doi-soat': (x) => dem1(x.ca, x.ca[0].lech),
      'GET /api/ca/danh-sach': (x) => dem1(x.dong, x.tong.lech),
      'GET /api/lich-lam': (x) => dem1(x.lich, 2 * Number(x.cham.find((c: { cong: string }) => Number(c.cong) > 0)?.cong)),
      'GET /api/lich-lam/du-kien': (x) => x.find((n: { tong: number }) => n.tong > 0).tong / 300_000,
      'GET /api/phan-tich/hang-hoa': (x) => dem1(x.phan_loai, x.phan_loai[0].so_luong),
      'GET /api/phan-tich/khach-hang': (x) => (x.khach.length === 1 ? doanhThu(x.khach[0].mua) : Number.NaN),
      'GET /api/phan-tich/khach-da-mua': (x) => dem1(x.dong, doanhThu(x.tong.mua)),
      'GET /api/phan-tich/kinh-doanh': (x) => dem1(x.theo_ngay, doanhThu(x.nay.doanh_thu)),
      'GET /api/thue/bang-ke': (x) => dem1(x.dong, x.tong.chua_thue / (111_000 - thueTrong(111_000, '10'))),
      'GET /api/thue/mua-vao': (x) => dem1(x.dong, x.tong.tong / 50_000),
      'GET /api/nhan-vien/cham-cong': (x) => 2 * Number(x.cong.find((c: { ngay: string; cong: string }) => Number(c.cong) > 0).cong),
      'GET /api/nhan-vien/luong/ky': (x) => Number(x.ma.slice(7, 9)) - 2,
      'GET /api/nhan-vien/luong': (x) => 2 * x.find((n: { ten: string }) => /Người làm/.test(n.ten)).cong,
    };
    const goc = async (d: string) => {
      const [p, q = ''] = (await XEM[d]!(b)).split('?');
      return `${p}?${q.split('&').filter((x) => x && !/^(tu|den|thang)=/.test(x)).join('&')}`; // biome-ignore format: gọn
    };

    it('mọi đường có lọc theo ngày hoặc tháng đều có mặt trong bài này', async () => {
      const co: string[] = [];
      for (const d of moiDuong(m.app).filter((x) => x.startsWith('GET ') && !CONG_KHAI[x]))
        for (const t of ['tu', 'thang'])
          if ((await chu.thu('GET', `${await goc(d)}&${t}=khong-phai-ngay&den=2026-01-01`)).status === 400) {
            co.push(d);
            break;
          }
      expect([...new Set(co)].sort()).toEqual(Object.keys(DOC).sort());
    });
    it.each(Object.entries(DOC))('%s', async (d, doc) => {
      const u = await goc(d);
      const theoThang = /cham-cong|luong/.test(d);
      const xem = async (a: string, z: string) => doc(await chu.get(theoThang ? `${u}&thang=${a.slice(0, 7)}` : `${u}&tu=${a}&den=${z}`));
      expect(await xem(CUOI, CUOI), 'riêng ngày 31/3').toBeCloseTo(1, 3);
      expect(await xem(DAU, DAU), 'riêng ngày 1/4').toBeCloseTo(2, 3);
      if (!theoThang) {
        expect(await xem('2026-03-01', CUOI), 'cả tháng 3').toBeCloseTo(1, 3);
        expect(await xem(DAU, '2026-04-30'), 'cả tháng 4').toBeCloseTo(2, 3);
        expect(await xem('2026-04-01', '2026-06-30'), 'quý 2').toBeCloseTo(2, 3);
      }
    });
    it('báo cáo theo tháng tách đúng hai tháng', async () => {
      const r = await chu.get('/api/bao-cao/ban-hang?theo=thang&tu=2026-01-01&den=2026-06-30');
      expect(r.dong.map((x: { ten: string; doanh_thu: number }) => [x.ten, x.doanh_thu])).toEqual([['2026-03', 111_000], ['2026-04', 222_000]]); // biome-ignore format: gọn
    });
  });
  // Dữ liệu riêng, vì bài này khóa sổ và hủy hóa đơn.
  describe('khóa sổ', () => {
    beforeAll(nen);
    afterAll(() => m.don());
    it('khóa sổ tới hết 31/3: hóa đơn 23:59:59.999 bị giữ, hóa đơn 00:00:00 vẫn hủy được', async () => {
      await chu.put(`/api/chi-nhanh/${b.cn}/khoa-so`, { den_ngay: CUOI });
      const r = await chu.thu('POST', `/api/chung-tu/${id[CUOI]}/huy`, HUY);
      expect([r.status, r.body.loi]).toEqual([409, expect.stringMatching(/31\/03\/2026/)]);
      expect((await chu.thu('POST', `/api/chung-tu/${id[DAU]}/huy`, HUY)).status).toBe(200);
      expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
    });
  });
});
