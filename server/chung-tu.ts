// Nghiệp vụ của mọi loại chứng từ. Mỗi hàm là một giao dịch trọn vẹn.
// Thứ tự khóa bắt buộc: chứng từ gốc -> đối tác -> số phiếu -> tồn kho -> số phiếu quỹ. Đổi thứ tự là các máy khóa chéo nhau.
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { chiaVoucher, duocTang, giamVoucher, gioVN, kmTheoDong, kmTheoHoaDon } from '../shared/khuyen-mai.ts';
import {
  chiaTron,
  docThapPhan,
  ghiThapPhan,
  nghin,
  phanBo,
  phanTram,
  THUE,
  thueTraDong,
  thueTrong,
  tienThuHo,
  tienTraDong,
  tinhHoaDon,
  tinhThanhToan,
} from '../shared/tinh.ts';
import type { BangChungTu, BangDong, Tx } from './db.ts';
import { soatBanDuoc, soatChoDon, soatConDat } from './hang.ts';
import { chonVoucherTang, ghiDaAp, giuVoucher, khoaVoucherCua, kiemQua, kmDuocHuong, layVoucher, type VoucherTang } from './khuyen-mai-ban.ts';
import { nhapLo, traLo, xuatLo } from './lo.ts';
import { sai, vuong } from './loi.ts';
import { baoMatMang, gopKho, soatMatMang } from './mat-mang.ts';
import { can, co, docThietLap, motLan, type NguCanh, nhatKy, tien } from './ngu-canh.ts';
import {
  canPhieuMinh,
  chen,
  chiHangKho,
  coBan,
  coKho,
  daGhi,
  ghiPhieu,
  ghiTp,
  hangKho,
  type KetQuaLap,
  khoaChungTu,
  khoaNhieuDoiTac,
  khoaPhieuTam,
  kiemDoiTac,
  kiemKhoan,
  lamTp,
  layDonVi,
  luuTp,
  moPhieu,
  nhieuDong,
  type PhuongThuc,
  type Tp,
  thueDaTra,
  tpCuaDong,
  trong,
  xuatHang,
  zChu,
  zDong,
  zDongBan,
  zId,
  zKhoanPhu,
  zLoNhap,
  zLoXuat,
  zSl,
  zTien,
  zTra,
} from './phieu-chung.ts';
import {
  benGiao,
  caCuaPhieuDao,
  canMoCa,
  huyCuaKhach,
  luuGiao,
  nguoiBan,
  nguoiLam,
  soatGia,
  soatHanMuc,
  soatNguoiGiao,
  tkDaThu,
  xepNhom,
  zGiao,
  zGoiHang,
} from './quay.ts';
import { daoChungTu, ghiDiem, ghiNo, ghiQuy, khoaTon, LOAI_QUY, layMa, tinhLaiDiem } from './so-cai.ts';
import { type HoaDonCu, nhoHoaDonCu, theoHoaDonMoi } from './theo-phieu-moi.ts';

export { le3, zTien } from './phieu-chung.ts';

export const zBan = z.object({
  khoa_lap: zId,
  khach_id: zId.nullish(),
  nguoi_ban_id: zId.nullish(),
  bang_gia_id: zId.nullish(),
  dong: nhieuDong(zDongBan),
  kenh: z.string().trim().max(40).default(''),
  diem_dung: z.number().int().min(0).max(1e9).default(0),
  giao: zGiao.nullish(),
  giam_gia: zTien.default(0),
  thu_khac: zTien.default(0),
  thanh_toan: z.array(zTra).max(10).default([]),
  ghi_chu: zChu,
  khoan_phu: zKhoanPhu,
  thay_cho_id: zId.nullish(),
  don_dat_id: zId.nullish(),
  voucher: z.string().trim().max(60).nullish(),
  voucher_them: z.array(z.string().trim().max(60)).max(10).default([]),
  /** Giờ này do máy bán ghi. Đồng hồ máy chạy nhanh thì nó nằm ở tương lai, mà hàng đã giao rồi: coi như vừa bán xong, đừng để hóa đơn kẹt lại trên máy. */
  mat_mang_luc: z.iso
    .datetime({ offset: true })
    .transform((s) => (Date.parse(s) > Date.now() ? new Date().toISOString() : s))
    .nullish(),
});
/** Nơi giao, gói hàng và bên giao ghi sẵn trên đơn đặt, lúc giao hàng thì lấy ra dùng. Phí ở đây chưa ghi nợ bên giao. */
const zGiaoDat = zGoiHang.partial().extend({
  doi_tac_id: zId.nullish(),
  phi: zTien.optional(),
  ma_van_don: z.string().trim().max(60).optional(),
  nguoi_nhan: z.string().trim().max(200).default(''),
  sdt: z.string().trim().max(20).default(''),
  dia_chi: z.string().trim().max(500).default(''),
  khu_vuc: z.string().trim().max(100).default(''),
  phuong_xa: z.string().trim().max(100).default(''),
});
/** Thuế GTGT của nhà cung cấp. Đơn giá gửi lên luôn đã gồm thuế, nên ô này chỉ để biết trong đó có bao nhiêu thuế. */
const zThue = z.enum(THUE).default('');
export const zDat = z.object({
  khoa_lap: zId,
  id: zId.nullish(),
  hoan_thanh: z.boolean().default(true),
  doi_tac_id: zId.nullish(),
  nguoi_ban_id: zId.nullish(),
  bang_gia_id: zId.nullish(),
  nguoi_lam_id: zId.nullish(),
  kenh: z.string().trim().max(40).default(''),
  giao_dat: zGiaoDat.nullish(),
  dong: nhieuDong(zDong.extend({ thue: zThue })),
  giam_gia: zTien.default(0),
  coc: zTien.default(0),
  phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'),
  tai_khoan_id: zId.nullish(),
  hen_ngay: z.iso.date().nullish(),
  ghi_chu: zChu,
  /** Đơn đặt hàng nhập: đặt để giao cho đơn nào của khách. Không gửi thì giữ như phiếu tạm đang có. */
  cho_don_id: zId.nullish(),
});
export const zTraHang = z.object({
  khoa_lap: zId,
  hoa_don_id: zId.nullish(),
  khach_id: zId.nullish(),
  nguoi_lam_id: zId.nullish(),
  phi_tra: zTien.default(0),
  /** Phần thu khác (tiền công, tiền giao) của hóa đơn trả lại khách. */
  thu_khac_hoan: zTien.default(0),
  phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'),
  tai_khoan_id: zId.nullish(),
  ghi_chu: zChu,
  dong: nhieuDong(
    z.object({ dong_goc_id: zId.nullish(), don_vi_id: zId.nullish(), so_luong: zSl, don_gia: zTien.default(0), lo: zLoXuat, lo_moi: zLoNhap }),
  ),
});
export const zDoiHang = z.object({
  tra: zTraHang.omit({ phuong_thuc: true, tai_khoan_id: true }),
  ban: zBan.omit({ thanh_toan: true, thay_cho_id: true, don_dat_id: true, mat_mang_luc: true, khach_id: true }),
  phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'),
  tai_khoan_id: zId.nullish(),
  ghi_no: zTien.default(0),
  chenh: z.number().int(),
});
export const zNhap = z.object({
  khoa_lap: zId,
  id: zId.nullish(),
  hoan_thanh: z.boolean(),
  ncc_id: zId.nullish(),
  nguoi_lam_id: zId.nullish(),
  dong: nhieuDong(zDong.extend({ lo: zLoNhap, thue: zThue })),
  khoan_phu: zKhoanPhu,
  giam_gia: zTien.default(0),
  chi_phi: zTien.default(0),
  chi_phi_khac: zTien.default(0),
  da_tra: zTien.default(0),
  /** Người lập phiếu đã xem câu hỏi và vẫn chi dù quỹ theo sổ không đủ. */
  cho_quy_am: z.boolean().default(false),
  phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'),
  tai_khoan_id: zId.nullish(),
  so_ngoai: zChu,
  ghi_chu: zChu,
  don_dat_id: zId.nullish(),
});
export const zTraNhap = z.object({
  khoa_lap: zId,
  phieu_nhap_id: zId,
  nguoi_lam_id: zId.nullish(),
  dong: nhieuDong(z.object({ dong_goc_id: zId, so_luong: zSl, lo: zLoXuat })),
  phuong_thuc: zTra.shape.phuong_thuc.default('tien_mat'),
  tai_khoan_id: zId.nullish(),
  ghi_chu: zChu,
});
// ---------------------------------------------------------------- đơn đặt (DH đặt hàng của khách, DN đặt hàng nhà cung cấp)

