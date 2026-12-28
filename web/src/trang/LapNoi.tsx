// Phần nối của màn lập phiếu: đặt nhà cung cấp cho một đơn của khách, xuất phụ tùng cho một phiếu sửa chữa,
// và những số giúp người mua biết nên đặt bao nhiêu, giá lần trước là bao nhiêu.
import { Link } from 'react-router-dom';
import type { HangCuaPhieu, PhieuDayDu, PhieuTrongDanhSach } from '../../../shared/kieu.ts';
import type { DongThieu, DonThieu, PhieuNoi, PhieuSuaDayDu } from '../../../shared/kieu-noi.ts';
import { veDong } from '../../../shared/tinh.ts';
import { gio, gui, lay, soLe, thamSo, useTai, vnd } from '../api.ts';
import { useCo, useToi } from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { type DongPhieu, tuHang } from './dong-phieu.ts';
import { NoiSua, NutNoi } from './Noi.tsx';

/** Phiếu đang lập làm cho việc nào. Ô không có: chưa biết, nên lúc lưu máy chủ giữ như phiếu tạm đang ghi. Ô trống: người dùng đã bỏ nối. */
export interface NoiLap {
  /** Đơn đặt hàng nhập này đặt cho đơn nào của khách. */
  cho?: (PhieuNoi & { ten?: string | null; hen?: string | null; thieu?: DongThieu[] }) | null;
  /** Phiếu xuất này lấy phụ tùng cho phiếu sửa nào. */
  sua?: (PhieuNoi & { ten_hang: string }) | null;
}
const ngay = (s: string) => s.split('-').reverse().join('/');

/** Phiếu tạm mở lại thì nối như lúc lưu. */
export const noiCuaTam = ({ loai, noi }: PhieuDayDu): NoiLap => ({
  ...(loai === 'DN' ? { cho: noi.cho_don } : {}),
  ...(noi.sua_chua[0] ? { sua: noi.sua_chua[0] } : {}),
});
/** Các ô gửi kèm lúc lưu phiếu. */
export const guiNoi = ({ cho, sua }: NoiLap) => ({
  ...(cho === undefined ? {} : { cho_don_id: cho?.id ?? null }),
  ...(sua === undefined ? {} : { sua_chua_id: sua?.id ?? null }),
});

/** Hàng còn thiếu của một đơn khách đặt, thành sẵn các dòng của đơn đặt nhà cung cấp. */
export async function napChoDon(id: string, giaSan: (h: HangCuaPhieu) => number): Promise<{ noi: NoiLap; dong: DongPhieu[] }> {
  const d = await lay<DonThieu>(`/api/dat-hang/${id}/con-thieu`);
  const can = d.dong.filter((h) => !h.san_xuat && Number(h.thieu) > 0);
  const so = can.length ? await gui<HangCuaPhieu[]>('/api/phieu/hang', { hang: can.map((h) => h.hang_hoa_id) }) : [];
  const dong = can.flatMap((h) => {
    const r = so.find((k) => k.don_vi_id === h.don_vi_id);
    return r ? [{ ...tuHang(r, Number(h.thieu)), gia: giaSan(r), chuaThue: giaSan(r) }] : [];
  });
  return { noi: { cho: { id: d.id, ma: d.ma, ten: d.doi_tac, hen: d.hen_ngay, thieu: d.dong } }, dong };
}
export async function napSua(id: string) {
  const s = await lay<PhieuSuaDayDu>(`/api/sua-chua/${id}`);
  return { noi: { sua: { id: s.id, ma: s.ma, ten_hang: s.ten_hang } } satisfies NoiLap, ly_do: 'Phụ tùng sửa chữa', nguoi_nhan: s.ky_thuat ?? '' };
}

