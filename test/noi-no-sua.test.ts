import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { dung, homNay, khoa, kiemSo, type May, type Nguoi } from './giup.ts';

// Khách lấy máy mà chưa trả đủ tiền sửa: phần thiếu vào công nợ, vào kết quả kinh doanh, mở lại phiếu thì rút ra hết. Số mong đợi tính tay.
let m: May;
let chu: Nguoi;
let thuNgan: Nguoi;
beforeAll(async () => {
  m = await dung();
  chu = await m.vao('chu');
  thuNgan = await m.vao('thungan');
});
afterAll(async () => {
  await kiemSo(m.db);
  expect((await doiSoat(m.db)).flatMap((x) => x.lech)).toEqual([]);
  await m.don();
});
let stt = 0;
const taoKhach = async (o: object = {}) => {
  stt++;
  return (await chu.post('/api/doi-tac', { loai: 'khach', ten: `Khách sửa ${stt}`, sdt: `09110000${String(stt).padStart(2, '0')}`, ...o }))
    .id as string;
};
const nhan = async (khach: string | null, phi: number, o: object = {}) => {
  const { id } = await chu.post('/api/sua-chua', { doi_tac_id: khach, ten_hang: 'Máy khoan', tinh_trang: 'Không quay', phi, ...o });
  await chu.post(`/api/sua-chua/${id}/trang-thai`, { trang_thai: 'xong' });
  return id as string;
};
const tra = (id: string, o: object = {}, n = chu) => n.thu('POST', `/api/sua-chua/${id}/trang-thai`, { trang_thai: 'da_tra', ...o });
const no = async (khach: string) => (await chu.get(`/api/doi-tac/${khach}/so-no`)).doi_tac.no as number;
const soNo = async (khach: string) =>
  (await chu.get(`/api/doi-tac/${khach}/so-no`)).dong.map((d: Record<string, unknown>) => [d.loai, d.so_tien, d.du_cuoi]) as [
    string,
    number,
    number,
  ][];
const kq = () => chu.get(`/api/bao-cao/tai-chinh?tu=${homNay()}&den=${homNay()}`);
const sua = (id: string) => chu.get(`/api/sua-chua/${id}`);

