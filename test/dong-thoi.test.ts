import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dung, HUY, khoa, kiemSo, type May, type Nguoi, taoHang, tm, ton } from './giup.ts';

// Cần PostgreSQL thật: bản nhúng chỉ có một kết nối nên không tranh chấp.
describe.skipIf(!process.env.TEST_DATABASE_URL)('nhiều máy bán cùng lúc', () => {
  let m: May;
  let chu: Nguoi;
  beforeAll(async () => {
    m = await dung();
    chu = await m.vao('chu');
  });
  afterAll(async () => {
    await kiemSo(m.db);
    await m.don();
  });

  it('30 máy tranh 10 món: đúng 10 hóa đơn', async () => {
    const h = await taoHang(chu, 'Món cuối', { gia_ban: 1000, ton_dau: 10 });
    const kq = await Promise.all(
      Array.from({ length: 30 }, () =>
        chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }], thanh_toan: tm(1000) }),
      ),
    );
    expect(kq.filter((r) => r.status === 200)).toHaveLength(10);
    expect(kq.filter((r) => r.status === 409)).toHaveLength(20);
    expect((await ton(chu, h.id))[0]).toBe(0);
  });
  it('bấm thanh toán 8 lần cùng khóa: một hóa đơn', async () => {
    const h = await taoHang(chu, 'Bấm nhiều', { gia_ban: 1000, ton_dau: 10 });
    const b = { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }], thanh_toan: tm(1000) };
    const kq = await Promise.all(Array.from({ length: 8 }, () => chu.post('/api/ban-hang', b)));
    expect(new Set(kq.map((r) => r.id)).size).toBe(1);
    expect((await ton(chu, h.id))[0]).toBe(9);
  });
  it('bán, nhập, trả, sửa, hủy xen kẽ nhiều hàng theo thứ tự ngược nhau: không treo, sổ khớp', async () => {
    const h = await Promise.all(Array.from({ length: 6 }, (_, i) => taoHang(chu, `Xen ${i}`, { gia_ban: 1000, ton_dau: 500, gia_von_dau: 700 })));
    const k = await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Xen kẽ' });
    const kq = await Promise.all(
      Array.from({ length: 60 }, async (_, i) => {
        const ds = i % 2 ? h : [...h].reverse();
        const dong = ds.slice(i % 3, (i % 3) + 3).map((x) => ({ don_vi_id: x.dv, so_luong: 1 + (i % 3), don_gia: 1000 }));
        if (i % 5 === 0)
          return [
            (
              await chu.thu('POST', '/api/nhap-hang', {
                cho_quy_am: true,
                khoa_lap: khoa(),
                hoan_thanh: true,
                da_tra: dong.length * (1 + (i % 3)) * 1000,
                dong,
              })
            ).status,
          ];
        const { id } = await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: k.id, dong, thanh_toan: tm(500) });
        if (i % 5 === 1) return [(await chu.thu('POST', `/api/chung-tu/${id}/huy`, HUY)).status];
        if (i % 5 === 2)
          return [
            (await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), khach_id: k.id, thay_cho_id: id, dong: dong.slice(1).concat(dong[0]!) }))
              .status,
          ];
        if (i % 5 === 3)
          return [
            (
              await chu.thu('POST', '/api/tra-hang', {
                khoa_lap: khoa(),
                hoa_don_id: id,
                dong: [{ dong_goc_id: (await chu.get(`/api/chung-tu/${id}`)).dong[0].id, so_luong: 1 }],
              })
            ).status,
          ];
        return [200];
      }),
    );
    expect(kq.flat().filter((s) => s !== 200)).toEqual([]);
  });
});
