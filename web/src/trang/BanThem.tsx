// Các hộp phụ của màn hình bán: giao hàng, mã QR, đổi hàng.
import { ArrowLeftRight, X } from 'lucide-react';
import { useState } from 'react';
import type { DoiTac, MaTen, PhieuDayDu, PhieuTrongDanhSach } from '../../../shared/kieu.ts';
import { tienTraDong } from '../../../shared/tinh.ts';
import { NGAN_HANG } from '../../../shared/viet-qr.ts';
import { gio, gui, soLe, thamSo, useTai, vnd } from '../api.ts';
import { diaChiDu, GIAO_TRONG, type Giao, taGoi } from '../giao.ts';
import { khoaNgau } from '../khoa.ts';
import { boCho, type ChoDuyet } from '../mat-mang.ts';
import { qrChuyen, type TaiKhoanQuy } from '../qr.ts';
import { bao, CauMay, GoiY, Hop, O, OSo, Tich, useCo, useLenh } from '../ui.tsx';
import { ChonNoiNhan } from './ChonNoiNhan.tsx';
import { conHoan, NhacQua } from './HopPhieu.tsx';
import { type LoDong, NutLo } from './Lo.tsx';
import { NoiNguoi, NoiPhieuMa } from './Noi.tsx';
import { OKhuVuc } from './OChung.tsx';
import { OGoiHang } from './OGiao.tsx';

export interface DongTra {
  id: string;
  hang: string;
  ten: string;
  donVi: string;
  goc: string;
  quyDoi: number;
  theoDoi: string;
  con: number;
  mua: number;
  thu: number;
  daTra: number;
  sl: number;
  lo?: LoDong[] | null;
  nguon?: LoDong[];
  qua?: boolean;
}
export interface Doi {
  id: string;
  ma: string;
  khoa: string;
  phi: number;
  /** Hóa đơn giữ từ bản cũ chưa có hai ô này. */
  hoan?: number;
  conHoan?: number;
  ghiNo: number;
  dong: DongTra[];
  /** Voucher đã tặng kèm hóa đơn đang đổi. Hóa đơn giữ từ bản cũ chưa có. */
  tang?: PhieuDayDu['voucher_tang'];
}

export const moDoi = (p: Pick<PhieuDayDu, 'id' | 'ma' | 'dong' | 'phu_phi' | 'tra' | 'voucher_tang'>): Doi => ({
  id: p.id,
  ma: p.ma,
  khoa: khoaNgau(),
  phi: 0,
  hoan: 0,
  conHoan: conHoan(p),
  ghiNo: 0,
  tang: p.voucher_tang,
  dong: p.dong
    .map(
      (d): DongTra => ({
        id: d.id,
        hang: d.hang_hoa_id,
        ten: d.ten,
        donVi: d.ten_don_vi,
        goc: d.don_vi_goc,
        quyDoi: Number(d.quy_doi),
        theoDoi: d.theo_doi,
        con: Number(d.so_luong) - Number(d.so_da_tra),
        mua: Number(d.so_luong),
        thu: d.thanh_tien - d.giam_phan_bo,
        daTra: d.tien_da_tra,
        sl: 0,
        qua: !!d.qua_km_id,
        nguon: d.lo_con?.map((x) => ({ id: x.id, so_lo: x.so_lo, han_dung: x.han_dung, so_luong: Number(x.so_luong) })),
      }),
    )
    .filter((d) => d.con > 0),
});
/** Tiền trả của một dòng, cùng cách tính với máy chủ: lần trả cuối lấy hết phần còn lại. */
const tienTra = (d: DongTra) => tienTraDong(d, d.sl);
export function tinhDoi(d: Doi, no: number) {
  const tien = d.dong.reduce((a, x) => a + tienTra(x), 0);
  const tong = Math.max(0, tien + (d.hoan ?? 0) - d.phi);
  const truNo = Math.min(Math.max(no, 0), tong);
  return { tien, truNo, hoan: tong - truNo };
}

