// 8 người cùng giành một thứ chỉ còn cho một người, với MỌI lệnh đụng kho, quỹ, nợ, điểm (2.22), và số phiếu liên tục khi tranh nhau (3.5).
// Danh sách lệnh do máy đo: lệnh nào làm sổ dài thêm mà chưa có cảnh tranh nhau ở đây thì bài thử đỏ.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dung, homNay, khoa, kiemSo, type May, taoHang, tm } from './giup.ts';
import { type Bo, banMau, bo, chuanBi, GHI, type Lenh, nhapMau } from './mau-lenh.ts';

const NGUOI = 8;
interface Canh {
  /** Lệnh của từng người, mỗi người một khóa lập riêng. */
  lenh: (i: number) => Lenh;
  /** Hàng phải về đúng 0 sau khi tranh. */
  hetHang?: string;
  /** Đổi trạng thái: người đến sau nhận "đã xong" chứ không báo lỗi, nhưng sổ chỉ ghi một lần. */
  ghiMotLan?: string;
}
let dem = 0;
const motCai = (b: Bo, o: object = {}) => taoHang(b.chu, `Món cuối ${++dem}`, { gia_ban: 1000, ton_dau: 1, gia_von_dau: 600, ...o });
const banMot = (b: Bo, h: { dv: string }, o: object = {}) => banMau(b, { dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }], ...o });
const kho = (h: { dv: string }, o: object = {}) => ({ khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: h.dv, so_luong: 1 }], ...o });
const dongDau = async (b: Bo, id: string) => (await b.chu.get(`/api/chung-tu/${id}`)).dong[0].id as string;
/** Lệnh gửi đi gửi lại y nguyên, chỉ khác khóa. */
const nhuNhau = async (b: Bo, d: string): Promise<Canh> => {
  const l = await chuanBi(b, d);
  return {
    lenh: () => ({ url: l.url, body: { ...(l.body as object), ...((l.body as { khoa_lap?: string }).khoa_lap ? { khoa_lap: khoa() } : {}) } }),
  };
};

