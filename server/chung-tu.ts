// Nghiệp vụ của mọi loại chứng từ. Mỗi hàm là một giao dịch trọn vẹn.
// Thứ tự khóa bắt buộc: chứng từ gốc -> đối tác -> số phiếu -> tồn kho -> số phiếu quỹ. Đổi thứ tự là các máy khóa chéo nhau.
import { z } from 'zod';
import { chiaTron, docThapPhan, ghiThapPhan, nghin, phanBo, tinhHoaDon, tinhThanhToan } from '../shared/tinh.ts';
import type { Tx } from './db.ts';
import { Loi, sai, vuong } from './loi.ts';
import { can, co, docThietLap, nhatKy, tien, type NguCanh } from './ngu-canh.ts';
import { daoChungTu, ghiKho, ghiNo, ghiQuy, khoaTon, layMa, type BangTon } from './so-cai.ts';

const TIEN_MAX = 1_000_000_000_000;
export const zTien = z.number().int().min(0).max(TIEN_MAX);
const zSl = z.coerce.number().positive().max(1_000_000).refine((x) => Math.abs(x * 1000 - Math.round(x * 1000)) < 1e-6, 'tối đa 3 số lẻ');
const zId = z.uuid();
const zChu = z.string().trim().max(500).default('');
const zDong = z.object({ don_vi_id: zId, so_luong: zSl, don_gia: zTien.default(0), giam_gia: zTien.default(0), ghi_chu: zChu });
const zTra = z.object({ phuong_thuc: z.enum(['tien_mat', 'chuyen_khoan', 'the', 'vi']), tai_khoan_id: zId.nullish(), so_tien: zTien });
const nhieuDong = <T extends z.ZodType>(d: T) => z.array(d).min(1, 'Chưa có hàng nào').max(1000);

export const zBan = z.object({
  khoa_lap: zId, khach_id: zId.nullish(), nguoi_ban_id: zId.nullish(), bang_gia_id: zId.nullish(), dong: nhieuDong(zDong),
  giam_gia: zTien.default(0), thu_khac: zTien.default(0), thanh_toan: z.array(zTra).max(10).default([]), ghi_chu: zChu, thay_cho_id: zId.nullish(),
});
export const zTraHang = z.object({
  khoa_lap: zId, hoa_don_id: zId.nullish(), khach_id: zId.nullish(), phi_tra: zTien.default(0), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'),
  tai_khoan_id: zId.nullish(), ghi_chu: zChu,
  dong: nhieuDong(z.object({ dong_goc_id: zId.nullish(), don_vi_id: zId.nullish(), so_luong: zSl, don_gia: zTien.default(0) })),
});
export const zNhap = z.object({
  khoa_lap: zId, id: zId.nullish(), hoan_thanh: z.boolean(), ncc_id: zId.nullish(), dong: nhieuDong(zDong), giam_gia: zTien.default(0),
  chi_phi: zTien.default(0), da_tra: zTien.default(0), phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(),
  so_ngoai: zChu, ghi_chu: zChu,
});
export const zTraNhap = z.object({
  khoa_lap: zId, phieu_nhap_id: zId, dong: nhieuDong(z.object({ dong_goc_id: zId, so_luong: zSl })),
  phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'), tai_khoan_id: zId.nullish(), ghi_chu: zChu,
});
const zPhieuKho = z.object({ khoa_lap: zId, id: zId.nullish(), hoan_thanh: z.boolean(), ghi_chu: zChu });
export const zKiem = zPhieuKho.extend({
  dong: nhieuDong(z.object({ don_vi_id: zId, so_luong: z.coerce.number().min(0).max(1_000_000), ton_luc_dem: z.coerce.number<number>(), ghi_chu: zChu })),
});
export const zXuat = zPhieuKho.extend({ ly_do: z.string().trim().min(1, 'Phải ghi lý do xuất').max(500), dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true })) });
export const zChuyen = zPhieuKho.extend({ chi_nhanh_den_id: zId, dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true })) });

type Dv = { id: string; ten: string; quy_doi: string; gia_ban: number; hang_hoa_id: string; ten_hang: string; loai: string; hoat_dong: boolean };
export type KetQuaLap = { id: string; ma: string; da_co?: true };

async function layDonVi(t: Tx, ids: string[]): Promise<Map<string, Dv>> {
  const r = await t.q<Dv>(
    `select d.id, d.ten, d.quy_doi, d.gia_ban, d.hang_hoa_id, h.ten as ten_hang, h.loai, (h.hoat_dong and d.hoat_dong) as hoat_dong
       from don_vi_tinh d join hang_hoa h on h.id = d.hang_hoa_id where d.id = any($1::uuid[])`, [[...new Set(ids)]]);
  const m = new Map(r.map((x) => [x.id, x]));
  if (ids.some((i) => !m.has(i))) throw sai('Có hàng không còn trong danh mục');
  return m;
}

