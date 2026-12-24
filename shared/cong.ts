// Tính công và lương. Máy chủ dùng để ghi, màn hình dùng để hiện trước. Tiền làm tròn đến đồng ở từng khoản.
import { beHon, chiaTron, nghin, phanTram } from './tinh.ts';

export interface CaTruc {
  bat_dau: string;
  ket_thuc: string;
  cong: number | string;
}
export interface NguongCong {
  muon_tu: number;
  som_tu: number;
  them_tu: number;
  gio_chuan: number;
}
export type LoaiCong = 'lam' | 'phep' | 'nghi';
const phut = (g: string) => Number(g.slice(0, 2)) * 60 + Number(g.slice(3, 5));

export interface KetQuaCong {
  cong: number;
  phut_lam: number;
  phut_muon: number;
  phut_som: number;
  phut_them: number;
}
/** Một lần chấm. Ca có giờ kết thúc nhỏ hơn giờ bắt đầu là ca qua đêm. Không ghi giờ vào, ra thì coi như làm đúng ca. */
export function tinhCong(
  loai: LoaiCong,
  ca: CaTruc | null,
  vao: string | null | undefined,
  ra: string | null | undefined,
  n: NguongCong,
): KetQuaCong {
  const cong = loai === 'nghi' ? 0 : ca ? Number(ca.cong) : 1;
  const rong = { cong, phut_lam: 0, phut_muon: 0, phut_som: 0, phut_them: 0 };
  if (loai === 'nghi') return rong;
  const chuan = n.gio_chuan * 60;
  if (!ca) {
    if (loai === 'phep' || !vao || !ra) return { ...rong, phut_lam: Math.round(chuan) };
    const lam = (phut(ra) - phut(vao) + 1440) % 1440;
    const them = lam - chuan;
    return { ...rong, phut_lam: Math.min(lam, chuan), phut_them: them > 0 && them >= n.them_tu ? them : 0 };
  }
  const dau = phut(ca.bat_dau);
  const cuoi = phut(ca.ket_thuc) + (phut(ca.ket_thuc) <= dau ? 1440 : 0);
  if (loai === 'phep') return { ...rong, phut_lam: cuoi - dau };
  // Giờ gần ca nhất: ca đêm 22:00, vào lúc 00:30 là muộn 150 phút chứ không phải sớm 21 giờ.
  const gan = (g: string, moc: number) => [phut(g), phut(g) + 1440, phut(g) - 1440].reduce((a, b) => (Math.abs(b - moc) < Math.abs(a - moc) ? b : a));
  const v = vao ? gan(vao, dau) : dau;
  const r = ra ? gan(ra, cuoi) : cuoi;
  const muon = v - dau;
  const som = cuoi - r;
  // Vào sau giờ hết ca thì làm thêm tính từ lúc vào, không tính quãng chưa có mặt.
  const them = r - Math.max(cuoi, v);
  return {
    cong,
    phut_lam: Math.max(0, Math.min(r, cuoi) - Math.max(v, dau)),
    phut_muon: muon > n.muon_tu ? muon : 0,
    phut_som: som > n.som_tu ? som : 0,
    phut_them: them > 0 && them >= n.them_tu ? them : 0,
  };
}

export interface MucLuong {
  loai_luong: 'cong' | 'gio' | 'ca' | 'thang';
  muc_luong: number;
  he_so_them: number;
  hoa_hong: number | string;
  phu_cap: { ten: string; kieu: 'thang' | 'cong'; so: number }[];
  giam_tru: { ten: string; kieu: 'thang' | 'lan_muon' | 'phut_muon'; so: number }[];
  thuong_muc: { tu: number; thuong: number }[];
}
export interface LanCham {
  ngay: string;
  loai: LoaiCong;
  cong: number;
  phut_lam: number;
  phut_muon: number;
  phut_som: number;
  phut_them: number;
  ca_id: string | null;
  /** Số công của trọn ca lúc chấm. Trống là chấm chung cả ngày, trọn ngày là 1 công. */
  cong_ca?: number | null;
}
export interface BanCua {
  doanh_thu: number;
  so_luong: number;
  hang_hoa_id: string | null;
  nhom_id: string | null;
  /** Nhóm của hàng rồi các nhóm cha, từ gần tới xa. Không có thì chỉ xét `nhom_id`. */
  nhom_tren?: string[];
}
export interface BangHoaHong {
  muc_chung: number | string;
  dong: { nhom_id: string | null; hang_hoa_id: string | null; kieu: 'phan_tram' | 'tien'; muc: number | string }[];
}

