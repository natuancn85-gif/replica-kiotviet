import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { dung, HUY, khoa, kiemSo, type May, type Nguoi, taoHang, tm } from './giup.ts';

// Sửa hóa đơn ra số mới, gộp đơn thành đơn mới: dấu sao, phiếu sửa máy, phiếu đổi, tiền đã khớp, đơn đang giao phải đi theo phiếu mới.
let m: May;
let chu: Nguoi;
let quanLy: Nguoi;
let khach: string;
let hang: Awaited<ReturnType<typeof taoHang>>;
let tk: string;
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  quanLy = await m.vao('quanly');
  khach = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Anh Sửa Lại', sdt: '0912000111' })).id;
  hang = await taoHang(chu, 'Bao cám', { gia_ban: 100_000, ton_dau: 500, gia_von_dau: 60_000 });
  tk = (await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'Ngân hàng thử', so_tai_khoan: '0123456789' })).id;
  await chu.put('/api/tien-ve/cau-hinh', { kenh: 'tay', nguoi_gui: [], khong_theo_doi: [], cho_phut: 15 });
});
afterAll(async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
  await m.don();
});

const phieu = (id: string) => chu.get(`/api/chung-tu/${id}`);
type Dong = { don_vi_id: string; so_luong: number; don_gia: number; lo?: { id: string; so_luong: number }[] };
const cong = (dong: Dong[]) => dong.reduce((a, d) => a + d.so_luong * d.don_gia, 0);
const ban = async (dong: Dong[] = [{ don_vi_id: hang.dv, so_luong: 1, don_gia: 100_000 }], o: object = {}) =>
  (await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: khach, dong, thanh_toan: tm(cong(dong)), ...o })) as { id: string; ma: string };
const danhSao = (n: Nguoi, id: string) => n.put('/api/dau-sao', { loai: 'phieu', id, co: true });
const coSao = async (n: Nguoi, loai: string) => (await n.get(`/api/chung-tu?loai=${loai}&sao=1&co=200`)).dong.map((d: { id: string }) => d.id);

describe('dấu sao', () => {
  test('sửa hóa đơn: dấu của mọi người đi theo số mới, số cũ không còn dấu; sửa lần nữa vẫn đi theo', async () => {
    const a = await ban();
    for (const n of [chu, quanLy]) await danhSao(n, a.id);
    const b = await ban(undefined, { thay_cho_id: a.id });
    expect([await coSao(chu, 'HD'), await coSao(quanLy, 'HD')]).toEqual([[b.id], [b.id]]);
    const c = await ban(undefined, { thay_cho_id: b.id });
    expect([await coSao(chu, 'HD'), await coSao(quanLy, 'HD')]).toEqual([[c.id], [c.id]]);
    // Hủy hẳn thì dấu đứng yên ở hóa đơn đó, để còn tìm lại.
    await chu.post(`/api/chung-tu/${c.id}/huy`, HUY);
    expect(await coSao(chu, 'HD')).toEqual([c.id]);
  });

  test('gộp đơn: ai đánh dấu bao nhiêu đơn cũ thì đơn mới cũng chỉ một dấu của người đó', async () => {
    const dat = async () =>
      (await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: khach, dong: [{ don_vi_id: hang.dv, so_luong: 1, don_gia: 100_000 }] }))
        .id as string;
    const don = [await dat(), await dat(), await dat()];
    await danhSao(chu, don[0]!);
    await danhSao(chu, don[1]!);
    await danhSao(quanLy, don[2]!);
    const moi = await chu.post('/api/dat-hang/gop', { khoa_lap: khoa(), don });
    expect([await coSao(chu, 'DH'), await coSao(quanLy, 'DH')]).toEqual([[moi.id], [moi.id]]);
  });
});

