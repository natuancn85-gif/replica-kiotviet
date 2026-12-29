// Sổ lô và serial. Serial là một lô chỉ có một cái, nên dùng chung mọi hàm.
// Gọi sau khi đã khóa và ghi tồn kho của hàng đó, nên hai máy không tranh nhau một lô.
// Tổng các lô có thể nhỏ hơn tồn kho: phần chênh là hàng "chưa ghi lô" (bật theo dõi lô khi đã có tồn, hoặc bán lúc mất mạng).
import { beHon, docThapPhan, ghiThapPhan } from '../shared/tinh.ts';
import type { BangChungTu, Tx } from './db.ts';
import { sai, vuong } from './loi.ts';

export interface HangLo {
  hang_hoa_id: string;
  ten_hang: string;
  theo_doi: string;
}
export interface LoXuat {
  id: string;
  so_luong: number;
}
export interface LoNhap {
  so_lo: string;
  han_dung?: string | null;
  so_luong: number;
}
interface Cho {
  cn: string;
  chungTu: string;
  dong: string;
}

const nghin = (n: number) => docThapPhan(n.toFixed(3), 3);
const so = (n: bigint) => (Number(n) / 1000).toLocaleString('vi-VN');
const goiTen = (h: HangLo) => (h.theo_doi === 'serial' ? 'serial' : 'lô');

export async function congLo(t: Tx, o: Cho, lo: string, sl: bigint) {
  if (!sl) return;
  await t.q('insert into ton_lo (chi_nhanh_id, lo_id) values ($1,$2) on conflict do nothing', [o.cn, lo]);
  const [r] = await t.q(
    'update ton_lo set so_luong = so_luong + $3 where chi_nhanh_id = $1 and lo_id = $2 and so_luong + $3 >= 0 returning so_luong',
    [o.cn, lo, ghiThapPhan(sl, 3)],
  );
  if (!r) {
    const [l] = await t.q<{ so_lo: string; ten: string; theo_doi: string }>(
      'select l.so_lo, h.ten, h.theo_doi from lo_hang l join hang_hoa h on h.id = l.hang_hoa_id where l.id = $1',
      [lo],
    );
    throw vuong(`${l?.ten}: ${l?.theo_doi === 'serial' ? 'serial' : 'lô'} ${l?.so_lo} không còn đủ hàng ở chi nhánh này`);
  }
  await t.q('insert into the_lo (chi_nhanh_id, lo_id, chung_tu_id, dong_id, so_luong) values ($1,$2,$3,$4,$5)', [
    o.cn,
    lo,
    o.chungTu,
    o.dong,
    ghiThapPhan(sl, 3),
  ]);
}

const kiemTong = (h: HangLo, sl: bigint, ds: { so_luong: number }[]) => {
  if (h.theo_doi === 'serial' && ds.some((d) => d.so_luong !== 1)) throw sai(`${h.ten_hang}: mỗi serial là một cái`);
  if (ds.reduce((a, d) => a + nghin(d.so_luong), 0n) !== sl)
    throw sai(`${h.ten_hang}: số lượng theo ${goiTen(h)} chưa bằng số lượng của dòng (${so(sl)})`);
};

/** Lô người dùng chỉ rõ: đủ số lượng của dòng, mỗi lô kê một lần. Kê hai lần thì xét từng lần đều thấy còn đủ, cộng lại mới biết là quá. */
const kiemChon = (h: HangLo, sl: bigint, ds: LoXuat[]) => {
  kiemTong(h, sl, ds);
  if (new Set(ds.map((d) => d.id)).size !== ds.length) throw sai(`${h.ten_hang}: có ${goiTen(h)} bị chọn hai lần`);
};

/**
 * Lấy hàng ra khỏi lô. Không chọn lô thì tự lấy lô gần hết hạn trước.
 * ban: không tự lấy lô đã hết hạn. ban_mem: bán lúc mất mạng, hàng đã giao nên luôn nhận. xuat: xuất hủy, trả nhập, kiểm kho, lấy cả lô hết hạn.
 */
