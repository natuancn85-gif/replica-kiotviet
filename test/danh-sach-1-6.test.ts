// Bản 1.6.0: người tạo hàng, dấu sao, tìm theo từng ô, xuất chi tiết từng dòng hàng, gộp đơn đặt, làm nhiều dòng một lần.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { moDb, nangCap } from '../server/db.ts';
import { doiSoat } from '../server/doi-soat.ts';
import { biMat, dung, HUY, khoa, kiemSo, type May, type Nguoi, taoHang, tm, ton } from './giup.ts';

let m: May;
let chu: Nguoi;
let kia: Nguoi;
let thuNgan: Nguoi;
let thuNgan2: Nguoi;
let thuKho: Nguoi;
let quanLy: Nguoi;
const id: Record<string, string> = {};
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  kia = await m.vao('chu', m.b);
  thuNgan = await m.vao('thungan');
  thuNgan2 = await m.vao('thungan2');
  thuKho = await m.vao('thukho');
  quanLy = await m.vao('quanly');
  for (const n of await m.db.q<{ id: string; ten_dang_nhap: string }>('select id, ten_dang_nhap from nguoi_dung')) id[n.ten_dang_nhap] = n.id;
});
afterAll(async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
  await m.don();
});

type D = Record<string, any>;
const ma6 = () => khoa().slice(0, 8);
const hang = (o: object = {}) => taoHang(chu, `Hàng ${ma6()}`, { gia_ban: 10_000, ton_dau: 100, gia_von_dau: 6000, ...o });
const doiTac = async (loai: string, o: object = {}) => (await chu.post('/api/doi-tac', { loai, ten: `${loai} ${ma6()}`, ...o })).id as string;
const ds = async (duong: string, n = chu) => (await n.get(`/api/${duong}${duong.includes('?') ? '&' : '?'}co=200`)).dong as D[];
const ma = async (duong: string, n = chu) => (await ds(duong, n)).map((d) => d.id as string);
const ban = (dv: string, o: object = {}, n = chu) =>
  n.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: dv, so_luong: 1, don_gia: 10_000 }], thanh_toan: tm(10_000), ...o });

describe('người tạo của hàng', () => {
  it('ghi người thêm hàng, kể cả thêm từ tệp; người khác sửa thì vẫn là người đầu', async () => {
    const { id: h } = await quanLy.post('/api/hang-hoa', { ten: `Của quản lý ${ma6()}`, don_vi: 'cái', gia_ban: 1 });
    const x = await chu.get(`/api/hang-hoa/${h}`);
    expect(x.nguoi_tao).toBe('quanly');
    await chu.put(`/api/hang-hoa/${h}`, { ten: `${x.ten} mới`, don_vi: 'cái', gia_ban: 2 });
    expect((await chu.get(`/api/hang-hoa/${h}`)).nguoi_tao).toBe('quanly');
    const ten = `Từ tệp ${ma6()}`;
    await quanLy.post('/api/hang-hoa/nhap-file', { thu: false, dong: [{ ten, don_vi: 'cái', gia_ban: 1000 }] });
    const [t] = await ds(`hang-hoa?q=${encodeURIComponent(ten)}`);
    expect(t).toMatchObject({ ten, nguoi_tao: 'quanly' });
  });
  it('lọc theo người tạo, sắp theo người tạo', async () => {
    const { id: h } = await quanLy.post('/api/hang-hoa', { ten: `Lọc ${ma6()}`, don_vi: 'cái', gia_ban: 1 });
    const cua = await hang();
    const r = await ma(`hang-hoa?nguoi_tao=${id.quanly}`);
    expect(r).toContain(h);
    expect(r).not.toContain(cua.id);
    const ten = (await ds('hang-hoa?sap=nguoi_tao:asc')).map((d) => d.nguoi_tao);
    expect(ten).toEqual([...ten].sort());
  });
  it('nâng từ bản cũ: tìm lại người tạo trong nhật ký, không có thì để trống', async () => {
    const db = await moDb({ toi: '0018' });
    try {
      const [n1, n2] = await db
        .q<{ id: string }>(
          `insert into nguoi_dung (ten_dang_nhap, ten, mat_khau, vai_tro) select 'n' || i, 'n' || i, '', 'chu' from generate_series(1, 2) i returning id`,
        )
        .catch(async () => {
          await db.q(`insert into vai_tro (ma, ten, quyen) values ('chu', 'Chủ', '{}') on conflict do nothing`);
          return db.q<{ id: string }>(
            `insert into nguoi_dung (ten_dang_nhap, ten, mat_khau, vai_tro) select 'n' || i, 'n' || i, '', 'chu' from generate_series(1, 2) i returning id`,
          );
        });
      const them = async (ten: string, ai?: string, viec = 'hang_hoa') => {
        await db.tx(async (t) => {
          await t.q(`insert into hang_hoa (ma, ten, ten_tim) values ($1, $1, $1)`, [ten]);
          if (ai) await t.q('insert into nhat_ky (nguoi_dung_id, viec, mo_ta) values ($1, $2, $3)', [ai, viec, `Thêm hàng ${ten}`]);
        });
        // Cơ sở dữ liệu nhúng chỉ đếm giờ tới phần nghìn giây, nên hai món thêm liền nhau có thể trùng giờ tạo. Máy thật đếm tới phần triệu.
        await new Promise((x) => setTimeout(x, 3));
      };
      await them('a', n1!.id);
      await them('b', n2!.id);
      await them('c');
      await them('d', n1!.id, 'khac');
      await nangCap(db);
      expect(await db.q('select ma, nguoi_tao_id from hang_hoa order by ma')).toEqual([
        { ma: 'a', nguoi_tao_id: n1!.id },
        { ma: 'b', nguoi_tao_id: n2!.id },
        { ma: 'c', nguoi_tao_id: null },
        { ma: 'd', nguoi_tao_id: null },
      ]);
    } finally {
      await db.dong();
    }
  });
});

