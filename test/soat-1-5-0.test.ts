// Soát các luồng tiền, kho, nợ, quỹ, điểm, lương thêm ở bản 1.5.0: tranh nhau, hủy, sửa, khóa sổ, quyền, và mọi báo cáo cùng một số.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { dung, HUY, homNay, khoa, kiemSo, type May, type Nguoi, taoHang, tm } from './giup.ts';

let m: May;
let chu: Nguoi;
let chuB: Nguoi;
let thuNgan: Nguoi;
let thuKho: Nguoi;
let so = 0;
const hd = (dong: object[], o: object = {}) => ({ khoa_lap: khoa(), dong, ...o });
const d1 = (h: { dv: string }, so_luong: number, don_gia: number, o: object = {}) => ({ don_vi_id: h.dv, so_luong, don_gia, ...o });
const qua = (h: { dv: string }, sl: number, gia: number, id: string) => d1(h, sl, gia, { giam_gia: sl * gia, qua_km_id: id });
const hang = (o: object = {}) => taoHang(chu, `Hàng ${++so}`, { gia_ban: 10_000, ton_dau: 100, gia_von_dau: 6000, ...o });
const them = (loai: string, o: object = {}): Promise<{ id: string; ma: string }> => chu.post('/api/doi-tac', { loai, ten: `${loai} ${++so}`, ...o });
const xem = (id: string, ai = chu) => ai.get(`/api/chung-tu/${id}`);
const no = async (id: string) => (await m.db.q<{ no: number }>('select no from doi_tac where id = $1', [id]))[0]!.no;
const taoKm = (o: object) => chu.post('/api/khuyen-mai', { ten: `CT ${++so}`, pham_vi: 'hoa_don', tu_ngay: homNay(), den_ngay: homNay(), ...o });
const ngungKm = () => m.db.q('update khuyen_mai set hoat_dong = false');
const taoDot = (o: object = {}) => chu.post('/api/voucher/dot', { ten: `Đợt ${++so}`, giam: 10_000, den_ngay: homNay(), so_luong: 3, ...o });
const vc = async (ma: string) => (await m.db.q('select * from voucher where ma = $1', [ma]))[0]!;
const idNguoi = async (ten: string) => (await m.db.q<{ id: string }>('select id from nguoi_dung where ten = $1', [ten]))[0]!.id;
const sach = async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
};
/** Giữ một dòng để lệnh khác phải chờ, chạy `giua` trong lúc đó, rồi thả. */
const giu = async <T>(sql: string, ts: unknown[], giua: () => Promise<T>) => {
  let tha = () => {};
  const cho = new Promise<void>((r) => (tha = r));
  let daKhoa = () => {};
  const xong = new Promise<void>((r) => (daKhoa = r));
  const g = m.db.tx(async (t) => {
    await t.q(sql, ts);
    daKhoa();
    await cho;
  });
  await xong;
  try {
    return await giua();
  } finally {
    tha();
    await g;
  }
};
const nghi = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  m = await dung();
  await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten = 'chu'`, [m.b]);
  [chu, chuB, thuNgan, thuKho] = [await m.vao('chu'), await m.vao('chu', m.b), await m.vao('thungan'), await m.vao('thukho')];
});
afterAll(async () => {
  await sach();
  await m.don();
});

describe('voucher', () => {
  it.skipIf(!process.env.TEST_DATABASE_URL)('hủy một mã đúng lúc mã đang được bán: tiền và mã vẫn khớp', async () => {
    const d = await taoDot({ so_luong: 2 });
    const id = (await vc(d.ma[0])).id;
    // Giữ bộ đếm số phiếu thu: lần bán đã cầm mã, còn chờ ghi quỹ.
    let ban!: Promise<{ status: number }>;
    let huy!: Promise<{ status: number }>;
    await m.db.q(`insert into bo_dem (loai, so) values ('PT', 0) on conflict do nothing`);
    await giu(`select 1 from bo_dem where loai = 'PT' for update`, [], async () => {
      ban = chu.thu('POST', '/api/voucher/phat-hanh', { dot_id: d.id, so_luong: 2, gia_ban: 5000 });
      await nghi(300);
      huy = chu.thu('POST', `/api/voucher/${id}/huy`, {});
      await nghi(300);
    });
    expect([(await ban).status, (await huy).status]).toEqual([200, 200]);
    expect((await m.db.q('select hoat_dong from voucher where dot_id = $1', [d.id])).map((v) => v.hoat_dong)).toEqual([false, false]);
    await sach();
  });

  it('voucher tặng kèm hóa đơn không dùng cho chính hóa đơn đó; hủy, sửa lúc nào cũng được', async () => {
    const h = await hang({ gia_ban: 100_000 });
    const k = await them('khach');
    const d = await taoDot({ giam: 30_000 });
    await taoKm({ hinh_thuc: 'tang_voucher', bac: [{ tien_tu: 100_000, dot_id: d.id }] });
    const x = await chu.post('/api/ban-hang', hd([d1(h, 1, 100_000)], { khach_id: k.id, thanh_toan: tm(100_000) }));
    const ma = x.voucher_tang[0].ma;
    const y = await chu.thu('POST', '/api/ban-hang', hd([d1(h, 1, 100_000)], { khach_id: k.id, voucher: ma, giam_gia: 30_000, thanh_toan: tm(70_000), thay_cho_id: x.id })); // biome-ignore format: gọn
    expect(y.status).toBe(409);
    await chu.post(`/api/chung-tu/${x.id}/huy`, HUY);
    await ngungKm();
    await sach();
  });

  /** Một đợt voucher 30.000 tặng kèm hóa đơn từ 100.000; khách mua hai món 100.000 và được tặng một mã. */
  const muaDuocTang = async (tien_tu = 100_000) => {
    const [h, k] = [await hang({ gia_ban: 100_000 }), await them('khach')];
    const dot = await taoDot({ giam: 30_000, so_luong: 5 });
    await taoKm({ hinh_thuc: 'tang_voucher', bac: [{ tien_tu, dot_id: dot.id }] });
    const x = await chu.post('/api/ban-hang', hd([d1(h, 2, 100_000)], { khach_id: k.id, thanh_toan: tm(200_000) }));
    const ma = x.voucher_tang[0].ma as string;
    const dong = (await xem(x.id)).dong[0].id as string;
    const tra = (sl: number) => chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: x.id, dong: [{ dong_goc_id: dong, so_luong: sl }] });
    const lan2 = (o: object = {}) => hd([d1(h, 1, 100_000)], { khach_id: k.id, voucher: ma, giam_gia: 30_000, thanh_toan: tm(70_000), ...o });
    const dung = () => chu.thu('POST', '/api/ban-hang', lan2());
    const tang = async () => (await xem(x.id)).voucher_tang[0];
    const tra1 = async () => (await chu.thu('GET', `/api/voucher/tra?ma=${ma}`)).status;
    return { x, ma, dong, tra, lan2, dung, tang, tra1 };
  };
  it('khách trả hàng: hóa đơn còn đủ mức thì voucher tặng kèm còn dùng được, hết đủ mức thì không; hủy phiếu trả thì dùng lại được', async () => {
    const { ma, x, tra, dung, tang, tra1 } = await muaDuocTang();
    await tra(1); // còn 100.000, vừa đủ mức
    expect([await tra1(), (await tang()).het_vi_tra]).toEqual([200, false]);
    const t2 = await tra(1);
    expect([await tra1(), (await tang()).het_vi_tra]).toEqual([409, true]);
    const r = await dung();
    expect([r.status, r.body.loi]).toEqual([409, expect.stringContaining(ma)]);
    expect((await chu.get(`/api/voucher?q=${ma}`)).dong[0]).toMatchObject({ tang_kem: x.ma, kem_da_tra: true });
    await chu.post(`/api/chung-tu/${t2.id}/huy`, HUY);
    expect([await tra1(), (await tang()).het_vi_tra, (await dung()).status]).toEqual([200, false, 200]);
    // Voucher đã dùng rồi thì vẫn nhận trả hàng; hóa đơn cũ ghi rõ mã đã dùng ở đâu, hóa đơn đã dùng nó vẫn sửa được.
    await tra(1);
    expect(await tang()).toMatchObject({ da_dung: true, het_vi_tra: false, dung_o: expect.stringMatching(/^HD/) });
    const dungO = (await m.db.q<{ id: string }>('select chung_tu_id as id from voucher where ma = $1', [ma]))[0]!.id;
    const cu = await xem(dungO);
    expect((await chu.thu('POST', '/api/ban-hang', hd([{ don_vi_id: cu.dong[0].don_vi_id, so_luong: 1, don_gia: 100_000 }], { khach_id: cu.doi_tac_id, voucher: ma, giam_gia: 30_000, thanh_toan: tm(70_000), thay_cho_id: dungO }))).status).toBe(200); // biome-ignore format: gọn
    await ngungKm();
    await sach();
  });
  it('đổi hàng: trả hết hàng cũ thì hóa đơn mới không dùng được voucher tặng kèm hóa đơn cũ', async () => {
    const { x, dong, lan2 } = await muaDuocTang();
    const doi = (sl: number) =>
      chu.thu('POST', '/api/doi-hang', { tra: { khoa_lap: khoa(), hoa_don_id: x.id, dong: [{ dong_goc_id: dong, so_luong: sl }] }, ban: lan2({ thanh_toan: [] }), chenh: 70_000 - sl * 100_000 }); // biome-ignore format: gọn
    const l = await doi(2);
    expect([l.status, l.body.loi, (await xem(x.id)).tra.length]).toEqual([409, expect.stringContaining('voucher này không dùng được'), 0]);
    const r = await doi(1);
    expect([r.status, r.body.loi]).toEqual([200, undefined]);
    await ngungKm();
    await sach();
  });
  it('chương trình đổi mức hoặc đã xóa sau ngày bán: còn giữ hàng thì voucher vẫn dùng được, trả hết thì không', async () => {
    const { tra, tra1 } = await muaDuocTang();
    await m.db.q(`update khuyen_mai set bac = jsonb_set(bac, '{0,tien_tu}', '900000') where hoat_dong and hinh_thuc = 'tang_voucher'`);
    await tra(1);
    expect(await tra1()).toBe(200);
    await tra(1);
    expect(await tra1()).toBe(409);
    await ngungKm();
    await sach();
  });
  it.skipIf(!process.env.TEST_DATABASE_URL)('trả hàng đúng lúc máy khác đang dùng voucher tặng kèm: chỉ một thứ tự, sổ vẫn khớp', async () => {
    const { ma, tra, dung } = await muaDuocTang();
    let t!: Promise<unknown>;
    let d!: Promise<{ status: number }>;
    await giu('select 1 from voucher where ma = $1 for update', [ma], async () => {
      t = tra(2);
      await nghi(300);
      d = dung();
      await nghi(300);
    });
    await t;
    expect((await d).status).toBe(409);
    await ngungKm();
    await sach();
  });
});

describe('khuyến mại', () => {
  it('giảm ít hơn mức của chương trình vẫn tính là một lần dùng của khách', async () => {
    const h = await hang();
    const k = await them('khach');
    const ban = (giam: object) => thuNgan.thu('POST', '/api/ban-hang', hd([d1(h, 1, 10_000, giam)], { khach_id: k.id, thanh_toan: tm(9001) }));
    await taoKm({ pham_vi: 'hang', hang_hoa_id: h.id, muc: 10, so_lan_khach: 1 });
    expect([(await ban({ giam_gia: 999 })).status, (await ban({ giam_gia: 999 })).status]).toEqual([200, 403]);
    await ngungKm();
    const k2 = await them('khach');
    await taoKm({ muc: 10, so_lan_khach: 1 });
    const banHd = () => thuNgan.thu('POST', '/api/ban-hang', hd([d1(h, 1, 10_000)], { giam_gia: 999, khach_id: k2.id, thanh_toan: tm(9001) }));
    expect([(await banHd()).status, (await banHd()).status]).toEqual([200, 403]);
    await ngungKm();
  });

  it('chương trình, hoa hồng của nhóm hàng tính cả nhóm con; mức của nhóm gần nhất được dùng', async () => {
    const cha = await chu.post('/api/nhom-hang', { ten: 'Sữa' });
    const con = await chu.post('/api/nhom-hang', { ten: 'Sữa bột', cha_id: cha.id });
    const chau = await chu.post('/api/nhom-hang', { ten: 'Sữa bột trẻ em', cha_id: con.id });
    const h = await hang({ nhom_id: chau.id });
    const h2 = await hang({ nhom_id: con.id });
    await taoKm({ pham_vi: 'nhom', nhom_id: cha.id, muc: 10 });
    const r = await thuNgan.thu('POST', '/api/ban-hang', hd([d1(h, 1, 10_000, { giam_gia: 1000 })], { thanh_toan: tm(9000) }));
    expect(r.status).toBe(200);
    expect((await xem(r.body.id)).khuyen_mai).toMatch(/^CT/);
    await ngungKm();
    const b = await chu.post('/api/hoa-hong', { ten: 'Theo nhóm', muc_chung: 0, dong: [{ nhom_id: cha.id, kieu: 'phan_tram', muc: 10 }, { nhom_id: con.id, kieu: 'tien', muc: 700 }] }); // biome-ignore format: gọn
    expect(await chu.get(`/api/hoa-hong/gia?nhom=${cha.id}`)).toMatchObject({ so_hang: 2, gia_ban: 10_000 });
    const nv = await idNguoi('thungan2');
    await chu.put(`/api/nhan-vien/${nv}/muc`, { muc_luong: 0, loai_luong: 'cong', bang_hoa_hong_id: b.id });
    await chu.post('/api/ban-hang', hd([d1(h2, 2, 10_000), d1(h, 1, 10_000)], { nguoi_ban_id: nv, thanh_toan: tm(30_000) }));
    const l = await chu.get(`/api/nhan-vien/luong?thang=${homNay().slice(0, 7)}`);
    expect(JSON.stringify(l)).toContain('"hoa_hong":2100');
  });

  it('hoa hồng tiền cố định mỗi món không tính cho hàng tặng, kể cả sau khi trả hàng', async () => {
    const [h, q] = [await hang(), await hang()];
    const nv = await idNguoi('thungan');
    const b = await chu.post('/api/hoa-hong', { ten: 'Theo món', muc_chung: 0, dong: [h, q].map((x) => ({ hang_hoa_id: x.id, kieu: 'tien', muc: 500 })) }); // biome-ignore format: gọn
    await chu.put(`/api/nhan-vien/${nv}/muc`, { muc_luong: 0, loai_luong: 'cong', bang_hoa_hong_id: b.id });
    const hh = async () => {
      const l = await chu.get(`/api/nhan-vien/luong?thang=${homNay().slice(0, 7)}`);
      return (l as { id: string; hoa_hong: number }[]).find((x) => x.id === nv)?.hoa_hong ?? 0;
    };
    const km = await taoKm({ hinh_thuc: 'tang_hang', bac: [{ tien_tu: 20_000, qua: [q.dv] }] });
    const x = await thuNgan.post('/api/ban-hang', hd([d1(h, 2, 10_000), qua(q, 1, 10_000, km.id)], { thanh_toan: tm(20_000) }));
    expect(await hh()).toBe(1000);
    const p = await xem(x.id);
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: x.id, dong: p.dong.map((d: { id: string }) => ({ dong_goc_id: d.id, so_luong: 1 })), hoan_tien: 10_000 }); // biome-ignore format: gọn
    expect(await hh()).toBe(500);
    await ngungKm();
  });
});

describe('quyền xem', () => {
  it('người không xem được giá vốn không suy ra được giá trị phiếu kho từ ô nào của danh sách, chi tiết, dòng tổng', async () => {
    const h = await hang({ gia_von_dau: 6543 });
    const phieu = (o: object) => ({ khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: h.dv, so_luong: 1 }], ...o });
    const ds = [
      await chu.post('/api/chuyen-hang', phieu({ chi_nhanh_den_id: m.b })),
      await chu.post('/api/xuat-huy', phieu({ ly_do: 'Vỡ' })),
      await chu.post('/api/kiem-kho', phieu({ dong: [{ don_vi_id: h.dv, so_luong: 97, ton_luc_dem: 98 }] })),
    ];
    // Mã sinh ngẫu nhiên có thể tình cờ chứa dãy số này nên bỏ ra trước khi tìm.
    for (const u of ['CH', 'XH', 'KK'].map((l) => `/api/chung-tu?loai=${l}`).concat(ds.map((p) => `/api/chung-tu/${p.id}`)))
      expect(JSON.stringify(await thuKho.get(u)).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ''), u).not.toContain('6543');
  });

  it('số điện thoại nhà cung cấp trên phiếu mua dịch vụ che như ở danh sách nhà cung cấp', async () => {
    const n = await them('ncc', { sdt: '0944000444' });
    const [l] = (await chu.get('/api/loai-thu-chi')).filter((x: { chieu: string }) => x.chieu === 'chi');
    const p = await chu.post('/api/dich-vu', { khoa_lap: khoa(), loai_thu_chi_id: l.id, doi_tuong: 'ncc', nguoi_id: n.id, tong: 5000, da_tra: 0 });
    for (const u of ['/api/doi-tac?loai=ncc', '/api/dich-vu', `/api/chung-tu/${p.id}`]) {
      expect(JSON.stringify(await thuKho.get(u)), u).not.toContain('0944000444');
      expect(JSON.stringify(await chu.get(u)), u).toContain('0944000444');
    }
  });
});

it('khách yêu cầu xóa dữ liệu: tên, số, địa chỉ không còn ở bảng nào sau mọi luồng mới', async () => {
  const ten = 'Lê Thị Quên Hẳn';
  const noi = { nguoi_nhan: ten, sdt: '0977000777', dia_chi: 'Hẻm Quên Hẳn', khu_vuc: 'Tỉnh Quên Hẳn', phuong_xa: 'Xã Quên Hẳn' };
  const k = await them('khach', { ten, sdt: '0977000777', dia_chi: 'Hẻm Quên Hẳn' });
  const h = await hang();
  const n = await them('ncc');
  await chu.post(`/api/doi-tac/${k.id}/cung-la`, { ncc_id: n.id });
  await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 2000, dien_giai: 'Thu lẻ', doi_tuong: 'khach', nguoi_id: k.id });
  const d = await taoDot();
  await chu.post('/api/voucher/phat-hanh', { dot_id: d.id, so_luong: 1, khach_id: k.id, gia_ban: 5000 });
  const dh = await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k.id, dong: [d1(h, 2, 10_000)], coc: 500, giao_dat: noi });
  expect((await xem(dh.id)).giao_dat?.nguoi_nhan).toBe(ten);
  const x = await chu.post('/api/ban-hang', hd([d1(h, 2, 10_000)], { khach_id: k.id, thanh_toan: tm(20_000), giao: noi }));
  const y = await chu.post('/api/ban-hang', hd([d1(h, 1, 10_000)], { khach_id: k.id, thanh_toan: tm(10_000), giao: noi, thay_cho_id: x.id }));
  await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: y.id, dong: [{ dong_goc_id: (await xem(y.id)).dong[0].id, so_luong: 1 }], hoan_tien: 10_000 }); // biome-ignore format: gọn
  await chu.post(`/api/doi-tac/${k.id}/xoa-du-lieu`, {});
  for (const { t } of await m.db.q<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public'`))
    expect(await m.db.q(`select x::text as x from ${t} x where x::text ~* 'Quên Hẳn|quen han|0977000777' limit 1`), t).toEqual([]);
});

