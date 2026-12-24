// Cửa hàng làm việc ngẫu nhiên với các việc khó nhất: combo có công thợ, đơn vị thùng, voucher, trả bằng điểm, chia nhiều cách trả,
// sửa hóa đơn, đổi hàng, đặt cọc giao nhiều lần, sản xuất, trả không hóa đơn, thu nợ có chiết khấu.
// Sau từng bước: tồn, nợ, ba quỹ, điểm, cọc phải bằng số bài thử tự cộng riêng; cuối cùng báo cáo phải bằng đúng tổng tự cộng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { dung, HUY, homNay, khoa, kiemSo, type May, type Nguoi, taoHang } from './giup.ts';

const BUOC = Number(process.env.NGAU_NHIEN_BUOC ?? 250);
const HAT = (process.env.NGAU_NHIEN_HAT ?? '20261223').split(',').map(Number);
const xucXac = (hat: number) => () => {
  hat = (hat + 0x6d2b79f5) | 0;
  let t = Math.imul(hat ^ (hat >>> 15), 1 | hat);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
type Quy = 'tien_mat' | 'ngan_hang' | 'vi';
const PT = { tien_mat: 'tien_mat', chuyen_khoan: 'ngan_hang', the: 'ngan_hang', vi: 'vi' } as const;
type Pt = keyof typeof PT;
interface Mon {
  id: string;
  ten: string;
  dv: string;
  gia: number;
  /** Bán một đơn vị thì kho bớt từng này (phần nghìn). */
  kho: [string, number][];
}
interface Dong {
  mon: Mon;
  sl: number;
  gia: number;
  giam: number;
  /** Tiền thật thu của dòng, sau khi chia phần giảm của cả hóa đơn. */
  thu: number;
  daTra: number;
  tienTra: number;
  von: number;
}
interface HoaDon {
  id: string;
  ma: string;
  khach: string | null;
  dong: Dong[];
  tong: number;
  no: number;
  quy: [Quy, number][];
  diemDung: number;
  voucher: string | null;
  don: Don | null;
  coc: number;
  tra: Tra[];
}
interface Tra {
  id: string;
  hd: HoaDon | null;
  dong: { d: Dong; sl: number; tien: number }[];
  /** Tiền trả không hóa đơn. */
  tien: number;
  phi: number;
  tru: number;
  khach: string | null;
  quy: Quy;
  kho: [string, number][];
  von: number;
}
interface Don {
  id: string;
  khach: string;
  coc: number;
  dong: { mon: Mon; sl: number; giao: number; id: string }[];
}
const nghin = (n: number) => Math.round(n * 1000);
/** Làm tròn nửa lên, tính bằng số nguyên. */
const chiaTien = (tu: number, mau: number) => Number((2n * BigInt(tu) + BigInt(mau)) / (2n * BigInt(mau)));

describe.each(HAT)('việc khó, ngẫu nhiên, hạt %i', (hat) => {
  let m: May;
  let chu: Nguoi;
  beforeAll(async () => {
    m = await dung();
    chu = await m.vao('chu');
    await chu.put('/api/thiet-lap', { diem_muc: 10_000, diem_gia: 100, dung_thue: true });
  });
  afterAll(() => m.don());

  it('mọi con số bằng số tự cộng', async () => {
    const r = xucXac(hat);
    const so = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
    const chon = <T>(ds: T[]) => ds[so(0, ds.length - 1)]!;
    const chonPt = () => chon(Object.keys(PT) as Pt[]);
    const mon: Mon[] = [];
    const kho = new Map<string, number>();
    const tho: Mon[] = [];
    for (let i = 0; i < 4; i++) {
      const h = await taoHang(chu, `Rộng ${i}`, { gia_ban: so(5, 90) * 1000 + so(0, 9) * 100, ton_dau: 300, gia_von_dau: so(1000, 40_000), thue: chon(['', '8', '10']), don_vi_phu: [{ ten: 'Thùng', quy_doi: 12, gia_ban: so(60, 900) * 1000 }] }); // biome-ignore format: gọn
      const c = await chu.get(`/api/hang-hoa/${h.id}`);
      kho.set(h.id, 300_000);
      tho.push({ id: h.id, ten: `Rộng ${i}`, dv: h.dv, gia: c.gia_ban, kho: [[h.id, 1000]] });
      mon.push(tho[i]!, { id: h.id, ten: `Rộng ${i} thùng`, dv: h.phu[0]!.id, gia: c.don_vi_phu[0].gia_ban, kho: [[h.id, 12_000]] });
    }
    const tho1 = await taoHang(chu, 'Công thay nhớt', { loai: 'dich_vu', gia_ban: 30_000 });
    mon.push({ id: tho1.id, ten: 'Công', dv: tho1.dv, gia: 30_000, kho: [] });
    const goi = await taoHang(chu, 'Gói bảo dưỡng', { loai: 'combo', gia_ban: 150_000, thanh_phan: [{ hang_hoa_id: tho[0]!.id, so_luong: 2 }, { hang_hoa_id: tho[1]!.id, so_luong: 0.5 }, { hang_hoa_id: tho1.id, so_luong: 1 }] }); // biome-ignore format: gọn
    mon.push({ id: goi.id, ten: 'Gói', dv: goi.dv, gia: 150_000, kho: [[tho[0]!.id, 2000], [tho[1]!.id, 500]] }); // biome-ignore format: gọn
    const lap = await taoHang(chu, 'Bộ lắp sẵn', { gia_ban: 200_000, san_xuat: true, thanh_phan: [{ hang_hoa_id: tho[2]!.id, so_luong: 1.5 }, { hang_hoa_id: tho[3]!.id, so_luong: 1 }] }); // biome-ignore format: gọn
    kho.set(lap.id, 0);
    mon.push({ id: lap.id, ten: 'Lắp', dv: lap.dv, gia: 200_000, kho: [[lap.id, 1000]] });
    const no = new Map<string, number>();
    const diem = new Map<string, number>();
    for (let i = 0; i < 3; i++) {
      const k = (await chu.post('/api/doi-tac', { loai: 'khach', ten: `Khách ${i}` })).id as string;
      no.set(k, 0);
      diem.set(k, 0);
    }
    const quy: Record<Quy, number> = { tien_mat: 0, ngan_hang: 0, vi: 0 };
    const vc = new Map<string, { giam: number; tu: number; dung: boolean }>();
    for (const [dau, giam, don_tu] of [['NHO', 7_000, 50_000], ['VUA', 25_000, 200_000]] as const) await chu.post('/api/voucher', { so_luong: 60, dau, giam, don_tu, den_ngay: homNay(), so_lan: 1 }); // biome-ignore format: gọn
    for (const v of await m.db.q('select ma, giam, don_tu from voucher'))
      vc.set(v.ma as string, { giam: Number(v.giam), tu: Number(v.don_tu), dung: false });

    const hds: HoaDon[] = [];
    const tras: Tra[] = [];
    const dons: Don[] = [];
    let ck = 0;
    const doiKho = (ds: [string, number][], dau: number) => {
      for (const [h, n] of ds) kho.set(h, kho.get(h)! + dau * n);
    };
    const canKho = (ds: { mon: Mon; sl: number }[]) => {
      const g = new Map<string, number>();
      for (const d of ds) for (const [h, n] of d.mon.kho) g.set(h, (g.get(h) ?? 0) + chiaTien(n * nghin(d.sl), 1000));
      return [...g];
    };
    const tienDong = (d: { sl: number; gia: number; giam: number }) => chiaTien(nghin(d.sl) * d.gia, 1000) - d.giam;
    /** Điểm của một hóa đơn: phần tiền còn giữ sau khi trừ hàng trả, cứ 10.000 đ một điểm. */
    const diemHd = (h: HoaDon) => (h.khach ? Math.floor(Math.max(0, h.tong - h.tra.reduce((a, t) => a + t.tien, 0)) / 10_000) : 0);
    const giaVon = async () => new Map((await m.db.q('select hang_hoa_id, so_luong, gia_tri from ton_kho where chi_nhanh_id = $1', [m.a])).map((k) => [k.hang_hoa_id as string, Number(k.so_luong) ? Number(k.gia_tri) / Number(k.so_luong) : 0])); // biome-ignore format: gọn

    const lapDong = (): Dong[] => [...new Set(Array.from({ length: so(1, 4) }, () => chon(mon)))].map((x) => ({ mon: x, sl: x.kho.length === 1 && x.kho[0]![1] === 1000 && x.id !== lap.id ? chon([1, 2, 3, 0.5, 1.25, 0.333]) : so(1, 3), gia: r() < 0.15 ? x.gia - 100 * so(0, 20) : x.gia, giam: r() < 0.2 ? so(1, 900) : 0, thu: 0, daTra: 0, tienTra: 0, von: 0 })); // biome-ignore format: gọn
    /** Chia tiền phải trả ra một, hai cách; trả tiền mặt có thể đưa dư. */
    const chiaTra = (tong: number, choNo: boolean) => {
      const thu = choNo ? (r() < 0.4 ? tong : so(0, tong)) : tong;
      const a = r() < 0.4 ? so(0, thu) : thu;
      const p1 = chonPt();
      const p2 = p1 === 'chuyen_khoan' ? 'tien_mat' : 'chuyen_khoan';
      const ds = [{ phuong_thuc: p1, so_tien: a }, { phuong_thuc: p2 as Pt, so_tien: thu - a }].filter((x) => x.so_tien > 0); // biome-ignore format: gọn
      const thuc = ds.map((x) => [PT[x.phuong_thuc], x.so_tien] as [Quy, number]);
      const mat = ds.find((x) => x.phuong_thuc === 'tien_mat');
      if (mat && thu === tong && r() < 0.5) mat.so_tien += so(1, 50) * 1000;
      return { gui: ds, thuc, thu };
    };
    /** Ghi một hóa đơn vào sổ tay của bài thử, hoặc gỡ ra khi hủy. */
    const soHd = (h: HoaDon, dau: 1 | -1) => {
      doiKho(canKho(h.dong), -dau);
      if (h.khach) no.set(h.khach, no.get(h.khach)! + dau * h.no);
      for (const [q, n] of h.quy) quy[q] += dau * n;
      if (h.khach) diem.set(h.khach, diem.get(h.khach)! + dau * (diemHd(h) - h.diemDung));
      if (h.voucher) vc.get(h.voucher)!.dung = dau === 1;
      if (h.don) h.don.coc -= dau * h.coc;
      if (dau === 1) hds.push(h);
      else hds.splice(hds.indexOf(h), 1);
    };
    /** Bán: tự tính trước mọi số rồi mới gửi. `cu` là hóa đơn đang sửa. */
    const soanBan = (dong: Dong[], khach: string | null, cu?: HoaDon) => {
      const hang = dong.reduce((a, d) => a + tienDong(d), 0);
      let giam = r() < 0.3 ? so(0, Math.min(hang, 5000)) : 0;
      const duoc = [...vc].filter(([ma, v]) => (!v.dung || ma === cu?.voucher) && v.tu <= hang);
      const voucher = r() < 0.4 && duoc.length ? (cu?.voucher && duoc.some(([ma]) => ma === cu.voucher) ? cu.voucher : chon(duoc)[0]) : null;
      if (voucher) giam = Math.min(hang, giam + vc.get(voucher)!.giam);
      const coDiem = khach ? diem.get(khach)! - (cu && cu.khach === khach ? diemHd(cu) - cu.diemDung : 0) : 0;
      const diemDung = coDiem > 0 && r() < 0.3 ? Math.min(so(1, coDiem), Math.floor((hang - giam) / 100)) : 0;
      giam += diemDung * 100;
      // Chia phần giảm theo tiền từng dòng, dòng cuối nhận phần còn lại: tổng tiền thu các dòng phải bằng đúng tiền hóa đơn.
      const phu = r() < 0.15 ? so(1, 30) * 1000 : 0;
      return { hang, giam, voucher, diemDung, phu, tong: hang - giam + phu, khach, dong };
    };
    const guiDong = (ds: Dong[]) => ds.map((d) => ({ don_vi_id: d.mon.dv, so_luong: d.sl, don_gia: d.gia, giam_gia: d.giam }));
    /** Đọc phần giảm máy chủ đã chia cho từng dòng: phải lệch không quá 1 đồng so với tỉ lệ và cộng lại đúng. */
    const nhanDong = async (id: string, s: ReturnType<typeof soanBan>, truoc: Map<string, number>) => {
      const c = await chu.get(`/api/chung-tu/${id}`);
      expect([c.tien_hang, c.giam_gia, c.phu_phi, c.tong]).toEqual([s.hang, s.giam, s.phu, s.tong]);
      let gop = 0;
      for (const [i, d] of s.dong.entries()) {
        const x = c.dong[i];
        expect([x.hang_hoa_id, Number(x.so_luong), x.don_gia, x.thanh_tien]).toEqual([d.mon.id, d.sl, d.gia, tienDong(d)]);
        expect(Math.abs(x.giam_phan_bo - (s.hang ? (s.giam * tienDong(d)) / s.hang : 0))).toBeLessThanOrEqual(s.dong.length);
        d.thu = tienDong(d) - x.giam_phan_bo;
        gop += x.giam_phan_bo;
        d.von = d.mon.kho.reduce((a, [h, n]) => a + (truoc.get(h)! * n * d.sl) / 1000, 0);
        expect(Math.abs(Number(x.gia_tri_von) - d.von), `giá vốn ${d.mon.ten}`).toBeLessThan(0.5 + d.sl * 24 * 0.01);
        d.von = Number(x.gia_tri_von);
      }
      expect(gop).toBe(s.giam);
      return c;
    };
    const ghiBan = async (
      s: ReturnType<typeof soanBan>,
      x: { id: string; ma: string },
      tra: ReturnType<typeof chiaTra>,
      truoc: Map<string, number>,
      don: Don | null = null,
      coc = 0,
    ) => {
      // biome-ignore format: gọn
      await nhanDong(x.id, s, truoc);
      soHd({ id: x.id, ma: x.ma, khach: s.khach, dong: s.dong, tong: s.tong, no: s.tong - coc - tra.thu, quy: tra.thuc, diemDung: s.diemDung, voucher: s.voucher, don, coc, tra: [] }, 1); // biome-ignore format: gọn
    };
    const duKho = (ds: { mon: Mon; sl: number }[], them = new Map<string, number>()) =>
      canKho(ds).every(([h, n]) => kho.get(h)! + (them.get(h) ?? 0) >= n);
    /** Trả một phần hoặc hết các dòng của hóa đơn. */
    const soanTra = (h: HoaDon) => {
      const con = h.dong.filter((d) => nghin(d.sl) > nghin(d.daTra));
      if (!con.length) return null;
      const ds = con.filter(() => r() < 0.7);
      if (!ds.length) ds.push(con[0]!);
      return ds.map((d) => {
        const conSl = nghin(d.sl) - nghin(d.daTra);
        const n = r() < 0.5 ? conSl : d.mon.kho.length === 1 ? so(1, conSl) : Math.ceil(conSl / 2000) * 1000;
        const sl = Math.min(n, conSl);
        const tien = sl === conSl ? d.thu - d.tienTra : Math.min(chiaTien(d.thu * sl, nghin(d.sl)), d.thu - d.tienTra);
        return { d, sl: sl / 1000, tien };
      });
    };
    const vonCua = async (id: string) => Number((await m.db.q('select sum(gia_tri_von) as v from chung_tu_dong where chung_tu_id = $1', [id]))[0]!.v);
    const vonTra = (ds: { d: Dong; sl: number }[]) => ds.reduce((a, x) => a + (x.d.von * x.sl) / x.d.sl, 0);
    const soTra = (t: Tra, dau: 1 | -1) => {
      const h = t.hd;
      if (h?.khach) diem.set(h.khach, diem.get(h.khach)! - diemHd(h));
      doiKho(t.kho, dau);
      if (t.khach) no.set(t.khach, no.get(t.khach)! - dau * t.tru);
      quy[t.quy] -= dau * (t.tien - t.phi - t.tru);
      for (const x of t.dong) {
        x.d.daTra = (nghin(x.d.daTra) + dau * nghin(x.sl)) / 1000;
        x.d.tienTra += dau * x.tien;
      }
      if (dau === 1) tras.push(t);
      else tras.splice(tras.indexOf(t), 1);
      if (h && dau === 1) h.tra.push(t);
      else if (h) h.tra.splice(h.tra.indexOf(t), 1);
      if (h?.khach) diem.set(h.khach, diem.get(h.khach)! + diemHd(h));
    };
    /** Kho nhận lại đúng phần tương ứng của lúc bán. */
    const khoTra = (ds: { d: Dong; sl: number }[]) => ds.flatMap(({ d, sl }) => d.mon.kho.map(([h, n]) => [h, chiaTien(chiaTien(n * nghin(d.sl), 1000) * nghin(sl), nghin(d.sl))] as [string, number])); // biome-ignore format: gọn
    const traTheo = async (h: HoaDon) => {
      const ds = soanTra(h);
      if (!ds) return null;
      const c = await chu.get(`/api/chung-tu/${h.id}`);
      const tien = ds.reduce((a, x) => a + x.tien, 0);
      const phi = r() < 0.25 ? so(0, Math.min(tien, 9000)) : 0;
      const tru = h.khach ? Math.min(Math.max(no.get(h.khach)!, 0), tien - phi) : 0;
      return { ds, tien, phi, tru, gui: { khoa_lap: khoa(), hoa_don_id: h.id, phi_tra: phi, dong: ds.map((x) => ({ dong_goc_id: c.dong[h.dong.indexOf(x.d)].id, so_luong: x.sl })) } }; // biome-ignore format: gọn
    };

    const lam: Record<string, () => Promise<number>> = {
      ban: async () => {
        const khach = r() < 0.65 ? chon([...no.keys()]) : null;
        const s = soanBan(lapDong(), khach);
        const tra = chiaTra(s.tong, !!khach);
        const truoc = await giaVon();
        const du = duKho(s.dong);
        const x = await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), khach_id: khach, giam_gia: s.giam, thu_khac: s.phu, voucher: s.voucher, diem_dung: s.diemDung, dong: guiDong(s.dong), thanh_toan: tra.gui }); // biome-ignore format: gọn
        expect([x.status === 200, x.body.loi]).toEqual([du, du ? undefined : x.body.loi]);
        if (x.status === 200) await ghiBan(s, x.body, tra, truoc);
        return x.status;
      },
      sua: async () => {
        const cu = hds.filter((h) => !h.don);
        if (!cu.length) return 0;
        const h = chon(cu);
        const s = soanBan(r() < 0.5 ? h.dong.map((d) => ({ ...d, sl: r() < 0.5 ? d.sl : d.sl + 1, daTra: 0, tienTra: 0 })) : lapDong(), h.khach, h);
        const tra = chiaTra(s.tong, !!h.khach);
        const them = new Map(canKho(h.dong));
        const du = duKho(s.dong, them);
        const x = await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), thay_cho_id: h.id, khach_id: h.khach, giam_gia: s.giam, thu_khac: s.phu, voucher: s.voucher, diem_dung: s.diemDung, dong: guiDong(s.dong), thanh_toan: tra.gui }); // biome-ignore format: gọn
        if (x.status === 200) {
          expect([h.tra.length, du]).toEqual([0, true]);
          soHd(h, -1);
          // Giá vốn lúc sửa: kho đã nhận lại hàng của hóa đơn cũ, nên chỉ kiểm tiền ở đây, giá vốn đã có đối soát.
          const c = await chu.get(`/api/chung-tu/${x.body.id}`);
          expect([c.tien_hang, c.giam_gia, c.phu_phi, c.tong]).toEqual([s.hang, s.giam, s.phu, s.tong]);
          for (const [i, d] of s.dong.entries()) Object.assign(d, { thu: c.dong[i].thanh_tien - c.dong[i].giam_phan_bo, von: Number(c.dong[i].gia_tri_von) }); // biome-ignore format: gọn
          soHd({ id: x.body.id, ma: x.body.ma, khach: s.khach, dong: s.dong, tong: s.tong, no: s.tong - tra.thu, quy: tra.thuc, diemDung: s.diemDung, voucher: s.voucher, don: null, coc: 0, tra: [] }, 1); // biome-ignore format: gọn
        } else expect(h.tra.length > 0 || !du || (!!h.khach && diem.get(h.khach)! < diemHd(h)), x.body.loi).toBe(true);
        return x.status;
      },
      tra: async () => {
        if (!hds.length) return 0;
        const h = chon(hds);
        const t = await traTheo(h);
        if (!t) return 0;
        const pt = chonPt();
        const x = await chu.thu('POST', '/api/tra-hang', { ...t.gui, phuong_thuc: pt });
        if (x.status !== 200) return x.status;
        expect(x.body.chi).toBe(t.tien - t.phi - t.tru);
        soTra(
          {
            id: x.body.id,
            hd: h,
            dong: t.ds,
            tien: t.tien,
            phi: t.phi,
            tru: t.tru,
            khach: h.khach,
            quy: PT[pt],
            kho: khoTra(t.ds),
            von: vonTra(t.ds),
          },
          1,
        );
        return 200;
      },
      traKhong: async () => {
        const x0 = chon(tho);
        const sl = chon([1, 2, 0.5]);
        const tien = chiaTien(nghin(sl) * x0.gia, 1000);
        const khach = r() < 0.5 ? chon([...no.keys()]) : null;
        const pt = chonPt();
        const tru = khach ? Math.min(Math.max(no.get(khach)!, 0), tien) : 0;
        const x = await chu.post('/api/tra-hang', { khoa_lap: khoa(), khach_id: khach, phuong_thuc: pt, dong: [{ don_vi_id: x0.dv, so_luong: sl, don_gia: x0.gia }] }); // biome-ignore format: gọn
        soTra({ id: x.id, hd: null, dong: [], tien, phi: 0, tru, khach, quy: PT[pt], kho: [[x0.id, nghin(sl)]], von: await vonCua(x.id) }, 1);
        return 200;
      },
      doi: async () => {
        if (!hds.length) return 0;
        const h = chon(hds);
        const t = await traTheo(h);
        if (!t) return 0;
        const dong = lapDong();
        const hang = dong.reduce((a, d) => a + tienDong(d), 0);
        const giam = r() < 0.3 ? so(0, Math.min(hang, 3000)) : 0;
        const ghiNo = h.khach && r() < 0.4 ? so(0, hang - giam) : 0;
        const chi = t.tien - t.phi - t.tru;
        const pt = chonPt();
        const { khoa_lap, ...tra } = t.gui;
        const them = new Map<string, number>();
        for (const [k, n] of khoTra(t.ds)) them.set(k, (them.get(k) ?? 0) + n);
        const du = duKho(dong, them);
        const x = await chu.thu('POST', '/api/doi-hang', { tra: { khoa_lap, ...tra }, ban: { khoa_lap: khoa(), giam_gia: giam, dong: guiDong(dong) }, phuong_thuc: pt, ghi_no: ghiNo, chenh: hang - giam - ghiNo - chi }); // biome-ignore format: gọn
        if (x.status !== 200) {
          expect(du, x.body.loi).toBe(false);
          return x.status;
        }
        soTra(
          {
            id: x.body.tra.id,
            hd: h,
            dong: t.ds,
            tien: t.tien,
            phi: t.phi,
            tru: t.tru,
            khach: h.khach,
            quy: PT[pt],
            kho: khoTra(t.ds),
            von: vonTra(t.ds),
          },
          1,
        );
        const c = await chu.get(`/api/chung-tu/${x.body.ban.id}`);
        for (const [i, d] of dong.entries())
          Object.assign(d, { thu: c.dong[i].thanh_tien - c.dong[i].giam_phan_bo, von: Number(c.dong[i].gia_tri_von) });
        expect(c.tong).toBe(hang - giam);
        soHd({ id: x.body.ban.id, ma: x.body.ban.ma, khach: h.khach, dong, tong: hang - giam, no: ghiNo, quy: [[PT[pt], hang - giam - ghiNo]], diemDung: 0, voucher: null, don: null, coc: 0, tra: [] }, 1); // biome-ignore format: gọn
        return 200;
      },
      dat: async () => {
        const khach = chon([...no.keys()]);
        const dong = lapDong().map((d) => ({ ...d, gia: d.mon.gia, giam: 0, sl: d.mon.kho.length === 1 && d.sl < 1 ? 2 : Math.ceil(d.sl) + 1 }));
        const tong = dong.reduce((a, d) => a + tienDong(d), 0);
        const coc = r() < 0.7 ? so(1, tong) : 0;
        const pt = chonPt();
        const x = await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: khach, coc, phuong_thuc: pt, dong: guiDong(dong) });
        quy[PT[pt]] += coc;
        const c = await chu.get(`/api/chung-tu/${x.id}`);
        dons.push({ id: x.id, khach, coc, dong: dong.map((d, i) => ({ mon: d.mon, sl: d.sl, giao: 0, id: c.dong[i].id })) });
        return 200;
      },
      giao: async () => {
        const cho = dons.filter((d) => d.dong.some((x) => x.giao < x.sl));
        if (!cho.length) return 0;
        const don = chon(cho);
        const lay = don.dong.filter((x) => x.giao < x.sl).map((x) => ({ x, sl: r() < 0.5 ? x.sl - x.giao : so(1, x.sl - x.giao) }));
        const dong: Dong[] = lay.map(({ x, sl }) => ({ mon: x.mon, sl, gia: x.mon.gia, giam: 0, thu: 0, daTra: 0, tienTra: 0, von: 0 }));
        const hang = dong.reduce((a, d) => a + tienDong(d), 0);
        const coc = Math.min(don.coc, hang);
        const tra = chiaTra(hang - coc, true);
        const truoc = await giaVon();
        const x = await chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), khach_id: don.khach, don_dat_id: don.id, dong: guiDong(dong).map((d, i) => ({ ...d, dong_dat_id: lay[i]!.x.id })), thanh_toan: tra.gui }); // biome-ignore format: gọn
        expect(x.status === 200, x.body.loi).toBe(duKho(dong));
        if (x.status !== 200) return x.status;
        await ghiBan({ hang, giam: 0, voucher: null, diemDung: 0, phu: 0, tong: hang, khach: don.khach, dong }, x.body, tra, truoc, don, coc);
        for (const l of lay) l.x.giao += l.sl;
        return 200;
      },
      ketThuc: async () => {
        if (dons.length < 3) return 0;
        const don = chon(dons);
        const pt = chonPt();
        const x = await chu.thu('POST', `/api/chung-tu/${don.id}/ket-thuc`, { phuong_thuc: pt });
        if (x.status !== 200) {
          expect([don.coc, don.dong.every((d) => d.giao === d.sl)]).toEqual([0, true]);
          return x.status;
        }
        expect(x.body.hoan).toBe(don.coc);
        quy[PT[pt]] -= don.coc;
        don.coc = 0;
        dons.splice(dons.indexOf(don), 1);
        return 200;
      },
      huyHd: async () => {
        // Đơn đặt đã kết thúc thì hủy hóa đơn giao sẽ mở lại đơn: phần đó có bài riêng, ở đây chỉ hủy khi đơn còn mở.
        const ds = hds.filter((h) => !h.don || dons.includes(h.don));
        if (!ds.length) return 0;
        const h = chon(ds);
        const x = await chu.thu('POST', `/api/chung-tu/${h.id}/huy`, HUY);
        if (x.status !== 200) {
          expect(h.tra.length > 0 || (!!h.khach && diem.get(h.khach)! < diemHd(h)), x.body.loi).toBe(true);
          return x.status;
        }
        expect(h.tra.length).toBe(0);
        soHd(h, -1);
        if (h.don) for (const [i, d] of h.dong.entries()) h.don.dong.find((y) => y.mon.dv === d.mon.dv && i >= 0)!.giao -= d.sl;
        return 200;
      },
      huyTra: async () => {
        if (!tras.length) return 0;
        const t = chon(tras);
        const du = t.kho.reduce((g, [h, n]) => g.set(h, (g.get(h) ?? 0) + n), new Map<string, number>());
        const x = await chu.thu('POST', `/api/chung-tu/${t.id}/huy`, HUY);
        if (x.status !== 200) {
          expect([...du].some(([h, n]) => kho.get(h)! < n) || /đổi/i.test(x.body.loi), x.body.loi).toBe(true);
          return x.status;
        }
        soTra(t, -1);
        return 200;
      },
      sanXuat: async () => {
        const n = so(1, 4);
        const can: [string, number][] = [[tho[2]!.id, 1500 * n], [tho[3]!.id, 1000 * n]]; // biome-ignore format: gọn
        const x = await chu.thu('POST', '/api/san-xuat', { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: lap.dv, so_luong: n }] });
        expect(x.status === 200, x.body.loi).toBe(can.every(([h, k]) => kho.get(h)! >= k));
        if (x.status !== 200) return x.status;
        doiKho(can, -1);
        doiKho([[lap.id, n * 1000]], 1);
        return 200;
      },
      nhap: async () => {
        const x0 = chon(tho);
        const n = so(5, 40);
        const gia = so(1000, 45_000);
        const giam = r() < 0.3 ? so(0, 5000) : 0;
        const tong = n * gia - giam;
        quy.vi -= tong;
        await chu.post('/api/nhap-hang', { cho_quy_am: true, khoa_lap: khoa(), hoan_thanh: true, giam_gia: giam, da_tra: tong, phuong_thuc: 'vi', dong: [{ don_vi_id: x0.dv, so_luong: n, don_gia: gia }] }); // biome-ignore format: gọn
        doiKho([[x0.id, n * 1000]], 1);
        return 200;
      },
      thuNo: async () => {
        const k = chon([...no.keys()].filter((x) => no.get(x)! > 0));
        if (!k) return 0;
        const giamNo = r() < 0.4 ? so(0, Math.min(no.get(k)!, 5000)) : 0;
        const n = so(giamNo ? 0 : 1, Math.max(giamNo ? 0 : 1, no.get(k)! - giamNo));
        if (!n && !giamNo) return 0;
        const pt = chonPt();
        await chu.post(`/api/doi-tac/${k}/thanh-toan`, { khoa_lap: khoa(), so_tien: n, chiet_khau: giamNo, phuong_thuc: pt });
        no.set(k, no.get(k)! - n - giamNo);
        quy[PT[pt]] += n;
        ck += giamNo;
        return 200;
      },
    };
    const viec = ['ban', 'ban', 'ban', 'ban', 'sua', 'sua', 'sua', 'tra', 'tra', 'traKhong', 'doi', 'doi', 'dat', 'giao', 'giao', 'ketThuc', 'huyHd', 'huyTra', 'sanXuat', 'nhap', 'nhap', 'thuNo']; // biome-ignore format: gọn
    const dem = new Map<string, number>();
    for (let i = 1; i <= BUOC; i++) {
      const v = chon(viec);
      const noi = `hạt ${hat}, bước ${i} (${v})`;
      let ma: number;
      try {
        ma = await lam[v]!();
      } catch (e) {
        throw new Error(`${noi}: ${(e as Error).message}`, { cause: e });
      }
      dem.set(`${v}:${ma}`, (dem.get(`${v}:${ma}`) ?? 0) + 1);
      expect([0, 200, 400, 409], noi).toContain(ma);
      const cua = async (sql: string, ts: unknown[] = []) => Object.fromEntries((await m.db.q(sql, ts)).map((x) => [x.k, Number(x.v)]));
      const t = await cua('select hang_hoa_id as k, round(so_luong * 1000) as v from ton_kho where chi_nhanh_id = $1', [m.a]);
      expect(Object.fromEntries([...kho.keys()].map((h) => [h, t[h] ?? 0])), `${noi}: tồn`).toEqual(Object.fromEntries(kho));
      expect(await cua(`select id as k, no as v from doi_tac where loai = 'khach'`), `${noi}: nợ`).toEqual(Object.fromEntries(no));
      expect(await cua(`select id as k, diem as v from doi_tac where loai = 'khach'`), `${noi}: điểm`).toEqual(Object.fromEntries(diem));
      const q = await cua(`select k.loai as k, sum(case p.chieu when 'thu' then p.so_tien else -p.so_tien end) as v from phieu_quy p join tai_khoan_quy k on k.id = p.tai_khoan_id group by 1`); // biome-ignore format: gọn
      expect({ tien_mat: 0, ngan_hang: 0, vi: 0, ...q }, `${noi}: quỹ`).toEqual(quy);
      const coc = await cua(`select id as k, coc_con as v from chung_tu where loai = 'DH'`);
      for (const d of dons) expect(coc[d.id], `${noi}: cọc`).toBe(d.coc);
      expect((await m.db.q('select ma from voucher where chung_tu_id is not null order by ma')).map((x) => x.ma), `${noi}: voucher đã dùng`).toEqual([...vc].filter(([, x]) => x.dung).map(([x]) => x).sort()); // biome-ignore format: gọn
      if (i % 10 === 0 || i === BUOC) {
        await kiemSo(m.db);
        expect((await doiSoat(m.db)).flatMap((x) => x.lech), noi).toEqual([]); // biome-ignore format: gọn
      }
    }
    if (process.env.NGAU_NHIEN_IN)
      process.stderr.write(`${[hat, JSON.stringify(Object.fromEntries([...dem].sort())), hds.length, tras.length].join(' ')}\n`);
    // Báo cáo tài chính phải bằng đúng tổng các hóa đơn, phiếu trả bài thử tự giữ.
    const bc = await chu.get(`/api/bao-cao/tai-chinh?tu=${homNay()}&den=${homNay()}`);
    const tienBan = hds.reduce((a, h) => a + h.tong, 0);
    const tienTra = tras.reduce((a, t) => a + t.tien - t.phi, 0);
    expect([bc.doanh_thu, bc.chiet_khau_cho_khach]).toEqual([tienBan - tienTra, ck]);
    const von = hds.reduce((a, h) => a + h.dong.reduce((b, d) => b + d.von, 0), 0) - tras.reduce((a, t) => a + t.von, 0);
    expect(Math.abs(bc.gia_von - von), `giá vốn ${bc.gia_von}, tự cộng ${von}`).toBeLessThanOrEqual(1);
    expect(bc.lai_gop).toBe(bc.doanh_thu - bc.gia_von);
    if (BUOC >= 200) for (const v of Object.keys(lam)) expect(dem.get(`${v}:200`) ?? 0, v).toBeGreaterThan(0);
  }, 3_600_000);
});
