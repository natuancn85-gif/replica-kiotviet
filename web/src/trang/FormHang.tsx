// Form thêm, sửa, sao chép một mặt hàng.
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { DanhMucHang, Hang, MaTen, NhomHang, ThanhPhan, ThuocTinh } from '../../../shared/kieu.ts';
import { gui, lay, oVuaDoi, sua, THUE_SUAT, useDanhMuc, useTai, vnd } from '../api.ts';
import { bao, baoLoi, Cuon, GoiY, type HangTim, Hop, O, OSo, Tich, useCo, useLenh, useToi, viSaoMo } from '../ui.tsx';
import { TrungTenHang } from './OChung.tsx';

interface DvPhu {
  id?: string | null;
  ten: string;
  quy_doi: number;
  gia_ban: number;
  ma_vach: string;
  ban_truc_tiep: boolean;
  gia_bang: GiaBang;
}
/** Giá riêng theo mã bảng giá. Bảng không có ở đây hoặc để trống thì bán theo giá chung. */
type GiaBang = Record<string, number | null>;
interface Tp {
  hang_hoa_id: string;
  ma: string;
  ten: string;
  don_vi: string;
  so_luong: number;
  gia_von?: number;
}
interface ThanhPhanHang extends ThanhPhan {
  don_vi: string;
  ton: string;
  gia_von?: string;
}
/** Một mặt hàng mở ra xem đủ. */
export interface HangDayDu extends Hang {
  anh: string;
  anh_phu: string[];
  gia_bang: { don_vi_id: string; bang_gia_id: string; gia: number }[];
  thanh_phan: ThanhPhanHang[];
  hang_cung_loai: { id: string; ma: string; ten: string }[];
  don_vi_phu: { id: string; ten: string; quy_doi: string; gia_ban: number; ma_vach: string | null; ban_truc_tiep: boolean }[];
  theo_chi_nhanh: { id: string; ten: string; ton: string; gia_von?: string; dat_khach: string; dat_ncc: string }[];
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
  anh_phu: [] as string[],
  trong_luong: 0,
  ban_truc_tiep: true,
  goc_truc_tiep: true,
  tich_diem: true,
  mau_ghi_chu: '',
  thuoc_tinh: [] as ThuocTinh[],
  chi_nhanh_ids: null as string[] | null,
  gia_bang: {} as GiaBang,
};
const DV_MOI: DvPhu = { ten: '', quy_doi: 0, gia_ban: 0, ma_vach: '', ban_truc_tiep: true, gia_bang: {} };
/** Chỉ gửi bảng giá vừa đổi, để không đè giá người khác vừa đặt ở bảng khác. */
const guiGia = (g: GiaBang, lucMo: GiaBang = {}) =>
  Object.entries(g).flatMap(([bang_gia_id, gia]) => (gia === (lucMo[bang_gia_id] ?? null) ? [] : [{ bang_gia_id, gia }]));

