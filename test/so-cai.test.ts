// 7.11: gọi thẳng bộ ghi sổ, so từng ô ghi xuống. Dùng cả để thử đột biến server/so-cai.ts.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BangChungTu, BangQuy, Tx } from '../server/db.ts';
import { conUng, daoChungTu, daoQuy, ghiDiem, ghiKho, ghiNo, ghiQuy, gonSo, khoaTon, layMa, tinhLaiDiem } from '../server/so-cai.ts';
import { dung, type May } from './giup.ts';

let m: May;
let nguoi: string;
let khach: string;
let hang: string[];
beforeAll(async () => {
  m = await dung();
  nguoi = (await m.db.q<{ id: string }>(`select id from nguoi_dung where ten_dang_nhap = 'chu'`))[0]!.id;
});
afterAll(() => m.don());
beforeEach(async () => {
  khach = (
    await m.db.q<{ id: string }>(`insert into doi_tac (loai, chi_nhanh_id, ma, ten, ten_tim) values ('khach', $1, $2, 'K', 'k') returning id`, [
      m.a,
      randomUUID(),
    ])
  )[0]!.id;
  hang = [];
  for (const ten of ['Cam', 'Táo'])
    hang.push((await m.db.q<{ id: string }>(`insert into hang_hoa (ma, ten, ten_tim) values ($1, $2, $2) returning id`, [randomUUID(), ten]))[0]!.id);
});
const tx = <T>(f: (t: Tx) => Promise<T>) => m.db.tx(f);
interface DongKho {
  loai: string;
  chung_tu_id: string | null;
  ma_chung_tu: string;
  sl: number;
  gia_gd: number;
  gv: number;
  gt: number;
  dc: number;
  ton: number;
}
const kho = (id: string) =>
  m.db.q<DongKho>('select loai, chung_tu_id, ma_chung_tu, so_luong::float8 as sl, gia_gd, gia_von::float8 as gv, gia_tri::float8 as gt, dieu_chinh::float8 as dc, ton_cuoi::float8 as ton from the_kho where hang_hoa_id = $1 order by stt', [id]); // biome-ignore format: gọn
const ton = async (id: string, cn = m.a) => (await m.db.q('select so_luong::float8 as sl, gia_tri::float8 as gt, gia_von::float8 as gv from ton_kho where hang_hoa_id = $1 and chi_nhanh_id = $2', [id, cn]))[0]; // biome-ignore format: gọn
const quy = (id: string) => m.db.q<BangQuy>('select * from phieu_quy where id = $1', [id]).then((r) => r[0]!);
const nhap = (i: number, sl: bigint, tien: bigint, o: object = {}) =>
  tx(async (t) => ghiKho(t, await khoaTon(t, m.a, [hang[i]!]), { chiNhanh: m.a, hang: hang[i]!, ten: 'Cam', loai: sl < 0n ? 'ban' : 'nhap', sl: sl * 1000n, giaTri: tien ? tien * 10_000n : undefined, choAm: false, ...o })); // biome-ignore format: gọn
/** Một chứng từ một dòng, trả đủ tiền, đúng luật cân của cơ sở dữ liệu. */
const phieu = async (t: Tx, o: Partial<BangChungTu> = {}) => {
  const c = { loai: 'XH', tong: 0, diem_muc: 0, doi_tac_id: null, goc_id: null, phu_phi: 0, ...o };
  const tienHang = c.loai === 'TH' ? c.tong + c.phu_phi : c.tong;
  const [r] = await t.q<BangChungTu>(
    `insert into chung_tu (khoa_lap, loai, ma, trang_thai, chi_nhanh_id, nguoi_tao_id, tien_hang, tong, da_tra, diem_muc, doi_tac_id, goc_id, phu_phi) values ($1, $2, $3, 'hoan_thanh', $4, $5, $6, $7, $7, $8, $9, $10, $11) returning *`,
    [randomUUID(), c.loai, `${c.loai}-${randomUUID()}`, m.a, nguoi, tienHang, c.tong, c.diem_muc, c.doi_tac_id, c.goc_id, c.phu_phi],
  );
  if (c.tong) {
    const [dv] = await t.q(`insert into don_vi_tinh (hang_hoa_id, ten, quy_doi) values ($1, 'cái', 1) on conflict do nothing returning id`, [
      hang[0]!,
    ]);
    const id = dv?.id ?? (await t.q('select id from don_vi_tinh where hang_hoa_id = $1', [hang[0]!]))[0]!.id;
    await t.q(
      `insert into chung_tu_dong (chung_tu_id, thu_tu, hang_hoa_id, don_vi_id, ten_don_vi, quy_doi, so_luong, don_gia, thanh_tien) values ($1, 1, $2, $3, 'cái', 1, 1, $4, $4)`,
      [r!.id, hang[0]!, id, tienHang],
    );
    await ghiQuy(t, { chiNhanh: m.a, chieu: c.loai === 'TH' ? 'chi' : 'thu', soTien: c.tong, loai: 'ban_hang', chungTu: r!.id, nguoiTao: nguoi });
  }
  return r!;
};