describe('khách lấy máy khi chưa trả đủ tiền sửa', () => {
  test('trả một phần: phần thiếu vào sổ nợ, dòng nợ mở ra đúng phiếu sửa, cả hai phần đều là thu nhập của kỳ', async () => {
    const k = await taoKhach();
    const id = await nhan(k, 500_000);
    const truoc = await kq();
    expect((await tra(id, { khach_tra: 200_000 })).status).toBe(200);
    expect(await no(k)).toBe(300_000);
    const [d] = (await chu.get(`/api/doi-tac/${k}/so-no`)).dong;
    expect(d).toMatchObject({ loai: 'sua_chua', so_tien: 300_000, sua_chua_id: id, mo_phieu_id: null, phieu_id: null });
    const s = await sua(id);
    expect([s.ma, s.ghi_no, s.trang_thai]).toEqual([d.ma, 300_000, 'da_tra']);
    expect((await chu.get(`/api/so-quy/${s.phieu_id}`)).so_tien).toBe(200_000);
    const sau = await kq();
    expect([sau.tien_sua - truoc.tien_sua, sau.thu_khac - truoc.thu_khac, sau.loi_nhuan - truoc.loi_nhuan]).toEqual([500_000, 0, 500_000]);

    // Thu nợ về sau là đòi lại số đã tính, không thành thu nhập lần nữa.
    await chu.post(`/api/doi-tac/${k}/thanh-toan`, { khoa_lap: khoa(), so_tien: 300_000, phuong_thuc: 'tien_mat' });
    expect(await no(k)).toBe(0);
    expect((await kq()).loi_nhuan).toBe(sau.loi_nhuan);
  });

  test('ghi nợ hết thì không sinh phiếu thu 0 đồng; máy chưa gửi số khách trả thì vẫn thu đủ như trước', async () => {
    const k = await taoKhach();
    const a = await nhan(k, 90_000);
    expect((await tra(a, { khach_tra: 0 })).body).toEqual({ ma_phieu: null });
    expect(await sua(a)).toMatchObject({ phieu_id: null, ghi_no: 90_000 });
    const b = await nhan(k, 70_000);
    expect((await tra(b)).body.ma_phieu).toMatch(/^PT/);
    expect(await sua(b)).toMatchObject({ ghi_no: 0 });
    expect(await no(k)).toBe(90_000);
  });

  test('mở lại phiếu: phiếu thu bị hủy, nợ về như cũ, báo cáo về như cũ; trả lại lần nữa vẫn đúng', async () => {
    const k = await taoKhach();
    const id = await nhan(k, 400_000);
    const truoc = await kq();
    await tra(id, { khach_tra: 100_000 });
    const { phieu_id } = await sua(id);
    // Thu ngân không có quyền hủy chứng từ thì không rút được tiền và nợ đã ghi.
    const ng = await thuNgan.thu('POST', `/api/sua-chua/${id}/trang-thai`, { trang_thai: 'xong' });
    expect([ng.status, ng.body.loi]).toEqual([403, 'Phiếu đã thu tiền hoặc ghi nợ. Cần người có quyền hủy chứng từ để mở lại']);
    await chu.post(`/api/sua-chua/${id}/trang-thai`, { trang_thai: 'xong' });
    expect(await soNo(k)).toEqual([
      ['sua_chua', -300_000, 0],
      ['sua_chua', 300_000, 300_000],
    ]);
    expect((await chu.get(`/api/so-quy/${phieu_id}`)).da_huy).toBe(true);
    expect(await sua(id)).toMatchObject({ ghi_no: 0, phieu_id: null, trang_thai: 'xong' });
    expect((await kq()).loi_nhuan).toBe(truoc.loi_nhuan);
    // Sửa lại tiền rồi trả lần hai: nợ tính theo số mới.
    await chu.put(`/api/sua-chua/${id}`, { doi_tac_id: k, ten_hang: 'Máy khoan', tinh_trang: 'Không quay', phi: 250_000 });
    await tra(id, { khach_tra: 50_000 });
    expect(await no(k)).toBe(200_000);
    expect(await sua(id)).toMatchObject({ ghi_no: 200_000 });
    expect((await kq()).tien_sua - truoc.tien_sua).toBe(250_000);
  });

  test('phiếu ghi nợ hết, không có phiếu thu, vẫn cần quyền hủy mới mở lại được', async () => {
    const k = await taoKhach();
    const id = await nhan(k, 60_000);
    await tra(id, { khach_tra: 0 });
    expect((await thuNgan.thu('POST', `/api/sua-chua/${id}/trang-thai`, { trang_thai: 'xong' })).status).toBe(403);
    expect(await no(k)).toBe(60_000);
  });

  test('cùng luật cho nợ như lúc bán: khách lẻ, người không có quyền, quá hạn mức, trả dư đều bị chặn và không ghi gì', async () => {
    const le = await nhan(null, 80_000);
    const k = await taoKhach({ no_toi_da: 100_000 });
    const id = await nhan(k, 150_000);
    const loi = async (r: ReturnType<typeof tra>) => [(await r).status, (await r).body.loi];
    expect(await loi(tra(le, { khach_tra: 0 }))).toEqual([409, 'Khách lẻ phải trả đủ tiền. Muốn ghi nợ thì bấm Sửa phiếu rồi chọn khách hàng']);
    expect(await loi(tra(id, { khach_tra: 100_000 }, thuNgan))).toEqual([403, 'Bạn không có quyền cho khách nợ']);
    expect(await loi(tra(id, { khach_tra: 40_000 }))).toEqual([409, expect.stringContaining('vượt hạn mức 100.000')]);
    expect(await loi(tra(id, { khach_tra: 160_000 }))).toEqual([400, 'Tiền khách trả lớn hơn tiền sửa 150.000 đ']);
    expect([(await sua(id)).trang_thai, (await sua(le)).trang_thai, await no(k)]).toEqual(['xong', 'xong', 0]);
    // Đúng bằng hạn mức thì được.
    expect((await tra(id, { khach_tra: 50_000 })).status).toBe(200);
    expect(await no(k)).toBe(100_000);
    // Thu ngân vẫn trả máy bình thường khi khách trả đủ.
    expect((await tra(le, { khach_tra: 80_000 }, thuNgan)).status).toBe(200);
  });

  test('máy khác vừa ghi lại tiền sửa: không thu theo số cũ, báo số mới và chưa ghi gì; bấm lại theo số mới thì được', async () => {
    const k = await taoKhach();
    const id = await nhan(k, 100_000);
    const { ma } = await sua(id);
    const doiPhi = (phi: number) => chu.put(`/api/sua-chua/${id}`, { doi_tac_id: k, ten_hang: 'Máy khoan', tinh_trang: 'Không quay', phi });
    const theo = async (phi: number) => {
      const { status, body } = await tra(id, { khach_tra: phi, phi });
      return [status, body.loi, body.phi_doi];
    };
    const cau = (cu: string, moi: string) => `Tiền sửa của ${ma} vừa đổi từ ${cu} đ thành ${moi} đ. Xem lại rồi bấm trả hàng`;
    await doiPhi(150_000);
    expect(await theo(100_000)).toEqual([409, cau('100.000', '150.000'), true]);
    // Giảm về 0 cũng phải báo: khách đang đưa tiền mà app không ghi thì tiền đó nằm ngoài sổ.
    await doiPhi(0);
    expect(await theo(150_000)).toEqual([409, cau('150.000', '0'), true]);
    expect([(await sua(id)).trang_thai, await no(k)]).toEqual(['xong', 0]);
    await doiPhi(120_000);
    expect((await tra(id, { khach_tra: 20_000, phi: 120_000 })).status).toBe(200);
    expect(await no(k)).toBe(100_000);
  });

  test('khách còn nợ tiền sửa thì không xóa được; tuổi nợ và báo cáo công nợ tính cả khoản này', async () => {
    const k = await taoKhach();
    const id = await nhan(k, 120_000);
    await tra(id, { khach_tra: 0 });
    expect((await chu.thu('DELETE', `/api/doi-tac/${k}`)).status).toBe(409);
    const bc = await chu.get(`/api/bao-cao/cong-no?tu=${homNay()}&den=${homNay()}&loai=khach&co=200`);
    expect(bc.dong.find((d: { id: string }) => d.id === k)).toMatchObject({ dau: 0, tang: 120_000, giam: 0, cuoi: 120_000 });
    const { no } = await chu.get(`/api/phan-tich/khach-hang?tu=${homNay()}&den=${homNay()}`);
    expect(no.khach.find((d: { id: string }) => d.id === k)).toMatchObject({ no: 120_000, tuoi: 0 });
  });
});