describe('dấu sao', () => {
  const sao = (loai: string, i: string, co = true, n = chu) => n.thu('PUT', '/api/dau-sao', { loai, id: i, co });
  it('đánh, bỏ, đánh hai lần; lọc chỉ ra dòng có sao; người khác không thấy sao của mình', async () => {
    const [h, h2] = [await hang(), await hang()];
    const p = await ban(h.dv);
    const q = await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1000, dien_giai: 'Thu lặt vặt' });
    for (const [loai, i, duong] of [
      ['hang', h.id, 'hang-hoa'],
      ['phieu', p.id, 'chung-tu?loai=HD'],
      ['quy', q.id, 'so-quy'],
    ] as const) {
      const noi = (s: string) => `${duong}${duong.includes('?') ? '&' : '?'}${s}`;
      const cua = async (n = chu) => (await ds(duong, n)).find((d) => d.id === i)!.sao;
      expect(await cua()).toBe(false);
      expect((await sao(loai, i)).body).toEqual({ sao: true });
      expect((await sao(loai, i)).status).toBe(200);
      expect(await cua()).toBe(true);
      expect(await cua(quanLy), 'sao là của riêng từng người').toBe(false);
      expect(await ma(noi('sao=1'))).toEqual([i]);
      expect(await ma(noi('sao=1'), quanLy)).toEqual([]);
      expect((await sao(loai, i, false)).body).toEqual({ sao: false });
      expect(await ma(noi('sao=1'))).toEqual([]);
    }
    expect((await ds('hang-hoa')).find((d) => d.id === h2.id)!.sao).toBe(false);
  });
  it('không đánh được thứ mình không được xem', async () => {
    const h = await hang();
    const p = await ban(h.dv);
    const q = await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1000, dien_giai: 'Thu' });
    expect((await sao('phieu', p.id, true, kia)).status).toBe(404);
    expect((await sao('quy', q.id, true, kia)).status).toBe(404);
    expect((await sao('phieu', p.id, true, thuNgan)).status).toBe(403); // hóa đơn của người khác
    expect((await sao('phieu', p.id, true, thuKho)).status).toBe(403);
    expect((await sao('quy', q.id, true, thuKho)).status).toBe(403);
    for (const loai of ['hang', 'phieu', 'quy']) expect((await sao(loai, khoa())).status).toBe(404);
    expect((await sao('khac', h.id)).status).toBe(400);
  });
  it('xóa hàng có sao vẫn xóa được', async () => {
    const h = await taoHang(chu, `Sắp xóa ${ma6()}`);
    await sao('hang', h.id);
    expect((await chu.thu('DELETE', `/api/hang-hoa/${h.id}`)).status).toBe(200);
  });
});

