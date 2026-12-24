// Đọc lược đồ zod của máy chủ ngay trong lúc chạy: lệnh nào nhận những ô nào, kể cả ô không bắt buộc mà lệnh mẫu không gửi.
import { randomUUID } from 'node:crypto';
import { homNay } from './giup.ts';

/** Cây lược đồ của zod có hàng chục loại nút, ở đây chỉ đọc vài trường nên không khai kiểu. */
export type LuocDo = any;
export type Duong = (string | number)[];

/** Bỏ các lớp bọc bên ngoài: không bắt buộc, cho trống, có sẵn giá trị, đổi dạng sau khi đọc. */
const loi = (s: LuocDo): LuocDo => (s.def.innerType ? loi(s.def.innerType) : s.def.type === 'pipe' ? loi(s.def.in) : s);

/** Mọi ô của một lược đồ, gồm ô trong bảng con và ô trong danh sách (lấy phần tử đầu). */
export function moiO(s: LuocDo, truoc: Duong = []): { duong: Duong; s: LuocDo }[] {
  const l = loi(s);
  const { type, shape, element, options, valueType } = l.def;
  const con =
    type === 'object'
      ? Object.entries(shape).flatMap(([k, v]) => moiO(v, [...truoc, k]))
      : type === 'array'
        ? moiO(element, [...truoc, 0])
        : type === 'union'
          ? options.flatMap((x: LuocDo) => moiO(x, truoc).filter((o) => o.duong.length > truoc.length || laMaSo(o.s)))
          : type === 'record'
            ? moiO(valueType, [...truoc, 'x'])
            : [];
  return [...(truoc.length ? [{ duong: truoc, s: l }] : []), ...con];
}
export const laMaSo = (s: LuocDo) => s.def.type === 'string' && s.def.format === 'uuid';

const ANH = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const UNG_VIEN = () => [1, 0, 0.5, 1000, 'a', homNay(), homNay().slice(0, 7), '08:00', '0900000001', '123456', randomUUID(), new Date().toISOString(), ANH, 'Mot chuoi dai', true, '', null]; // biome-ignore format: gọn
/** Một giá trị máy chủ nhận được. Ô không bắt buộc thì bỏ, để giá trị mẫu không bị từ chối vì chuyện khác. */
export function mau(s: LuocDo): unknown {
  const l = loi(s);
  const { type, shape, element, options, entries, values } = l.def;
  if (type === 'object')
    return Object.fromEntries(
      Object.entries(shape as Record<string, LuocDo>).flatMap(([k, v]) => (v.safeParse(undefined).success ? [] : [[k, mau(v)]])),
    );
  if (type === 'array') return [mau(element)];
  if (type === 'union') return mau(options[0]);
  if (type === 'enum') return Object.values(entries)[0];
  if (type === 'literal') return values[0];
  if (type === 'record') return {};
  return UNG_VIEN().find((v) => l.safeParse(v).success);
}

/** Đặt một giá trị vào đúng ô, tạo các lớp còn thiếu ở giữa theo lược đồ. */
export function dat(goc: unknown, s: LuocDo, duong: Duong, v: unknown): unknown {
  const [k, ...con] = duong;
  if (k === undefined) return v;
  const l = loi(s);
  const { type, options } = l.def;
  // Ô nhận nhiều dạng: đi theo dạng có đúng tên ô đang cần.
  if (type === 'union')
    return dat(
      goc,
      options.find((x: LuocDo) => k in (loi(x).def.shape ?? {})),
      duong,
      v,
    );
  const san = goc && typeof goc === 'object' ? goc : mau(l);
  const o = structuredClone(san ?? {}) as Record<string | number, unknown>;
  o[k] = dat(o[k], type === 'object' ? l.def.shape[k] : (l.def.element ?? l.def.valueType), con, v);
  return o;
}

/** Lược đồ mà từng lệnh đã dùng để đọc thân yêu cầu. Bài thử thay hàm `body` của máy chủ bằng bản có ghi lại vào đây. */
export const daDung = new Map<string, LuocDo[]>();
let dang = '';
export const batDau = (lenh: string) => {
  dang = lenh;
};
export const nho = (s: LuocDo) => {
  const ds = daDung.get(dang) ?? [];
  if (!ds.includes(s)) ds.push(s);
  daDung.set(dang, ds);
};
