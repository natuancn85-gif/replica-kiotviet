import { describe, expect, test } from 'vitest';
import { catTen } from '../web/src/cat-ten.ts';

// Phần của màn hình tự tính khi biến tên, mã trong một câu thành chỗ bấm được.
describe('cắt câu tại các tên đã biết', () => {
  test('mọi chữ của câu còn nguyên, tên nào có thì đứng riêng', () => {
    const cau = 'Giảm hè, Nhóm Khách sỉ, Voucher A1B2, Trả 100 điểm';
    const manh = catTen(cau, ['A1B2', 'Giảm hè']);
    expect(manh).toEqual(['Giảm hè', ', Nhóm Khách sỉ, Voucher ', 'A1B2', ', Trả 100 điểm']);
    expect(manh.join('')).toBe(cau);
  });
  test('tên này nằm trong tên kia thì lấy tên dài, tên lặp lại thì lần nào cũng cắt', () => {
    expect(catTen('Giảm hè 2, Giảm hè', ['Giảm hè', 'Giảm hè 2'])).toEqual(['Giảm hè 2', ', ', 'Giảm hè']);
    expect(catTen('X và X', ['X'])).toEqual(['X', ' và ', 'X']);
  });
  test('không có tên nào, câu trống, tên trống', () => {
    expect(catTen('Nhóm Khách sỉ', ['Giảm hè'])).toEqual(['Nhóm Khách sỉ']);
    expect(catTen('', ['Giảm hè'])).toEqual([]);
    expect(catTen('Giảm', ['', 'Giảm'])).toEqual(['Giảm']);
  });
});