describe('số chứng từ và số gọn', () => {
  it('nối tiếp theo từng loại, đủ 6 chữ số', async () => {
    const l = `Z${Math.floor(Math.random() * 1e6)}`;
    expect(await tx(async (t) => [await layMa(t, l), await layMa(t, l), await layMa(t, `${l}X`)])).toEqual([
      `${l}000001`,
      `${l}000002`,
      `${l}X000001`,
    ]);
  });
  it('bỏ số 0 thừa ở phần lẻ, giữ số 0 ở phần nguyên', () => {
    expect(['10.000', '10.500', '0.050', '100', '1.234'].map(gonSo)).toEqual(['10', '10,5', '0,05', '100', '1,234']);
  });
});

describe('sổ kho', () => {
  it('không có hàng thì không mở gì; hàng trùng gộp lại; hàng mới bắt đầu từ 0', async () => {
    expect(await tx((t) => khoaTon(t, m.a, []))).toEqual(new Map());
    const b = await tx((t) => khoaTon(t, m.a, [hang[1]!, hang[0]!, hang[1]!]));
    expect([...b.keys()]).toEqual([...hang].sort());
    expect([...b.values()]).toEqual([{ sl: 0n, giaTri: 0n, giaVon: 0n }, { sl: 0n, giaTri: 0n, giaVon: 0n }]); // biome-ignore format: gọn
  });
  it('khóa theo thứ tự mã hàng để hai máy không khóa chéo', async () => {
    const cau: unknown[][] = [];
    await khoaTon({ q: async (_s, ts) => (cau.push(ts!), []) } as Tx, m.a, ['c', 'a', 'b']);
    expect(cau).toEqual([[m.a, ['a', 'b', 'c']], [m.a, ['a', 'b', 'c']]]); // biome-ignore format: gọn
  });
  it('nhập rồi xuất: ghi đủ từng ô, trả về giá vốn không dấu', async () => {
    expect(await nhap(0, 10n, 1000n, { ma: 'PN1', giaGd: 100 })).toBe(10_000_000n);
    expect(await nhap(0, -4n, 0n, { giaGd: 150 })).toBe(4_000_000n);
    expect(await kho(hang[0]!)).toEqual([
      { loai: 'nhap', chung_tu_id: null, ma_chung_tu: 'PN1', sl: 10, gia_gd: 100, gv: 100, gt: 1000, dc: 0, ton: 10 },
      { loai: 'ban', chung_tu_id: null, ma_chung_tu: '', sl: -4, gia_gd: 150, gv: 100, gt: -400, dc: 0, ton: 6 },
    ]);
    expect(await ton(hang[0]!)).toEqual({ sl: 6, gt: 600, gv: 100 });
    expect(await ton(hang[0]!, m.b)).toBeUndefined();
  });
  it('không đủ hàng: báo rõ tên và số còn, không ghi gì; cho âm thì ghi; bán vừa hết thì được', async () => {
    await nhap(0, 2n, 200n);
    await expect(nhap(0, -3n, 0n)).rejects.toThrow('Không đủ hàng: Cam chỉ còn 2');
    expect(await kho(hang[0]!)).toHaveLength(1);
    await nhap(0, -2n, 0n);
    expect(await ton(hang[0]!)).toEqual({ sl: 0, gt: 0, gv: 100 });
    await nhap(0, -1n, 0n, { choAm: true });
    expect(await ton(hang[0]!)).toEqual({ sl: -1, gt: -100, gv: 100 });
    // Đang âm mà nhập thêm chưa đủ bù: vẫn được nhập dù không cho bán âm.
    await nhap(1, -5n, 0n, { choAm: true });
    await nhap(1, 1n, 10n);
    expect((await ton(hang[1]!))!.sl).toBe(-4);
  });
  it('cùng một bảng tồn, ghi hai dòng liền nhau thì dòng sau thấy dòng trước', async () => {
    await tx(async (t) => {
      const b = await khoaTon(t, m.a, [hang[0]!]);
      const d = { chiNhanh: m.a, hang: hang[0]!, ten: 'Cam', loai: 'nhap', choAm: false, giaGd: undefined };
      await ghiKho(t, b, { ...d, sl: 1000n, giaTri: 1_000_000n });
      await ghiKho(t, b, { ...d, sl: 1000n, giaTri: 3_000_000n });
      expect(b.get(hang[0]!)).toEqual({ sl: 2000n, giaTri: 4_000_000n, giaVon: 2_000_000n });
    });
    expect((await kho(hang[0]!)).map((k) => [k.ton, k.gia_gd])).toEqual([[1, 0], [2, 0]]); // biome-ignore format: gọn
  });
});