describe('phiếu sửa máy', () => {
  const nhan = async (o: object) =>
    (await chu.post('/api/sua-chua', { doi_tac_id: khach, ten_hang: 'Máy xay', tinh_trang: 'Kêu to', ...o })).id as string;
  const sua = (id: string) => chu.get(`/api/sua-chua/${id}`);
  const lanSua = async (hd: string) =>
    (await chu.get(`/api/bao-hanh?khach=${khach}&co=200`)).dong
      .filter((d: { chung_tu_id: string }) => d.chung_tu_id === hd)
      .map((d: { serial: string | null; so_lan_sua: number }) => [d.serial, d.so_lan_sua]);

  test('máy có số: sang đúng dòng có số máy đó, dù thứ tự dòng đã đổi; món không còn trên hóa đơn mới thì phiếu sửa giữ hóa đơn cũ', async () => {
    const may = await taoHang(chu, 'Máy xay cám', { gia_ban: 2_000_000, theo_doi: 'serial', bao_hanh: 12 });
    const pn = await chu.post('/api/nhap-hang', {
      khoa_lap: khoa(),
      hoan_thanh: true,
      da_tra: 3_000_000,
      cho_quy_am: true,
      dong: [{ don_vi_id: may.dv, so_luong: 2, don_gia: 1_500_000, lo: ['MX1', 'MX2'].map((so_lo) => ({ so_lo, so_luong: 1 })) }],
    });
    const lo = (await phieu(pn.id)).dong[0].lo as { id: string; so_lo: string }[];
    const dongMay = (so: string, gia = 2_000_000) => ({
      don_vi_id: may.dv,
      so_luong: 1,
      don_gia: gia,
      lo: [{ id: lo.find((l) => l.so_lo === so)!.id, so_luong: 1 }],
    });
    const cam = { don_vi_id: hang.dv, so_luong: 1, don_gia: 100_000 };
    const a = await ban([dongMay('MX1'), dongMay('MX2')]);
    const [d1, d2] = (await phieu(a.id)).dong as { id: string }[];
    const s1 = await nhan({ dong_id: d1!.id, serial: 'MX1' });
    const s2 = await nhan({ dong_id: d2!.id, serial: 'mx2' });
    expect(await lanSua(a.id)).toEqual([
      ['MX1', 1],
      ['MX2', 1],
    ]);

    const b = await ban([cam, dongMay('MX2', 1_900_000), dongMay('MX1')], { thay_cho_id: a.id });
    const [, m2, m1] = (await phieu(b.id)).dong as { id: string }[];
    expect([(await sua(s1)).dong_id, (await sua(s2)).dong_id]).toEqual([m1!.id, m2!.id]);
    expect((await sua(s2)).ma_hoa_don).toBe(b.ma);
    expect((await phieu(b.id)).noi.sua_chua.map((x: { id: string }) => x.id).sort()).toEqual([s1, s2].sort());
    expect((await phieu(a.id)).noi.sua_chua).toEqual([]);
    expect(await lanSua(b.id)).toEqual([
      ['MX2', 1],
      ['MX1', 1],
    ]);

    // Bỏ hẳn chiếc MX2 khỏi hóa đơn: phiếu sửa của nó vẫn chỉ về hóa đơn cùng mặt hàng còn lại. Bỏ cả hai máy thì ở lại hóa đơn cũ.
    const c = await ban([cam, dongMay('MX1')], { thay_cho_id: b.id });
    expect([(await sua(s1)).ma_hoa_don, (await sua(s2)).ma_hoa_don]).toEqual([c.ma, c.ma]);
    const d = await ban([cam], { thay_cho_id: c.id });
    expect([(await sua(s1)).ma_hoa_don, (await sua(s2)).ma_hoa_don]).toEqual([c.ma, c.ma]);
    expect((await phieu(d.id)).noi.sua_chua).toEqual([]);
  });

  test('hàng không có số máy, bán hai dòng cùng một món: phiếu sửa của dòng nào sang đúng dòng đó', async () => {
    const quat = await taoHang(chu, 'Quạt trần', { gia_ban: 500_000, ton_dau: 20, gia_von_dau: 300_000, bao_hanh: 6 });
    const dong = [
      { don_vi_id: quat.dv, so_luong: 1, don_gia: 500_000 },
      { don_vi_id: quat.dv, so_luong: 1, don_gia: 450_000 },
    ];
    const a = await ban(dong);
    const s = await nhan({ dong_id: (await phieu(a.id)).dong[1].id, ten_hang: 'Quạt trần' });
    const b = await ban(dong, { thay_cho_id: a.id });
    expect((await sua(s)).dong_id).toBe((await phieu(b.id)).dong[1].id);
  });
});

test('đổi hàng: sửa hóa đơn lấy hàng mới thì phiếu trả và hóa đơn mới vẫn chỉ sang nhau', async () => {
  const a = await ban();
  const r = await chu.post('/api/doi-hang', {
    tra: { khoa_lap: khoa(), hoa_don_id: a.id, dong: [{ dong_goc_id: (await phieu(a.id)).dong[0].id, so_luong: 1 }] },
    ban: { khoa_lap: khoa(), khach_id: khach, dong: [{ don_vi_id: hang.dv, so_luong: 1, don_gia: 100_000 }] },
    chenh: 0,
  });
  const b = await ban(undefined, { thay_cho_id: r.ban.id });
  const c = await ban(undefined, { thay_cho_id: b.id });
  expect((await phieu(c.id)).doi_cung).toMatchObject({ id: r.tra.id, ma: r.tra.ma });
  expect((await phieu(r.tra.id)).doi_cung).toMatchObject({ id: c.id, ma: c.ma });
  // Hủy hẳn hóa đơn cuối thì phiếu trả vẫn cho biết đã đổi cùng hóa đơn nào.
  await chu.post(`/api/chung-tu/${c.id}/huy`, HUY);
  expect((await phieu(r.tra.id)).doi_cung).toMatchObject({ ma: c.ma });
});