async function khoaDonDat(t: Tx, c: NguCanh, id: string, loai: 'DH' | 'DN') {
  const d = await khoaChungTu(t, c, id, loai);
  if (!['cho', 'mot_phan'].includes(d.trang_thai)) throw vuong(`Đơn ${d.ma} không còn chờ giao`);
  return d;
}

/** Kiểm các dòng giao khớp đơn đặt và không vượt số còn lại. */
async function dongDat(t: Tx, don: BangChungTu, dong: { dong_dat_id?: string | null; don_vi_id: string; so_luong: number }[]) {
  const m = new Map((await t.q<BangDong>('select * from chung_tu_dong where chung_tu_id = $1', [don.id])).map((d) => [d.id, d]));
  const giao = dong.filter((d) => d.dong_dat_id);
  if (new Set(giao.map((d) => d.dong_dat_id)).size !== giao.length) throw sai('Một dòng của đơn đặt bị nhập hai lần');
  for (const d of giao) {
    const g = m.get(d.dong_dat_id!);
    if (!g || g.don_vi_id !== d.don_vi_id) throw sai('Hàng không có trong đơn đặt');
    const con = docThapPhan(g.so_luong, 3) - docThapPhan(g.so_da_tra, 3);
    if (nghin(d.so_luong) > con) throw vuong(`Đơn ${don.ma} chỉ còn ${Number(con) / 1000} ${g.ten_don_vi} chưa giao`);
  }
  return m;
}

const giamConLai = async (t: Tx, don: BangChungTu) =>
  Math.max(
    0,
    don.giam_gia -
      (
        await t.q<{ n: number }>(`select coalesce(sum(giam_gia), 0)::bigint as n from chung_tu where goc_id = $1 and trang_thai <> 'huy'`, [don.id])
      )[0]!.n,
  );

/** Trạng thái đơn suy ra từ số đã giao (so_da_tra của dòng đơn đặt là số đã giao). */
const capNhatDon = (t: Tx, id: string) =>
  t.q(
    `update chung_tu c set trang_thai = case when s.con = 0 then 'hoan_thanh' when s.da > 0 then 'mot_phan' else 'cho' end
     from (select sum(so_luong - so_da_tra) as con, sum(so_da_tra) as da from chung_tu_dong where chung_tu_id = $1) s where c.id = $1`,
    [id],
  );

async function giaoDon(t: Tx, don: BangChungTu, dong: { dong_dat_id?: string | null; so_luong: number }[], truCoc = 0) {
  for (const d of dong)
    if (d.dong_dat_id) await t.q('update chung_tu_dong set so_da_tra = so_da_tra + $2 where id = $1', [d.dong_dat_id, d.so_luong]);
  if (truCoc) await t.q('update chung_tu set coc_con = coc_con - $2 where id = $1', [don.id, truCoc]);
  await capNhatDon(t, don.id);
}

export function datHang(c: NguCanh, loai: 'DH' | 'DN', b: z.infer<typeof zDat>): Promise<KetQuaLap> {
  can(c, loai === 'DH' ? 'ban.tao' : 'nhap.tao');
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: một giao dịch gồm các bước kiểm rồi ghi nối tiếp; các nhánh là luật nghiệp vụ, tách ra sẽ phải chuyền cả chục biến
  return motLan(c, async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    if (b.id) await khoaPhieuTam(t, c, b.id, loai);
    const dt = await kiemDoiTac(t, c, b.doi_tac_id, loai === 'DH' ? 'khach' : 'ncc', true);
    if (loai === 'DH' && !dt) throw vuong('Đặt hàng thì phải chọn khách');
    if (loai === 'DN' && b.hoan_thanh && !dt) throw vuong('Chọn nhà cung cấp trước khi gửi đơn đặt');
    if (b.coc && (loai === 'DN' || !b.hoan_thanh)) throw sai('Chỉ nhận cọc khi lập đơn đặt hàng của khách');
    if (loai === 'DH' && b.giao_dat) {
      if (b.giao_dat.doi_tac_id) await kiemDoiTac(t, c, b.giao_dat.doi_tac_id, 'giao_hang', true);
      await soatNguoiGiao(t, c.cn, b.giao_dat.nguoi_giao_id ?? null);
    }
    const { ma, cu: tam } = await moPhieu(t, c, loai, b);
    const choDon = b.cho_don_id === undefined ? (tam?.cho_don_id ?? null) : b.cho_don_id;
    if (choDon) await soatChoDon(t, c.cn, choDon, loai, b.hoan_thanh);
    const dv = await layDonVi(
      t,
      b.dong.map((d) => d.don_vi_id),
    );
    if (loai === 'DN') chiHangKho(dv.values(), 'Dịch vụ và combo không nhập kho');
    let kq: ReturnType<typeof tinhHoaDon>;
    try {
      kq = tinhHoaDon(
        b.dong.map((d) => ({ soLuong: d.so_luong, donGia: d.don_gia, giamGia: d.giam_gia })),
        b.giam_gia,
      );
    } catch (e) {
      throw sai((e as Error).message);
    }
    if (b.coc > kq.tong) throw sai('Tiền cọc lớn hơn giá trị đơn');
    if (loai === 'DH') {
      await soatBanDuoc(t, c.cn, dv.keys());
      const gia = new Map(
        b.bang_gia_id
          ? (
              await t.q<{ don_vi_id: string; gia: number }>(
                'select g.don_vi_id, g.gia from bang_gia_dong g join bang_gia b on b.id = g.bang_gia_id and b.hoat_dong where g.bang_gia_id = $1 and g.don_vi_id = any($2::uuid[])',
                [b.bang_gia_id, [...dv.keys()]],
              )
            ).map((g) => [g.don_vi_id, g.gia])
          : [],
      );
      if (b.giam_gia || b.dong.some((d) => d.giam_gia)) can(c, 'ban.giam_gia', 'Bạn không có quyền giảm giá hoặc sửa giá bán');
      const giaGoc = (d: { don_vi_id: string }) => gia.get(d.don_vi_id) ?? dv.get(d.don_vi_id)!.gia_ban;
      soatGia(
        c,
        b.dong.filter((d) => d.don_gia !== giaGoc(d)).map((d) => ({ ten: dv.get(d.don_vi_id)!.ten_hang, gia: giaGoc(d) })),
      );
      if (b.hoan_thanh && !(await docThietLap(t)).dat_het_ton) {
        await khoaTon(t, c.cn, hangKho(dv.values()));
        await soatConDat(
          t,
          c.cn,
          b.dong.map((d) => ({ hang: dv.get(d.don_vi_id)!.hang_hoa_id, nghin: coBan(d.so_luong, dv.get(d.don_vi_id)!.quy_doi) })),
        );
      }
    }
    // Thuế của nhà cung cấp chỉ ghi trên đơn đặt hàng nhập; đơn của khách tính thuế lúc giao.
    const thue = kq.dong.map((d, i) => (loai === 'DN' ? thueTrong(d.thanhTien - d.giamPhanBo, b.dong[i]!.thue) : 0));
    const id = await ghiPhieu(t, tam, {
      khoa_lap: b.khoa_lap,
      nguoi_lam_id: await nguoiLam(t, c, b.nguoi_lam_id, tam?.nguoi_lam_id),
      kenh: loai === 'DH' ? b.kenh : '',
      giao_dat: loai === 'DH' && b.giao_dat ? JSON.stringify(b.giao_dat) : null,
      tien_thue: thue.reduce((a, n) => a + n, 0),
      loai,
      ma,
      trang_thai: b.hoan_thanh ? 'cho' : 'tam',
      chi_nhanh_id: c.cn,
      doi_tac_id: dt?.id,
      bang_gia_id: b.bang_gia_id,
      nguoi_tao_id: c.nd.id,
      nguoi_ban_id: await nguoiBan(t, c, b.nguoi_ban_id),
      tien_hang: kq.tienHang,
      giam_gia: b.giam_gia,
      tong: kq.tong,
      da_tra: b.coc,
      coc_con: b.coc,
      hen_ngay: b.hen_ngay,
      ghi_chu: b.ghi_chu,
      cho_don_id: choDon,
    });
    for (const [i, d] of b.dong.entries()) {
      const u = dv.get(d.don_vi_id)!;
      await chen(t, 'chung_tu_dong', {
        chung_tu_id: id,
        thu_tu: i,
        hang_hoa_id: u.hang_hoa_id,
        don_vi_id: u.id,
        ten_don_vi: u.ten,
        quy_doi: u.quy_doi,
        so_luong: d.so_luong,
        don_gia: d.don_gia,
        giam_gia: d.giam_gia,
        thanh_tien: kq.dong[i]!.thanhTien,
        giam_phan_bo: kq.dong[i]!.giamPhanBo,
        thue: loai === 'DN' ? d.thue : '',
        tien_thue: thue[i],
        ghi_chu: d.ghi_chu,
      });
    }
    if (b.coc)
      await ghiQuy(t, {
        chiNhanh: c.cn,
        chieu: 'thu',
        soTien: b.coc,
        loai: 'dat_coc',
        phuongThuc: b.phuong_thuc,
        taiKhoan: b.tai_khoan_id,
        doiTac: dt!.id,
        nguoi: dt!.ten,
        chungTu: id,
        dienGiai: `Cọc đơn ${ma}`,
        nguoiTao: c.nd.id,
      });
    await nhatKy(
      t,
      c,
      loai === 'DH' ? 'dat_hang' : 'dat_nhap',
      `${b.hoan_thanh ? 'Lập' : 'Lưu tạm'} đơn ${loai === 'DH' ? 'đặt hàng' : 'đặt hàng nhập'} ${ma}, ${tien(kq.tong)}${dt ? `, ${dt.ma}` : ''}${b.coc ? `, cọc ${tien(b.coc)}` : ''}`,
      b.hoan_thanh ? id : undefined,
    );
    return { id, ma };
  });
}

