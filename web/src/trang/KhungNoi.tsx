import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { type HopNoi, nhanMoHop } from './Noi.tsx';

const HopSua = lazy(async () => ({ default: (await import('./ChiTietSua.tsx')).HopSua }));
const HopQuy = lazy(async () => ({ default: (await import('./ChiTietQuy.tsx')).HopQuy }));
const HopLo = lazy(async () => ({ default: (await import('./TrangLo.tsx')).HopLo }));
const HOP = { sua: HopSua, quy: HopQuy, lo: HopLo };

function MotHop({ h, dong }: { h: HopNoi; dong: () => void }) {
  const co = useRef(false);
  const daDoi = () => {
    co.current = true;
  };
  const Ve = HOP[h.loai];
  return (
    <Suspense>
      <Ve id={h.id} ma={h.ma} daDoi={daDoi} dong={() => (dong(), co.current && h.lamMoi())} />
    </Suspense>
  );
}

/** Các hộp chi tiết mở từ ô bấm ở Noi.tsx, xếp chồng theo thứ tự mở. Bấm sang trang khác thì đóng hết. */
export function KhungNoi() {
  const [ds, dat] = useState<(HopNoi & { stt: number })[]>([]);
  const { key } = useLocation();
  useEffect(() => nhanMoHop((h) => dat((x) => [...x, { ...h, stt: (x.at(-1)?.stt ?? 0) + 1 }])), []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: đổi trang thì đóng hộp, key là cớ chạy chứ không dùng bên trong
  useEffect(() => dat([]), [key]);
  return ds.map((h) => <MotHop key={h.stt} h={h} dong={() => dat((x) => x.filter((y) => y.stt !== h.stt))} />);
}