/** Hoa hồng: mức riêng của hàng, rồi mức của nhóm gần nhất, rồi mức chung. Không có bảng thì theo % của nhân viên. */
export function tinhHoaHong(ban: BanCua[], bang: BangHoaHong | null, pt: number) {
  if (!bang) {
    const dt = ban.reduce((a, b) => a + b.doanh_thu, 0);
    return dt > 0 ? phanTram(dt, pt) : 0;
  }
  // Cộng bằng số nguyên, đơn vị 1/100.000 đồng, chỉ làm tròn một lần ở cuối.
  const tram = (m: number | string) => BigInt(Math.round(Number(m) * 100));
  let tong = 0n;
  for (const b of ban) {
    const nhom = (b.nhom_tren ?? [b.nhom_id]).find((n) => n && bang.dong.some((d) => d.nhom_id === n));
    const m = bang.dong.find((d) => d.hang_hoa_id && d.hang_hoa_id === b.hang_hoa_id) ?? bang.dong.find((d) => nhom && d.nhom_id === nhom);
    tong += m?.kieu === 'tien' ? tram(m.muc) * nghin(b.so_luong) : BigInt(b.doanh_thu) * tram(m?.muc ?? bang.muc_chung) * 10n;
  }
  return tong > 0n ? Number(chiaTron(tong, 100_000n)) : 0;
}