/** Thôi không giao phần còn lại: đóng đơn và hoàn cọc chưa dùng. */
export function ketThucDon(
  c: NguCanh,
  id: string,
  b: { phuong_thuc: PhuongThuc; tai_khoan_id?: string | null },
): Promise<KetQuaLap & { hoan: number }> {
  return motLan(c, async (t) => {
    const [x] = await t.q<{ loai: string }>('select loai from chung_tu where id = $1', [id]);
    const loai = x?.loai === 'DN' ? 'DN' : 'DH';
    can(c, loai === 'DH' ? 'ban.tao' : 'nhap.tao');
    const d = await khoaChungTu(t, c, id, loai);
    if (!['cho', 'mot_phan', 'hoan_thanh'].includes(d.trang_thai) || (d.trang_thai === 'hoan_thanh' && !d.coc_con))
      throw vuong(`Đơn ${d.ma} đã kết thúc`);
    canPhieuMinh(c, d);
    if (d.coc_con) {
      const [k] = await t.q<{ ten: string }>('select ten from doi_tac where id = $1 for update', [d.doi_tac_id]);
      // Không chọn tài khoản thì tiền cọc ra khỏi đúng tài khoản đã nhận.
      const [nhan] = await t.q<{ tk: string }>(
        `select p.tai_khoan_id as tk from phieu_quy p join tai_khoan_quy k on k.id = p.tai_khoan_id where p.chung_tu_id = $1 and p.loai = 'dat_coc' and p.chieu = 'thu' and k.loai = $2 and k.hoat_dong and (k.chi_nhanh_ids is null or p.chi_nhanh_id = any(k.chi_nhanh_ids)) limit 1`,
        [id, LOAI_QUY[b.phuong_thuc]],
      );
      await ghiQuy(t, {
        chiNhanh: c.cn,
        chieu: 'chi',
        soTien: d.coc_con,
        loai: 'dat_coc',
        phuongThuc: b.phuong_thuc,
        taiKhoan: b.tai_khoan_id ?? nhan?.tk,
        doiTac: d.doi_tac_id,
        nguoi: k!.ten,
        chungTu: id,
        dienGiai: `Hoàn cọc đơn ${d.ma}`,
        nguoiTao: c.nd.id,
      });
    }
    await t.q(`update chung_tu set trang_thai = 'hoan_thanh', coc_con = 0 where id = $1`, [id]);
    await nhatKy(t, c, loai === 'DH' ? 'dat_hang' : 'dat_nhap', `Kết thúc đơn ${d.ma}${d.coc_con ? `, hoàn cọc ${tien(d.coc_con)}` : ''}`, id);
    return { id, ma: d.ma, hoan: d.coc_con };
  });
}

// ---------------------------------------------------------------- bán hàng