export function KhoiDoi({ d, doi }: { d: Doi; doi: (x: Doi) => void }) {
  const s = (id: string, x: Partial<DongTra>) => doi({ ...d, dong: d.dong.map((y) => (y.id === id ? { ...y, ...x } : y)) });
  return (
    <div style={{ background: 'var(--warning-soft)', padding: 12, borderBottom: '2px solid var(--warning)' }}>
      <h2>
        <ArrowLeftRight size={16} style={{ verticalAlign: 'middle' }} /> Khách trả lại, theo <NoiPhieuMa id={d.id} ma={d.ma} />
      </h2>
      {!d.dong.length && <p>Hóa đơn này đã trả hết hàng.</p>}
      <NhacQua dong={d.dong.map((x) => ({ ten: x.ten, qua: !!x.qua }))} tang={d.tang ?? []} />
      {d.dong.map((x) => (
        <div key={x.id} className="hang-nut" style={{ padding: '6px 0' }}>
          <div style={{ flex: '1 1 160px' }}>
            <b>{x.ten}</b>
            <div className="nho">
              Còn trả được {soLe(x.con)} {x.donVi}
            </div>
            {!!x.sl && x.nguon && (
              <NutLo
                h={{ id: x.hang, ten: x.ten, theo_doi: x.theoDoi }}
                cach="chon"
                tuyChon
                can={x.sl * x.quyDoi}
                donVi={x.goc}
                ds={x.lo}
                nguon={x.nguon}
                doi={(lo, t) => s(x.id, { lo, ...(lo.length ? { sl: Math.min(x.con, t / x.quyDoi) } : {}) })}
              />
            )}
          </div>
          <OSo gt={x.sl} le={3} toiDa={x.con} aria-label={`Trả lại ${x.ten}`} style={{ width: 90 }} doi={(sl) => s(x.id, { sl })} />
          <button type="button" className="nut" onClick={() => s(x.id, { sl: x.con })}>
            Tất cả
          </button>
          <b className="so" style={{ minWidth: 90 }}>
            {vnd(tienTra(x))}
          </b>
        </div>
      ))}
      <p className="nho" style={{ margin: '6px 0 0' }}>
        Gõ số lượng khách trả ở trên, rồi tìm hàng khách lấy mới như bán bình thường.
      </p>
    </div>
  );
}

export function HopChonHD({ dong, chon }: { dong: () => void; chon: (id: string) => void }) {
  return (
    <Hop ten="Đổi hàng" dong={dong}>
      <p className="mo">Tìm hóa đơn khách đã mua, theo mã hóa đơn, tên hoặc số điện thoại khách.</p>
      <GoiY<PhieuTrongDanhSach>
        goiY="Mã hóa đơn, tên khách"
        url={(q) => `/api/chung-tu?${thamSo({ loai: 'HD', trang_thai: 'hoan_thanh', q, co: 10 })}`}
        chon={(p) => chon(p.id)}
        ve={(p) => (
          <span>
            <b>{p.ma}</b> {p.doi_tac ?? 'Khách lẻ'}
            <br />
            <span className="mo nho">
              {gio(p.thoi_gian)} · {vnd(p.tong)} đ
            </span>
          </span>
        )}
      />
    </Hop>
  );
}