/** Vì sao ra tiền làm thêm, để ghi lên phiếu lương. Lưu cùng bảng lương lúc chốt, nên sau này đổi giờ chuẩn hay ngày lễ thì phiếu cũ vẫn đúng. */
export interface CachThem {
  /** Tiền một giờ thường, đồng, tới 2 số lẻ. */
  mot_gio: number;
  /** % của giờ làm thêm so với giờ thường. */
  he_so_them: number;
  gio_chuan: number;
  cong_chuan: number;
  /** Số phút làm thêm, gom theo hệ số ngày lễ; 1 là ngày thường. */
  phut: { phut: number; he_so_le: number }[];
}
export interface KetQuaLuong {
  cong: number;
  gio: number;
  so_ca: number;
  luong_chinh: number;
  lam_them: number;
  phu_cap: number;
  thuong_muc: number;
  giam_tru: number;
  chi_tiet: { ten: string; so: number }[];
  /** Trống khi không có giờ làm thêm. */
  cach_them: CachThem | null;
}
/** `noi_tra`: lương tháng, phụ cấp tháng, giảm trừ tháng chỉ tính ở chi nhánh trả lương, để người làm hai nơi không nhận hai lần. */
export function tinhLuong(
  m: MucLuong,
  cham: LanCham[],
  doanhThu: number,
  o: { gio_chuan: number; cong_chuan: number; ngay_le: { ngay: string; he_so: number }[]; noi_tra: boolean },
): KetQuaLuong {
  const le = new Map(o.ngay_le.map((n) => [n.ngay, n.he_so]));
  // Ngày lễ nhân hệ số chỉ khi đi làm thật. Công, hệ số, giờ chuẩn tính bằng phần nghìn để không có số lẻ nhị phân.
  const hs = (c: LanCham) => (c.loai === 'lam' ? nghin(le.get(c.ngay) ?? 1) : 1000n);
  const congK = cham.reduce((a, c) => a + nghin(c.cong), 0n);
  const duoc = cham.filter((c) => c.loai !== 'nghi');
  const tong = (f: (c: LanCham) => number) => duoc.reduce((a, c) => a + f(c), 0);
  const tongK = (f: (c: LanCham) => bigint) => duoc.reduce((a, c) => a + f(c), 0n);
  const phutLam = tong((c) => c.phut_lam);
  const muc = BigInt(m.muc_luong);
  const gioK = nghin(o.gio_chuan);
  const chuanK = nghin(o.cong_chuan || 26);
  /** Chấm chưa đủ công của ca thì trả đúng phần đã chấm; đủ hoặc hơn là một ca. Cộng bằng phân số, chỉ làm tròn ở cuối. */
  const ca = () => {
    let [tu, mau] = [0n, 1n];
    for (const c of duoc) {
      const du = nghin(c.cong_ca ?? 1);
      tu = tu * du + beHon(nghin(c.cong), du) * hs(c) * mau;
      mau *= du;
    }
    return chiaTron(tu * muc, mau * 1000n);
  };
  const thang = () => {
    // Lương tháng theo công chuẩn, cộng phần tăng thêm của ngày lễ. Mẫu số chung: 1.000.000 × công chuẩn.
    const nen = !o.noi_tra ? 0n : o.cong_chuan ? beHon(congK, chuanK) : chuanK;
    return chiaTron(muc * (nen * 1000n + tongK((c) => (hs(c) - 1000n) * nghin(c.cong))), 1000n * chuanK);
  };
  const chinh = {
    cong: () => chiaTron(tongK((c) => nghin(c.cong) * hs(c)) * muc, 1_000_000n),
    gio: () => chiaTron(tongK((c) => BigInt(c.phut_lam) * hs(c)) * muc, 60_000n),
    ca,
    thang,
  }[m.loai_luong]();
  /** Một giờ thường = mức lương chia cho số này (phần nghìn). */
  const chiaGio = { gio: 1000n, cong: gioK, ca: gioK, thang: (chuanK * gioK) / 1000n }[m.loai_luong];
  const phutThem = new Map<number, number>();
  for (const c of duoc) if (c.phut_them) phutThem.set(Number(hs(c)) / 1000, (phutThem.get(Number(hs(c)) / 1000) ?? 0) + c.phut_them);
  const lanMuon = duoc.filter((c) => c.phut_muon || c.phut_som).length;
  const phutMuon = tong((c) => c.phut_muon + c.phut_som);
  const ct: { ten: string; so: number }[] = [];
  const cong_ = (ds: { ten: string; so: number }[], dau: 1 | -1) =>
    ds.reduce((a, x) => (x.so ? (ct.push({ ten: x.ten, so: dau * x.so }), a + x.so) : a), 0);
  const phu_cap = cong_(
    m.phu_cap.map((p) => ({ ten: p.ten, so: p.kieu === 'thang' ? (o.noi_tra ? p.so : 0) : Number(chiaTron(BigInt(p.so) * congK, 1000n)) })),
    1,
  );
  const giam_tru = cong_(
    m.giam_tru.map((g) => ({
      ten: g.ten,
      so: g.kieu === 'thang' ? (o.noi_tra ? g.so : 0) : g.so * (g.kieu === 'lan_muon' ? lanMuon : phutMuon),
    })),
    -1,
  );
  const thuong_muc = [...m.thuong_muc].sort((a, b) => b.tu - a.tu).find((t) => doanhThu >= t.tu && t.tu > 0)?.thuong ?? 0;
  return {
    cong: Number(chiaTron(congK, 10n)) / 100,
    gio: Math.round((phutLam / 60) * 100) / 100,
    so_ca: duoc.length,
    luong_chinh: Number(chinh),
    // Làm thêm vào ngày lễ nhân cả hệ số ngày lễ.
    lam_them: Number(chiaTron(tongK((c) => BigInt(c.phut_them) * hs(c)) * muc * BigInt(m.he_so_them), 6000n * chiaGio)),
    phu_cap,
    thuong_muc,
    giam_tru,
    chi_tiet: ct,
    cach_them: phutThem.size
      ? {
          mot_gio: Number(chiaTron(muc * 100_000n, chiaGio)) / 100,
          he_so_them: m.he_so_them,
          gio_chuan: o.gio_chuan,
          cong_chuan: Number(chuanK) / 1000,
          phut: [...phutThem].map(([he_so_le, phut]) => ({ phut, he_so_le })).sort((a, b) => a.he_so_le - b.he_so_le),
        }
      : null,
  };
}

