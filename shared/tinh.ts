// Phép tính tiền và kho, dùng chung cho trình duyệt và máy chủ.
// Tiền là số nguyên đồng. Số lượng tối đa 3 số lẻ, tính nội bộ bằng phần nghìn.
// Giá trị kho và giá vốn tính bằng BigInt, đơn vị 1/10.000 đồng.

export const nghin = (sl: number | string): bigint => BigInt(Math.round(Number(sl) * 1000));

/** Chia làm tròn, nửa đơn vị thì ra xa số 0. */
export function chiaTron(a: bigint, b: bigint): bigint {
  if (b < 0n) return chiaTron(-a, -b);
  return a >= 0n ? (2n * a + b) / (2n * b) : -((-2n * a + b) / (2n * b));
}

/** R01: thành tiền trước giảm = làm tròn (SL × đơn giá). */
export const tienDong = (sl: number | string, donGia: number): number => Number(chiaTron(nghin(sl) * BigInt(donGia), 1000n));

/** Số tiền có phần lẻ (giá vốn 4 số lẻ của cơ sở dữ liệu) về đồng nguyên, tính bằng số nguyên lớn, nửa đồng thì ra xa số 0. */
export const veDong = (s: number | string): number => {
  const chu = typeof s === 'number' ? s.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 6 }) : s;
  return Number(chiaTron(docThapPhan(chu, 6), 1_000_000n));
};

/** Mã thuế suất GTGT. '' là chưa khai, KCT là không chịu thuế. */
export const THUE = ['', 'KCT', '0', '5', '8', '10'] as const;
export type Thue = (typeof THUE)[number];
/** Giá bán đã gồm thuế: tiền thuế nằm trong một số tiền, làm tròn tới đồng. */
export const thueTrong = (tien: number, ma: string): number => {
  const r = BigInt(/^\d+$/.test(ma) ? ma : 0);
  return Number(chiaTron(BigInt(tien) * r, 100n + r));
};

/** Đơn giá chưa thuế cộng thuế, ra đơn giá đã gồm thuế để ghi lên phiếu nhập. */
export const themThue = (gia: number, ma: string): number => {
  const r = BigInt(/^\d+$/.test(ma) ? ma : 0);
  return Number(chiaTron(BigInt(gia) * (100n + r), 100n));
};

/** % của một số tiền, làm tròn tới đồng. Phần trăm tối đa 2 số lẻ. */
export const phanTram = (tien: number, pt: number): number => Number(chiaTron(BigInt(tien) * BigInt(Math.round(pt * 100)), 10000n));

/** Giá mới theo công thức: giá gốc (tới 4 số lẻ) cộng thêm phần trăm hoặc số tiền, âm là giảm, rồi làm tròn tới `tron` đồng. */
export function giaCongThuc(goc: string | number, kieu: 'phan_tram' | 'tien', muc: number, tron: number): number {
  const g = docThapPhan(String(goc), 4);
  const moi = kieu === 'tien' ? g + BigInt(muc) * 10000n : chiaTron(g * BigInt(10000 + Math.round(muc * 100)), 10000n);
  return Number(chiaTron(moi, 10000n * BigInt(tron))) * tron;
}

/** R03: chia một số tiền xuống các dòng theo tỉ trọng; phần dư dồn vào dòng cuối có giá trị > 0. */
export function phanBo(tong: number, trong: number[]): number[] {
  const cong = trong.reduce((a, b) => a + BigInt(b), 0n);
  const kq = trong.map(() => 0);
  if (!tong || cong === 0n) return kq;
  const cuoi = trong.findLastIndex((x) => x > 0);
  let con = tong;
  trong.forEach((x, i) => {
    if (i === cuoi) return;
    // Không để làm tròn lên ăn hết phần của dòng cuối.
    const phan = Math.min(Number(chiaTron(BigInt(tong) * BigInt(x), cong)), con);
    kq[i] = phan;
    con -= phan;
  });
  kq[cuoi] = con;
  // Giảm gần hết tiền hàng: phần dư có thể lớn hơn chính dòng cuối, dồn ngược lên các dòng còn chỗ để không dòng nào âm tiền.
  // Các dòng khác không vượt được, nên dồn tới dòng đầu là luôn đủ chỗ.
  if (BigInt(tong) <= cong) {
    for (let i = cuoi; i > 0 && kq[i]! > trong[i]!; i--) {
      kq[i - 1]! += kq[i]! - trong[i]!;
      kq[i] = trong[i]!;
    }
  }
  return kq;
}

export interface DongTinh {
  soLuong: number | string;
  donGia: number;
  giamGia?: number;
}

export interface KetQuaTinh {
  dong: { thanhTien: number; giamPhanBo: number }[];
  tienHang: number;
  tong: number;
}

