// Giỏ hàng khi có việc xảy ra giữa chừng: đổi số lượng, đơn giá sau khi giảm giá, đổi khách và bảng giá lúc giá mới chưa về, giá của cửa hàng vừa đổi.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HangTim } from '../shared/kieu.ts';
import { oVuaDoi, type Toi } from '../web/src/api.ts';
import { mauIn, type PhieuIn } from '../web/src/in.ts';
import { boCho, type Cho, choTheoCN, demCho, docCho, guiCho, themCho } from '../web/src/mat-mang.ts';
import {
  apGia,
  boGia,
  botSl,
  chonBangGia,
  congSl,
  type DongGio,
  dangChoGia,
  dauHoaDon,
  doiKhach,
  giamDongTay,
  giaVuaDoi,
  gioKm,
  type HoaDon,
  hoiLaiGia,
  KHONG_GIAM,
  type Khach,
  moi,
  themDong,
  tinh,
} from '../web/src/trang/gio-hang.ts';

const may = vi.hoisted(() => {
  // Object.keys(localStorage) phải ra tên các ô, như trình duyệt.
  const o: Record<string, string> = {};
  const goi = {
    getItem: (k: string) => o[k] ?? null,
    setItem: (k: string, v: string) => {
      o[k] = v;
    },
    removeItem: (k: string) => {
      delete o[k];
    },
  };
  globalThis.localStorage = new Proxy(o, { get: (_, k) => goi[k as 'getItem'] ?? o[k as string] }) as never;
  globalThis.window = { dispatchEvent: () => true } as never;
  return o;
});

const hang = (o: Partial<HangTim> = {}) =>
  ({ don_vi_id: 'dv1', hang_hoa_id: 'h1', ma: 'SP01', ten: 'Phân thử', don_vi: 'kg', don_vi_goc: 'kg', quy_doi: '1', gia_ban: 100_000, mau_ghi_chu: '', theo_doi: 'khong', ...o }) as HangTim; // biome-ignore format: gọn
const d = (o: Partial<DongGio> = {}): DongGio => ({ ...themDong([], hang())[0]!, ...o });
const hd = (o: Partial<HoaDon> = {}): HoaDon => ({ ...moi(1), dong: [d()], ...o });
const khach = (o: Partial<Khach> = {}): Khach => ({ id: 'k1', ten: 'Khách', sdt: '', no: 0, ...o });

describe('giảm giá tay đi theo số lượng và đơn giá', () => {
  it('giảm theo phần trăm: đổi số lượng, đổi đơn giá thì tiền giảm tính lại', () => {
    expect([1, 3, 0.5].map((sl) => giamDongTay(d({ sl, giamPt: 10 })))).toEqual([10_000, 30_000, 5000]);
    expect(giamDongTay(d({ sl: 3, gia: 90_000, giamPt: 10 }))).toBe(27_000);
    expect(giamDongTay(d({ sl: 3, giamPt: 0 }))).toBe(0);
  });
  it('gõ thẳng giá bán: mỗi món vẫn bán đúng giá đó, giá niêm yết thấp hơn thì không giảm', () => {
    expect([1, 3, 1.5].map((sl) => giamDongTay(d({ sl, giaBan: 80_000 })))).toEqual([20_000, 60_000, 30_000]);
    expect(giamDongTay(d({ gia: 70_000, giaBan: 80_000 }))).toBe(0);
  });
  it('gõ số tiền giảm: giữ nguyên cho cả dòng', () => {
    expect([1, 3].map((sl) => giamDongTay(d({ sl, giam: 15_000 })))).toEqual([15_000, 15_000]);
  });
  it('tổng hóa đơn, khuyến mại và việc cộng dồn dòng cùng theo số giảm đó', () => {
    expect(tinh(hd({ dong: [d({ sl: 3, giamPt: 10 })] }), [], [], 0).tong).toBe(270_000);
    expect(tinh(hd({ dong: [d({ sl: 3, giaBan: 80_000 })] }), [], [], 0).tong).toBe(240_000);
    expect(gioKm(hd({ dong: [d({ giamPt: 10 }), d({ giaBan: 90_000 }), d({ giamPt: 0 })] }), []).map((x) => x.giamTay)).toEqual([1, 1, 0]);
    // Dòng đang giảm giá thì quét thêm ra dòng mới; giảm 0% cũng như chưa giảm.
    expect(themDong([d({ giamPt: 10 })], hang()).map((x) => x.sl)).toEqual([1, 1]);
    expect(themDong([d({ giamPt: 0 })], hang()).map((x) => x.sl)).toEqual([2]);
    expect(giamDongTay({ ...d({ sl: 2, giamPt: 10, giam: 5, giaBan: 1 }), ...KHONG_GIAM })).toBe(0);
  });
});

