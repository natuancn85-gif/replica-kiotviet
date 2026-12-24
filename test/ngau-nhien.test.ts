// Một cửa hàng làm việc ngẫu nhiên 300 bước. Sau TỪNG bước: ba sổ khớp nhau, đối soát không lệch,
// và số tồn, số nợ, số quỹ bằng đúng số do bài thử tự cộng riêng bằng tay (2.21).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { dung, HUY, homNay, khoa, kiemSo, type May, type Nguoi, taoHang } from './giup.ts';

const BUOC = Number(process.env.NGAU_NHIEN_BUOC ?? 300);
const HAT = (process.env.NGAU_NHIEN_HAT ?? '20261222,7').split(',').map(Number);

/** Dãy số ngẫu nhiên lặp lại được: hỏng ở đâu thì chạy lại đúng hạt đó. */
const xucXac = (hat: number) => () => {
  hat = (hat + 0x6d2b79f5) | 0;
  let t = Math.imul(hat ^ (hat >>> 15), 1 | hat);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
interface Phieu {
  id: string;
  loai: string;
  ton: Map<string, number>;
  no?: [string, number];
  quy: number;
}

/** Tiền hoàn của một dòng theo tỉ lệ số lượng (phần nghìn); lần trả cuối lấy hết phần còn lại. */
const tienHoan = (d: Record<string, any>, sl: number, con: number) => {
  const thu = d.thanh_tien - d.giam_phan_bo;
  const ti = Math.round((thu * sl) / Math.round(Number(d.so_luong) * 1000));
  return sl === con ? thu - d.tien_da_tra : Math.min(ti, thu - d.tien_da_tra);
};

describe.each(HAT)('300 bước ngẫu nhiên, hạt %i', (hat) => {
  let m: May;
  let chu: Nguoi;
  beforeAll(async () => {
    m = await dung();
    chu = await m.vao('chu');
    await chu.put('/api/thiet-lap', { diem_muc: 10_000, dung_thue: true });
  });
  afterAll(() => m.don());

  it('sổ sách khớp sau từng bước', async () => {
    const r = xucXac(hat);
    const so = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
    const chon = <T>(ds: T[]) => ds[so(0, ds.length - 1)]!;
    const thue = ['', '5', '8', '10', 'KCT'];
    const hang: Awaited<ReturnType<typeof taoHang>>[] = [];
    for (let i = 0; i < 5; i++) hang.push(await taoHang(chu, `Ngẫu ${i}`, { gia_ban: so(1, 90) * 1000 + so(0, 999), ton_dau: 40, gia_von_dau: so(500, 40_000), thue: chon(thue) })); // biome-ignore format: gọn
    const gia = new Map<string, number>();
    for (const h of hang) gia.set(h.id, (await chu.get(`/api/hang-hoa/${h.id}`)).gia_ban);
    const khach: string[] = [];
    for (let i = 0; i < 3; i++) khach.push((await chu.post('/api/doi-tac', { loai: 'khach', ten: `Khách ${i}` })).id);
    const ncc: string[] = [];
    for (let i = 0; i < 2; i++) ncc.push((await chu.post('/api/doi-tac', { loai: 'ncc', ten: `Nguồn ${i}` })).id);

    const qua = await taoHang(chu, 'Quà tặng', { gia_ban: 7000, ton_dau: 40, gia_von_dau: 5000 });
    const km = (await chu.post('/api/khuyen-mai', { ten: 'Tặng quà', pham_vi: 'hoa_don', hinh_thuc: 'tang_hang', tu_ngay: homNay(), den_ngay: homNay(), bac: [{ tien_tu: 60_000, qua: [qua.dv], so_luong: 1 }] })).id; // biome-ignore format: gọn

    const may = await taoHang(chu, 'Máy có số khung', { gia_ban: 1_500_000, theo_doi: 'serial' });
    let soKhung = 0;
    await m.db.q(`insert into nguoi_dung_chi_nhanh select id, $1 from nguoi_dung where ten_dang_nhap = 'chu'`, [m.b]);
    const kia = await m.vao('chu', m.b);
    const tonKia = new Map<string, number>();

    // Sổ tay của bài thử, cộng độc lập với máy chủ. Số lượng theo phần nghìn.
    const ton = new Map([...[...hang, qua].map((h) => [h.id, 40_000] as const), [may.id, 0]]);
    const no = new Map([...khach, ...ncc].map((k) => [k, 0]));
    let quy = 0;
    const phieu: Phieu[] = [];
    const ghi = (p: Phieu, dau = 1) => {
      for (const [h, n] of p.ton) ton.set(h, ton.get(h)! + dau * n);
      if (p.no) no.set(p.no[0], no.get(p.no[0])! + dau * p.no[1]);
      quy += dau * p.quy;
    };
    const dongLe = () => [...new Set(Array.from({ length: so(1, 3) }, () => chon(hang)))].map((h) => ({ h, sl: chon([1, 2, 3, 0.5, 1.25, 0.333]) }));
    const luong = (ds: { h: { id: string }; sl: number }[], dau: number) => new Map(ds.map((d) => [d.h.id, dau * Math.round(d.sl * 1000)]));
    const dem = new Map<string, number>();

    const lam: Record<string, () => Promise<number>> = {
      ban: async () => {
        const ds = dongLe();
        const k = r() < 0.6 ? chon(khach) : null;
        const dong = ds.map((d) => ({ don_vi_id: d.h.dv, so_luong: d.sl, don_gia: gia.get(d.h.id)!, giam_gia: r() < 0.2 ? so(0, 300) : 0 }));
        const tienHang = dong.reduce((a, d) => a + Math.round((Math.round(d.so_luong * 1000) * d.don_gia) / 1000) - d.giam_gia, 0);
        const giam = r() < 0.3 ? so(0, Math.min(tienHang, 5000)) : 0;
        const tong = tienHang - giam;
        const dua = k ? so(0, tong) : tong + so(0, 3) * 1000;
        const tang = tienHang >= 60_000 && r() < 0.7;
        if (tang) ds.push({ h: qua, sl: 1 });
        const guiQua = tang ? [{ don_vi_id: qua.dv, so_luong: 1, don_gia: 7000, giam_gia: 7000, qua_km_id: km }] : [];
        const x = await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), khach_id: k, giam_gia: giam, dong: [...dong, ...guiQua], thanh_toan: dua ? [{ phuong_thuc: 'tien_mat', so_tien: dua }] : [] }); // biome-ignore format: gọn
        if (x.status === 200) {
          const thu = Math.min(dua, tong);
          const p = { id: x.body.id, loai: 'HD', ton: luong(ds, -1), no: k ? ([k, tong - thu] as [string, number]) : undefined, quy: thu };
          phieu.push(p);
          ghi(p);
        }
        return x.status;
      },
      nhap: async () => {
        const ds = dongLe().map((d) => ({ ...d, sl: d.sl * 5 }));
        const k = chon(ncc);
        const dong = ds.map((d) => ({ don_vi_id: d.h.dv, so_luong: d.sl, don_gia: so(100, 50_000) }));
        const tong = dong.reduce((a, d) => a + Math.round((Math.round(d.so_luong * 1000) * d.don_gia) / 1000), 0);
        const tra = so(0, tong);
        const x = await chu.thu('POST', '/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ncc_id: k, da_tra: tra, dong });
        if (x.status === 200) {
          const p = { id: x.body.id, loai: 'PN', ton: luong(ds, 1), no: [k, tong - tra] as [string, number], quy: -tra };
          phieu.push(p);
          ghi(p);
        }
        return x.status;
      },
      tra: async () => {
        const ban = phieu.filter((p) => p.loai === 'HD' || p.loai === 'PN');
        if (!ban.length) return 0;
        const g = chon(ban);
        const ct = await chu.get(`/api/chung-tu/${g.id}`);
        const d = chon(ct.dong as Record<string, any>[]);
        const con = Math.round((Number(d.so_luong) - Number(d.so_da_tra)) * 1000);
        if (con <= 0) return 0;
        const sl = (r() < 0.5 ? con : so(1, con)) / 1000;
        const x =
          g.loai === 'HD'
            ? await chu.thu('POST', '/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: g.id, dong: [{ dong_goc_id: d.id, so_luong: sl }] })
            : await chu.thu('POST', '/api/tra-nhap', { khoa_lap: khoa(), phieu_nhap_id: g.id, dong: [{ dong_goc_id: d.id, so_luong: sl }] });
        if (x.status !== 200) return x.status;
        const dau = g.loai === 'HD' ? 1 : -1;
        const tien = tienHoan(d, Math.round(sl * 1000), con);
        const k = ct.doi_tac_id as string | null;
        const tru = k ? Math.min(Math.max(no.get(k)!, 0), tien) : 0;
        const p: Phieu = { id: x.body.id, loai: g.loai === 'HD' ? 'TH' : 'TN', ton: new Map([[d.hang_hoa_id as string, dau * Math.round(sl * 1000)]]), no: k ? [k, -tru] : undefined, quy: -dau * (tien - tru) }; // biome-ignore format: gọn
        phieu.push(p);
        ghi(p);
        return x.status;
      },
      huy: async () => {
        if (!phieu.length) return 0;
        const p = chon(phieu);
        const x = await chu.thu('POST', `/api/chung-tu/${p.id}/huy`, HUY);
        if (x.status === 200) {
          ghi(p, -1);
          phieu.splice(phieu.indexOf(p), 1);
        }
        return x.status;
      },
      traNo: async () => {
        const k = chon([...no.keys()]);
        const n = so(1, Math.max(1, no.get(k)! + 100));
        const gui = { khoa_lap: khoa(), so_tien: n };
        let x = await chu.thu('POST', `/api/doi-tac/${k}/thanh-toan`, gui);
        if (x.body.quy_am) {
          // Trả nhà cung cấp quá số trong quỹ: hỏi lại, bấm Vẫn chi thì ghi.
          expect([x.status, khach.includes(k)]).toEqual([409, false]);
          x = await chu.thu('POST', `/api/doi-tac/${k}/thanh-toan`, { ...gui, cho_quy_am: true });
        }
        if (x.status === 200) {
          no.set(k, no.get(k)! - n);
          quy += khach.includes(k) ? n : -n;
        } else expect(n).toBeGreaterThan(no.get(k)!);
        return x.status;
      },
      kiem: async () => {
        const h = chon(hang);
        const moi = so(0, 60_000);
        const x = await chu.thu('POST', '/api/kiem-kho', { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: h.dv, so_luong: moi / 1000, ton_luc_dem: ton.get(h.id)! / 1000 }] }); // biome-ignore format: gọn
        if (x.status === 200) {
          const p = { id: x.body.id, loai: 'KK', ton: new Map([[h.id, moi - ton.get(h.id)!]]), quy: 0 };
          phieu.push(p);
          ghi(p);
        }
        return x.status;
      },
      xuatHuy: async () => {
        const ds = dongLe();
        const x = await chu.thu('POST', '/api/xuat-huy', { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'Hỏng', dong: ds.map((d) => ({ don_vi_id: d.h.dv, so_luong: d.sl })) }); // biome-ignore format: gọn
        if (x.status === 200) {
          const p = { id: x.body.id, loai: 'XH', ton: luong(ds, -1), quy: 0 };
          phieu.push(p);
          ghi(p);
        }
        return x.status;
      },
      chuyen: async () => {
        const ds = dongLe();
        const x = await chu.thu('POST', '/api/chuyen-hang', { khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: m.b, dong: ds.map((d) => ({ don_vi_id: d.h.dv, so_luong: d.sl })) }); // biome-ignore format: gọn
        if (x.status !== 200) return x.status;
        const p = { id: x.body.id, loai: 'CH', ton: luong(ds, -1), quy: 0 };
        ghi(p);
        // Nửa số phiếu được chi nhánh kia nhận: từ đó không hủy được nữa. Nửa còn lại nằm trên đường, có thể bị hủy.
        if (r() < 0.5) {
          await kia.post(`/api/chuyen-hang/${p.id}/nhan`, {});
          for (const [h, n] of p.ton) tonKia.set(h, (tonKia.get(h) ?? 0) - n);
        } else phieu.push(p);
        return 200;
      },
      // Hàng theo số khung: mỗi chiếc một số, không bán được chiếc không có trong kho.
      nhapMay: async () => {
        const n = so(1, 3);
        const lo = Array.from({ length: n }, () => ({ so_lo: `SK${++soKhung}`, so_luong: 1 }));
        const x = await chu.thu('POST', '/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, ncc_id: ncc[0], dong: [{ don_vi_id: may.dv, so_luong: n, don_gia: 900_000, lo }] }); // biome-ignore format: gọn
        if (x.status === 200) {
          const p = { id: x.body.id, loai: 'PN', ton: new Map([[may.id, n * 1000]]), no: [ncc[0], n * 900_000] as [string, number], quy: 0 };
          phieu.push(p);
          ghi(p);
        }
        return x.status;
      },
      banMay: async () => {
        const con = await m.db.q('select l.id from ton_lo k join lo_hang l on l.id = k.lo_id where l.hang_hoa_id = $1 and k.so_luong > 0 order by l.so_lo', [may.id]); // biome-ignore format: gọn
        if (!con.length) return 0;
        const x = await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: may.dv, so_luong: 1, don_gia: 1_500_000, lo: [{ id: chon(con).id, so_luong: 1 }] }], thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien: 1_500_000 }] }); // biome-ignore format: gọn
        if (x.status === 200) {
          const p = { id: x.body.id, loai: 'HD', ton: new Map([[may.id, -1000]]), quy: 1_500_000 };
          phieu.push(p);
          ghi(p);
        }
        return x.status;
      },
      thuChi: async () => {
        const n = so(1, 90_000);
        const chieu = chon(['thu', 'chi']);
        const x = await chu.thu('POST', '/api/so-quy', { khoa_lap: khoa(), chieu, so_tien: n, dien_giai: 'Ngẫu nhiên', cho_quy_am: true });
        if (x.status === 200) quy += chieu === 'thu' ? n : -n;
        return x.status;
      },
    };
    const viec = [
      'ban',
      'ban',
      'ban',
      'ban',
      'nhap',
      'nhap',
      'tra',
      'tra',
      'huy',
      'traNo',
      'kiem',
      'xuatHuy',
      'thuChi',
      'chuyen',
      'nhapMay',
      'banMay',
    ];
    for (let i = 1; i <= BUOC; i++) {
      const v = chon(viec);
      const ma = await lam[v]!();
      dem.set(`${v}:${ma}`, (dem.get(`${v}:${ma}`) ?? 0) + 1);
      const noi = `hạt ${hat}, bước ${i} (${v})`;
      expect([0, 200, 400, 409], noi).toContain(ma);
      await kiemSo(m.db);
      expect(
        (await doiSoat(m.db)).flatMap((x) => x.lech),
        noi,
      ).toEqual([]);
      const [lech] = await m.db.q(`select coalesce(sum(k.so_luong), 0)::int as khung, (select coalesce(sum(so_luong), 0)::int from ton_kho where hang_hoa_id = $1) as so from ton_lo k join lo_hang l on l.id = k.lo_id where l.hang_hoa_id = $1`, [may.id]); // biome-ignore format: gọn
      expect(lech!.khung, noi).toBe(lech!.so);
      const o = async (cn: string) => new Map((await m.db.q('select hang_hoa_id, so_luong from ton_kho where chi_nhanh_id = $1', [cn])).map((x) => [x.hang_hoa_id, Math.round(Number(x.so_luong) * 1000)])); // biome-ignore format: gọn
      const t = await o(m.a);
      expect(Object.fromEntries([...ton.keys()].map((h) => [h, t.get(h) ?? 0])), noi).toEqual(Object.fromEntries(ton));
      expect(Object.fromEntries(await o(m.b)), noi).toEqual(Object.fromEntries(tonKia));
      expect(Object.fromEntries((await m.db.q('select id, no from doi_tac')).map((x) => [x.id, x.no])), noi).toEqual(Object.fromEntries(no));
      const [q] = await m.db.q(`select coalesce(sum(case chieu when 'thu' then so_tien else -so_tien end), 0)::bigint as n from phieu_quy`);
      expect(q!.n, noi).toBe(quy);
      expect(
        [...ton.values()].every((x) => x >= 0),
        noi,
      ).toBe(true);
    }
    // Mọi loại việc đều phải có lần làm được, không thì bài thử chẳng thử gì.
    for (const v of Object.keys(lam)) expect(dem.get(`${v}:200`) ?? 0, v).toBeGreaterThan(3);
  }, 300_000);
});