type KetQuaBan = KetQuaLap & { voucher_tang?: Omit<VoucherTang, 'id' | 'km'>[]; dot_het?: string[] };
export function banHang(c: NguCanh, b: z.infer<typeof zBan>, t0?: Tx, doiCung?: string): Promise<KetQuaBan> {
  can(c, 'ban.tao');
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: một giao dịch gồm các bước kiểm rồi ghi nối tiếp; các nhánh là luật nghiệp vụ, tách ra sẽ phải chuyền cả chục biến
  return trong(c, t0, async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const tl = await docThietLap(t);
    if (tl.bat_ca && !b.mat_mang_luc && !b.thay_cho_id) await canMoCa(t, c);

    const don = b.don_dat_id ? await khoaDonDat(t, c, b.don_dat_id, 'DH') : null;
    const goc = b.thay_cho_id ? await khoaChungTu(t, c, b.thay_cho_id, 'HD') : null;
    if (goc) canPhieuMinh(c, goc);
    if (goc?.goc_id) throw vuong(`${goc.ma} giao từ một đơn đặt hàng nên không sửa thẳng được. Hãy hủy hóa đơn rồi giao lại từ đơn đặt`);
    if (don && don.doi_tac_id !== b.khach_id) throw sai(`Khách trên hóa đơn phải là khách của đơn ${don.ma}`);
    await khoaNhieuDoiTac(t, [goc?.doi_tac_id, b.khach_id, b.giao?.doi_tac_id, await benGiao(t, goc?.id)]);
    const matMang = !!b.mat_mang_luc;
    let khach = await kiemDoiTac(t, c, b.khach_id, 'khach', !matMang && !don && !doiCung && goc?.doi_tac_id !== b.khach_id);
    const dv = await layDonVi(
      t,
      b.dong.map((d) => d.don_vi_id),
    );
    let ma: string;
    let hoaDonCu: HoaDonCu | undefined;
    if (goc) {
      const cu2 = await t.q<{ hang_hoa_id: string }>('select distinct hang_hoa_id from the_kho where chung_tu_id = $1', [goc.id]);
      await khoaVoucherCua(t, goc.id);
      await khoaTon(t, c.cn, [...hangKho(dv.values()), ...cu2.map((d) => d.hang_hoa_id)]);
      hoaDonCu = await nhoHoaDonCu(t, goc.id);
      await huyTrong(t, c, goc, tl.cho_ban_am, 'Sửa hóa đơn', true);
      khach = await kiemDoiTac(t, c, b.khach_id, 'khach'); // nợ và điểm vừa được trả lại
      const [n] = await t.q<{ n: number }>(
        `select count(*)::int as n from chung_tu where loai = 'HD' and split_part(ma, '.', 1) = split_part($1, '.', 1)`,
        [goc.ma],
      );
      ma = `${goc.ma.split('.')[0]}.${String(n!.n).padStart(2, '0')}`;
    } else ma = await layMa(t, 'HD');

    const gia = new Map<string, number>();
    if (b.bang_gia_id) {
      for (const g of await t.q<{ don_vi_id: string; gia: number }>(
        `select g.don_vi_id, g.gia from bang_gia_dong g join bang_gia b on b.id = g.bang_gia_id and b.hoat_dong
                                  where g.bang_gia_id = $1 and g.don_vi_id = any($2::uuid[])`,
        [b.bang_gia_id, [...dv.keys()]],
      ))
        gia.set(g.don_vi_id, g.gia);
    }
    let kq: ReturnType<typeof tinhHoaDon>;
    let tt: ReturnType<typeof tinhThanhToan<{ phuongThuc: string; soTien: number } & { tk?: string | null }>>;
    let truCoc = 0;
    try {
      kq = tinhHoaDon(
        b.dong.map((d) => ({ soLuong: d.so_luong, donGia: d.don_gia, giamGia: d.giam_gia })),
        b.giam_gia,
        b.thu_khac,
      );
      truCoc = Math.min(don?.coc_con ?? 0, kq.tong);
      tt = tinhThanhToan(
        kq.tong - truCoc,
        b.thanh_toan.map((x) => ({ phuongThuc: x.phuong_thuc, soTien: x.so_tien, tk: x.tai_khoan_id })),
      );
    } catch (e) {
      throw sai((e as Error).message);
    }
    if (matMang && Date.parse(b.mat_mang_luc!) < Date.now() - 30 * 86400_000)
      throw sai('Giờ bán lúc mất mạng không hợp lệ. Hãy xem lại đồng hồ của máy');
    // Bán lúc mất mạng thì hàng đã giao cho khách, nên vẫn nhận dù hàng vừa ngừng bán.
    if (!matMang) for (const d of b.dong) if (!dv.get(d.don_vi_id)!.hoat_dong) throw vuong(`${dv.get(d.don_vi_id)!.ten_hang} đã ngừng bán`);
    if (!matMang) await soatBanDuoc(t, c.cn, dv.keys());
    const dat = don ? await dongDat(t, don, b.dong) : null;

    // Khuyến mại và voucher do máy chủ tính lại; phần giảm nằm trong mức này thì không cần quyền giảm giá.
    const { kms, giu } = await kmDuocHuong(t, c, {
      khach,
      nguoiBan: b.nguoi_ban_id ?? c.nd.id,
      luc: matMang ? Date.parse(b.mat_mang_luc!) : Date.now(),
      goc,
    });
    const gioKm = b.dong.map((d) => {
      const u = dv.get(d.don_vi_id)!;
      return { hang: u.hang_hoa_id, nhom: u.nhom_id, dv: u.id, soLuong: d.so_luong, quyDoi: u.quy_doi, donGia: d.don_gia, qua: !!d.qua_km_id };
    });
    const moiKm = [...kms, ...giu];
    const kmDong = kmTheoDong(gioKm, moiKm);
    const kmHd = kmTheoHoaDon(kq.tienHang, moiKm);
    kiemQua(c, b.dong, duocTang('tang_hang', moiKm, gioKm, kq.tienHang), matMang);
    const vc = await layVoucher(t, c, [b.voucher ?? '', ...b.voucher_them], {
      goc,
      khach,
      tienHang: kq.tienHang,
      ngayBan: matMang ? gioVN(Date.parse(b.mat_mang_luc!)).ngay : undefined,
      hang: gioKm.filter((d) => !d.qua),
    });
    const { tang, het } = await chonVoucherTang(t, c, duocTang('tang_voucher', moiKm, gioKm, kq.tienHang), { khach, goc });
    let truDiem = 0;
    if (b.diem_dung) {
      if (!tl.diem_gia) throw vuong('Cửa hàng chưa bật trả bằng điểm');
      if (!khach || khach.diem < b.diem_dung) throw vuong(khach ? `Khách chỉ có ${khach.diem} điểm` : 'Trả bằng điểm thì phải chọn khách');
      truDiem = b.diem_dung * tl.diem_gia;
      if (b.giam_gia < truDiem) throw sai('Giảm giá chưa gồm phần trả bằng điểm');
    }
    const [nk] = khach?.nhom ? await t.q<{ ten: string; giam: string }>('select ten, giam from nhom_khach where ten = $1', [khach.nhom]) : [];
    const giamNhom = nk ? phanTram(kq.tienHang, Number(nk.giam)) : 0;
    const giaGoc = (d: (typeof b.dong)[number]) => dat?.get(d.dong_dat_id ?? '')?.don_gia ?? gia.get(d.don_vi_id) ?? dv.get(d.don_vi_id)!.gia_ban;
    const giamDon = (d: (typeof b.dong)[number]) => {
      const g = dat?.get(d.dong_dat_id ?? '');
      return g ? Math.ceil((g.giam_gia * d.so_luong) / Number(g.so_luong)) : 0;
    };
    const lechGia = b.dong.filter((d) => d.don_gia !== giaGoc(d));
    // Các khoản được giảm mà không nhờ chương trình nào: nhóm khách, voucher, điểm, mức giảm đã hẹn trên đơn đặt.
    const giamDonHd = don ? await giamConLai(t, don) : 0;
    const giamSan = giamNhom + vc.reduce((a, v) => a + giamVoucher(v, kq.tienHang), 0) + truDiem;
    const giamKhac = giamDonHd + giamSan;
    const giamThem =
      b.dong.some((d, i) => !d.qua_km_id && d.giam_gia > Math.max(kmDong[i]!.giam, giamDon(d))) ||
      b.giam_gia > Math.max(kmHd.giam, giamDonHd) + giamSan;
    if (giamThem) can(c, 'ban.giam_gia', 'Bạn không có quyền giảm giá hoặc sửa giá bán');
    if (!matMang)
      soatGia(
        c,
        lechGia.map((d) => ({ ten: dv.get(d.don_vi_id)!.ten_hang, gia: giaGoc(d) })),
      );
    // Người không có quyền giảm giá thì chỉ giảm được nhờ chương trình, nên giảm ít hơn mức vẫn là dùng một lượt của khách.
    const nhoLuot = (id: string, vuot: boolean) => vuot && !co(c, 'ban.giam_gia') && moiKm.some((k) => k.id === id && k.so_lan_khach > 0);
    const daAp = b.dong.map((d, i) =>
      d.qua_km_id
        ? { id: d.qua_km_id, giam: d.giam_gia, ten: moiKm.find((k) => k.id === d.qua_km_id)?.ten ?? '' }
        : d.giam_gia > 0 && (d.giam_gia === kmDong[i]!.giam || nhoLuot(kmDong[i]!.id, d.giam_gia > giamDon(d)))
          ? { ...kmDong[i]!, giam: d.giam_gia }
          : null,
    );
    if (b.giam_gia > 0 && kmHd.giam > 0 && b.giam_gia >= kmHd.giam) daAp.push(kmHd);
    else if (nhoLuot(kmHd.id, b.giam_gia > giamKhac)) daAp.push({ ...kmHd, giam: b.giam_gia - giamKhac });
    const km = new Map<string, number>(tang.map((v) => [v.km, 0]));
    for (const k of daAp) if (k) km.set(k.id, (km.get(k.id) ?? 0) + k.giam);
    const tenKm = [
      ...new Set([
        ...daAp.map((k) => k?.ten),
        giamNhom && b.giam_gia >= giamNhom ? `Nhóm ${nk!.ten}` : '',
        ...vc.map((v) => `Voucher ${v.ma}`),
        ...tang.map((v) => `Tặng voucher ${v.ma}`),
        truDiem ? `Trả ${b.diem_dung} điểm` : '',
      ]),
    ]
      .filter(Boolean)
      .join(', ');
    const daTra = tt.daTra + truCoc;
    const conNo = kq.tong - daTra;
    const thuHo = tienThuHo(conNo, khach?.no ?? 0);
    if (conNo > 0 && !khach) throw vuong('Khách lẻ phải trả đủ tiền. Muốn ghi nợ thì chọn khách hàng');
    if (conNo > 0) can(c, 'ban.no', 'Bạn không có quyền cho khách nợ');
    if (!matMang && conNo > 0) await soatHanMuc(t, khach!, conNo - (b.giao?.thu_ho ? thuHo : 0));
    if (b.giao) {
      if (b.giao.thu_ho && (!b.giao.doi_tac_id || !thuHo))
        throw sai(thuHo ? 'Chọn bên giao hàng để nhờ thu hộ' : 'Khách đã trả đủ nên không có tiền thu hộ');
      if (b.giao.doi_tac_id) await kiemDoiTac(t, c, b.giao.doi_tac_id, 'giao_hang', !matMang && !goc && !don);
      else if (b.giao.phi) throw sai('Chọn bên giao hàng để ghi phí giao');
      await soatNguoiGiao(t, c.cn, b.giao.nguoi_giao_id, b.thay_cho_id);
    }

    // Giá đã gồm thuế; tiền thuế của dòng tính trên số tiền sau khi trừ mọi khoản giảm.
    const maThue = b.dong.map((d) => (tl.dung_thue ? dv.get(d.don_vi_id)!.thue : ''));
    const tienThue = kq.dong.map((d, i) => thueTrong(d.thanhTien - d.giamPhanBo, maThue[i]!));
    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap,
      tien_thue: tienThue.reduce((a, n) => a + n, 0),
      loai: 'HD',
      ma,
      trang_thai: 'hoan_thanh',
      chi_nhanh_id: c.cn,
      doi_tac_id: khach?.id,
      thay_cho_id: b.thay_cho_id,
      bang_gia_id: b.bang_gia_id,
      nguoi_tao_id: c.nd.id,
      nguoi_ban_id: await nguoiBan(t, c, b.nguoi_ban_id, { cu: goc?.nguoi_ban_id, matMang }),
      tien_hang: kq.tienHang,
      giam_gia: b.giam_gia,
      phu_phi: b.thu_khac,
      khoan_phu: kiemKhoan(b.khoan_phu, { thu_khac: b.thu_khac }),
      tong: kq.tong,
      da_tra: daTra,
      khach_dua: tt.khachDua,
      ghi_chu: b.ghi_chu,
      goc_id: don?.id,
      tru_coc: truCoc,
      mat_mang_luc: b.mat_mang_luc,
      khuyen_mai: tenKm,
      diem_muc: khach ? tl.diem_muc : 0,
      kenh: b.kenh || don?.kenh || tl.kenh_ban[0],
      voucher_id: vc.length === 1 ? vc[0]!.id : null,
      diem_dung: b.diem_dung,
      doi_cung_id: doiCung ?? goc?.doi_cung_id,
    });
    const bang = await khoaTon(t, c.cn, hangKho(dv.values()));
    const roi: Tp[] = [];
    for (const [i, d] of b.dong.entries()) {
      const u = dv.get(d.don_vi_id)!;
      const sl = coBan(d.so_luong, u.quy_doi);
      const o = { chiNhanh: c.cn, loai: 'ban', id, ma, giaGd: u.loai === 'combo' ? 0 : d.don_gia, choAm: tl.cho_ban_am || matMang };
      const tp = u.loai === 'combo' ? lamTp(u, sl) : [];
      const von = u.loai === 'combo' ? await ghiTp(t, bang, tp, o, -1n) : await xuatHang(t, bang, u, { ...o, sl: -sl });
      roi.push(...(u.loai === 'hang' ? [{ ...u, sl, von }] : coKho(tp)));
      const dongId = randomUUID();
      await chen(t, 'chung_tu_dong', {
        id: dongId,
        bao_hanh: d.bao_hanh ?? u.bao_hanh,
        bao_tri: u.bao_tri,
        chung_tu_id: id,
        thu_tu: i,
        hang_hoa_id: u.hang_hoa_id,
        don_vi_id: u.id,
        ten_don_vi: u.ten,
        quy_doi: u.quy_doi,
        so_luong: d.so_luong,
        don_gia: d.don_gia,
        giam_gia: d.giam_gia,
        thanh_tien: kq.dong[i]!.thanhTien,
        giam_phan_bo: kq.dong[i]!.giamPhanBo,
        thue: maThue[i],
        tien_thue: tienThue[i],
        gia_tri_von: ghiThapPhan(von, 4),
        khong_diem: !u.tich_diem || !!d.qua_km_id,
        qua_km_id: d.qua_km_id,
        ghi_chu: d.ghi_chu,
        dong_goc_id: dat ? d.dong_dat_id : null,
      });
      const cho = { cn: c.cn, chungTu: id, dong: dongId };
      await luuTp(t, dongId, tp);
      if (u.loai === 'hang') await xuatLo(t, cho, u, sl, d.lo, matMang ? 'ban_mem' : 'ban');
      for (const p of tp) await xuatLo(t, cho, p, p.sl, null, matMang ? 'ban_mem' : 'ban');
    }
    await ghiDaAp(t, id, { km, vc, giamVc: chiaVoucher(vc, kq.tienHang, b.giam_gia - truDiem), tang, khach: khach?.id });
    if (b.giao) await luuGiao(t, id, b.giao, thuHo);
    if (don) await giaoDon(t, don, b.dong, truCoc);
    if (khach) await ghiNo(t, { doiTac: khach.id, loai: 'ban_hang', soTien: conNo, chungTu: id, ma });
    const caCua = goc && (await caCuaPhieuDao(t, goc.id));
    const tkCu = await tkDaThu(t, goc?.id);
    for (const x of tt.thuc) {
      await ghiQuy(t, {
        chiNhanh: c.cn,
        chieu: 'thu',
        soTien: x.soTien,
        loai: 'ban_hang',
        caCua: x.phuongThuc === 'tien_mat' ? caCua : null,
        daNhan: matMang || (!!x.tk && tkCu.has(x.tk)),
        phuongThuc: x.phuongThuc,
        taiKhoan: x.tk,
        doiTac: khach?.id,
        nguoi: khach?.ten ?? 'Khách lẻ',
        chungTu: id,
        dienGiai: `Bán hàng ${ma}`,
        nguoiTao: c.nd.id,
      });
    }
    if (hoaDonCu) await theoHoaDonMoi(t, hoaDonCu, id);
    await nhatKy(
      t,
      c,
      'ban_hang',
      `${b.thay_cho_id ? 'Sửa hóa đơn thành' : 'Bán hóa đơn'} ${ma}, ${tien(kq.tong)}${khach ? `, khách ${khach.ma}` : ''}${conNo ? `, còn nợ ${tien(conNo)}` : ''}${don ? `, giao đơn ${don.ma}` : ''}`,
      id,
    );
    if (matMang) {
      const luuY = await soatMatMang(t, c, {
        id,
        luc: b.mat_mang_luc!,
        bangGia: b.bang_gia_id,
        dong: b.dong.map((d) => {
          const u = dv.get(d.don_vi_id)!;
          return { donVi: u.id, hang: u.hang_hoa_id, ten: u.ten_hang, gia: d.don_gia, giaHienHanh: giaGoc(d) };
        }),
        khach,
        conNo,
        kho: gopKho(roi, bang),
        choAm: tl.cho_ban_am,
      });
      await nhatKy(t, c, 'mat_mang', `${ma} bán lúc mất mạng, vừa gửi lên${luuY.length ? `. Cần xem lại: ${luuY.join('; ')}` : ''}`, id);
      if (luuY.length) await baoMatMang(t, c, ma, luuY);
    }
    if (b.diem_dung) await ghiDiem(t, { khach: khach!.id, diem: -b.diem_dung, chungTu: id, ghiChu: `Trả tiền ${ma} bằng điểm`, dung: true });
    await tinhLaiDiem(t, id, `Mua hàng ${ma}`);
    if (khach) await xepNhom(t, khach.id);
    if (!tang.length && !het.length) return { id, ma };
    return { id, ma, voucher_tang: tang.map(({ ma, ten, den_ngay }) => ({ ma, ten, den_ngay })), dot_het: het };
  });
}