/** R01 + R02 + R03. Ném lỗi khi giảm giá vượt số tiền. */
export function tinhHoaDon(dong: DongTinh[], giamGia = 0, phuPhi = 0): KetQuaTinh {
  const thanh = dong.map((d) => {
    const t = tienDong(d.soLuong, d.donGia) - (d.giamGia ?? 0);
    if (t < 0) throw new Error('Giảm giá dòng lớn hơn thành tiền');
    return t;
  });
  const tienHang = thanh.reduce((a, b) => a + b, 0);
  if (giamGia > tienHang) throw new Error('Giảm giá lớn hơn tổng tiền hàng');
  const giam = phanBo(giamGia, thanh);
  return {
    dong: thanh.map((thanhTien, i) => ({ thanhTien, giamPhanBo: giam[i]! })),
    tienHang,
    tong: tienHang - giamGia + phuPhi,
  };
}

/** R04: số thực thu và tiền thừa. Chỉ phần tiền mặt được đưa dư. */
export function tinhThanhToan<T extends { phuongThuc: string; soTien: number }>(tong: number, tra: T[]) {
  const dua = tra.reduce((a, t) => a + t.soTien, 0);
  const thua = Math.max(0, dua - tong);
  const tienMat = tra.filter((t) => t.phuongThuc === 'tien_mat').reduce((a, t) => a + t.soTien, 0);
  if (thua > tienMat) throw new Error('Tiền chuyển khoản, thẻ, ví không được lớn hơn số phải trả');
  let bot = thua;
  const thuc = tra.map((t) => {
    if (t.phuongThuc !== 'tien_mat' || !bot) return { ...t };
    const giam = Math.min(bot, t.soTien);
    bot -= giam;
    return { ...t, soTien: t.soTien - giam };
  });
  return { khachDua: dua, thua, daTra: dua - thua, thuc: thuc.filter((t) => t.soTien > 0) };
}

export interface Ton {
  sl: bigint; // phần nghìn
  giaTri: bigint; // 1/10.000 đồng
  giaVon: bigint; // 1/10.000 đồng cho 1 đơn vị cơ bản
}

/**
 * R07: một bước của sổ kho theo giá vốn bình quân di động.
 * `giaTri` là giá trị (không dấu) của lượng hàng vào hoặc ra; bỏ trống thì lấy theo giá vốn hiện tại.
 * `dieuChinh` là phần chênh để giá trị tồn khớp giá vốn (tồn âm rồi nhập, hàng về 0).
 */
export function buocKho(ton: Ton, sl: bigint, giaTri?: bigint): { moi: Ton; giaTri: bigint; giaVon: bigint; dieuChinh: bigint } {
  const luong = sl < 0n ? -sl : sl;
  const v = giaTri ?? (sl < 0n && luong === ton.sl ? ton.giaTri : chiaTron(ton.giaVon * luong, 1000n));
  const coDau = sl < 0n ? -v : v;
  const donVi = luong === 0n ? ton.giaVon : chiaTron(v * 1000n, luong);
  const moiSl = ton.sl + sl;
  let moiGt = ton.giaTri + coDau;
  let moiGv = ton.giaVon;
  if (moiSl > 0n) {
    if (ton.sl <= 0n && sl > 0n) {
      moiGv = donVi;
      moiGt = ton.sl === 0n ? moiGt : chiaTron(moiGv * moiSl, 1000n);
    } else if (moiGt < 0n) {
      moiGt = chiaTron(moiGv * moiSl, 1000n);
    } else if (giaTri !== undefined) {
      moiGv = chiaTron(moiGt * 1000n, moiSl);
    }
  } else {
    if (sl > 0n) moiGv = donVi;
    moiGt = moiSl === 0n ? 0n : chiaTron(moiGv * moiSl, 1000n);
  }
  return {
    moi: { sl: moiSl, giaTri: moiGt, giaVon: moiGv },
    giaTri: v,
    giaVon: donVi,
    dieuChinh: moiGt - ton.giaTri - coDau,
  };
}

/** R20: chữ thường, bỏ dấu, gộp khoảng trắng. */
export const boDau = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
/** Tiền nhờ bên giao thu hộ: phần khách còn thiếu của hóa đơn, sau khi trừ tiền khách đã trả trước (nợ đang âm). */
export const tienThuHo = (conThieu: number, noTruoc: number) => Math.max(0, Math.min(conThieu, noTruoc + conThieu));
/** Phần nợ đem so với hạn mức: bỏ tiền đang nhờ bên giao thu hộ ra. Khách đã trả bớt thì phần bỏ ra không quá số còn nợ. */
export const noHanMuc = (no: number, choThuHo: number) => no - Math.max(0, Math.min(no, choThuHo));
/** Những người, món có tên chứa chữ đang gõ ở ô tìm, không phân biệt dấu. */
export const locTen = <T extends { ten: string }>(ds: T[] | undefined, q: string) => ds?.filter((n) => boDau(n.ten).includes(boDau(q)));

