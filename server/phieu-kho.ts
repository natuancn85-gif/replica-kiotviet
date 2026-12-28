// Phiếu chỉ đụng kho, không có tiền: kiểm kho, xuất hủy, chuyển hàng, sản xuất, nhận hàng chuyển.
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { chiaTron, docThapPhan, ghiThapPhan, nghin } from '../shared/tinh.ts';
import type { BangChungTu, BangDong, Tx } from './db.ts';
import { soatKiemKho } from './kiem-kho.ts';
import { demLo, nhanLo, nhapLo, xuatLo } from './lo.ts';
import { Loi, sai, vuong } from './loi.ts';
import { can, docThietLap, motLan, type NguCanh, nhatKy, tien } from './ngu-canh.ts';
import {
  chen,
  chiHangKho,
  coBan,
  daGhi,
  ghiTp,
  hangKho,
  type KetQuaLap,
  lamTp,
  lapTam,
  layDonVi,
  le3,
  luuTp,
  moPhieu,
  nhieuDong,
  xuatHang,
  zChu,
  zDong,
  zId,
  zLoNhap,
  zLoXuat,
} from './phieu-chung.ts';
import { nguoiLam } from './quay.ts';
import { type BangTon, ghiKho, khoaTon } from './so-cai.ts';

const zPhieuKho = z.object({ khoa_lap: zId, id: zId.nullish(), hoan_thanh: z.boolean(), ghi_chu: zChu, nguoi_lam_id: zId.nullish() });
export const zKiem = zPhieuKho.extend({
  dong: nhieuDong(
    z.object({
      don_vi_id: zId,
      so_luong: z.coerce.number().min(0).max(1_000_000),
      ton_luc_dem: z.coerce.number<number>(),
      ton_xac_nhan: z.number().nullish(),
      ghi_chu: zChu,
      lo: zLoNhap,
    }),
  ),
});
export const zXuat = zPhieuKho.extend({
  /** Xuất dùng nội bộ: kho và giá vốn đi như xuất hủy, chỉ khác danh sách, lý do và người nhận. */
  loai_xuat: z.enum(['', 'noi_bo']).default(''),
  nguoi_nhan: z.string().trim().max(200).default(''),
  /** Xuất phụ tùng cho phiếu sửa chữa này. Không gửi thì phiếu tạm giữ phiếu sửa đang ghi. */
  sua_chua_id: zId.nullish(),
  ly_do: z.string().trim().min(1, 'Phải ghi lý do xuất').max(500),
  dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true }).extend({ lo: zLoXuat })),
});
export const zSanXuat = zPhieuKho.extend({ dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true }).extend({ lo: zLoNhap })) });
export const zChuyen = zPhieuKho.extend({
  chi_nhanh_den_id: zId,
  dong: nhieuDong(zDong.pick({ don_vi_id: true, so_luong: true, ghi_chu: true }).extend({ lo: zLoXuat })),
});

type PhieuKho = { loai: 'KK' | 'XH' | 'CH'; b: z.infer<typeof zKiem> | z.infer<typeof zXuat> | z.infer<typeof zChuyen> };
const TEN: Record<string, string> = { KK: 'Kiểm kho', XH: 'Xuất hủy', CH: 'Chuyển hàng', noi_bo: 'Xuất dùng nội bộ' };

/** Phụ tùng chỉ xuất cho phiếu sửa chữa của chi nhánh này và chưa hủy. Khóa phiếu sửa để không ai hủy nó đúng lúc đang xuất. */
async function soatPhieuSua(t: Tx, c: NguCanh, id: string | null, loaiXuat: string) {
  if (!id) return;
  if (loaiXuat !== 'noi_bo') throw sai('Phụ tùng sửa chữa phải xuất bằng phiếu xuất dùng nội bộ');
  const [s] = await t.q<{ ma: string; trang_thai: string }>('select ma, trang_thai from sua_chua where id = $1 and chi_nhanh_id = $2 for share', [
    id,
    c.cn,
  ]);
  if (!s) throw sai('Không thấy phiếu sửa chữa này ở chi nhánh này');
  if (s.trang_thai === 'huy') throw vuong(`Phiếu sửa chữa ${s.ma} đã hủy nên không xuất phụ tùng cho phiếu đó được`);
}