// ---------------------------------------------------------------- khách trả hàng

export function traHang(c: NguCanh, b: z.infer<typeof zTraHang>, t0?: Tx): Promise<KetQuaLap & { chi?: number; khach?: string }> {
  can(c, b.hoa_don_id ? 'tra_hang.tao' : 'tra_hang.nhanh');
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: một giao dịch gồm các bước kiểm rồi ghi nối tiếp; các nhánh là luật nghiệp vụ, tách ra sẽ phải chuyền cả chục biến
  return trong(c, t0, async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const hd = b.hoa_don_id ? await khoaChungTu(t, c, b.hoa_don_id, 'HD') : null;
    if (hd && hd.trang_thai !== 'hoan_thanh') throw vuong('Hóa đơn đã hủy, không trả hàng được');
    const { han_tra_ngay, dung_thue } = await docThietLap(t);
    if (hd && han_tra_ngay && Date.now() - new Date(hd.thoi_gian).getTime() > han_tra_ngay * 86400_000)
      can(c, 'chung_tu.huy', `Hóa đơn đã quá hạn trả hàng ${han_tra_ngay} ngày. Cần người có quyền hủy chứng từ làm giúp`);
    const khach = await kiemDoiTac(t, c, hd ? hd.doi_tac_id : b.khach_id, 'khach');
    // Giữ voucher tặng kèm hóa đơn, để máy khác không dùng nó đúng lúc hàng đang được trả.
    if (hd) await khoaVoucherCua(t, hd.id);
    const ma = await layMa(t, 'TH');

    const goc = new Map((hd ? await t.q<BangDong>('select * from chung_tu_dong where chung_tu_id = $1', [hd.id]) : []).map((d) => [d.id, d]));
    if (hd && new Set(b.dong.map((d) => d.dong_goc_id)).size !== b.dong.length) throw sai('Một dòng hóa đơn bị nhập hai lần');
    const dvId = b.dong.map((d) => {
      if (!hd) return d.don_vi_id ?? '';
      const g = goc.get(d.dong_goc_id ?? '');
      if (!g) throw sai('Hàng trả không có trong hóa đơn');
      return g.don_vi_id;
    });
    if (dvId.some((x) => !x)) throw sai('Thiếu hàng trả');
    const dv = await layDonVi(t, dvId);
    const daThue = await thueDaTra(t, hd?.id);
    const tpGoc = hd ? await tpCuaDong(t, [...goc.keys()]) : [];

    const dong = b.dong.map((d, i) => {
      const u = dv.get(dvId[i]!)!;
      const g = hd ? goc.get(d.dong_goc_id!)! : null;
      if (!g) {
        const { tienHang } = tinhHoaDon([{ soLuong: d.so_luong, donGia: d.don_gia }]);
        const thue = dung_thue ? u.thue : '';
        return {
          u,
          g,
          sl: d.so_luong,
          gia: d.don_gia,
          tien: tienHang,
          von: undefined as bigint | undefined,
          thue,
          tienThue: thueTrong(tienHang, thue),
        };
      }
      const con = docThapPhan(g.so_luong, 3) - docThapPhan(g.so_da_tra, 3);
      const sl = nghin(d.so_luong);
      if (sl > con) throw vuong(`${u.ten_hang} chỉ còn được trả ${Number(con) / 1000}`);
      const thu = g.thanh_tien - g.giam_phan_bo;
      const mua = docThapPhan(g.so_luong, 3);
      const tienTra = tienTraDong({ thu, daTra: g.tien_da_tra, mua: g.so_luong, con: ghiThapPhan(con, 3) }, d.so_luong);
      return {
        u,
        g,
        sl: d.so_luong,
        gia: Number(chiaTron(BigInt(thu) * 1000n, mua)),
        tien: tienTra,
        von: chiaTron(docThapPhan(g.gia_tri_von, 4) * sl, mua),
        thue: g.thue,
        tienThue: thueTraDong({ thue: g.tien_thue, daThue: daThue.get(g.id) ?? 0, ma: g.thue }, tienTra, sl === con),
      };
    });
    const tienHang = dong.reduce((a, d) => a + d.tien, 0);
    const hoan = b.thu_khac_hoan;
    if (hoan) {
      if (!hd) throw sai('Trả nhanh không có hóa đơn gốc nên không hoàn khoản thu khác được');
      const [r] = await t.q<{ n: number }>(
        `select coalesce(sum(thu_khac_hoan), 0)::bigint as n from chung_tu where goc_id = $1 and loai = 'TH' and trang_thai <> 'huy'`,
        [hd.id],
      );
      if (hoan > hd.phu_phi - r!.n) throw vuong(`Hóa đơn chỉ còn ${tien(hd.phu_phi - r!.n)} tiền thu khác để hoàn lại`);
    }
    if (b.phi_tra > tienHang + hoan) throw sai('Phí trả hàng lớn hơn số tiền trả khách');
    const tong = tienHang + hoan - b.phi_tra;
    const truNo = khach ? Math.min(Math.max(khach.no, 0), tong) : 0;
    const chi = tong - truNo;

    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap,
      loai: 'TH',
      ma,
      trang_thai: 'hoan_thanh',
      chi_nhanh_id: c.cn,
      doi_tac_id: khach?.id,
      goc_id: hd?.id,
      nguoi_tao_id: c.nd.id,
      nguoi_ban_id: hd?.nguoi_ban_id ?? c.nd.id,
      nguoi_lam_id: await nguoiLam(t, c, b.nguoi_lam_id),
      kenh: hd?.kenh ?? '',
      tien_hang: tienHang,
      tien_thue: dong.reduce((a, d) => a + d.tienThue, 0),
      phu_phi: b.phi_tra - hoan,
      thu_khac_hoan: hoan,
      tong,
      da_tra: chi,
      tru_no: truNo,
      ghi_chu: b.ghi_chu,
    });
    const bang = await khoaTon(t, c.cn, [...hangKho(dv.values()), ...coKho(tpGoc).map((p) => p.hang_hoa_id)]);
    for (const [i, d] of dong.entries()) {
      const sl = coBan(d.sl, d.g?.quy_doi ?? d.u.quy_doi);
      const o = { chiNhanh: c.cn, loai: 'tra_hang', id, ma, giaGd: d.u.loai === 'combo' ? 0 : d.gia, choAm: true };
      const mua = d.g ? docThapPhan(d.g.so_luong, 3) : 1n;
      const phan = (n: string, le: number) => chiaTron(docThapPhan(n, le) * nghin(d.sl), mua);
      // Combo: nhận lại đúng các thành phần đã xuất lúc bán, dù công thức đã đổi.
      const tp: Tp[] =
        d.u.loai !== 'combo'
          ? []
          : d.g
            ? tpGoc
                .filter((p) => p.dong_id === d.g!.id)
                .map((p) => ({
                  hang_hoa_id: p.hang_hoa_id,
                  ten_hang: p.ten_hang,
                  theo_doi: p.theo_doi,
                  loai: p.loai,
                  sl: phan(p.so_luong, 3),
                  von: phan(p.gia_tri, 4),
                }))
            : lamTp(d.u, sl);
      const von = d.u.loai === 'combo' ? await ghiTp(t, bang, tp, o, 1n, !!d.g) : await xuatHang(t, bang, d.u, { ...o, sl, giaTri: d.von });
      const dongId = randomUUID();
      await chen(t, 'chung_tu_dong', {
        id: dongId,
        chung_tu_id: id,
        thu_tu: i,
        hang_hoa_id: d.u.hang_hoa_id,
        don_vi_id: d.u.id,
        ten_don_vi: d.g?.ten_don_vi ?? d.u.ten,
        quy_doi: d.g?.quy_doi ?? d.u.quy_doi,
        so_luong: d.sl,
        don_gia: d.gia,
        thanh_tien: d.tien,
        thue: d.thue,
        tien_thue: d.tienThue,
        gia_tri_von: ghiThapPhan(von, 4),
        dong_goc_id: d.g?.id,
      });
      const cho = { cn: c.cn, chungTu: id, dong: dongId };
      await luuTp(t, dongId, tp);
      if (d.g) {
        if (d.u.loai === 'hang') await traLo(t, cho, d.u, d.g.id, sl, b.dong[i]!.lo, -1);
        for (const p of tp) await traLo(t, cho, p, d.g.id, p.sl, null, -1);
        await t.q('update chung_tu_dong set so_da_tra = so_da_tra + $2, tien_da_tra = tien_da_tra + $3 where id = $1', [d.g.id, d.sl, d.tien]);
      } else if (d.u.loai === 'hang') await nhapLo(t, cho, d.u, sl, b.dong[i]!.lo_moi, false);
    }
    if (khach && truNo) await ghiNo(t, { doiTac: khach.id, loai: 'tra_hang', soTien: -truNo, chungTu: id, ma });
    if (chi)
      await ghiQuy(t, {
        chiNhanh: c.cn,
        chieu: 'chi',
        soTien: chi,
        loai: 'tra_hang',
        phuongThuc: b.phuong_thuc,
        taiKhoan: b.tai_khoan_id,
        doiTac: khach?.id,
        nguoi: khach?.ten ?? 'Khách lẻ',
        chungTu: id,
        dienGiai: `Trả hàng ${ma}`,
        nguoiTao: c.nd.id,
      });
    await nhatKy(t, c, 'tra_hang', `Nhận trả hàng ${ma}${hd ? ` của hóa đơn ${hd.ma}` : ' (không hóa đơn)'}, ${tien(tong)}`, id);
    if (hd) await tinhLaiDiem(t, hd.id, `Trả hàng ${ma}`);
    if (khach) await xepNhom(t, khach.id);
    return { id, ma, chi, khach: khach?.id };
  });
}

