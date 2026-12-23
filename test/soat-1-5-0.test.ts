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
      return (l.dong ?? l.tam_tinh ?? l).find((x: { id: string }) => x.id === nv)?.hoa_hong ?? 0;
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
    for (const u of ['CH', 'XH', 'KK'].map((l) => `/api/chung-tu?loai=${l}`).concat(ds.map((p) => `/api/chung-tu/${p.id}`)))
      expect(JSON.stringify(await thuKho.get(u)), u).not.toContain('6543');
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