/** Số giả ngẫu nhiên có hạt giống, để lần nào chạy cũng ra đúng chuỗi lệnh đó. */
const ngau = (hat: number) => () => {
  hat = (hat * 1103515245 + 12345) % 2147483648;
  return hat / 2147483648;
};
/**
 * Của cải của cả cửa hàng: quỹ, kho, hàng đang trên đường, khách nợ, trừ nợ nhà cung cấp và tiền cọc đang giữ.
 * Trả nhập theo giá mua mà kho ra theo giá vốn bình quân: phần chênh không vào kết quả kinh doanh nên bỏ ra.
 */
const cuaCai = async () =>
  Number(
    (
      await m.db.q(`select (select coalesce(sum(case chieu when 'thu' then so_tien else -so_tien end), 0) from phieu_quy)
        + (select coalesce(sum(gia_tri), 0) from ton_kho)
        + (select coalesce(sum(d.gia_tri_von), 0) from chung_tu_dong d join chung_tu c on c.id = d.chung_tu_id where c.loai = 'CH' and c.trang_thai = 'dang_chuyen')
        + (select coalesce(sum(case loai when 'khach' then no else -no end), 0) from doi_tac)
        - (select coalesce(sum(coc_con), 0) from chung_tu where loai = 'DH')
        - (select coalesce(sum(c.tong), 0) - coalesce(sum((select sum(d.gia_tri_von) from chung_tu_dong d where d.chung_tu_id = c.id)), 0) from chung_tu c where c.loai = 'TN' and c.trang_thai <> 'huy') as n`)
    )[0]!.n,
  );