export function phieuKho(c: NguCanh, { loai, b }: PhieuKho): Promise<KetQuaLap> {
  can(c, loai === 'KK' ? 'kho.kiem' : loai === 'XH' ? 'kho.xuat_huy' : 'kho.chuyen');
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: một giao dịch gồm các bước kiểm rồi ghi nối tiếp; các nhánh là luật nghiệp vụ, tách ra sẽ phải chuyền cả chục biến
  return motLan(c, async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const { ma, cu: tam } = await moPhieu(t, c, loai, b);
    const loaiXuat = 'loai_xuat' in b ? b.loai_xuat : '';
    if (tam && tam.loai_xuat !== loaiXuat)
      throw sai(`${ma} là phiếu ${(TEN[tam.loai_xuat] ?? TEN[loai]!).toLowerCase()}. Hãy mở đúng màn hình để làm tiếp`);
    const suaChua = ('sua_chua_id' in b ? b.sua_chua_id : tam?.sua_chua_id) ?? null;
    await soatPhieuSua(t, c, suaChua, loaiXuat);
    const dv = await layDonVi(
      t,
      b.dong.map((d) => d.don_vi_id),
    );
    chiHangKho(dv.values());
    if (loai === 'KK' && new Set([...b.dong].map((d) => dv.get(d.don_vi_id)!.hang_hoa_id)).size !== b.dong.length)
      throw sai('Một hàng chỉ kiểm một dòng');
    const den = 'chi_nhanh_den_id' in b ? b.chi_nhanh_den_id : null;
    if (den === c.cn) throw sai('Chi nhánh nhận phải khác chi nhánh gửi');
    if (den && !(await t.q('select 1 from chi_nhanh where id = $1 and hoat_dong', [den])).length) throw sai('Chi nhánh nhận không hoạt động');
    const tl = await docThietLap(t);
    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap,
      loai,
      ma,
      trang_thai: !b.hoan_thanh ? 'tam' : loai === 'CH' ? 'dang_chuyen' : 'hoan_thanh',
      chi_nhanh_id: c.cn,
      chi_nhanh_den_id: den,
      ...lapTam(tam),
      nguoi_tao_id: c.nd.id,
      nguoi_lam_id: await nguoiLam(t, c, b.nguoi_lam_id, tam?.nguoi_lam_id),
      loai_xuat: loaiXuat,
      nguoi_nhan: loaiXuat && 'nguoi_nhan' in b ? b.nguoi_nhan : '',
      sua_chua_id: suaChua,
      ly_do: 'ly_do' in b ? b.ly_do : '',
      ghi_chu: b.ghi_chu,
    });
    const bang = b.hoan_thanh ? await khoaTon(t, c.cn, hangKho(dv.values())) : new Map();
    if (loai === 'KK' && b.hoan_thanh)
      await soatKiemKho(
        t,
        c.cn,
        bang,
        (b as z.infer<typeof zKiem>).dong.map((d) => {
          const u = dv.get(d.don_vi_id)!;
          return { donVi: u.id, hang: u.hang_hoa_id, ten: u.ten_hang, dem: d.ton_luc_dem, xacNhan: d.ton_xac_nhan };
        }),
      );
    let tong = 0n;
    for (const [i, d] of b.dong.entries()) {
      const u = dv.get(d.don_vi_id)!;
      const dem = 'ton_luc_dem' in d ? nghin(d.ton_luc_dem as number) : null;
      const sl = dem === null ? -coBan(d.so_luong, u.quy_doi) : coBan(d.so_luong, u.quy_doi) - dem;
      let von = 0n;
      if (b.hoan_thanh) {
        von = await xuatHang(t, bang, u, {
          chiNhanh: c.cn,
          loai: loai === 'KK' ? 'kiem_kho' : loai === 'XH' ? 'xuat_huy' : 'chuyen_di',
          id,
          ma,
          sl,
          choAm: loai === 'KK' || tl.cho_ban_am,
        });
        if (loai === 'KK' && sl < 0n) von = -von;
        tong += von;
      }
      const dongId = randomUUID();
      await chen(t, 'chung_tu_dong', {
        id: dongId,
        lo_tam: b.hoan_thanh || !d.lo ? null : JSON.stringify(d.lo),
        chung_tu_id: id,
        thu_tu: i,
        hang_hoa_id: u.hang_hoa_id,
        don_vi_id: u.id,
        ten_don_vi: u.ten,
        quy_doi: u.quy_doi,
        so_luong: d.so_luong,
        gia_tri_von: ghiThapPhan(von, 4),
        ton_luc_dem: dem === null ? null : ghiThapPhan(dem, 3),
        ghi_chu: d.ghi_chu,
      });
      const cho = { cn: c.cn, chungTu: id, dong: dongId };
      if (b.hoan_thanh && loai === 'KK') await demLo(t, cho, u, bang.get(u.hang_hoa_id)!.sl, sl, d.lo as z.infer<typeof zLoNhap>);
      else if (b.hoan_thanh) await xuatLo(t, cho, u, -sl, d.lo as z.infer<typeof zLoXuat>, 'xuat');
    }
    const giaTri = Number(chiaTron(tong, 10000n));
    await t.q('update chung_tu set tong = $2, tien_hang = $2 where id = $1', [id, giaTri]);
    await nhatKy(
      t,
      c,
      loai,
      `${b.hoan_thanh ? '' : 'Lưu tạm '}${TEN[loaiXuat] ?? TEN[loai]} ${ma}, ${b.dong.length} mặt hàng${b.hoan_thanh ? `, giá trị ${tien(giaTri)}` : ''}`,
      b.hoan_thanh ? id : undefined,
    );
    return { id, ma };
  });
}

