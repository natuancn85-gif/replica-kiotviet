// Tìm mã phiếu, mã khách, mã hàng nằm lẫn trong một câu, rồi hỏi máy chủ mã nào mở được. Cả trang có bao nhiêu câu cũng gom lại hỏi một lượt.
import { useEffect, useMemo, useState } from 'react';
import type { MaMo } from '../../shared/kieu-noi.ts';
import { lay, layChiNhanh, thamSo } from './api.ts';

/** Mã thường gồm cả chữ và số, hoặc dãy số dài như mã vạch, hoặc toàn chữ in hoa. Hỏi thừa thì máy chủ trả lời là không có. */
const CO_THE_LA_MA = (s: string) =>
  s.length >= 3 && s.length <= 60 && (/^(?=.*\d)(?=.*\p{L})/u.test(s) || /^\d{8,}$/.test(s) || /^[A-Z]{3,}$/.test(s));
/** Cắt câu thành các mảnh nối lại đúng bằng câu cũ. `ma`: mảnh có thể là mã. Dấu chấm cuối câu không thuộc mã, dấu chấm trong HD000123.01 thì thuộc. */
export function cacManh(cau: string): { chu: string; ma: boolean }[] {
  return cau.split(/([\s,;:()"“”]+)/).flatMap((m) => {
    const [, than = '', duoi = ''] = /^(.*?)([.!?]*)$/su.exec(m)!;
    return [
      { chu: than, ma: CO_THE_LA_MA(than) },
      { chu: duoi, ma: false },
    ].filter((x) => x.chu);
  });
}

const GIU = 120_000;
const MOI_LAN = 100;
/** Mã đã hỏi, cả mã không có, để cuộn bảng hay mở lại hộp không hỏi lại. Mã riêng theo chi nhánh vì mỗi nơi mở được một phần. */
const nho = new Map<string, { luc: number; co: MaMo | null }>();
const khoa = (ma: string) => `${layChiNhanh()}|${ma}`;
const conMoi = (ma: string) => Date.now() - (nho.get(khoa(ma))?.luc ?? 0) < GIU;
let dot: { ma: Set<string>; xong: Promise<void> } | null = null;
async function hoiMay(ds: string[]) {
  for (let i = 0; i < ds.length; i += MOI_LAN) {
    const phan = ds.slice(i, i + MOI_LAN);
    const thay = new Map((await lay<MaMo[]>(`/api/tim-ma?${thamSo({ ma: phan.join(',') })}`)).map((t) => [t.ma, t]));
    for (const m of phan) nho.set(khoa(m), { luc: Date.now(), co: thay.get(m) ?? null });
  }
}
function hoi(ds: string[]) {
  if (!dot) {
    const moi = { ma: new Set<string>(), xong: Promise.resolve() };
    moi.xong = new Promise((r) => setTimeout(r, 0)).then(() => {
      dot = null;
      return hoiMay([...moi.ma]);
    });
    dot = moi;
  }
  for (const m of ds) dot.ma.add(m);
  return dot.xong;
}

/** Các mã trong những mảnh này mà người đang xem mở được. Chưa hỏi xong hay mất mạng thì chưa có gì, câu vẫn hiện là chữ. */
export function useTimMa(manh: { chu: string; ma: boolean }[]) {
  const [, veLai] = useState(0);
  const ma = useMemo(() => [...new Set(manh.flatMap((m) => (m.ma ? [m.chu] : [])))], [manh]);
  useEffect(() => {
    let con = true;
    const chua = ma.filter((m) => !conMoi(m));
    if (chua.length)
      hoi(chua).then(
        () => con && veLai((n) => n + 1),
        () => undefined,
      );
    return () => {
      con = false;
    };
  }, [ma]);
  return (m: string) => nho.get(khoa(m))?.co ?? null;
}