/** SL theo đơn vị cơ bản, phần nghìn. */
const coBan = (sl: number | string, quyDoi: string) => chiaTron(nghin(sl) * docThapPhan(quyDoi, 3), 1000n);

/** R16: cùng khóa lập thì trả lại chứng từ đã ghi, không ghi lần hai. */
async function daGhi(t: Tx, c: NguCanh, khoa: string): Promise<KetQuaLap | undefined> {
  await t.q('select pg_advisory_xact_lock(hashtextextended($1, 0))', [khoa]);
  const [r] = await t.q('select id, ma, nguoi_tao_id from chung_tu where khoa_lap = $1', [khoa]);
  if (!r) return undefined;
  if (r.nguoi_tao_id !== c.nd.id) throw vuong('Khóa lập phiếu đã được dùng');
  return { id: r.id, ma: r.ma, da_co: true };
}

async function chen(t: Tx, bang: 'chung_tu' | 'chung_tu_dong', o: Record<string, unknown>): Promise<string> {
  const k = Object.keys(o);
  const [r] = await t.q<{ id: string }>(
    `insert into ${bang} (${k.join(',')}) values (${k.map((_, i) => `$${i + 1}`).join(',')}) returning id`, k.map((x) => o[x] ?? null));
  return r!.id;
}

async function kiemDoiTac(t: Tx, c: NguCanh, id: string | null | undefined, loai: 'khach' | 'ncc') {
  if (!id) return null;
  const [r] = await t.q('select * from doi_tac where id = $1 for update', [id]);
  if (!r || r.loai !== loai || r.chi_nhanh_id !== c.cn) throw sai(loai === 'khach' ? 'Khách không thuộc chi nhánh này' : 'Nhà cung cấp không thuộc chi nhánh này');
  return r;
}

async function khoaNhieuDoiTac(t: Tx, ids: (string | null | undefined)[]) {
  await t.q('select 1 from doi_tac where id = any($1::uuid[]) order by id for update', [ids.filter(Boolean)]);
}

async function khoaChungTu(t: Tx, c: NguCanh, id: string, loai?: string) {
  const [r] = await t.q('select * from chung_tu where id = $1 for update', [id]);
  if (!r || (loai && r.loai !== loai) || r.chi_nhanh_id !== c.cn) throw new Loi(404, 'Không thấy chứng từ ở chi nhánh này');
  return r;
}

/** Dòng hàng dịch vụ không đi qua kho. */
async function xuatHang(t: Tx, bang: BangTon, dv: Dv, o: { chiNhanh: string; loai: string; id: string; ma: string; sl: bigint; giaTri?: bigint; giaGd?: number; choAm: boolean }) {
  if (dv.loai === 'dich_vu' || o.sl === 0n) return 0n;
  return ghiKho(t, bang, { chiNhanh: o.chiNhanh, hang: dv.hang_hoa_id, ten: dv.ten_hang, loai: o.loai, chungTu: o.id, ma: o.ma, sl: o.sl, giaTri: o.giaTri, giaGd: o.giaGd, choAm: o.choAm });
}
const hangKho = (dv: Iterable<Dv>) => [...dv].filter((d) => d.loai !== 'dich_vu').map((d) => d.hang_hoa_id);

// ---------------------------------------------------------------- bán hàng