describe('số lượng lẻ', () => {
  it('cộng, bớt không dính sai số nhị phân; bớt không bao giờ làm số lượng tăng', () => {
    expect([congSl(0.1, 0.2), congSl(4.1, -1), congSl(1.005, 2)]).toEqual([0.3, 3.1, 3.005]);
    expect([5, 2, 1, 4.1, 1.5, 0.5, 0.001].map(botSl)).toEqual([4, 1, 1, 3.1, 1, 0.5, 0.001]);
  });
});

describe('bảng giá đi theo khách', () => {
  const si = khach({ id: 'si', bangGia: 'BGSI' });
  it('chọn khách sỉ thì theo bảng của nhóm, bỏ khách hay đổi sang khách thường thì về bảng trước đó', () => {
    const a = doiKhach(hd({ diem: 5 }), si);
    expect(a).toMatchObject({ bangGia: 'BGSI', bangGiaTruoc: '', choGia: { tu: '' }, diem: 0, khach: { id: 'si' } });
    expect(doiKhach(a, null)).toMatchObject({ bangGia: '', bangGiaTruoc: undefined, khach: null });
    expect(doiKhach(a, khach())).toMatchObject({ bangGia: '', bangGiaTruoc: undefined });
    // Đổi sang một khách sỉ khác thì bảng để quay về vẫn là bảng ban đầu, không phải bảng của khách sỉ trước.
    expect(doiKhach(doiKhach(hd({ bangGia: 'LE' }), si), khach({ bangGia: 'BG2' }))).toMatchObject({ bangGia: 'BG2', bangGiaTruoc: 'LE' });
  });
  it('người bán tự chọn bảng giá thì bỏ khách không kéo bảng giá đó về', () => {
    const a = chonBangGia(doiKhach(hd(), si), 'LE');
    expect(doiKhach(a, null).bangGia).toBe('LE');
  });
  it('giỏ trống thì đổi bảng xong ngay, không phải chờ giá', () => {
    expect(chonBangGia(hd({ dong: [] }), 'LE')).toMatchObject({ bangGia: 'LE' });
    expect(chonBangGia(hd({ dong: [] }), 'LE').choGia).toBeUndefined();
    expect(chonBangGia(hd({ bangGia: 'LE' }), 'LE').choGia).toBeUndefined();
  });
  it('bỏ khách thì thôi nhờ bên giao thu tiền, vì khách lẻ phải trả đủ', () => {
    const giao = { thu_ho: true, nguoi_nhan: 'A' } as never;
    expect(doiKhach(hd({ khach: si, giao }), null).giao).toMatchObject({ thu_ho: false, nguoi_nhan: 'A' });
    expect(doiKhach(hd({ khach: si, giao }), khach()).giao).toMatchObject({ thu_ho: true });
  });
});