export async function xuatLo(t: Tx, o: Cho, h: HangLo, sl: bigint, chon: LoXuat[] | null | undefined, cach: 'ban' | 'ban_mem' | 'xuat') {
  if (h.theo_doi === 'khong' || sl <= 0n) return;
  if (chon?.length) {
    kiemChon(h, sl, chon);
    const cua = new Set(
      (
        await t.q<{ id: string }>('select id from lo_hang where hang_hoa_id = $1 and id = any($2::uuid[])', [h.hang_hoa_id, chon.map((c) => c.id)])
      ).map((r) => r.id),
    );
    if (cua.size !== chon.length) throw sai(`${h.ten_hang}: ${goiTen(h)} đã chọn không đúng hàng này`);
    for (const c of chon) await congLo(t, o, c.id, -nghin(c.so_luong));
    return;
  }
  if (h.theo_doi === 'serial') {
    if (cach === 'ban_mem') return;
    throw sai(`Hãy chọn serial cho ${h.ten_hang}`);
  }
  const lo = await t.q<{ id: string; so_lo: string; so_luong: string; het_han: boolean | null }>(
    `select l.id, l.so_lo, k.so_luong, l.han_dung < (now() at time zone 'Asia/Ho_Chi_Minh')::date as het_han from ton_lo k join lo_hang l on l.id = k.lo_id
      where k.chi_nhanh_id = $1 and l.hang_hoa_id = $2 and k.so_luong > 0 order by l.han_dung nulls last, l.tao_luc, l.id`,
    [o.cn, h.hang_hoa_id],
  );
  const [k] = await t.q<{ so_luong: string }>('select so_luong from ton_kho where chi_nhanh_id = $1 and hang_hoa_id = $2', [o.cn, h.hang_hoa_id]);
  let con = sl;
  const lay = async (ds: typeof lo) => {
    for (const l of ds) {
      const x = docThapPhan(l.so_luong, 3);
      const n = beHon(x, con);
      if (n > 0n) await congLo(t, o, l.id, -n);
      con -= n;
    }
  };
  if (cach === 'xuat') return lay(lo);
  await lay(lo.filter((l) => !l.het_han));
  const chuaGhi = docThapPhan(k?.so_luong ?? '0', 3) + sl - lo.reduce((a, l) => a + docThapPhan(l.so_luong, 3), 0n);
  if (chuaGhi > 0n) con -= beHon(chuaGhi, con);
  const het = lo.filter((l) => l.het_han);
  if (con > 0n && het.length) {
    if (cach === 'ban') throw vuong(`${h.ten_hang}: phần còn lại thuộc lô ${het[0]!.so_lo} đã hết hạn. Hãy chọn đúng lô nếu vẫn muốn bán`);
    await lay(het);
  }
}

/** Đưa hàng vào lô, tạo lô mới nếu chưa có. */
export async function nhapLo(t: Tx, o: Cho, h: HangLo, sl: bigint, ds: LoNhap[] | null | undefined, batBuoc = true) {
  if (h.theo_doi === 'khong' || sl <= 0n) return;
  if (!ds?.length) {
    if (batBuoc || h.theo_doi === 'serial') throw sai(`Chưa nhập ${h.theo_doi === 'serial' ? 'serial' : 'số lô'} cho ${h.ten_hang}`);
    return;
  }
  kiemTong(h, sl, ds);
  if (new Set(ds.map((d) => `${d.so_lo.toLowerCase()}|${d.han_dung ?? ''}`)).size !== ds.length)
    throw sai(`${h.ten_hang}: có ${goiTen(h)} bị nhập hai lần`);
  for (const d of ds) {
    const han = h.theo_doi === 'serial' ? null : (d.han_dung ?? null);
    if (h.theo_doi === 'serial') {
      const [co] = await t.q<{ ten: string }>(
        'select c.ten from lo_hang l join ton_lo k on k.lo_id = l.id and k.so_luong > 0 join chi_nhanh c on c.id = k.chi_nhanh_id where l.hang_hoa_id = $1 and lower(l.so_lo) = lower($2)',
        [h.hang_hoa_id, d.so_lo],
      );
      if (co) throw vuong(`Serial ${d.so_lo} đang có trong kho ${co.ten}`);
    }
    await t.q('insert into lo_hang (hang_hoa_id, so_lo, han_dung) values ($1,$2,$3) on conflict do nothing', [h.hang_hoa_id, d.so_lo, han]);
    const [l] = await t.q<{ id: string }>(
      'select id from lo_hang where hang_hoa_id = $1 and lower(so_lo) = lower($2) and han_dung is not distinct from $3::date',
      [h.hang_hoa_id, d.so_lo, han],
    );
    await congLo(t, o, l!.id, nghin(d.so_luong));
  }
}

/**
 * Một dòng phiếu gốc cùng các dòng đã trả lại của nó, để tìm trong sổ lô. Gom thành mảng thì dùng được chỉ mục theo dòng.
 * Viết "là dòng này hoặc nằm trong các dòng trả" thì mỗi dòng phiếu phải đọc hết sổ lô và hết bảng dòng chứng từ.
 */