export function banHang(c: NguCanh, b: z.infer<typeof zBan>): Promise<KetQuaLap> {
  can(c, 'ban.tao');
  return c.db.tx(async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const tl = await docThietLap(t);

    const goc = b.thay_cho_id ? await khoaChungTu(t, c, b.thay_cho_id, 'HD') : null;
    await khoaNhieuDoiTac(t, [goc?.doi_tac_id, b.khach_id]);
    const khach = await kiemDoiTac(t, c, b.khach_id, 'khach');
    const dv = await layDonVi(t, b.dong.map((d) => d.don_vi_id));
    let ma: string;
    if (goc) {
      const cu2 = await t.q(`select d.hang_hoa_id from chung_tu_dong d join hang_hoa h on h.id = d.hang_hoa_id and h.loai = 'hang' where d.chung_tu_id = $1`, [goc.id]);
      await khoaTon(t, c.cn, [...hangKho(dv.values()), ...cu2.map((d) => d.hang_hoa_id as string)]);
      await huyTrong(t, c, goc, tl.cho_ban_am);
      const [n] = await t.q<{ n: number }>(`select count(*)::int as n from chung_tu where loai = 'HD' and split_part(ma, '.', 1) = split_part($1, '.', 1)`, [goc.ma]);
      ma = `${goc.ma.split('.')[0]}.${String(n!.n).padStart(2, '0')}`;
    } else ma = await layMa(t, 'HD');

    const gia = new Map<string, number>();
    if (b.bang_gia_id) {
      for (const g of await t.q(`select g.don_vi_id, g.gia from bang_gia_dong g join bang_gia b on b.id = g.bang_gia_id and b.hoat_dong
                                  where g.bang_gia_id = $1 and g.don_vi_id = any($2::uuid[])`, [b.bang_gia_id, [...dv.keys()]])) gia.set(g.don_vi_id, g.gia);
    }
    let kq;
    let tt;
    try {
      kq = tinhHoaDon(b.dong.map((d) => ({ soLuong: d.so_luong, donGia: d.don_gia, giamGia: d.giam_gia })), b.giam_gia, b.thu_khac);
      tt = tinhThanhToan(kq.tong, b.thanh_toan.map((x) => ({ phuongThuc: x.phuong_thuc, soTien: x.so_tien, tk: x.tai_khoan_id })));
    } catch (e) {
      throw sai((e as Error).message);
    }
    for (const d of b.dong) if (!dv.get(d.don_vi_id)!.hoat_dong) throw vuong(`${dv.get(d.don_vi_id)!.ten_hang} đã ngừng bán`);
    const doiGia = b.dong.some((d) => d.giam_gia > 0 || d.don_gia !== (gia.get(d.don_vi_id) ?? dv.get(d.don_vi_id)!.gia_ban));
    if (doiGia || b.giam_gia > 0) can(c, 'ban.giam_gia', 'Bạn không có quyền giảm giá hoặc sửa giá bán');
    const conNo = kq.tong - tt.daTra;
    if (conNo > 0 && !khach) throw vuong('Khách lẻ phải trả đủ tiền. Muốn ghi nợ thì chọn khách hàng');
    if (conNo > 0) can(c, 'ban.no', 'Bạn không có quyền cho khách nợ');

    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap, loai: 'HD', ma, trang_thai: 'hoan_thanh', chi_nhanh_id: c.cn, doi_tac_id: khach?.id, thay_cho_id: b.thay_cho_id,
      bang_gia_id: b.bang_gia_id, nguoi_tao_id: c.nd.id, nguoi_ban_id: b.nguoi_ban_id ?? c.nd.id, tien_hang: kq.tienHang, giam_gia: b.giam_gia,
      phu_phi: b.thu_khac, tong: kq.tong, da_tra: tt.daTra, khach_dua: tt.khachDua, ghi_chu: b.ghi_chu,
    });
    const bang = await khoaTon(t, c.cn, hangKho(dv.values()));
    for (const [i, d] of b.dong.entries()) {
      const u = dv.get(d.don_vi_id)!;
      const von = await xuatHang(t, bang, u, { chiNhanh: c.cn, loai: 'ban', id, ma, sl: -coBan(d.so_luong, u.quy_doi), giaGd: d.don_gia, choAm: tl.cho_ban_am });
      await chen(t, 'chung_tu_dong', {
        chung_tu_id: id, thu_tu: i, hang_hoa_id: u.hang_hoa_id, don_vi_id: u.id, ten_don_vi: u.ten, quy_doi: u.quy_doi, so_luong: d.so_luong,
        don_gia: d.don_gia, giam_gia: d.giam_gia, thanh_tien: kq.dong[i]!.thanhTien, giam_phan_bo: kq.dong[i]!.giamPhanBo,
        gia_tri_von: ghiThapPhan(von, 4), ghi_chu: d.ghi_chu,
      });
    }
    if (khach) await ghiNo(t, { doiTac: khach.id, loai: 'ban_hang', soTien: conNo, chungTu: id, ma });
    for (const x of tt.thuc) {
      await ghiQuy(t, { chiNhanh: c.cn, chieu: 'thu', soTien: x.soTien, loai: 'ban_hang', phuongThuc: x.phuongThuc, taiKhoan: x.tk, doiTac: khach?.id, nguoi: khach?.ten ?? 'Khách lẻ', chungTu: id, dienGiai: `Bán hàng ${ma}`, nguoiTao: c.nd.id });
    }
    await nhatKy(t, c, 'ban_hang', `${b.thay_cho_id ? 'Sửa hóa đơn thành' : 'Bán hóa đơn'} ${ma}, ${tien(kq.tong)}${khach ? `, khách ${khach.ten}` : ''}${conNo ? `, còn nợ ${tien(conNo)}` : ''}`, id);
    return { id, ma };
  });
}

