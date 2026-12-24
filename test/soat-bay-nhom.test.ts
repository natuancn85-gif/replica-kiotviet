// Luật bổ sung sau đợt soát bảy nhóm 22/12/2026: mật khẩu và PIN, bán lúc mất mạng, hồ sơ khách, thu hộ, tài khoản quỹ, phân quyền, lương, báo cáo.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ma2Buoc } from '../server/mat-khau.ts';
import { KHACH_MOI_NGAY } from '../server/xem-khach.ts';
import { cookie, dung, homNay, khoa, kiemSo, type May, MK, type Nguoi, taoHang, tm, ton, tuMay } from './giup.ts';

let m: May;
let chu: Nguoi;
let quanLy: Nguoi;
let thuNgan: Nguoi;
let keToan: Nguoi;
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  quanLy = await m.vao('quanly');
  thuNgan = await m.vao('thungan');
  keToan = await m.vao('ketoan');
});
afterAll(async () => {
  await kiemSo(m.db);
  await m.don();
});
const uid = async (ten: string) => (await m.db.q('select id from nguoi_dung where ten_dang_nhap = $1', [ten]))[0]!.id as string;
const khach = (o: object = {}) => chu.post('/api/doi-tac', { loai: 'khach', ten: `Khách ${khoa().slice(0, 6)}`, ...o });
const baoCho = async (loai: string) =>
  (await m.db.q('select mo_ta from su_kien where loai = $1 and nang order by stt desc', [loai])).map((s) => s.mo_ta as string);

/** Một trình duyệt ở một mạng riêng, giữ cookie của máy. */
let mang = 0;
function mayRieng() {
  let ck = '';
  const ip = tuMay(`10.9.0.${++mang}`);
  return async (method: string, url: string, body?: unknown) => {
    const r = await m.app.request(url, { method, headers: { 'x-ung-dung': '1', cookie: ck }, body: body === undefined ? undefined : JSON.stringify(body) }, ip); // biome-ignore format: gọn
    ck = cookie(r, ck);
    return { ma: r.status, ...((await r.json()) as any) };
  };
}

describe('mật khẩu, PIN, mã hai bước', () => {
  const vao = (g: ReturnType<typeof mayRieng>, mk = MK) => g('POST', '/api/dang-nhap', { ten_dang_nhap: 'thungan2', mat_khau: mk });
  it('đổi hoặc đặt lại mật khẩu thì PIN cũ hết hiệu lực ở mọi máy; PIN mới chỉ dùng được ở máy đã nhập mật khẩu mới', async () => {
    const id = await uid('thungan2');
    const pin = (g: ReturnType<typeof mayRieng>, so: string) => g('POST', '/api/dang-nhap-pin', { nguoi_dung_id: id, pin: so });
    const [mot, hai] = [mayRieng(), mayRieng()];
    await vao(mot);
    await mot('POST', '/api/toi/pin', { mat_khau: MK, pin: '285913' });
    await vao(hai);
    expect((await pin(hai, '285913')).ma).toBe(200);
    expect((await mot('POST', '/api/doi-mat-khau', { cu: MK, moi: `${MK}-moi` })).ma).toBe(200);
    expect((await mot('GET', '/api/toi')).co_pin).toBe(false);
    expect([(await pin(hai, '285913')).ma, (await pin(mot, '285913')).ma]).toEqual([401, 401]);
    await mot('POST', '/api/toi/pin', { mat_khau: `${MK}-moi`, pin: '604817' });
    expect([(await pin(mot, '604817')).ma, (await pin(hai, '604817')).ma]).toEqual([200, 401]);
    await vao(hai, `${MK}-moi`);
    expect((await pin(hai, '604817')).ma).toBe(200);
    // Chủ cấp mã đặt lại: cũng xóa PIN, ở mọi máy.
    const { ma } = await chu.post(`/api/nguoi-dung/${id}/ma-dat-lai`);
    expect((await mayRieng()('POST', '/api/dat-lai-mat-khau', { ten_dang_nhap: 'thungan2', ma, moi: MK })).ma).toBe(200);
    expect([(await pin(mot, '604817')).ma, (await pin(hai, '604817')).ma]).toEqual([401, 401]);
    expect((await m.db.q('select pin from nguoi_dung where id = $1', [id]))[0]!.pin).toBeNull();
  });
  it('tài khoản bật hai bước: vào bằng PIN vẫn phải có mã', async () => {
    const id = await uid('thungan2');
    const g = mayRieng();
    await vao(g);
    await g('POST', '/api/toi/pin', { mat_khau: MK, pin: '285913' });
    const { khoa: bi } = await g('POST', '/api/toi/ma2/bat-dau', { mat_khau: MK });
    const luc = Math.floor(Date.now() / 30_000);
    expect((await g('POST', '/api/toi/ma2/bat', { ma: ma2Buoc(bi, luc - 1) })).ma).toBe(200);
    expect(await g('POST', '/api/dang-nhap-pin', { nguoi_dung_id: id, pin: '285913' })).toEqual({ ma: 200, can_ma2: true });
    expect((await g('POST', '/api/dang-nhap-pin', { nguoi_dung_id: id, pin: '285913', ma2: '000000' })).ma).toBe(401);
    expect(await g('POST', '/api/dang-nhap-pin', { nguoi_dung_id: id, pin: '285913', ma2: ma2Buoc(bi, luc) })).toEqual({ ma: 200, ok: true });
    await m.db.q(`update nguoi_dung set ma2_bat = false, ma2_khoa = null, ma2_sai = 0 where id = $1`, [id]);
  });
  it('gửi nhiều mật khẩu cùng lúc cũng chỉ được thử năm lần', async () => {
    const kq = await Promise.all(Array.from({ length: 20 }, (_, i) => vao(mayRieng(), `sai-mat-khau-${i}`)));
    expect(kq.filter((r) => r.ma === 401)).toHaveLength(5);
    expect(kq.filter((r) => r.ma === 403)).toHaveLength(15);
    await m.db.q('update nguoi_dung set khoa_den = null, sai_lien_tiep = 0');
    expect((await vao(mayRieng())).ma).toBe(200);
  });
});