describe('tìm theo từng ô', () => {
  /** Tìm đúng ô thì ra, gõ chữ đó vào ô khác thì không. */
  const dung1 = async (duong: string, o: string, chu1: string, i: string, oKhac: string) => {
    const q = (k: string) => `${duong}${duong.includes('?') ? '&' : '?'}${k}=${encodeURIComponent(chu1)}`;
    expect(await ma(q(o)), `${o}=${chu1}`).toEqual([i]);
    expect(await ma(q(oKhac)), `${oKhac}=${chu1}`).not.toContain(i);
  };
  it('phiếu: mã, khách, hàng, lô, ghi chú, ghi chú hàng, mã phiếu liên quan', async () => {
    const [a, b, g, t] = [ma6(), ma6(), ma6(), ma6()];
    const h = await taoHang(chu, `Ốc vít ${a}`, { gia_ban: 10_000, theo_doi: 'lo' });
    const k = await doiTac('khach', { ten: `Cô Bưởi ${b}` });
    const ncc = await doiTac('ncc');
    const lo = `LO${ma6()}`;
    await chu.post('/api/nhap-hang', {
      cho_quy_am: true,
      khoa_lap: khoa(),
      hoan_thanh: true,
      ncc_id: ncc,
      dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 1, lo: [{ so_lo: lo, han_dung: '2030-01-01', so_luong: 5 }] }],
    });
    const p = await ban(h.dv, {
      khach_id: k,
      ghi_chu: `Giao trước Tết ${g}`,
      dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000, ghi_chu: `Đổi màu Đỏ ${t}` }],
    });
    const khac = await ban((await hang()).dv);
    expect(khac.id).not.toBe(p.id);
    const HD = 'chung-tu?loai=HD';
    await dung1(HD, 'tim_ma', p.ma, p.id, 'tim_ghi_chu');
    await dung1(HD, 'tim_doi_tac', `buoi ${b}`, p.id, 'tim_hang');
    await dung1(HD, 'tim_hang', `OC VIT ${a}`, p.id, 'tim_doi_tac');
    await dung1(HD, 'tim_lo', lo.toLowerCase(), p.id, 'tim_ma');
    await dung1(HD, 'tim_ghi_chu', `giao truoc tet ${g}`, p.id, 'tim_ghi_chu_hang');
    await dung1(HD, 'tim_ghi_chu_hang', `${t} đỏ`, p.id, 'tim_ghi_chu');
    const [d] = (await chu.get(`/api/chung-tu/${p.id}`)).dong;
    const tra = await chu.post('/api/tra-hang', {
      khoa_lap: khoa(),
      hoa_don_id: p.id,
      dong: [{ dong_goc_id: d.id, so_luong: 1, lo: [{ id: d.lo[0].id, so_luong: 1 }] }],
    });
    await dung1(HD, 'tim_phieu_lien_quan', tra.ma, p.id, 'tim_ma');
    await dung1('chung-tu?loai=TH', 'tim_phieu_lien_quan', p.ma, tra.id, 'tim_ma');
    await dung1('hang-hoa', 'tim_lo', lo.slice(0, 8), h.id, 'tim_ten');
  });
  it('gõ đủ mã thì thấy phiếu nằm ngoài kỳ đang chọn, kể cả bản đã sửa; gõ thiếu, mã loại khác, chi nhánh khác, phiếu người khác thì không', async () => {
    const h = await hang();
    const p = await ban(h.dv);
    const CU = 'tu=2020-01-01&den=2020-01-31';
    const tim = (q: string, n = chu, loai = 'HD') => ma(`chung-tu?loai=${loai}&${CU}&q=${encodeURIComponent(q)}`, n);
    expect(await tim('')).toEqual([]);
    for (const q of [p.ma, p.ma.toLowerCase(), ` ${p.ma} `]) expect(await tim(q), q).toEqual([p.id]);
    expect(await tim(p.ma.slice(0, -1))).toEqual([]);
    expect(await tim(p.ma, chu, 'TH')).toEqual([]);
    expect(await tim(p.ma, kia)).toEqual([]);
    expect(await tim(p.ma, thuNgan)).toEqual([]);
    // Ô lọc khác vẫn có hiệu lực: chỉ kỳ là được bỏ qua.
    expect(await ma(`chung-tu?loai=HD&${CU}&q=${p.ma}&trang_thai=huy`)).toEqual([]);
    // Khách cầm giấy in lần đầu, hóa đơn đã sửa sau đó: gõ mã trên giấy thì thấy cả bản đang dùng.
    const moi = await ban(h.dv, { thay_cho_id: p.id, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 10_000 }], thanh_toan: tm(20_000) });
    expect(moi.ma).toBe(`${p.ma}.01`);
    expect((await tim(p.ma)).sort()).toEqual([p.id, moi.id].sort());
    expect(await tim(moi.ma)).toEqual([moi.id]);
    // Phiếu mua dịch vụ có danh sách riêng, cũng mở sẵn ở Tháng này.
    const [chi] = await m.db.q<{ id: string }>(`select id from loai_thu_chi where chieu = 'chi' order by ten limit 1`);
    const dv = await chu.post('/api/dich-vu', {
      khoa_lap: khoa(),
      loai_thu_chi_id: chi!.id,
      nguoi: 'Thợ điện',
      tong: 5000,
      da_tra: 5000,
      cho_quy_am: true,
    });
    expect(await ma(`dich-vu?${CU}&q=${dv.ma}`)).toEqual([dv.id]);
    expect(await ma(`dich-vu?${CU}&q=${dv.ma.slice(0, -1)}`)).toEqual([]);
    expect(await ma(`dich-vu?${CU}&q=${dv.ma}`, kia)).toEqual([]);
    // Nơi bán đánh số hóa đơn giống kiểu mã phiếu của mình: gõ đủ số trên hóa đơn của họ vẫn ra phiếu.
    const so = `9${ma6()}`.replace(/\D/g, '7').padEnd(8, '3');
    const nhap = await chu.post('/api/nhap-hang', {
      khoa_lap: khoa(),
      hoan_thanh: true,
      so_ngoai: `PN${so}`,
      da_tra: 1,
      cho_quy_am: true,
      dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1 }],
    });
    expect(await tim(`pn${so}`, chu, 'PN')).toEqual([nhap.id]);
    expect(await tim(nhap.ma, chu, 'PN')).toEqual([nhap.id]);
    expect(await tim(`PN${so}`, kia, 'PN')).toEqual([]);
    const dv2 = await chu.post('/api/dich-vu', {
      khoa_lap: khoa(),
      loai_thu_chi_id: chi!.id,
      nguoi: 'Thợ điện',
      tong: 5000,
      da_tra: 5000,
      cho_quy_am: true,
      so_ngoai: `DV${so}`,
    });
    expect(await ma(`dich-vu?${CU}&q=DV${so}`)).toEqual([dv2.id]);
  });
  it('dấu % và gạch dưới là chữ thường, ô trống thì không lọc', async () => {
    const p = await ban((await hang()).dv, { ghi_chu: `Giảm 5% ${ma6()}` });
    expect(await ma('chung-tu?loai=HD&tim_ghi_chu=5%25')).toContain(p.id);
    expect(await ma('chung-tu?loai=HD&tim_ghi_chu=5_')).not.toContain(p.id);
    expect(await ma('chung-tu?loai=HD&tim_ghi_chu=%20')).toContain(p.id);
  });
  it('mã vận đơn; hàng theo mô tả; đối tác; sổ quỹ', async () => {
    const h = await taoHang(chu, `Máy ${ma6()}`, { gia_ban: 10_000, ton_dau: 5, mo_ta: `Dùng cho xe ${ma6()} nhẹ` });
    const mt = (await chu.get(`/api/hang-hoa/${h.id}`)).mo_ta;
    await dung1('hang-hoa', 'tim_ghi_chu', mt.toUpperCase(), h.id, 'tim_ten');
    const vd = `VD${ma6()}`;
    const p = await ban(h.dv, { giao: { nguoi_nhan: 'Người nhận', dia_chi: 'Số 1', phi: 0, thu_ho: false, ma_van_don: vd } });
    await dung1('chung-tu?loai=HD', 'tim_van_don', vd, p.id, 'tim_ma');
    const x = ma6();
    const k = await doiTac('khach', {
      email: `${x}@thu.test`,
      dia_chi: `Ngõ Hẹp ${x}`,
      ghi_chu: `Thích đồ rẻ ${x}`,
      ma_so_thue: `0${Date.now()}`.slice(0, 10),
    });
    const KH = 'doi-tac?loai=khach';
    await dung1(KH, 'tim_email', x, k, 'tim_mst');
    await dung1(KH, 'tim_dia_chi', `ngo hep ${x}`, k, 'tim_ghi_chu');
    await dung1(KH, 'tim_ghi_chu', `thich do re ${x}`, k, 'tim_email');
    const hd = await ban(h.dv, { khach_id: k });
    await dung1(KH, 'tim_phieu', hd.ma, k, 'tim_ghi_chu');
    const q = await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1000, dien_giai: `Bán giấy vụn ${x}` });
    await dung1('so-quy', 'tim_ghi_chu', `giay vun ${x}`, q.id, 'tim_noi_dung_ck');
    await dung1('so-quy', 'tim_ma', q.ma, q.id, 'tim_ghi_chu');
  });
  it('người không được xem đủ hồ sơ khách thì không dò được email, địa chỉ, mã số thuế', async () => {
    const [r] = await m.db.q<{ quyen: string[] }>(`select quyen from vai_tro where ma = 'ke_toan'`);
    const keToan = await m.vao('ketoan');
    const xem = r!.quyen.includes('khach.sua') || r!.quyen.includes('du_lieu.xuat');
    for (const o of ['tim_email', 'tim_dia_chi', 'tim_mst'])
      expect((await keToan.thu('GET', `/api/doi-tac?loai=khach&${o}=a`)).status, o).toBe(xem ? 200 : 403);
    await m.db.q(`update vai_tro set quyen = array_remove(array_remove(quyen, 'khach.sua'), 'du_lieu.xuat') where ma = 'ke_toan'`);
    try {
      const n = await m.vao('ketoan');
      for (const o of ['tim_email', 'tim_dia_chi', 'tim_mst']) expect((await n.thu('GET', `/api/doi-tac?loai=khach&${o}=a`)).status, o).toBe(403);
      expect((await n.thu('GET', '/api/doi-tac?loai=khach&tim_ghi_chu=a')).status).toBe(200);
    } finally {
      await m.db.q('update vai_tro set quyen = $1 where ma = $2', [r!.quyen, 'ke_toan']);
    }
  });
});