const TRANH: Record<string, Record<string, (b: Bo) => Promise<Canh>>> = {
  'POST /api/ban-hang': {
    'món cuối': async (b) => {
      const h = await motCai(b);
      return { hetHang: h.id, lenh: () => ({ url: '/api/ban-hang', body: banMot(b, h) }) };
    },
    'combo cần món cuối': async (b) => {
      const h = await motCai(b);
      const c = await taoHang(b.chu, `Combo ${++dem}`, { gia_ban: 1000, loai: 'combo', thanh_phan: [{ hang_hoa_id: h.id, so_luong: 1 }] });
      return { hetHang: h.id, lenh: (i) => ({ url: '/api/ban-hang', body: banMot(b, i % 2 ? h : c) }) };
    },
    'cùng một serial': async (b) => {
      const h = await taoHang(b.chu, `Máy ${++dem}`, { gia_ban: 1000, theo_doi: 'serial' });
      await b.chu.post('/api/nhap-hang', nhapMau(b, { dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 600, lo: [{ so_lo: `SR${dem}`, so_luong: 1 }] }] })); // biome-ignore format: gọn
      const [l] = await b.m.db.q('select id from lo_hang where hang_hoa_id = $1', [h.id]);
      return { hetHang: h.id, lenh: () => ({ url: '/api/ban-hang', body: banMot(b, h, { dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000, lo: [{ id: l!.id, so_luong: 1 }] }] }) }) }; // biome-ignore format: gọn
    },
    'voucher dùng một lần': async (b) => {
      const ma = `MOT${++dem}`;
      await b.chu.post('/api/voucher', { so_luong: 1, giam: 1000, den_ngay: homNay(), ma });
      return { lenh: () => ({ url: '/api/ban-hang', body: banMau(b, { voucher: ma, giam_gia: 1000, thanh_toan: [] }) }) };
    },
    'khuyến mại mỗi khách một lần': async (b) => {
      const k = await b.chu.post('/api/doi-tac', { loai: 'khach', ten: `Một lần ${++dem}` });
      const h = await taoHang(b.chu, `Tặng một lần ${dem}`, { gia_ban: 1000, ton_dau: 100, gia_von_dau: 600 });
      const km = await b.chu.post('/api/khuyen-mai', { ten: `Một lần ${dem}`, pham_vi: 'hang', hang_hoa_id: h.id, tu_ngay: homNay(), den_ngay: homNay(), hinh_thuc: 'tang_hang', bac: [{ sl_tu: 1, qua: [h.dv] }], so_lan_khach: 1 }); // biome-ignore format: gọn
      const dong = [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }, { don_vi_id: h.dv, so_luong: 1, don_gia: 1000, giam_gia: 1000, qua_km_id: km.id }]; // biome-ignore format: gọn
      return { lenh: () => ({ url: '/api/ban-hang', body: banMau(b, { khach_id: k.id, dong }) }) };
    },
    'hạn mức nợ chỉ còn cho một hóa đơn': async (b) => {
      const k = await b.chu.post('/api/doi-tac', { loai: 'khach', ten: `Nợ ${++dem}`, no_toi_da: 1500 });
      return { lenh: () => ({ url: '/api/ban-hang', body: banMau(b, { khach_id: k.id, thanh_toan: [] }) }) };
    },
    'điểm chỉ đủ trả một lần': async (b) => {
      await b.chu.put('/api/thiet-lap', { diem_gia: 100 });
      const k = await b.chu.post('/api/doi-tac', { loai: 'khach', ten: `Điểm ${++dem}` });
      await b.chu.post(`/api/doi-tac/${k.id}/diem`, { diem_cu: 0, diem: 10, ghi_chu: 'Bài thử' });
      return { lenh: () => ({ url: '/api/ban-hang', body: banMau(b, { khach_id: k.id, diem_dung: 10, giam_gia: 1000, thanh_toan: [] }) }) };
    },
    'giao phần còn lại của đơn đặt': async (b) => {
      const d = await b.chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: b.n.khach, dong: [{ don_vi_id: b.n.hang.dv, so_luong: 1, don_gia: 1000 }], coc: 400 }); // biome-ignore format: gọn
      const g = await dongDau(b, d.id);
      return { lenh: () => ({ url: '/api/ban-hang', body: banMau(b, { khach_id: b.n.khach, don_dat_id: d.id, dong: [{ don_vi_id: b.n.hang.dv, so_luong: 1, don_gia: 1000, dong_dat_id: g }], thanh_toan: tm(600) }) }) }; // biome-ignore format: gọn
    },
    'sửa cùng một hóa đơn': async (b) => {
      const g = await b.chu.post('/api/ban-hang', banMau(b));
      return { lenh: () => ({ url: '/api/ban-hang', body: banMau(b, { thay_cho_id: g.id }) }) };
    },
  },
  'POST /api/tra-hang': { 'món cuối còn được trả': (b) => nhuNhau(b, 'POST /api/tra-hang') },
  'POST /api/doi-hang': {
    'đổi cùng một món': async (b) => {
      const { url, body } = (await chuanBi(b, 'POST /api/doi-hang')) as { url: string; body: { tra: object; ban: object; chenh: number } };
      return { lenh: () => ({ url, body: { chenh: body.chenh, tra: { ...body.tra, khoa_lap: khoa() }, ban: { ...body.ban, khoa_lap: khoa() } } }) };
    },
  },
  'POST /api/san-xuat': {
    'nguyên liệu chỉ đủ một lần': async (b) => {
      const h = await motCai(b);
      const s = await taoHang(b.chu, `Thành phẩm ${++dem}`, { gia_ban: 9000, san_xuat: true, thanh_phan: [{ hang_hoa_id: h.id, so_luong: 1 }] });
      return { hetHang: h.id, lenh: () => ({ url: '/api/san-xuat', body: kho(s) }) };
    },
  },
  'POST /api/nhap-hang': {
    'nhận phần còn lại của đơn đặt nhập': async (b) => {
      const d = await b.chu.post('/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: b.n.ncc, dong: [{ don_vi_id: b.n.hang.dv, so_luong: 1, don_gia: 600 }] }); // biome-ignore format: gọn
      const g = await dongDau(b, d.id);
      return { lenh: () => ({ url: '/api/nhap-hang', body: nhapMau(b, { don_dat_id: d.id, dong: [{ don_vi_id: b.n.hang.dv, so_luong: 1, don_gia: 600, dong_dat_id: g }] }) }) }; // biome-ignore format: gọn
    },
    'hoàn thành cùng một phiếu tạm': async (b) => {
      const p = await b.chu.post('/api/nhap-hang', nhapMau(b, { hoan_thanh: false }));
      return { lenh: () => ({ url: '/api/nhap-hang', body: nhapMau(b, { id: p.id }) }) };
    },
  },
  'POST /api/tra-nhap': {
    'món cuối còn trong kho': async (b) => {
      const h = await taoHang(b.chu, `Nhập một ${++dem}`);
      const p = await b.chu.post('/api/nhap-hang', nhapMau(b, { dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 600 }] }));
      const g = await dongDau(b, p.id);
      return { hetHang: h.id, lenh: () => ({ url: '/api/tra-nhap', body: { khoa_lap: khoa(), phieu_nhap_id: p.id, dong: [{ dong_goc_id: g, so_luong: 1 }] } }) }; // biome-ignore format: gọn
    },
  },
  'POST /api/kiem-kho': {
    'cùng đếm một món thấy hết': async (b) => {
      const h = await motCai(b);
      return { hetHang: h.id, lenh: () => ({ url: '/api/kiem-kho', body: kho(h, { dong: [{ don_vi_id: h.dv, so_luong: 0, ton_luc_dem: 1 }] }) }) };
    },
  },
  'POST /api/xuat-huy': {
    'món cuối': async (b) => {
      const h = await motCai(b);
      return { hetHang: h.id, lenh: () => ({ url: '/api/xuat-huy', body: kho(h, { ly_do: 'Hỏng' }) }) };
    },
  },
  'POST /api/chuyen-hang': {
    'món cuối': async (b) => {
      const h = await motCai(b);
      return { hetHang: h.id, lenh: () => ({ url: '/api/chuyen-hang', body: kho(h, { chi_nhanh_den_id: b.kia }) }) };
    },
  },
  'POST /api/chuyen-hang/:id/nhan': {
    'cùng nhận một phiếu': async (b) => ({ ...(await nhuNhau(b, 'POST /api/chuyen-hang/:id/nhan')), ghiMotLan: 'the_kho' }),
  },
  'POST /api/chung-tu/:id/ket-thuc': { 'cùng hoàn cọc một đơn': (b) => nhuNhau(b, 'POST /api/chung-tu/:id/ket-thuc') },
  'POST /api/dat-hang/gop': { 'cùng gộp hai đơn': (b) => nhuNhau(b, 'POST /api/dat-hang/gop') },
  'POST /api/chung-tu/:id/huy': { 'cùng hủy một hóa đơn': (b) => nhuNhau(b, 'POST /api/chung-tu/:id/huy') },
  'POST /api/doi-tac/:id/thanh-toan': {
    'cùng thu một khoản nợ': async (b) => {
      const k = await b.chu.post('/api/doi-tac', { loai: 'khach', ten: `Trả nợ ${++dem}` });
      await b.chu.post('/api/ban-hang', banMau(b, { khach_id: k.id, thanh_toan: [] }));
      return { lenh: () => ({ url: `/api/doi-tac/${k.id}/thanh-toan`, body: { khoa_lap: khoa(), so_tien: 1000 } }) };
    },
  },
  'POST /api/doi-tac/:id/dieu-chinh': { 'cùng sửa một số nợ': (b) => nhuNhau(b, 'POST /api/doi-tac/:id/dieu-chinh') },
  'POST /api/doi-tac/:id/can-tru': {
    'cùng cấn trừ một khoản nợ': async (b) => {
      const { url, body } = await chuanBi(b, 'POST /api/doi-tac/:id/can-tru');
      return { lenh: () => ({ url, body: { ...(body as object), so_tien: 5000 } }) };
    },
  },
  'POST /api/voucher/phat-hanh': {
    'đợt chỉ còn một mã': async (b) => {
      const d = await b.chu.post('/api/voucher/dot', { ten: `Đợt cuối ${++dem}`, giam: 1000, den_ngay: homNay(), so_luong: 1 });
      return { lenh: () => ({ url: '/api/voucher/phat-hanh', body: { dot_id: d.id, khach_id: b.n.khach, gia_ban: 500 } }) };
    },
  },
  'POST /api/doi-tac/:id/diem': { 'cùng sửa một số điểm': (b) => nhuNhau(b, 'POST /api/doi-tac/:id/diem') },
  'POST /api/so-quy/:id/huy': { 'cùng hủy một phiếu': (b) => nhuNhau(b, 'POST /api/so-quy/:id/huy') },
  'POST /api/ca/:id/ghi-lech': { 'cùng ghi tiền lệch của một ca': (b) => nhuNhau(b, 'POST /api/ca/:id/ghi-lech') },
  'POST /api/nhan-vien/:id/tra-luong': {
    'cùng trả hết lương một người': async (b) => {
      const { url, body } = await chuanBi(b, 'POST /api/nhan-vien/:id/tra-luong');
      return { lenh: () => ({ url, body: { thang: (body as { thang: string }).thang, khoa_lap: khoa(), cho_quy_am: true } }) };
    },
  },
  'POST /api/giao-hang/:id/trang-thai': { 'cùng báo đã giao': async (b) => ({ ...(await nhuNhau(b, 'POST /api/giao-hang/:id/trang-thai')), ghiMotLan: 'so_no' }) }, // biome-ignore format: gọn
  'POST /api/sua-chua/:id/trang-thai': { 'cùng trả máy và thu tiền': async (b) => ({ ...(await nhuNhau(b, 'POST /api/sua-chua/:id/trang-thai')), ghiMotLan: 'phieu_quy' }) }, // biome-ignore format: gọn
};
/** Lệnh không giành giật thứ gì có hạn: 8 người cùng làm thì cả 8 đều được, và số phiếu không nhảy cóc. */
const KHONG_GIOI_HAN: Record<string, string> = {
  'POST /api/dat-hang': 'đơn đặt chưa giữ hàng, mỗi đơn một khoản cọc riêng',
  'POST /api/so-quy': 'thu chi khác, mỗi phiếu một khoản tiền có thật',
  'POST /api/so-quy/chuyen': 'mỗi lần chuyển là một khoản tiền có thật, hai phiếu luôn đi cùng nhau',
  'POST /api/dich-vu': 'mỗi phiếu một hóa đơn dịch vụ riêng',
  'POST /api/hang-hoa': 'tạo hàng mới, tồn đầu của chính nó',
  'POST /api/nhan-vien/:id/tam-ung': 'mỗi lần ứng là một khoản tiền riêng, trừ dần vào lương lúc chốt',
};