describe('giá của bảng giá mới về chậm', () => {
  const cho = chonBangGia(hd({ dong: [d(), d({ k: 'b', hang: 'h2', dv: 'dv2', gia: 50_000 })] }), 'SI');
  const gia = [
    { don_vi_id: 'dv1', gia_ban: 80_000 },
    { don_vi_id: 'dv2', gia_ban: 40_000 },
  ];
  it('giá về đúng bảng đang chọn thì vào giỏ và hết chờ; dòng người bán tự sửa giá thì giữ', () => {
    const r = apGia({ ...cho, dong: [cho.dong[0]!, { ...cho.dong[1]!, suaGia: true }] }, 'SI', gia, new Set(['h1', 'h2']));
    expect([r.dong.map((x) => x.gia), r.choGia]).toEqual([[80_000, 50_000], undefined]);
  });
  it('trong lúc chờ đã đổi sang bảng khác thì bỏ lượt giá cũ', () => {
    const doi = chonBangGia(cho, 'LE');
    expect(apGia(doi, 'SI', gia, new Set(['h1', 'h2']))).toBe(doi);
    expect(doi.choGia).toEqual({ tu: '' });
  });
  it('món quét thêm sau khi đã hỏi giá thì vẫn chờ lượt sau', () => {
    const r = apGia(cho, 'SI', gia.slice(0, 1), new Set(['h1']));
    expect([r.dong.map((x) => x.gia), r.choGia]).toEqual([[80_000, 50_000], { tu: '' }]);
  });
  it('không lấy được giá thì ô Bảng giá quay về bảng mà giỏ đang tính theo', () => {
    expect(boGia(cho, 'SI')).toMatchObject({ bangGia: '', choGia: undefined });
    expect(boGia(cho, 'LE')).toBe(cho);
    const xong = hd();
    expect(apGia(xong, '', gia, new Set(['h1']))).toBe(xong);
    expect(boGia(xong, '')).toBe(xong);
  });
});

describe('hỏi giá lúc mất mạng thì tạm dùng bản lưu trên máy', () => {
  const da = new Set(['h1']);
  const tam = apGia(chonBangGia(hd(), 'SI'), 'SI', [{ don_vi_id: 'dv1', gia_ban: 80_000 }], da, true);
  it('bán được ngay, nhưng còn nhớ là phải hỏi lại', () => {
    expect([tam.dong[0]!.gia, tam.choGia, dangChoGia(tam)]).toEqual([80_000, { tu: 'SI', luu: true }, false]);
    expect(dangChoGia(chonBangGia(hd(), 'SI'))).toBe(true);
    expect(dangChoGia(hd())).toBe(false);
  });
  it('máy chủ trả lời thì theo giá thật và hết phải hỏi', () => {
    const that = apGia(tam, 'SI', [{ don_vi_id: 'dv1', gia_ban: 78_000 }], da);
    expect([that.dong[0]!.gia, that.choGia]).toEqual([78_000, undefined]);
  });
  it('đổi tiếp sang bảng khác thì lại phải chờ, không lấy được thì về đúng bảng đang tạm dùng', () => {
    const doi = chonBangGia(tam, 'LE');
    expect([doi.choGia, dangChoGia(doi)]).toEqual([{ tu: 'SI' }, true]);
    expect(boGia(doi, 'LE')).toMatchObject({ bangGia: 'SI', choGia: undefined });
    expect(hoiLaiGia(tam).choGia).toEqual({ tu: 'SI' });
    // Đang chờ sẵn rồi thì giữ bảng mà giỏ đang tính theo.
    expect(hoiLaiGia(doi).choGia).toEqual({ tu: 'SI' });
  });
});

describe('nhận ra hóa đơn vừa bị sửa', () => {
  it('máy chủ đổi giá thì vẫn là hóa đơn đó; người bán sửa gì cũng khác', () => {
    const a = hd();
    const dau = dauHoaDon(a);
    expect(dauHoaDon({ ...a, choGia: { tu: '' }, dong: [{ ...a.dong[0]!, gia: 1 }] })).toBe(dau);
    for (const o of [
      { ghiChu: 'x' },
      { bangGia: 'SI' },
      { khach: khach() },
      { dong: [{ ...a.dong[0]!, sl: 2 }] },
      { dong: [...a.dong, d({ k: 'b' })] },
      moi(2),
    ])
      expect(dauHoaDon({ ...a, ...o })).not.toBe(dau);
  });
});