const tinhBan: typeof tinhHoaDon = (...a) => {
  try {
    return tinhHoaDon(...a);
  } catch (e) {
    throw sai((e as Error).message);
  }
};

/** Đổi hàng một bước: phiếu trả và hóa đơn mới trong một giao dịch, hai phiếu quỹ cùng một phương thức nên quỹ chỉ đổi đúng phần chênh. */
export function doiHang(c: NguCanh, b: z.infer<typeof zDoiHang>) {
  return motLan(c, async (t) => {
    const tra = await traHang(c, { ...b.tra, phuong_thuc: b.phuong_thuc, tai_khoan_id: b.tai_khoan_id }, t);
    if (tra.da_co) {
      const [hd] = await t.q<{ id: string; ma: string }>('select id, ma from chung_tu where khoa_lap = $1', [b.ban.khoa_lap]);
      if (!hd) throw vuong('Khóa lập phiếu đã được dùng');
      return { tra, ban: hd, chenh: b.chenh, da_co: true };
    }
    const { tong } = tinhBan(
      b.ban.dong.map((d) => ({ soLuong: d.so_luong, donGia: d.don_gia, giamGia: d.giam_gia })),
      b.ban.giam_gia,
      b.ban.thu_khac,
    );
    if (b.ghi_no > tong) throw sai('Phần ghi nợ lớn hơn tiền hàng mới');
    const chenh = tong - b.ghi_no - tra.chi!;
    if (chenh !== b.chenh)
      throw vuong(`Số tiền vừa thay đổi, khách ${chenh >= 0 ? 'trả thêm' : 'nhận lại'} ${tien(Math.abs(chenh))}. Hãy xem lại rồi bấm lần nữa`);
    const ban = await banHang(
      c,
      {
        ...b.ban,
        khach_id: tra.khach,
        thanh_toan: tong > b.ghi_no ? [{ phuong_thuc: b.phuong_thuc, tai_khoan_id: b.tai_khoan_id, so_tien: tong - b.ghi_no }] : [],
      },
      t,
      tra.id,
    );
    await nhatKy(
      t,
      c,
      'doi_hang',
      `Đổi hàng: nhận lại ${tra.ma}, bán ${ban.ma}, ${chenh >= 0 ? 'khách trả thêm' : 'trả lại khách'} ${tien(Math.abs(chenh))}`,
      ban.id,
    );
    return { tra, ban, chenh };
  });
}

