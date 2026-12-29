// Ô lọc dùng chung cho các màn báo cáo. Mỗi màn nêu những ô mình có; ô không nêu thì không gửi đi và không hiện.
import { X } from 'lucide-react';
import { useId, useState } from 'react';
import type { DanhMucHang, MaTen, NhomHang } from '../../../../shared/kieu.ts';
import { PHUONG_THUC, TRANG_THAI, thamSo, useDanhMuc, useTai } from '../../api.ts';
import { GoiY, O, Tich, useCho, useCo, useToi } from '../../ui.tsx';

export type TenO =
  | 'q'
  | 'nhom'
  | 'loai_hang'
  | 'thuong_hieu'
  | 'thuoc_tinh'
  | 'gop'
  | 'bang_gia'
  | 'kieu_ban'
  | 'kenh'
  | 'phuong_thuc'
  | 'nguoi_ban'
  | 'nguoi_tao'
  | 'khach'
  | 'nhom_khach'
  | 'nhom_ncc'
  | 'q_dt'
  | 'trang_thai'
  | 'loai_xuat';
/** Các ô lọc trên hàng hóa. */
export const LOC_HANG: TenO[] = ['q', 'nhom', 'loai_hang', 'thuong_hieu', 'thuoc_tinh'];
type Khoa = Exclude<TenO, 'nhom_khach' | 'nhom_ncc'> | 'gia_tri' | 'nhom_dt';
type Gt = Partial<Record<Khoa, string>>;
type Chon = [string, string][];

const CO_DINH: Partial<Record<Khoa, Chon>> = {
  loai_hang: [
    ['hang', 'Hàng hóa'],
    ['dich_vu', 'Dịch vụ'],
    ['combo', 'Combo'],
  ],
  kieu_ban: [
    ['tai_quay', 'Bán tại quầy'],
    ['giao_hang', 'Bán giao hàng'],
    ['khong_ro', 'Không xác định'],
  ],
  phuong_thuc: Object.entries(PHUONG_THUC),
  trang_thai: [
    ['chua_xong', 'Chưa giao xong'],
    ['cho', TRANG_THAI.cho![0]],
    ['mot_phan', TRANG_THAI.mot_phan![0]],
    ['hoan_thanh', TRANG_THAI.hoan_thanh![0]],
    ['huy', TRANG_THAI.huy![0]],
  ],
  loai_xuat: [
    ['huy', 'Xuất hủy'],
    ['noi_bo', 'Xuất dùng nội bộ'],
  ],
};

export interface CachLoc {
  o: TenO[];
  /** Kỳ đang xem, để kê thêm các kênh đã bán mà nay không còn trong Thiết lập. */
  ky: [string, string];
  /** Bảng giá ở báo cáo này chỉ dùng để lấy giá bán, không lọc phiếu. */
  chiLayGia?: boolean;
  /** Không có ô Không xác định: báo cáo này không có phiếu trả. */
  chiBan?: boolean;
}

/** Danh sách để chọn, chỉ hỏi máy chủ khi người dùng đã mở khung lọc. */
function useDanhSach({ o, ky }: CachLoc, mo: boolean) {
  const co = useCo();
  const toi = useToi();
  const can = (...t: TenO[]) => mo && t.some((x) => o.includes(x));
  const nhom = useDanhMuc<NhomHang[]>(can('nhom') ? '/api/nhom-hang' : null);
  const nhan = useDanhMuc<DanhMucHang>(can('thuong_hieu', 'thuoc_tinh') ? '/api/nhan-hang' : null);
  const bangGia = useDanhMuc<MaTen[]>(can('bang_gia') ? '/api/bang-gia' : null);
  const nguoi = useDanhMuc<MaTen[]>(can('nguoi_ban', 'nguoi_tao') ? '/api/nguoi-dung/ten' : null);
  const nhomDt = useDanhMuc<MaTen[]>(can('nhom_khach') ? '/api/nhom-khach' : can('nhom_ncc') && co('ncc.sua', 'nhap.tao') ? '/api/nhom-ncc' : null);
  const daBan = useTai<{ dong: { ten: string }[] }>(
    can('kenh') && co('bao_cao.xem') ? `/api/bao-cao/ban-hang?${thamSo({ theo: 'kenh', tu: ky[0], den: ky[1] })}` : null,
  ).data;
  const ten = (ds: { ten: string }[] = []): Chon => ds.map((x) => [x.ten, x.ten]);
  const ma = (ds: MaTen[] = []): Chon => ds.map((x) => [x.id, x.ten]);
  const kenh = new Set([...toi.thiet_lap.kenh_ban, ...(daBan?.dong ?? []).map((x) => x.ten)]);
  kenh.delete('Chưa ghi kênh');
  return {
    nhom: (nhom ?? []).map((x): [string, string] => [x.id, x.duong]),
    thuong_hieu: ten(nhan?.thuong_hieu),
    thuoc_tinh: ten(nhan?.thuoc_tinh),
    gia_tri: (t?: string) => ten(nhan?.thuoc_tinh.find((x) => x.ten === t)?.gia_tri),
    bang_gia: ma(bangGia),
    nguoi_ban: ma(nguoi),
    nguoi_tao: ma(nguoi),
    nhom_dt: ten(nhomDt),
    kenh: [...[...kenh].map((k): [string, string] => [k, k]), [':trong', 'Chưa ghi kênh']] as Chon,
  };
}