describe('bán lúc mất mạng', () => {
  const luc = () => new Date(Date.now() - 600_000).toISOString();
  const don = (dv: string, sl: number, gia: number, o: object = {}) => ({
    khoa_lap: khoa(),
    mat_mang_luc: luc(),
    dong: [{ don_vi_id: dv, so_luong: sl, don_gia: gia }],
    thanh_toan: tm(sl * gia),
    ...o,
  });
  it('giá phải là giá có thật quanh lúc bán; khác thì chỉ người có quyền giảm giá gửi được, và chủ được báo', async () => {
    const h = await taoHang(chu, 'Giá mất mạng', { gia_ban: 50_000, ton_dau: 20, gia_von_dau: 1000 });
    const r = await thuNgan.thu('POST', '/api/ban-hang', don(h.dv, 1, 40_000));
    expect([r.status, r.body.loi]).toEqual([403, expect.stringContaining('cần quản lý duyệt')]);
    expect((await ton(chu, h.id))[0]).toBe(20);
    const duyet = await quanLy.post('/api/ban-hang', don(h.dv, 1, 40_000, { nguoi_ban_id: await uid('thungan') }));
    expect((await baoCho('mat_mang'))[0]).toContain(duyet.ma);
    // Đúng giá hiện hành thì qua, không báo gì.
    const n = (await baoCho('mat_mang')).length;
    await thuNgan.post('/api/ban-hang', don(h.dv, 1, 50_000));
    expect((await baoCho('mat_mang')).length).toBe(n);
    // Giá vừa đổi: bản lưu trên máy còn giá cũ nên nhận, nhưng báo để xem lại.
    await m.db.q('update don_vi_tinh set gia_ban = 60000 where id = $1', [h.dv]);
    await thuNgan.post('/api/ban-hang', don(h.dv, 1, 50_000));
    expect((await baoCho('mat_mang')).length).toBe(n + 1);
    await m.db.q(`update gia_cu set den = now() - interval '10 days' where don_vi_id = $1`, [h.dv]);
    expect((await thuNgan.thu('POST', '/api/ban-hang', don(h.dv, 1, 50_000))).status).toBe(403);
  });
  it('bảng giá vừa ngừng, vừa bỏ dòng thì giá cũ của nó vẫn được nhận; của bảng khác thì không', async () => {
    const h = await taoHang(chu, 'Bảng giá mất mạng', { gia_ban: 50_000, ton_dau: 20 });
    const [bg, khac] = [await chu.post('/api/bang-gia', { ten: `Sỉ ${khoa()}` }), await chu.post('/api/bang-gia', { ten: `Lẻ ${khoa()}` })];
    await m.db.q('insert into bang_gia_dong (bang_gia_id, don_vi_id, gia) values ($1,$2,45000)', [bg.id, h.dv]);
    await m.db.q('update bang_gia set hoat_dong = false where id = $1', [bg.id]);
    await thuNgan.post('/api/ban-hang', don(h.dv, 1, 45_000, { bang_gia_id: bg.id }));
    expect((await thuNgan.thu('POST', '/api/ban-hang', don(h.dv, 1, 45_000, { bang_gia_id: khac.id }))).status).toBe(403);
    await m.db.q('delete from bang_gia_dong where don_vi_id = $1', [h.dv]);
    expect((await m.db.q('select gia from gia_cu where don_vi_id = $1', [h.dv])).map((r) => r.gia)).toEqual([45_000, 45_000]);
    await m.db.q('delete from bang_gia where id = $1', [bg.id]);
  });
  it('bán nhiều hơn số trong kho từng có, hoặc hàng ngừng bán đã lâu, thì phải duyệt', async () => {
    const h = await taoHang(chu, 'Tồn mất mạng', { gia_ban: 10_000, ton_dau: 5 });
    expect((await thuNgan.thu('POST', '/api/ban-hang', don(h.dv, 6, 10_000))).body.loi).toContain('nhiều hơn số trong kho');
    await thuNgan.post('/api/ban-hang', don(h.dv, 5, 10_000));
    await m.db.q('update hang_hoa set hoat_dong = false where id = $1', [h.id]);
    expect((await m.db.q('select ngung_luc from hang_hoa where id = $1', [h.id]))[0]!.ngung_luc).not.toBeNull();
    await thuNgan.post('/api/ban-hang', don(h.dv, 5, 10_000)); // vừa ngừng, quầy chưa kịp biết
    await m.db.tx(async (t) => {
      await t.q(`set local session_replication_role = 'replica'`);
      await t.q(`update hang_hoa set ngung_luc = now() - interval '9 days' where id = $1`, [h.id]);
    });
    expect((await thuNgan.thu('POST', '/api/ban-hang', don(h.dv, 1, 10_000))).body.loi).toContain('đã ngừng bán');
  });
  it('hạn mức nợ: chia nhiều hóa đơn cũng không vượt; vượt thì cần người được điều chỉnh công nợ', async () => {
    const h = await taoHang(chu, 'Nợ mất mạng', { gia_ban: 100_000, ton_dau: 50 });
    const k = await khach({ no_toi_da: 250_000 });
    await m.db.q(`update nguoi_dung set quyen_them = '{ban.no}' where ten_dang_nhap = 'thungan'`);
    const no = () => don(h.dv, 1, 100_000, { khach_id: k.id, thanh_toan: [] });
    await thuNgan.post('/api/ban-hang', no());
    await thuNgan.post('/api/ban-hang', no());
    expect((await thuNgan.thu('POST', '/api/ban-hang', no())).body.loi).toContain('nợ vượt hạn mức');
    await quanLy.post('/api/ban-hang', no());
    // Nợ phát sinh ở máy khác sau lúc bán thì không bắt người bán chịu: lúc đó khách vẫn trong hạn mức.
    const k2 = await khach({ no_toi_da: 250_000 });
    await quanLy.post('/api/ban-hang', { ...no(), khach_id: k2.id, mat_mang_luc: undefined });
    await thuNgan.post('/api/ban-hang', don(h.dv, 2, 100_000, { khach_id: k2.id, thanh_toan: [] }));
    await m.db.q(`update nguoi_dung set quyen_them = '{}' where ten_dang_nhap = 'thungan'`);
  });
});

