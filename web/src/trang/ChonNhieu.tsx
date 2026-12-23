// Ô chọn nhiều giá trị dùng cho khuyến mại và voucher: thẻ đã chọn, số trong tháng, món hàng.
import { X } from 'lucide-react';
import { thamSo } from '../api.ts';
import { GoiY, type HangTim, veHang } from '../ui.tsx';

interface Muc {
  id: string;
  ten: string;
}
const The = ({ ten, bo }: { ten: string; bo: () => void }) => (
  <span className="the the-chon">
    {ten}
    <button type="button" aria-label={`Bỏ ${ten}`} onClick={bo}>
      <X size={14} />
    </button>
  </span>
);

/** Chọn thêm từ một danh sách có sẵn. `trong` là câu nói rõ không chọn gì thì nghĩa là sao. */
export function ChonNhieu({ ten, ds, gt, doi, trong }: { ten: string; ds: Muc[] | undefined; gt: Muc[]; doi: (v: Muc[]) => void; trong: string }) {
  return (
    <div className="o">
      <span>{ten}</span>
      <select
        aria-label={ten}
        value=""
        onChange={(e) => {
          const m = ds?.find((x) => x.id === e.target.value);
          if (m) doi([...gt, m]);
        }}
      >
        <option value="">{gt.length ? 'Chọn thêm' : trong}</option>
        {ds
          ?.filter((m) => !gt.some((x) => x.id === m.id))
          .map((m) => (
            <option key={m.id} value={m.id}>
              {m.ten}
            </option>
          ))}
      </select>
      {gt.length > 0 && (
        <span className="ds-the">
          {gt.map((m) => (
            <The key={m.id} ten={m.ten} bo={() => doi(gt.filter((x) => x.id !== m.id))} />
          ))}
        </span>
      )}
    </div>
  );
}

/** Tìm hàng rồi thêm vào danh sách. `theo`: ghi theo đơn vị bán hay theo mặt hàng. */
export function ChonMon({ ten, gt, doi, theo, goiY }: { ten: string; gt: Muc[]; doi: (v: Muc[]) => void; theo: 'don_vi' | 'hang'; goiY: string }) {
  return (
    <div className="o">
      <span>{ten}</span>
      <GoiY<HangTim>
        goiY={goiY}
        url={(q) => `/api/hang-hoa/tim?${thamSo({ q })}`}
        ve={veHang}
        chon={(h) => {
          const m = theo === 'don_vi' ? { id: h.don_vi_id, ten: `${h.ten} (${h.don_vi})` } : { id: h.hang_hoa_id, ten: h.ten };
          if (!gt.some((x) => x.id === m.id)) doi([...gt, m]);
        }}
      />
      {gt.length > 0 && (
        <span className="ds-the">
          {gt.map((m) => (
            <The key={m.id} ten={m.ten} bo={() => doi(gt.filter((x) => x.id !== m.id))} />
          ))}
        </span>
      )}
    </div>
  );
}

/** Bấm để chọn các số, ví dụ ngày trong tháng. Không bấm số nào là mọi ngày. */
export function ChonSo({ ten, ds, gt, doi }: { ten: string; ds: [number, string][]; gt: number[]; doi: (v: number[]) => void }) {
  return (
    <fieldset className="chon-so">
      <legend>
        {ten} <span className="mo">{gt.length ? `đã chọn ${gt.length}` : 'tất cả'}</span>
      </legend>
      {ds.map(([n, chu]) => (
        <button
          type="button"
          key={n}
          className={`nut ${gt.includes(n) ? 'chon' : ''}`}
          aria-pressed={gt.includes(n)}
          aria-label={`${ten} ${chu}`}
          onClick={() => doi(gt.includes(n) ? gt.filter((x) => x !== n) : [...gt, n].sort((a, b) => a - b))}
        >
          {chu}
        </button>
      ))}
    </fieldset>
  );
}