describe('giá của cửa hàng vừa đổi trong lúc giỏ đang mở', () => {
  const nay = [{ don_vi_id: 'dv1', gia_ban: 120_000 }];
  it('chỉ báo dòng đang theo giá cửa hàng', () => {
    expect(giaVuaDoi(d(), nay)).toBe(120_000);
    expect(giaVuaDoi(d({ gia: 120_000 }), nay)).toBeNull();
    expect(giaVuaDoi(d({ dv: 'khac' }), nay)).toBeNull();
    for (const o of [{ suaGia: true }, { quaKm: { id: 'x', ten: 'Tặng' } }, { dongDat: { id: 'x', sl: 1, giam: 0 } }])
      expect(giaVuaDoi(d(o), nay)).toBeNull();
  });
});

describe('hóa đơn bán lúc mất mạng còn nằm trên máy', () => {
  const c = (khoa: string): Cho => ({ khoa, body: { khoa_lap: khoa }, hd: {}, tong: 1000, luc: '2026-12-24T10:00:00Z' });
  beforeEach(() => {
    for (const k of Object.keys(may)) delete may[k];
    themCho('sq.cho.toi.cn1', c('a'));
    themCho('sq.cho.toi.cn1', c('b'));
    themCho('sq.cho.toi.cn2', c('x'));
    themCho('sq.cho.nguoi-khac.cn1', c('y'));
  });
  it('đếm đủ mọi chi nhánh của đúng người đó', () => {
    expect([demCho('toi'), demCho('toi', 'cn1'), demCho('ai-do')]).toEqual([3, 1, 0]);
    expect(choTheoCN('toi').sort()).toEqual([['cn1', 2], ['cn2', 1]]); // biome-ignore format: gọn
    boCho('sq.cho.toi.cn2', 'x');
    expect(choTheoCN('toi')).toEqual([['cn1', 2]]);
    expect(demCho('toi')).toBe(2);
  });
  const loi = (ma: number) => Object.assign(new Error(`lỗi ${ma}`), { ma });
  it('máy chủ bảo gửi chậm lại, mất mạng, hết phiên, hỏng: dừng, không ghi là bị từ chối', async () => {
    for (const ma of [429, 0, 401, 500, 503]) {
      const gui = vi.fn().mockRejectedValue(loi(ma));
      expect(await guiCho('sq.cho.toi.cn1', gui)).toEqual([]);
      expect(gui).toHaveBeenCalledTimes(1);
      expect(docCho('sq.cho.toi.cn1').map((x) => x.loi)).toEqual([undefined, undefined]);
    }
  });
  it('máy chủ từ chối một hóa đơn thì ghi lý do và gửi tiếp hóa đơn sau', async () => {
    const gui = vi.fn().mockRejectedValueOnce(loi(409)).mockResolvedValueOnce({ ma: 'HD2' });
    expect(await guiCho('sq.cho.toi.cn1', gui)).toEqual(['HD2']);
    expect(docCho('sq.cho.toi.cn1').map((x) => [x.khoa, x.loi])).toEqual([['a', 'lỗi 409']]);
  });
});