// Bản nhúng chỉ có một kết nối nên không tranh chấp thật được.
describe.skipIf(!process.env.TEST_DATABASE_URL)('8 người giành món cuối', () => {
  let m: May;
  let b: Bo;
  const SO = ['the_kho', 'phieu_quy', 'so_no', 'so_diem', 'the_lo'];
  const dai = async (s: string) => (await m.db.q(`select count(*)::int as n from ${s}`))[0]!.n as number;
  beforeAll(async () => {
    m = await dung();
    b = await bo(m);
  });
  afterAll(async () => {
    await kiemSo(m.db);
    await m.don();
  });

  it('mọi lệnh làm sổ dài thêm đều có cảnh tranh nhau', async () => {
    const thieu: string[] = [];
    for (const d of Object.keys(GHI).filter((x) => !/\/api\/(toi|doi-mat-khau)/.test(x))) {
      const l = await chuanBi(b, d);
      const truoc = await Promise.all(SO.map(dai));
      const r = await b.chu.thu(l.method, l.url, l.body);
      expect(r.status, d).toBe(200);
      if ((await Promise.all(SO.map(dai))).some((n, i) => n !== truoc[i]) && !TRANH[d] && !KHONG_GIOI_HAN[d]) thieu.push(d);
    }
    expect(thieu).toEqual([]);
  });

  const canh = Object.entries(TRANH).flatMap(([d, cs]) => Object.entries(cs).map(([ten, tao]) => [`${d}: ${ten}`, tao] as const));
  it.each(canh)('%s', async (_, tao) => {
    const c = await tao(b);
    const lenh = Array.from({ length: NGUOI }, (_, i) => c.lenh(i));
    const truoc = c.ghiMotLan ? await dai(c.ghiMotLan) : 0;
    const kq = await Promise.all(lenh.map((l) => b.chu.thu('POST', l.url, l.body)));
    const tt = kq.map((r) => `${r.status} ${r.body.loi ?? ''}`);
    if (c.ghiMotLan) {
      expect(
        kq.every((r) => r.status === 200),
        tt.join('\n'),
      ).toBe(true);
      const them = (await dai(c.ghiMotLan)) - truoc;
      // Làm lại từ đầu một mình để biết một lần thì sổ dài thêm bao nhiêu.
      const mot = await tao(b);
      const t2 = await dai(c.ghiMotLan);
      const l = mot.lenh(0);
      expect((await b.chu.thu('POST', l.url, l.body)).status).toBe(200);
      expect(them).toBe((await dai(c.ghiMotLan)) - t2);
      expect(them).toBeGreaterThan(0);
    } else {
      expect(
        kq.filter((r) => r.status === 200),
        tt.join('\n'),
      ).toHaveLength(1);
      expect(
        kq.filter((r) => ![200, 400, 409].includes(r.status)),
        tt.join('\n'),
      ).toEqual([]);
      // Người thua phải đọc được vì sao.
      for (const r of kq) if (r.status !== 200) expect(r.body.loi.length).toBeGreaterThan(8);
    }
    if (c.hetHang) expect(Number((await b.chu.get(`/api/hang-hoa/${c.hetHang}`)).ton)).toBe(0);
    await kiemSo(m.db);
  });

  it.each(Object.keys(KHONG_GIOI_HAN))('%s: cả 8 người đều được', async (d) => {
    const ds = await Promise.all(Array.from({ length: NGUOI }, () => chuanBi(b, d)));
    const kq = await Promise.all(ds.map((l) => b.chu.thu('POST', l.url, l.body)));
    expect(kq.map((r) => r.status)).toEqual(ds.map(() => 200));
    await kiemSo(m.db);
  });

  it('số phiếu liên tục, không trùng, không nhảy cóc: kể cả khi nửa số lệnh bị từ chối giữa chừng', async () => {
    const h = await motCai(b);
    // Ba lệnh hỏng xen giữa các lệnh tốt: lệnh hỏng không được ăn mất số.
    await Promise.all(
      Array.from(
        { length: 40 },
        (_, i) =>
        b.chu.thu('POST', '/api/ban-hang', i % 2 ? banMau(b) : banMot(b, h, { dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 1000 }], thanh_toan: tm(5000) })), // biome-ignore format: gọn
      ),
    );
    for (const [bang, dk] of [
      ['chung_tu', ''],
      ['phieu_quy', ''],
    ] as const) {
      const r = await m.db.q(
        `select loai_ma, count(*)::int as n, count(distinct so)::int as khac, min(so)::int as dau, max(so)::int as cuoi from (select substring(split_part(ma, '.', 1) from '^[A-Z]+') as loai_ma, substring(split_part(ma, '.', 1) from '[0-9]+$')::int as so, ma from ${bang} where ma not like '%.%' ${dk}) x group by 1 order by 1`,
      ); // biome-ignore format: gọn
      expect(r.length).toBeGreaterThan(1);
      for (const x of r) expect(x, `${bang} ${x.loai_ma}`).toMatchObject({ dau: 1, khac: x.n, cuoi: x.n });
    }
  });
});