export const DONG_VA_TRA = (goc: string) => `any(array(select ${goc} union all select w.id from chung_tu_dong w where w.dong_goc_id = ${goc}))`;

/** Các lô của một dòng phiếu gốc còn chưa trả lại. dau = -1: dòng bán; 1: dòng nhập. */
const loCuaDong = (t: Tx, goc: string, hang: string, dau: 1 | -1) =>
  t.q<{ lo_id: string; con: string }>(
    `select k.lo_id, ($3 * sum(k.so_luong))::numeric(14,3) as con from the_lo k join lo_hang l on l.id = k.lo_id and l.hang_hoa_id = $2
    where k.dong_id = ${DONG_VA_TRA('$1::uuid')} group by k.lo_id having $3 * sum(k.so_luong) > 0 order by min(k.stt)`,
    [goc, hang, dau],
  );

/** Trả lại theo phiếu gốc: khách trả thì vào đúng lô đã bán, trả nhà cung cấp thì lấy đúng lô đã nhập. */
export async function traLo(t: Tx, o: Cho, h: HangLo, goc: string, sl: bigint, chon: LoXuat[] | null | undefined, dau: 1 | -1) {
  if (h.theo_doi === 'khong' || sl <= 0n) return;
  const lo = await loCuaDong(t, goc, h.hang_hoa_id, dau);
  const con = new Map(lo.map((l) => [l.lo_id, docThapPhan(l.con, 3)]));
  if (chon?.length) {
    kiemChon(h, sl, chon);
    for (const c of chon) {
      if ((con.get(c.id) ?? 0n) < nghin(c.so_luong)) throw sai(`${h.ten_hang}: ${goiTen(h)} đã chọn không có trong phiếu gốc hoặc đã trả rồi`);
      await congLo(t, o, c.id, dau === -1 ? nghin(c.so_luong) : -nghin(c.so_luong));
    }
    return;
  }
  if (h.theo_doi === 'serial' && lo.length && BigInt(lo.length) * 1000n !== sl) throw sai(`Hãy chọn serial trả lại của ${h.ten_hang}`);
  let can = sl;
  for (const [id, c] of con) {
    let n = beHon(c, can);
    if (dau === 1) {
      const [k] = await t.q<{ so_luong: string }>('select so_luong from ton_lo where chi_nhanh_id = $1 and lo_id = $2', [o.cn, id]);
      const co = docThapPhan(k?.so_luong ?? '0', 3);
      if (co < n) n = co;
    }
    if (n > 0n) await congLo(t, o, id, dau === -1 ? n : -n);
    can -= n;
  }
  if (dau !== 1 || can <= 0n) return;
  // Chiếc đã bán rồi thì không trả nhà cung cấp được, dù kho còn đủ số lượng nhờ các chiếc khác.
  if (h.theo_doi === 'serial') throw vuong(`${h.ten_hang}: có serial của phiếu nhập này không còn trong kho. Hãy chọn đúng serial còn lại để trả`);
  await xuatLo(t, o, h, can, null, 'xuat');
}

/** Kiểm kho theo lô: đặt số của từng lô đúng như số đã đếm, lô không có trong danh sách về 0. */
export async function demLo(t: Tx, o: Cho, h: HangLo, dem: bigint, lech: bigint, ds: LoNhap[] | null | undefined) {
  if (h.theo_doi === 'khong') return;
  if (!ds) {
    if (h.theo_doi === 'serial' && lech) throw sai(`Hãy nhập các serial đếm được của ${h.ten_hang}`);
    return lech < 0n ? xuatLo(t, o, h, -lech, null, 'xuat') : undefined;
  }
  kiemTong(h, dem, ds);
  const dang = await t.q<{ id: string; so_lo: string; han_dung: string | null; so_luong: string }>(
    'select l.id, lower(l.so_lo) as so_lo, l.han_dung::text, k.so_luong from ton_lo k join lo_hang l on l.id = k.lo_id where k.chi_nhanh_id = $1 and l.hang_hoa_id = $2 and k.so_luong > 0',
    [o.cn, h.hang_hoa_id],
  );
  const khoa = (l: { so_lo: string; han_dung?: string | null }) => `${l.so_lo.toLowerCase()}|${h.theo_doi === 'serial' ? '' : (l.han_dung ?? '')}`;
  const moi = new Map(ds.map((d) => [khoa(d), d]));
  if (moi.size !== ds.length) throw sai(`${h.ten_hang}: có ${goiTen(h)} bị nhập hai lần`);
  for (const l of dang) {
    const m = moi.get(khoa(l));
    moi.delete(khoa(l));
    await congLo(t, o, l.id, (m ? nghin(m.so_luong) : 0n) - docThapPhan(l.so_luong, 3));
  }
  const them = [...moi.values()].filter((d) => d.so_luong > 0);
  if (them.length)
    await nhapLo(
      t,
      o,
      h,
      them.reduce((a, d) => a + nghin(d.so_luong), 0n),
      them,
    );
}