describe('tiền chuyển khoản đã khớp tay', () => {
  const ck = (so_tien: number) => ({ thanh_toan: [{ phuong_thuc: 'chuyen_khoan', so_tien, tai_khoan_id: tk }] });
  const mot = (gia: number) => [{ don_vi_id: hang.dv, so_luong: 1, don_gia: gia }];
  let stt = 0;
  /** Khách chuyển mà không ghi mã, người giữ sổ tự khớp với phiếu thu của hóa đơn. */
  const tienVe = async (tien: number) => {
    const nd = `KHACH CHUYEN TIEN HANG LAN ${++stt}X`;
    await chu.post('/api/tien-ve/dan', { tin: `TK 0123456789 GD: +${tien.toLocaleString('en-US')}VND ND: ${nd}` });
    return ((await chu.get('/api/tien-ve?co=200')).dong as { id: string; noi_dung: string }[]).find((v) => v.noi_dung.includes(nd))!.id;
  };
  const khoan = async (id: string) =>
    (await chu.get('/api/tien-ve?co=200')).dong.find((v: { id: string }) => v.id === id) as {
      con: number;
      khop: { ma_chung_tu: string; so_tien: number }[];
    };
  const thu = async (hd: string) =>
    (await phieu(hd)).quy.filter((q: { chieu: string; da_huy: boolean }) => q.chieu === 'thu' && !q.da_huy) as {
      id: string;
      da_ve: number;
      so_tien: number;
    }[];
  const khop = async (v: string, ...hd: string[]) =>
    chu.post(`/api/tien-ve/${v}/khop`, { phieu: (await Promise.all(hd.map(async (h) => (await thu(h))[0]!.id))).flat() });

  test('sửa mà số tiền chuyển khoản vẫn thế thì khớp đi theo; số tiền khác thì về danh sách chờ cho người xem', async () => {
    const a = await ban(mot(300_000), ck(300_000));
    const v = await tienVe(300_000);
    await khop(v, a.id);
    expect((await khoan(v)).con).toBe(0);
    const b = await ban(mot(300_000), { ...ck(300_000), thay_cho_id: a.id });
    expect(await khoan(v)).toMatchObject({ con: 0, khop: [{ ma_chung_tu: b.ma, so_tien: 300_000 }] });
    expect((await thu(b.id)).map((p) => p.da_ve)).toEqual([300_000]);
    const c = await ban(mot(280_000), { ...ck(280_000), thay_cho_id: b.id });
    expect(await khoan(v)).toMatchObject({ con: 300_000, khop: [] });
    expect((await thu(c.id)).map((p) => p.da_ve)).toEqual([0]);
  });

  test('hai lần chuyển cho một hóa đơn, một lần chuyển cho hai hóa đơn: phần nào đi theo phần đó', async () => {
    const [a, b] = [await ban(mot(200_000), ck(200_000)), await ban(mot(150_000), ck(150_000))];
    const [v1, v2] = [await tienVe(120_000), await tienVe(230_000)];
    await khop(v1, a.id);
    await khop(v2, a.id, b.id);
    expect([(await khoan(v1)).con, (await khoan(v2)).con]).toEqual([0, 0]);
    const a2 = await ban(mot(200_000), { ...ck(200_000), thay_cho_id: a.id });
    expect((await thu(a2.id)).map((p) => p.da_ve)).toEqual([200_000]);
    const k2 = await khoan(v2);
    expect([k2.con, k2.khop.map((k) => [k.ma_chung_tu, k.so_tien]).sort()]).toEqual([
      0,
      [
        [a2.ma, 80_000],
        [b.ma, 150_000],
      ].sort(),
    ]);
  });

  test('cảnh báo chưa thấy tiền đã xem rồi thì không báo lại; dấu sao trên phiếu thu đi theo; gộp đơn thì phiếu cọc cũng vậy', async () => {
    const canhBao = async (tt = '') => (await chu.get(`/api/tien-ve/canh-bao?co=200${tt}`)).dong as { id: string; xem_ly_do: string | null }[];
    const saoQuy = async () => (await chu.get('/api/so-quy?quy=tat_ca&sao=1&co=200')).dong.map((p: { id: string }) => p.id);
    const danhDau = async (phieuThu: string) => {
      await chu.post(`/api/tien-ve/canh-bao/${phieuThu}/da-xem`, { ly_do: 'Khách chuyển nhầm sang máy khác, đã thấy tiền' });
      await chu.put('/api/dau-sao', { loai: 'quy', id: phieuThu, co: true });
    };
    const kiem = async (cu: string, moi: string) => {
      expect((await canhBao()).map((p) => p.id)).not.toContain(moi);
      expect((await canhBao('&tt=da_xem')).find((p) => p.id === moi)?.xem_ly_do).toMatch(/đã thấy tiền/);
      expect((await canhBao('&tt=da_xem')).map((p) => p.id)).not.toContain(cu);
      expect(await saoQuy()).toEqual([moi]);
      await chu.put('/api/dau-sao', { loai: 'quy', id: moi, co: false });
    };
    const a = await ban(mot(60_000), ck(60_000));
    const [p] = await thu(a.id);
    await danhDau(p!.id);
    const b = await ban(mot(60_000), { ...ck(60_000), thay_cho_id: a.id });
    await kiem(p!.id, (await thu(b.id))[0]!.id);

    const dat = async (coc: number) =>
      (
        await chu.post('/api/dat-hang', {
          ...{ khoa_lap: khoa(), doi_tac_id: khach, dong: mot(100_000), coc },
          ...(coc ? { phuong_thuc: 'chuyen_khoan', tai_khoan_id: tk } : {}),
        })
      ).id as string;
    const [d1, d2] = [await dat(40_000), await dat(0)];
    const [c] = await thu(d1);
    await danhDau(c!.id);
    const moi = await chu.post('/api/dat-hang/gop', { khoa_lap: khoa(), don: [d1, d2] });
    await kiem(c!.id, (await thu(moi.id))[0]!.id);
  });

  test('đang gỡ khớp đúng lúc sửa hóa đơn: không lỗi, không khớp hai lần, gỡ rồi thì hóa đơn mới không tự nhận lại', async () => {
    for (let i = 0; i < 6; i++) {
      const a = await ban(mot(90_000), ck(90_000));
      const v = await tienVe(90_000);
      await khop(v, a.id);
      const [g, s] = await Promise.all([
        chu.thu('POST', `/api/tien-ve/${v}/go`, { ly_do: 'Khớp nhầm' }),
        chu.thu('POST', '/api/ban-hang', { khoa_lap: khoa(), khach_id: khach, dong: mot(90_000), ...ck(90_000), thay_cho_id: a.id }),
      ]);
      expect([g.status, s.status]).toEqual([200, 200]);
      expect(await khoan(v)).toMatchObject({ con: 90_000, khop: [] });
    }
  });
});