describe('xuất chi tiết từng dòng hàng', () => {
  it('đủ mọi dòng của các phiếu đang lọc, cộng lại đúng tiền hàng của phiếu', async () => {
    const [a, b] = [await hang(), await hang()];
    const g = ma6();
    const p = await ban(a.dv, {
      ghi_chu: g,
      dong: [
        { don_vi_id: a.dv, so_luong: 2, don_gia: 10_000, giam_gia: 1000 },
        { don_vi_id: b.dv, so_luong: 1.5, don_gia: 10_000, ghi_chu: 'Bọc kỹ' },
      ],
      thanh_toan: tm(34_000),
    });
    const r = await chu.get(`/api/chung-tu-dong?loai=HD&co=200&tim_ghi_chu=${g}`);
    expect(r.tong_so).toBe(2);
    expect(r.dong.map((d: D) => [d.ma, d.ma_hang, Number(d.so_luong), d.don_gia, d.giam_gia, d.thanh_tien, d.ghi_chu_hang])).toEqual([
      [p.ma, a.ma, 2, 10_000, 1000, 19_000, ''],
      [p.ma, b.ma, 1.5, 10_000, 0, 15_000, 'Bọc kỹ'],
    ]);
    expect(r.dong.every((d: D) => d.gia_tri_von !== undefined && d.nguoi_lap === 'chu')).toBe(true);
    const [het, tong] = [await chu.get('/api/chung-tu-dong?loai=HD&co=5000'), await chu.get('/api/chung-tu?loai=HD&trang_thai=hoan_thanh&co=1')];
    const cong = het.dong.filter((d: D) => d.trang_thai === 'hoan_thanh').reduce((s: number, d: D) => s + d.thanh_tien, 0);
    expect(cong).toBe(tong.tong.tien_hang);
    expect(het.dong.length).toBe(het.tong_so);
    const t2 = await chu.get('/api/chung-tu-dong?loai=HD&co=1&trang=2');
    expect(t2.dong[0].id).toBe(het.dong[1].id);
  });
  it('cần quyền xuất dữ liệu; không có quyền giá vốn thì không có cột giá vốn; phiếu kho không có cột tiền', async () => {
    expect((await thuNgan.thu('GET', '/api/chung-tu-dong?loai=HD')).status).toBe(403);
    const h = await hang();
    await chu.post('/api/xuat-huy', { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'Vỡ', dong: [{ don_vi_id: h.dv, so_luong: 1 }] });
    const [x] = await ds('chung-tu-dong?loai=XH');
    expect(x).toHaveProperty('gia_tri_von');
    for (const k of ['don_gia', 'thanh_tien', 'giam_gia', 'tien_thue']) expect(x).not.toHaveProperty(k);
    const [r] = await m.db.q<{ quyen: string[] }>(`select quyen from vai_tro where ma = 'kho'`);
    await m.db.q(`update vai_tro set quyen = array_append(array_remove(quyen, 'gia_von.xem'), 'du_lieu.xuat') where ma = 'kho'`);
    try {
      const n = await m.vao('thukho');
      const kq = await n.get('/api/chung-tu-dong?loai=XH');
      expect(kq.dong.every((d: D) => !('gia_tri_von' in d))).toBe(true);
      expect((await n.thu('GET', '/api/chung-tu-dong?loai=HD')).status).toBe(403);
    } finally {
      await m.db.q('update vai_tro set quyen = $1 where ma = $2', [r!.quyen, 'kho']);
    }
  });
  it('chi nhánh kia không thấy dòng nào của chi nhánh này', async () => {
    await ban((await hang()).dv);
    expect((await kia.get('/api/chung-tu-dong?loai=HD')).tong_so).toBe(0);
  });
});