describe('in lại hóa đơn khách còn nợ', () => {
  const tl = { kho_in: 'K80', dia_chi: '', sdt: '', ten_cua_hang: 'Cửa hàng thử', loi_cam_on: '', in_qr: true } as unknown as Toi['thiet_lap'];
  const tk = { id: 't', ten: 'NH', ngan_hang: 'VCB', ma_ngan_hang: '970436', so_tai_khoan: '0000000000', chu_tai_khoan: 'THU' } as never;
  const p = (o: Partial<PhieuIn> = {}): PhieuIn => ({ loai: 'HD', ma: 'HD000001', trang_thai: 'hoan_thanh', nguoi_tao: 'Thu ngân', ghi_chu: '', tien_hang: 100_000, giam_gia: 0, phu_phi: 0, tong: 100_000, khach_dua: 20_000, da_tra: 20_000, dong: [], ...o }); // biome-ignore format: gọn
  const chu = (o: Partial<PhieuIn> = {}, tamTinh = false) => {
    const h = mauIn(p(o), tl, { tk, tamTinh });
    return [/Còn nợ[^<]*/.exec(h)?.[0], /Quét mã để chuyển ([\d.]+)/.exec(h)?.[1]];
  };
  it('mã QR không đòi quá số khách còn nợ', () => {
    expect(chu()).toEqual(['Còn nợ', '80.000']);
    expect(chu({ doi_tac_no: 80_000 })).toEqual(['Còn nợ', '80.000']);
    expect(chu({ doi_tac_no: 500_000 })).toEqual(['Còn nợ', '80.000']);
    expect(chu({ doi_tac_no: 30_000 })).toEqual(['Còn nợ lúc mua', '30.000']);
    expect(chu({ doi_tac_no: 0 })).toEqual(['Còn nợ lúc mua', undefined]);
    expect(chu({ doi_tac_no: -5000 })).toEqual(['Còn nợ lúc mua', undefined]);
  });
  it('phiếu tạm tính chưa ghi sổ thì mã QR là số phải trả của giỏ', () => {
    expect(chu({ da_tra: 0, doi_tac_no: 30_000 }, true)[1]).toBe('100.000');
  });
});

describe('biểu mẫu sửa', () => {
  it('kể đúng những ô người dùng vừa đổi, kể cả danh sách và ô vừa để trống', () => {
    const lucMo = { ten: 'A', gia: 100, nhom: ['x'], ghi: 'cũ', anh: undefined };
    expect(oVuaDoi(lucMo, { ...lucMo })).toEqual([]);
    expect(oVuaDoi(lucMo, { ...lucMo, gia: 120, nhom: ['x', 'y'], ghi: '', anh: 'data' })).toEqual(['gia', 'nhom', 'ghi', 'anh']);
  });
});

