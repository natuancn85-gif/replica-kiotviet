import type { Context, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { type Bien, can, nhatKy } from '../ngu-canh.ts';

export type C = Context<Bien>;
export const body = async <T extends z.ZodType>(c: C, s: T): Promise<z.infer<T>> => s.parse(await c.req.json());
export const zId = z.uuid();

/** Gom điều kiện WHERE và tham số, tránh đánh số bằng tay. */
export class Loc {
  dk: string[] = [];
  ts: unknown[] = [];
  /** Dùng ? cho tham số. */
  them(sql: string, ...v: unknown[]) {
    let i = 0;
    this.dk.push(sql.replace(/\?/g, () => (this.ts.push(v[i++]), `$${this.ts.length}`)));
    return this;
  }
  get sql() {
    return this.dk.length ? `where ${this.dk.map((d) => `(${d})`).join(' and ')}` : '';
  }
}

/** Xem trên màn hình tối đa 200 dòng một trang. Hơn nữa là xuất dữ liệu: cần quyền riêng, được ghi nhật ký (xem ghiXuat). */
export const TRANG_MAX = 200;
export function trang(c: C) {
  const co = Math.min(Math.max(Number(c.req.query('co')) || 15, 1), 5000);
  const so = Math.max(Number(c.req.query('trang')) || 1, 1);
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