// ---------------------------------------------------------------- khách trả hàng

export function traHang(c: NguCanh, b: z.infer<typeof zTraHang>): Promise<KetQuaLap> {
  can(c, b.hoa_don_id ? 'tra_hang.tao' : 'tra_hang.nhanh');
  return c.db.tx(async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const hd = b.hoa_don_id ? await khoaChungTu(t, c, b.hoa_don_id, 'HD') : null;
    if (hd && hd.trang_thai !== 'hoan_thanh') throw vuong('Hóa đơn đã hủy, không trả hàng được');
    const khach = await kiemDoiTac(t, c, hd ? hd.doi_tac_id : b.khach_id, 'khach');
    const ma = await layMa(t, 'TH');

    const goc = new Map((hd ? await t.q('select * from chung_tu_dong where chung_tu_id = $1', [hd.id]) : []).map((d) => [d.id as string, d]));
    if (hd && new Set(b.dong.map((d) => d.dong_goc_id)).size !== b.dong.length) throw sai('Một dòng hóa đơn bị nhập hai lần');
    const dvId = b.dong.map((d) => {
      if (!hd) return d.don_vi_id ?? '';
      const g = goc.get(d.dong_goc_id ?? '');
      if (!g) throw sai('Hàng trả không có trong hóa đơn');
      return g.don_vi_id as string;
    });
    if (dvId.some((x) => !x)) throw sai('Thiếu hàng trả');
    const dv = await layDonVi(t, dvId);

    const dong = b.dong.map((d, i) => {
      const u = dv.get(dvId[i]!)!;
      const g = hd ? goc.get(d.dong_goc_id!)! : null;
      if (!g) {
        const { tienHang } = tinhHoaDon([{ soLuong: d.so_luong, donGia: d.don_gia }]);
        return { u, g, sl: d.so_luong, gia: d.don_gia, tien: tienHang, von: undefined as bigint | undefined };
      }
      const con = docThapPhan(g.so_luong, 3) - docThapPhan(g.so_da_tra, 3);
      const sl = nghin(d.so_luong);
      if (sl > con) throw vuong(`${u.ten_hang} chỉ còn được trả ${Number(con) / 1000}`);
      const thu = g.thanh_tien - g.giam_phan_bo;
      const mua = docThapPhan(g.so_luong, 3);
      // Lần trả cuối lấy phần tiền còn lại, để tổng tiền hoàn đúng bằng tiền đã mua.
      const tienTra = sl === con ? thu - g.tien_da_tra : Math.min(Number(chiaTron(BigInt(thu) * sl, mua)), thu - g.tien_da_tra);
      return { u, g, sl: d.so_luong, gia: Number(chiaTron(BigInt(thu) * 1000n, mua)), tien: tienTra, von: chiaTron(docThapPhan(g.gia_tri_von, 4) * sl, mua) };
    });
    const tienHang = dong.reduce((a, d) => a + d.tien, 0);
    if (b.phi_tra > tienHang) throw sai('Phí trả hàng lớn hơn tiền hàng trả');
    const tong = tienHang - b.phi_tra;
    const truNo = khach ? Math.min(Math.max(khach.no, 0), tong) : 0;
    const chi = tong - truNo;

    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap, loai: 'TH', ma, trang_thai: 'hoan_thanh', chi_nhanh_id: c.cn, doi_tac_id: khach?.id, goc_id: hd?.id, nguoi_tao_id: c.nd.id,
      nguoi_ban_id: hd?.nguoi_ban_id ?? c.nd.id, tien_hang: tienHang, phu_phi: b.phi_tra, tong, da_tra: chi, tru_no: truNo, ghi_chu: b.ghi_chu,
    });
    const bang = await khoaTon(t, c.cn, hangKho(dv.values()));
    for (const [i, d] of dong.entries()) {
      const von = await xuatHang(t, bang, d.u, { chiNhanh: c.cn, loai: 'tra_hang', id, ma, sl: coBan(d.sl, d.g?.quy_doi ?? d.u.quy_doi), giaTri: d.von, giaGd: d.gia, choAm: true });
      await chen(t, 'chung_tu_dong', {
        chung_tu_id: id, thu_tu: i, hang_hoa_id: d.u.hang_hoa_id, don_vi_id: d.u.id, ten_don_vi: d.g?.ten_don_vi ?? d.u.ten, quy_doi: d.g?.quy_doi ?? d.u.quy_doi,
        so_luong: d.sl, don_gia: d.gia, thanh_tien: d.tien, gia_tri_von: ghiThapPhan(von, 4), dong_goc_id: d.g?.id,
      });
      if (d.g) await t.q('update chung_tu_dong set so_da_tra = so_da_tra + $2, tien_da_tra = tien_da_tra + $3 where id = $1', [d.g.id, d.sl, d.tien]);
    }
    if (khach && truNo) await ghiNo(t, { doiTac: khach.id, loai: 'tra_hang', soTien: -truNo, chungTu: id, ma });
    if (chi) await ghiQuy(t, { chiNhanh: c.cn, chieu: 'chi', soTien: chi, loai: 'tra_hang', phuongThuc: b.phuong_thuc, taiKhoan: b.tai_khoan_id, doiTac: khach?.id, nguoi: khach?.ten ?? 'Khách lẻ', chungTu: id, dienGiai: `Trả hàng ${ma}`, nguoiTao: c.nd.id });
    await nhatKy(t, c, 'tra_hang', `Nhận trả hàng ${ma}${hd ? ` của hóa đơn ${hd.ma}` : ' (không hóa đơn)'}, ${tien(tong)}`, id);
    return { id, ma };
  });
}