describe('đồng hồ của máy bán chạy sai thì theo giờ máy chủ', () => {
  const THAT = Date.parse('2026-12-25T03:00:00Z'); // 10 giờ sáng ở Việt Nam
  const GIO = 3600_000;
  /** Mở app lại từ đầu; chỉ những gì nhớ trên máy là còn. */
  const moApp = async () => (vi.resetModules(), { ...(await import('../web/src/api.ts')), ...(await import('../web/src/in.ts')) });
  /** Hỏi máy chủ một lần lúc `that`. Đồng hồ máy này sai `lech`, cả đi lẫn về mất `mat`, tính bằng mili giây. */
  const hoi = async (
    app: Awaited<ReturnType<typeof moApp>>,
    that: number,
    lech: number,
    { mat = 100, dau = { 'x-gio': String(that + mat / 2) } as object } = {},
  ) => {
    vi.setSystemTime(that + lech);
    vi.stubGlobal('fetch', async () => {
      vi.setSystemTime(that + lech + mat);
      return new Response('{}', { headers: { ...dau } });
    });
    await app.lay('/api/song');
    return app.bayGio() - (that + mat);
  };
  beforeEach(() => {
    delete may['sq.lech_gio'];
    vi.useFakeTimers({ toFake: ['Date'], now: THAT });
    return () => (vi.useRealTimers(), vi.unstubAllGlobals());
  });

  it('chậm gần 7 phút, nhanh 15 tiếng vì đặt nhầm múi giờ: hỏi máy chủ một lần là đúng giờ, đúng ngày', async () => {
    for (const lech of [-407_000, 15 * GIO]) {
      const app = await moApp();
      expect(Math.abs(await hoi(app, THAT, lech))).toBeLessThanOrEqual(50);
      expect([app.ngayVN(), app.ngayVN(1)]).toEqual(['2026-12-25', '2026-12-24']);
      expect(app.baoGiaTu({ loai: 'HD', ma: 'HD1', dong: [] } as unknown as PhieuIn).thoi_gian).toMatch(/^2026-12-25T03:00:/);
    }
  });
  it('mở app lại lúc mất mạng vẫn nhớ đồng hồ lệch bao nhiêu', async () => {
    await hoi(await moApp(), THAT, 15 * GIO);
    vi.setSystemTime(THAT + 16 * GIO);
    expect(Math.abs((await moApp()).bayGio() - (THAT + GIO))).toBeLessThanOrEqual(50);
  });
  it('người dùng chỉnh lại đồng hồ lúc app đang mở: lần hỏi sau là theo kịp', async () => {
    const app = await moApp();
    await hoi(app, THAT, -407_000);
    expect(Math.abs(await hoi(app, THAT + GIO, 0))).toBeLessThanOrEqual(50);
  });
  it('mạng chậm 20 giây không làm sai số đã biết; câu trả lời không kèm giờ thì bỏ qua', async () => {
    const app = await moApp();
    const dung = await hoi(app, THAT, -407_000);
    // Máy chủ trả lời ngay rồi đường về mới kẹt: lấy điểm giữa lúc gửi và lúc nhận là lệch 10 giây.
    expect(await hoi(app, THAT + GIO, -407_000, { mat: 20_000, dau: { 'x-gio': String(THAT + GIO + 20) } })).toBe(dung);
    expect(await hoi(app, THAT + 2 * GIO, -407_000, { dau: {} })).toBe(dung);
  });
  it('máy chủ sai giờ sau khi mất điện: biết nhờ giờ Cloudflare ghi, app theo giờ đó, máy chủ chỉnh xong thì hết báo', async () => {
    const app = await moApp();
    const doi = vi.spyOn(window, 'dispatchEvent');
    const soLanBao = () => doi.mock.calls.filter(([e]) => e.type === 'gio').length;
    for (const cham of [GIO / 15, 60 * GIO, THAT - 1000]) {
      const dau = { 'x-gio': String(THAT - cham), date: new Date(THAT).toUTCString() };
      // Máy bán chạy đúng, rồi tới trình duyệt mở ngay trên máy chủ nên sai giống máy chủ.
      for (const may of [0, -cham]) {
        expect(Math.abs(await hoi(app, THAT, may, { dau }))).toBeLessThanOrEqual(1000);
        expect([app.ngayVN(), app.mayChuSaiGio()]).toEqual(['2026-12-25', -cham]);
      }
    }
    expect(soLanBao()).toBe(3);
    await hoi(app, THAT, 0);
    expect([app.mayChuSaiGio(), soLanBao()]).toEqual([0, 4]);
    doi.mockRestore();
  });
  it('máy bán sai giờ hay báo cáo chạy hai phút thì không đổ cho máy chủ', async () => {
    const app = await moApp();
    await hoi(app, THAT, 15 * GIO, { dau: { 'x-gio': String(THAT + 50), date: new Date(THAT).toUTCString() } });
    await hoi(app, THAT, 15 * GIO, { mat: 120_000, dau: { 'x-gio': String(THAT + 20), date: new Date(THAT + 119_000).toUTCString() } });
    expect(app.mayChuSaiGio()).toBe(0);
  });
  it('đồng hồ đúng, chênh chưa tới 2 giây: không ghi gì xuống máy', async () => {
    expect(await hoi(await moApp(), THAT, 1500)).toBe(1500);
    expect(may['sq.lech_gio']).toBeUndefined();
  });
});
