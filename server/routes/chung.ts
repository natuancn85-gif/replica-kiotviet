import type { Context, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { boDau } from '../../shared/tinh.ts';
import { zLoc } from '../bao-cao.ts';
import { type Bien, can, nhatKy } from '../ngu-canh.ts';

export type C = Context<Bien>;
export const body = async <T extends z.ZodType>(c: C, s: T): Promise<z.infer<T>> => s.parse(await c.req.json());
export const zId = z.uuid();
/** Tên các ô người dùng vừa đổi trên biểu mẫu sửa. Không gửi thì coi như mọi ô đều do người dùng nhập. */
export const zVuaDoi = z.array(z.string().max(40)).max(60).optional();
/**
 * Biểu mẫu mở từ lâu mang số liệu cũ của những ô người dùng không đụng tới. Ghi cả thì xóa mất phần người khác vừa sửa,
 * ví dụ sửa mô tả mà giá bán quay về giá cũ. Vì vậy ô nào không đổi thì lấy theo sổ lúc này. `nay` phải đọc sau khi đã khóa dòng.
 */
export const ghepVuaDoi = <T extends { vua_doi?: string[] | undefined }>(gui: T, nay: NoInfer<Partial<T>>): T =>
  gui.vua_doi ? { ...gui, ...Object.fromEntries(Object.entries(nay).filter(([k]) => !gui.vua_doi!.includes(k))) } : gui;

/** Gom điều kiện WHERE và tham số, tránh đánh số bằng tay. */
export class Loc {
  dk: string[] = [];
  ts: unknown[] = [];
  /** Đổi ? thành số thứ tự của tham số. Gọi thẳng khi đoạn câu lệnh nằm ngoài WHERE. */
  danhSo(sql: string, ...v: unknown[]) {
    let i = 0;
    return sql.replace(/\?/g, () => (this.ts.push(v[i++]), `$${this.ts.length}`));
  }
  /** Dùng ? cho tham số. */
  them(sql: string, ...v: unknown[]) {
    this.dk.push(this.danhSo(sql, ...v));
    return this;
  }
  get sql() {
    return this.dk.length ? `where ${this.dk.map((d) => `(${d})`).join(' and ')}` : '';
  }
}

/** Xem trên màn hình tối đa 200 dòng một trang. Hơn nữa là xuất dữ liệu: cần quyền riêng, được ghi nhật ký (xem ghiXuat). */
export const TRANG_MAX = 200;

/** Tên người dùng theo cột mã, làm một ô của câu lệnh select. */
export const tenNguoi = (cot: string) => `(select u.ten from nguoi_dung u where u.id = ${cot})`;

export function trang(c: C) {
  const co = Math.min(Math.max(Number(c.req.query('co')) || 15, 1), 5000);
  const so = Math.min(Math.max(Number(c.req.query('trang')) || 1, 1), 1_000_000);
  return `limit ${Math.floor(co)} offset ${Math.floor((so - 1) * co)}`;
}

/** Hàng đã về mà hóa đơn vẫn còn nguyên: kho chưa cộng lại, khách vẫn bị tính nợ. */
export const CHO_XU_LY = `(g.trang_thai = 'da_hoan' and c.trang_thai = 'hoan_thanh' and not exists (select 1 from chung_tu h where h.goc_id = c.id and h.loai = 'TH' and h.trang_thai <> 'huy'))`;

const zNgay = z.iso.date();
/** Lọc theo ngày Việt Nam, hai đầu đều tính. */
export function locNgay(l: Loc, c: C, cot: string) {
  const [tu, den] = [c.req.query('tu'), c.req.query('den')];
  if (tu) l.them(`${cot} >= (?::date)::timestamp at time zone 'Asia/Ho_Chi_Minh'`, zNgay.parse(tu));
  if (den) l.them(`${cot} < (?::date + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh'`, zNgay.parse(den));
}

/**
 * Gõ hay quét đủ mã phiếu thì tìm đúng phiếu đó, nằm ở ngày nào cũng thấy. Danh sách phiếu mở sẵn ở Tháng này, mà đầu tháng khách trả món
 * mua cuối tháng trước là chuyện thường: mã không trùng nhau, nên kỳ đang chọn chỉ làm người tìm tưởng mất phiếu.
 * Hóa đơn đã sửa mang mã cũ kèm .01, .02: gõ mã trên giấy in lần đầu thì thấy cả bản đang dùng.
 */
export function locDuMa(l: Loc, q: string, loai: string) {
  const m = /^([a-z]{2})\d{6,}(\.\d+)?$/.exec(q);
  if (m?.[1] !== loai.toLowerCase()) return false;
  const ma = m[2] ? 'c.ma = ?' : `split_part(c.ma, '.', 1) = ?`;
  // Phiếu nhập, phiếu dịch vụ còn giữ số hóa đơn của nơi bán, mà nơi bán có khi đánh số y hệt kiểu mã của mình.
  if (loai === 'PN' || loai === 'DV') l.them(`${ma} or lower(c.so_ngoai) = ?`, q.toUpperCase(), q);
  else l.them(ma, q.toUpperCase());
  return true;
}

export function sapXep(c: C, cho: Record<string, string>, macDinh: string) {
  const [cot, chieu] = (c.req.query('sap') ?? '').split(':');
  const bt = Object.hasOwn(cho, cot ?? '') ? cho[cot!] : null;
  return `order by ${bt ? `${bt} ${chieu === 'desc' ? 'desc' : 'asc'} nulls last, ` : ''}${macDinh}`;
}

/** Tìm không dấu, mọi từ đều phải có mặt. */
export const tuTim = (s: string) =>
  s
    .split(' ')
    .filter(Boolean)
    .map((x) => `%${x.replace(/[\\%_]/g, '\\$&')}%`);

/** Chặn và ghi nhật ký mọi lần lấy dữ liệu hàng loạt, ở mọi đường dẫn có phân trang. */
export const ghiXuat: MiddlewareHandler<Bien> = async (c, next) => {
  const co = Number(c.req.query('co') ?? 0);
  if (c.req.method === 'GET' && co > TRANG_MAX) {
    const x = c.get('ctx');
    can(x, 'du_lieu.xuat', 'Bạn không có quyền xuất dữ liệu ra file. Hãy nhờ chủ cửa hàng cấp quyền');
    await nhatKy(x.db, x, 'xuat_du_lieu', `Xuất dữ liệu ${c.req.path}, tối đa ${Math.min(co, 5000)} dòng`);
  }
  await next();
};

/** Ngày đầu, ngày cuối của báo cáo, bắt buộc có cả hai. */
export const docKy = (c: C) => ({ tu: zNgay.parse(c.req.query('tu')), den: zNgay.parse(c.req.query('den')) });
/** Các ô lọc của báo cáo. Ô để trống gửi lên là chuỗi rỗng, coi như không lọc. */
export function docLoc(c: C) {
  const b = zLoc.parse(Object.fromEntries(Object.entries(c.req.query()).filter(([, v]) => v !== '')));
  return { b, tim: { hang: tuTim(boDau(b.q ?? '')), doiTac: tuTim(boDau(b.q_dt ?? '')) } };
}
/** Bộ gom điều kiện có sẵn ba tham số: $1 chi nhánh, $2 và $3 là ngày đầu, ngày cuối. Câu lệnh phải dùng đủ cả ba. */
export function locKy(cn: string, tu: string, den: string) {
  const l = new Loc();
  l.ts.push(cn, tu, den);
  return l;
}
