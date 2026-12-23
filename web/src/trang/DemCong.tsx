import type { LuotCong, TinhTrangCong } from '../../../shared/cong.ts';

const NHAN: [TinhTrangCong, string][] = [
  ['dung_gio', 'Đúng giờ'],
  ['muon', 'Đi muộn'],
  ['som', 'Về sớm'],
  ['thieu_gio', 'Thiếu giờ vào, giờ ra'],
  ['chua_cham', 'Chưa chấm'],
  ['nghi', 'Nghỉ'],
];

/** Hàng đếm số buổi theo tình trạng. Bấm một ô để chỉ xem những buổi đó, bấm lại để bỏ. */
export function DemCong({ luot, loc, doi }: { luot: LuotCong[]; loc: TinhTrangCong | ''; doi: (k: TinhTrangCong | '') => void }) {
  return (
    <div className="hang-nut dem-cong">
      {NHAN.map(([k, ten]) => (
        <button key={k} type="button" className="nut" aria-pressed={loc === k} onClick={() => doi(loc === k ? '' : k)}>
          {ten} <b>{luot.filter((l) => l.tt.includes(k)).length}</b>
        </button>
      ))}
    </div>
  );
}