describe('gộp đơn đặt hàng', () => {
  const dat = (k: string, dong: object[], o: object = {}, n = chu) => n.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k, dong, ...o });
  const gop = (don: string[], n = chu, khoa_lap = khoa()) => n.thu('POST', '/api/dat-hang/gop', { khoa_lap, don });
  const xem = (i: string, n = chu) => n.get(`/api/chung-tu/${i}`);
  const quy = async () =>
    await m.db.q(`select tai_khoan_id, sum(case chieu when 'thu' then so_tien else -so_tien end)::bigint as so from phieu_quy group by 1 order by 1`);
  const d = (dv: string, sl: number, gia = 10_000, giam = 0) => ({ don_vi_id: dv, so_luong: sl, don_gia: gia, giam_gia: giam });

  it('tổng tiền, giảm giá, cọc bằng các đơn cũ cộng lại; quỹ, nợ, tồn không đổi; đơn cũ hủy và ghi rõ gộp vào đâu', async () => {
    const [a, b, k] = [await hang(), await hang(), await doiTac('khach')];
    const x = await dat(k, [d(a.dv, 2), d(b.dv, 1.5, 10_000, 500)], { giam_gia: 700, coc: 5000, hen_ngay: '2030-05-02', ghi_chu: 'Sáng' });
    const y = await dat(k, [d(a.dv, 3)], { coc: 2000, phuong_thuc: 'chuyen_khoan', hen_ngay: '2030-05-01' });
    const z = await dat(k, [d(b.dv, 1)], { ghi_chu: 'Sáng' });
    const cu = await Promise.all([x, y, z].map((p) => xem(p.id)));
    const truoc = [
      await quy(),
      await ton(chu, a.id),
      (await chu.get(`/api/hang-hoa/${a.id}`)).dat_khach,
      (await m.db.q('select no from doi_tac where id = $1', [k]))[0],
    ];
    const r = await gop([z.id, x.id, y.id]);
    expect(r.status).toBe(200);
    const g = await xem(r.body.id);
    const cong = (o: string) => cu.reduce((s, p) => s + p[o], 0);
    expect(g).toMatchObject({
      trang_thai: 'cho',
      tong: cong('tong'),
      giam_gia: 700,
      da_tra: 7000,
      coc_con: 7000,
      hen_ngay: '2030-05-01',
      doi_tac_id: k,
    });
    expect(g.ghi_chu).toBe(`Gộp từ ${x.ma}, ${y.ma}, ${z.ma}. Sáng`);
    expect(g.dong.map((q: D) => [q.ma, Number(q.so_luong), q.giam_gia])).toEqual([[a.ma, 2, 0], [b.ma, 1.5, 500], [a.ma, 3, 0], [b.ma, 1, 0]]); // biome-ignore format: gọn
    expect(g.dong.reduce((s: number, q: D) => s + q.giam_phan_bo, 0)).toBe(700);
    const sau = [
      await quy(),
      await ton(chu, a.id),
      (await chu.get(`/api/hang-hoa/${a.id}`)).dat_khach,
      (await m.db.q('select no from doi_tac where id = $1', [k]))[0],
    ];
    expect(sau).toEqual(truoc);
    for (const p of [x, y, z]) expect(await xem(p.id)).toMatchObject({ trang_thai: 'huy', coc_con: 0, huy_ly_do: `Đã gộp vào đơn ${r.body.ma}` });
    // Giao trọn đơn đã gộp: cọc trừ hết vào hóa đơn.
    const hd = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      khach_id: k,
      don_dat_id: g.id,
      giam_gia: 700,
      dong: g.dong.map((q: D) => ({
        dong_dat_id: q.id,
        don_vi_id: q.don_vi_id,
        so_luong: Number(q.so_luong),
        don_gia: q.don_gia,
        giam_gia: q.giam_gia,
      })),
      thanh_toan: tm(g.tong - 7000),
    });
    expect(await xem(hd.id)).toMatchObject({ tong: g.tong, tru_coc: 7000, da_tra: g.tong });
    expect(await xem(g.id)).toMatchObject({ trang_thai: 'hoan_thanh', coc_con: 0 });
    expect((await ton(chu, a.id))[0]).toBe(95);
  });
  it('gửi hai lần cùng khóa thì chỉ gộp một lần; hai người bấm cùng lúc thì một người được', async () => {
    const [a, k] = [await hang(), await doiTac('khach')];
    const lap = async () => [(await dat(k, [d(a.dv, 1)], { coc: 1000 })).id, (await dat(k, [d(a.dv, 1)])).id] as string[];
    const [mot, kl] = [await lap(), khoa()];
    const [r1, r2] = [await gop(mot, chu, kl), await gop(mot, chu, kl)];
    expect(r2.body.id).toBe(r1.body.id);
    for (let i = 0; i < 10; i++) {
      const don = await lap();
      const r = await Promise.all([gop(don), gop([...don].reverse(), quanLy)]);
      expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
    }
  });
  it('gộp đúng lúc đang giao một đơn: hoặc giao, hoặc gộp, không cả hai', async () => {
    const [a, k] = [await hang(), await doiTac('khach')];
    for (let i = 0; i < 10; i++) {
      const [x, y] = [await dat(k, [d(a.dv, 1)], { coc: 1000 }), await dat(k, [d(a.dv, 1)])];
      const [dong] = (await xem(x.id)).dong;
      const giao = chu.thu('POST', '/api/ban-hang', {
        khoa_lap: khoa(),
        khach_id: k,
        don_dat_id: x.id,
        dong: [{ dong_dat_id: dong.id, don_vi_id: a.dv, so_luong: 1, don_gia: 10_000 }],
        thanh_toan: tm(9000),
      });
      const [g, b] = await Promise.all([gop([x.id, y.id], quanLy), giao]);
      expect([g.status, b.status].sort()).toEqual([200, 409]);
    }
  });
  it('tiền chuyển khoản đã khớp đi theo đơn mới', async () => {
    await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'Nhận cọc', so_tai_khoan: '0011223344' });
    biMat((await chu.post('/api/tien-ve/cau-hinh/khoa')).khoa);
    await chu.put('/api/tien-ve/cau-hinh', { kenh: 'sms', nguoi_gui: ['Vietcombank'], khong_theo_doi: [], cho_phut: 15 });
    const tk = (await chu.get('/api/tai-khoan-quy')).find((t: D) => t.ten === 'Nhận cọc').id;
    const [a, k] = [await hang(), await doiTac('khach')];
    const x = await dat(k, [d(a.dv, 10)], { coc: 40_000, phuong_thuc: 'chuyen_khoan', tai_khoan_id: tk });
    const y = await dat(k, [d(a.dv, 1)]);
    const daVe = async (i: string) => (await xem(i)).quy.filter((q: D) => q.chieu === 'thu' && !q.da_huy).map((q: D) => q.da_ve);
    const tin = await chu.post('/api/tien-ve/dan', { tin: `SD TK 0011223344 +40,000VND luc 22-12-2026 10:20:30. SD 1,234,567VND. Ref ${x.ma}` });
    expect(tin.ket_qua).toBe('da_ghi');
    expect(await daVe(x.id)).toEqual([40_000]);
    const g = await gop([x.id, y.id]);
    expect(await daVe(g.body.id)).toEqual([40_000]);
    expect(await m.db.q(`select 1 from khop_tien k join tien_ve v on v.id = k.tien_ve_id join phieu_quy p on p.id = k.phieu_id where k.go_luc is null and not p.da_huy group by v.id having sum(k.so_tien) > v.so_tien`)).toEqual([]); // biome-ignore format: gọn
  });
  it('tiền về sau khi đã gộp, nội dung ghi mã đơn cũ: khớp vào đơn mới, gộp hai tầng cũng vậy', async () => {
    await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'Tin tới trễ', so_tai_khoan: '0099887766' });
    biMat((await chu.post('/api/tien-ve/cau-hinh/khoa')).khoa);
    await chu.put('/api/tien-ve/cau-hinh', { kenh: 'sms', nguoi_gui: ['Vietcombank'], khong_theo_doi: [], cho_phut: 15 });
    const tk = (await chu.get('/api/tai-khoan-quy')).find((t: D) => t.ten === 'Tin tới trễ').id;
    const [a, k] = [await hang(), await doiTac('khach')];
    const ck = { phuong_thuc: 'chuyen_khoan', tai_khoan_id: tk };
    const x = await dat(k, [d(a.dv, 10)], { coc: 41_000, ...ck });
    const y = await dat(k, [d(a.dv, 10)], { coc: 42_000, ...ck });
    const z = await dat(k, [d(a.dv, 1)]);
    const tang1 = await gop([x.id, y.id]);
    const daVe = async (i: string) =>
      Object.fromEntries((await xem(i)).quy.filter((q: D) => q.chieu === 'thu' && !q.da_huy).map((q: D) => [q.so_tien, q.da_ve]));
    const tin = (so: string, ma: string, gio: string) =>
      chu.post('/api/tien-ve/dan', { tin: `SD TK 0099887766 +${so}VND luc 22-12-2026 ${gio}. SD 1,234,567VND. Ref ${ma}` });
    expect((await tin('41,000', x.ma, '11:20:30')).khop).toBe(tang1.body.ma);
    expect(await daVe(tang1.body.id)).toEqual({ 41000: 41_000, 42000: 0 });
    const tang2 = await gop([tang1.body.id, z.id]);
    expect(await daVe(tang2.body.id)).toEqual({ 41000: 41_000, 42000: 0 });
    expect((await tin('42,000', y.ma, '11:21:30')).khop).toBe(tang2.body.ma);
    expect(await daVe(tang2.body.id)).toEqual({ 41000: 41_000, 42000: 42_000 });
    // Đơn mới cũng hủy rồi thì mới nhắc trả lại tiền.
    await chu.post(`/api/chung-tu/${tang2.body.id}/huy`, { ...HUY, cho_quy_am: true });
    expect((await tin('43,000', x.ma, '11:22:30')).chua_khop).toMatch(/đã hủy/);
  });
  it('nơi giao: giống nhau hoặc chỉ một đơn ghi thì giữ, khác nhau thì không gộp', async () => {
    const [a, k] = [await hang(), await doiTac('khach')];
    const noi = (dia_chi: string) => ({ giao_dat: { nguoi_nhan: 'Người nhận', sdt: '0900000001', dia_chi } });
    const tao = async (o: object = {}) => (await dat(k, [d(a.dv, 1)], o)).id as string;
    const khac = await gop([await tao(noi('Ngõ Một')), await tao(noi('Ngõ Hai'))]);
    expect([khac.status, khac.body.loi]).toEqual([409, expect.stringContaining('nơi giao')]);
    const r = await gop([await tao(), await tao(noi('Ngõ Một')), await tao(noi('Ngõ Một'))]);
    expect(r.status).toBe(200);
    expect((await xem(r.body.id)).giao_dat).toMatchObject({ dia_chi: 'Ngõ Một', nguoi_nhan: 'Người nhận' });
  });
  it('cọc tiền mặt đang ở ca thu ngân: chủ gộp thì hai ca không đổi', async () => {
    const [a, k] = [await hang(), await doiTac('khach')];
    await thuNgan.post('/api/ca', { tien_dau_ca: 50_000 });
    await chu.post('/api/ca', { tien_dau_ca: 100_000 });
    const phaiCo = async (n: Nguoi) => Number((await n.get('/api/ca')).dang.tien_phai_co);
    try {
      const [x, y] = [await dat(k, [d(a.dv, 1)], { coc: 3000 }, thuNgan), await dat(k, [d(a.dv, 1)], { coc: 4000 })];
      const truoc = [await phaiCo(thuNgan), await phaiCo(chu)];
      expect(truoc).toEqual([53_000, 104_000]);
      const g = await gop([x.id, y.id]);
      expect([await phaiCo(thuNgan), await phaiCo(chu)]).toEqual(truoc);
      await chu.post(`/api/chung-tu/${g.body.id}/huy`, HUY);
      expect([await phaiCo(thuNgan), await phaiCo(chu)]).toEqual([50_000, 100_000]);
    } finally {
      for (const n of [thuNgan, chu]) await n.post('/api/ca/ket', { tien_dem: 0, ly_do: 'Thử' });
    }
  });
  it('không gộp: khác khách, một đơn, đơn tạm, đã giao một phần, đã hủy, đơn chi nhánh khác, đơn của người khác, hóa đơn', async () => {
    const [a, k, k2] = [await hang(), await doiTac('khach'), await doiTac('khach')];
    const x = await dat(k, [d(a.dv, 2)]);
    const tu = async (o: object = {}, khach = k, n = chu) => (await dat(khach, [d(a.dv, 2)], o, n)).id as string;
    const phan = await tu();
    const [dong] = (await xem(phan)).dong;
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: k, don_dat_id: phan, dong: [{ dong_dat_id: dong.id, don_vi_id: a.dv, so_luong: 1, don_gia: 10_000 }], thanh_toan: tm(10_000) }); // biome-ignore format: gọn
    const huy = await tu();
    await chu.post(`/api/chung-tu/${huy}/huy`, HUY);
    for (const [kia1, st] of [
      [await tu({}, k2), 409],
      [x.id, 400],
      [await tu({ hoan_thanh: false }), 409],
      [phan, 409],
      [huy, 409],
      [(await ban(a.dv)).id, 404],
      [khoa(), 404],
    ] as const)
      expect((await gop([x.id, kia1])).status).toBe(st);
    expect((await gop([x.id, await tu()], kia)).status).toBe(404);
    expect((await gop([x.id, await tu()], thuNgan)).status).toBe(403);
    expect((await gop([await tu({}, k, thuNgan), await tu({}, k, thuNgan2)], thuNgan)).status).toBe(403);
    expect((await gop([await tu({}, k, thuNgan), await tu({}, k, thuNgan)], thuNgan)).status).toBe(200);
    expect((await gop([x.id, await tu()], thuKho)).status).toBe(403);
    expect((await xem(x.id)).trang_thai).toBe('cho');
  });
});