const KY = `tu=${homNay()}&den=${homNay()}`;
const loiNhuan = async () => {
  let n = 0;
  for (const ai of [chu, chuB]) n += (await ai.get(`/api/bao-cao/tai-chinh?${KY}`)).loi_nhuan;
  return n;
};

it.each(process.env.SOAT_HAT?.split(',').map(Number) ?? [1, 2])(
  'trộn mọi luồng, nhiều người cùng lúc: của cải tăng đúng bằng lợi nhuận, mọi báo cáo cùng một số (hạt %i)',
  async (hat) => {
    const r = ngau(hat);
    const chon = <T>(ds: T[]) => ds[Math.floor(r() * ds.length)]!;
    const so1 = (n: number) => 1 + Math.floor(r() * n);
    await chu.put('/api/thiet-lap', { diem_muc: 1000, diem_gia: 10, cho_ban_am: false });
    const H: Awaited<ReturnType<typeof hang>>[] = [];
    for (let i = 0; i < 5; i++) H.push(await hang({ gia_ban: 10_000 + i * 777, gia_von_dau: 3333 + i, ton_dau: 300, tich_diem: i !== 1, don_vi_phu: [{ ten: 'Hộp', quy_doi: 3, gia_ban: 29_000 }] })); // biome-ignore format: gọn
    const [k1, k2] = [await them('khach'), await them('khach')];
    const [n1, n2] = [await them('ncc'), await them('ncc')];
    await chu.post(`/api/doi-tac/${k1.id}/cung-la`, { ncc_id: n1.id });
    const K = [k1, k2];
    const N = [n1, n2];
    const dot = await taoDot({ giam: 7000, so_luong: 500, gop: true });
    const tangHang = await taoKm({ hinh_thuc: 'tang_hang', bac: [{ tien_tu: 30_000, qua: [H[4]!.dv], so_luong: 1 }] });
    await taoKm({ hinh_thuc: 'tang_voucher', bac: [{ tien_tu: 50_000, dot_id: dot.id }] });
    const loai = (await chu.get('/api/loai-thu-chi')).filter((x: { chieu: string; hach_toan: boolean }) => x.chieu === 'chi' && x.hach_toan);
    const quy = (await chu.get('/api/tai-khoan-quy')) as { id: string; loai: string }[];
    const tk = [quy.find((x) => x.loai === 'tien_mat')!.id, quy.find((x) => x.loai === 'ngan_hang')!.id];
    const nguoiBan = await Promise.all(['chu', 'thungan'].map(idNguoi));
    const gia = (h: (typeof H)[number]) => 10_000 + H.indexOf(h) * 777;
    const [c0, l0] = [await cuaCai(), await loiNhuan()];
    const co: Record<string, string[]> = { HD: [], TH: [], PN: [], DV: [], CH: [], CHB: [], XH: [], DH: [], quy: [], vc: [] };
    const dem: Record<string, number> = {};
    const goi = async (ten: string, ai: Nguoi, url: string, body: object, kho?: string) => {
      const x = await ai.thu('POST', url, body);
      if (![200, 409].includes(x.status)) throw new Error(`${ten} ${x.status} ${JSON.stringify(x.body)} ${JSON.stringify(body)}`);
      if (x.status === 200) {
        dem[ten] = (dem[ten] ?? 0) + 1;
        if (kho) co[kho]!.push(x.body.id);
        for (const v of x.body.voucher_tang ?? []) co.vc!.push(v.ma);
      }
      return x;
    };
    const ban = (o: object = {}) => {
      const dong: object[] = Array.from({ length: so1(3) }, () => chon(H)).map((h) => d1(h, so1(4), gia(h), { giam_gia: chon([0, 0, 333]) }));
      const tien = dong.reduce<number>((a, d) => a + (d as { so_luong: number; don_gia: number; giam_gia: number }).so_luong * (d as { don_gia: number }).don_gia - (d as { giam_gia: number }).giam_gia, 0); // biome-ignore format: gọn
      if (tien >= 30_000 && r() < 0.5) dong.push(qua(H[4]!, 1, gia(H[4]!), tangHang.id));
      const vou = r() < 0.4 && tien > 20_000 ? [...new Set([chon(co.vc!), chon(co.vc!)].filter(Boolean))] : [];
      const giam = vou.length * 7000 + chon([0, 0, 500]);
      const khoan = r() < 0.3 ? [{ ten: 'Công lắp', loai: 'thu_khac', so_tien: 300 }, { ten: 'Bao bì', loai: 'thu_khac', so_tien: 200 }] : []; // biome-ignore format: gọn
      const tong = tien - giam + (khoan.length ? 500 : 0);
      return goi('bán', chu, '/api/ban-hang', hd(dong, { khach_id: chon(K).id, giam_gia: giam, voucher: vou[0], voucher_them: vou.slice(1), thu_khac: khoan.length ? 500 : 0, khoan_phu: khoan, nguoi_ban_id: chon(nguoiBan), thanh_toan: chon([[], tm(tong), tm(Math.floor(tong / 3)), [{ phuong_thuc: 'chuyen_khoan', so_tien: tong }]]), ...o }), 'HD'); // biome-ignore format: gọn
    };
    const kho = (o: object = {}) => ({ khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: chon(H).dv, so_luong: so1(9) }, { don_vi_id: chon(H).phu[0]!.id, so_luong: so1(4) + 0.333 }], ...o }); // biome-ignore format: gọn
    const traMot = async (loai: 'HD' | 'PN') => {
      const id = chon(co[loai]!);
      if (!id) return;
      const g = chon((await xem(id)).dong as { id: string; so_luong: string }[]);
      const b = { khoa_lap: khoa(), dong: [{ dong_goc_id: g.id, so_luong: 1 }] };
      await (loai === 'HD'
        ? goi('trả hàng', chu, '/api/tra-hang', { ...b, hoa_don_id: id }, 'TH')
        : goi('trả nhập', chu, '/api/tra-nhap', { ...b, phieu_nhap_id: id }));
    };
    const huy = async (l: string, url = (id: string) => `/api/chung-tu/${id}/huy`, ai = chu) => {
      const id = chon(co[l]!);
      if (id) await goi(`hủy ${l}`, ai, url(id), HUY);
    };
    const VIEC: (() => Promise<unknown>)[] = [
    ban, ban, ban, ban,
    async () => co.HD!.length && ban({ thay_cho_id: chon(co.HD!) }),
    async () => co.HD!.length && chu.thu('PUT', `/api/chung-tu/${chon(co.HD!)}/ghi-chu`, { nguoi_ban_id: chon(nguoiBan), ghi_chu: 'Đổi' }),
    () => traMot('HD'), () => traMot('HD'), () => traMot('PN'),
    () => goi('nhập', chu, '/api/nhap-hang', { khoa_lap: khoa(), hoan_thanh: true, ncc_id: chon(N).id, giam_gia: 100, chi_phi: 300, khoan_phu: [{ ten: 'Bốc', loai: 'chi_phi_ncc', so_tien: 300 }], dong: [{ ...d1(chon(H), so1(20), 3000 + so1(900)), thue: '10' }], da_tra: chon([0, 1000]), cho_quy_am: true }, 'PN'), // biome-ignore format: gọn
    () => goi('dịch vụ', chu, '/api/dich-vu', { khoa_lap: khoa(), loai_thu_chi_id: chon(loai as { id: string }[]).id, doi_tuong: 'ncc', nguoi_id: chon(N).id, tong: 5000, da_tra: chon([0, 2000, 5000]), cho_quy_am: true }, 'DV'), // biome-ignore format: gọn
    () => goi('chuyển quỹ', chu, '/api/so-quy/chuyen', { khoa_lap: khoa(), tu_id: chon([tk[0], tk[1]]), den_id: tk[1], so_tien: so1(9000), cho_quy_am: true }, 'quy').catch((e) => { if (!/hai quỹ khác/.test(e.message)) throw e; }), // biome-ignore format: gọn
    () => goi('chuyển hàng', chu, '/api/chuyen-hang', kho({ chi_nhanh_den_id: m.b }), 'CH'),
    () => goi('chuyển về', chuB, '/api/chuyen-hang', kho({ chi_nhanh_den_id: m.a }), 'CHB'),
    ...[0, 1, 2].map(() => async () => {
      const [l, ai] = chon([['CH', chuB], ['CHB', chu]] as const); // biome-ignore format: gọn
      const id = chon(co[l]!);
      if (!id) return;
      const dong = ((await xem(id, ai)).dong as { id: string; so_luong: string }[]).filter(() => r() < 0.6);
      await goi('nhận', ai, `/api/chuyen-hang/${id}/nhan`, { dong: dong.map((d) => ({ id: d.id, sl_nhan: Math.floor(r() * Number(d.so_luong) * 1000) / 1000 })) });
    }),
    () => goi('xuất dùng', chu, '/api/xuat-huy', kho({ ly_do: 'Dùng', loai_xuat: chon(['', 'noi_bo']) }), 'XH'),
    () => goi('bán voucher', chu, '/api/voucher/phat-hanh', { dot_id: dot.id, so_luong: so1(3), khach_id: chon(K).id, gia_ban: chon([0, 5000]) }).then((x) => x.status === 200 && co.vc!.push(...x.body.dong.map((v: { ma: string }) => v.ma))), // biome-ignore format: gọn
    async () => co.vc!.length && goi('hủy voucher', chu, `/api/voucher/${(await vc(chon(co.vc!))).id}/huy`, {}),
    () => goi('đặt hàng', chu, '/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: chon(K).id, dong: [d1(chon(H), so1(5), 10_000)], coc: 4000 }, 'DH'),
    async () => {
      const id = chon(co.DH!);
      const d = id && (await xem(id));
      if (d) await ban({ khach_id: d.doi_tac_id, don_dat_id: id, dong: [d1({ dv: d.dong[0].don_vi_id }, 1, 10_000, { dong_dat_id: d.dong[0].id })], giam_gia: 0, voucher: null, voucher_them: [], thu_khac: 0, khoan_phu: [], thanh_toan: [] }); // biome-ignore format: gọn
    },
    () => huy('DH', (id) => `/api/chung-tu/${id}/ket-thuc`),
    () => goi('cấn trừ', chu, `/api/doi-tac/${k1.id}/can-tru`, { so_tien: so1(3000), ghi_chu: 'Cấn' }),
    async () => { const d = chon([...K, ...N]); const n = await no(d.id); if (n > 100) await goi('thu nợ', chu, `/api/doi-tac/${d.id}/thanh-toan`, { khoa_lap: khoa(), so_tien: Math.floor(n / 2), chiet_khau: 50, cho_quy_am: true }); }, // biome-ignore format: gọn
    () => huy('HD'), () => huy('HD'), () => huy('TH'), () => huy('PN'), () => huy('DV'), () => huy('CH'), () => huy('XH'), () => huy('quy', (id) => `/api/so-quy/${id}/huy`),
  ]; // biome-ignore format: gọn
    for (let i = 0; i < 45; i++) await Promise.all(Array.from({ length: 6 }, () => chon(VIEC)()));
    expect(Object.keys(dem).length, JSON.stringify(dem)).toBeGreaterThan(17);
    await sach();
    const [c1, l1] = [await cuaCai(), await loiNhuan()];
    expect(Math.abs(c1 - c0 - (l1 - l0)), `của cải ${c1 - c0}, lợi nhuận ${l1 - l0}`).toBeLessThan(8);

    for (const ai of [chu, chuB]) {
      const bc = (d: string, q = '') => ai.get(`/api/bao-cao/${d}?${KY}&${q}`);
      const [tc, ngay] = [await bc('tai-chinh'), await bc('ban-hang', 'theo=ngay')];
      for (const theo of ['ngay', 'khach', 'nhan_vien', 'kenh'])
        expect(
          (await bc('ban-hang', `theo=${theo}&co=200`)).dong.reduce((a: number, d: { doanh_thu: number }) => a + d.doanh_thu, 0),
          theo,
        ).toBe(tc.doanh_thu);
      const theoHang = await bc('ban-hang', 'theo=hang');
      const hangBan = await bc('hang-ban', 'theo=khach');
      expect(theoHang.tong.doanh_thu + hangBan.thu_khac).toBe(ngay.tong.doanh_thu);
      for (const l of ['khach', 'ncc']) {
        const cn = await bc('cong-no', `loai=${l}`);
        const [{ n }] = (await m.db.q('select coalesce(sum(no), 0)::bigint as n from doi_tac where loai = $1 and chi_nhanh_id = $2', [l, ai === chu ? m.a : m.b])) as [{ n: number }]; // biome-ignore format: gọn
        expect([cn.tong.dau + cn.tong.tang - cn.tong.giam, cn.tong.cuoi]).toEqual([n, n]);
      }
      const sq = (await ai.get(`/api/so-quy?${KY}`)).tong;
      const [{ q }] = (await m.db.q(`select coalesce(sum(case chieu when 'thu' then so_tien else -so_tien end), 0)::bigint as q from phieu_quy where chi_nhanh_id = $1`, [ai === chu ? m.a : m.b])) as [{ q: number }]; // biome-ignore format: gọn
      expect([sq.ton, sq.dau_ky + sq.thu - sq.chi]).toEqual([q, q]);
      const [kc, kt] = [await bc('kho-chi-tiet'), await bc('kho')];
      for (const o of ['dau', 'cuoi', 'gt_dau', 'gt_cuoi']) expect(Number(kc.tong[o])).toBeCloseTo(Number(kt.tong[o]), 2);
    }
    await ngungKm();
  },
  120_000,
);

