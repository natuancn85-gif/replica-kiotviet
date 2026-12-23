// Trường bổ sung ở Sổ quỹ, Tài khoản ngân hàng, Mua dịch vụ và danh mục loại thu chi.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import type { LoaiThuChi, PhieuQuyDayDu } from '../shared/kieu.ts';
import { dung, HUY, homNay, khoa, kiemSo, luiNgay, type May, type Nguoi, taoHang, tm } from './giup.ts';

// Tệp web đọc localStorage ngay lúc nạp, nên phải có trước khi import.
const { giayDichVu, giayPhieuQuy } = await (() => {
  globalThis.localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } as never;
  return import('../web/src/in-quy.ts');
})();

let m: May;
let chu: Nguoi;
let ketoan: Nguoi;
let loai: LoaiThuChi[];
let khach: string;
let ncc: string;
const KY = `tu=${homNay()}&den=${homNay()}`;
const tim = (ten: string) => loai.find((l) => l.ten === ten)!;
const lap = (o: object, n = chu) =>
  n.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien: 1000, dien_giai: 'Thử', cho_quy_am: true, ...o });
const so = (q = '') => chu.get(`/api/so-quy?quy=tat_ca&co=200&${KY}&${q}`);
const mot = (id: string, n = chu): Promise<PhieuQuyDayDu> => n.get(`/api/so-quy/${id}`);
const sach = async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).filter((x) => x.lech.length)).toEqual([]);
};
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  ketoan = await m.vao('ketoan');
  loai = await chu.get('/api/loai-thu-chi');
  khach = (await chu.post('/api/doi-tac', { loai: 'khach', ten: 'Khách sổ quỹ', sdt: '0912345678', dia_chi: 'Số 5 đường Sông' })).id;
  ncc = (await chu.post('/api/doi-tac', { loai: 'ncc', ten: 'Điện lực', sdt: '0987654321', dia_chi: 'Số 9 đường Điện' })).id;
  await lap({ chieu: 'thu', so_tien: 10_000_000, dien_giai: 'Vốn', loai_thu_chi_id: tim('Chủ góp vốn').id });
});
afterAll(async () => (await sach(), await m.don()));

