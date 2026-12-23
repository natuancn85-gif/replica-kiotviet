import type { DichVuGiao, MaTen } from '../../../shared/kieu.ts';
import { soLe, useTai } from '../api.ts';
import { DICH_VU, type GoiHang } from '../giao.ts';
import { O, OSo } from '../ui.tsx';

/** Các ô tả gói hàng và người giao, dùng ở hộp Giao hàng lúc bán và lúc sửa đơn giao. `nang`: cân nặng cộng từ giỏ. */
export function OGoiHang({ gt, doi, nang, nguoiCu }: { gt: GoiHang; doi: (o: Partial<GoiHang>) => void; nang?: number; nguoiCu?: string | null }) {
  const { data } = useTai<MaTen[]>('/api/giao-hang/nguoi');
  const la = gt.nguoi_giao_id && data && !data.some((n) => n.id === gt.nguoi_giao_id);
  return (
    <details className="o-nhom">
      <summary>Thêm thông tin gói hàng, người giao</summary>
      <div className="cot">
        <div className="luoi2">
          <O ten="Dịch vụ giao">
            <select value={gt.dich_vu} onChange={(e) => doi({ dich_vu: e.target.value as DichVuGiao })}>
              {Object.entries(DICH_VU).map(([k, ten]) => (
                <option key={k} value={k}>
                  {ten}
                </option>
              ))}
            </select>
          </O>
          <O ten="Người giao">
            <select value={gt.nguoi_giao_id} onChange={(e) => doi({ nguoi_giao_id: e.target.value })}>
              <option value="">Chưa chọn</option>
              {la && <option value={gt.nguoi_giao_id}>{nguoiCu ?? 'Người đã nghỉ'}</option>}
              {data?.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.ten}
                </option>
              ))}
            </select>
          </O>
          <O ten="Trọng lượng (gam)">
            <OSo gt={gt.trong_luong ?? nang ?? 0} le={3} toiDa={999_999_999} doi={(trong_luong) => doi({ trong_luong })} />
          </O>
          <O ten="Khai giá (đồng)">
            <OSo gt={gt.khai_gia} toiDa={1e11} doi={(khai_gia) => doi({ khai_gia })} />
          </O>
        </div>
        {nang !== undefined && gt.trong_luong !== null && gt.trong_luong !== nang && (
          <p className="mo nho" style={{ margin: 0 }}>
            Hàng trong giỏ nặng {soLe(nang)} gam.{' '}
            <button type="button" className="nut nho" onClick={() => doi({ trong_luong: null })}>
              Lấy số này
            </button>
          </p>
        )}
        <fieldset className="ba-o">
          <legend>Kích thước (cm)</legend>
          <O ten="Dài">
            <OSo gt={gt.dai} le={1} toiDa={10_000} doi={(dai) => doi({ dai })} />
          </O>
          <O ten="Rộng">
            <OSo gt={gt.rong} le={1} toiDa={10_000} doi={(rong) => doi({ rong })} />
          </O>
          <O ten="Cao">
            <OSo gt={gt.cao} le={1} toiDa={10_000} doi={(cao) => doi({ cao })} />
          </O>
        </fieldset>
      </div>
    </details>
  );
}