/** "123.4500" -> BigInt theo số chữ số lẻ. */
export function docThapPhan(s: string | number, le: number): bigint {
  const [nguyen, thap = ''] = String(s).split('.');
  const am = nguyen!.startsWith('-');
  const so = BigInt(nguyen!.replace('-', '') + thap.padEnd(le, '0').slice(0, le));
  return am ? -so : so;
}

export function ghiThapPhan(n: bigint, le: number): string {
  const am = n < 0n;
  const s = (am ? -n : n).toString().padStart(le + 1, '0');
  return `${(am ? '-' : '') + s.slice(0, -le)}.${s.slice(-le)}`;
}

/** Giá trị theo giá vốn của một số lượng, làm tròn tới đồng. `giaVon` là của một đơn vị cơ bản. */
export const giaTriVon = (sl: number | string, quyDoi: number | string, giaVon: number | string): number =>
  Number(chiaTron(nghin(sl) * docThapPhan(quyDoi, 3) * docThapPhan(giaVon, 4), 10_000_000_000n));

/** Số nhỏ hơn trong hai số nguyên lớn. */
export const beHon = (a: bigint, b: bigint) => (a < b ? a : b);

/** Tiền trả lại của một dòng: theo tỉ lệ số lượng trả, lần trả cuối lấy hết phần còn lại để tổng tiền hoàn đúng bằng tiền đã mua. */
export const tienTraDong = (d: { thu: number; daTra: number; mua: number | string; con: number | string }, sl: number | string): number => {
  const con = d.thu - d.daTra;
  if (nghin(sl) <= 0n) return 0;
  return nghin(sl) === nghin(d.con) ? con : Math.min(Number(chiaTron(BigInt(d.thu) * nghin(sl), nghin(d.mua))), con);
};
/** Thuế của phần hàng trả lại: trả hết phần còn lại (`het`) thì lấy đúng số thuế còn lại, trả một phần thì không vượt số đó. Các lần trả cộng lại đúng bằng thuế của dòng gốc. */
export const thueTraDong = (d: { thue: number; daThue: number; ma: string }, tienTra: number, het: boolean): number =>
  het ? d.thue - d.daThue : Math.min(thueTrong(tienTra, d.ma), d.thue - d.daThue);
/** Phần giảm giá đi theo `sl` trong tổng `goc` của một dòng đơn đặt, bỏ phần lẻ để không giảm lố. */
export const giamTheoSl = (giam: number, sl: number | string, goc: number | string): number =>
  nghin(goc) > 0n ? Number((BigInt(giam) * nghin(sl)) / nghin(goc)) : 0;
/** Giảm giá của một dòng ở lần nhận này: đơn giảm `giam` cho `mua`, trước đó đã nhận `da`. Tính trên số cộng dồn để các lần nhận cộng lại đúng bằng số của đơn. */
export const giamLanNhan = (d: { giam: number; da: number; mua: number | string }, sl: number): number =>
  giamTheoSl(d.giam, d.da + sl, d.mua) - giamTheoSl(d.giam, d.da, d.mua);
/** Giá của một đơn vị khi biết thành tiền, chỉ để hiện cho người bán xem. */
export const giaMotDonVi = (tien: number, sl: number | string): number => (nghin(sl) > 0n ? Number(chiaTron(BigInt(tien) * 1000n, nghin(sl))) : 0);
/** Số điểm nhiều nhất dùng được cho số tiền này. */
export const diemToiDa = (tien: number, diemGia: number): number => (diemGia > 0 ? Math.floor(Math.max(0, tien) / diemGia) : 0);
/** Phần trăm a trong b, `le` số lẻ. Mẫu bằng 0 thì là 0. */
export const phanTramCua = (a: number, b: number, le = 0): number => (b ? Math.round((a / b) * 100 * 10 ** le) / 10 ** le : 0);
/** Trung bình một lượt, làm tròn đồng. */
export const trungBinh = (tien: number, lan: number): number => (lan ? Number(chiaTron(BigInt(tien), BigInt(lan))) : 0);
/** Các mệnh giá khách hay đưa: đúng số, rồi làm tròn lên từng nấc. */
export const menhGia = (tong: number): number[] =>
  [...new Set([tong, ...[1000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].map((m) => Math.ceil(tong / m) * m)])]
    .filter((x) => x > 0)
    .slice(0, 6);