export function HopGiao({
  cu,
  san,
  coKhach,
  khachId,
  nang,
  dong,
  luu,
}: {
  cu?: Giao;
  /** Điền sẵn từ đơn đặt hoặc hồ sơ khách. */
  san: Partial<Giao>;
  coKhach: boolean;
  khachId?: string;
  /** Cân nặng của hàng trong giỏ, gam. */
  nang: number;
  dong: () => void;
  luu: (g: Giao | undefined) => void;
}) {
  const co = useCo();
  const [b, dat] = useState<Giao>({ ...GIAO_TRONG, ...(cu ?? san) });
  const { data } = useTai<{ dong: DoiTac[] }>('/api/doi-tac?loai=giao_hang&co=200');
  const o = (k: 'nguoi_nhan' | 'sdt' | 'dia_chi' | 'ma_van_don' | 'ghi_chu', ten: string, bat = false) => (
    <O ten={ten} bat={bat}>
      <input value={b[k]} onChange={(e) => dat({ ...b, [k]: e.target.value })} />
    </O>
  );
  return (
    <Hop
      ten="Giao hàng"
      dong={dong}
      duoi={
        <>
          {cu && (
            <button type="button" className="nut nguy" style={{ marginRight: 'auto' }} onClick={() => luu(undefined)}>
              Không giao nữa
            </button>
          )}
          <button
            type="button"
            className="nut chinh"
            disabled={!b.nguoi_nhan.trim() || !b.dia_chi.trim()}
            onClick={() => luu({ ...b, ten: data?.dong.find((d) => d.id === b.doi_tac_id)?.ten ?? '' })}
          >
            Dùng thông tin này
          </button>
        </>
      }
    >
      <div className="luoi2">
        {o('nguoi_nhan', 'Người nhận', true)}
        {o('sdt', 'Điện thoại người nhận')}
      </div>
      <ChonNoiNhan
        khachId={khachId}
        chon={(n) =>
          dat((x) => ({
            ...x,
            dia_chi: n.dia_chi,
            phuong_xa: n.phuong_xa,
            khu_vuc: n.khu_vuc,
            nguoi_nhan: n.ten || x.nguoi_nhan,
            sdt: /^\d+$/.test(n.sdt) ? n.sdt : x.sdt,
          }))
        }
      />
      {o('dia_chi', 'Địa chỉ giao', true)}
      <div className="luoi2">
        <OKhuVuc gt={b} doi={dat} />
        <O ten="Bên giao hàng">
          <select
            value={b.doi_tac_id}
            onChange={(e) => dat({ ...b, doi_tac_id: e.target.value, ...(e.target.value ? {} : { phi: 0, thu_ho: false }) })}
          >
            <option value="">Cửa hàng tự giao</option>
            {data?.dong.map((d) => (
              <option key={d.id} value={d.id}>
                {d.ten}
              </option>
            ))}
          </select>
        </O>
        {b.doi_tac_id && (
          <>
            <O ten="Phí cửa hàng trả bên giao">
              <OSo gt={b.phi} toiDa={1e9} doi={(phi) => dat((x) => ({ ...x, phi }))} />
            </O>
            {o('ma_van_don', 'Mã vận đơn')}
          </>
        )}
        <O ten="Hẹn giao ngày">
          <input type="date" value={b.hen_giao} onChange={(e) => dat({ ...b, hen_giao: e.target.value })} />
        </O>
      </div>
      {b.doi_tac_id &&
        (coKhach && co('ban.no') ? (
          <Tich ten="Nhờ bên giao thu hộ số tiền khách còn thiếu" co={b.thu_ho} doi={(v) => dat({ ...b, thu_ho: v })} />
        ) : (
          <p className="mo">Muốn nhờ thu hộ thì phải chọn khách hàng trước{co('ban.no') ? '' : ' và có quyền cho khách nợ'}.</p>
        ))}
      {o('ghi_chu', 'Ghi chú cho người giao')}
      <OGoiHang gt={b} nang={nang} doi={(x) => dat((y) => ({ ...y, ...x }))} />
      <p className="mo" style={{ margin: 0 }}>
        Muốn khách trả thêm tiền ship thì gõ vào ô Thu khác ở màn hình bán. Theo dõi đơn giao trong mục Đơn hàng, Giao hàng.
      </p>
    </Hop>
  );
}

