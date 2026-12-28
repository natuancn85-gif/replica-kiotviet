import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { HopLo } from './ChiTietLo.tsx';
import { HopPhieu } from './ChiTietPhieu.tsx';
import { HopQuy } from './ChiTietQuy.tsx';
import { HopSua } from './ChiTietSua.tsx';
import { HopKhach } from './DoiTacNoi.tsx';
import { HopNguoi } from './HopNguoi.tsx';
import { HopNop } from './NguoiNop.tsx';
import { type HopNoi, nhanMoHop } from './Noi.tsx';

// Nằm sẵn trong gói đầu, không tải khi mở: tải khi mở thì lần bấm đầu phải một phần ba giây hộp mới hiện, bấm tiếp nút khác là hộp đè lên nhau.
const HOP = { sua: HopSua, quy: HopQuy, lo: HopLo, phieu: HopPhieu, nguoi: HopNguoi, nop: HopNop, khach: HopKhach };

function MotHop({ h, dong }: { h: HopNoi; dong: () => void }) {
  const co = useRef(false);
  const daDoi = () => {
    co.current = true;
  };
  const Ve = HOP[h.loai];
  return <Ve id={h.id} ma={h.ma} daDoi={daDoi} dong={() => (dong(), co.current && h.lamMoi())} />;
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