describe('sổ nợ và sổ điểm', () => {
  it('cộng dồn, ghi số dư sau từng dòng; 0 đồng thì không ghi', async () => {
    await tx((t) => ghiNo(t, { doiTac: khach, loai: 'ban_hang', soTien: 500, ma: 'HD1', ghiChu: 'gc' }));
    await tx((t) => ghiNo(t, { doiTac: khach, loai: 'thu_no', soTien: -200 }));
    await tx((t) => ghiNo(t, { doiTac: khach, loai: 'thu_no', soTien: 0 }));
    expect(
      await m.db.q('select loai, chung_tu_id, phieu_id, ma, so_tien, du_cuoi, ghi_chu from so_no where doi_tac_id = $1 order by stt', [khach]),
    ).toEqual([
      { loai: 'ban_hang', chung_tu_id: null, phieu_id: null, ma: 'HD1', so_tien: 500, du_cuoi: 500, ghi_chu: 'gc' },
      { loai: 'thu_no', chung_tu_id: null, phieu_id: null, ma: '', so_tien: -200, du_cuoi: 300, ghi_chu: '' },
    ]);
    expect((await m.db.q('select no from doi_tac where id = $1', [khach]))[0]!.no).toBe(300);
  });
  it('gắn đúng chứng từ và phiếu', async () => {
    const [c, p] = await tx(async (t) => {
      const c = await phieu(t);
      const p = await ghiQuy(t, { chiNhanh: m.a, chieu: 'thu', soTien: 5, loai: 'thu_no', nguoiTao: nguoi });
      await ghiNo(t, { doiTac: khach, loai: 'thu_no', soTien: -5, chungTu: c.id, phieu: p.id });
      await ghiDiem(t, { khach, diem: 3, chungTu: c.id, ghiChu: 'x', dung: true });
      return [c, p];
    });
    expect((await m.db.q('select chung_tu_id, phieu_id from so_no where doi_tac_id = $1', [khach]))[0]).toEqual({
      chung_tu_id: c.id,
      phieu_id: p.id,
    });
    expect((await m.db.q('select chung_tu_id, diem, du_cuoi, ghi_chu, dung from so_diem where doi_tac_id = $1', [khach]))[0]).toEqual({ chung_tu_id: c.id, diem: 3, du_cuoi: 3, ghi_chu: 'x', dung: true }); // biome-ignore format: gọn
  });
  it('điểm: cộng dồn, 0 thì không ghi', async () => {
    await tx((t) => ghiDiem(t, { khach, diem: 10, ghiChu: 'a' }));
    await tx((t) => ghiDiem(t, { khach, diem: 0, ghiChu: 'b' }));
    await tx((t) => ghiDiem(t, { khach, diem: -4, ghiChu: 'c' }));
    expect(await m.db.q('select chung_tu_id, diem, du_cuoi, dung from so_diem where doi_tac_id = $1 order by stt', [khach])).toEqual([
      { chung_tu_id: null, diem: 10, du_cuoi: 10, dung: false },
      { chung_tu_id: null, diem: -4, du_cuoi: 6, dung: false },
    ]);
  });
  it('điểm của hóa đơn: phần nguyên theo mức, trừ hàng trả, hủy về 0, gọi lại không cộng thêm', async () => {
    const hd = await tx((t) => phieu(t, { loai: 'HD', tong: 2_550, diem_muc: 1000, doi_tac_id: khach }));
    const diem = async () => (await m.db.q('select diem from doi_tac where id = $1', [khach]))[0]!.diem;
    await tx((t) => tinhLaiDiem(t, hd.id, 'bán'));
    await tx((t) => tinhLaiDiem(t, hd.id, 'bán'));
    expect(await diem()).toBe(2);
    expect(await m.db.q('select chung_tu_id, ghi_chu from so_diem where doi_tac_id = $1', [khach])).toEqual([{ chung_tu_id: hd.id, ghi_chu: 'bán' }]);
    // Khách trả hàng 900 đồng, cửa hàng giữ 100 đồng phí: hóa đơn còn 1.550 đồng, tức 1 điểm.
    await tx((t) => phieu(t, { loai: 'TH', tong: 900, phu_phi: 100, goc_id: hd.id, doi_tac_id: khach }));
    await tx((t) => tinhLaiDiem(t, hd.id, 'trả'));
    expect(await diem()).toBe(1);
    await tx(async (t) => {
      await daoChungTu(t, hd, nguoi, true);
      await t.q(`update chung_tu set trang_thai = 'huy', huy_luc = now(), huy_ly_do = 'thử' where id = $1`, [hd.id]);
    });
    await tx((t) => tinhLaiDiem(t, hd.id, 'hủy'));
    expect(await diem()).toBe(0);
  });
  it('khách lẻ hoặc cửa hàng không tích điểm thì không ghi sổ điểm', async () => {
    const [le, khong] = await tx(async (t) => [
      await phieu(t, { loai: 'HD', tong: 5000, diem_muc: 1000 }),
      await phieu(t, { loai: 'HD', tong: 5000, doi_tac_id: khach }),
    ]);
    await tx((t) => tinhLaiDiem(t, le!.id, 'x'));
    await tx((t) => tinhLaiDiem(t, khong!.id, 'x'));
    await tx((t) => tinhLaiDiem(t, randomUUID(), 'x'));
    expect(await m.db.q('select 1 from so_diem where chung_tu_id = any($1::uuid[])', [[le!.id, khong!.id]])).toEqual([]);
  });
});