export function HopQr({ tk, tien, noiDung, dong }: { tk: TaiKhoanQuy; tien: number; noiDung: string; dong: () => void }) {
  return (
    <Hop
      ten="Khách quét mã để chuyển khoản"
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" onClick={dong}>
          Đóng
        </button>
      }
    >
      <img
        alt={`Mã QR chuyển ${vnd(tien)} đồng vào tài khoản ${tk.so_tai_khoan}`}
        src={`data:image/svg+xml;utf8,${encodeURIComponent(qrChuyen(tk, tien, noiDung))}`}
        style={{ width: 'min(300px, 100%)', margin: '0 auto', display: 'block' }}
      />
      <div style={{ textAlign: 'center' }}>
        <b className="tong-lon">{vnd(tien)} đ</b>
        <p style={{ margin: '6px 0 0' }}>
          {NGAN_HANG[tk.ngan_hang] ?? tk.ten}, số <b>{tk.so_tai_khoan}</b>
          <br />
          {tk.chu_tai_khoan}
          <br />
          Nội dung: {noiDung}
        </p>
      </div>
      <p className="loi" style={{ background: 'var(--warning-soft)', color: 'var(--warning)', margin: 0 }}>
        Hộp này không tự biết tiền đã về. Hãy xem thông báo của ngân hàng rồi mới bấm Thanh toán. Khách giữ nguyên nội dung chuyển khoản thì app tự
        khớp được với hóa đơn.
      </p>
    </Hop>
  );
}

export function TomGiao({ g, sua, bo }: { g: Giao; sua: () => void; bo: () => void }) {
  return (
    <div className="hang-nut" style={{ flexWrap: 'nowrap', background: 'var(--accent-soft)', borderRadius: 4, padding: '6px 10px' }}>
      <div style={{ minWidth: 0 }}>
        <b>Giao cho {g.nguoi_nhan}</b>
        <div className="nho">
          {diaChiDu(g)}. {g.ten || 'Cửa hàng tự giao'}
          {g.phi > 0 && `, phí ${vnd(g.phi)}`}
          {g.thu_ho && ', có thu hộ'}
          {taGoi({ ...g, trong_luong: null }).map(([t, v]) => `. ${t}: ${v}`)}
        </div>
      </div>
      <button type="button" className="nut day" onClick={sua}>
        Sửa
      </button>
      <button type="button" className="nut trong" aria-label="Bỏ giao hàng" onClick={bo}>
        <X size={16} />
      </button>
    </div>
  );
}

/** Hóa đơn bán lúc mất mạng của người khác bị máy chủ giữ lại: xem lý do rồi duyệt bằng quyền của mình. */
export function ChoDuyetGui({ ds, nguoi }: { ds: ChoDuyet[]; nguoi: MaTen[] | undefined }) {
  const l = useLenh();
  if (!ds.length) return null;
  return (
    <section>
      <h3>Chờ bạn duyệt</h3>
      {ds.map((c) => (
        <div key={c.khoa} className="hang-nut" style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          <div>
            <b>{vnd(c.tong)} đ</b> <span className="mo">{gio(c.luc)}</span>
            <br />
            Người bán: <NoiNguoi ten={nguoi?.find((n) => n.id === c.nguoi)?.ten} />
            {!nguoi?.some((n) => n.id === c.nguoi) && 'không rõ'}
            <p className="loi" style={{ margin: 0 }}>
              {c.loi && <CauMay cau={c.loi} />}
            </p>
          </div>
          <button
            type="button"
            className="nut day"
            disabled={l.dang}
            onClick={() =>
              l.chay(async () => {
                const r = await gui<{ ma: string }>('/api/ban-hang', { ...c.body, nguoi_ban_id: c.body.nguoi_ban_id || c.nguoi });
                boCho(c.kho, c.khoa);
                bao(`Đã duyệt và gửi hóa đơn ${r.ma}`);
              })
            }
          >
            Duyệt và gửi
          </button>
        </div>
      ))}
    </section>
  );
}
