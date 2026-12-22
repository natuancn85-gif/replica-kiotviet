const SO = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
function baSo(n: number, du: boolean): string[] {
  const [t, c, d] = [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10] as const;
  const r: string[] = [];
  if (t || du) r.push(SO[t]!, 'trăm');
  if (c > 1) r.push(SO[c]!, 'mươi');
  else if (c === 1) r.push('mười');
  else if (d && r.length) r.push('lẻ');
  if (d) r.push(d === 1 && c > 1 ? 'mốt' : d === 5 && c > 0 ? 'lăm' : d === 4 && c > 1 ? 'tư' : SO[d]!);
  return r;
}
/** 42560 -> "Bốn mươi hai nghìn năm trăm sáu mươi đồng". */
export function bangChu(n: number): string {
  if (n === 0) return 'Không đồng';
  const doc = (x: number, du: boolean): string[] => {
    if (x >= 1e9) return [...doc(Math.floor(x / 1e9), false), 'tỷ', ...(x % 1e9 ? doc(x % 1e9, true) : [])];
    const r: string[] = [];
    for (const [m, ten] of [
      [1e6, 'triệu'],
      [1e3, 'nghìn'],
      [1, ''],
    ] as const) {
      const k = Math.floor(x / m) % 1000;
      if (!k) continue;
      r.push(...baSo(k, du || r.length > 0), ...(ten ? [ten] : []));
    }
    return r;
  };
  const s = `${n < 0 ? 'âm ' : ''}${doc(Math.abs(n), false).join(' ')} đồng`;
  return s[0]!.toUpperCase() + s.slice(1);
}