describe('trả hàng, hoàn cả khoản thu khác', () => {
  it('hoàn từng phần, không quá số đã thu; nợ, quỹ, điểm, báo cáo đi theo; hủy phiếu trả thì về như cũ', async () => {
    await chu.put('/api/thiet-lap', { diem_muc: 10_000 });
    const h = await hang();
    const k = await them('khach');
    const diem = async () => (await m.db.q<{ diem: number }>('select diem from doi_tac where id = $1', [k.id]))[0]!.diem;
    const loi = async () => (await chu.get(`/api/bao-cao/tai-chinh?tu=${homNay()}&den=${homNay()}`)).loi_nhuan as number | undefined;
    const x = await chu.post(
      '/api/ban-hang',
      hd([d1(h, 2, 50_000)], {
        khach_id: k.id,
        thu_khac: 30_000,
        khoan_phu: [{ loai: 'thu_khac', ten: 'Phí lắp', so_tien: 30_000 }],
        thanh_toan: tm(120_000),
      }),
    );
    expect([await no(k.id), await diem()]).toEqual([10_000, 13]);
    const truoc = await loi();
    const g = (await xem(x.id)).dong[0].id;
    const gui = (o: object) =>
      chu.thu('POST', '/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: x.id, dong: [{ dong_goc_id: g, so_luong: 1 }], ...o });
    expect((await gui({ thu_khac_hoan: 30_001 })).status).toBe(409);
    expect((await gui({ thu_khac_hoan: 10_000, phi_tra: 60_001 })).status).toBe(400);
    const t1 = (await gui({ thu_khac_hoan: 20_000, phi_tra: 5000 })).body;
    expect(await xem(t1.id)).toMatchObject({
      tien_hang: 50_000,
      phu_phi: -15_000,
      thu_khac_hoan: 20_000,
      tong: 65_000,
      tru_no: 10_000,
      da_tra: 55_000,
    });
    expect([await no(k.id), await diem()]).toEqual([0, 6]);
    expect((await gui({ thu_khac_hoan: 10_001 })).status).toBe(409);
    // Phiếu trả giảm lãi đúng bằng tiền hàng và khoản hoàn, bớt phí trả, bớt giá vốn hàng nhận lại.
    if (truoc !== undefined) expect((await loi())! - truoc).toBe(-65_000 + 6000);
    await sach();
    const bc = await chu.get(`/api/bao-cao/phieu-ban?loai=TH&tu=${homNay()}&den=${homNay()}`);
    expect(bc.dong.find((r: { id: string }) => r.id === t1.id)).toMatchObject({ phu_phi: -15_000, thu_khac_hoan: 20_000 });
    await chu.post(`/api/chung-tu/${t1.id}/huy`, HUY);
    expect([await no(k.id), await diem(), await loi()]).toEqual([10_000, 13, truoc]);
    const t2 = (await gui({ thu_khac_hoan: 30_000 })).body;
    expect((await xem(t2.id)).tong).toBe(80_000);
    await sach();
  });
  it('trả nhanh không có hóa đơn gốc thì không hoàn thu khác được', async () => {
    const h = await hang();
    expect(
      (await chu.thu('POST', '/api/tra-hang', { khoa_lap: khoa(), thu_khac_hoan: 1000, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 5000 }] }))
        .status,
    ).toBe(400);
  });
});