describe('hồ sơ khách', () => {
  it('xếp vào nhóm được giảm giá cần quyền giảm giá; đổi hạn mức nợ cần quyền điều chỉnh công nợ', async () => {
    await chu.post('/api/nhom-khach', { ten: 'Nhóm giảm', giam: 20 });
    await chu.post('/api/nhom-khach', { ten: 'Nhóm thường', giam: 0 });
    const k = { loai: 'khach', ten: 'Khách nhóm' };
    expect((await thuNgan.thu('POST', '/api/doi-tac', { ...k, nhom: 'Nhóm giảm' })).status).toBe(403);
    const a = await thuNgan.post('/api/doi-tac', { ...k, nhom: 'Nhóm thường', no_toi_da: 500_000 });
    const sua = (n: Nguoi, o: object) => n.thu('PUT', `/api/doi-tac/${a.id}`, { ...k, nhom: 'Nhóm thường', no_toi_da: 500_000, ...o });
    expect((await sua(thuNgan, { nhom: 'Nhóm giảm' })).status).toBe(403);
    expect((await sua(thuNgan, { no_toi_da: 0 })).status).toBe(403);
    expect((await sua(thuNgan, { ten: 'Khách đổi tên' })).status).toBe(200);
    expect((await sua(quanLy, { nhom: 'Nhóm giảm', no_toi_da: 0 })).status).toBe(200);
    // Đang ở nhóm giảm giá sẵn thì sửa ô khác vẫn được.
    expect((await sua(thuNgan, { nhom: 'Nhóm giảm', no_toi_da: 0, dia_chi: 'Số 1' })).status).toBe(200);
  });
  it('mỗi ngày xem đủ số điện thoại của một số khách nhất định, quá mức thì che và báo chủ một lần', async () => {
    await m.db.q(
      `insert into doi_tac (loai, chi_nhanh_id, ma, ten, ten_tim, sdt) select 'khach', $1, 'XK' || i, 'Xem ' || i, 'xem ' || i, '09' || lpad(i::text, 8, '0') from generate_series(1, $2::int) i`,
      [m.a, KHACH_MOI_NGAY + 60],
    );
    const lay = async (n: Nguoi) => {
      const ds: { id: string; sdt: string }[] = [];
      for (let t = 1; t <= 2; t++) ds.push(...(await n.get(`/api/doi-tac?loai=khach&q=xem&co=200&trang=${t}`)).dong);
      return ds;
    };
    const du = (ds: { id: string; sdt: string }[]) => ds.filter((k) => /^\d+$/.test(k.sdt));
    const lan1 = await lay(thuNgan);
    expect([lan1.length, du(lan1).length]).toEqual([KHACH_MOI_NGAY + 60, KHACH_MOI_NGAY]);
    // Khách đã xem trong ngày thì xem lại vẫn đủ số; khách khác vẫn che, ở cả trang chi tiết.
    expect(du(await lay(thuNgan)).map((k) => k.id)).toEqual(du(lan1).map((k) => k.id));
    const che = lan1.find((k) => !/^\d+$/.test(k.sdt))!;
    expect((await thuNgan.get(`/api/doi-tac/${che.id}/so-no`)).doi_tac.sdt).toMatch(/^•+\d{3}$/);
    expect(await baoCho('xem_nhieu_khach')).toHaveLength(1);
    expect(du(await lay(quanLy))).toHaveLength(KHACH_MOI_NGAY + 60);
    await m.db.q(`update khach_da_xem set ngay = ngay - 1`);
    expect(du(await lay(thuNgan))).toHaveLength(KHACH_MOI_NGAY);
    expect(await m.db.q('select 1 from khach_da_xem where ngay < $1', [homNay()])).toEqual([]);
    await m.db.q('delete from khach_da_xem');
  });
});