// ---------------------------------------------------------------- phiếu có lưu tạm

export function nhapHang(c: NguCanh, b: z.infer<typeof zNhap>): Promise<KetQuaLap> {
  can(c, 'nhap.tao');
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: một giao dịch gồm các bước kiểm rồi ghi nối tiếp; các nhánh là luật nghiệp vụ, tách ra sẽ phải chuyền cả chục biến
  return motLan(c, async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const don = b.don_dat_id ? await khoaDonDat(t, c, b.don_dat_id, 'DN') : null;
    if (b.id) await khoaPhieuTam(t, c, b.id, 'PN');
    const ncc = await kiemDoiTac(t, c, b.ncc_id, 'ncc', !don);
    if (don && don.doi_tac_id !== b.ncc_id) throw sai(`Nhà cung cấp phải là nhà cung cấp của đơn ${don.ma}`);
    if (don) await dongDat(t, don, b.dong);
    const { ma, cu: tam } = await moPhieu(t, c, 'PN', b);
    const dv = await layDonVi(
      t,
      b.dong.map((d) => d.don_vi_id),
    );
    chiHangKho(dv.values(), 'Dịch vụ và combo không nhập kho');
    let kq: ReturnType<typeof tinhHoaDon>;
    try {
      kq = tinhHoaDon(
        b.dong.map((d) => ({ soLuong: d.so_luong, donGia: d.don_gia, giamGia: d.giam_gia })),
        b.giam_gia,
        b.chi_phi,
      );
    } catch (e) {
      throw sai((e as Error).message);
    }
    if (b.da_tra > kq.tong) throw sai('Tiền trả nhà cung cấp lớn hơn số cần trả');
    if (b.hoan_thanh && !ncc && b.da_tra < kq.tong) throw vuong('Còn nợ tiền hàng thì phải chọn nhà cung cấp');
    const trong = kq.dong.map((d) => d.thanhTien);
    // Phiếu toàn hàng tặng: chia chi phí theo số lượng.
    const phi = phanBo(b.chi_phi + b.chi_phi_khac, kq.tienHang ? trong : b.dong.map((d) => Number(nghin(d.so_luong))));

    const thue = kq.dong.map((d, i) => thueTrong(d.thanhTien - d.giamPhanBo, b.dong[i]!.thue));

    const id = await ghiPhieu(t, tam, {
      khoa_lap: b.khoa_lap,
      nguoi_lam_id: await nguoiLam(t, c, b.nguoi_lam_id, tam?.nguoi_lam_id),
      khoan_phu: kiemKhoan(b.khoan_phu, { chi_phi_ncc: b.chi_phi, chi_phi_khac: b.chi_phi_khac }),
      tien_thue: thue.reduce((a, n) => a + n, 0),
      loai: 'PN',
      ma,
      trang_thai: b.hoan_thanh ? 'hoan_thanh' : 'tam',
      chi_nhanh_id: c.cn,
      doi_tac_id: ncc?.id,
      nguoi_tao_id: c.nd.id,
      tien_hang: kq.tienHang,
      giam_gia: b.giam_gia,
      phu_phi: b.chi_phi,
      chi_phi_khac: b.chi_phi_khac,
      tong: kq.tong,
      da_tra: b.da_tra,
      tra_tam: b.hoan_thanh ? null : JSON.stringify({ phuong_thuc: b.phuong_thuc, tai_khoan_id: b.tai_khoan_id ?? null }),
      so_ngoai: b.so_ngoai,
      ghi_chu: b.ghi_chu,
      goc_id: don?.id,
    });
    const bang = b.hoan_thanh ? await khoaTon(t, c.cn, hangKho(dv.values())) : new Map();
    for (const [i, d] of b.dong.entries()) {
      const u = dv.get(d.don_vi_id)!;
      const giaTri = BigInt(kq.dong[i]!.thanhTien - kq.dong[i]!.giamPhanBo + phi[i]!) * 10000n;
      if (b.hoan_thanh)
        await xuatHang(t, bang, u, { chiNhanh: c.cn, loai: 'nhap', id, ma, sl: coBan(d.so_luong, u.quy_doi), giaTri, giaGd: d.don_gia, choAm: true });
      const dongId = randomUUID();
      await chen(t, 'chung_tu_dong', {
        id: dongId,
        lo_tam: b.hoan_thanh || !d.lo?.length ? null : JSON.stringify(d.lo),
        chung_tu_id: id,
        thu_tu: i,
        hang_hoa_id: u.hang_hoa_id,
        don_vi_id: u.id,
        ten_don_vi: u.ten,
        quy_doi: u.quy_doi,
        so_luong: d.so_luong,
        don_gia: d.don_gia,
        giam_gia: d.giam_gia,
        thanh_tien: kq.dong[i]!.thanhTien,
        giam_phan_bo: kq.dong[i]!.giamPhanBo,
        phi_phan_bo: phi[i],
        thue: d.thue,
        tien_thue: thue[i],
        gia_tri_von: ghiThapPhan(giaTri, 4),
        ghi_chu: d.ghi_chu,
        dong_goc_id: don ? d.dong_dat_id : null,
      });
      if (b.hoan_thanh) await nhapLo(t, { cn: c.cn, chungTu: id, dong: dongId }, u, coBan(d.so_luong, u.quy_doi), d.lo);
    }
    if (b.hoan_thanh) {
      if (don) await giaoDon(t, don, b.dong);
      if (ncc) await ghiNo(t, { doiTac: ncc.id, loai: 'nhap_hang', soTien: kq.tong - b.da_tra, chungTu: id, ma });
      // Người nhập hàng không được xem sổ quỹ thì câu hỏi không nói quỹ còn bao nhiêu.
      const giauSo = !co(c, 'quy.xem') && !co(c, 'quy.lap');
      if (b.da_tra)
        await ghiQuy(t, {
          chiNhanh: c.cn,
          chieu: 'chi',
          soTien: b.da_tra,
          loai: 'nhap_hang',
          phuongThuc: b.phuong_thuc,
          taiKhoan: b.tai_khoan_id,
          doiTac: ncc?.id,
          nguoi: ncc?.ten ?? '',
          chungTu: id,
          dienGiai: `Nhập hàng ${ma}`,
          nguoiTao: c.nd.id,
          choQuyAm: b.cho_quy_am || !!b.chi_phi_khac, // còn khoản nữa thì hỏi một lần cho cả hai, ở dưới
          giauSo,
        });
      if (b.chi_phi_khac)
        await ghiQuy(t, {
          chiNhanh: c.cn,
          chieu: 'chi',
          soTien: b.chi_phi_khac,
          loai: 'chi_phi_nhap',
          phuongThuc: b.phuong_thuc,
          taiKhoan: b.tai_khoan_id,
          chungTu: id,
          dienGiai: `Chi phí khác khi nhập ${ma}`,
          nguoiTao: c.nd.id,
          choQuyAm: b.cho_quy_am,
          chiCung: b.da_tra,
          giauSo,
        });
    }
    await nhatKy(
      t,
      c,
      'nhap_hang',
      `${b.hoan_thanh ? 'Nhập hàng' : 'Lưu tạm phiếu nhập'} ${ma}, ${tien(kq.tong)}${ncc ? `, từ ${ncc.ma}` : ''}`,
      b.hoan_thanh ? id : undefined,
    );
    return { id, ma };
  });
}