describe('làm nhiều dòng một lần', () => {
  it('đổi người bán của nhiều hóa đơn: hóa đơn vướng thì để nguyên và nói rõ', async () => {
    const h = await hang();
    const [a, b, c] = [await ban(h.dv, { ghi_chu: 'Giữ ghi chú' }), await ban(h.dv), await ban(h.dv)];
    await chu.post(`/api/chung-tu/${c.id}/huy`, HUY);
    const r = await chu.post('/api/hoa-don/nguoi-ban', { hoa_don: [a.id, b.id, c.id, a.id], nguoi_ban_id: id.thungan });
    expect(r).toMatchObject({ so_phieu: 2, bo_qua: [{ ten: c.ma }] });
    for (const p of [a, b]) expect((await chu.get(`/api/chung-tu/${p.id}`)).nguoi_ban).toBe('thungan');
    expect((await chu.get(`/api/chung-tu/${a.id}`)).ghi_chu).toBe('Giữ ghi chú');
    expect((await chu.get(`/api/chung-tu/${c.id}`)).nguoi_ban).toBe('chu');
    const doi = (n: Nguoi, hoa_don: string[], nguoi_ban_id = id.chu) => n.thu('POST', '/api/hoa-don/nguoi-ban', { hoa_don, nguoi_ban_id });
    expect((await doi(thuNgan, [a.id])).status).toBe(403);
    expect((await doi(chu, [c.id])).status).toBe(409);
    expect((await doi(kia, [a.id])).status).toBe(409);
    expect((await doi(chu, [])).status).toBe(400);
    expect((await chu.get(`/api/chung-tu/${a.id}`)).nguoi_ban).toBe('thungan');
  });
  it('giao nhiều khách cho một người phụ trách, bỏ người phụ trách', async () => {
    const [a, b, ncc] = [await doiTac('khach'), await doiTac('khach'), await doiTac('ncc')];
    const giao = (n: Nguoi, khach: string[], phu_trach_id: string | null) => n.thu('POST', '/api/doi-tac/phu-trach', { khach, phu_trach_id });
    expect((await giao(chu, [a, b, ncc, a], id.thungan!)).body).toEqual({ so_khach: 2 });
    const ai = async (i: string) => (await ds(`doi-tac?loai=khach&id=${i}`))[0]!.phu_trach;
    expect([await ai(a), await ai(b)]).toEqual(['thungan', 'thungan']);
    expect((await m.db.q('select phu_trach_id from doi_tac where id = $1', [ncc]))[0]!.phu_trach_id).toBe(null);
    expect((await giao(kia, [a], null)).body).toEqual({ so_khach: 0 });
    expect((await giao(chu, [a], khoa())).status).toBe(400);
    expect((await giao(thuKho, [a], null)).status).toBe(403);
    expect((await giao(chu, [a], null)).body).toEqual({ so_khach: 1 });
    expect([await ai(a), await ai(b)]).toEqual([null, 'thungan']);
  });
});

