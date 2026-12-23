import { Copy, FileUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { DongTong, Hang, MaTen, ThanhPhan } from '../../../shared/kieu.ts';
import { gio, goi, gui, lay, soLe, sua, THUE_SUAT, useTai, vnd } from '../api.ts';
import {
  Bang,
  BoLoc,
  bao,
  baoLoi,
  type Cot,
  Cuon,
  GoiY,
  type HangTim,
  Hop,
  O,
  OSo,
  OTim,
  Tab,
  Tich,
  useCho,
  useCo,
  useLenh,
  useToi,
  XacNhan,
} from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { NhapFile } from './NhapFile.tsx';
import { DsLo } from './TrangLo.tsx';

interface DvPhu {
  id?: string | null;
  ten: string;
  quy_doi: number;
  gia_ban: number;
  ma_vach: string;
}
interface Tp {
  hang_hoa_id: string;
  ma: string;
  ten: string;
  don_vi: string;
  so_luong: number;
  gia_von?: number;
}
interface NhomHang extends MaTen {
  so_hang: number;
}
interface ThanhPhanHang extends ThanhPhan {
  don_vi: string;
  ton: string;
  gia_von?: string;
}
/** Một mặt hàng mở ra xem đủ. */
interface HangDayDu extends Hang {
  anh: string;
  thanh_phan: ThanhPhanHang[];
  hang_cung_loai: { id: string; ma: string; ten: string }[];
  don_vi_phu: { id: string; ten: string; quy_doi: string; gia_ban: number; ma_vach: string | null }[];
  theo_chi_nhanh: { ten: string; ton: string; gia_von?: string }[];
}
interface DongTheKho {
  stt: number;
  loai: string;
  chung_tu_id: string | null;
  ma_chung_tu: string;
  so_luong: string;
  gia_gd: number | null;
  gia_von?: string;
  ton_cuoi: string;
  thoi_gian: string;
  doi_tac: string | null;
}
interface DongGia {
  don_vi_id: string;
  ma: string;
  ten: string;
  don_vi: string;
  gia_chung: number;
  gia: number | null;
  ton: string;
  gia_von?: string;
}
const TRONG = {
  ma: '',
  ten: '',
  loai: 'hang',
  nhom_id: '',
  thuong_hieu: '',
  vi_tri: '',
  mo_ta: '',
  ton_min: 0,
  ton_max: 0,
  don_vi: 'cái',
  gia_ban: 0,
  ma_vach: '',
  don_vi_phu: [] as DvPhu[],
  ton_dau: 0,
  gia_von_dau: 0,
  theo_doi: 'khong',
  san_xuat: false,
  thue: '',
  bao_hanh: 0,
  bao_tri: 0,
  anh: '',
  cung_loai: null as string | null,
  thanh_phan: [] as Tp[],
};

/** Hàng đã ghi gì trong phần Thêm thông tin thì lúc sửa mở sẵn phần đó. */
const coThem = (h: HangDayDu) =>
  h.loai !== 'hang' ||
  h.theo_doi !== 'khong' ||
  h.san_xuat ||
  [h.thuong_hieu, h.vi_tri, h.mo_ta, h.thue, h.anh, h.bao_hanh, h.bao_tri, h.don_vi_phu.length].some(Boolean) ||
  Number(h.ton_min) > 0 ||
  Number(h.ton_max) > 0;

/** Thu nhỏ ảnh ngay trên máy trước khi gửi, để danh sách hàng luôn nhẹ. */
async function thuNho(f: File): Promise<string> {
  const a = await createImageBitmap(f).catch(() => {
    throw new Error('Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG');
  });
  const tl = Math.min(1, 480 / Math.max(a.width, a.height));
  const k = document.createElement('canvas');
  k.width = Math.max(1, Math.round(a.width * tl));
  k.height = Math.max(1, Math.round(a.height * tl));
  const v = k.getContext('2d')!;
  v.fillStyle = '#fff';
  v.fillRect(0, 0, k.width, k.height);
  v.drawImage(a, 0, 0, k.width, k.height);
  return k.toDataURL('image/jpeg', 0.8);
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
export function FormHang({
  id,
  chep,
  tenSan = '',
  dong,
  xong,
}: {
  id?: string;
  chep?: boolean;
  tenSan?: string;
  dong: () => void;
  xong: (id: string) => void;
}) {
  const [b, dat] = useState({ ...TRONG, ten: tenSan });
  const [san, datSan] = useState(!id);
  const nhom = useTai<NhomHang[]>('/api/nhom-hang');
  const [nhomMoi, datNhomMoi] = useState<string | null>(null);
  const [cungLoai, datCungLoai] = useState(false);
  const [them, datThem] = useState(false);
  const l = useLenh();
  const oTen = useRef<HTMLInputElement>(null);
  const moi = !id || chep;
  const tl = useToi().thiet_lap;
  const combo = b.loai === 'combo';
  const co = useCo();
  const duocKhaiTon = co('kho.kiem') || co('nhap.tao');
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ nạp một lần cho mỗi mặt hàng, chạy lại sẽ mất chữ đang gõ
  useEffect(() => {
    if (!id) return;
    lay<HangDayDu>(`/api/hang-hoa/${id}`).then(
      (h) => {
        dat({
          ma: chep ? '' : h.ma,
          ten: h.ten,
          loai: h.loai,
          nhom_id: h.nhom_id ?? '',
          thuong_hieu: h.thuong_hieu,
          vi_tri: h.vi_tri,
          mo_ta: h.mo_ta,
          ton_min: Number(h.ton_min),
          ton_max: Number(h.ton_max),
          don_vi: h.don_vi,
          gia_ban: h.gia_ban,
          ma_vach: chep ? '' : (h.ma_vach ?? ''),
          don_vi_phu: h.don_vi_phu.map((d) => ({
            id: chep ? null : d.id,
            ten: d.ten,
            quy_doi: Number(d.quy_doi),
            gia_ban: d.gia_ban,
            ma_vach: chep ? '' : (d.ma_vach ?? ''),
          })),
          ton_dau: 0,
          gia_von_dau: 0,
          theo_doi: h.theo_doi,
          san_xuat: h.san_xuat,
          thue: h.thue,
          bao_hanh: h.bao_hanh,
          bao_tri: h.bao_tri,
          anh: h.anh,
          cung_loai: h.cung_loai ?? (chep ? h.id : null),
          thanh_phan: h.thanh_phan.map((t) => ({
            hang_hoa_id: t.hang_hoa_id,
            ma: t.ma,
            ten: t.ten,
            don_vi: t.don_vi,
            so_luong: Number(t.so_luong),
            gia_von: t.gia_von === undefined ? undefined : Number(t.gia_von),
          })),
        });
        datThem(coThem(h));
        datSan(true);
      },
      (e) => (baoLoi(e), dong()),
    );
  }, [id]);
  const chu = (k: 'ten' | 'ma' | 'ma_vach' | 'don_vi' | 'thuong_hieu' | 'vi_tri', ten: string, goiY = '') => (
    <O ten={ten} bat={k === 'ten' || k === 'don_vi'}>
      <input ref={k === 'ten' ? oTen : undefined} value={b[k]} placeholder={goiY} onChange={(e) => dat({ ...b, [k]: e.target.value })} />
    </O>
  );
  const so = (k: 'gia_ban' | 'ton_min' | 'ton_max' | 'ton_dau' | 'gia_von_dau', ten: string, le = 0) => (
    <O ten={ten}>
      <OSo gt={b[k]} le={le} toiDa={le ? 1e6 : 1e11} doi={(n) => dat((x) => ({ ...x, [k]: n }))} />
    </O>
  );
  const suaDv = (i: number, o: Partial<DvPhu>) => dat((x) => ({ ...x, don_vi_phu: x.don_vi_phu.map((d, j) => (j === i ? { ...d, ...o } : d)) }));
  const luu = (tiep: boolean) =>
    l.chay(async () => {
      const coTp = combo || b.san_xuat;
      const gt = {
        ...b,
        nhom_id: b.nhom_id || null,
        ton_dau: b.loai === 'hang' && b.theo_doi === 'khong' ? b.ton_dau : 0,
        cung_loai: chep && !cungLoai ? null : b.cung_loai,
        thanh_phan: coTp ? b.thanh_phan.map(({ hang_hoa_id, so_luong }) => ({ hang_hoa_id, so_luong })) : [],
      };
      const r = moi ? await gui<{ id: string }>('/api/hang-hoa', gt) : await sua<{ id: string }>(`/api/hang-hoa/${id}`, gt);
      bao(moi ? `Đã thêm ${b.ten}` : 'Đã lưu');
      xong(r.id);
      if (!tiep) return dong();
      dat({ ...TRONG, nhom_id: b.nhom_id, don_vi: b.don_vi, loai: b.loai, theo_doi: b.theo_doi });
      oTen.current?.focus();
    });
  const du =
    b.ten.trim() &&
    b.don_vi.trim() &&
    b.don_vi_phu.every((d) => d.ten.trim() && d.quy_doi > 1) &&
    (!(combo || b.san_xuat) || (b.thanh_phan.length > 0 && b.thanh_phan.every((t) => t.so_luong > 0)));
  const vonTp = b.thanh_phan.every((t) => t.gia_von !== undefined) ? b.thanh_phan.reduce((a, t) => a + t.so_luong * t.gia_von!, 0) : null;
  const suaTp = (i: number, so_luong: number) => dat((x) => ({ ...x, thanh_phan: x.thanh_phan.map((t, j) => (j === i ? { ...t, so_luong } : t)) }));
  return (
    <Hop
      rong
      ten={moi ? 'Thêm hàng hóa' : 'Sửa hàng hóa'}
      dong={dong}
      duoi={
        <>
          {moi && (
            <button type="button" className="nut" disabled={l.dang || !du} onClick={() => luu(true)}>
              Lưu và thêm tiếp
            </button>
          )}
          <button type="button" className="nut chinh" disabled={l.dang || !du || !san} onClick={() => luu(false)}>
            Lưu
          </button>
        </>
      }
    >
      <div className="luoi2">
        {chu('ten', 'Tên hàng')}
        <O ten="Nhóm hàng">
          {nhomMoi === null ? (
            <select value={b.nhom_id} onChange={(e) => (e.target.value === '+' ? datNhomMoi('') : dat({ ...b, nhom_id: e.target.value }))}>
              <option value="">Chưa có nhóm</option>
              {nhom.data?.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.ten}
                </option>
              ))}
              <option value="+">+ Tạo nhóm mới</option>
            </select>
          ) : (
            <span className="hang-nut" style={{ flexWrap: 'nowrap' }}>
              <input autoFocus value={nhomMoi} placeholder="Tên nhóm mới" onChange={(e) => datNhomMoi(e.target.value)} />
              <button
                className="nut"
                type="button"
                disabled={l.dang || !nhomMoi.trim()}
                onClick={() =>
                  l.chay(async () => {
                    const n = await gui<{ id: string }>('/api/nhom-hang', { ten: nhomMoi });
                    nhom.lai();
                    dat((x) => ({ ...x, nhom_id: n.id }));
                    datNhomMoi(null);
                  })
                }
              >
                Tạo
              </button>
            </span>
          )}
        </O>
        {chu('don_vi', 'Đơn vị cơ bản', 'cái, kg, chai')}
        {so('gia_ban', 'Giá bán')}
        {moi && duocKhaiTon && b.loai === 'hang' && b.theo_doi === 'khong' && (
          <>
            {so('ton_dau', 'Tồn kho ban đầu', 3)}
            {so('gia_von_dau', 'Giá vốn ban đầu')}
          </>
        )}
        {chu('ma_vach', 'Mã vạch', 'Đặt con trỏ ở đây rồi quét')}
      </div>
      {chep && <Tich ten="Là một màu, cỡ, kiểu khác của cùng mẫu hàng" co={cungLoai} doi={datCungLoai} />}
      <details className="o-nhom" open={them} onToggle={(e) => datThem(e.currentTarget.open)}>
        <summary>Thêm thông tin</summary>
        <div className="cot">
          <div className="luoi2">
            <O ten="Loại">
              <select
                value={b.loai}
                onChange={(e) =>
                  dat({
                    ...b,
                    loai: e.target.value,
                    theo_doi: e.target.value === 'hang' ? b.theo_doi : 'khong',
                    san_xuat: e.target.value === 'hang' && b.san_xuat,
                  })
                }
              >
                <option value="hang">Hàng hóa, có tồn kho</option>
                <option value="dich_vu">Dịch vụ, không có tồn</option>
                <option value="combo">Combo, gồm nhiều hàng</option>
              </select>
            </O>
            {chu('ma', 'Mã hàng', 'Để trống thì tự sinh')}
            {b.loai === 'hang' && (
              <>
                {so('ton_min', 'Báo khi tồn dưới', 3)}
                {so('ton_max', 'Báo khi tồn trên', 3)}
              </>
            )}
            {tl.dung_thue && (
              <O ten="Thuế suất GTGT">
                <select value={b.thue} onChange={(e) => dat({ ...b, thue: e.target.value })}>
                  <option value="">Chưa ghi</option>
                  {Object.entries(THUE_SUAT).map(([k, t]) => (
                    <option key={k} value={k}>
                      {t}
                    </option>
                  ))}
                </select>
              </O>
            )}
            {chu('thuong_hieu', 'Thương hiệu')}
            {chu('vi_tri', 'Vị trí để hàng')}
          </div>
          <div className="hang-nut" style={{ alignItems: 'center' }}>
            {b.anh && (
              <img
                src={b.anh}
                alt={`Ảnh ${b.ten}`}
                style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }}
              />
            )}
            <label className="nut" style={{ position: 'relative' }}>
              {b.anh ? 'Đổi ảnh' : 'Thêm ảnh hàng'}
              <input
                type="file"
                accept="image/*"
                aria-label="Chọn ảnh hàng"
                style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void thuNho(f).then((anh) => dat((x) => ({ ...x, anh })), baoLoi);
                }}
              />
            </label>
            {b.anh && (
              <button type="button" className="nut" onClick={() => dat({ ...b, anh: '' })}>
                Bỏ ảnh
              </button>
            )}
          </div>
          {b.loai === 'hang' && (tl.dung_lo || tl.dung_serial || tl.dung_san_xuat || tl.dung_bao_hanh || b.theo_doi !== 'khong') && (
            <fieldset className="o-nhom">
              <legend>Cách theo dõi</legend>
              <div className="luoi2">
                {(tl.dung_lo || tl.dung_serial || b.theo_doi !== 'khong') && (
                  <O ten="Theo dõi tồn kho theo">
                    <select
                      value={b.theo_doi}
                      onChange={(e) => dat({ ...b, theo_doi: e.target.value, don_vi_phu: e.target.value === 'serial' ? [] : b.don_vi_phu })}
                    >
                      <option value="khong">Số lượng</option>
                      {(tl.dung_lo || b.theo_doi === 'lo') && <option value="lo">Số lô và hạn dùng</option>}
                      {(tl.dung_serial || b.theo_doi === 'serial') && <option value="serial">Từng chiếc, theo serial hoặc IMEI</option>}
                    </select>
                  </O>
                )}
                {tl.dung_bao_hanh && (
                  <>
                    <O ten="Bảo hành mấy tháng, để 0 nếu không có">
                      <OSo gt={b.bao_hanh} toiDa={240} doi={(n) => dat((x) => ({ ...x, bao_hanh: n }))} />
                    </O>
                    <O ten="Nhắc bảo trì mỗi mấy tháng">
                      <OSo gt={b.bao_tri} toiDa={240} doi={(n) => dat((x) => ({ ...x, bao_tri: n }))} />
                    </O>
                  </>
                )}
              </div>
              {moi && b.theo_doi !== 'khong' && (
                <p className="mo" style={{ margin: '8px 0 0' }}>
                  Tồn ban đầu của hàng này nhập bằng phiếu Nhập hàng, vì phải ghi {b.theo_doi === 'lo' ? 'số lô' : 'từng serial'}.
                </p>
              )}
              {(tl.dung_san_xuat || b.san_xuat) && (
                <div style={{ marginTop: 10 }}>
                  <Tich ten="Hàng tự sản xuất, đóng gói từ nguyên liệu khác" co={b.san_xuat} doi={(v) => dat({ ...b, san_xuat: v })} />
                </div>
              )}
            </fieldset>
          )}
          {(combo || b.san_xuat) && (
            <fieldset className="o-nhom">
              <legend>{combo ? 'Combo gồm những hàng nào' : `Nguyên liệu làm ra 1 ${b.don_vi || 'đơn vị'}`}</legend>
              <GoiY<HangTim>
                goiY="Tìm hàng để thêm vào"
                url={(q) => `/api/hang-hoa/tim?q=${encodeURIComponent(q)}&co=20`}
                ve={(h) => (
                  <span>
                    <b>{h.ten}</b> <span className="mo nho">{h.ma}</span>
                  </span>
                )}
                chon={(h) => {
                  if (h.loai === 'combo' || h.hang_hoa_id === id) return baoLoi(new Error('Không chọn được combo khác hoặc chính hàng này'));
                  if (h.loai === 'dich_vu' && !combo) return baoLoi(new Error(`${h.ten} là dịch vụ nên không làm nguyên liệu được`));
                  if (b.thanh_phan.some((t) => t.hang_hoa_id === h.hang_hoa_id)) return bao(`${h.ten} đã có trong danh sách`);
                  lay<HangDayDu>(`/api/hang-hoa/${h.hang_hoa_id}`).then(
                    (g) =>
                      dat((x) => ({
                        ...x,
                        thanh_phan: [
                          ...x.thanh_phan,
                          {
                            hang_hoa_id: g.id,
                            ma: g.ma,
                            ten: g.ten,
                            don_vi: g.don_vi,
                            so_luong: 1,
                            gia_von: g.gia_von === undefined ? undefined : Number(g.gia_von),
                          },
                        ],
                      })),
                    baoLoi,
                  );
                }}
              />
              {b.thanh_phan.length > 0 && (
                <Cuon>
                  <table>
                    <thead>
                      <tr>
                        <th>Hàng</th>
                        <th className="so">Số lượng</th>
                        <th>Đơn vị</th>
                        <th>Bỏ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {b.thanh_phan.map((t, i) => (
                        <tr key={t.hang_hoa_id}>
                          <td>
                            <b>{t.ten}</b>
                            <div className="mo nho">{t.ma}</div>
                          </td>
                          <td className="so">
                            <OSo gt={t.so_luong} le={3} toiDa={1e6} aria-label={`Số lượng ${t.ten}`} style={{ width: 90 }} doi={(n) => suaTp(i, n)} />
                          </td>
                          <td>{t.don_vi}</td>
                          <td>
                            <button
                              type="button"
                              className="nut trong"
                              aria-label={`Bỏ ${t.ten}`}
                              onClick={() => dat({ ...b, thanh_phan: b.thanh_phan.filter((_, j) => j !== i) })}
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Cuon>
              )}
              <p className="mo" style={{ margin: '8px 0 0' }}>
                {vonTp !== null && b.thanh_phan.length > 0 && (
                  <>
                    Tổng giá vốn hiện tại <b>{vnd(vonTp)} đ</b>.{' '}
                  </>
                )}
                {combo
                  ? 'Bán combo thì kho tự trừ từng hàng bên trong. Dịch vụ như công thợ thì ghi tên vào hóa đơn, không trừ kho.'
                  : 'Lập phiếu Sản xuất thì kho trừ nguyên liệu và cộng thành phẩm.'}
              </p>
            </fieldset>
          )}
          <O ten="Mô tả">
            <textarea value={b.mo_ta} onChange={(e) => dat({ ...b, mo_ta: e.target.value })} />
          </O>
          {b.theo_doi !== 'serial' && !combo && (
            <div>
              <h2>Đơn vị quy đổi</h2>
              <p className="mo">Ví dụ 1 bao = 50 kg. Bán theo bao, tồn kho tự trừ theo {b.don_vi || 'đơn vị cơ bản'}.</p>
              {b.don_vi_phu.map((d, i) => (
                <div
                  key={i}
                  className="luoi2"
                  style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', marginBottom: 8, alignItems: 'end' }}
                >
                  <O ten="Tên đơn vị">
                    <input value={d.ten} onChange={(e) => suaDv(i, { ten: e.target.value })} />
                  </O>
                  <O ten={`Bằng mấy ${b.don_vi}`}>
                    <OSo gt={d.quy_doi} le={3} toiDa={100000} doi={(n) => suaDv(i, { quy_doi: n })} />
                  </O>
                  <O ten="Giá bán">
                    <OSo gt={d.gia_ban} doi={(n) => suaDv(i, { gia_ban: n })} />
                  </O>
                  <O ten="Mã vạch">
                    <input value={d.ma_vach} onChange={(e) => suaDv(i, { ma_vach: e.target.value })} />
                  </O>
                  <button
                    type="button"
                    className="nut trong"
                    aria-label={`Bỏ đơn vị ${d.ten}`}
                    onClick={() => dat({ ...b, don_vi_phu: b.don_vi_phu.filter((_, j) => j !== i) })}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="nut"
                onClick={() => dat({ ...b, don_vi_phu: [...b.don_vi_phu, { ten: '', quy_doi: 0, gia_ban: 0, ma_vach: '' }] })}
              >
                <Plus size={16} />
                Thêm đơn vị
              </button>
            </div>
          )}
        </div>
      </details>
    </Hop>
  );
}

const LOAI_KHO: Record<string, string> = {
  dau_ky: 'Tồn đầu',
  ban: 'Bán hàng',
  tra_hang: 'Khách trả',
  nhap: 'Nhập hàng',
  tra_nhap: 'Trả hàng nhập',
  kiem_kho: 'Kiểm kho',
  chuyen_di: 'Chuyển đi',
  chuyen_den: 'Chuyển đến',
  san_xuat: 'Sản xuất',
  xuat_huy: 'Xuất hủy',
  huy: 'Hủy phiếu',
};

/** Kiểm kho, chuyển hàng, xuất hủy, sản xuất không mua bán với ai nên không có giá giao dịch. */
const giaGd = (d: DongTheKho) => (/^(KK|CH|XH|SX)/.test(d.ma_chung_tu) ? null : d.gia_gd);

function ChiTiet({ r, lai, mo }: { r: Hang; lai: () => void; mo: (h: { id: string; chep?: boolean }) => void }) {
  const co = useCo();
  const [tab, datTab] = useState('tt');
  const [xoa, datXoa] = useState(false);
  const { data: h, loi } = useTai<HangDayDu>(`/api/hang-hoa/${r.id}`);
  const l = useLenh();
  const von = co('gia_von.xem');
  return (
    <>
      <Tab
        ds={[
          ['tt', 'Thông tin'],
          ...((r.loai === 'hang' ? [['kho', 'Thẻ kho']] : []) as [string, string][]),
          ...((r.theo_doi !== 'khong' ? [['lo', r.theo_doi === 'lo' ? 'Lô, hạn dùng' : 'Serial']] : []) as [string, string][]),
          ['cn', 'Tồn theo chi nhánh'],
        ]}
        dang={tab}
        doi={datTab}
      />
      {loi && <p className="loi">{loi}</p>}
      {tab === 'lo' && <DsLo hang={r.id} />}
      {tab === 'tt' && h && (
        <>
          <div className="luoi2">
            {h.anh && (
              <div>
                <img src={h.anh} alt={`Ảnh ${h.ten}`} style={{ maxWidth: 160, maxHeight: 160, borderRadius: 8 }} />
              </div>
            )}
            {[
              ['Nhóm', h.nhom],
              ['Mã vạch', h.ma_vach],
              ['Thương hiệu', h.thuong_hieu],
              ['Vị trí', h.vi_tri],
              ['Báo khi tồn dưới', soLe(h.ton_min)],
              ['Báo khi tồn trên', Number(h.ton_max) ? soLe(h.ton_max) : ''],
              ...(h.thue ? [['Thuế suất', THUE_SUAT[h.thue]]] : []),
              ...(h.bao_hanh ? [['Bảo hành', `${h.bao_hanh} tháng`]] : []),
              ...(h.bao_tri ? [['Bảo trì', `Mỗi ${h.bao_tri} tháng`]] : []),
              ...(h.hang_cung_loai.length ? [['Cùng mẫu', h.hang_cung_loai.map((x) => x.ten).join(', ')]] : []),
              ['Mô tả', h.mo_ta],
            ].map(([t, v]) => (
              <div key={t}>
                <span className="mo nho">{t}</span>
                <br />
                {v || 'Chưa có'}
              </div>
            ))}
          </div>
          {!!h.thanh_phan.length && (
            <table style={{ marginTop: 12 }}>
              <thead>
                <tr>
                  <th>{h.loai === 'combo' ? 'Hàng trong combo' : 'Nguyên liệu'}</th>
                  <th className="so">Số lượng</th>
                  <th className="so">Tồn</th>
                </tr>
              </thead>
              <tbody>
                {h.thanh_phan.map((t) => (
                  <tr key={t.hang_hoa_id}>
                    <td>
                      {t.ten} <span className="mo nho">{t.ma}</span>
                    </td>
                    <td className="so">
                      {soLe(t.so_luong)} {t.don_vi}
                    </td>
                    <td className="so">{soLe(t.ton)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!!h.don_vi_phu.length && (
            <table style={{ marginTop: 12 }}>
              <thead>
                <tr>
                  <th>Đơn vị quy đổi</th>
                  <th className="so">Quy đổi</th>
                  <th className="so">Giá bán</th>
                  <th>Mã vạch</th>
                </tr>
              </thead>
              <tbody>
                {h.don_vi_phu.map((d) => (
                  <tr key={d.id}>
                    <td>{d.ten}</td>
                    <td className="so">
                      {soLe(d.quy_doi)} {h.don_vi}
                    </td>
                    <td className="so">{vnd(d.gia_ban)}</td>
                    <td>{d.ma_vach}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      {tab === 'kho' && (
        <Bang<DongTheKho>
          khoa="stt"
          url={`/api/hang-hoa/${r.id}/the-kho`}
          loc={{}}
          file={`the-kho-${r.ma}`}
          rong="Chưa có giao dịch nào"
          cot={[
            {
              ten: 'Chứng từ',
              ve: (d) => (d.chung_tu_id ? <NoiPhieu id={d.chung_tu_id} ma={d.ma_chung_tu} /> : d.ma_chung_tu),
              csv: (d) => d.ma_chung_tu,
            },
            { ten: 'Thời gian', ve: (d) => gio(d.thoi_gian) },
            { ten: 'Loại', ve: (d) => LOAI_KHO[d.loai] },
            { ten: 'Đối tác', ve: (d) => d.doi_tac },
            { ten: 'Giá giao dịch', so: true, ve: (d) => giaGd(d) !== null && vnd(giaGd(d)), csv: giaGd },
            ...(von ? [{ ten: 'Giá vốn', so: true, ve: (d: DongTheKho) => vnd(d.gia_von), csv: (d: DongTheKho) => Number(d.gia_von) }] : []),
            {
              ten: 'Số lượng',
              so: true,
              ve: (d) => (
                <b className={Number(d.so_luong) < 0 ? 'am' : 'duong'}>
                  {Number(d.so_luong) > 0 && '+'}
                  {soLe(d.so_luong)}
                </b>
              ),
              csv: (d) => Number(d.so_luong),
            },
            { ten: 'Tồn cuối', so: true, ve: (d) => soLe(d.ton_cuoi), csv: (d) => Number(d.ton_cuoi) },
          ]}
        />
      )}
      {tab === 'cn' && h && (
        <table>
          <thead>
            <tr>
              <th>Chi nhánh</th>
              <th className="so">Tồn kho</th>
              {von && <th className="so">Giá vốn</th>}
            </tr>
          </thead>
          <tbody>
            <tr className="tong">
              <td>Tổng</td>
              <td className="so">{soLe(h.theo_chi_nhanh.reduce((a, c) => a + Number(c.ton), 0))}</td>
              {von && <td />}
            </tr>
            {h.theo_chi_nhanh.map((c) => (
              <tr key={c.ten}>
                <td>{c.ten}</td>
                <td className="so">{soLe(c.ton)}</td>
                {von && <td className="so">{vnd(c.gia_von)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {co('hang.sua') && (
        <div className="hang-nut" style={{ marginTop: 12 }}>
          <button type="button" className="nut chinh" onClick={() => mo({ id: r.id })}>
            Sửa
          </button>
          <button type="button" className="nut" onClick={() => mo({ id: r.id, chep: true })}>
            <Copy size={16} />
            Sao chép
          </button>
          <Link className="nut" to={`/in-tem?hang=${encodeURIComponent(r.ma)}`}>
            In tem
          </Link>
          {r.san_xuat && co('kho.san_xuat') && (
            <Link className="nut" to={`/phieu/SX/lap?hang=${r.id}`}>
              Sản xuất
            </Link>
          )}
          <button
            type="button"
            className="nut"
            disabled={l.dang}
            onClick={() =>
              l.chay(
                async () => (
                  await gui(`/api/hang-hoa/${r.id}/trang-thai`, { hoat_dong: !r.hoat_dong }), bao(r.hoat_dong ? 'Đã ngừng bán' : 'Đã bán lại'), lai()
                ),
              )
            }
          >
            {r.hoat_dong ? 'Ngừng bán' : 'Bán lại'}
          </button>
          <button type="button" className="nut nguy" onClick={() => datXoa(true)}>
            Xóa
          </button>
        </div>
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa hàng ${r.ten}? Chỉ xóa được hàng chưa có giao dịch.`}
          nut="Xóa"
          dong={() => datXoa(false)}
          lam={async () => (await goi('DELETE', `/api/hang-hoa/${r.id}`), bao('Đã xóa'), lai())}
        />
      )}
    </>
  );
}

export default function HangHoa() {
  const co = useCo();
  const [q, datQ] = useState('');
  const [file, datFile] = useState(false);
  const [ts] = useSearchParams();
  const [loc, datLoc] = useState({ nhom: '', thuong_hieu: '', vi_tri: '', ton: ts.get('ton') ?? '', loai: '', trang_thai: 'dang_ban' });
  const [hop, datHop] = useState<null | { id?: string; chep?: boolean }>(null);
  const [lan, datLan] = useState(0);
  const { data: nhom } = useTai<NhomHang[]>('/api/nhom-hang');
  const nhan = useTai<Record<'thuong_hieu' | 'vi_tri', { ten: string; so_hang: number }[]>>('/api/nhan-hang').data;
  const chon = (k: keyof typeof loc, ten: string, ds: [string, string][]) => (
    <O ten={ten}>
      <select value={loc[k]} onChange={(e) => datLoc({ ...loc, [k]: e.target.value })}>
        {ds.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </O>
  );
  const von = co('gia_von.xem');
  const cot: Cot<Hang>[] = [
    { ten: 'Mã hàng', sap: 'ma', ve: (r) => r.ma },
    {
      ten: 'Tên hàng',
      sap: 'ten',
      ve: (r) => (
        <>
          {r.co_anh && (
            <img
              src={`/api/hang-hoa/${r.id}/anh?v=${r.anh_ban}`}
              alt=""
              loading="lazy"
              style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 4, marginRight: 8, verticalAlign: 'middle' }}
            />
          )}
          {r.ten} {r.loai === 'combo' && <span className="the">Combo</span>}{' '}
          {r.theo_doi !== 'khong' && <span className="the">{r.theo_doi === 'lo' ? 'Lô' : 'Serial'}</span>}{' '}
          {!r.hoat_dong && <span className="the do">Ngừng bán</span>}
        </>
      ),
      csv: (r) => r.ten,
    },
    { ten: 'Đơn vị', ve: (r) => r.don_vi },
    { ten: 'Nhóm', ve: (r) => r.nhom },
    { ten: 'Giá bán', so: true, sap: 'gia_ban', ve: (r) => vnd(r.gia_ban), csv: (r) => r.gia_ban },
    ...(von ? [{ ten: 'Giá vốn', so: true, ve: (r: Hang) => vnd(r.gia_von), csv: (r: Hang) => Number(r.gia_von) }] : []),
    {
      ten: 'Tồn kho',
      so: true,
      sap: 'ton',
      ve: (r) =>
        r.loai === 'dich_vu' ? (
          'Dịch vụ'
        ) : (
          <span className={Number(r.ton) < Number(r.ton_min) || Number(r.ton) < 0 ? 'am dam' : ''}>{soLe(r.ton)}</span>
        ),
      csv: (r) => Number(r.ton),
      tong: (t) => soLe(t.ton),
    },
    ...(von
      ? [
          {
            ten: 'Giá trị tồn',
            so: true,
            ve: (r: Hang) => vnd(r.gia_tri),
            csv: (r: Hang) => Number(r.gia_tri),
            tong: (t: DongTong) => vnd(t.gia_tri),
          },
        ]
      : []),
    { ten: 'Ngày tạo', sap: 'tao_luc', ve: (r) => gio(r.tao_luc) },
  ];
  return (
    <main className="trang">
      <div className="tua">
        <h1>Hàng hóa</h1>
        <OTim gt={q} doi={datQ} goiY="Tìm theo tên, mã, mã vạch" />
        {co('hang.sua') && (
          <span className="day hang-nut">
            <button type="button" className="nut" onClick={() => datFile(true)}>
              <FileUp size={16} />
              Nhập từ Excel
            </button>
            <button type="button" className="nut chinh" onClick={() => datHop({})}>
              <Plus size={16} />
              Thêm hàng
            </button>
          </span>
        )}
      </div>
      <div className="co-loc">
        <BoLoc>
          {chon('nhom', 'Nhóm hàng', [['', 'Tất cả'], ...(nhom ?? []).map((n) => [n.id, `${n.ten} (${n.so_hang})`] as [string, string])])}
          {chon('ton', 'Tồn kho', [
            ['', 'Tất cả'],
            ['con', 'Còn hàng'],
            ['het', 'Hết hàng'],
            ['duoi_min', 'Dưới mức báo'],
            ['vuot_max', 'Trên mức báo'],
          ])}
          {chon('loai', 'Loại', [
            ['', 'Tất cả'],
            ['hang', 'Hàng hóa'],
            ['dich_vu', 'Dịch vụ'],
            ['combo', 'Combo'],
            ['san_xuat', 'Hàng sản xuất'],
            ['lo', 'Theo dõi lô'],
            ['serial', 'Theo dõi serial'],
          ])}
          {!!nhan?.thuong_hieu.length &&
            chon('thuong_hieu', 'Thương hiệu', [['', 'Tất cả'], ...nhan.thuong_hieu.map((n) => [n.ten, n.ten] as [string, string])])}
          {!!nhan?.vi_tri.length && chon('vi_tri', 'Vị trí', [['', 'Tất cả'], ...nhan.vi_tri.map((n) => [n.ten, n.ten] as [string, string])])}
          {chon('trang_thai', 'Trạng thái', [
            ['dang_ban', 'Đang bán'],
            ['ngung', 'Ngừng bán'],
            ['tat_ca', 'Tất cả'],
          ])}
        </BoLoc>
        <Bang<Hang>
          url="/api/hang-hoa"
          loc={{ ...loc, q: useCho(q) }}
          cot={cot}
          lamMoi={lan}
          file="hang-hoa"
          rong="Chưa có hàng nào ở đây. Bấm Thêm hàng, hoặc Nhập từ Excel để đưa cả danh sách vào. Đang tìm hay lọc thì bỏ bớt điều kiện"
          chiTiet={(r, lai) => <ChiTiet key={lan} r={r} lai={lai} mo={datHop} />}
        />
      </div>
      {file && <NhapFile dong={() => datFile(false)} xong={() => (datFile(false), datLan((n) => n + 1))} />}
      {hop && <FormHang {...hop} dong={() => datHop(null)} xong={() => datLan((n) => n + 1)} />}
    </main>
  );
}

export function BangGia() {
  const { data: ds, lai } = useTai<MaTen[]>('/api/bang-gia');
  const [id, datId] = useState('');
  const [q, datQ] = useState('');
  const [ten, datTen] = useState<string | null>(null);
  const [lan, datLan] = useState(0);
  const l = useLenh();
  const co = useCo();
  const dang = id || ds?.[0]?.id;
  const cho = useCho(q);
  return (
    <main className="trang">
      <div className="tua">
        <h1>Bảng giá</h1>
        {!!ds?.length && (
          <select aria-label="Bảng giá" style={{ width: 'auto' }} value={dang} onChange={(e) => datId(e.target.value)}>
            {ds.map((b) => (
              <option key={b.id} value={b.id}>
                {b.ten}
              </option>
            ))}
          </select>
        )}
        <OTim gt={q} doi={datQ} goiY="Tìm hàng" />
        <button type="button" className="nut chinh day" onClick={() => datTen('')}>
          <Plus size={16} />
          Thêm bảng giá
        </button>
      </div>
      {ds && !ds.length && <div className="khoi trong-rong">Chưa có bảng giá nào. Thêm bảng giá, ví dụ Giá sỉ, rồi nhập giá cho từng hàng.</div>}
      {dang && (
        <>
          <p className="mo">Để trống thì hàng đó bán theo giá chung. Gõ giá rồi bấm Enter để lưu.</p>
          <Bang<DongGia>
            key={dang}
            khoa="don_vi_id"
            url={`/api/bang-gia/${dang}/gia`}
            loc={{ q: cho }}
            lamMoi={lan}
            file="bang-gia"
            cot={[
              { ten: 'Mã hàng', ve: (r) => r.ma },
              { ten: 'Tên hàng', ve: (r) => r.ten },
              { ten: 'Đơn vị', ve: (r) => r.don_vi },
              ...(co('gia_von.xem')
                ? [{ ten: 'Giá vốn', so: true, ve: (r: DongGia) => vnd(r.gia_von), csv: (r: DongGia) => Number(r.gia_von) }]
                : []),
              { ten: 'Giá chung', so: true, ve: (r) => vnd(r.gia_chung), csv: (r) => r.gia_chung },
              {
                ten: 'Giá bảng này',
                so: true,
                csv: (r) => r.gia,
                ve: (r) => (
                  <OGia
                    key={`${r.gia}`}
                    r={r}
                    luu={async (gia) => (
                      await sua(`/api/bang-gia/${dang}/gia`, { don_vi_id: r.don_vi_id, gia }), bao(`Đã lưu giá ${r.ten}`), datLan((n) => n + 1)
                    )}
                  />
                ),
              },
            ]}
          />
        </>
      )}
      {ten !== null && (
        <Hop
          ten="Thêm bảng giá"
          dong={() => datTen(null)}
          duoi={
            <button type="submit" form="them-bang-gia" className="nut chinh" disabled={l.dang || !ten.trim()}>
              Lưu
            </button>
          }
        >
          <form
            id="them-bang-gia"
            onSubmit={(e) => {
              e.preventDefault();
              if (ten.trim())
                void l.chay(async () => {
                  const b = await gui<{ id: string }>('/api/bang-gia', { ten });
                  datTen(null);
                  datId(b.id);
                  lai();
                });
            }}
          >
            <O ten="Tên bảng giá">
              <input value={ten} onChange={(e) => datTen(e.target.value)} placeholder="Giá sỉ" />
            </O>
          </form>
        </Hop>
      )}
    </main>
  );
}
function OGia({ r, luu }: { r: Pick<DongGia, 'ten' | 'don_vi' | 'gia'>; luu: (g: number | null) => Promise<unknown> }) {
  const [g, dat] = useState<number | null>(r.gia);
  // Mỗi ô một khóa riêng: gõ nhanh sang dòng dưới thì giá dòng trên đang lưu không chặn giá dòng sau.
  const l = useLenh();
  const ghi = () => g !== r.gia && void l.chay(() => luu(g || null));
  return (
    <OSo
      gt={g}
      aria-label={`Giá ${r.ten} ${r.don_vi}`}
      style={{ width: 130 }}
      doi={dat}
      data-gia=""
      // Enter thì sang dòng dưới; rời ô là lưu, nên không gọi lưu hai lần.
      xong={() => {
        const ds = [...document.querySelectorAll<HTMLInputElement>('[data-gia]')];
        const ke = ds[ds.indexOf(document.activeElement as HTMLInputElement) + 1];
        if (ke) ke.focus();
        else ghi();
      }}
      onBlur={ghi}
    />
  );
}
