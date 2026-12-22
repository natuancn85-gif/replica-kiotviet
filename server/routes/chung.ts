import type { Context } from 'hono';
import { z } from 'zod';
import type { Bien } from '../ngu-canh.ts';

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
    return this.dk.length ? 'where ' + this.dk.map((d) => `(${d})`).join(' and ') : '';
  }
}

export function trang(c: C) {
  const co = Math.min(Math.max(Number(c.req.query('co')) || 15, 1), 5000);
  const so = Math.max(Number(c.req.query('trang')) || 1, 1);
  return `limit ${Math.floor(co)} offset ${Math.floor((so - 1) * co)}`;
}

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
export const tuTim = (s: string) => s.split(' ').filter(Boolean).map((x) => '%' + x.replace(/[\\%_]/g, '\\$&') + '%');