describe('phiếu thu chi lập tay', () => {
  it('lưu và đọc lại đủ các trường', async () => {
    const nv = (await chu.get('/api/nhan-vien-thu-chi?q=thukho'))[0];
    const [nguoi] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'thungan'`);
    const p = await lap({
      loai_thu_chi_id: tim('Điện, nước, mạng').id,
      doi_tuong: 'nhan_vien',
      nguoi_id: nv.id,
      nguoi_lam_id: nguoi!.id,
      ghi_chu: 'Trả hộ',
      phuong_thuc: 'chuyen_khoan',
    });
    expect(await mot(p.id)).toMatchObject({
      loai: 'khac',
      loai_thu_chi: 'Điện, nước, mạng',
      hach_toan: true,
      doi_tuong: 'nhan_vien',
      nhom_nguoi: 'nhan_vien',
      nhan_vien_id: nv.id,
      nguoi: 'thukho',
      ma_nguoi: 'thukho',
      nguoi_tao: 'chu',
      nguoi_lam: 'thungan',
      ghi_chu: 'Trả hộ',
      phuong_thuc: 'chuyen_khoan',
    });
  });
  it('ô kết quả kinh doanh theo loại, vẫn đổi được; không có loại thì có tính như trước', async () => {
    const rut = tim('Chủ rút vốn').id;
    expect((await mot((await lap({ loai_thu_chi_id: rut })).id)).hach_toan).toBe(false);
    expect((await mot((await lap({ loai_thu_chi_id: rut, hach_toan: true })).id)).hach_toan).toBe(true);
    expect((await mot((await lap({})).id)).hach_toan).toBe(true);
  });
  it('ghi tên khách, nhà cung cấp trên phiếu tay không làm đổi công nợ, lập và hủy đều vậy', async () => {
    const h = await taoHang(chu, 'Hàng nợ', { gia_ban: 50_000, ton_dau: 10, gia_von_dau: 1000 });
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: khach, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 50_000 }] });
    const no = async () => (await m.db.q('select id, no from doi_tac order by id')).map((d) => d.no);
    const truoc = await no();
    const a = await lap({ chieu: 'thu', doi_tuong: 'khach', nguoi_id: khach });
    const b = await lap({ doi_tuong: 'ncc', nguoi_id: ncc });
    expect(await no()).toEqual(truoc);
    expect((await mot(a.id)).nguoi).toBe('Khách sổ quỹ');
    await chu.post(`/api/so-quy/${a.id}/huy`);
    await chu.post(`/api/so-quy/${b.id}/huy`);
    expect(await no()).toEqual(truoc);
  });
  it('phiếu chi cho nhân viên không bị tính là tạm ứng lương', async () => {
    const nv = (await chu.get('/api/nhan-vien-thu-chi?q=thungan2'))[0].id;
    await chu.put(`/api/nhan-vien/${nv}/muc`, { muc_luong: 300_000, loai_luong: 'cong' });
    await lap({ doi_tuong: 'nhan_vien', nguoi_id: nv, so_tien: 77_000 });
    const l = (await chu.get(`/api/nhan-vien/luong?thang=${homNay().slice(0, 7)}`)).find((x: { id: string }) => x.id === nv);
    expect(l.tam_ung).toBe(0);
  });
  it('loại sai chiều, loại ngừng dùng, hồ sơ chi nhánh khác, người ngoài đều bị từ chối', async () => {
    const thu = (o: object) => chu.thu('POST', '/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien: 1, dien_giai: 'x', cho_quy_am: true, ...o });
    expect((await thu({ loai_thu_chi_id: tim('Chủ góp vốn').id })).status).toBe(400);
    const cu = await chu.post('/api/loai-thu-chi', { chieu: 'chi', ten: 'Loại bỏ' });
    await chu.put(`/api/loai-thu-chi/${cu.id}`, { ten: 'Loại bỏ', hoat_dong: false });
    expect((await thu({ loai_thu_chi_id: cu.id })).status).toBe(409);
    const kia = await m.vao('chu', m.b);
    const nguoiKia = await kia.post('/api/nguoi-nop-nhan', { ten: 'Ở chi nhánh hai' });
    expect((await thu({ doi_tuong: 'khac', nguoi_id: nguoiKia.id })).status).toBe(400);
    expect((await thu({ doi_tuong: 'ncc', nguoi_id: khach })).status).toBe(400);
    expect((await thu({ nguoi_id: khach })).status).toBe(400);
    expect((await thu({ nguoi_lam_id: khoa() })).status).toBe(400);
    expect((await thu({ ghi_chu: 'x'.repeat(301) })).status).toBe(400);
  });
  it('tờ in có đủ người nộp, số tiền, bằng chữ và chữ đã hủy; chữ lạ được đổi thành ký tự thường', async () => {
    const tl = (await chu.get('/api/toi')).thiet_lap;
    const p = await lap({
      chieu: 'thu',
      so_tien: 250_000,
      nguoi: '<b>Ông Hai</b>',
      dien_giai: 'Bán vỏ bao',
      loai_thu_chi_id: tim('Bán phế liệu, bao bì').id,
    });
    const g = giayPhieuQuy(await mot(p.id), tl);
    expect(g).toContain('PHIẾU THU');
    expect(g).toContain('250.000 đ');
    expect(g).toContain('Hai trăm năm mươi nghìn đồng');
    expect(g).toContain('Bán phế liệu, bao bì');
    expect(g).not.toContain('<b>Ông Hai');
    expect(g).not.toContain('ĐÃ HỦY');
    expect(g).toContain('size: 80mm');
    await chu.post(`/api/so-quy/${p.id}/huy`);
    expect(giayPhieuQuy(await mot(p.id), { ...tl, kho_in: 'A5' })).toMatch(/size: A5[\s\S]*ĐÃ HỦY/);
  });
});

describe('danh bạ người nộp nhận', () => {
  it('mã tự sinh, sửa, ngừng dùng; theo chi nhánh; cần quyền quỹ', async () => {
    const n = await ketoan.post('/api/nguoi-nop-nhan', { ten: 'Bà Chủ Nhà', sdt: '0909 111 222', dia_chi: 'Tầng 2', ghi_chu: 'Thu ngày 5' });
    expect(n).toMatchObject({ ma: expect.stringMatching(/^NN\d{6}$/), sdt: '0909111222', hoat_dong: true });
    const p = await lap({ doi_tuong: 'khac', nguoi_id: n.id });
    expect(await mot(p.id)).toMatchObject({ ma_nguoi: n.ma, sdt_nguoi: '0909111222', dia_chi_nguoi: 'Tầng 2', nguoi: 'Bà Chủ Nhà' });
    await ketoan.put(`/api/nguoi-nop-nhan/${n.id}`, { ten: 'Bà Chủ Nhà', sdt: '', dia_chi: 'Tầng 3', hoat_dong: false });
    expect((await ketoan.get('/api/nguoi-nop-nhan?q=chu nha')).dong).toEqual([]);
    expect((await ketoan.get('/api/nguoi-nop-nhan?q=chu nha&trang_thai=ngung')).dong).toHaveLength(1);
    expect((await chu.thu('POST', '/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1, dien_giai: 'x', doi_tuong: 'khac', nguoi_id: n.id })).status).toBe(400); // biome-ignore format: gọn
    const kia = await m.vao('chu', m.b);
    expect((await kia.thu('PUT', `/api/nguoi-nop-nhan/${n.id}`, { ten: 'Cướp' })).status).toBe(404);
    for (const ten of ['thungan', 'thukho']) {
      const x = await m.vao(ten);
      expect((await x.thu('GET', '/api/nguoi-nop-nhan')).status).toBe(403);
      expect((await x.thu('POST', '/api/nguoi-nop-nhan', { ten: 'x' })).status).toBe(403);
    }
  });
  it('điện thoại, địa chỉ khách bị giấu với người không có quyền; mở từng phiếu mới thấy đủ', async () => {
    const p = await lap({ chieu: 'thu', doi_tuong: 'khach', nguoi_id: khach });
    await m.db.q(
      `insert into vai_tro (ma, ten, quyen) values ('xem_quy', 'Xem quỹ', '{quy.xem}'), ('quy_khach', 'Quỹ và khách', '{quy.xem,khach.sua}') on conflict do nothing`,
    );
    const doi = (v: string) => m.db.q(`update nguoi_dung set vai_tro = $1 where ten_dang_nhap = 'thungan2'`, [v]);
    const xem = async () => {
      const x = await m.vao('thungan2');
      const d = (await x.get(`/api/so-quy?quy=tat_ca&co=200&${KY}`)).dong.find((r: { id: string }) => r.id === p.id);
      const c = await mot(p.id, x);
      return [d.sdt_nguoi, d.dia_chi_nguoi, c.sdt_nguoi, c.dia_chi_nguoi];
    };
    await doi('xem_quy');
    expect(await xem()).toEqual(['•••••••678', '', '•••••••678', '']);
    await doi('quy_khach');
    expect(await xem()).toEqual(['•••••••678', 'Số 5 đường Sông', '0912345678', 'Số 5 đường Sông']);
    await doi('thu_ngan');
    expect((await mot(p.id)).sdt_nguoi).toBe('0912345678');
  });
});

describe('ô lọc sổ quỹ', () => {
  it('mỗi ô lọc giữ đúng dòng cần và bỏ dòng khác; tồn quỹ không đổi khi lọc hẹp', async () => {
    const [quanly] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'quanly'`);
    const [toi] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'chu'`);
    const tk = await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'NH lọc', so_tai_khoan: '5550001' });
    const a = await lap({ loai_thu_chi_id: tim('Tiền thuê mặt bằng').id, doi_tuong: 'ncc', nguoi_id: ncc, nguoi_lam_id: quanly!.id, phuong_thuc: 'chuyen_khoan', tai_khoan_id: tk.id }); // biome-ignore format: gọn
    const b = await lap({ chieu: 'thu', hach_toan: false, doi_tuong: 'khach', nguoi: 'Khách vãng lai' }, ketoan);
    const c = await lap({ dien_giai: 'Sẽ hủy' });
    const dao = await chu.post(`/api/so-quy/${c.id}/huy`);
    const goc = await so();
    const thay = async (q: string) => {
      const r = await so(q);
      expect({ ...r.tong, loc_thu: 0, loc_chi: 0 }).toEqual({ ...goc.tong, loc_thu: 0, loc_chi: 0 });
      const cong = (chieu: string) =>
        r.dong.filter((d: { chieu: string }) => d.chieu === chieu).reduce((s: number, d: { so_tien: number }) => s + d.so_tien, 0);
      expect([r.tong.loc_thu, r.tong.loc_chi, r.tong_so]).toEqual([cong('thu'), cong('chi'), r.dong.length]);
      return [a, b, c, dao].map((p) => r.dong.some((d: { id: string }) => d.id === p.id));
    };
    expect(await thay('')).toEqual([true, true, true, true]);
    expect(await thay(`loai=tu:${tim('Tiền thuê mặt bằng').id}`)).toEqual([true, false, false, false]);
    expect(await thay('loai=khac')).toEqual([false, true, true, true]);
    expect(await thay('loai=ban_hang')).toEqual([false, false, false, false]);
    expect(await thay('trang_thai=con')).toEqual([true, true, false, false]);
    expect(await thay('trang_thai=da_huy')).toEqual([false, false, true, false]);
    expect(await thay('trang_thai=phieu_huy')).toEqual([false, false, false, true]);
    expect(await thay('hach_toan=0')).toEqual([false, true, false, false]);
    expect(await thay('hach_toan=1')).toEqual([true, false, true, true]);
    expect(await thay(`nguoi_tao=${toi!.id}`)).toEqual([true, false, true, true]);
    expect(await thay(`nhan_vien=${quanly!.id}`)).toEqual([true, false, false, false]);
    expect(await thay('doi_tuong=ncc')).toEqual([true, false, false, false]);
    expect(await thay('doi_tuong=khach')).toEqual([false, true, false, false]);
    // Chọn một tài khoản là thu hẹp phạm vi quỹ: tồn là tồn của đúng tài khoản đó.
    const mot1 = await so(`tai_khoan=${tk.id}`);
    expect(mot1.dong.map((d: { id: string }) => d.id)).toEqual([a.id]);
    expect(mot1.tong).toMatchObject({ dau_ky: 0, thu: 0, chi: 1000, ton: -1000 });
    expect(mot1.dong[0]).toMatchObject({ tai_khoan: 'NH lọc', so_tai_khoan: '5550001' });
  });
  it('phiếu máy ghi cũng lọc được theo loại và đối tượng', async () => {
    const h = await taoHang(chu, 'Hàng lọc', { gia_ban: 9000, ton_dau: 5, gia_von_dau: 100 });
    const { ma } = await chu.post('/api/ban-hang', {
      khoa_lap: khoa(),
      dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 9000 }],
      thanh_toan: tm(9000),
    });
    for (const q of ['loai=ban_hang', 'doi_tuong=khach']) expect((await so(q)).dong.map((d: { ma_chung_tu: string }) => d.ma_chung_tu)).toContain(ma);
    expect((await so('doi_tuong=ncc')).dong.map((d: { ma_chung_tu: string }) => d.ma_chung_tu)).not.toContain(ma);
    // Khách mua chịu rồi trả nợ: chỉ phiếu thu nợ, trả nợ làm đổi công nợ.
    await chu.post('/api/ban-hang', { khoa_lap: khoa(), khach_id: khach, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 9000 }], thanh_toan: [] });
    await chu.post(`/api/doi-tac/${khach}/thanh-toan`, { khoa_lap: khoa(), so_tien: 9000, phuong_thuc: 'tien_mat' });
    const loaiCua = async (q: string) => new Set((await so(q)).dong.map((d: { loai: string }) => d.loai));
    const doiNo = await loaiCua('cong_no=1');
    expect(doiNo.has('thu_no')).toBe(true);
    expect([...doiNo].filter((x) => x !== 'thu_no' && x !== 'tra_no')).toEqual([]);
    expect((await loaiCua('cong_no=0')).has('thu_no')).toBe(false);
    expect((await loaiCua('cong_no=0')).has('ban_hang')).toBe(true);
  });
  it('giá trị lọc xấu trả 400', async () => {
    // Các ô lọc đọc qua zod nên bài quét chung không thấy tên; quét riêng ở đây.
    const XAU = ['-1', 'NaN', '%00', '%F0%28', 'x'.repeat(3000), "'; drop table phieu_quy; --", '__proto__', '{}'];
    for (const [url, o] of [
      ['/api/so-quy', ['quy', 'tai_khoan', 'chieu', 'loai', 'trang_thai', 'hach_toan', 'nguoi_tao', 'nhan_vien', 'doi_tuong', 'cong_no']],
      ['/api/dich-vu', ['trang_thai', 'loai_chi', 'doi_tuong', 'nguoi_id', 'con_no', 'tu', 'den']],
      ['/api/nguoi-nop-nhan', ['trang_thai']],
    ] as const)
      for (const k of o)
        for (const v of XAU)
          expect([(await chu.thu('GET', `${url}?${k}=${v.startsWith('%') ? v : encodeURIComponent(v)}`)).status, url, k, v]).toEqual([
            400,
            url,
            k,
            v,
          ]);
    for (const q of [
      'loai=tu:abc',
      'loai=%27',
      'trang_thai=x',
      'hach_toan=co',
      'nguoi_tao=1',
      'nhan_vien=x',
      'doi_tuong=ai',
      'tai_khoan=1',
      'quy=la',
      'chieu=x',
    ])
      expect([(await chu.thu('GET', `/api/so-quy?${q}`)).status, q]).toEqual([400, q]);
  });
});

describe('danh mục loại thu chi', () => {
  it('thêm, sửa, ngừng dùng, xóa khi chưa dùng; trùng tên bị từ chối', async () => {
    const l = await ketoan.post('/api/loai-thu-chi', { chieu: 'chi', ten: 'Quảng cáo', ghi_chu: 'Tờ rơi' });
    expect((await chu.thu('POST', '/api/loai-thu-chi', { chieu: 'chi', ten: 'Quảng cáo' })).body.loi).toBe('Tên loại thu chi đã có');
    await chu.post('/api/loai-thu-chi', { chieu: 'thu', ten: 'Quảng cáo' });
    await chu.put(`/api/loai-thu-chi/${l.id}`, { ten: 'Tiếp thị', hach_toan: false, hoat_dong: false });
    const doc = async (q = '') => (await chu.get(`/api/loai-thu-chi${q}`)).find((x: LoaiThuChi) => x.id === l.id);
    expect(await doc()).toBeUndefined();
    expect(await doc('?tat_ca=1')).toMatchObject({ ten: 'Tiếp thị', hach_toan: false, hoat_dong: false, so_phieu: 0 });
    expect((await chu.thu('DELETE', `/api/loai-thu-chi/${l.id}`)).status).toBe(200);
    await lap({ loai_thu_chi_id: tim('Điện, nước, mạng').id });
    expect((await chu.thu('DELETE', `/api/loai-thu-chi/${tim('Điện, nước, mạng').id}`)).status).toBe(409);
    expect((await ketoan.thu('DELETE', `/api/loai-thu-chi/${tim('Điện, nước, mạng').id}`)).status).toBe(403);
  });
});

describe('chuyển tiền giữa các quỹ', () => {
  const quy = async () => {
    const ds: { id: string; loai: string }[] = await chu.get('/api/tai-khoan-quy');
    return (l: string) => ds.find((k) => k.loai === l)!.id;
  };
  const ton = async (q: string) => (await chu.get(`/api/so-quy?quy=${q}`)).tong.ton;
  const chuyen = (o: object, n = chu) => n.thu('POST', '/api/so-quy/chuyen', { khoa_lap: khoa(), ...o });

  it('hai phiếu, tổng quỹ và lãi lỗ không đổi; hủy một phiếu là hủy cả hai', async () => {
    const id = await quy();
    const lai = async () => (await chu.get(`/api/bao-cao/tai-chinh?${KY}`)).loi_nhuan;
    const truoc = [await ton('tien_mat'), await ton('ngan_hang'), await ton('tat_ca'), await lai()] as number[];
    const r = (await chuyen({ tu_id: id('tien_mat'), den_id: id('ngan_hang'), so_tien: 500_000, ghi_chu: 'Nộp ngân hàng' })).body;
    expect([await ton('tien_mat'), await ton('ngan_hang'), await ton('tat_ca'), await lai()]).toEqual([truoc[0]! - 500_000, truoc[1]! + 500_000, truoc[2], truoc[3]]); // biome-ignore format: gọn
    const [chi, thu] = await m.db.q('select * from phieu_quy where id = $1 or chuyen_tu_id = $1 order by chieu', [r.id]);
    expect(chi).toMatchObject({ chieu: 'chi', loai: 'chuyen_quy', phuong_thuc: 'tien_mat', hach_toan: false, ghi_chu: 'Nộp ngân hàng' });
    expect(thu).toMatchObject({ chieu: 'thu', loai: 'chuyen_quy', phuong_thuc: 'chuyen_khoan', hach_toan: false, chuyen_tu_id: r.id });
    expect((await mot(r.id)).cap!.id).toBe(thu!.id);
    expect((await mot(thu!.id as string)).cap!.id).toBe(r.id);
    // Hủy từ phía phiếu thu.
    await chu.post(`/api/so-quy/${thu!.id}/huy`);
    expect([await ton('tien_mat'), await ton('ngan_hang'), await ton('tat_ca'), await lai()]).toEqual(truoc);
    expect((await chu.thu('POST', `/api/so-quy/${r.id}/huy`)).status).toBe(409);
    await sach();
  });
  it('hai người cùng hủy hai đầu một lần chuyển: chỉ một người được, sổ vẫn cân', async () => {
    const id = await quy();
    for (let i = 0; i < 5; i++) {
      const r = (await chuyen({ tu_id: id('tien_mat'), den_id: id('ngan_hang'), so_tien: 1000 })).body;
      const [thu] = await m.db.q('select id from phieu_quy where chuyen_tu_id = $1', [r.id]);
      const kq = await Promise.all([r.id, thu!.id].map((x) => chu.thu('POST', `/api/so-quy/${x}/huy`)));
      expect(kq.map((x) => x.status).sort()).toEqual([200, 409]);
    }
    await sach();
  });
  it('quỹ không đủ thì hỏi, chưa ghi gì; gửi lại cùng khóa không ghi hai lần; hai quỹ phải khác nhau', async () => {
    const id = await quy();
    const dem = async () => (await m.db.q<{ n: number }>('select count(*)::int as n from phieu_quy'))[0]!.n;
    const n0 = await dem();
    const o = { khoa_lap: khoa(), tu_id: id('vi'), den_id: id('tien_mat'), so_tien: 9000 };
    const r = await chu.thu('POST', '/api/so-quy/chuyen', o);
    expect([r.status, r.body.quy_am, await dem()]).toEqual([409, 9000, n0]);
    const x = await chu.post('/api/so-quy/chuyen', { ...o, cho_quy_am: true });
    const y = await chu.post('/api/so-quy/chuyen', { ...o, cho_quy_am: true });
    expect([y.id, await dem()]).toEqual([x.id, n0 + 2]);
    expect((await chuyen({ tu_id: id('vi'), den_id: id('vi'), so_tien: 1 })).status).toBe(400);
    expect((await chuyen({ tu_id: id('vi'), den_id: id('tien_mat'), so_tien: 1 }, await m.vao('thungan'))).status).toBe(403);
  });
  it('tiền mặt chuyển ra được tính vào ca như phiếu chi thường', async () => {
    const id = await quy();
    const quanly = await m.vao('quanly');
    await quanly.post('/api/ca', { tien_dau_ca: 100_000 });
    await chuyen({ tu_id: id('tien_mat'), den_id: id('ngan_hang'), so_tien: 30_000 }, quanly);
    await quanly.post('/api/ca/ket', { tien_dem: 70_000 });
    const [ca] = await m.db.q('select tien_phai_co from ca_lam order by mo_luc desc limit 1');
    expect(ca!.tien_phai_co).toBe(70_000);
  });
});

describe('tài khoản theo chi nhánh', () => {
  it('chi nhánh ngoài danh sách không thấy, không dùng được tài khoản; phiếu cũ vẫn xem, vẫn hủy được', async () => {
    const kia = await m.vao('chu', m.b);
    const goc = { loai: 'ngan_hang', ten: 'AA chỉ dùng ở Một', so_tai_khoan: '777', ghi_chu: 'Của chị Hai' };
    const tk = await chu.post('/api/tai-khoan-quy', goc);
    expect(tk).toMatchObject({ chi_nhanh_ids: null, ghi_chu: 'Của chị Hai' });
    const cu = await kia.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 5000, dien_giai: 'Phiếu cũ', phuong_thuc: 'chuyen_khoan', tai_khoan_id: tk.id }); // biome-ignore format: gọn
    await chu.put(`/api/tai-khoan-quy/${tk.id}`, { ...goc, chi_nhanh_ids: [m.a] });
    const co = async (n: Nguoi, q = '') => (await n.get(`/api/tai-khoan-quy${q}`)).some((k: { id: string }) => k.id === tk.id);
    expect([await co(chu), await co(kia), await co(kia, '?tat_ca=1')]).toEqual([true, false, true]);
    const h = await taoHang(kia, 'Hàng tài khoản', { gia_ban: 1000, ton_dau: 9, gia_von_dau: 1 });
    const ck = { phuong_thuc: 'chuyen_khoan', tai_khoan_id: tk.id };
    const ban = { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }], thanh_toan: [{ ...ck, so_tien: 1000 }] };
    for (const [u, b] of [
      ['/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1, dien_giai: 'x', ...ck }],
      ['/api/ban-hang', ban],
    ] as const) {
      const r = await kia.thu('POST', u, b);
      expect([r.status, r.body.loi]).toEqual([409, expect.stringMatching(/không dùng ở chi nhánh này/)]);
    }
    // Hóa đơn bán lúc mất mạng thì tiền đã trao rồi, phải nhận.
    expect((await kia.thu('POST', '/api/ban-hang', { ...ban, khoa_lap: khoa(), mat_mang_luc: new Date().toISOString() })).status).toBe(200);
    // Không chọn thì lấy tài khoản đầu tiên chi nhánh được dùng, dù AA đứng trước theo tên.
    const p = await kia.post('/api/so-quy', { khoa_lap: khoa(), chieu: 'thu', so_tien: 1, dien_giai: 'x', phuong_thuc: 'chuyen_khoan' });
    expect((await mot(p.id, kia)).tai_khoan_id).not.toBe(tk.id);
    expect((await mot(cu.id, kia)).tai_khoan).toBe(goc.ten);
    expect((await kia.thu('POST', `/api/so-quy/${cu.id}/huy`)).status).toBe(200);
    // Không gửi phạm vi, ghi chú thì giữ như cũ; danh sách rỗng, chi nhánh lạ bị từ chối.
    const { ghi_chu: _, ...khongGhi } = goc;
    await chu.put(`/api/tai-khoan-quy/${tk.id}`, khongGhi);
    const doc = (await chu.get('/api/tai-khoan-quy?tat_ca=1')).find((k: { id: string }) => k.id === tk.id);
    expect([doc.chi_nhanh_ids, doc.ghi_chu]).toEqual([[m.a], 'Của chị Hai']);
    for (const ds of [[], [khoa()], 'x'])
      expect((await chu.thu('PUT', `/api/tai-khoan-quy/${tk.id}`, { ...goc, chi_nhanh_ids: ds })).status).toBe(400);
    expect((await ketoan.get('/api/tai-khoan-quy')).every((k: { ghi_chu: string }) => k.ghi_chu === '')).toBe(true);
  });
  it('đơn đặt: tài khoản nhận cọc nay không còn dùng ở chi nhánh thì hoàn cọc từ tài khoản khác', async () => {
    const tk = await chu.post('/api/tai-khoan-quy', { loai: 'ngan_hang', ten: 'AB nhận cọc' });
    const h = await taoHang(chu, 'Hàng cọc', { gia_ban: 1000 });
    const d = await chu.post('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: khach, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }], coc: 400, phuong_thuc: 'chuyen_khoan', tai_khoan_id: tk.id }); // biome-ignore format: gọn
    await chu.put(`/api/tai-khoan-quy/${tk.id}`, { loai: 'ngan_hang', ten: 'AB nhận cọc', chi_nhanh_ids: [m.b] });
    expect((await chu.post(`/api/chung-tu/${d.id}/ket-thuc`, { phuong_thuc: 'chuyen_khoan' })).hoan).toBe(400);
  });
});

describe('mua dịch vụ', () => {
  const dv = (o: object = {}) => ({
    khoa_lap: khoa(),
    loai_thu_chi_id: tim('Điện, nước, mạng').id,
    doi_tuong: 'ncc',
    nguoi_id: ncc,
    tong: 900_000,
    da_tra: 300_000,
    ...o,
  });
  const no = async () => (await m.db.q<{ no: number }>('select no from doi_tac where id = $1', [ncc]))[0]!.no;
  const tc = () => chu.get(`/api/bao-cao/tai-chinh?${KY}`);
  const chiPt = async (ten: string) =>
    (await chu.get(`/api/phan-tich/kinh-doanh?${KY}`)).chi_phi.find((x: { ten: string }) => x.ten === ten)?.so_tien ?? 0;

  it('trả một phần: nợ nhà cung cấp, quỹ, chi phí đúng một lần; trả nợ sau không thêm chi phí; hủy thì hết', async () => {
    const [n0, t0, p0] = [await no(), await tc(), await chiPt('Điện, nước, mạng')];
    const [ql] = await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'quanly'`);
    const { id, ma } = await chu.post('/api/dich-vu', dv({ so_ngoai: 'EVN-12', ghi_chu: 'Kỳ 12', nguoi_lam_id: ql!.id }));
    expect(ma).toMatch(/^DV\d{6}$/);
    expect(await no()).toBe(n0 + 600_000);
    const t1 = await tc();
    expect([t1.mua_dich_vu - t0.mua_dich_vu, t1.chi_phi - t0.chi_phi, t0.loi_nhuan - t1.loi_nhuan]).toEqual([900_000, 0, 900_000]);
    expect((await chiPt('Điện, nước, mạng')) - p0).toBe(900_000);
    const tra = await chu.post(`/api/doi-tac/${ncc}/thanh-toan`, { khoa_lap: khoa(), so_tien: 600_000 });
    expect((await tc()).loi_nhuan).toBe(t1.loi_nhuan);
    const c = await chu.get(`/api/chung-tu/${id}`);
    expect(c).toMatchObject({ loai: 'DV', trang_thai: 'hoan_thanh', tong: 900_000, da_tra: 300_000, so_ngoai: 'EVN-12', dong: [] });
    expect(c.dich_vu).toMatchObject({
      loai_chi: 'Điện, nước, mạng',
      doi_tuong: 'ncc',
      nguoi: 'Điện lực',
      sdt_nguoi: '0987654321',
      dia_chi_nguoi: 'Số 9 đường Điện',
      con_no: 600_000,
      nguoi_tao: 'chu',
      nguoi_lam: 'quanly',
      ghi_chu: 'Kỳ 12',
    });
    expect(c.dich_vu.tra_sau.map((x: { ma: string }) => x.ma)).toContain(tra.ma);
    expect(c.quy).toHaveLength(1);
    const giay = giayDichVu(c.dich_vu, c, (await chu.get('/api/toi')).thiet_lap);
    for (const chu1 of ['PHIẾU MUA DỊCH VỤ', 'EVN-12', '900.000 đ', '600.000', 'Chín trăm nghìn đồng']) expect(giay).toContain(chu1);
    await chu.post(`/api/chung-tu/${id}/huy`, HUY);
    const t2 = await tc();
    expect([t2.mua_dich_vu, t2.loi_nhuan, await no()]).toEqual([t0.mua_dich_vu, t0.loi_nhuan, n0 - 600_000]);
    expect(await chiPt('Điện, nước, mạng')).toBe(p0);
    await sach();
  });
  it('hủy ở kỳ sau: kỳ lập giữ nguyên, kỳ hủy trừ lại', async () => {
    const { id } = await chu.post('/api/dich-vu', dv({ da_tra: 900_000 }));
    for (const [b, cot] of [['chung_tu', 'id'], ['phieu_quy', 'chung_tu_id']]) await luiNgay(m.db, `update ${b} set thoi_gian = '2026-03-31 23:59:59+07' where ${cot} = $1`, [id]); // biome-ignore format: gọn
    const thang3 = async () => (await chu.get('/api/bao-cao/tai-chinh?tu=2026-03-01&den=2026-03-31')).mua_dich_vu;
    const nay = (await tc()).mua_dich_vu;
    expect(await thang3()).toBe(900_000);
    await chu.post(`/api/chung-tu/${id}/huy`, HUY);
    expect([await thang3(), (await tc()).mua_dich_vu]).toEqual([900_000, nay - 900_000]);
  });
  it('loại chi không tính vào kết quả kinh doanh thì không thành chi phí, và không đổi được ô đó khi đã có phiếu', async () => {
    const l = await chu.post('/api/loai-thu-chi', { chieu: 'chi', ten: 'Đặt cọc thuê nhà', hach_toan: false });
    const t0 = await tc();
    await chu.post('/api/dich-vu', dv({ loai_thu_chi_id: l.id }));
    const t1 = await tc();
    expect([t1.mua_dich_vu, t1.loi_nhuan]).toEqual([t0.mua_dich_vu, t0.loi_nhuan]);
    // Trả một phần nên có cả phiếu quỹ, nhưng với người dùng chỉ là một phiếu.
    expect((await chu.get('/api/loai-thu-chi')).find((x: LoaiThuChi) => x.id === l.id).so_phieu).toBe(1);
    expect((await chu.thu('PUT', `/api/loai-thu-chi/${l.id}`, { ten: l.ten, hach_toan: true })).status).toBe(409);
    expect((await chu.thu('PUT', `/api/loai-thu-chi/${l.id}`, { ten: 'Cọc thuê nhà', hach_toan: false })).status).toBe(200);
    expect((await chu.thu('DELETE', `/api/loai-thu-chi/${l.id}`)).status).toBe(409);
  });
  it('người nhận khác phải trả đủ; nợ thì phải có nhà cung cấp; quỹ thiếu thì hỏi; gửi lại không ghi hai', async () => {
    const thu = (o: object, n = chu) => n.thu('POST', '/api/dich-vu', dv(o));
    expect((await thu({ doi_tuong: 'khac', nguoi_id: null, nguoi: 'Thợ điện' })).body.loi).toMatch(/phải chọn nhà cung cấp/);
    expect((await thu({ nguoi_id: null })).status).toBe(400);
    expect((await thu({ da_tra: 900_001 })).status).toBe(400);
    expect((await thu({ tong: 0, da_tra: 0 })).status).toBe(400);
    expect((await thu({ nguoi_id: khach })).status).toBe(400);
    expect((await thu({ loai_thu_chi_id: tim('Thu nhập khác').id })).status).toBe(400);
    const am = await thu({ tong: 1e11, da_tra: 1e11 });
    expect([am.status, am.body.quy_am > 0]).toEqual([409, true]);
    const o = dv({ doi_tuong: 'khac', nguoi_id: null, nguoi: 'Thợ điện', da_tra: 900_000 });
    const x = await chu.post('/api/dich-vu', o);
    expect((await chu.post('/api/dich-vu', o)).id).toBe(x.id);
    expect((await chu.get(`/api/chung-tu/${x.id}`)).dich_vu).toMatchObject({ doi_tuong: 'khac', nguoi: 'Thợ điện', con_no: 0, ma_nguoi: null });
    const n = await chu.post('/api/nguoi-nop-nhan', { ten: 'Thợ quen', sdt: '0933000111' });
    const y = await chu.post('/api/dich-vu', dv({ doi_tuong: 'khac', nguoi_id: n.id, da_tra: 900_000 }));
    expect((await chu.get(`/api/chung-tu/${y.id}`)).dich_vu).toMatchObject({ ma_nguoi: n.ma, sdt_nguoi: '0933000111' });
    const [p] = await m.db.q('select * from phieu_quy where chung_tu_id = $1', [y.id]);
    expect(p).toMatchObject({ loai: 'mua_dich_vu', hach_toan: false, nguoi_nop_id: n.id, doi_tuong: 'khac', chieu: 'chi' });
    // Thủ kho lập được phiếu, nhưng không mở được danh bạ và không thấy số điện thoại trong đó.
    const kho = await m.vao('thukho');
    expect((await thu({ doi_tuong: 'khac', nguoi_id: n.id, da_tra: 900_000 }, kho)).status).toBe(403);
    expect((await kho.get(`/api/chung-tu/${y.id}`)).dich_vu.sdt_nguoi).toBe('');
    expect((await thu({}, await m.vao('thungan'))).status).toBe(403);
    // Ngày đã khóa sổ thì không lập được.
    await m.db.q('update chi_nhanh set khoa_so = $1 where id = $2', [homNay(), m.a]);
    expect((await thu({})).status).toBe(409);
    expect((await chu.thu('POST', `/api/chung-tu/${y.id}/huy`, HUY)).status).toBe(409);
    await m.db.q('update chi_nhanh set khoa_so = null');
    // Hủy cần quyền riêng.
    expect((await ketoan.thu('POST', `/api/chung-tu/${y.id}/huy`, HUY)).status).toBe(403);
  });
  it('mỗi ô lọc có dòng ra và dòng mất, dòng tổng bỏ phiếu hủy', async () => {
    const a = await chu.post('/api/dich-vu', dv({ loai_thu_chi_id: tim('Vận chuyển, bốc vác').id, so_ngoai: 'LOC-A' }));
    const b = await chu.post('/api/dich-vu', dv({ doi_tuong: 'khac', nguoi_id: null, nguoi: 'Người lọc', da_tra: 900_000, so_ngoai: 'LOC-B' }));
    const c = await chu.post('/api/dich-vu', dv({ so_ngoai: 'LOC-C' }));
    await chu.post(`/api/chung-tu/${c.id}/huy`, HUY);
    const thay = async (q: string) => {
      const r = await chu.get(`/api/dich-vu?co=200&q=loc-&${q}`);
      return [a, b, c].map((p) => r.dong.some((d: { id: string }) => d.id === p.id));
    };
    expect(await thay('')).toEqual([true, true, true]);
    expect(await thay('trang_thai=huy')).toEqual([false, false, true]);
    expect(await thay('trang_thai=hoan_thanh')).toEqual([true, true, false]);
    expect(await thay(`loai_chi=${tim('Vận chuyển, bốc vác').id}`)).toEqual([true, false, false]);
    expect(await thay('doi_tuong=khac')).toEqual([false, true, false]);
    expect(await thay('doi_tuong=ncc')).toEqual([true, false, true]);
    expect(await thay(`nguoi_id=${ncc}`)).toEqual([true, false, true]);
    expect(await thay('con_no=1')).toEqual([true, false, false]);
    expect(await thay('con_no=0')).toEqual([false, true, true]);
    expect(await thay(KY)).toEqual([true, true, true]);
    expect(await thay('den=2020-01-01')).toEqual([false, false, false]);
    expect((await chu.get('/api/dich-vu?q=loc-')).tong).toEqual({ tong: 1_800_000, da_tra: 1_200_000, con_no: 600_000 });
    const kia = await m.vao('chu', m.b);
    expect((await kia.get('/api/dich-vu')).tong_so).toBe(0);
    expect((await kia.thu('GET', `/api/chung-tu/${a.id}`)).status).toBe(404);
    for (const q of ['trang_thai=x', 'loai_chi=1', 'doi_tuong=ai', 'con_no=co', 'tu=hom-qua'])
      expect((await chu.thu('GET', `/api/dich-vu?${q}`)).status).toBe(400);
  });
});
