// Ba luật tiền đổi ở bản 1.4.1: lương ca theo phần công, làm thêm ngày lễ, ca thu ngân khi chủ hủy hóa đơn. Số tính tay.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { dung, HUY, homNay, khoa, kiemSo, type May, type Nguoi, taoHang, tm } from './giup.ts';

let m: May;
let chu: Nguoi;
let thuNgan: Nguoi;
let dv: string;
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  thuNgan = await m.vao('thungan');
  dv = (await taoHang(chu, 'Ca', { gia_ban: 100_000, ton_dau: 10_000 })).dv;
  await chu.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 50_000_000, dien_giai: 'Vốn' });
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});

describe('hủy, sửa hóa đơn tiền mặt của người khác', () => {
  const hoaDon = (gia = 100_000, o: object = {}) => ({
    khoa_lap: khoa(),
    dong: [{ don_vi_id: dv, so_luong: 1, don_gia: gia }],
    thanh_toan: tm(gia),
    ...o,
  });
  const ban = async (ai: Nguoi, o?: object) => (await ai.post('/api/ban-hang', hoaDon(100_000, o))).id as string;
  const huy = (ai: Nguoi, id: string) => ai.post(`/api/chung-tu/${id}/huy`, HUY);
  const phaiCo = async (ai: Nguoi) => Number((await ai.get('/api/ca')).dang.tien_phai_co);
  const ket = (ai: Nguoi) => ai.post('/api/ca/ket', { tien_dem: 0, ly_do: 'Thử' });
  // Mỗi bài bắt đầu bằng hai ca mới: thu ngân 50.000, chủ 1.000.000.
  beforeEach(async () => {
    for (const ai of [thuNgan, chu]) if ((await ai.get('/api/ca')).dang) await ket(ai);
    await thuNgan.post('/api/ca', { tien_dau_ca: 50_000 });
    await chu.post('/api/ca', { tien_dau_ca: 1_000_000 });
  });

  it('chủ hủy khi ca thu ngân còn mở: trừ đúng ở ca thu ngân, ca của chủ không đổi', async () => {
    const [a] = [await ban(thuNgan), await ban(thuNgan)];
    expect(await phaiCo(thuNgan)).toBe(250_000);
    await huy(chu, a);
    expect([await phaiCo(thuNgan), await phaiCo(chu)]).toEqual([150_000, 1_000_000]);
    expect((await thuNgan.post('/api/ca/ket', { tien_dem: 150_000 })).lech).toBe(0);
  });

  it('ca đó đã kết thì tiền đã bàn giao: trừ ở ca người hủy, ca mới của thu ngân không bị trừ', async () => {
    const a = await ban(thuNgan);
    await ket(thuNgan);
    await thuNgan.post('/api/ca', { tien_dau_ca: 20_000 });
    await huy(chu, a);
    expect([await phaiCo(thuNgan), await phaiCo(chu)]).toEqual([20_000, 900_000]);
  });

  it('chủ sửa hóa đơn 100.000 thành 80.000: ca thu ngân bớt đúng 20.000; hủy tiếp bản sửa thì về tiền đầu ca', async () => {
    const a = await ban(thuNgan);
    const sua = await chu.post('/api/ban-hang', hoaDon(80_000, { thay_cho_id: a }));
    expect([await phaiCo(thuNgan), await phaiCo(chu)]).toEqual([130_000, 1_000_000]);
    const lai = await chu.post('/api/ban-hang', hoaDon(90_000, { thay_cho_id: sua.id }));
    expect([await phaiCo(thuNgan), await phaiCo(chu)]).toEqual([140_000, 1_000_000]);
    await huy(chu, lai.id);
    expect([await phaiCo(thuNgan), await phaiCo(chu)]).toEqual([50_000, 1_000_000]);
  });

  it('sửa sang chuyển khoản: tiền mặt ra khỏi ca thu ngân, không cộng chỗ nào khác', async () => {
    const a = await ban(thuNgan);
    await chu.post('/api/ban-hang', hoaDon(100_000, { thay_cho_id: a, thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: 100_000 }] }));
    expect([await phaiCo(thuNgan), await phaiCo(chu)]).toEqual([50_000, 1_000_000]);
  });

  it('hủy hóa đơn chuyển khoản hay hóa đơn của chính mình: hai ca không lẫn nhau', async () => {
    const ck = await ban(thuNgan, { thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: 100_000 }] });
    await huy(chu, ck);
    const cuaChu = await ban(chu);
    await huy(chu, cuaChu);
    expect([await phaiCo(thuNgan), await phaiCo(chu)]).toEqual([50_000, 1_000_000]);
  });

  it('chủ hủy phiếu trả hàng của thu ngân: tiền đã trả khách quay lại ca thu ngân', async () => {
    const a = await ban(thuNgan);
    const d = (await chu.get(`/api/chung-tu/${a}`)).dong[0];
    const tra = await thuNgan.post('/api/tra-hang', {
      khoa_lap: khoa(),
      hoa_don_id: a,
      dong: [{ dong_goc_id: d.id, so_luong: 1 }],
      thanh_toan: tm(100_000),
    });
    expect(await phaiCo(thuNgan)).toBe(50_000);
    await huy(chu, tra.id);
    expect([await phaiCo(thuNgan), await phaiCo(chu)]).toEqual([150_000, 1_000_000]);
  });

  it('báo cáo cuối ngày của thu ngân thấy cả phần chi lại, khớp với ca', async () => {
    const con = async () => {
      const q = (await thuNgan.get(`/api/bao-cao/cuoi-ngay?tu=${homNay()}&den=${homNay()}`)).quy.find((x: { phuong_thuc: string }) => x.phuong_thuc === 'tien_mat'); // biome-ignore format: gọn
      return q ? q.thu - q.chi : 0;
    };
    const truoc = await con();
    const a = await ban(thuNgan);
    expect(await con()).toBe(truoc + 100_000);
    await huy(chu, a);
    expect(await con()).toBe(truoc);
  });

  it('hủy đúng lúc thu ngân kết ca: tiền trừ ở đúng một ca, không mất, không trừ hai lần', async () => {
    for (let i = 0; i < 12; i++) {
      const [a, truoc] = [await ban(thuNgan), await phaiCo(chu)];
      await Promise.all([huy(chu, a), ket(thuNgan)]);
      const phai = Number((await thuNgan.get('/api/ca')).dong[0].tien_phai_co);
      expect([150_000, 50_000]).toContain(phai);
      expect(phai - 150_000 + ((await phaiCo(chu)) - truoc)).toBe(-100_000);
      await thuNgan.post('/api/ca', { tien_dau_ca: 50_000 });
    }
  });

  it('bật dùng ca, bán ở máy hai đúng lúc kết ca ở máy một: hóa đơn vào ca đó, hoặc bị báo chưa mở ca', async () => {
    await chu.put('/api/thiet-lap', { bat_ca: true });
    try {
      for (let i = 0; i < 30; i++) {
        const [b] = await Promise.all([thuNgan.thu('POST', '/api/ban-hang', hoaDon()), ket(thuNgan)]);
        expect([200, 409]).toContain(b.status);
        if (b.status === 409) expect(b.body.can_mo_ca).toBe(true);
        expect(Number((await thuNgan.get('/api/ca')).dong[0].tien_phai_co)).toBe(b.status === 200 ? 150_000 : 50_000);
        await thuNgan.post('/api/ca', { tien_dau_ca: 50_000 });
      }
    } finally {
      await chu.put('/api/thiet-lap', { bat_ca: false });
    }
  });
});