/** Hàng đã ghi gì trong phần Thêm thông tin thì lúc sửa mở sẵn phần đó. */
const coThem = (h: HangDayDu) =>
  h.loai !== 'hang' ||
  h.theo_doi !== 'khong' ||
  h.san_xuat ||
  !h.ban_truc_tiep ||
  !h.goc_truc_tiep ||
  !h.tich_diem ||
  !!h.chi_nhanh_ids ||
  [h.mau_ghi_chu, h.thuoc_tinh.length, h.gia_bang.length, Number(h.trong_luong), h.anh_phu.length].some(Boolean) ||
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
  /** Số liệu lúc biểu mẫu vừa mở. */
  const lucMo = useRef(b);
  const [san, datSan] = useState(!id);
  const nhom = useTai<NhomHang[]>('/api/nhom-hang');
  const bangGia = useDanhMuc<MaTen[]>('/api/bang-gia') ?? [];
  const [nhomMoi, datNhomMoi] = useState<string | null>(null);
  const [cungLoai, datCungLoai] = useState(false);
  const [them, datThem] = useState(false);
  const l = useLenh();
  const oTen = useRef<HTMLInputElement>(null);
  const moi = !id || chep;
  const tl = useToi().thiet_lap;
  const combo = b.loai === 'combo';
  const co = useCo();
  const suaGia = co('gia.sua');
  const duocKhaiTon = co('kho.kiem') || co('nhap.tao');
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ nạp một lần cho mỗi mặt hàng, chạy lại sẽ mất chữ đang gõ
  useEffect(() => {
    if (!id) return;
    lay<HangDayDu>(`/api/hang-hoa/${id}`).then(
      (h) => {
        const gia = (dv: string) => Object.fromEntries(h.gia_bang.filter((g) => g.don_vi_id === dv).map((g) => [g.bang_gia_id, g.gia]));
        const mo: typeof b = {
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
            ban_truc_tiep: d.ban_truc_tiep,
            gia_bang: gia(d.id),
          })),
          anh_phu: h.anh_phu,
          trong_luong: Number(h.trong_luong),
          ban_truc_tiep: h.ban_truc_tiep,
          goc_truc_tiep: h.goc_truc_tiep,
          tich_diem: h.tich_diem,
          mau_ghi_chu: h.mau_ghi_chu,
          thuoc_tinh: h.thuoc_tinh,
          chi_nhanh_ids: h.chi_nhanh_ids,
          gia_bang: gia(h.don_vi_id),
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
        };
        // Sao chép thì mọi giá riêng đều phải ghi cho hàng mới, nên không có gì để so.
        if (!chep) lucMo.current = mo;
        dat(mo);
        datThem(coThem(h));
        datSan(true);
      },
      (e) => (baoLoi(e), dong()),
    );
  }, [id]);
  useEffect(() => {
    if (san && id) oTen.current?.focus();
  }, [san, id]);
  const chu = (k: 'ten' | 'ma' | 'ma_vach' | 'don_vi' | 'thuong_hieu' | 'vi_tri', ten: string, goiY = '') => (
    <O ten={ten} bat={k === 'ten' || k === 'don_vi'}>
      <input ref={k === 'ten' ? oTen : undefined} value={b[k]} placeholder={goiY} onChange={(e) => dat({ ...b, [k]: e.target.value })} />
    </O>
  );
  const so = (k: 'gia_ban' | 'ton_min' | 'ton_max' | 'ton_dau' | 'gia_von_dau' | 'trong_luong', ten: string, le = 0) => (
    <O ten={ten}>
      <OSo gt={b[k]} le={le} toiDa={le ? 1e6 : 1e11} doi={(n) => dat((x) => ({ ...x, [k]: n }))} />
    </O>
  );
  const suaDv = (i: number, o: Partial<DvPhu>) => dat((x) => ({ ...x, don_vi_phu: x.don_vi_phu.map((d, j) => (j === i ? { ...d, ...o } : d)) }));
  const luu = (tiep: boolean) =>
    l.chay(async () => {
      const coTp = combo || b.san_xuat;
      const cu = lucMo.current;
      const gt = {
        ...b,
        vua_doi: moi ? undefined : oVuaDoi(cu, b),
        nhom_id: b.nhom_id || null,
        ton_dau: b.loai === 'hang' && b.theo_doi === 'khong' ? b.ton_dau : 0,
        cung_loai: chep && !cungLoai ? null : b.cung_loai,
        thanh_phan: coTp ? b.thanh_phan.map(({ hang_hoa_id, so_luong }) => ({ hang_hoa_id, so_luong })) : [],
        // Người không được sửa giá thì không gửi, máy chủ giữ nguyên giá đang có.
        gia_bang: suaGia ? guiGia(b.gia_bang, cu.gia_bang) : undefined,
        don_vi_phu: b.don_vi_phu.map((d) => ({
          ...d,
          gia_bang: suaGia ? guiGia(d.gia_bang, cu.don_vi_phu.find((x) => x.id && x.id === d.id)?.gia_bang) : undefined,
        })),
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
    b.thuoc_tinh.every((t) => t.ten.trim() && t.gia_tri.trim()) &&
    (!b.chi_nhanh_ids || b.chi_nhanh_ids.length > 0) &&
    b.don_vi_phu.every((d) => d.ten.trim() && d.quy_doi > 1) &&
    (!(combo || b.san_xuat) || (b.thanh_phan.length > 0 && b.thanh_phan.every((t) => t.so_luong > 0)));
  const viSao = viSaoMo(
    b.thuoc_tinh.some((t) => !t.ten.trim() || !t.gia_tri.trim()) && 'Thuộc tính nào cũng phải có tên và giá trị',
    b.chi_nhanh_ids?.length === 0 && 'Chọn ít nhất một chi nhánh',
    b.don_vi_phu.some((d) => !d.ten.trim() || d.quy_doi <= 1) && 'Đơn vị thêm nào cũng phải có tên và số quy đổi lớn hơn 1',
    (combo || b.san_xuat) && !b.thanh_phan.length && 'Chọn hàng thành phần',
    (combo || b.san_xuat) && b.thanh_phan.some((t) => !(t.so_luong > 0)) && 'Gõ số lượng của từng hàng thành phần',
  );
  const vonTp = b.thanh_phan.every((t) => t.gia_von !== undefined) ? b.thanh_phan.reduce((a, t) => a + t.so_luong * t.gia_von!, 0) : null;
  const suaTp = (i: number, so_luong: number) => dat((x) => ({ ...x, thanh_phan: x.thanh_phan.map((t, j) => (j === i ? { ...t, so_luong } : t)) }));
  const ten = moi ? 'Thêm hàng hóa' : 'Sửa hàng hóa';
  // Chưa có dữ liệu thì chưa cho nhập: lúc dữ liệu về sẽ ghi đè lên phần vừa nhập.
  if (!san)
    return (
      <Hop rong ten={ten} dong={dong}>
        <p className="mo">Đang tải</p>
      </Hop>
    );
  return (
    <Hop
      rong
      ten={ten}
      dong={dong}
      duoi={
        <>
          {moi && (
            <button type="button" className="nut" disabled={l.dang || !du} data-thieu={viSao ?? ''} onClick={() => luu(true)}>
              Lưu và thêm tiếp
            </button>
          )}
          <button type="button" className="nut chinh" disabled={l.dang || !du} data-thieu={viSao} onClick={() => luu(false)}>
            Lưu
          </button>
        </>
      }
    >
      <div className="luoi2">
        <div>
          {chu('ten', 'Tên hàng')}
          <TrungTenHang ten={b.ten} bo={[chep ? null : id, chep && !cungLoai ? null : b.cung_loai]} />
        </div>
        <O ten="Nhóm hàng">
          {nhomMoi === null ? (
            <select value={b.nhom_id} onChange={(e) => (e.target.value === '+' ? datNhomMoi('') : dat({ ...b, nhom_id: e.target.value }))}>
              <option value="">Chưa có nhóm</option>
              {nhom.data?.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.duong}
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
            {so('trong_luong', 'Trọng lượng, tính bằng gam', 3)}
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
              <button type="button" className="nut" onClick={() => dat({ ...b, anh: b.anh_phu[0] ?? '', anh_phu: b.anh_phu.slice(1) })}>
                Bỏ ảnh
              </button>
            )}
          </div>
          {b.anh && <AnhPhu ten={b.ten} ds={b.anh_phu} doi={(f) => dat((x) => ({ ...x, anh_phu: f(x.anh_phu) }))} />}
          <OThuocTinh ds={b.thuoc_tinh} doi={(thuoc_tinh) => dat((x) => ({ ...x, thuoc_tinh }))} />
          <fieldset className="o-nhom">
            <legend>Cách bán</legend>
            <div className="cot">
              <Tich ten="Bán trực tiếp" co={b.ban_truc_tiep} doi={(v) => dat({ ...b, ban_truc_tiep: v })} />
              {!b.ban_truc_tiep && (
                <p className="mo nho sat">Hàng này không hiện khi bán và đặt hàng ở quầy. Vẫn nhập kho, kiểm kho và nằm trong combo như thường.</p>
              )}
              <Tich ten="Tích điểm cho khách" co={b.tich_diem} doi={(v) => dat({ ...b, tich_diem: v })} />
              <ChonChiNhanh ids={b.chi_nhanh_ids} doi={(v) => dat((x) => ({ ...x, chi_nhanh_ids: v }))} />
              <O ten="Mẫu ghi chú khi bán, đặt hàng">
                <textarea
                  rows={2}
                  maxLength={500}
                  value={b.mau_ghi_chu}
                  placeholder="Chữ này tự điền vào ghi chú của dòng hàng"
                  onChange={(e) => dat({ ...b, mau_ghi_chu: e.target.value })}
                />
              </O>
            </div>
          </fieldset>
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
              {b.don_vi_phu.length > 0 && b.ban_truc_tiep && (
                <div style={{ marginBottom: 8 }}>
                  <Tich ten={`Bán lẻ theo ${b.don_vi || 'đơn vị cơ bản'}`} co={b.goc_truc_tiep} doi={(v) => dat({ ...b, goc_truc_tiep: v })} />
                </div>
              )}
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
                  {b.ban_truc_tiep && (
                    <Tich ten={`Bán lẻ theo ${d.ten || 'đơn vị này'}`} co={d.ban_truc_tiep} doi={(v) => suaDv(i, { ban_truc_tiep: v })} />
                  )}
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
              <button type="button" className="nut" onClick={() => dat({ ...b, don_vi_phu: [...b.don_vi_phu, { ...DV_MOI }] })}>
                <Plus size={16} />
                Thêm đơn vị
              </button>
            </div>
          )}
          {suaGia && bangGia.length > 0 && (
            <GiaTheoBang
              bang={bangGia}
              dv={[
                { ten: b.don_vi, gia_ban: b.gia_ban, gia: b.gia_bang },
                ...b.don_vi_phu.map((d) => ({ ten: d.ten, gia_ban: d.gia_ban, gia: d.gia_bang })),
              ]}
              doi={(i, bg, gia) =>
                i === 0
                  ? dat((x) => ({ ...x, gia_bang: { ...x.gia_bang, [bg]: gia } }))
                  : suaDv(i - 1, { gia_bang: { ...b.don_vi_phu[i - 1]!.gia_bang, [bg]: gia } })
              }
            />
          )}
        </div>
      </details>
    </Hop>
  );
}