/** Sản xuất: trừ thành phần, cộng thành phẩm; giá vốn thành phẩm bằng tổng giá vốn thành phần đã dùng. */
export function sanXuat(c: NguCanh, b: z.infer<typeof zSanXuat>): Promise<KetQuaLap> {
  can(c, 'kho.san_xuat');
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: một giao dịch gồm các bước kiểm rồi ghi nối tiếp; các nhánh là luật nghiệp vụ, tách ra sẽ phải chuyền cả chục biến
  return motLan(c, async (t) => {
    const cu = await daGhi(t, c, b.khoa_lap);
    if (cu) return cu;
    const { ma, cu: tam } = await moPhieu(t, c, 'SX', b);
    const dv = await layDonVi(
      t,
      b.dong.map((d) => d.don_vi_id),
    );
    for (const u of dv.values()) if (!u.san_xuat || !u.tp.length) throw sai(`${u.ten_hang} chưa khai báo thành phần để sản xuất`);
    const tl = await docThietLap(t);
    const id = await chen(t, 'chung_tu', {
      khoa_lap: b.khoa_lap,
      loai: 'SX',
      ma,
      trang_thai: b.hoan_thanh ? 'hoan_thanh' : 'tam',
      chi_nhanh_id: c.cn,
      ...lapTam(tam),
      nguoi_tao_id: c.nd.id,
      nguoi_lam_id: await nguoiLam(t, c, b.nguoi_lam_id, tam?.nguoi_lam_id),
      ghi_chu: b.ghi_chu,
    });
    const bang = b.hoan_thanh
      ? await khoaTon(
          t,
          c.cn,
          [...dv.values()].flatMap((d) => [d.hang_hoa_id, ...d.tp.map((p) => p.hang_hoa_id)]),
        )
      : new Map();
    let tong = 0n;
    for (const [i, d] of b.dong.entries()) {
      const u = dv.get(d.don_vi_id)!;
      const sl = coBan(d.so_luong, u.quy_doi);
      const tp = b.hoan_thanh ? lamTp(u, sl) : [];
      const o = { chiNhanh: c.cn, loai: 'san_xuat', id, ma, choAm: tl.cho_ban_am };
      const von = await ghiTp(t, bang, tp, o, -1n);
      if (b.hoan_thanh) await xuatHang(t, bang, u, { ...o, sl, giaTri: von });
      tong += von;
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
        gia_tri_von: ghiThapPhan(von, 4),
        ghi_chu: d.ghi_chu,
      });
      if (!b.hoan_thanh) continue;
      const cho = { cn: c.cn, chungTu: id, dong: dongId };
      await luuTp(t, dongId, tp);
      for (const p of tp) await xuatLo(t, cho, p, p.sl, null, 'ban');
      await nhapLo(t, cho, u, sl, d.lo);
    }
    const giaTri = Number(chiaTron(tong, 10000n));
    await t.q('update chung_tu set tong = $2, tien_hang = $2 where id = $1', [id, giaTri]);
    await nhatKy(
      t,
      c,
      'san_xuat',
      `${b.hoan_thanh ? 'Sản xuất' : 'Lưu tạm phiếu sản xuất'} ${ma}, ${[...dv.values()].map((u) => u.ten_hang).join(', ')}${b.hoan_thanh ? `, giá trị ${tien(giaTri)}` : ''}`,
      b.hoan_thanh ? id : undefined,
    );
    return { id, ma };
  });
}

export const zNhanHang = z.object({
  /** Chỉ cần gửi dòng nhận thiếu. Hàng theo lô, serial nhận thiếu thì ghi rõ lô nào đã tới, theo đơn vị cơ bản. */
  dong: z
    .array(z.object({ id: zId, sl_nhan: z.number().min(0).max(1_000_000).refine(le3, 'tối đa 3 số lẻ'), lo: zLoXuat }))
    .max(1000)
    .default([]),
});
type DongChuyen = BangDong & { ten: string; theo_doi: string };