describe('tiền thu hộ', () => {
  const giao = async (thu_ho = true) => {
    const h = await taoHang(chu, `Giao ${khoa()}`, { gia_ban: 100_000, ton_dau: 10 });
    const k = await khach();
    const b = await chu.post('/api/doi-tac', { loai: 'giao_hang', ten: 'Bên giao' });
    const ho = { doi_tac_id: b.id, nguoi_nhan: 'A', sdt: '0900000000', dia_chi: 'B', phi: 10_000 };
    const hd = await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: k.id, giao: { ...ho, thu_ho }, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 100_000 }] }); // biome-ignore format: gọn
    const no = async (id: string) => (await m.db.q('select no from doi_tac where id = $1', [id]))[0]!.no as number;
    const xong = () => chu.thu('POST', `/api/giao-hang/${hd.id}/trang-thai`, { trang_thai: 'da_giao' });
    const sua = (n: number) => chu.thu('PUT', `/api/giao-hang/${hd.id}`, { ...ho, thu_ho: n });
    return { h, k, b, hd, no, xong, sua };
  };
  it('khách trả nợ trước khi giao xong: phải ghi lại tiền thu hộ, không tính hai lần', async () => {
    const g = await giao();
    await chu.post(`/api/doi-tac/${g.k.id}/thanh-toan`, { khoa_lap: khoa(), so_tien: 150_000 });
    const r = await g.xong();
    expect([r.status, r.body.loi]).toEqual([409, expect.stringContaining('chỉ còn thiếu 50.000 đ')]);
    expect((await g.sua(60_000)).status).toBe(409);
    expect((await g.sua(50_000)).status).toBe(200);
    expect((await g.xong()).status).toBe(200);
    expect([await g.no(g.k.id), await g.no(g.b.id)]).toEqual([0, -40_000]);
  });
  it('khách trả bớt hàng trước khi giao xong: tiền thu hộ giảm theo, dù khách còn nợ hóa đơn khác', async () => {
    const g = await giao();
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: g.k.id, dong: [{ don_vi_id: g.h.dv, so_luong: 3, don_gia: 100_000 }] });
    const [d] = (await chu.get(`/api/chung-tu/${g.hd.id}`)).dong;
    await chu.post('/api/tra-hang', { khoa_lap: khoa(), hoa_don_id: g.hd.id, phuong_thuc: 'tien_mat', dong: [{ dong_goc_id: d.id, so_luong: 1 }] });
    expect((await g.xong()).status).toBe(409);
    expect((await g.sua(100_000)).status).toBe(200);
    expect((await g.xong()).status).toBe(200);
    expect(await g.no(g.k.id)).toBe(300_000);
  });
  it('không có gì thay đổi thì giao xong như thường', async () => {
    const g = await giao();
    expect((await g.xong()).status).toBe(200);
    expect([await g.no(g.k.id), await g.no(g.b.id)]).toEqual([0, -190_000]);
  });
});