/** Ảnh thứ hai đến thứ năm. Chọn một lần được nhiều ảnh. */
function AnhPhu({ ten, ds, doi }: { ten: string; ds: string[]; doi: (f: (cu: string[]) => string[]) => void }) {
  return (
    <div className="cot">
      <span className="mo nho">Ảnh thứ hai đến thứ năm</span>
      <div className="hang-nut">
        {ds.map((a, i) => (
          <span key={i} className="anh-phu">
            <img src={a} alt={`Ảnh thứ ${i + 2} của ${ten}`} />
            <button type="button" className="nut" aria-label={`Bỏ ảnh thứ ${i + 2}`} onClick={() => doi((x) => x.filter((_, j) => j !== i))}>
              <Trash2 size={14} />
            </button>
          </span>
        ))}
        {ds.length < 4 && (
          <label className="nut" style={{ position: 'relative' }}>
            <Plus size={16} />
            Thêm ảnh khác
            <input
              type="file"
              accept="image/*"
              multiple
              aria-label="Chọn thêm ảnh khác"
              style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
              onChange={(e) => {
                const f = [...(e.target.files ?? [])];
                e.target.value = '';
                if (f.length > 4 - ds.length) bao('Mỗi hàng tối đa 5 ảnh, ảnh thừa đã bỏ qua');
                void Promise.all(f.slice(0, 4 - ds.length).map(thuNho)).then((moi) => doi((x) => [...x, ...moi].slice(0, 4)), baoLoi);
              }}
            />
          </label>
        )}
      </div>
    </div>
  );
}

