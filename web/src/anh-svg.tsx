import { ganKieu, tachGiay } from './in.ts';

/** Xem trước tờ giấy in. */
export function XemGiay({ html, ...o }: { html: string; title: string; className?: string; style?: React.CSSProperties }) {
  const { than, css } = tachGiay(html);
  return <iframe {...o} key={css + than} sandbox="allow-same-origin" srcDoc={than} onLoad={(e) => ganKieu(e.currentTarget, css)} />;
}

/** Ảnh SVG tự vẽ. Dùng thẻ img để không phải chèn HTML vào trang. */
export const AnhSvg = ({ svg, ten, lop }: { svg: string; ten: string; lop?: string }) => (
  <img src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt={ten} className={lop} />
);