describe('khóa sổ, ca, lương', () => {
  it('ngày đã khóa sổ thì mọi luồng tiền, hàng mới đều bị chặn và không ghi dở', async () => {
    const [k, h] = [await them('khach'), await hang()];
    const n = await chu.post(`/api/doi-tac/${k.id}/cung-la`, { tao_moi: true });
    for (const id of [k.id, n.id]) await chu.post(`/api/doi-tac/${id}/dieu-chinh`, { no_cu: 0, no_moi: 5000, ghi_chu: 'Đầu kỳ' });
    const loai = (await chu.get('/api/loai-thu-chi')).find((x: { chieu: string }) => x.chieu === 'chi').id;
    const dv = { khoa_lap: khoa(), loai_thu_chi_id: loai, doi_tuong: 'ncc', nguoi_id: n.id, tong: 5000, da_tra: 1000, cho_quy_am: true };
    const [tu, den] = (await chu.get('/api/tai-khoan-quy')) as { id: string }[];
    const cq = { khoa_lap: khoa(), tu_id: tu!.id, den_id: den!.id, so_tien: 1000, cho_quy_am: true };
    const d = await taoDot();
    const vm = await chu.post('/api/voucher/phat-hanh', { dot_id: d.id, gia_ban: 1000 });
    const [p1, p2] = [await chu.post('/api/dich-vu', dv), await chu.post('/api/so-quy/chuyen', cq)];
    const di = { khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: m.b, dong: [{ don_vi_id: h.dv, so_luong: 5 }] };
    const ch = await chu.post('/api/chuyen-hang', di);
    const dau = async () => m.db.q('select (select count(*) from phieu_quy)::int as q, (select count(*) from so_no)::int as n, (select count(*) from the_kho)::int as k, (select count(*) from chung_tu)::int as c, (select count(*) from voucher where hoat_dong and phat_hanh_luc is null)::int as v'); // biome-ignore format: gọn
    await m.db.q('update chi_nhanh set khoa_so = $2 where id = $1', [m.a, homNay()]);
    const truoc = await dau();
    const dong = [{ id: (await xem(ch.id)).dong[0].id, sl_nhan: 2 }];
    const LENH: [Nguoi, string, object][] = [
      [chu, '/api/dich-vu', { ...dv, khoa_lap: khoa() }],
      [chu, '/api/so-quy/chuyen', { ...cq, khoa_lap: khoa() }],
      [chu, `/api/doi-tac/${k.id}/can-tru`, { so_tien: 500, ghi_chu: 'Cấn' }],
      [chu, '/api/voucher/phat-hanh', { dot_id: d.id, gia_ban: 1000 }],
      [chu, `/api/voucher/${(await vc(vm.dong[0].ma)).id}/huy`, {}],
      [chu, `/api/chung-tu/${p1.id}/huy`, HUY],
      [chu, `/api/so-quy/${p2.id}/huy`, HUY],
      [chuB, `/api/chuyen-hang/${ch.id}/nhan`, { dong }],
    ];
    for (const [ai, u, b] of LENH) {
      const r = await ai.thu('POST', u, b);
      expect([u, r.status, r.body.loi]).toEqual([u, 409, expect.stringContaining('khóa')]);
    }
    expect(await dau()).toEqual(truoc);
    await m.db.q('update chi_nhanh set khoa_so = null where id = $1', [m.a]);
    await chuB.post(`/api/chuyen-hang/${ch.id}/nhan`, { dong });
  });

  it('đổi người bán khi hóa đơn đã trả một phần: hoa hồng của hai người đổi đúng phần còn lại; hủy phiếu trả thì tính lại đúng', async () => {
    const h = await hang();
    const [a, b] = [await idNguoi('quanly'), await idNguoi('ketoan')];
    for (const id of [a, b]) await chu.put(`/api/nhan-vien/${id}/muc`, { muc_luong: 0, loai_luong: 'cong', hoa_hong: 10 });
    const hh = async () => {
      const l = (await chu.get(`/api/nhan-vien/luong?thang=${homNay().slice(0, 7)}`)) as { id: string; hoa_hong: number }[];
      return [a, b].map((id) => l.find((x) => x.id === id)?.hoa_hong ?? 0);
    };
    const x = await chu.post('/api/ban-hang', hd([d1(h, 3, 10_000)], { nguoi_ban_id: a, thanh_toan: tm(30_000) }));
    const g = (await xem(x.id)).dong[0].id;
    const tra = () => chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: x.id, dong: [{ dong_goc_id: g, so_luong: 1 }] });
    const [t1, t2] = [await tra(), await tra()];
    await chu.post(`/api/chung-tu/${t1.id}/huy`, HUY);
    expect(await hh()).toEqual([2000, 0]);
    await chu.put(`/api/chung-tu/${x.id}/ghi-chu`, { nguoi_ban_id: b, ghi_chu: '' });
    expect(await hh()).toEqual([0, 2000]);
    await chu.post(`/api/chung-tu/${t2.id}/huy`, HUY);
    expect(await hh()).toEqual([0, 3000]);
    await chu.post(`/api/chung-tu/${x.id}/huy`, HUY);
    expect(await hh()).toEqual([0, 0]);
  });
});