// ---------------------------------------------------------------- phiếu có lưu tạm

/** Lấy lại phiếu tạm để ghi đè, hoặc cấp mã mới. */
async function moPhieu(t: Tx, c: NguCanh, loai: string, b: { id?: string | null }): Promise<{ ma: string; cu?: Record<string, any> }> {
  if (!b.id) return { ma: await layMa(t, loai) };
  const r = await khoaChungTu(t, c, b.id, loai);
  if (r.trang_thai !== 'tam') throw vuong(`Phiếu ${r.ma} không còn là phiếu tạm`);
  await t.q('delete from chung_tu where id = $1', [r.id]);
  return { ma: r.ma, cu: r };
}

export function nhapHang(c: NguCanh, b: z.infer<typeof zNhap>): Promise<KetQuaLap> {
  can(c, 'nhap.tao');
  return c.db.tx(async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    if (b.id) await khoaChungTu(t, c, b.id, 'PN');
    const ncc = await kiemDoiTac(t, c, b.ncc_id, 'ncc');
    const { ma } = await moPhieu(t, c, 'PN', b);
    const dv = await layDonVi(t, b.dong.map((d) => d.don_vi_id));
    if ([...dv.values()].some((d) => d.loai === 'dich_vu')) throw sai('Dịch vụ không nhập kho');
    let kq;
    try {
      kq = tinhHoaDon(b.dong.map((d) => ({ soLuong: d.so_luong, donGia: d.don_gia, giamGia: d.giam_gia })), b.giam_gia, b.chi_phi);
    } catch (e) {
      throw sai((e as Error).message);
    }
    if (b.da_tra > kq.tong) throw sai('Tiền trả nhà cung cấp lớn hơn số cần trả');
    if (b.hoan_thanh && !ncc && b.da_tra < kq.tong) throw vuong('Còn nợ tiền hàng thì phải chọn nhà cung cấp');
    const trong = kq.dong.map((d) => d.thanhTien);
    // Phiếu toàn hàng tặng: chia chi phí theo số lượng.
    const phi = phanBo(b.chi_phi, kq.tienHang ? trong : b.dong.map((d) => Number(nghin(d.so_luong))));

    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap, loai: 'PN', ma, trang_thai: b.hoan_thanh ? 'hoan_thanh' : 'tam', chi_nhanh_id: c.cn, doi_tac_id: ncc?.id, nguoi_tao_id: c.nd.id,
      tien_hang: kq.tienHang, giam_gia: b.giam_gia, phu_phi: b.chi_phi, tong: kq.tong, da_tra: b.da_tra, so_ngoai: b.so_ngoai, ghi_chu: b.ghi_chu,
    });
    const bang = b.hoan_thanh ? await khoaTon(t, c.cn, hangKho(dv.values())) : new Map();
    for (const [i, d] of b.dong.entries()) {
      const u = dv.get(d.don_vi_id)!;
      const giaTri = BigInt(kq.dong[i]!.thanhTien - kq.dong[i]!.giamPhanBo + phi[i]!) * 10000n;
      if (b.hoan_thanh) await xuatHang(t, bang, u, { chiNhanh: c.cn, loai: 'nhap', id, ma, sl: coBan(d.so_luong, u.quy_doi), giaTri, giaGd: d.don_gia, choAm: true });
      await chen(t, 'chung_tu_dong', {
        chung_tu_id: id, thu_tu: i, hang_hoa_id: u.hang_hoa_id, don_vi_id: u.id, ten_don_vi: u.ten, quy_doi: u.quy_doi, so_luong: d.so_luong, don_gia: d.don_gia,
        giam_gia: d.giam_gia, thanh_tien: kq.dong[i]!.thanhTien, giam_phan_bo: kq.dong[i]!.giamPhanBo, phi_phan_bo: phi[i], gia_tri_von: ghiThapPhan(giaTri, 4), ghi_chu: d.ghi_chu,
      });
    }
    if (b.hoan_thanh) {
      if (ncc) await ghiNo(t, { doiTac: ncc.id, loai: 'nhap_hang', soTien: kq.tong - b.da_tra, chungTu: id, ma });
      if (b.da_tra) await ghiQuy(t, { chiNhanh: c.cn, chieu: 'chi', soTien: b.da_tra, loai: 'nhap_hang', phuongThuc: b.phuong_thuc, taiKhoan: b.tai_khoan_id, doiTac: ncc?.id, nguoi: ncc?.ten ?? '', chungTu: id, dienGiai: `Nhập hàng ${ma}`, nguoiTao: c.nd.id });
    }
    await nhatKy(t, c, 'nhap_hang', `${b.hoan_thanh ? 'Nhập hàng' : 'Lưu tạm phiếu nhập'} ${ma}, ${tien(kq.tong)}${ncc ? `, từ ${ncc.ten}` : ''}`, id);
    return { id, ma };
  });
}

