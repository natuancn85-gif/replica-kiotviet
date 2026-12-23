import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { KhoanPhu, KhoanPhuPhieu, LoaiKhoan } from '../../../shared/kieu.ts';
import { phanTram } from '../../../shared/tinh.ts';
import { bo, gui, soLe, sua, useTai, vnd } from '../api.ts';
import { bao, Cuon, Hop, O, OSo, Tich, the, useCo, useLenh, XacNhan } from '../ui.tsx';

const TEN_LOAI: Record<LoaiKhoan, string> = {
  thu_khac: 'Thu thêm của khách',
  chi_phi_ncc: 'Trả cho nhà cung cấp',
  chi_phi_khac: 'Trả cho người khác',
};
const TRONG = { ma: '', ten: '', kieu: 'tien' as KhoanPhu['kieu'], muc: 0, tu_dong: false, hoat_dong: true };
const muc = (k: Pick<KhoanPhu, 'kieu' | 'muc'>) => (k.kieu === 'phan_tram' ? `${soLe(k.muc, 2)}%` : `${vnd(k.muc)} đ`);

function HopKhoan({ loai, k, dong, xong }: { loai: LoaiKhoan[]; k: KhoanPhu | null; dong: () => void; xong: () => void }) {
  const [b, dat] = useState(() => ({ loai: loai[0]!, ...TRONG, ...k, muc: Number(k?.muc ?? 0) }));
  const l = useLenh();
  const pt = b.kieu === 'phan_tram';
  return (
    <Hop
      ten={k ? `Sửa ${k.ten}` : 'Thêm khoản'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.ten.trim()}
          onClick={() =>
            l.chay(async () => {
              const { id: _, ...o } = { id: '', ...b };
              await (k ? sua(`/api/khoan-phu/${k.id}`, o) : gui('/api/khoan-phu', o));
              bao(`Đã lưu ${b.ten}`);
              xong();
            })
          }
        >
          Lưu
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Tên khoản" bat>
          <input value={b.ten} maxLength={100} onChange={(e) => dat({ ...b, ten: e.target.value })} />
        </O>
        <O ten="Mã khoản">
          <input value={b.ma} maxLength={30} onChange={(e) => dat({ ...b, ma: e.target.value })} />
        </O>
        {loai.length > 1 && (
          <O ten="Trả cho ai">
            <select value={b.loai} onChange={(e) => dat({ ...b, loai: e.target.value as LoaiKhoan })}>
              {loai.map((x) => (
                <option key={x} value={x}>
                  {TEN_LOAI[x]}
                </option>
              ))}
            </select>
          </O>
        )}
        <O ten="Tính theo">
          <select value={b.kieu} onChange={(e) => dat({ ...b, kieu: e.target.value as KhoanPhu['kieu'], muc: 0 })}>
            <option value="tien">Số tiền</option>
            <option value="phan_tram">Phần trăm tiền hàng</option>
          </select>
        </O>
        <O ten={pt ? 'Mức (%)' : 'Mức (đồng)'}>
          <OSo key={b.kieu} gt={b.muc} le={pt ? 2 : 0} toiDa={pt ? 100 : 1e12} doi={(m) => dat({ ...b, muc: m })} />
        </O>
      </div>
      <Tich ten="Tự đưa vào phiếu mới" co={b.tu_dong} doi={(tu_dong) => dat({ ...b, tu_dong })} />
      <Tich ten="Đang dùng" co={b.hoat_dong} doi={(hoat_dong) => dat({ ...b, hoat_dong })} />
    </Hop>
  );
}

