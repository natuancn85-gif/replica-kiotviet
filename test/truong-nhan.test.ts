// Mỗi trường trong replica/truong.csv phải còn nhãn ở tệp vẽ ra nó. Ai xóa hay đổi tên một trường thì bài này đỏ và nói rõ trường nào.
// e2e/truong.spec.ts kiểm thêm rằng nhãn hiện trên màn thật.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { docBang } from '../e2e/mo-man.ts';

const BANG = docBang();
const NHOM = ['cot', 'loc', 'o', 'hd', 'viec', 'xem'];

it('bảng trường đủ dòng, đúng nhóm, không lặp', () => {
  // Bớt trường là việc phải cân nhắc: sửa số này thì ghi lý do vào CHANGELOG.
  expect(BANG.length).toBeGreaterThanOrEqual(846);
  expect(BANG.filter((r) => !NHOM.includes(r.nhom) || !r.nhan || !r.duong_dan.startsWith('/')).map((r) => r.ten)).toEqual([]);
  const khoa = BANG.map((r) => `${r.man}, ${r.nhom}, ${r.ten}`);
  expect(khoa.filter((k, i) => khoa.indexOf(k) !== i)).toEqual([]);
});

it('nhãn của từng trường còn trong tệp đã ghi', () => {
  const tep = new Map<string, string>();
  const doc = (t: string) => {
    if (!tep.has(t)) tep.set(t, readFileSync(t, 'utf8'));
    return tep.get(t)!;
  };
  // Phải là cả cụm chữ, không phải khúc giữa của một từ dài hơn.
  const co = (r: (typeof BANG)[number]) =>
    new RegExp(`(?<![\\p{L}\\d])${r.nhan.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u').test(doc(r.tep));
  expect(BANG.filter((r) => !co(r)).map((r) => `${r.man}, ${r.ten}: "${r.nhan}" không còn trong ${r.tep}`)).toEqual([]);
});