/** Màu, cỡ, chất liệu. Gợi ý tên và giá trị đang dùng để không ghi mỗi hàng một kiểu. */
function OThuocTinh({ ds, doi }: { ds: ThuocTinh[]; doi: (ds: ThuocTinh[]) => void }) {
  const ma = useId();
  const dm = useDanhMuc<DanhMucHang>('/api/nhan-hang')?.thuoc_tinh ?? [];
  const suaO = (i: number, o: Partial<ThuocTinh>) => doi(ds.map((t, j) => (j === i ? { ...t, ...o } : t)));
  return (
    <fieldset className="o-nhom">
      <legend>Thuộc tính</legend>
      <datalist id={ma}>
        {dm.map((t) => (
          <option key={t.ten} value={t.ten} />
        ))}
      </datalist>
      {ds.map((t, i) => (
        <div key={i} className="dong-thuoc-tinh">
          <O ten="Tên thuộc tính">
            <input list={ma} maxLength={50} value={t.ten} placeholder="Màu" onChange={(e) => suaO(i, { ten: e.target.value })} />
          </O>
          <O ten="Giá trị">
            <input list={`${ma}${i}`} maxLength={200} value={t.gia_tri} placeholder="Đỏ" onChange={(e) => suaO(i, { gia_tri: e.target.value })} />
          </O>
          <datalist id={`${ma}${i}`}>
            {dm
              .find((x) => x.ten.toLowerCase() === t.ten.trim().toLowerCase())
              ?.gia_tri.map((g) => (
                <option key={g.ten} value={g.ten} />
              ))}
          </datalist>
          <button type="button" className="nut trong" aria-label={`Bỏ thuộc tính ${t.ten}`} onClick={() => doi(ds.filter((_, j) => j !== i))}>
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      {ds.length < 10 && (
        <button type="button" className="nut" onClick={() => doi([...ds, { ten: '', gia_tri: '' }])}>
          <Plus size={16} />
          Thêm thuộc tính
        </button>
      )}
    </fieldset>
  );
}

/** Hàng bán ở chi nhánh nào. Cửa hàng một chi nhánh thì không cần hỏi. */
function ChonChiNhanh({ ids, doi }: { ids: string[] | null; doi: (v: string[] | null) => void }) {
  const ds = (useDanhMuc<(MaTen & { hoat_dong: boolean })[]>('/api/chi-nhanh') ?? []).filter((n) => n.hoat_dong || ids?.includes(n.id));
  if (ds.length < 2 && !ids) return null;
  return (
    <div className="cot">
      <O ten="Chi nhánh kinh doanh">
        <select value={ids ? 'chon' : ''} onChange={(e) => doi(e.target.value ? ds.map((n) => n.id) : null)}>
          <option value="">Mọi chi nhánh</option>
          <option value="chon">Chỉ những chi nhánh được chọn</option>
        </select>
      </O>
      {ids && (
        <div className="luoi2">
          {ds.map((n) => (
            <Tich key={n.id} ten={n.ten} co={ids.includes(n.id)} doi={(v) => doi(v ? [...ids, n.id] : ids.filter((x) => x !== n.id))} />
          ))}
        </div>
      )}
      {ids?.length === 0 && <p className="loi">Chọn ít nhất một chi nhánh được bán.</p>}
    </div>
  );
}

/** Giá riêng của từng đơn vị ở mỗi bảng giá, ghi cùng lúc với hàng. */
function GiaTheoBang({
  bang,
  dv,
  doi,
}: {
  bang: MaTen[];
  dv: { ten: string; gia_ban: number; gia: GiaBang }[];
  doi: (donVi: number, bang: string, gia: number | null) => void;
}) {
  return (
    <fieldset className="o-nhom">
      <legend>Giá theo bảng giá</legend>
      <p className="mo nho sat">Để trống thì bán theo giá chung.</p>
      <Cuon>
        <table>
          <thead>
            <tr>
              <th>Bảng giá</th>
              {dv.map((d, i) => (
                <th key={i} className="so">
                  {d.ten || 'Đơn vị mới'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="mo">Giá chung</td>
              {dv.map((d, i) => (
                <td key={i} className="so mo">
                  {vnd(d.gia_ban)}
                </td>
              ))}
            </tr>
            {bang.map((b) => (
              <tr key={b.id}>
                <td>{b.ten}</td>
                {dv.map((d, i) => (
                  <td key={i} className="so">
                    <OSo
                      gt={d.gia[b.id] ?? null}
                      toiDa={1e11}
                      aria-label={`${b.ten}, theo ${d.ten || 'đơn vị mới'}`}
                      style={{ width: 120 }}
                      doi={(n) => doi(i, b.id, n || null)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
    </fieldset>
  );
}