/**
 * Trả về `loc` để gửi máy chủ và `khung` để đặt trên báo cáo.
 * Dòng "Đang lọc" nằm ngoài khung nên vẫn thấy khi khung đã gập, và có trên tờ in.
 */
export function useLoc(cach: CachLoc) {
  const { o } = cach;
  const co = useCo();
  const id = useId();
  const [mo, datMo] = useState(false);
  const [gt, datGt] = useState<Gt>({});
  // Tên của thứ đang chọn, để dòng Đang lọc không phải chờ danh sách.
  const [ten, datTen] = useState<Partial<Record<Khoa, string>>>({});
  const ds = useDanhSach(cach, mo);
  const khoa = o.flatMap((x): Khoa[] => (x === 'thuoc_tinh' ? [x, 'gia_tri'] : x === 'nhom_khach' || x === 'nhom_ncc' ? ['nhom_dt'] : [x]));
  const dung = Object.fromEntries(khoa.filter((k) => gt[k]).map((k) => [k, gt[k]])) as Gt;
  const [q, qDt] = [useCho(gt.q ?? ''), useCho(gt.q_dt ?? '')];
  const loc: Gt = { ...dung, ...(o.includes('q') && { q }), ...(o.includes('q_dt') && { q_dt: qDt }) };
  const doi = (k: Khoa, v: string, t = '') => (datGt({ ...gt, [k]: v, ...(k === 'thuoc_tinh' && { gia_tri: '' }) }), datTen({ ...ten, [k]: t }));

  const chon = (k: Khoa, nhan: string, cac: Chon, trong = 'Tất cả') => (
    <O key={k} ten={nhan}>
      <select value={gt[k] ?? ''} onChange={(e) => doi(k, e.target.value, e.target.selectedOptions[0]?.text)}>
        <option value="">{trong}</option>
        {/* Danh sách chưa về thì vẫn hiện đúng thứ đang chọn. */}
        {gt[k] && !cac.some(([v]) => v === gt[k]) && <option value={gt[k]}>{ten[k]}</option>}
        {cac.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </O>
  );
  const chu = (k: 'q' | 'q_dt', nhan: string) => (
    <O key={k} ten={nhan}>
      <input type="search" maxLength={300} value={gt[k] ?? ''} onChange={(e) => doi(k, e.target.value, e.target.value)} />
    </O>
  );
  const boKhongRo = (cac: Chon) => (cach.chiBan ? cac.filter(([v]) => v !== 'khong_ro') : cac);
  const ve: Record<TenO, () => React.ReactNode> = {
    q: () => chu('q', 'Tên, mã hàng'),
    nhom: () => chon('nhom', 'Nhóm hàng', ds.nhom),
    loai_hang: () => chon('loai_hang', 'Loại hàng', CO_DINH.loai_hang!),
    thuong_hieu: () => chon('thuong_hieu', 'Thương hiệu', ds.thuong_hieu),
    thuoc_tinh: () => [
      chon('thuoc_tinh', 'Thuộc tính', ds.thuoc_tinh),
      gt.thuoc_tinh && chon('gia_tri', gt.thuoc_tinh, ds.gia_tri(gt.thuoc_tinh), 'Mọi giá trị'),
    ],
    gop: () => <Tich key="gop" ten="Gộp hàng cùng loại" co={gt.gop === '1'} doi={(v) => doi('gop', v ? '1' : '')} />,
    bang_gia: () =>
      cach.chiLayGia
        ? chon('bang_gia', 'Tính giá bán theo bảng giá', ds.bang_gia, 'Giá chung')
        : chon('bang_gia', 'Bảng giá', boKhongRo([['chung', 'Giá chung'], ...ds.bang_gia, ['khong_ro', 'Không xác định']])),
    kieu_ban: () => chon('kieu_ban', 'Phương thức bán', boKhongRo(CO_DINH.kieu_ban!)),
    kenh: () => chon('kenh', 'Kênh bán', ds.kenh),
    phuong_thuc: () => chon('phuong_thuc', 'Phương thức thanh toán', CO_DINH.phuong_thuc!),
    nguoi_ban: () => chon('nguoi_ban', 'Nhân viên', ds.nguoi_ban),
    nguoi_tao: () => chon('nguoi_tao', 'Người tạo', ds.nguoi_tao),
    khach: () =>
      co('khach.sua', 'khach.no', 'ban.tao') && (
        <O key="khach" ten="Khách hàng">
          {gt.khach ? (
            <span className="da-chon">
              <b>{ten.khach}</b>
              <button type="button" className="nut trong" aria-label="Bỏ chọn khách" onClick={() => doi('khach', '')}>
                <X size={16} />
              </button>
            </span>
          ) : (
            <GoiY<MaTen & { ma: string }>
              id={`${id}khach`}
              goiY="Tìm tên, mã, số điện thoại"
              url={(t) => `/api/doi-tac?${thamSo({ loai: 'khach', co: 10, q: t })}`}
              ve={(k) => (
                <span>
                  <b>{k.ten}</b> <span className="mo nho">{k.ma}</span>
                </span>
              )}
              chon={(k) => doi('khach', k.id, k.ten)}
            />
          )}
        </O>
      ),
    nhom_khach: () => chon('nhom_dt', 'Nhóm khách', ds.nhom_dt),
    nhom_ncc: () => chon('nhom_dt', 'Nhóm nhà cung cấp', ds.nhom_dt),
    q_dt: () => chu('q_dt', o.includes('nhom_ncc') ? 'Tên, mã nhà cung cấp' : 'Tên, mã khách'),
    trang_thai: () => chon('trang_thai', 'Trạng thái', CO_DINH.trang_thai!, 'Tất cả, trừ đơn hủy'),
    loai_xuat: () => chon('loai_xuat', 'Loại xuất', CO_DINH.loai_xuat!),
  };
  const NHAN: Partial<Record<Khoa, string>> = {
    bang_gia: 'bảng giá',
    kenh: 'kênh',
    nguoi_ban: 'nhân viên',
    nguoi_tao: 'người tạo',
    khach: 'khách',
    nhom: 'nhóm hàng',
    nhom_dt: 'nhóm',
    thuoc_tinh: 'thuộc tính',
    q: 'tên hàng có',
    q_dt: 'tên có',
  };
  const dangLoc = khoa
    .filter((k) => dung[k])
    .map((k) => (k === 'gop' ? 'gộp hàng cùng loại' : [NHAN[k], ten[k]].filter(Boolean).join(' ')))
    .join(', ');
  const khung = (
    <>
      <details className="khoi loc-bc khong-in" onToggle={(e) => datMo(e.currentTarget.open)}>
        <summary>Bộ lọc</summary>
        <div>{o.map((x) => ve[x]())}</div>
      </details>
      {dangLoc && (
        <p className="dang-loc">
          <span>Đang lọc: {dangLoc}</span>
          <button type="button" className="nut khong-in" onClick={() => (datGt({}), datTen({}))}>
            <X size={14} />
            Bỏ lọc
          </button>
        </p>
      )}
    </>
  );
  return { loc, khung, dangLoc: !!dangLoc };
}
