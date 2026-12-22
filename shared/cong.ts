// Tính công và lương. Máy chủ dùng để ghi, màn hình dùng để hiện trước. Tiền làm tròn đến đồng ở từng khoản.
import { phanTram } from './tinh.ts';

export interface CaTruc { bat_dau: string; ket_thuc: string; cong: number | string }
export interface NguongCong { muon_tu: number; som_tu: number; them_tu: number; gio_chuan: number }
export type LoaiCong = 'lam' | 'phep' | 'nghi';
const phut = (g: string) => Number(g.slice(0, 2)) * 60 + Number(g.slice(3, 5));

export interface KetQuaCong { cong: number; phut_lam: number; phut_muon: number; phut_som: number; phut_them: number }
/** Một lần chấm. Ca có giờ kết thúc nhỏ hơn giờ bắt đầu là ca qua đêm. Không ghi giờ vào, ra thì coi như làm đúng ca. */
export function tinhCong(loai: LoaiCong, ca: CaTruc | null, vao: string | null | undefined, ra: string | null | undefined, n: NguongCong): KetQuaCong {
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
  const them = r - cuoi;
  return { cong, phut_lam: Math.max(0, Math.min(r, cuoi) - Math.max(v, dau)), phut_muon: muon > n.muon_tu ? muon : 0, phut_som: som > n.som_tu ? som : 0, phut_them: them > 0 && them >= n.them_tu ? them : 0 };
}

export interface MucLuong {
  loai_luong: 'cong' | 'gio' | 'ca' | 'thang'; muc_luong: number; he_so_them: number; hoa_hong: number | string;
  phu_cap: { ten: string; kieu: 'thang' | 'cong'; so: number }[]; giam_tru: { ten: string; kieu: 'thang' | 'lan_muon' | 'phut_muon'; so: number }[]; thuong_muc: { tu: number; thuong: number }[];
}
export interface LanCham { ngay: string; loai: LoaiCong; cong: number; phut_lam: number; phut_muon: number; phut_som: number; phut_them: number; ca_id: string | null }
export interface BanCua { doanh_thu: number; so_luong: number; hang_hoa_id: string | null; nhom_id: string | null }
export interface BangHoaHong { muc_chung: number | string; dong: { nhom_id: string | null; hang_hoa_id: string | null; kieu: 'phan_tram' | 'tien'; muc: number | string }[] }

/** Hoa hồng: mức riêng của hàng, rồi mức của nhóm, rồi mức chung. Không có bảng thì theo % của nhân viên. */
export function tinhHoaHong(ban: BanCua[], bang: BangHoaHong | null, pt: number) {
  if (!bang) {
    const dt = ban.reduce((a, b) => a + b.doanh_thu, 0);
    return dt > 0 ? phanTram(dt, pt) : 0;
  }
  let tong = 0;
  for (const b of ban) {
    const m = bang.dong.find((d) => d.hang_hoa_id && d.hang_hoa_id === b.hang_hoa_id) ?? bang.dong.find((d) => d.nhom_id && d.nhom_id === b.nhom_id);
    tong += !m ? (b.doanh_thu * Number(bang.muc_chung)) / 100 : m.kieu === 'tien' ? Number(m.muc) * b.so_luong : (b.doanh_thu * Number(m.muc)) / 100;
  }
  return Math.max(0, Math.round(tong));
}

export interface KetQuaLuong { cong: number; gio: number; so_ca: number; luong_chinh: number; lam_them: number; phu_cap: number; thuong_muc: number; giam_tru: number; chi_tiet: { ten: string; so: number }[] }
/** `noi_tra`: lương tháng, phụ cấp tháng, giảm trừ tháng chỉ tính ở chi nhánh trả lương, để người làm hai nơi không nhận hai lần. */
export function tinhLuong(m: MucLuong, cham: LanCham[], doanhThu: number, o: { gio_chuan: number; cong_chuan: number; ngay_le: { ngay: string; he_so: number }[]; noi_tra: boolean }): KetQuaLuong {
  const le = new Map(o.ngay_le.map((n) => [n.ngay, n.he_so]));
  // Ngày lễ nhân hệ số chỉ khi đi làm thật.
  const hs = (c: LanCham) => (c.loai === 'lam' ? (le.get(c.ngay) ?? 1) : 1);
  const cong = cham.reduce((a, c) => a + c.cong, 0);
  const duoc = cham.filter((c) => c.loai !== 'nghi');
  const tong = (f: (c: LanCham) => number) => duoc.reduce((a, c) => a + f(c), 0);
  const phutLam = tong((c) => c.phut_lam);
  const congChuan = o.cong_chuan || 26;
  const gioLuong = { gio: m.muc_luong, cong: m.muc_luong / o.gio_chuan, ca: m.muc_luong / o.gio_chuan, thang: m.muc_luong / congChuan / o.gio_chuan }[m.loai_luong];
  const chinh = {
    cong: () => tong((c) => c.cong * hs(c)) * m.muc_luong,
    gio: () => tong((c) => (c.phut_lam * hs(c)) / 60) * m.muc_luong,
    ca: () => tong((c) => hs(c)) * m.muc_luong,
    thang: () => (!o.noi_tra ? 0 : o.cong_chuan ? (m.muc_luong * Math.min(cong, o.cong_chuan)) / o.cong_chuan : m.muc_luong) + tong((c) => (hs(c) - 1) * c.cong) * (m.muc_luong / congChuan),
  }[m.loai_luong]();
  const lanMuon = duoc.filter((c) => c.phut_muon || c.phut_som).length;
  const phutMuon = tong((c) => c.phut_muon + c.phut_som);
  const ct: { ten: string; so: number }[] = [];
  const cong_ = (ds: { ten: string; so: number }[], dau: 1 | -1) => ds.reduce((a, x) => (x.so ? (ct.push({ ten: x.ten, so: dau * x.so }), a + x.so) : a), 0);
  const phu_cap = cong_(m.phu_cap.map((p) => ({ ten: p.ten, so: p.kieu === 'thang' ? (o.noi_tra ? p.so : 0) : Math.round(p.so * cong) })), 1);
  const giam_tru = cong_(m.giam_tru.map((g) => ({ ten: g.ten, so: g.kieu === 'thang' ? (o.noi_tra ? g.so : 0) : Math.round(g.so * (g.kieu === 'lan_muon' ? lanMuon : phutMuon)) })), -1);
  const thuong_muc = [...m.thuong_muc].sort((a, b) => b.tu - a.tu).find((t) => doanhThu >= t.tu && t.tu > 0)?.thuong ?? 0;
  return { cong: Math.round(cong * 100) / 100, gio: Math.round((phutLam / 60) * 100) / 100, so_ca: duoc.length, luong_chinh: Math.round(chinh), lam_them: Math.round((tong((c) => c.phut_them) / 60) * gioLuong * (m.he_so_them / 100)), phu_cap, thuong_muc, giam_tru, chi_tiet: ct };
}