describe('sổ quỹ', () => {
  const nen = (): Parameters<typeof ghiQuy>[1] => ({ chiNhanh: m.a, chieu: 'thu', soTien: 700, loai: 'khac', nguoiTao: nguoi });
  it('mặc định: tiền mặt, tài khoản tiền mặt, phiếu PT; chi thì PC', async () => {
    const [t1, c1] = await tx(async (t) => [await ghiQuy(t, nen()), await ghiQuy(t, { ...nen(), chieu: 'chi' })]);
    expect(t1!.ma).toMatch(/^PT\d{6}$/);
    expect(c1!.ma).toMatch(/^PC\d{6}$/);
    const p = await quy(t1!.id);
    expect(p).toMatchObject({ ma: t1!.ma, chi_nhanh_id: m.a, chieu: 'thu', so_tien: 700, loai: 'khac', phuong_thuc: 'tien_mat', dien_giai: '', doi_tac_id: null, nguoi: '', chung_tu_id: null, dao_cua_id: null, hach_toan: false, da_huy: false, nguoi_tao_id: nguoi, nhan_vien_id: null, bang_luong_id: null }); // biome-ignore format: gọn
    expect((await m.db.q('select loai from tai_khoan_quy where id = $1', [p.tai_khoan_id]))[0]!.loai).toBe('tien_mat');
  });
  it('ghi đủ mọi ô khi có; phương thức chọn đúng loại tài khoản', async () => {
    const khoaLap = randomUUID();
    const p = await quy(
      (await tx((t) => ghiQuy(t, { ...nen(), khoaLap, dienGiai: 'dg', doiTac: khach, nguoi: 'Ba', hachToan: true, nhanVien: nguoi }))).id,
    );
    expect(p).toMatchObject({ khoa_lap: khoaLap, dien_giai: 'dg', doi_tac_id: khach, nguoi: 'Ba', hach_toan: true, nhan_vien_id: nguoi });
    for (const [pt, loai] of [
      ['chuyen_khoan', 'ngan_hang'],
      ['the', 'ngan_hang'],
      ['vi', 'vi'],
    ] as const) {
      // biome-ignore format: gọn
      const x = await quy((await tx((t) => ghiQuy(t, { ...nen(), phuongThuc: pt }))).id);
      expect([x.phuong_thuc, (await m.db.q('select loai from tai_khoan_quy where id = $1', [x.tai_khoan_id]))[0]!.loai]).toEqual([pt, loai]);
    }
  });
  it('chi quá số đang có: chỉ hỏi khi người gọi yêu cầu, tính đúng quỹ và chi nhánh đó', async () => {
    const tk = (
      await m.db.q<{ id: string }>(`insert into tai_khoan_quy (loai, ten) values ('ngan_hang', $1) returning id`, [`Âm ${randomUUID()}`])
    )[0]!.id;
    const o = (chieu: 'thu' | 'chi', soTien: number, choQuyAm?: boolean, chiNhanh = m.a) =>
      tx((t) => ghiQuy(t, { ...nen(), chiNhanh, chieu, soTien, phuongThuc: 'chuyen_khoan', taiKhoan: tk, choQuyAm }));
    await o('thu', 9_000, false, m.b); // tiền của chi nhánh khác không tính
    await o('thu', 1_000, false);
    await o('chi', 400, false);
    await expect(o('chi', 601, false)).rejects.toMatchObject({
      trangThai: 409,
      message: expect.stringMatching(/^Quỹ Âm .+ theo sổ chỉ còn 600 đ\. Chi 601 đ thì quỹ sẽ âm 1 đ$/),
      kem: { quy_am: 1 },
    });
    await o('chi', 600, false);
    await expect(o('chi', 1, false)).rejects.toMatchObject({ kem: { quy_am: 1 } });
    await o('chi', 5, true);
    await o('chi', 5);
    // Quỹ đang âm mà thu vào thì không hỏi.
    await o('thu', 1, false);
    expect(
      await m.db.q(
        `select sum(case chieu when 'thu' then so_tien else -so_tien end)::int as n from phieu_quy where tai_khoan_id = $1 and chi_nhanh_id = $2`,
        [tk, m.a],
      ),
    ).toEqual([{ n: -9 }]);
  });
  it('tài khoản chọn tay phải hợp phương thức; không còn tài khoản nào thì báo', async () => {
    const [nh] = await m.db.q<{ id: string }>(`insert into tai_khoan_quy (loai, ten) values ('ngan_hang', $1) returning id`, [`NH ${randomUUID()}`]);
    expect((await quy((await tx((t) => ghiQuy(t, { ...nen(), taiKhoan: nh!.id, phuongThuc: 'the' }))).id)).tai_khoan_id).toBe(nh!.id);
    await expect(tx((t) => ghiQuy(t, { ...nen(), taiKhoan: nh!.id }))).rejects.toThrow('Tài khoản quỹ không hợp với phương thức thanh toán');
    await expect(tx((t) => ghiQuy(t, { ...nen(), taiKhoan: randomUUID() }))).rejects.toThrow('không hợp');
    await expect(
      tx(async (t) => {
        await t.q(`update tai_khoan_quy set hoat_dong = false where loai = 'vi'`);
        await ghiQuy(t, { ...nen(), phuongThuc: 'vi' });
      }),
    ).rejects.toThrow('Chưa có tài khoản quỹ cho phương thức thanh toán này');
  });
  it('đảo phiếu: ngược chiều, chép đủ thông tin, phiếu gốc còn nguyên; đảo lần hai bị chặn', async () => {
    for (const chieu of ['thu', 'chi'] as const) {
      const goc = await quy(
        (await tx((t) => ghiQuy(t, { ...nen(), chieu, phuongThuc: 'the', doiTac: khach, nguoi: 'Tư', hachToan: true, nhanVien: nguoi }))).id,
      );
      const dao = await quy((await tx((t) => daoQuy(t, goc, nguoi))).id);
      expect(dao).toMatchObject({ chieu: chieu === 'thu' ? 'chi' : 'thu', so_tien: 700, loai: 'khac', phuong_thuc: 'the', tai_khoan_id: goc.tai_khoan_id, dien_giai: `Hủy ${goc.ma}`, doi_tac_id: khach, nguoi: 'Tư', chung_tu_id: null, dao_cua_id: goc.id, hach_toan: true, nhan_vien_id: nguoi, da_huy: false, chi_nhanh_id: m.a }); // biome-ignore format: gọn
      expect(await quy(goc.id)).toEqual({ ...goc, da_huy: true });
      await expect(tx((t) => daoQuy(t, goc, nguoi))).rejects.toThrow(`Phiếu ${goc.ma} đã hủy rồi`);
    }
  });
});