export function traNhap(c: NguCanh, b: z.infer<typeof zTraNhap>): Promise<KetQuaLap> {
  can(c, 'nhap.tao');
  return c.db.tx(async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const pn = await khoaChungTu(t, c, b.phieu_nhap_id, 'PN');
    if (pn.trang_thai !== 'hoan_thanh') throw vuong('Chỉ trả hàng của phiếu nhập đã hoàn thành');
    const ncc = await kiemDoiTac(t, c, pn.doi_tac_id, 'ncc');
    const tl = await docThietLap(t);
    const ma = await layMa(t, 'TN');
    const goc = new Map((await t.q('select * from chung_tu_dong where chung_tu_id = $1', [pn.id])).map((d) => [d.id as string, d]));
    if (new Set(b.dong.map((d) => d.dong_goc_id)).size !== b.dong.length) throw sai('Một dòng phiếu nhập bị nhập hai lần');
    if (b.dong.some((d) => !goc.has(d.dong_goc_id))) throw sai('Hàng trả không có trong phiếu nhập');
    const dv = await layDonVi(t, b.dong.map((d) => goc.get(d.dong_goc_id)!.don_vi_id));
    const dong = b.dong.map((d) => {
      const g = goc.get(d.dong_goc_id)!;
      const con = docThapPhan(g.so_luong, 3) - docThapPhan(g.so_da_tra, 3);
      const sl = nghin(d.so_luong);
      if (sl > con) throw vuong(`${dv.get(g.don_vi_id)!.ten_hang} chỉ còn được trả ${Number(con) / 1000}`);
      const mua = docThapPhan(g.so_luong, 3);
      const tra = g.thanh_tien - g.giam_phan_bo;
      return { g, sl: d.so_luong, gia: Number(chiaTron(BigInt(tra) * 1000n, mua)), tien: sl === con ? tra - g.tien_da_tra : Math.min(Number(chiaTron(BigInt(tra) * sl, mua)), tra - g.tien_da_tra) };
    });
    const tong = dong.reduce((a, d) => a + d.tien, 0);
    const truNo = ncc ? Math.min(Math.max(ncc.no, 0), tong) : 0;
    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap, loai: 'TN', ma, trang_thai: 'hoan_thanh', chi_nhanh_id: c.cn, doi_tac_id: ncc?.id, goc_id: pn.id, nguoi_tao_id: c.nd.id,
      tien_hang: tong, tong, da_tra: tong - truNo, tru_no: truNo, ghi_chu: b.ghi_chu,
    });
    const bang = await khoaTon(t, c.cn, hangKho(dv.values()));
    for (const [i, d] of dong.entries()) {
      const u = dv.get(d.g.don_vi_id)!;
      const von = await xuatHang(t, bang, u, { chiNhanh: c.cn, loai: 'tra_nhap', id, ma, sl: -coBan(d.sl, d.g.quy_doi), giaGd: d.gia, choAm: tl.cho_ban_am });
      await chen(t, 'chung_tu_dong', {
        chung_tu_id: id, thu_tu: i, hang_hoa_id: u.hang_hoa_id, don_vi_id: u.id, ten_don_vi: d.g.ten_don_vi, quy_doi: d.g.quy_doi, so_luong: d.sl, don_gia: d.gia,
        thanh_tien: d.tien, gia_tri_von: ghiThapPhan(von, 4), dong_goc_id: d.g.id,
      });
      await t.q('update chung_tu_dong set so_da_tra = so_da_tra + $2, tien_da_tra = tien_da_tra + $3 where id = $1', [d.g.id, d.sl, d.tien]);
    }
    if (ncc && truNo) await ghiNo(t, { doiTac: ncc.id, loai: 'tra_nhap', soTien: -truNo, chungTu: id, ma });
    if (tong > truNo) await ghiQuy(t, { chiNhanh: c.cn, chieu: 'thu', soTien: tong - truNo, loai: 'tra_nhap', phuongThuc: b.phuong_thuc, taiKhoan: b.tai_khoan_id, doiTac: ncc?.id, nguoi: ncc?.ten ?? '', chungTu: id, dienGiai: `Trả hàng nhập ${ma}`, nguoiTao: c.nd.id });
    await nhatKy(t, c, 'tra_nhap', `Trả hàng nhập ${ma} của phiếu ${pn.ma}, ${tien(tong)}`, id);
    return { id, ma };
  });
}