describe('sửa hóa đơn có quà và voucher', () => {
  it('chương trình đã ngừng: vẫn sửa được hóa đơn đã tặng, quà giữ nguyên; đổi khách thì hết quà', async () => {
    const [h, q] = [await hang(), await hang()];
    const [k, k2] = [await them('khach'), await them('khach')];
    const km = await taoKm({ hinh_thuc: 'tang_hang', bac: [{ tien_tu: 20_000, qua: [q.dv] }], so_lan_khach: 1 });
    const dong = [d1(h, 2, 10_000), qua(q, 1, 10_000, km.id)];
    const x = await thuNgan.post('/api/ban-hang', hd(dong, { khach_id: k.id, thanh_toan: tm(20_000) }));
    await ngungKm();
    const sua = (id: string, o: object) => chu.thu('POST', '/api/ban-hang', hd(dong, { thanh_toan: tm(20_000), thay_cho_id: id, ...o }));
    expect((await sua(x.id, { khach_id: k2.id })).status).toBe(409);
    const y = await sua(x.id, { khach_id: k.id });
    expect(y.status).toBe(200);
    const ct = await xem(y.body.id);
    expect([ct.tong, ct.dong.length]).toEqual([20_000, 2]);
    // Trả cả hàng tặng: tiền hoàn đúng phần đã trả, kho về như cũ, giá vốn hết.
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: ct.id, dong: ct.dong.map((d: { id: string; so_luong: string }) => ({ dong_goc_id: d.id, so_luong: Number(d.so_luong) })) }); // biome-ignore format: gọn
    const [t] = await m.db.q(`select c.tong, (select sum(gia_tri_von) from chung_tu_dong where chung_tu_id = c.id)::int as von from chung_tu c where c.goc_id = $1 and c.loai = 'TH'`, [ct.id]); // biome-ignore format: gọn
    expect(t).toEqual({ tong: 20_000, von: 18_000 });
    for (const g of [h, q]) expect(Number((await chu.get(`/api/hang-hoa/${g.id}`)).ton)).toBe(100);
  });

  it('gộp voucher, điểm, nhóm khách: không giảm quá tiền hàng, hủy thì điểm và voucher về đủ', async () => {
    await chu.put('/api/thiet-lap', { diem_muc: 1000, diem_gia: 100 });
    await chu.post('/api/nhom-khach', { ten: 'Thân', giam: 10 });
    const h = await hang({ gia_ban: 100_000 });
    const k = await them('khach', { nhom: 'Thân' });
    await chu.post(`/api/doi-tac/${k.id}/diem`, { diem_cu: 0, diem: 50, ghi_chu: 'Tặng' });
    const d = await taoDot({ giam: 60_000, gop: true });
    const ban = (giam: number, diem: number, tien: number) =>
      thuNgan.thu('POST', '/api/ban-hang', hd([d1(h, 1, 100_000)], { khach_id: k.id, voucher: d.ma[0], voucher_them: [d.ma[1]], giam_gia: giam, diem_dung: diem, thanh_toan: tm(tien) })); // biome-ignore format: gọn
    expect((await ban(100_001, 0, 0)).status).toBe(400);
    const x = await ban(100_000, 50, 0);
    expect(x.status).toBe(200);
    const diem = async () => (await m.db.q('select diem from doi_tac where id = $1', [k.id]))[0]!.diem;
    expect(await diem()).toBe(0);
    await chu.post(`/api/chung-tu/${x.body.id}/huy`, HUY);
    expect([await diem(), (await vc(d.ma[0])).chung_tu_id, (await vc(d.ma[1])).chung_tu_id]).toEqual([50, null, null]);
  });

  it('chặn đặt hàng quá tồn: combo tính theo thành phần còn đặt được', async () => {
    await chu.put('/api/thiet-lap', { dat_het_ton: false });
    const h = await hang({ ton_dau: 4 });
    const c = await taoHang(chu, 'Bộ đặt trước', { gia_ban: 20_000, loai: 'combo', thanh_phan: [{ hang_hoa_id: h.id, so_luong: 2 }] });
    const k = await them('khach');
    const dat = (g: { dv: string }, sl: number) =>
      chu.thu('POST', '/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k.id, dong: [d1(g, sl, 10_000)] });
    expect((await dat(h, 3)).status).toBe(200);
    expect((await dat(c, 1)).status).toBe(409);
    expect((await dat(h, 1)).status).toBe(200);
    expect((await dat(h, 1)).status).toBe(409);
    const h2 = await hang({ ton_dau: 4 });
    const c2 = await taoHang(chu, 'Bộ đặt trước hai', { gia_ban: 20_000, loai: 'combo', thanh_phan: [{ hang_hoa_id: h2.id, so_luong: 2 }] });
    expect((await dat(c2, 2)).status).toBe(200);
    expect((await dat(h2, 1)).status).toBe(409);
    await chu.put('/api/thiet-lap', { dat_het_ton: true });
  });
});