describe('đúng tài khoản ngân hàng', () => {
  it('hoàn cọc ra khỏi tài khoản đã nhận; ứng lương, trả lương, tiền sửa chữa vào đúng tài khoản đã chọn', async () => {
    const nh = async (ten: string) =>
      (await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten, so_tai_khoan: '123', ngan_hang: '970436' })).id as string;
    const [dau, chon] = [await nh('AAA'), await nh('ZZZ')];
    const so = async (id: string) =>
      (
        await m.db.q(
          `select coalesce(sum(case chieu when 'thu' then so_tien else -so_tien end), 0)::bigint as n from phieu_quy where tai_khoan_id = $1`,
          [id],
        )
      )[0]!.n;
    const ck = { phuong_thuc: 'chuyen_khoan', tai_khoan_id: chon };
    const h = await taoHang(chu, 'Đặt cọc', { gia_ban: 500_000, ton_dau: 5 });
    const dat = async () =>
      (await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: (await khach()).id, coc: 300_000, ...ck, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 500_000 }] })).id; // biome-ignore format: gọn
    const [d1, d2] = [await dat(), await dat()];
    expect(await so(chon)).toBe(600_000);
    await chu.post(`/api/chung-tu/${d1}/ket-thuc`, { phuong_thuc: 'chuyen_khoan' });
    expect([await so(chon), await so(dau)]).toEqual([300_000, 0]);
    await chu.post(`/api/chung-tu/${d2}/ket-thuc`, { phuong_thuc: 'chuyen_khoan', tai_khoan_id: dau });
    expect([await so(chon), await so(dau)]).toEqual([300_000, -300_000]);
    const nv = await uid('thukho');
    await chu.put(`/api/nhan-vien/${nv}/muc`, { loai_luong: 'thang', muc_luong: 1_000_000 });
    await chu.post(`/api/nhan-vien/${nv}/tam-ung`, { khoa_lap: khoa(), so_tien: 100_000, cho_quy_am: true, ...ck });
    expect(await so(chon)).toBe(200_000);
    const thang = homNay().slice(0, 7);
    await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: nv, ngay: homNay(), loai: 'lam', cong: 1 });
    const { thuc_nhan } = await chu.post(`/api/nhan-vien/${nv}/chot-luong`, { thang });
    if (thuc_nhan > 0) await chu.post(`/api/nhan-vien/${nv}/tra-luong`, { thang, cho_quy_am: true, ...ck });
    expect(await so(chon)).toBe(200_000 - thuc_nhan);
    const s = await chu.post('/api/sua-chua', { ten_hang: 'Máy bơm', tinh_trang: 'Hỏng', phi: 70_000 });
    await chu.post(`/api/sua-chua/${s.id}/trang-thai`, { trang_thai: 'xong' });
    await chu.post(`/api/sua-chua/${s.id}/trang-thai`, { trang_thai: 'da_tra', ...ck });
    expect(await so(chon)).toBe(270_000 - thuc_nhan);
  });
});