describe('lô, serial của một mặt hàng', () => {
  it('hàng đã qua hơn 2.000 serial: xem tất cả thì cái còn trong kho và cái mới nhất luôn có mặt, chỉ bớt cái cũ đã hết', async () => {
    const h = await hang({ ton_dau: 0, gia_von_dau: 0, theo_doi: 'serial' });
    const nhap = (so_lo: string) =>
      chu.post('/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, cho_quy_am: true, da_tra: 6000, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 6000, lo: [{ so_lo, so_luong: 1 }] }] }); // biome-ignore format: gọn
    await nhap('CŨ CÒN');
    await m.db.q(`update lo_hang set tao_luc = now() - interval '2 days' where hang_hoa_id = $1`, [h.id]);
    await m.db.q(
      `insert into lo_hang (hang_hoa_id, so_lo, tao_luc) select $1, 'HẾT ' || i, now() - interval '1 day' + i * interval '1 second' from generate_series(1, 2005) i`,
      [h.id],
    );
    await nhap('MỚI');
    const lo = async (q = '') => ((await chu.get(`/api/hang-hoa/${h.id}/lo${q}`)) as D[]).map((l) => l.so_lo);
    expect(await lo()).toEqual(['CŨ CÒN', 'MỚI']);
    const het = await lo('?tat_ca=1');
    expect([het.length, het[0], het.at(-2), het.at(-1)]).toEqual([2000, 'CŨ CÒN', 'HẾT 2005', 'MỚI']);
    expect(het).not.toContain('HẾT 1');
  });
  it('hàng còn hơn 2.000 lô trong kho: lô gần hết hạn nhập từ lâu vẫn có mặt và đứng đầu, chỉ bớt lô không ghi hạn dùng', async () => {
    const h = await hang({ ton_dau: 0, gia_von_dau: 0, theo_doi: 'lo' });
    const nhap = (lo: D[]) =>
      chu.post('/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, cho_quy_am: true, da_tra: lo.length * 100, dong: [{ don_vi_id: h.dv, so_luong: lo.length, don_gia: 100, lo: lo.map((l) => ({ ...l, so_luong: 1 })) }] }); // biome-ignore format: gọn
    await nhap([{ so_lo: 'GẦN HẠN', han_dung: '2099-01-01' }, { so_lo: 'CŨ KHÔNG HẠN' }]);
    await m.db.q(`update lo_hang set tao_luc = now() - interval '2 days' where hang_hoa_id = $1`, [h.id]);
    for (const dau of ['A', 'B'])
      await nhap(Array.from({ length: 1000 }, (_, i) => ({ so_lo: `${dau}${i}`, han_dung: dau === 'A' ? '2099-02-01' : undefined })));
    const lo = ((await chu.get(`/api/hang-hoa/${h.id}/lo`)) as D[]).map((l) => l.so_lo);
    expect([lo.length, lo[0], lo.includes('CŨ KHÔNG HẠN')]).toEqual([2000, 'GẦN HẠN', false]);
  });
});