type PhieuKho = { loai: 'KK' | 'XH' | 'CH'; b: z.infer<typeof zKiem> | z.infer<typeof zXuat> | z.infer<typeof zChuyen> };
const TEN: Record<string, string> = { KK: 'Kiểm kho', XH: 'Xuất hủy', CH: 'Chuyển hàng' };

export function phieuKho(c: NguCanh, { loai, b }: PhieuKho): Promise<KetQuaLap> {
  can(c, loai === 'KK' ? 'kho.kiem' : loai === 'XH' ? 'kho.xuat_huy' : 'kho.chuyen');
  return c.db.tx(async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const { ma } = await moPhieu(t, c, loai, b);
    const dv = await layDonVi(t, b.dong.map((d) => d.don_vi_id));
    if ([...dv.values()].some((d) => d.loai === 'dich_vu')) throw sai('Dịch vụ không có tồn kho');
    if (loai === 'KK' && new Set([...b.dong].map((d) => dv.get(d.don_vi_id)!.hang_hoa_id)).size !== b.dong.length) throw sai('Một hàng chỉ kiểm một dòng');
    const den = 'chi_nhanh_den_id' in b ? b.chi_nhanh_den_id : null;
    if (den === c.cn) throw sai('Chi nhánh nhận phải khác chi nhánh gửi');
    if (den && !(await t.q('select 1 from chi_nhanh where id = $1 and hoat_dong', [den])).length) throw sai('Chi nhánh nhận không hoạt động');
    const tl = await docThietLap(t);
    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap, loai, ma, trang_thai: !b.hoan_thanh ? 'tam' : loai === 'CH' ? 'dang_chuyen' : 'hoan_thanh', chi_nhanh_id: c.cn, chi_nhanh_den_id: den,
      nguoi_tao_id: c.nd.id, ly_do: 'ly_do' in b ? b.ly_do : '', ghi_chu: b.ghi_chu,
    });
    const bang = b.hoan_thanh ? await khoaTon(t, c.cn, hangKho(dv.values())) : new Map();
    let tong = 0n;
    for (const [i, d] of b.dong.entries()) {
      const u = dv.get(d.don_vi_id)!;
      const dem = 'ton_luc_dem' in d ? nghin(d.ton_luc_dem as number) : null;
      const sl = dem === null ? -coBan(d.so_luong, u.quy_doi) : coBan(d.so_luong, u.quy_doi) - dem;
      let von = 0n;
      if (b.hoan_thanh) {
        von = await xuatHang(t, bang, u, { chiNhanh: c.cn, loai: loai === 'KK' ? 'kiem_kho' : loai === 'XH' ? 'xuat_huy' : 'chuyen_di', id, ma, sl, choAm: loai === 'KK' || tl.cho_ban_am });
        if (loai === 'KK' && sl < 0n) von = -von;
        tong += von;
      }
      await chen(t, 'chung_tu_dong', {
        chung_tu_id: id, thu_tu: i, hang_hoa_id: u.hang_hoa_id, don_vi_id: u.id, ten_don_vi: u.ten, quy_doi: u.quy_doi, so_luong: d.so_luong,
        gia_tri_von: ghiThapPhan(von, 4), ton_luc_dem: dem === null ? null : ghiThapPhan(dem, 3), ghi_chu: d.ghi_chu,
      });
    }
    const giaTri = Number(chiaTron(tong, 10000n));
    await t.q('update chung_tu set tong = $2, tien_hang = $2 where id = $1', [id, giaTri]);
    await nhatKy(t, c, loai, `${b.hoan_thanh ? '' : 'Lưu tạm '}${TEN[loai]} ${ma}, ${b.dong.length} mặt hàng${b.hoan_thanh ? `, giá trị ${tien(giaTri)}` : ''}`, id);
    return { id, ma };
  });
}