describe('lương theo ca và làm thêm ngày lễ', () => {
  const thang = homNay().slice(0, 7);
  const nv = async (muc: object) => {
    const { id } = await chu.post('/api/nhan-vien', { ten: `NV ${khoa().slice(0, 6)}`, chi_nhanh_id: m.a, chi_nhanh: [m.a] });
    await chu.put(`/api/nhan-vien/${id}/muc`, { loai_luong: 'ca', muc_luong: 300_000, ...muc });
    return id as string;
  };
  const suaCa = (id: string | null, o: object) => {
    const b = { ten: `Ca ${khoa().slice(0, 6)}`, bat_dau: '08:00', ket_thuc: '17:00', cong: 1, ...o };
    return id ? chu.put(`/api/ca-truc/${id}`, b) : chu.post('/api/ca-truc', b);
  };
  const cham = (id: string, o: object) => chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: id, ngay: homNay(), ...o });
  const luong = async (id: string) => (await chu.get(`/api/nhan-vien/luong?thang=${thang}`)).find((n: { id: string }) => n.id === id);

  it('nửa công trả nửa ca, tính trên công của chính ca đó', async () => {
    const [mot, nua, dem] = [await suaCa(null, {}), await suaCa(null, { ket_thuc: '12:00', cong: 0.5 }), await suaCa(null, { cong: 1.5 })];
    const tra = async (o: object) => {
      const n = await nv({});
      await cham(n, o);
      return (await luong(n)).luong_chinh;
    };
    expect(await tra({ ca_id: mot.id, cong: 0.5 })).toBe(150_000);
    expect(await tra({ ca_id: mot.id })).toBe(300_000);
    expect(await tra({ ca_id: mot.id, cong: 2 })).toBe(300_000);
    expect(await tra({ ca_id: nua.id })).toBe(300_000); // ca sáng 0,5 công làm đủ vẫn là một ca
    expect(await tra({ ca_id: nua.id, cong: 0.25 })).toBe(150_000);
    expect(await tra({ ca_id: dem.id, cong: 0.5 })).toBe(100_000); // 0,5 trên 1,5 công
    expect(await tra({ cong: 0.5 })).toBe(150_000); // chấm chung cả ngày
    expect(await tra({ ca_id: mot.id, loai: 'nghi' })).toBe(0);
  });

  it('đổi số công của ca về sau không làm đổi lương đã chấm', async () => {
    const c = await suaCa(null, { cong: 0.5 });
    const n = await nv({});
    await cham(n, { ca_id: c.id });
    await suaCa(c.id, { cong: 1 });
    expect((await luong(n)).luong_chinh).toBe(300_000);
  });

  it('làm thêm 2 giờ ngày lễ hệ số 3: 30.000 × 2 giờ × 150% × 3', async () => {
    const n = await nv({ loai_luong: 'gio', muc_luong: 30_000, he_so_them: 150 });
    const c = await suaCa(null, {});
    await cham(n, { ca_id: c.id, vao: '08:00', ra: '19:00' });
    expect((await luong(n)).lam_them).toBe(90_000);
    await chu.put('/api/thiet-lap', { ngay_le: [{ ngay: homNay(), ten: 'Lễ', he_so: 3 }] });
    try {
      expect(await luong(n)).toMatchObject({ luong_chinh: 810_000, lam_them: 270_000 }); // 9 giờ × 30.000 × 3
    } finally {
      await chu.put('/api/thiet-lap', { ngay_le: [] });
    }
  });
});