describe('phân quyền', () => {
  it('người được giao Thiết lập không tự đổi quyền, chi nhánh, giờ vào của mình; chỉ quản lý chi nhánh của mình', async () => {
    const id = await uid('quanly');
    await m.db.q(`insert into vai_tro (ma, ten, quyen) values ('chi_xem', 'Chỉ xem', '{hang.xem}')`);
    await m.db.q(
      `insert into vai_tro (ma, ten, quyen) select 'truong', 'Trưởng chi nhánh', quyen || '{thiet_lap.sua}'::text[] from vai_tro where ma = 'quan_ly'`,
    );
    await m.db.q(`update nguoi_dung set vai_tro = 'truong' where id = $1`, [id]);
    await m.db.q(`insert into nguoi_dung_chi_nhanh (nguoi_dung_id, chi_nhanh_id, vai_tro) values ($1,$2,'chi_xem')`, [id, m.b]);
    await m.db.q(`update nguoi_dung set quyen_bot = '{quy.lap}' where id = $1`, [id]);
    const ho = {
      ten_dang_nhap: 'quanly',
      ten: 'quanly',
      vai_tro: 'truong',
      chi_nhanh: [{ id: m.b, vai_tro: 'chi_xem' as string | null }, { id: m.a, vai_tro: null }], // biome-ignore format: gọn
      quyen_them: [],
      quyen_bot: ['quy.lap'],
      gio_vao: null as object | null,
    };
    const sua = async (o: Partial<typeof ho>) => (await quanLy.thu('PUT', `/api/nguoi-dung/${id}`, { ...ho, ...o })).status;
    expect(await sua({ ten: 'Tên mới' })).toBe(200);
    for (const o of [
      { quyen_bot: [] },
      { gio_vao: { 1: ['07:00', '08:00'] } },
      { chi_nhanh: [{ id: m.a, vai_tro: null }] },
      { chi_nhanh: [{ id: m.a, vai_tro: null }, { id: m.b, vai_tro: null }] }, // biome-ignore format: gọn
    ])
      expect(await sua(o), JSON.stringify(o)).toBeGreaterThanOrEqual(403);
    // Chủ thì đổi được cho họ, và chủ được báo khi quyền đổi.
    const n = (await baoCho('doi_quyen')).length;
    await chu.put(`/api/nguoi-dung/${id}`, { ...ho, gio_vao: { 0: ['00:00', '23:59'], 1: ['00:00', '23:59'], 2: ['00:00', '23:59'], 3: ['00:00', '23:59'], 4: ['00:00', '23:59'], 5: ['00:00', '23:59'], 6: ['00:00', '23:59'] } }); // biome-ignore format: gọn
    expect((await baoCho('doi_quyen')).length).toBe(n + 1);
    // Chi nhánh không thuộc mình.
    expect((await quanLy.thu('PUT', `/api/chi-nhanh/${m.b}`, { ten: 'Đổi', hoat_dong: false })).status).toBe(403);
    expect((await quanLy.thu('PUT', `/api/chi-nhanh/${m.a}`, { ten: 'Một' })).status).toBe(200);
    // Không cấp cho người khác quyền mà mình không có ở chi nhánh đó.
    const moi = (o: object) => quanLy.thu('POST', '/api/nguoi-dung', { ten_dang_nhap: `nv${khoa().slice(0, 6)}`, ten: 'NV', vai_tro: 'thu_ngan', mat_khau: 'mat-khau-dai-1', chi_nhanh: [m.a], ...o }); // biome-ignore format: gọn
    expect((await moi({})).status).toBe(200);
    expect((await moi({ chi_nhanh: [m.a, m.b] })).status).toBe(403);
    await m.db.q(`insert into vai_tro (ma, ten, quyen) values ('thiet_lap', 'Thiết lập', '{thiet_lap.sua,hang.xem}')`);
    await m.db.q(`update nguoi_dung_chi_nhanh set vai_tro = 'thiet_lap' where nguoi_dung_id = $1 and chi_nhanh_id = $2`, [id, m.b]);
    expect((await moi({ chi_nhanh: [m.a, m.b] })).status).toBe(403);
    expect((await moi({ chi_nhanh: [m.a, { id: m.b, vai_tro: 'chi_xem' }] })).status).toBe(200);
    await m.db.q(`delete from nguoi_dung_chi_nhanh where nguoi_dung_id = $1 and chi_nhanh_id = $2`, [id, m.b]);
    await m.db.q(`update nguoi_dung set vai_tro = 'quan_ly', quyen_bot = '{}', gio_vao = null where id = $1`, [id]);
  });
  it('mật khẩu của chính mình chỉ đổi được ở nơi có hỏi mật khẩu đang dùng, kể cả chủ', async () => {
    const id = (await chu.get('/api/toi')).id;
    const toi = ((await chu.get('/api/nguoi-dung')) as any[]).find((n) => n.id === id);
    expect((await chu.thu('PUT', `/api/nguoi-dung/${id}`, { ...toi, mat_khau: 'mat-khau-khac-1' })).body.loi).toContain('Tài khoản của tôi');
    expect((await chu.thu('POST', `/api/nguoi-dung/${id}/ma-dat-lai`, {})).body.loi).toContain('Tài khoản của tôi');
    expect((await chu.thu('PUT', `/api/nguoi-dung/${id}`, { ...toi, mat_khau: null })).status).toBe(200);
  });
  it('đổi tài khoản gắn với hồ sơ lương cần quyền xem lương, và chủ được báo', async () => {
    const nv = await uid('thungan');
    const ho = { ma: 'thungan', ten: 'thungan', chi_nhanh_id: m.a, nguoi_dung_id: nv as string | null };
    expect((await quanLy.thu('PUT', `/api/nhan-vien/${nv}`, { ...ho, sdt: '0911' })).status).toBe(200);
    expect((await quanLy.thu('PUT', `/api/nhan-vien/${nv}`, { ...ho, nguoi_dung_id: null })).status).toBe(403);
    await chu.put(`/api/nhan-vien/${nv}`, { ...ho, nguoi_dung_id: null });
    expect((await baoCho('doi_quyen'))[0]).toContain('hồ sơ lương của thungan');
    await chu.put(`/api/nhan-vien/${nv}`, ho);
  });
  it('không xem được phiếu của người khác thì cũng không sửa, không làm tiếp, không kết thúc được', async () => {
    const h = await taoHang(chu, 'Phiếu người khác', { gia_ban: 10_000, ton_dau: 50 });
    await m.db.q(`update nguoi_dung set quyen_them = '{chung_tu.huy,nhap.tao}' where ten_dang_nhap in ('thungan', 'thungan2')`);
    const hai = await m.vao('thungan2');
    const ban = (o: object = {}) => ({ khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000 }], thanh_toan: tm(10_000), ...o });
    const hd = await thuNgan.post('/api/ban-hang', ban());
    expect((await hai.thu('POST', '/api/ban-hang', ban({ thay_cho_id: hd.id }))).status).toBe(403);
    expect((await thuNgan.thu('POST', '/api/ban-hang', ban({ thay_cho_id: hd.id }))).status).toBe(200);
    const nhap = (o: object = {}) => ({ khoa_lap: khoa(), hoan_thanh: false, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 5000 }], ...o });
    const tam = await thuNgan.post('/api/nhap-hang', nhap());
    expect((await hai.thu('POST', '/api/nhap-hang', nhap({ id: tam.id }))).status).toBe(403);
    // Người được xem hết phiếu thì làm tiếp được, và lịch sử ghi lại.
    await quanLy.post('/api/nhap-hang', nhap({ id: tam.id }));
    expect(await m.db.q('select 1 from nhat_ky where mo_ta like $1', [`Làm tiếp phiếu tạm ${tam.ma}%`])).toHaveLength(1);
    const dh = await thuNgan.post('/api/dat-hang', {
      khoa_lap: khoa(),
      doi_tac_id: (await khach()).id,
      coc: 0,
      dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 10_000 }],
    });
    expect((await hai.thu('POST', `/api/chung-tu/${dh.id}/ket-thuc`, {})).status).toBe(403);
    await m.db.q(`update nguoi_dung set quyen_them = '{}' where ten_dang_nhap in ('thungan', 'thungan2')`);
  });
  it('bảng giá đã ngừng thì đơn đặt hàng cũng không dùng được', async () => {
    const h = await taoHang(chu, 'Đặt bảng giá', { gia_ban: 100_000, ton_dau: 5 });
    const bg = await chu.post('/api/bang-gia', { ten: `Sỉ ${khoa()}` });
    await m.db.q('insert into bang_gia_dong (bang_gia_id, don_vi_id, gia) values ($1,$2,70000)', [bg.id, h.dv]);
    const k = await khach();
    const dat = () => thuNgan.thu('POST', '/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k.id, bang_gia_id: bg.id, coc: 0, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 70_000 }] }); // biome-ignore format: gọn
    expect((await dat()).status).toBe(200);
    await m.db.q('update bang_gia set hoat_dong = false where id = $1', [bg.id]);
    expect((await dat()).status).toBe(403);
  });
});