describe('đảo cả chứng từ', () => {
  it('kho hai chi nhánh, nợ, quỹ đều về như trước; dòng đảo mang đúng mã, đúng giá', async () => {
    await nhap(0, 10n, 1000n);
    const ct = await tx(async (t) => {
      const c = await phieu(t);
      for (const [cn, sl] of [
        [m.a, -4000n],
        [m.b, 4000n],
      ] as const) {
        // biome-ignore format: gọn
        await ghiKho(t, await khoaTon(t, cn, [hang[0]!]), { chiNhanh: cn, hang: hang[0]!, ten: 'Cam', loai: 'chuyen_di', chungTu: c.id, ma: c.ma, sl, giaTri: 4_000_000n, giaGd: 77, choAm: false }); // biome-ignore format: gọn
      }
      await ghiNo(t, { doiTac: khach, loai: 'ban_hang', soTien: 900, chungTu: c.id });
      await ghiNo(t, { doiTac: khach, loai: 'thu_no', soTien: -100, chungTu: c.id });
      for (const s of [50, 60]) await ghiQuy(t, { chiNhanh: m.a, chieu: 'thu', soTien: s, loai: 'ban_hang', chungTu: c.id, nguoiTao: nguoi });
      return c;
    });
    await tx((t) => daoChungTu(t, ct, nguoi, false));
    expect(await ton(hang[0]!)).toEqual({ sl: 10, gt: 1000, gv: 100 });
    expect((await ton(hang[0]!, m.b))!.sl).toBe(0);
    const dao = (await kho(hang[0]!)).filter((k) => k.loai === 'huy');
    expect(dao.map((k) => [k.sl, k.gt, k.gia_gd, k.ma_chung_tu, k.chung_tu_id] as const).sort((a, b) => a[0] - b[0])).toEqual([[-4, -400, 77, ct.ma, ct.id], [4, 400, 77, ct.ma, ct.id]]); // biome-ignore format: gọn
    expect((await m.db.q('select no from doi_tac where id = $1', [khach]))[0]!.no).toBe(0);
    expect((await m.db.q(`select so_tien, ma, chung_tu_id from so_no where doi_tac_id = $1 and loai = 'huy'`, [khach]))[0]).toEqual({
      so_tien: -800,
      ma: ct.ma,
      chung_tu_id: ct.id,
    });
    const q = await m.db.q(
      'select chieu, so_tien, da_huy, dao_cua_id is not null as dao from phieu_quy where chung_tu_id = $1 order by so_tien, dao_cua_id nulls first',
      [ct.id],
    );
    expect(q.map((x) => [x.chieu, x.so_tien, x.da_huy, x.dao])).toEqual([['thu', 50, true, false], ['chi', 50, false, true], ['thu', 60, true, false], ['chi', 60, false, true]]); // biome-ignore format: gọn
  });
  it('hàng nhập đã bán bớt: không cho đảo nếu cấm âm, cho đảo nếu cho âm', async () => {
    const ct = await tx(async (t) => {
      const c = await phieu(t);
      await ghiKho(t, await khoaTon(t, m.a, [hang[0]!]), {
        chiNhanh: m.a,
        hang: hang[0]!,
        ten: 'Cam',
        loai: 'nhap',
        chungTu: c.id,
        sl: 5000n,
        giaTri: 5_000_000n,
        choAm: false,
      });
      return c;
    });
    await nhap(0, -1n, 0n);
    await expect(tx((t) => daoChungTu(t, ct, nguoi, false))).rejects.toThrow('Không đủ hàng: Cam chỉ còn 4');
    await tx((t) => daoChungTu(t, ct, nguoi, true));
    expect((await ton(hang[0]!))!.sl).toBe(-1);
  });
});

it('tiền ứng còn lại: chỉ phiếu tạm ứng chưa hủy, trừ phần bảng lương đã trừ, cắt đúng cuối tháng', async () => {
  const [nv] = await m.db.q<{ id: string }>(`select id from nhan_vien where ma = 'thungan'`);
  const ung = (soTien: number, loai = 'tam_ung') =>
    tx((t) => ghiQuy(t, { chiNhanh: m.a, chieu: 'chi', soTien, loai, nhanVien: nv!.id, nguoiTao: nguoi }));
  await ung(300);
  await ung(99, 'khac');
  // Đọc phiếu trước khi mở giao dịch: cơ sở dữ liệu nhúng chỉ có một đường nối, đọc ở trong thì đợi nhau mãi.
  const h = await quy((await ung(200)).id);
  await tx((t) => daoQuy(t, h, nguoi));
  expect(await tx((t) => conUng(t, nv!.id, m.a))).toBe(300);
  expect(await tx((t) => conUng(t, nv!.id, m.b))).toBe(0);
  expect(await tx((t) => conUng(t, nv!.id, m.a, '2020-01-01'))).toBe(0);
  expect(await tx((t) => conUng(t, nv!.id, m.a, '2099-01-01'))).toBe(300);
});