export function traNhap(c: NguCanh, b: z.infer<typeof zTraNhap>): Promise<KetQuaLap> {
  can(c, 'nhap.tao');
  return motLan(c, async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const pn = await khoaChungTu(t, c, b.phieu_nhap_id, 'PN');
    if (pn.trang_thai !== 'hoan_thanh') throw vuong('Chỉ trả hàng của phiếu nhập đã hoàn thành');
    const ncc = await kiemDoiTac(t, c, pn.doi_tac_id, 'ncc');
    const tl = await docThietLap(t);
    const ma = await layMa(t, 'TN');
    const goc = new Map((await t.q<BangDong>('select * from chung_tu_dong where chung_tu_id = $1', [pn.id])).map((d) => [d.id, d]));
    if (new Set(b.dong.map((d) => d.dong_goc_id)).size !== b.dong.length) throw sai('Một dòng phiếu nhập bị nhập hai lần');
    if (b.dong.some((d) => !goc.has(d.dong_goc_id))) throw sai('Hàng trả không có trong phiếu nhập');
    const daThue = await thueDaTra(t, pn.id);
    const dv = await layDonVi(
      t,
      b.dong.map((d) => goc.get(d.dong_goc_id)!.don_vi_id),
    );
    const dong = b.dong.map((d) => {
      const g = goc.get(d.dong_goc_id)!;
      const con = docThapPhan(g.so_luong, 3) - docThapPhan(g.so_da_tra, 3);
      const sl = nghin(d.so_luong);
      if (sl > con) throw vuong(`${dv.get(g.don_vi_id)!.ten_hang} chỉ còn được trả ${Number(con) / 1000}`);
      const mua = docThapPhan(g.so_luong, 3);
      const tra = g.thanh_tien - g.giam_phan_bo;
      const tienTra = tienTraDong({ thu: tra, daTra: g.tien_da_tra, mua: g.so_luong, con: ghiThapPhan(con, 3) }, d.so_luong);
      return {
        g,
        sl: d.so_luong,
        gia: Number(chiaTron(BigInt(tra) * 1000n, mua)),
        tien: tienTra,
        tienThue: thueTraDong({ thue: g.tien_thue, daThue: daThue.get(g.id) ?? 0, ma: g.thue }, tienTra, sl === con),
      };
    });
    const tong = dong.reduce((a, d) => a + d.tien, 0);
    const truNo = ncc ? Math.min(Math.max(ncc.no, 0), tong) : 0;
    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap,
      loai: 'TN',
      ma,
      trang_thai: 'hoan_thanh',
      chi_nhanh_id: c.cn,
      doi_tac_id: ncc?.id,
      goc_id: pn.id,
      nguoi_tao_id: c.nd.id,
      nguoi_lam_id: await nguoiLam(t, c, b.nguoi_lam_id),
      tien_hang: tong,
      tien_thue: dong.reduce((a, d) => a + d.tienThue, 0),
      tong,
      da_tra: tong - truNo,
      tru_no: truNo,
      ghi_chu: b.ghi_chu,
    });
    const bang = await khoaTon(t, c.cn, hangKho(dv.values()));
    for (const [i, d] of dong.entries()) {
      const u = dv.get(d.g.don_vi_id)!;
      const von = await xuatHang(t, bang, u, {
        chiNhanh: c.cn,
        loai: 'tra_nhap',
        id,
        ma,
        sl: -coBan(d.sl, d.g.quy_doi),
        giaGd: d.gia,
        choAm: tl.cho_ban_am,
      });
      const dongId = randomUUID();
      await chen(t, 'chung_tu_dong', {
        id: dongId,
        chung_tu_id: id,
        thu_tu: i,
        hang_hoa_id: u.hang_hoa_id,
        don_vi_id: u.id,
        ten_don_vi: d.g.ten_don_vi,
        quy_doi: d.g.quy_doi,
        so_luong: d.sl,
        don_gia: d.gia,
        thanh_tien: d.tien,
        thue: d.g.thue,
        tien_thue: d.tienThue,
        gia_tri_von: ghiThapPhan(von, 4),
        dong_goc_id: d.g.id,
      });
      await traLo(t, { cn: c.cn, chungTu: id, dong: dongId }, u, d.g.id, coBan(d.sl, d.g.quy_doi), b.dong[i]!.lo, 1);
      await t.q('update chung_tu_dong set so_da_tra = so_da_tra + $2, tien_da_tra = tien_da_tra + $3 where id = $1', [d.g.id, d.sl, d.tien]);
    }
    if (ncc && truNo) await ghiNo(t, { doiTac: ncc.id, loai: 'tra_nhap', soTien: -truNo, chungTu: id, ma });
    if (tong > truNo)
      await ghiQuy(t, {
        chiNhanh: c.cn,
        chieu: 'thu',
        soTien: tong - truNo,
        loai: 'tra_nhap',
        phuongThuc: b.phuong_thuc,
        taiKhoan: b.tai_khoan_id,
        doiTac: ncc?.id,
        nguoi: ncc?.ten ?? '',
        chungTu: id,
        dienGiai: `Trả hàng nhập ${ma}`,
        nguoiTao: c.nd.id,
      });
    await nhatKy(t, c, 'tra_nhap', `Trả hàng nhập ${ma} của phiếu ${pn.ma}, ${tien(tong)}`, id);
    return { id, ma };
  });
}

// ---------------------------------------------------------------- hủy

/** `sua`: hủy để ghi lại hóa đơn đã sửa, nên voucher tặng kèm còn để đó cho hóa đơn mới nhận. */
async function huyTrong(t: Tx, c: NguCanh, ct: BangChungTu, choAm: boolean, lyDo: string, sua = false) {
  if (ct.trang_thai === 'huy') throw vuong(`${ct.ma} đã hủy rồi`);
  if (ct.trang_thai === 'tam') {
    if (ct.nguoi_tao_id !== c.nd.id) can(c, 'chung_tu.huy');
  } else {
    can(c, 'chung_tu.huy', 'Bạn không có quyền hủy hoặc sửa chứng từ đã hoàn thành');
    if (ct.trang_thai === 'da_nhan') throw vuong('Hàng đã nhận, không hủy phiếu chuyển được. Hãy lập phiếu chuyển ngược lại');
    const [con] = await t.q<{ ma: string }>(`select ma from chung_tu where goc_id = $1 and trang_thai <> 'huy' limit 1`, [ct.id]);
    if (con) throw vuong(`${ct.ma} đã có phiếu ${con.ma}. Hủy phiếu đó trước`);
    const [giao] =
      ct.loai === 'HD' ? await t.q<{ trang_thai: string }>('select trang_thai from giao_hang where chung_tu_id = $1 for update', [ct.id]) : [];
    if (giao?.trang_thai === 'da_giao') throw vuong(`${ct.ma} đã giao xong. Đổi trạng thái giao hàng về Đang giao trước khi hủy`);
    // Đơn bị hoàn thì giữ chữ Đã hoàn, để còn biết vì sao hủy.
    if (giao && giao.trang_thai !== 'da_hoan') await t.q(`update giao_hang set trang_thai = 'huy', sua_luc = now() where chung_tu_id = $1`, [ct.id]);
    await khoaNhieuDoiTac(t, [ct.doi_tac_id]);
    if (ct.loai === 'HD') await giuVoucher(t, ct, sua);
    await daoChungTu(t, ct, c.nd.id, choAm);
    if (ct.loai === 'TH' || ct.loai === 'TN') {
      await t.q(
        `update chung_tu_dong g set so_da_tra = g.so_da_tra - d.so_luong, tien_da_tra = g.tien_da_tra - d.thanh_tien
                   from chung_tu_dong d where d.chung_tu_id = $1 and g.id = d.dong_goc_id`,
        [ct.id],
      );
    }
    // Hóa đơn, phiếu nhập giao từ đơn đặt: trả lại số chưa giao và tiền cọc cho đơn.
    if ((ct.loai === 'HD' || ct.loai === 'PN') && ct.goc_id) {
      await t.q(
        'update chung_tu_dong g set so_da_tra = g.so_da_tra - d.so_luong from chung_tu_dong d where d.chung_tu_id = $1 and g.id = d.dong_goc_id',
        [ct.id],
      );
      await t.q('update chung_tu set coc_con = coc_con + $2 where id = $1', [ct.goc_id, ct.tru_coc]);
      await capNhatDon(t, ct.goc_id);
    }
    if (ct.loai === 'HD') await t.q('update voucher set chung_tu_id = null where chung_tu_id = $1', [ct.id]);
  }
  await t.q(`update chung_tu set trang_thai = 'huy', huy_luc = now(), huy_boi_id = $2, huy_ly_do = $3, coc_con = 0 where id = $1`, [
    ct.id,
    c.nd.id,
    lyDo,
  ]);
  await huyCuaKhach(t, ct);
  await nhatKy(t, c, 'huy', `Hủy ${ct.ma}, ${tien(ct.tong)}${lyDo ? `. Lý do: ${lyDo}` : ''}`, ct.id);
}

/** Hủy một chứng từ trong giao dịch đang mở. Khóa chứng từ gốc trước, cùng thứ tự với lúc lập phiếu trả. */
export async function huyMot(t: Tx, c: NguCanh, id: string, lyDo: string): Promise<KetQuaLap> {
  const [xem] = await t.q<{ goc_id: string | null }>('select goc_id from chung_tu where id = $1', [id]);
  if (xem?.goc_id) await t.q('select 1 from chung_tu where id = $1 for update', [xem.goc_id]);
  const ct = await khoaChungTu(t, c, id);
  canPhieuMinh(c, ct);
  await huyTrong(t, c, ct, (await docThietLap(t)).cho_ban_am, lyDo);
  return { id, ma: ct.ma };
}
export const huyChungTu = (c: NguCanh, id: string, lyDo: string) => motLan(c, (t) => huyMot(t, c, id, lyDo));