/** Câu ở đầu cột phải: phiếu này làm cho việc nào, và nút bỏ nối. */
export function KhungNoi({ noi, doi }: { noi: NoiLap; doi: (n: NoiLap) => void }) {
  const co = useCo();
  const { dung_san_xuat } = useToi().thiet_lap;
  const { cho, sua } = noi;
  const thieu = cho?.thieu?.filter((h) => Number(h.thieu) > 0) ?? [];
  const tuLam = thieu.filter((h) => h.san_xuat);
  if (!cho && !sua) return null;
  return (
    <div className="khung-noi">
      <div className="hang-nut">
        {cho ? (
          <span>
            Đặt cho đơn <NoiPhieu id={cho.id} ma={cho.ma} loai="DH" />
            {cho.ten && ` của ${cho.ten}`}
            {cho.hen && `, hẹn giao ${ngay(cho.hen)}`}
          </span>
        ) : (
          <span>
            Phụ tùng cho phiếu sửa <NoiSua id={sua!.id} ma={sua!.ma} />, {sua!.ten_hang}
          </span>
        )}
        <button type="button" className="nut trong day" onClick={() => doi(cho ? { ...noi, cho: null } : { ...noi, sua: null })}>
          Bỏ nối
        </button>
      </div>
      {cho?.thieu && !thieu.length && <p className="mo">Tồn kho và hàng đang về đủ cho các đơn khách đặt, không cần đặt thêm.</p>}
      {tuLam.length > 0 && (
        <p className="mo">
          Hàng tự sản xuất còn thiếu: {tuLam.map((h) => `${h.ten} ${soLe(h.thieu)} ${h.don_vi}`).join(', ')}.{' '}
          {dung_san_xuat && co('kho.san_xuat') && <Link to={`/phieu/SX/lap?hang=${tuLam[0]!.hang_hoa_id}`}>Lập phiếu sản xuất</Link>}
        </p>
      )}
    </div>
  );
}

/** Dưới tên hàng ở phiếu mua: hàng đang chờ, và giá lần nhập trước. Ưu tiên lần trước của đúng nhà cung cấp đang chọn. */
export function NhacNhap({ d, h, dung }: { d: DongPhieu; h: HangCuaPhieu | undefined; dung: (gia: number) => void }) {
  if (!h) return null;
  const cho = [
    Number(h.dat_khach) > 0 && `Khách đang đặt ${soLe(Number(h.dat_khach) / d.quyDoi)}`,
    Number(h.dat_ncc) > 0 && `Đặt nhà cung cấp chưa về ${soLe(Number(h.dat_ncc) / d.quyDoi)}`,
  ].filter(Boolean);
  const lan = h.ncc_cuoi ?? h.nhap_cuoi;
  const gia = lan?.gia == null ? null : veDong(lan.gia * d.quyDoi);
  return (
    <>
      {cho.length > 0 && <div className="mo nho">{cho.join(' · ')}</div>}
      {lan && gia !== null && (
        <div className="mo nho">
          Lần trước nhập {vnd(gia)}
          {!h.ncc_cuoi && lan.ncc && ` của ${lan.ncc}`}, <NoiPhieu id={lan.phieu_id} ma={lan.ma} loai="PN" /> {gio(lan.luc).split(' ')[1]}
          {gia !== d.gia && (
            <>
              {' '}
              <NutNoi bam={() => dung(gia)}>Dùng giá này</NutNoi>
            </>
          )}
        </div>
      )}
    </>
  );
}

/** Nhà cung cấp đang chọn còn đơn đặt chưa giao đủ: nhập theo đơn thì đơn đó mới hết chờ. */
export function DonCuaNcc({ ncc }: { ncc: string }) {
  const { data } = useTai<{ dong: PhieuTrongDanhSach[]; tong_so: number }>(
    `/api/chung-tu?${thamSo({ loai: 'DN', doi_tac: ncc, trang_thai: 'cho,mot_phan', co: 5 })}`,
  );
  if (!data?.dong.length) return null;
  return (
    <div className="khung-noi">
      <p>Nhà cung cấp này còn {data.tong_so} đơn đặt chưa giao đủ. Hàng về theo đơn nào thì nhập theo đơn đó:</p>
      <ul className="xep">
        {data.dong.map((r) => (
          <li key={r.id}>
            <span>
              <NoiPhieu id={r.id} ma={r.ma} />
              {r.hen_ngay && `, hẹn ${ngay(r.hen_ngay)}`}
            </span>
            <Link to={`/phieu/PN/lap?dat=${r.id}`}>Nhập theo đơn này</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