/** Số nhận của từng dòng phiếu chuyển, lấy đúng bằng số gửi khi không ghi gì. */
function soNhan(dong: DongChuyen[], b: z.infer<typeof zNhanHang>) {
  const gui = new Map(b.dong.map((d) => [d.id, d]));
  if (gui.size !== b.dong.length) throw sai('Một dòng bị nhập hai lần');
  const cua = new Set(dong.map((d) => d.id));
  if (b.dong.some((d) => !cua.has(d.id))) throw sai('Hàng nhận không có trong phiếu chuyển');
  return dong.map((d) => {
    const g = gui.get(d.id);
    const nhan = g ? nghin(g.sl_nhan) : nghin(d.so_luong);
    const di = nghin(d.so_luong);
    if (nhan > di) throw sai(`${d.ten}: số nhận lớn hơn số đã gửi (${Number(d.so_luong)})`);
    const von = docThapPhan(d.gia_tri_von, 4);
    const vonNhan = nhan === di ? von : chiaTron(von * nhan, di);
    const slDi = coBan(d.so_luong, d.quy_doi);
    const slNhan = nhan === di ? slDi : coBan(ghiThapPhan(nhan, 3), d.quy_doi);
    return { d, nhan, thieu: nhan !== di, slNhan, slTra: slDi - slNhan, vonNhan, vonTra: von - vonNhan, lo: g?.lo };
  });
}

/**
 * R13: chi nhánh nhận xác nhận. Nhận đủ thì đúng số lượng và giá trị đã gửi.
 * Nhận thiếu: phần thiếu quay về kho nơi gửi ngay trong giao dịch này, đúng giá vốn lúc gửi, nên tổng hai kho không mất đồng nào.
 */
export function nhanHang(c: NguCanh, id: string, b: z.infer<typeof zNhanHang>): Promise<KetQuaLap> {
  can(c, 'kho.chuyen');
  return motLan(c, async (t) => {
    const [ct] = await t.q<BangChungTu>('select * from chung_tu where id = $1 for update', [id]);
    if (ct?.loai !== 'CH' || ct.chi_nhanh_den_id !== c.cn) throw new Loi(404, 'Không thấy phiếu chuyển tới chi nhánh này');
    if (ct.trang_thai === 'da_nhan') return { id, ma: ct.ma, da_co: true as const };
    if (ct.trang_thai !== 'dang_chuyen') throw vuong('Phiếu này không ở trạng thái đang chuyển');
    const dong = soNhan(
      await t.q<DongChuyen>(
        'select d.*, h.ten, h.theo_doi from chung_tu_dong d join hang_hoa h on h.id = d.hang_hoa_id where chung_tu_id = $1 order by thu_tu',
        [id],
      ),
      b,
    );
    const thieu = dong.filter((d) => d.thieu);
    // Khóa kho theo thứ tự mã chi nhánh, cùng thứ tự với lúc hủy phiếu.
    const bang = new Map<string, BangTon>();
    for (const [cn, ds] of [[c.cn, dong] as const, [ct.chi_nhanh_id, thieu] as const].sort(([x], [y]) => (x < y ? -1 : 1)))
      bang.set(
        cn,
        await khoaTon(
          t,
          cn,
          ds.map((x) => x.d.hang_hoa_id),
        ),
      );
    const vao = (cn: string, d: DongChuyen, sl: bigint, giaTri: bigint) =>
      sl
        ? ghiKho(t, bang.get(cn)!, {
            chiNhanh: cn,
            hang: d.hang_hoa_id,
            ten: d.ten,
            loai: 'chuyen_den',
            chungTu: id,
            ma: ct.ma,
            sl,
            giaTri,
            choAm: true,
          })
        : 0n;
    for (const x of dong) {
      await vao(c.cn, x.d, x.slNhan, x.vonNhan);
      await vao(ct.chi_nhanh_id, x.d, x.slTra, x.vonTra);
      if (x.thieu) await t.q('update chung_tu_dong set sl_nhan = $2 where id = $1', [x.d.id, ghiThapPhan(x.nhan, 3)]);
    }
    await nhanLo(
      t,
      ct,
      c.cn,
      thieu.map((x) => ({
        dong: x.d.id,
        hang: { hang_hoa_id: x.d.hang_hoa_id, ten_hang: x.d.ten, theo_doi: x.d.theo_doi },
        sl: x.slNhan,
        tra: x.slTra,
        chon: x.lo,
      })),
    );
    await t.q(`update chung_tu set trang_thai = 'da_nhan', nhan_luc = now(), nhan_boi_id = $2 where id = $1`, [id, c.nd.id]);
    const lech = thieu.map((x) => `${x.d.ten} nhận ${Number(ghiThapPhan(x.nhan, 3))}/${Number(x.d.so_luong)} ${x.d.ten_don_vi}`).join('; ');
    await nhatKy(
      t,
      c,
      'nhan_hang',
      `Nhận hàng chuyển ${ct.ma}, ${dong.length} mặt hàng${lech ? `. Nhận thiếu, phần thiếu trả lại kho gửi: ${lech}`.slice(0, 1500) : ''}`,
      id,
    );
    return { id, ma: ct.ma };
  });
}
