// Hai đến bốn người cùng lúc làm những việc KHÁC nhau trên cùng một phiếu, một khách, một món: người này hủy thì người
// kia đang trả hàng, thu nợ, sửa. `dong-thoi.test.ts`, `tranh-nhau.test.ts` thử nhiều máy cùng gửi MỘT việc, tệp này thử việc nọ chen việc kia.
// Chạy lâu hơn: NGAU_NHIEN_VONG=40 NGAU_NHIEN_HAT=11,12 NGAU_NHIEN_CANH="phiếu nhập,serial".
import { describe, expect, it } from 'vitest';
import { doiSoat } from '../server/doi-soat.ts';
import { CON_TIEN, DA_VE } from '../server/tien-ve.ts';
import { dung, HUY, homNay, khoa, kiemSo, taoHang, tm } from './giup.ts';
import { banMau, bo, chuanBi, dvMau, haiQuy, loaiChi, nhapMau } from './mau-lenh.ts';

const VONG = Number(process.env.NGAU_NHIEN_VONG ?? 3);
const HAT = (process.env.NGAU_NHIEN_HAT ?? '20261229').split(',').map(Number);
const CHI = (process.env.NGAU_NHIEN_CANH ?? '').split(',').filter(Boolean);
const xucXac = (hat: number) => () => {
  hat = (hat + 0x6d2b79f5) | 0;
  let t = Math.imul(hat ^ (hat >>> 15), 1 | hat);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Một việc của một người: tên để đọc khi hỏng, lệnh gửi máy chủ, và có phải người ở chi nhánh kia gửi không. */
interface L {
  t: string;
  m?: string;
  u: string;
  b?: unknown;
  kia?: boolean;
}
type Tao = () => L;
/** Những điều phải đúng sau mỗi lượt, ngoài sổ và 20 mục đối soát. Câu nào cũng phải ra rỗng. */
const LUAT: [string, string][] = [
  [
    'phiếu gốc đã hủy thì phiếu con cũng phải hủy',
    `select c.ma, g.ma as goc from chung_tu c join chung_tu g on g.id = c.goc_id where g.trang_thai = 'huy' and c.trang_thai not in ('huy','tam')`,
  ],
  [
    'phiếu đã hủy trả lại đúng số hàng',
    `select c.ma, k.hang_hoa_id, sum(k.so_luong) from chung_tu c join the_kho k on k.chung_tu_id = c.id where c.trang_thai = 'huy' group by c.id, k.hang_hoa_id, k.chi_nhanh_id having sum(k.so_luong) <> 0`,
  ],
  [
    'phiếu đã hủy trả lại đúng số của từng lô',
    `select c.ma, l.lo_id, sum(l.so_luong) from chung_tu c join the_lo l on l.chung_tu_id = c.id where c.trang_thai = 'huy' group by c.id, l.lo_id, l.chi_nhanh_id having sum(l.so_luong) <> 0`,
  ],
  [
    'một serial chỉ có một cái',
    `select l.so_lo, sum(k.so_luong) from ton_lo k join lo_hang l on l.id = k.lo_id join hang_hoa h on h.id = l.hang_hoa_id where h.theo_doi = 'serial' group by l.id having sum(k.so_luong) not in (0, 1)`,
  ],
  [
    'một hóa đơn chỉ được thay một lần, và hóa đơn bị thay thì đã hủy',
    `select g.ma, g.trang_thai, count(*) from chung_tu c join chung_tu g on g.id = c.thay_cho_id group by g.id having count(*) > 1 or g.trang_thai <> 'huy'`,
  ],
  ['mã phiếu không trùng', `select ma from chung_tu where ma is not null group by ma, chi_nhanh_id, loai having count(*) > 1`],
  ['tiền chuyển khoản không khớp quá số tiền về', `select v.id from tien_ve v where ${CON_TIEN} < 0`],
  ['phiếu không nhận quá số tiền của phiếu', `select p.ma from phieu_quy p where not p.da_huy and ${DA_VE} > p.so_tien`],
];

describe.skipIf(!process.env.TEST_DATABASE_URL).each(HAT)('việc khác nhau trên cùng một thứ, hạt %i', (hat) => {
  it('sổ không lệch, ai cũng nhận câu trả lời đọc được', { timeout: 60_000 + VONG * 30_000 }, async () => {
    const nn = xucXac(hat);
    const so = (a: number, b: number) => a + Math.floor(nn() * (b - a + 1));
    const chon = <T>(ds: T[]) => ds[so(0, ds.length - 1)]!;
    const m = await dung();
    const b = await bo(m);
    const A = [b.chu, await m.vao('chu', b.cn), await m.vao('chu', b.cn), await m.vao('chu', b.cn)];
    const B = [await m.vao('chu', b.kia), await m.vao('chu', b.kia), await m.vao('chu', b.kia), await m.vao('chu', b.kia)];
    const chu = b.chu;
    let i = 0;
    const p = (u: string, body: unknown) => chu.post(u, body);
    const hang = (o = {}) => taoHang(chu, `Món ${++i}`, { gia_ban: 1000, ton_dau: 20, gia_von_dau: 600, ...o });
    const khach = async (o = {}) => (await p('/api/doi-tac', { loai: 'khach', ten: `Khách ${++i}`, ...o })).id as string;
    const nguon = async () => (await p('/api/doi-tac', { loai: 'ncc', ten: `Nguồn ${++i}` })).id as string;
    const ben = async () => (await p('/api/doi-tac', { loai: 'giao_hang', ten: `Giao ${++i}` })).id as string;
    const [{ id: ai }] = (await m.db.q(`select id from nhan_vien where ma = 'chu'`)) as [{ id: string }];
    const goc = async (id: string) => (await chu.get(`/api/chung-tu/${id}`)).dong.map((d: { id: string }) => d.id) as string[];
    const ban = (h: { dv: string }, sl: number, o = {}) => banMau(b, { dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 1000 }], ...o });
    const huy =
      (id: string, t = 'hủy'): Tao =>
      () => ({ t, u: `/api/chung-tu/${id}/huy`, b: HUY });
    const tra =
      (id: string, g: string, sl: number): Tao =>
      () => ({ t: `trả ${sl}`, u: '/api/tra-hang', b: { khoa_lap: khoa(), hoa_don_id: id, dong: [{ dong_goc_id: g, so_luong: sl }] } });
    const thuNo =
      (k: string, n: number, t = 'thu nợ'): Tao =>
      () => ({ t, u: `/api/doi-tac/${k}/thanh-toan`, b: { khoa_lap: khoa(), so_tien: n, cho_quy_am: true } });
    const trenHd = (id: string, g: string, k: string, h: { dv: string }): Tao[] => [
      huy(id),
      huy(id),
      tra(id, g, 2),
      tra(id, g, 5),
      () => ({
        t: 'đổi 1',
        u: '/api/doi-hang',
        b: {
          tra: { khoa_lap: khoa(), hoa_don_id: id, dong: [{ dong_goc_id: g, so_luong: 1 }] },
          ban: { khoa_lap: khoa(), dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }] },
          chenh: chon([0, 1000]),
        },
      }),
      () => ({ t: 'sửa', u: '/api/ban-hang', b: ban(h, 3, { thay_cho_id: id, khach_id: k, thanh_toan: tm(1000) }) }),
      thuNo(k, 1000),
      thuNo(k, 3000),
      () => ({ t: 'ghi chú', m: 'PUT', u: `/api/chung-tu/${id}/ghi-chu`, b: { nguoi_ban_id: ai, ghi_chu: 'Đổi ghi chú' } }),
      () => ({ t: 'ghi số hóa đơn điện tử', m: 'PUT', u: `/api/thue/hoa-don/${id}`, b: { ky_hieu: '1C26TAA', so: String(++i), ngay: homNay() } }),
    ];
    const CANH: Record<string, () => Promise<Tao[]>> = {
      'hóa đơn còn nợ': async () => {
        const h = await hang(),
          k = await khach();
        const { id } = await p('/api/ban-hang', ban(h, 5, { khach_id: k, thanh_toan: tm(2000) }));
        return trenHd(id, (await goc(id))[0]!, k, h);
      },
      'hóa đơn trả đủ, khách lẻ': async () => {
        const h = await hang();
        const { id } = await p('/api/ban-hang', ban(h, 5, { thanh_toan: tm(5000) }));
        return trenHd(id, (await goc(id))[0]!, b.n.khach, h);
      },
      'hóa đơn giao tận nơi, nhờ thu hộ': async () => {
        const h = await hang(),
          k = await khach(),
          g = await ben();
        const { id } = await p(
          '/api/ban-hang',
          ban(h, 5, { khach_id: k, thanh_toan: [], giao: { doi_tac_id: g, nguoi_nhan: 'Người nhận', dia_chi: 'Số 1', phi: 300, thu_ho: true } }),
        );
        const tt =
          (x: string, o = {}): Tao =>
          () => ({ t: x, u: `/api/giao-hang/${id}/trang-thai`, b: { trang_thai: x, ...o } });
        return [
          tt('da_giao'),
          tt('da_giao'),
          tt('dang_giao'),
          tt('da_hoan'),
          tt('dang_hoan'),
          tt('cho_giao'),
          tt('da_hoan', { huy_hoa_don: true }),
          () => ({
            t: 'sửa giao',
            m: 'PUT',
            u: `/api/giao-hang/${id}`,
            b: { doi_tac_id: g, nguoi_nhan: 'Người khác', dia_chi: 'Số 2', phi: 500, thu_ho: chon([0, 2000, 5000]) },
          }),
          thuNo(g, 4700, 'bên giao nộp'),
          ...trenHd(id, (await goc(id))[0]!, k, h),
        ];
      },
      'đơn đặt có cọc': async () => {
        const h = await hang(),
          k = await khach();
        const don = async () =>
          (await p('/api/dat-hang', { khoa_lap: khoa(), doi_tac_id: k, dong: [{ don_vi_id: h.dv, so_luong: 4, don_gia: 1000 }], coc: 1000 }))
            .id as string;
        const id = await don(),
          id2 = await don(),
          g = (await goc(id))[0]!;
        const giao =
          (sl: number): Tao =>
          () => ({
            t: `giao ${sl}`,
            u: '/api/ban-hang',
            b: banMau(b, { khach_id: k, don_dat_id: id, thanh_toan: [], dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 1000, dong_dat_id: g }] }),
          });
        return [
          huy(id),
          huy(id2, 'hủy đơn kia'),
          giao(1),
          giao(4),
          giao(3),
          () => ({ t: 'kết thúc', u: `/api/chung-tu/${id}/ket-thuc`, b: {} }),
          () => ({ t: 'gộp', u: '/api/dat-hang/gop', b: { khoa_lap: khoa(), don: [id, id2] } }),
          () => ({ t: 'gộp ngược', u: '/api/dat-hang/gop', b: { khoa_lap: khoa(), don: [id2, id] } }),
          () => ({
            t: 'sửa đơn',
            u: '/api/dat-hang',
            b: { khoa_lap: khoa(), id, doi_tac_id: k, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 1000 }], coc: 0 },
          }),
          thuNo(k, 500),
        ];
      },
      'phiếu nhập còn nợ': async () => {
        const h = await hang({ ton_dau: 0 }),
          n = await nguon(),
          k = await khach();
        const { id } = await p('/api/nhap-hang', nhapMau(b, { ncc_id: n, dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 600 }], da_tra: 1000 }));
        const g = (await goc(id))[0]!;
        const traN =
          (sl: number): Tao =>
          () => ({ t: `trả nhập ${sl}`, u: '/api/tra-nhap', b: { khoa_lap: khoa(), phieu_nhap_id: id, dong: [{ dong_goc_id: g, so_luong: sl }] } });
        return [
          huy(id),
          huy(id),
          traN(2),
          traN(5),
          thuNo(n, 1000, 'trả nguồn 1000'),
          thuNo(n, 2000, 'trả nguồn 2000'),
          () => ({ t: 'bán 3', u: '/api/ban-hang', b: ban(h, 3, { khach_id: k, thanh_toan: [] }) }),
          () => ({
            t: 'chuyển 4',
            u: '/api/chuyen-hang',
            b: { khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: b.kia, dong: [{ don_vi_id: h.dv, so_luong: 4 }] },
          }),
          () => ({
            t: 'xuất hủy 5',
            u: '/api/xuat-huy',
            b: { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'Hỏng', dong: [{ don_vi_id: h.dv, so_luong: 5 }] },
          }),
          () => ({
            t: 'kiểm kho',
            u: '/api/kiem-kho',
            b: { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: h.dv, so_luong: 4, ton_luc_dem: chon([5, 2]) }] },
          }),
          () => ({ t: 'nhập thêm', u: '/api/nhap-hang', b: nhapMau(b, { ncc_id: n, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 900 }] }) }),
        ];
      },
      'phiếu chuyển đang đi': async () => {
        const h = await hang();
        const { id } = await p('/api/chuyen-hang', {
          khoa_lap: khoa(),
          hoan_thanh: true,
          chi_nhanh_den_id: b.kia,
          dong: [{ don_vi_id: h.dv, so_luong: 4 }],
        });
        const g = (await goc(id))[0]!;
        return [
          huy(id),
          () => ({ ...huy(id)(), t: 'hủy ở nơi nhận', kia: true }),
          () => ({ t: 'nhận đủ', u: `/api/chuyen-hang/${id}/nhan`, b: {}, kia: true }),
          () => ({ t: 'nhận đủ', u: `/api/chuyen-hang/${id}/nhan`, b: {}, kia: true }),
          () => ({ t: 'nhận 1', u: `/api/chuyen-hang/${id}/nhan`, b: { dong: [{ id: g, sl_nhan: 1 }] }, kia: true }),
          () => ({ t: 'bán ở nơi nhận', u: '/api/ban-hang', b: ban(h, 2, { thanh_toan: tm(2000) }), kia: true }),
          () => ({ t: 'bán ở nơi gửi', u: '/api/ban-hang', b: ban(h, 16, { thanh_toan: tm(16000) }) }),
        ];
      },
      'phiếu tạm': async () => {
        const h = await hang(),
          n = await nguon();
        const loai = chon(['nhap', 'huy', 'chuyen', 'kiem']);
        const than = (o: object) =>
          loai === 'nhap'
            ? { ...nhapMau(b, { ncc_id: n, dong: [{ don_vi_id: h.dv, so_luong: 3, don_gia: 600 }] }), ...o }
            : loai === 'huy'
              ? { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'Hỏng', dong: [{ don_vi_id: h.dv, so_luong: 3 }], ...o }
              : loai === 'chuyen'
                ? { khoa_lap: khoa(), hoan_thanh: true, chi_nhanh_den_id: b.kia, dong: [{ don_vi_id: h.dv, so_luong: 3 }], ...o }
                : { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: h.dv, so_luong: 18, ton_luc_dem: 20 }], ...o };
        const u = { nhap: '/api/nhap-hang', huy: '/api/xuat-huy', chuyen: '/api/chuyen-hang', kiem: '/api/kiem-kho' }[loai]!;
        const { id } = await p(u, than({ hoan_thanh: false }));
        return [
          huy(id, 'xóa phiếu tạm'),
          () => ({ t: `hoàn thành ${loai}`, u, b: than({ id }) }),
          () => ({ t: `hoàn thành ${loai}`, u, b: than({ id }) }),
          () => ({ t: 'lưu tạm lại', u, b: than({ id, hoan_thanh: false }) }),
          () => ({ t: 'bán', u: '/api/ban-hang', b: ban(h, 1) }),
        ];
      },
      'phiếu thu chi, chuyển quỹ': async () => {
        const x = await p('/api/so-quy', { khoa_lap: khoa(), chieu: 'chi', so_tien: 2000, cho_quy_am: true, dien_giai: 'Sẽ hủy' });
        const c = await p('/api/so-quy/chuyen', { khoa_lap: khoa(), ...(await haiQuy(b)), so_tien: 2000, cho_quy_am: true });
        const hai = (await m.db.q<{ id: string }>('select id from phieu_quy where id = $1 or chuyen_tu_id = $1', [c.id])).map((r) => r.id);
        const h =
          (id: string, t: string): Tao =>
          () => ({ t, u: `/api/so-quy/${id}/huy`, b: HUY });
        return [h(x.id, 'hủy chi'), h(x.id, 'hủy chi'), h(hai[0]!, 'hủy chuyển quỹ'), h(hai[1] ?? hai[0]!, 'hủy chuyển quỹ, phiếu kia')];
      },
      'phiếu thu nợ': async () => {
        const h = await hang(),
          k = await khach();
        const { id } = await p('/api/ban-hang', ban(h, 5, { khach_id: k, thanh_toan: [] }));
        const t = await p(`/api/doi-tac/${k}/thanh-toan`, { khoa_lap: khoa(), so_tien: 2000, chiet_khau: 500 });
        const [q] = await m.db.q<{ id: string }>(`select id from phieu_quy where doi_tac_id = $1 and loai = 'thu_no'`, [k]);
        void t;
        return [
          () => ({ t: 'hủy phiếu thu', u: `/api/so-quy/${q!.id}/huy`, b: HUY }),
          () => ({ t: 'hủy phiếu thu', u: `/api/so-quy/${q!.id}/huy`, b: HUY }),
          () => ({ t: 'điều chỉnh nợ', u: `/api/doi-tac/${k}/dieu-chinh`, b: { no_cu: 2500, no_moi: 1000, ghi_chu: 'Đối chiếu' } }),
          ...trenHd(id, (await goc(id))[0]!, k, h),
        ];
      },
      'voucher đã bán': async () => {
        const h = await hang(),
          k = await khach();
        const dot = await p('/api/voucher/dot', { ten: `Đợt ${++i}`, giam: 1000, den_ngay: homNay(), so_luong: 3 });
        await p('/api/voucher/phat-hanh', { dot_id: dot.id, so_luong: 2, khach_id: k, gia_ban: 700 });
        const v = await m.db.q<{ id: string; ma: string; phieu_id: string }>(
          'select id, ma, phieu_id from voucher where dot_id = $1 and phieu_id is not null',
          [dot.id],
        );
        const dung1 =
          (j: number): Tao =>
          () => ({ t: 'dùng', u: '/api/ban-hang', b: ban(h, 3, { khach_id: k, voucher: v[j]!.ma, giam_gia: 1000, thanh_toan: tm(2000) }) });
        const hd = await p('/api/ban-hang', ban(h, 3, { khach_id: k, voucher: v[1]!.ma, giam_gia: 1000, thanh_toan: tm(2000) }));
        return [
          dung1(0),
          dung1(0),
          dung1(1),
          huy(hd.id, 'hủy hóa đơn đã dùng'),
          () => ({ t: 'ngừng voucher', u: `/api/voucher/${v[0]!.id}/huy`, b: {} }),
          () => ({ t: 'ngừng voucher kia', u: `/api/voucher/${v[1]!.id}/huy`, b: {} }),
          () => ({ t: 'hủy phiếu thu bán voucher', u: `/api/so-quy/${v[0]!.phieu_id}/huy`, b: HUY }),
          () => ({
            t: 'sửa hóa đơn',
            u: '/api/ban-hang',
            b: ban(h, 4, { khach_id: k, thay_cho_id: hd.id, voucher: v[1]!.ma, giam_gia: 1000, thanh_toan: tm(3000) }),
          }),
          () => ({ t: 'sửa hóa đơn, bỏ voucher', u: '/api/ban-hang', b: ban(h, 4, { khach_id: k, thay_cho_id: hd.id, thanh_toan: tm(4000) }) }),
        ];
      },
      'phiếu sửa chữa': async () => {
        const h = await hang(),
          k = await khach();
        const s = await p('/api/sua-chua', { doi_tac_id: k, ten_hang: 'Máy khoan', tinh_trang: 'Hỏng', phi: 5000 });
        const tt =
          (x: string, o = {}): Tao =>
          () => ({ t: x, u: `/api/sua-chua/${s.id}/trang-thai`, b: { trang_thai: x, ...o } });
        return [
          tt('da_tra', { khach_tra: 2000, phi: 5000 }),
          tt('da_tra', { phi: 5000 }),
          tt('da_tra'),
          tt('huy'),
          tt('xong'),
          tt('dang_sua'),
          () => ({
            t: 'đổi tiền sửa',
            m: 'PUT',
            u: `/api/sua-chua/${s.id}`,
            b: { doi_tac_id: k, ten_hang: 'Máy khoan', tinh_trang: 'Hỏng', phi: 7000 },
          }),
          () => ({
            t: 'xuất phụ tùng',
            u: '/api/xuat-huy',
            b: {
              khoa_lap: khoa(),
              hoan_thanh: true,
              loai_xuat: 'noi_bo',
              ly_do: 'Phụ tùng',
              sua_chua_id: s.id,
              dong: [{ don_vi_id: h.dv, so_luong: 1 }],
            },
          }),
          thuNo(k, 1000),
          () => ({ t: 'xóa khách', m: 'DELETE', u: `/api/doi-tac/${k}` }),
        ];
      },
      'mua dịch vụ': async () => {
        const n = await nguon();
        const { id } = await p('/api/dich-vu', dvMau(await loaiChi(b), { nguoi_id: n }));
        return [
          huy(id),
          huy(id),
          thuNo(n, 1000, 'trả nguồn 1000'),
          thuNo(n, 3000, 'trả nguồn 3000'),
          () => ({ t: 'xóa nguồn', m: 'DELETE', u: `/api/doi-tac/${n}` }),
        ];
      },
      'lương một người': async () => {
        const { id } = await p('/api/nhan-vien', { ten: `Làm công ${++i}`, chi_nhanh_id: b.cn });
        await chu.put(`/api/nhan-vien/${id}/muc`, { muc_luong: 300_000, loai_luong: 'cong' });
        await chu.put('/api/nhan-vien/cham-cong', { nhan_vien_id: id, ngay: homNay(), loai: 'lam', cong: 1 });
        const thang = homNay().slice(0, 7);
        if (nn() < 0.5) await p(`/api/nhan-vien/${id}/chot-luong`, { thang });
        const traL =
          (n: number): Tao =>
          () => ({ t: `trả lương ${n}`, u: `/api/nhan-vien/${id}/tra-luong`, b: { thang, so_tien: n, khoa_lap: khoa(), cho_quy_am: true } });
        return [
          () => ({ t: 'chốt', u: `/api/nhan-vien/${id}/chot-luong`, b: { thang } }),
          () => ({ t: 'chốt hết', u: '/api/nhan-vien/chot-het', b: { thang } }),
          () => ({ t: 'bỏ chốt', u: `/api/nhan-vien/${id}/bo-chot`, b: { thang } }),
          traL(100_000),
          traL(300_000),
          () => ({ t: 'tạm ứng', u: `/api/nhan-vien/${id}/tam-ung`, b: { khoa_lap: khoa(), so_tien: 50_000, cho_quy_am: true } }),
          () => ({ t: 'chấm lại', m: 'PUT', u: '/api/nhan-vien/cham-cong', b: { nhan_vien_id: id, ngay: homNay(), loai: 'lam', cong: 0.5 } }),
          () => ({ t: 'đổi mức', m: 'PUT', u: `/api/nhan-vien/${id}/muc`, b: { muc_luong: 320_000, loai_luong: 'cong' } }),
          () => ({ t: 'xóa người', m: 'DELETE', u: `/api/nhan-vien/${id}` }),
        ];
      },
      'ca đang mở': async () => {
        await m.db.q('delete from ca_lam a where not exists (select 1 from phieu_quy p where p.ca_lech_id = a.id)');
        const h = await hang();
        await p('/api/ca', { tien_dau_ca: 100_000 });
        const hd = await p('/api/ban-hang', ban(h, 2, { thanh_toan: tm(2000) }));
        const [ca] = await m.db.q<{ id: string }>('select id from ca_lam where ket_luc is null and chi_nhanh_id = $1 order by mo_luc desc limit 1', [
          b.cn,
        ]);
        return [
          () => ({ t: 'kết ca', u: '/api/ca/ket', b: { tien_dem: 100_000, ly_do: 'Đếm lại' } }),
          () => ({ t: 'kết ca', u: '/api/ca/ket', b: { tien_dem: 101_000, ly_do: 'Đếm lại' } }),
          () => ({ t: 'mở ca', u: '/api/ca', b: { tien_dau_ca: 50_000 } }),
          () => ({ t: 'bán', u: '/api/ban-hang', b: ban(h, 1) }),
          huy(hd.id),
          () => ({ t: 'chi', u: '/api/so-quy', b: { khoa_lap: khoa(), chieu: 'chi', so_tien: 500, cho_quy_am: true, dien_giai: 'Mua nước' } }),
          () => ({ t: 'ghi lệch', u: `/api/ca/${ca!.id}/ghi-lech`, b: {} }),
          () => ({ t: 'ghi lệch', u: `/api/ca/${ca!.id}/ghi-lech`, b: {} }),
        ];
      },
      'tiền chuyển khoản': async () => {
        const l = await chuanBi(b, 'POST /api/tien-ve/:id/khop');
        const id = l.url.split('/')[3]!,
          ph = (l.body as { phieu: string[] }).phieu[0]!;
        const [q] = await m.db.q<{ hd: string }>('select chung_tu_id as hd from phieu_quy where id = $1', [ph]);
        const [cu] = await m.db.q<{ hd: string }>(
          'select p.chung_tu_id as hd from khop_tien k join phieu_quy p on p.id = k.phieu_id where k.tien_ve_id = $1',
          [id],
        );
        const v =
          (x: string, bd: unknown): Tao =>
          () => ({ t: x, u: `/api/tien-ve/${id}/${x}`, b: bd });
        return [
          v('khop', { phieu: [ph] }),
          v('khop', { phieu: [ph] }),
          v('go', HUY),
          v('bo-qua', HUY),
          v('mo-lai', {}),
          v('xoa-noi-dung', {}),
          huy(q!.hd, 'hủy hóa đơn sắp khớp'),
          huy(cu!.hd, 'hủy hóa đơn đã khớp'),
          () => ({ t: 'sửa hóa đơn đã khớp', u: '/api/ban-hang', b: banMau(b, { thay_cho_id: cu!.hd, thanh_toan: tm(1000) }) }),
        ];
      },
      'khách vừa là nguồn': async () => {
        const h = await hang(),
          k = await khach();
        const n = (await p(`/api/doi-tac/${k}/cung-la`, { tao_moi: true })).id as string;
        for (const id of [k, n]) await p(`/api/doi-tac/${id}/dieu-chinh`, { no_cu: 0, no_moi: 5000, ghi_chu: 'Đầu kỳ' });
        const dc =
          (id: string): Tao =>
          () => ({ t: 'điều chỉnh', u: `/api/doi-tac/${id}/dieu-chinh`, b: { no_cu: 5000, no_moi: 1000, ghi_chu: 'Đối chiếu' } });
        const ct =
          (id: string, x: number): Tao =>
          () => ({ t: `cấn trừ ${x}`, u: `/api/doi-tac/${id}/can-tru`, b: { so_tien: x, ghi_chu: 'Bù nợ' } });
        return [
          ct(k, 2000),
          ct(n, 5000),
          ct(k, 5000),
          thuNo(k, 4000),
          thuNo(n, 4000, 'trả nguồn'),
          dc(k),
          dc(n),
          () => ({ t: 'xóa khách', m: 'DELETE', u: `/api/doi-tac/${k}` }),
          () => ({ t: 'xóa dữ liệu khách', u: `/api/doi-tac/${k}/xoa-du-lieu`, b: {} }),
          () => ({ t: 'bỏ nối', u: `/api/doi-tac/${k}/cung-la`, b: { ncc_id: null, tao_moi: false } }),
          () => ({ t: 'bán nợ', u: '/api/ban-hang', b: ban(h, 1, { khach_id: k, thanh_toan: [] }) }),
        ];
      },
      'khách mới, chưa có phiếu': async () => {
        const h = await hang(),
          k = await khach();
        return [
          () => ({ t: 'xóa', m: 'DELETE', u: `/api/doi-tac/${k}` }),
          () => ({ t: 'xóa dữ liệu', u: `/api/doi-tac/${k}/xoa-du-lieu`, b: {} }),
          () => ({ t: 'bán nợ', u: '/api/ban-hang', b: ban(h, 1, { khach_id: k, thanh_toan: [] }) }),
          () => ({
            t: 'đặt hàng',
            u: '/api/dat-hang',
            b: { khoa_lap: khoa(), doi_tac_id: k, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000 }], coc: 100 },
          }),
          () => ({ t: 'ngừng', m: 'PUT', u: `/api/doi-tac/${k}`, b: { loai: 'khach', ten: `Khách ngừng ${++i}`, hoat_dong: false } }),
          () => ({ t: 'nhận sửa', u: '/api/sua-chua', b: { doi_tac_id: k, ten_hang: 'Quạt', tinh_trang: 'Kêu', phi: 0 } }),
          () => ({ t: 'xóa hàng', m: 'DELETE', u: `/api/hang-hoa/${h.id}` }),
          () => ({ t: 'ngừng bán', u: `/api/hang-hoa/${h.id}/trang-thai`, b: { hoat_dong: false } }),
        ];
      },
      'hàng mới, chưa có phiếu': async () => {
        const h = await hang({ ton_dau: 0 }),
          n = await nguon();
        return [
          () => ({ t: 'xóa hàng', m: 'DELETE', u: `/api/hang-hoa/${h.id}` }),
          () => ({ t: 'xóa hàng', m: 'DELETE', u: `/api/hang-hoa/${h.id}` }),
          () => ({ t: 'nhập', u: '/api/nhap-hang', b: nhapMau(b, { ncc_id: n, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 600 }] }) }),
          () => ({
            t: 'đặt nhập',
            u: '/api/dat-nhap',
            b: { khoa_lap: khoa(), doi_tac_id: n, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 600 }] },
          }),
          () => ({ t: 'sửa hàng', m: 'PUT', u: `/api/hang-hoa/${h.id}`, b: { ten: `Đổi ${++i}`, ma: h.ma, don_vi: 'hộp', gia_ban: 1500 } }),
          () => ({ t: 'giá riêng', m: 'PUT', u: `/api/bang-gia/${b.n.bg}/gia`, b: { don_vi_id: h.dv, gia: 900 } }),
          () => ({ t: 'xóa nguồn', m: 'DELETE', u: `/api/doi-tac/${n}` }),
        ];
      },
      'hàng theo serial': async () => {
        const h = await hang({ ton_dau: 0, theo_doi: 'serial' }),
          k = await khach(),
          n = await nguon();
        const sr = [1, 2].map((j) => `SR${++i}-${j}`);
        const pn = await p(
          '/api/nhap-hang',
          nhapMau(b, { ncc_id: n, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 600, lo: sr.map((so_lo) => ({ so_lo, so_luong: 1 })) }] }),
        );
        const lo = await m.db.q<{ id: string }>('select id from lo_hang where hang_hoa_id = $1 order by so_lo', [h.id]);
        const cai = (j: number) => [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000, lo: [{ id: lo[j]!.id, so_luong: 1 }] }];
        const hd = await p('/api/ban-hang', banMau(b, { khach_id: k, dong: cai(0), thanh_toan: [] }));
        const g = (await goc(hd.id))[0]!,
          gn = (await goc(pn.id))[0]!;
        const ban1 =
          (j: number): Tao =>
          () => ({ t: `bán cái ${j}`, u: '/api/ban-hang', b: banMau(b, { khach_id: k, dong: cai(j), thanh_toan: [] }) });
        return [
          huy(hd.id),
          tra(hd.id, g, 1),
          tra(hd.id, g, 1),
          ban1(0),
          ban1(1),
          ban1(1),
          huy(pn.id, 'hủy phiếu nhập'),
          () => ({
            t: 'sửa hóa đơn',
            u: '/api/ban-hang',
            b: banMau(b, { khach_id: k, thay_cho_id: hd.id, dong: cai(chon([0, 1])), thanh_toan: [] }),
          }),
          () => ({
            t: 'trả nhập cái 1',
            u: '/api/tra-nhap',
            b: { khoa_lap: khoa(), phieu_nhap_id: pn.id, dong: [{ dong_goc_id: gn, so_luong: 1, lo: [{ id: lo[1]!.id, so_luong: 1 }] }] },
          }),
          () => ({
            t: 'chuyển cái 1',
            u: '/api/chuyen-hang',
            b: {
              khoa_lap: khoa(),
              hoan_thanh: true,
              chi_nhanh_den_id: b.kia,
              dong: [{ don_vi_id: h.dv, so_luong: 1, lo: [{ id: lo[1]!.id, so_luong: 1 }] }],
            },
          }),
        ];
      },
      'đặt hàng nhà cung cấp': async () => {
        const h = await hang({ ton_dau: 0 }),
          n = await nguon();
        const { id } = await p('/api/dat-nhap', { khoa_lap: khoa(), doi_tac_id: n, dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 600 }] });
        const g = (await goc(id))[0]!;
        const nh =
          (sl: number, ht = true): Tao =>
          () => ({
            t: `nhận ${sl}${ht ? '' : ' tạm'}`,
            u: '/api/nhap-hang',
            b: nhapMau(b, { ncc_id: n, hoan_thanh: ht, don_dat_id: id, dong: [{ don_vi_id: h.dv, so_luong: sl, don_gia: 600, dong_dat_id: g }] }),
          });
        const pn = await p(
          '/api/nhap-hang',
          nhapMau(b, { ncc_id: n, don_dat_id: id, dong: [{ don_vi_id: h.dv, so_luong: 1, don_gia: 600, dong_dat_id: g }] }),
        );
        return [
          nh(2),
          nh(4),
          nh(3),
          nh(4, false),
          huy(id, 'hủy đơn'),
          huy(pn.id, 'hủy phiếu nhập'),
          () => ({ t: 'kết thúc', u: `/api/chung-tu/${id}/ket-thuc`, b: {} }),
          () => ({
            t: 'sửa đơn',
            u: '/api/dat-nhap',
            b: { khoa_lap: khoa(), id, doi_tac_id: n, dong: [{ don_vi_id: h.dv, so_luong: 2, don_gia: 600 }] },
          }),
          thuNo(n, 600, 'trả nguồn'),
        ];
      },
      'sản xuất': async () => {
        const nl = await hang({ ton_dau: 6 });
        const s = await taoHang(chu, `Thành phẩm ${++i}`, { gia_ban: 9000, san_xuat: true, thanh_phan: [{ hang_hoa_id: nl.id, so_luong: 2 }] });
        const sx =
          (sl: number): Tao =>
          () => ({ t: `sản xuất ${sl}`, u: '/api/san-xuat', b: { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: s.dv, so_luong: sl }] } });
        const { id } = await p('/api/san-xuat', { khoa_lap: khoa(), hoan_thanh: true, dong: [{ don_vi_id: s.dv, so_luong: 1 }] });
        return [
          huy(id),
          huy(id),
          sx(1),
          sx(2),
          () => ({ t: 'bán thành phẩm', u: '/api/ban-hang', b: ban(s, 1) }),
          () => ({ t: 'bán nguyên liệu', u: '/api/ban-hang', b: ban(nl, 3, { thanh_toan: tm(3000) }) }),
          () => ({
            t: 'xuất hủy nguyên liệu',
            u: '/api/xuat-huy',
            b: { khoa_lap: khoa(), hoan_thanh: true, ly_do: 'Hỏng', dong: [{ don_vi_id: nl.dv, so_luong: 4 }] },
          }),
        ];
      },
      'điểm của khách': async () => {
        await chu.put('/api/thiet-lap', { diem_muc: 1000, diem_gia: 100 });
        const h = await hang({ ton_dau: 60 }),
          k = await khach();
        const { id } = await p('/api/ban-hang', ban(h, 20, { khach_id: k, thanh_toan: tm(20000) }));
        const g = (await goc(id))[0]!;
        const dungD =
          (d: number): Tao =>
          () => ({
            t: `dùng ${d} điểm`,
            u: '/api/ban-hang',
            b: ban(h, 5, { khach_id: k, diem_dung: d, giam_gia: d * 100, thanh_toan: tm(5000 - d * 100) }),
          });
        return [
          huy(id),
          tra(id, g, 10),
          tra(id, g, 20),
          dungD(20),
          dungD(12),
          dungD(20),
          () => ({ t: 'chỉnh điểm', u: `/api/doi-tac/${k}/diem`, b: { diem_cu: 20, diem: 3, ghi_chu: 'Đối chiếu' } }),
          () => ({ t: 'sửa', u: '/api/ban-hang', b: ban(h, 10, { khach_id: k, thay_cho_id: id, thanh_toan: tm(10000) }) }),
        ];
      },
      'khuyến mại tặng hàng': async () => {
        const h = await hang(),
          k = await khach();
        const km = await p('/api/khuyen-mai', {
          ten: `Tặng ${++i}`,
          pham_vi: 'hang',
          hang_hoa_id: h.id,
          tu_ngay: homNay(),
          den_ngay: homNay(),
          hinh_thuc: 'tang_hang',
          bac: [{ sl_tu: 1, qua: [{ hang_hoa_id: h.id, so_luong: 1 }] }],
        }).catch(() => null);
        const dong = [
          { don_vi_id: h.dv, so_luong: 1, don_gia: 1000 },
          ...(km ? [{ don_vi_id: h.dv, so_luong: 1, don_gia: 1000, giam_gia: 1000, qua_km_id: km.id }] : []),
        ];
        const { id } = await p(
          '/api/ban-hang',
          banMau(b, { khach_id: k, dong: [{ don_vi_id: h.dv, so_luong: 5, don_gia: 1000 }], thanh_toan: tm(5000) }),
        );
        return [
          () => ({ t: 'bán có quà', u: '/api/ban-hang', b: banMau(b, { khach_id: k, dong }) }),
          () => ({ t: 'bán có quà', u: '/api/ban-hang', b: banMau(b, { khach_id: k, dong }) }),
          () => ({
            t: 'tắt chương trình',
            m: 'PUT',
            u: `/api/khuyen-mai/${km?.id ?? khoa()}`,
            b: {
              ten: `Tặng ${++i}`,
              pham_vi: 'hang',
              hang_hoa_id: h.id,
              tu_ngay: homNay(),
              den_ngay: homNay(),
              hinh_thuc: 'tang_hang',
              bac: [{ sl_tu: 1, qua: [{ hang_hoa_id: h.id, so_luong: 1 }] }],
              hoat_dong: false,
            },
          }),
          ...trenHd(id, (await goc(id))[0]!, k, h),
        ];
      },
    };

    const ten = Object.keys(CANH).filter((t) => !CHI.length || CHI.some((c) => t.includes(c)));
    const soat = async () => {
      await kiemSo(m.db);
      const ds = await m.db.tx((t) => doiSoat(t));
      expect(ds.filter((x) => x.so_lech).map((x) => `${x.ten}: ${JSON.stringify(x.lech.slice(0, 3))}`)).toEqual([]);
      for (const [y, q] of LUAT) expect(await m.db.q(q), y).toEqual([]);
    };
    const dem: Record<string, number> = {};
    for (let v = 0; v < VONG; v++)
      for (const t of ten) {
        const ds = await CANH[t]!();
        const lam = Array.from({ length: so(2, 4) }, () => chon(ds)());
        const kq = await Promise.all(lam.map((l, j) => (l.kia ? B : A)[j]!.thu(l.m ?? 'POST', l.u, l.b)));
        const noi = `hạt ${hat}, vòng ${v}, ${t}: ${lam.map((l, j) => `${l.t} = ${kq[j]!.status}`).join(' + ')}`;
        for (const [j, k] of kq.entries()) {
          const cau = k.status === 200 ? 'được' : String(k.body?.loi ?? '');
          const tra = `${noi}: ${lam[j]!.t} ra ${JSON.stringify(k.body)}`;
          expect(k.status, tra).toBeLessThan(500);
          expect(cau, `${tra}, không nói vì sao`).not.toBe('');
          const o = `${t} | ${lam[j]!.t} | ${k.status} ${cau.replace(/\d[\d.,]*/g, '#')}`;
          dem[o] = (dem[o] ?? 0) + 1;
        }
        await soat().catch((e) => {
          throw new Error(`${noi}: ${(e as Error).message}`);
        });
      }
    if (process.env.NGAU_NHIEN_IN) process.stderr.write(`${JSON.stringify(dem, null, 1)}\n`);
  });
});