describe('đơn đang giao', () => {
  const giao = { nguoi_nhan: 'Anh Sửa Lại', sdt: '0912000111', dia_chi: 'Xóm 3' };
  const cua = async (id: string) => (await phieu(id)).giao.trang_thai as string;

  test('hàng đang trên đường thì sửa hóa đơn xong vẫn là đang giao; đổi bên giao thì chờ giao lại từ đầu', async () => {
    const ben = async (ten: string) => (await chu.post('/api/doi-tac', { loai: 'giao_hang', ten })).id as string;
    const [b1, b2] = [await ben('Xe ôm Tám'), await ben('Xe tải Mười')];
    const a = await ban(undefined, { giao: { ...giao, doi_tac_id: b1, phi: 20_000 } });
    const b = await ban(undefined, { giao: { ...giao, doi_tac_id: b1, phi: 20_000 }, thay_cho_id: a.id });
    expect(await cua(b.id)).toBe('cho_giao');
    await chu.post(`/api/giao-hang/${b.id}/trang-thai`, { trang_thai: 'dang_giao' });
    const c = await ban(undefined, { giao: { ...giao, dia_chi: 'Xóm 4', doi_tac_id: b1, phi: 20_000 }, thay_cho_id: b.id });
    expect([await cua(b.id), await cua(c.id)]).toEqual(['huy', 'dang_giao']);
    // Giao xong thì phí ghi đúng một lần cho bên giao.
    await chu.post(`/api/giao-hang/${c.id}/trang-thai`, { trang_thai: 'da_giao' });
    expect((await chu.get(`/api/doi-tac/${b1}/so-no`)).doi_tac.no).toBe(20_000);
    await chu.post(`/api/giao-hang/${c.id}/trang-thai`, { trang_thai: 'dang_giao' });
    const d = await ban(undefined, { giao: { ...giao, doi_tac_id: b2, phi: 20_000 }, thay_cho_id: c.id });
    expect(await cua(d.id)).toBe('cho_giao');
    // Thôi giao, khách tự tới lấy: hóa đơn mới không có đơn giao nào.
    const e = await ban(undefined, { thay_cho_id: d.id });
    expect((await phieu(e.id)).giao).toBeNull();
  });
});