/** Dòng phiếu chuyển nhận thiếu: `sl` tới nơi, `tra` quay về kho gửi. */
interface NhanThieu {
  dong: string;
  hang: HangLo;
  sl: bigint;
  tra: bigint;
  chon?: LoXuat[] | null;
}
/** Lô nào tới, lô nào quay về. Nhận thiếu mà phiếu có từ hai lô thì người nhận phải chỉ rõ, vì đoán sai là lô ở hai kho đều sai. */
function chiaLo(n: NhanThieu, gui: Map<string, bigint>): Map<string, bigint> {
  const { hang: h, sl, tra } = n;
  const tong = [...gui.values()].reduce((a, x) => a + x, 0n);
  if (!sl || !tong) return new Map();
  let toi: Map<string, bigint>;
  if (n.chon?.length) {
    toi = new Map(n.chon.map((l) => [l.id, nghin(l.so_luong)]));
    if (toi.size !== n.chon.length) throw sai(`${h.ten_hang}: có ${goiTen(h)} bị nhập hai lần`);
    for (const [id, x] of toi)
      if ((gui.get(id) ?? 0n) < x) throw sai(`${h.ten_hang}: ${goiTen(h)} đã chọn không có trong phiếu chuyển hoặc quá số đã gửi`);
  } else if (gui.size === 1) toi = new Map([[[...gui.keys()][0]!, beHon(sl, tong)]]);
  else throw sai(`${h.ten_hang}: nhận thiếu thì phải chọn ${goiTen(h)} nào đã tới`);
  const nhan = [...toi.values()].reduce((a, x) => a + x, 0n);
  // Phần hàng gửi đi chưa ghi lô thì không đòi: chỉ cần số lô quay về không vượt số hàng quay về.
  if (nhan > sl || tong - nhan > tra) throw sai(`${h.ten_hang}: số lượng theo ${goiTen(h)} chưa bằng số nhận (${so(sl)})`);
  return toi;
}

/** Chi nhánh nhận hàng chuyển: vào đúng các lô đã gửi; phần thiếu quay về đúng lô ở kho gửi. */
export async function nhanLo(t: Tx, ct: Pick<BangChungTu, 'id' | 'chi_nhanh_id'>, cn: string, thieu: NhanThieu[] = []) {
  const gui = new Map<string, Map<string, bigint>>();
  for (const l of await t.q<{ lo_id: string; dong_id: string; sl: string }>(
    'select lo_id, dong_id, -sum(so_luong) as sl from the_lo where chung_tu_id = $1 group by lo_id, dong_id having sum(so_luong) < 0 order by dong_id, lo_id',
    [ct.id],
  ))
    gui.set(l.dong_id, (gui.get(l.dong_id) ?? new Map<string, bigint>()).set(l.lo_id, docThapPhan(l.sl, 3)));
  for (const [dong, lo] of gui) {
    const n = thieu.find((x) => x.dong === dong);
    const toi = n ? chiaLo(n, lo) : lo;
    for (const [id, sl] of lo) {
      const den = toi.get(id) ?? 0n;
      await congLo(t, { cn, chungTu: ct.id, dong }, id, den);
      await congLo(t, { cn: ct.chi_nhanh_id, chungTu: ct.id, dong }, id, sl - den);
    }
  }
}

/** Hủy chứng từ: trả mọi lô về như trước. */
export async function daoLo(t: Tx, ct: Pick<BangChungTu, 'id'>) {
  for (const l of await t.q<{ chi_nhanh_id: string; lo_id: string; dong_id: string; sl: string }>(
    'select chi_nhanh_id, lo_id, dong_id, sum(so_luong) as sl from the_lo where chung_tu_id = $1 group by 1, 2, 3 having sum(so_luong) <> 0 order by 4 desc',
    [ct.id],
  )) {
    await congLo(t, { cn: l.chi_nhanh_id, chungTu: ct.id, dong: l.dong_id }, l.lo_id, -docThapPhan(l.sl, 3));
  }
}