describe('lương và báo cáo', () => {
  it('chấm công và chốt lương cùng lúc: lương luôn khớp bảng công', async () => {
    const nv = await uid('ketoan');
    await chu.put(`/api/nhan-vien/${nv}/muc`, { loai_luong: 'cong', muc_luong: 100_000 });
    const thang = homNay().slice(0, 7);
    const ngay = `${thang}-01`;
    for (let i = 0; i < 8; i++) {
      await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: nv, ngay, loai: 'lam', cong: 1 });
      await Promise.all([
        quanLy.thu('PUT', '/api/nhan-vien/cham-cong', { nhan_vien_id: nv, ngay, loai: 'lam', cong: 2 }),
        chu.thu('POST', `/api/nhan-vien/${nv}/chot-luong`, { thang }),
      ]);
      const [r] = await m.db.q(
        `select b.cong::float8 as chot, (select sum(k.cong)::float8 from cham_cong k where k.nhan_vien_id = b.nhan_vien_id) as cham from bang_luong b where b.nhan_vien_id = $1`,
        [nv],
      );
      expect(r!.chot).toBe(r!.cham);
      await chu.post(`/api/nhan-vien/${nv}/bo-chot`, { thang });
    }
  });
  it('bán lúc kho âm rồi nhập giá khác: phần chênh giá vốn vào báo cáo lãi', async () => {
    const lai = () => keToan.get(`/api/bao-cao/tai-chinh?tu=${homNay()}&den=${homNay()}`);
    await chu.put('/api/thiet-lap', { cho_ban_am: true });
    const h = await taoHang(chu, 'Âm kho', { gia_ban: 300_000, ton_dau: 1, gia_von_dau: 100_000 });
    const dau = await lai();
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 300_000 }], thanh_toan: tm(1_500_000) });
    await chu.post('/api/nhap-hang', {
      cho_quy_am: true,
      khoa_lap: khoa(),
      hoan_thanh: true,
      da_tra: 800_000,
      dong: [{ don_vi_id: h.dv, so_luong: 4, don_gia: 200_000 }],
    });
    const cuoi = await lai();
    // Bán được 1.500.000, hàng mua hết 100.000 + 4 × 200.000.
    expect([cuoi.chenh_gia_von - dau.chenh_gia_von, cuoi.loi_nhuan - dau.loi_nhuan]).toEqual([400_000, 600_000]);
    await chu.put('/api/thiet-lap', { cho_ban_am: false });
  });
});