function DanhMucKhoan({ ten, mo, loai }: { ten: string; mo: string; loai: LoaiKhoan[] }) {
  const { data, loi, lai } = useTai<KhoanPhu[]>('/api/khoan-phu');
  const [hop, datHop] = useState<{ k: KhoanPhu | null } | null>(null);
  const [xoa, datXoa] = useState<KhoanPhu | null>(null);
  const suaDuoc = useCo()('thiet_lap.sua');
  const ds = data?.filter((k) => loai.includes(k.loai)) ?? [];
  return (
    <section className="khoi cot" style={{ maxWidth: 860 }}>
      <div className="hang-nut">
        <h2 style={{ margin: 0 }}>{ten}</h2>
        {suaDuoc && (
          <button type="button" className="nut chinh day" onClick={() => datHop({ k: null })}>
            <Plus size={16} />
            Thêm khoản
          </button>
        )}
      </div>
      <p className="mo" style={{ margin: 0 }}>
        {mo}
      </p>
      {loi && <p className="loi">{loi}</p>}
      {data && !ds.length && <div className="trong-rong">Chưa có khoản nào.</div>}
      {ds.length > 0 && (
        <Cuon>
          <table className="the-dt">
            <thead>
              <tr>
                <th>Tên khoản</th>
                {loai.length > 1 && <th>Trả cho ai</th>}
                <th className="so">Mức</th>
                <th>Phiếu mới</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {ds.map((k) => (
                <tr key={k.id}>
                  <td className="ca-dong">
                    <b>{k.ten}</b> {k.ma && <span className="mo nho">{k.ma}</span>}
                  </td>
                  {loai.length > 1 && <td data-ten="Trả cho ai">{TEN_LOAI[k.loai]}</td>}
                  <td className="so" data-ten="Mức">
                    {muc(k)}
                  </td>
                  <td data-ten="Phiếu mới">{k.tu_dong ? 'Tự đưa vào' : 'Chọn khi cần'}</td>
                  <td data-ten="Trạng thái">{the(k.hoat_dong ? ['Đang dùng', 'xanh'] : ['Ngừng dùng', ''])}</td>
                  <td className="so cuoi-dt">
                    {suaDuoc && (
                      <>
                        <button type="button" className="nut trong" aria-label={`Sửa ${k.ten}`} onClick={() => datHop({ k })}>
                          <Pencil size={16} />
                        </button>
                        <button type="button" className="nut trong" aria-label={`Xóa ${k.ten}`} onClick={() => datXoa(k)}>
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cuon>
      )}
      {hop && <HopKhoan loai={loai} k={hop.k} dong={() => datHop(null)} xong={() => (datHop(null), lai())} />}
      {xoa && (
        <XacNhan
          cau={`Xóa ${xoa.ten} khỏi danh mục? Phiếu cũ vẫn giữ tên và số tiền đã ghi.`}
          nut="Xóa"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/khoan-phu/${xoa.id}`), bao(`Đã xóa ${xoa.ten}`), datXoa(null), lai())}
        />
      )}
    </section>
  );
}
export const KhoanThu = () => (
  <DanhMucKhoan
    ten="Danh mục thu khác"
    mo="Các khoản thu thêm của khách như phí giao hàng, phí bốc vác. Mỗi khoản có tên riêng trên hóa đơn."
    loai={['thu_khac']}
  />
);
export const KhoanChi = () => (
  <DanhMucKhoan
    ten="Danh mục chi phí nhập"
    mo="Các khoản chi khi nhập hàng, được chia vào giá vốn. Khoản trả cho nhà cung cấp cộng vào tiền phải trả họ. Khoản trả cho người khác chi thẳng từ quỹ."
    loai={['chi_phi_ncc', 'chi_phi_khac']}
  />
);

/** Khoản đang chọn trên phiếu. `pt`: tính theo phần trăm tiền hàng cho tới khi người dùng gõ số tiền. */
export interface KhoanChon extends KhoanPhuPhieu {
  pt?: number;
}
export const tuDanhMuc = (k: KhoanPhu): KhoanChon =>
  k.kieu === 'phan_tram' ? { ten: k.ten, loai: k.loai, so_tien: 0, pt: Number(k.muc) } : { ten: k.ten, loai: k.loai, so_tien: Number(k.muc) };
/** Số tiền của các khoản khi tiền hàng là `goc`. */
export const tinhKhoan = (ds: KhoanChon[], goc: number): KhoanPhuPhieu[] =>
  ds.map(({ pt, ...k }) => (pt === undefined ? k : { ...k, so_tien: phanTram(goc, pt) }));

/** Ô tiền của phiếu có thể tách thành nhiều khoản có tên. Chưa tách thì gõ thẳng một số như trước. */
export function OKhoanPhu({
  ten,
  loai,
  tien,
  so,
  doiSo,
  ds,
  doi,
}: {
  ten: string;
  loai: LoaiKhoan;
  /** Số tiền đã tính của từng khoản trong `ds`. */
  tien: KhoanPhuPhieu[];
  so: number;
  doiSo: (n: number) => void;
  ds: KhoanChon[];
  doi: (ds: KhoanChon[]) => void;
}) {
  const { data } = useTai<KhoanPhu[]>(`/api/khoan-phu?dang_dung=1&loai=${loai}`);
  const cua = ds.map((k, i) => ({ k, i })).filter((x) => x.k.loai === loai);
  const s = (i: number, o: KhoanChon) => doi(ds.map((k, j) => (j === i ? o : k)));
  const them = (v: string) => {
    const k = data?.find((x) => x.id === v);
    doi([...ds, k ? tuDanhMuc(k) : { ten: '', loai, so_tien: cua.length ? 0 : so }]);
  };
  return (
    <div className="khoan-phu">
      {cua.length ? (
        <>
          <div className="cap">
            <span>{ten}</span>
            <b>{vnd(cua.reduce((a, x) => a + (tien[x.i]?.so_tien ?? 0), 0))}</b>
          </div>
          {cua.map(({ k, i }) => (
            <div key={i} className="dong-khoan">
              <input
                value={k.ten}
                maxLength={100}
                placeholder="Tên khoản"
                aria-label={`Tên khoản ${i + 1}`}
                onChange={(e) => s(i, { ...k, ten: e.target.value })}
              />
              <OSo
                gt={tien[i]?.so_tien ?? 0}
                toiDa={1e11}
                aria-label={`Số tiền ${k.ten || `khoản ${i + 1}`}`}
                doi={(so_tien) => s(i, { ten: k.ten, loai, so_tien })}
              />
              <button type="button" className="nut trong" aria-label={`Bỏ khoản ${k.ten}`} onClick={() => doi(ds.filter((_, j) => j !== i))}>
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </>
      ) : (
        <O ten={ten}>
          <OSo gt={so} toiDa={1e11} doi={doiSo} />
        </O>
      )}
      <select aria-label={`Thêm khoản vào ${ten}`} value="" onChange={(e) => them(e.target.value)}>
        <option value="" disabled>
          Tách thành nhiều khoản
        </option>
        {data
          ?.filter((k) => !cua.some((x) => x.k.ten === k.ten))
          .map((k) => (
            <option key={k.id} value={k.id}>
              {k.ten}, {muc(k)}
            </option>
          ))}
        <option value="khac">Khoản khác, tự gõ tên</option>
      </select>
    </div>
  );
}