/** Lương nếu làm đủ mọi ca đã xếp. Chưa gồm hoa hồng, thưởng, làm thêm, tiền ứng: những khoản đó chưa biết trước. */
export function luongDuKien(
  m: MucLuong,
  ca: (CaTruc & { ngay: string; ca_id: string })[],
  o: NguongCong & { cong_chuan: number; ngay_le: { ngay: string; he_so: number }[]; noi_tra: boolean },
  tronThang: boolean,
) {
  const lam = ca.map((c): LanCham => ({ ngay: c.ngay, loai: 'lam', ...tinhCong('lam', c, null, null, o), ca_id: c.ca_id, cong_ca: Number(c.cong) }));
  // Xem một tuần thì khoản khoán cả tháng không chia ra được, nên để riêng chứ không cộng đủ tháng vào một tuần.
  const tinh = (k: { kieu: string }) => tronThang || k.kieu !== 'thang';
  const khoanLuong = m.loai_luong === 'thang' && !o.cong_chuan && m.muc_luong > 0;
  const l = tinhLuong({ ...m, phu_cap: m.phu_cap.filter(tinh), giam_tru: m.giam_tru.filter(tinh), thuong_muc: [] }, lam, 0, {
    ...o,
    noi_tra: o.noi_tra && (tronThang || !khoanLuong),
  });
  return {
    so_ca: ca.length,
    tong: l.luong_chinh + l.phu_cap - l.giam_tru,
    con_khoan_thang: !tronThang && o.noi_tra && (khoanLuong || [...m.phu_cap, ...m.giam_tru].some((k) => k.kieu === 'thang' && k.so > 0)),
  };
}

export type TinhTrangCong = 'dung_gio' | 'muon' | 'som' | 'thieu_gio' | 'chua_cham' | 'nghi';
interface Buoi {
  nhan_vien_id: string;
  ngay: string;
  ca_id: string | null;
}
export interface LuotCong extends Buoi {
  tt: TinhTrangCong[];
}
/** Mỗi buổi đã chấm hoặc đã xếp mà tới ngày: thuộc những tình trạng nào. Một buổi vừa muộn vừa về sớm thì có ở cả hai. */
export function gomLuot(
  lich: Buoi[],
  cham: (Buoi & { loai: LoaiCong; vao: string | null; ra: string | null; phut_muon: number; phut_som: number })[],
  homNay: string,
): LuotCong[] {
  const khoa = (b: Buoi, ca = b.ca_id) => `${b.nhan_vien_id} ${b.ngay} ${ca ?? ''}`;
  const co = new Set(cham.map((k) => khoa(k)));
  const ra: LuotCong[] = cham.map((k) => {
    const tt: TinhTrangCong[] = [];
    if (k.loai !== 'lam') tt.push('nghi');
    else {
      if (k.phut_muon) tt.push('muon');
      if (k.phut_som) tt.push('som');
      if (!k.vao !== !k.ra) tt.push('thieu_gio');
      if (!tt.length) tt.push('dung_gio');
    }
    return { nhan_vien_id: k.nhan_vien_id, ngay: k.ngay, ca_id: k.ca_id, tt };
  });
  // Đã chấm chung cả ngày thì các ca của ngày đó không còn là chưa chấm.
  for (const l of lich) if (l.ngay <= homNay && !co.has(khoa(l)) && !co.has(khoa(l, null))) ra.push({ ...l, tt: ['chua_cham'] });
  return ra;
}

/** Lãi tạm tính khi bán một đơn vị nhỏ nhất: giá bán trừ giá vốn trừ hoa hồng. */
export const laiMotDonVi = (gia_ban: number, gia_von: number, d: BangHoaHong['dong'][number]) =>
  gia_ban -
  gia_von -
  tinhHoaHong([{ doanh_thu: gia_ban, so_luong: 1, hang_hoa_id: d.hang_hoa_id, nhom_id: d.nhom_id }], { muc_chung: 0, dong: [d] }, 0);