/** R13: chi nhánh nhận xác nhận, nhận đúng số lượng và giá trị đã gửi. */
export function nhanHang(c: NguCanh, id: string): Promise<KetQuaLap> {
  can(c, 'kho.chuyen');
  return c.db.tx(async (t) => {
    const [ct] = await t.q('select * from chung_tu where id = $1 for update', [id]);
    if (!ct || ct.loai !== 'CH' || ct.chi_nhanh_den_id !== c.cn) throw new Loi(404, 'Không thấy phiếu chuyển tới chi nhánh này');
    if (ct.trang_thai === 'da_nhan') return { id, ma: ct.ma, da_co: true as const };
    if (ct.trang_thai !== 'dang_chuyen') throw vuong('Phiếu này không ở trạng thái đang chuyển');
    const dong = await t.q('select d.*, h.ten from chung_tu_dong d join hang_hoa h on h.id = d.hang_hoa_id where chung_tu_id = $1 order by thu_tu', [id]);
    const bang = await khoaTon(t, c.cn, dong.map((d) => d.hang_hoa_id));
    for (const d of dong) {
      await ghiKho(t, bang, { chiNhanh: c.cn, hang: d.hang_hoa_id, ten: d.ten, loai: 'chuyen_den', chungTu: id, ma: ct.ma, sl: coBan(d.so_luong, d.quy_doi), giaTri: docThapPhan(d.gia_tri_von, 4), choAm: true });
    }
    await t.q(`update chung_tu set trang_thai = 'da_nhan', nhan_luc = now(), nhan_boi_id = $2 where id = $1`, [id, c.nd.id]);
    await nhatKy(t, c, 'nhan_hang', `Nhận hàng chuyển ${ct.ma}, ${dong.length} mặt hàng`, id);
    return { id, ma: ct.ma };
  });
}

// ---------------------------------------------------------------- hủy

async function huyTrong(t: Tx, c: NguCanh, ct: Record<string, any>, choAm: boolean) {
  if (ct.trang_thai === 'huy') throw vuong(`${ct.ma} đã hủy rồi`);
  if (ct.trang_thai === 'tam') {
    if (ct.nguoi_tao_id !== c.nd.id) can(c, 'chung_tu.huy');
  } else {
    can(c, 'chung_tu.huy', 'Bạn không có quyền hủy hoặc sửa chứng từ đã hoàn thành');
    if (ct.trang_thai === 'da_nhan') throw vuong('Hàng đã nhận, không hủy phiếu chuyển được. Hãy lập phiếu chuyển ngược lại');
    const [con] = await t.q(`select ma from chung_tu where goc_id = $1 and trang_thai <> 'huy' limit 1`, [ct.id]);
    if (con) throw vuong(`${ct.ma} đã có phiếu trả ${con.ma}. Hủy phiếu trả trước`);
    await khoaNhieuDoiTac(t, [ct.doi_tac_id]);
    await daoChungTu(t, ct, c.nd.id, choAm);
    if (ct.loai === 'TH' || ct.loai === 'TN') {
      await t.q(`update chung_tu_dong g set so_da_tra = g.so_da_tra - d.so_luong, tien_da_tra = g.tien_da_tra - d.thanh_tien
                   from chung_tu_dong d where d.chung_tu_id = $1 and g.id = d.dong_goc_id`, [ct.id]);
    }
  }
  await t.q(`update chung_tu set trang_thai = 'huy', huy_luc = now(), huy_boi_id = $2 where id = $1`, [ct.id, c.nd.id]);
  await nhatKy(t, c, 'huy', `Hủy ${ct.ma}, ${tien(ct.tong)}`, ct.id);
}

export function huyChungTu(c: NguCanh, id: string): Promise<KetQuaLap> {
  return c.db.tx(async (t) => {
    const [xem] = await t.q('select goc_id from chung_tu where id = $1', [id]);
    // Khóa chứng từ gốc trước, cùng thứ tự với lúc lập phiếu trả.
    if (xem?.goc_id) await t.q('select 1 from chung_tu where id = $1 for update', [xem.goc_id]);
    const ct = await khoaChungTu(t, c, id);
    if (!co(c, 'chung_tu.xem_het') && ct.nguoi_tao_id !== c.nd.id) throw new Loi(403, 'Phiếu của người khác');
    await huyTrong(t, c, ct, (await docThietLap(t)).cho_ban_am);
    return { id, ma: ct.ma };
  });
}
