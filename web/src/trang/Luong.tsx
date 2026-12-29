// Bảng hoa hồng, bảng lương.
import { Plus, Printer, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { type CachThem, laiMotDonVi, type MucLuong } from '../../../shared/cong.ts';
import type { GiaHoaHong, KyLuong, MaTen } from '../../../shared/kieu.ts';
import type { PhieuNoi } from '../../../shared/kieu-noi.ts';
import { locTen } from '../../../shared/tinh.ts';
import { bo, cuoiThang, gio, goi, gui, lay, ngayVN, soLe, thamSo, useDanhMuc, useTai, vnd } from '../api.ts';
import { taiExcel } from '../excel.ts';
import { an, inPhieu } from '../in.ts';
import { khoaNgau } from '../khoa.ts';
import { bao, baoLoi, Cuon, GoiY, type HangTim, Hop, LamMoiCtx, O, OSo, OTim, the, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { MoPhieuBan } from './bao-cao/nguon.tsx';
import { CacPhieuChi, SoNguoi } from './NhanVienNoi.tsx';
import { LinkNoi, NoiDoiTac, NoiNguoi } from './Noi.tsx';
import { useChi, useTraBang } from './TraBang.tsx';

export const LOAI_LUONG: Record<string, [string, string]> = {
  cong: ['Theo ngày công', 'một công'],
  gio: ['Theo giờ làm', 'một giờ'],
  ca: ['Theo ca', 'một ca'],
  thang: ['Cố định theo tháng', 'một tháng'],
};

// ---------------------------------------------------------------- bảng hoa hồng
type DongHH = {
  nhom_id: string | null;
  hang_hoa_id: string | null;
  kieu: 'phan_tram' | 'tien';
  muc: number;
  ten: string;
  ma?: string | null;
  don_vi?: string | null;
  gia?: GiaHoaHong | null;
};
interface BangHH extends MaTen {
  muc_chung: string;
  dong: DongHH[];
  so_nguoi: number;
}
type BangHHNhap = { id?: string; ten: string; muc_chung: string | number; dong: DongHH[] };
export function HoaHong() {
  const { data, loi, lai } = useTai<BangHH[]>('/api/hoa-hong');
  const [b, dat] = useState<BangHHNhap | null>(null);
  const [xoa, datXoa] = useState<MaTen | null>(null);
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        <p className="mo" style={{ margin: 0, flex: '1 1 260px' }}>
          Mức hoa hồng khác nhau theo nhóm hàng hoặc từng mặt hàng. Gắn bảng cho người bán ở nút Mức lương trong hồ sơ.
        </p>
        <button type="button" className="nut chinh day" onClick={() => dat({ ten: '', muc_chung: 0, dong: [] })}>
          <Plus size={16} />
          Thêm bảng hoa hồng
        </button>
      </div>
      {loi && <p className="loi">{loi}</p>}
      <Cuon>
        <table className="the-dt nhan-2">
          <thead>
            <tr>
              <th>Tên bảng</th>
              <th className="so">Mức chung</th>
              <th className="so">Mức riêng</th>
              <th className="so">Người áp dụng</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((h) => (
              <tr key={h.id}>
                <td className="ca-dong">
                  <b>{h.ten}</b>
                </td>
                <td className="so" data-ten="Mức chung">
                  {soLe(h.muc_chung)}%
                </td>
                <td className="so" data-ten="Mức riêng">
                  {h.dong.length}
                </td>
                <td className="so" data-ten="Người áp dụng">
                  <SoNguoi so={h.so_nguoi} ten={`Người áp dụng ${h.ten}`} dung={(n) => n.bang_hoa_hong_id === h.id} />
                </td>
                <td className="ca-dong">
                  <span className="hang-nut mot-hang">
                    <button type="button" className="nut" onClick={() => dat(h)}>
                      Sửa
                    </button>
                    <button type="button" className="nut nguy" onClick={() => datXoa(h)}>
                      Xóa
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <div className="trong-rong">Chưa có bảng hoa hồng nào</div>}
      </Cuon>
      {b && <FormHoaHong cu={b} dong={() => dat(null)} xong={() => (dat(null), lai())} />}
      {xoa && (
        <XacNhan
          cau={`Xóa bảng hoa hồng ${xoa.ten}?`}
          nut="Xóa bảng"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/hoa-hong/${xoa.id}`), bao('Đã xóa bảng hoa hồng'), lai())}
        />
      )}
    </section>
  );
}
function FormHoaHong({ cu, dong, xong }: { cu: BangHHNhap; dong: () => void; xong: () => void }) {
  const nhom = useDanhMuc<MaTen[]>('/api/nhom-hang');
  const [ten, datTen] = useState(cu.ten);
  const [chung, datChung] = useState(Number(cu.muc_chung));
  const [ds, datDs] = useState(cu.dong);
  const l = useLenh();
  const xemVon = useCo()('gia_von.xem');
  const maDong = (d: DongHH) => d.nhom_id ?? d.hang_hoa_id;
  const them = (d: DongHH) => {
    if (ds.some((x) => maDong(x) === maDong(d))) return bao(`${d.ten} đã có trong bảng`);
    datDs((x) => [...x, d]);
    void lay<GiaHoaHong>(`/api/hoa-hong/gia?${d.nhom_id ? 'nhom' : 'hang'}=${maDong(d)}`)
      .then((gia) => datDs((x) => x.map((k) => (maDong(k) === maDong(d) ? { ...k, gia } : k))))
      .catch(baoLoi);
  };
  const s = (i: number, o: Partial<DongHH>) => datDs(ds.map((d, j) => (j === i ? { ...d, ...o } : d)));
  return (
    <Hop
      rong
      ten={cu.id ? `Sửa ${cu.ten}` : 'Thêm bảng hoa hồng'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !ten.trim()}
          onClick={() =>
            l.chay(
              async () => (
                await goi(cu.id ? 'PUT' : 'POST', `/api/hoa-hong${cu.id ? `/${cu.id}` : ''}`, {
                  ten,
                  muc_chung: chung,
                  dong: ds.map(({ ten: _t, ma: _m, don_vi: _v, gia: _g, ...d }) => d),
                }),
                bao('Đã lưu bảng hoa hồng'),
                xong()
              ),
            )
          }
        >
          Lưu
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Tên bảng" bat>
          <input value={ten} onChange={(e) => datTen(e.target.value)} />
        </O>
        <O ten="Mức chung cho hàng không có mức riêng (% doanh thu)">
          <OSo gt={chung} le={2} toiDa={100} doi={datChung} />
        </O>
      </div>
      <div className="luoi2" style={{ alignItems: 'end' }}>
        <O ten="Thêm mức cho nhóm hàng">
          <select
            value=""
            onChange={(e) => {
              const n = nhom?.find((x) => x.id === e.target.value);
              if (n) them({ nhom_id: n.id, hang_hoa_id: null, kieu: 'phan_tram', muc: chung, ten: n.ten });
            }}
          >
            <option value="">Chọn nhóm</option>
            {nhom?.map((n) => (
              <option key={n.id} value={n.id}>
                {n.ten}
              </option>
            ))}
          </select>
        </O>
        <GoiY<HangTim>
          goiY="Thêm mức cho một mặt hàng"
          url={(q) => `/api/hang-hoa/tim?q=${encodeURIComponent(q)}`}
          ve={(h) => `${h.ma} ${h.ten}`}
          chon={(h) => them({ nhom_id: null, hang_hoa_id: h.hang_hoa_id, kieu: 'phan_tram', muc: chung, ten: h.ten, ma: h.ma, don_vi: h.don_vi_goc })}
        />
      </div>
      <Cuon>
        <table className="the-dt nhan-2">
          <thead>
            <tr>
              <th>Áp dụng cho</th>
              <th>Cách tính</th>
              <th>Mức</th>
              <th className="so">Giá bán</th>
              {xemVon && (
                <>
                  <th className="so">Giá vốn</th>
                  <th className="so">Lợi nhuận tạm tính</th>
                </>
              )}
              <th>Bỏ</th>
            </tr>
          </thead>
          <tbody>
            {ds.map((d, i) => (
              <tr key={d.nhom_id ?? d.hang_hoa_id}>
                <td className="ca-dong">
                  {d.nhom_id ? 'Nhóm ' : ''}
                  <b>{d.ten}</b>
                  {d.ma && (
                    <div className="mo nho">
                      Mã {d.ma}, đơn vị {d.don_vi}
                    </div>
                  )}
                </td>
                <td data-ten="Cách tính">
                  <select
                    aria-label={`Cách tính cho ${d.ten}`}
                    value={d.kieu}
                    onChange={(e) => s(i, { kieu: e.target.value as DongHH['kieu'], muc: 0 })}
                  >
                    <option value="phan_tram">% doanh thu</option>
                    <option value="tien">Đồng mỗi đơn vị nhỏ nhất (chai, kg, cái)</option>
                  </select>
                </td>
                <td data-ten="Mức">
                  <OSo
                    aria-label={`Mức cho ${d.ten}`}
                    gt={d.muc}
                    le={d.kieu === 'tien' ? 0 : 2}
                    toiDa={d.kieu === 'tien' ? 1e9 : 100}
                    doi={(muc) => s(i, { muc })}
                    style={{ minWidth: 90 }}
                  />
                </td>
                <OGia d={d} xemVon={xemVon} />
                <td>
                  <button type="button" className="nut nguy" aria-label={`Bỏ ${d.ten}`} onClick={() => datDs(ds.filter((_, j) => j !== i))}>
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!ds.length && <div className="trong-rong">Chưa có mức riêng, mọi hàng tính theo mức chung</div>}
      </Cuon>
      <p className="mo" style={{ margin: 0 }}>
        Hàng có mức riêng thì tính theo mức riêng, không có thì theo nhóm, không có nữa thì theo mức chung. Mức theo đồng tính trên đơn vị nhỏ nhất
        của hàng: bán 1 thùng 15 chai thì tính 15 lần.
      </p>
      <p className="mo" style={{ margin: 0 }}>
        Giá bán{xemVon && ', giá vốn'} là của một đơn vị nhỏ nhất; dòng nhóm lấy trung bình các hàng đang bán trong nhóm.
        {xemVon && ' Lợi nhuận tạm tính = giá bán − giá vốn − hoa hồng, chưa trừ giảm giá và chi phí khác.'}
      </p>
    </Hop>
  );
}

/** Các ô giá của một dòng. Giá vốn bằng 0 là hàng chưa nhập lần nào, nên không tính lãi kẻo tưởng lãi cả giá bán. */
function OGia({ d, xemVon }: { d: DongHH; xemVon: boolean }) {
  const g = d.gia?.so_hang ? d.gia : null;
  const lai = g?.gia_von ? laiMotDonVi(g.gia_ban, g.gia_von, d) : null;
  return (
    <>
      <td className="so" data-ten="Giá bán">
        {g ? vnd(g.gia_ban) : ''}
        {g && d.nhom_id && <div className="mo nho">trung bình {g.so_hang} hàng</div>}
      </td>
      {xemVon && (
        <>
          <td className="so" data-ten="Giá vốn">
            {g?.gia_von ? vnd(g.gia_von) : <span className="mo">Chưa có</span>}
          </td>
          <td className="so" data-ten="Lợi nhuận tạm tính">
            {lai === null ? '' : <b className={lai < 0 ? 'am' : ''}>{vnd(lai)}</b>}
          </td>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- bảng lương
const TT: Record<string, [string, string]> = {
  tam_tinh: ['Tạm tính', ''],
  da_chot: ['Đã chốt, chưa trả', 'vang'],
  tra_mot_phan: ['Đã trả một phần', 'vang'],
  da_tra: ['Đã trả đủ', 'xanh'],
};
/** Lương một người trong tháng. Công và giờ là số khi tạm tính, là chữ khi đã chốt. */
interface LuongThang {
  id: string;
  ma: string;
  ten: string;
  loai_luong: MucLuong['loai_luong'];
  muc_luong: number;
  cong: number | string;
  gio: number | string;
  doanh_thu: number;
  luong_chinh: number;
  lam_them: number;
  hoa_hong: number;
  phu_cap: number;
  thuong_muc: number;
  giam_tru: number;
  chi_tiet: { ten: string; so: number }[];
  /** Bảng lương chốt trước bản 1.6.6 không có. */
  cach_them?: CachThem | null;
  /** Người đã nghỉ cần xem lại trước khi chốt. */
  xem_lai?: string;
  thuong: number;
  phat: number;
  tam_ung: number;
  thuc_nhan: number;
  da_tra: number;
  trang_thai: string;
  hoat_dong: boolean;
  /** Các phiếu chi đã trả. Lương tạm tính thì chưa có. */
  phieu?: PhieuNoi[];
  /** Tài khoản đăng nhập của người này: hóa đơn ghi người bán theo tài khoản. */
  nguoi_dung_id?: string | null;
  /** Hai ô này không có ở người đã nghỉ mà lương đã chốt. */
  gop?: number;
  no_ung?: number;
  so_tai_khoan?: string;
  ngan_hang?: string;
  chu_tai_khoan?: string;
}
interface LuongHien extends LuongThang {
  thuong_tong: number;
  tru_tong: number;
  con_tra: number;
}
type CotLuong =
  'cong' | 'luong_chinh' | 'lam_them' | 'hoa_hong' | 'phu_cap' | 'thuong_tong' | 'tru_tong' | 'tam_ung' | 'thuc_nhan' | 'da_tra' | 'con_tra';
const COT: [CotLuong, string][] = [
  ['cong', 'Công'],
  ['luong_chinh', 'Lương chính'],
  ['lam_them', 'Làm thêm'],
  ['hoa_hong', 'Hoa hồng'],
  ['phu_cap', 'Phụ cấp'],
  ['thuong_tong', 'Thưởng'],
  ['tru_tong', 'Giảm trừ, phạt'],
  ['tam_ung', 'Đã ứng'],
  ['thuc_nhan', 'Thực nhận'],
  ['da_tra', 'Đã trả'],
  ['con_tra', 'Còn phải trả'],
];
/** Tháng `thang` chưa qua hết thì chốt sớm sẽ bỏ sót công và doanh số những ngày còn lại. */
const nhacChuaHet = (thang: string) => {
  const nay = ngayVN();
  return thang < nay.slice(0, 7)
    ? ''
    : `Tháng ${thang.slice(5)}/${thang.slice(0, 4)} chưa hết, hôm nay mới ${nay.split('-').reverse().join('/')}. Chốt bây giờ thì công và doanh số từ nay đến cuối tháng không được tính vào lương.`;
};
const ngayGon = (d: string) => d.split('-').reverse().join('/');
/** Tình trạng của cả bảng lương, gom từ từng người. */
function tinhTrangBang(ds: LuongThang[], ky: KyLuong): [string, string] {
  const chot = ds.filter((n) => n.trang_thai !== 'tam_tinh').length;
  if (!chot) return ky.lich_su[0]?.viec === 'bo_chot' ? ['Đã hủy chốt, về tạm tính', 'do'] : ['Tạm tính', ''];
  if (chot < ds.length) return [`Đã chốt ${chot} trên ${ds.length} người`, 'vang'];
  return ds.every((n) => n.da_tra >= n.thuc_nhan) ? ['Đã chốt, đã trả đủ', 'xanh'] : ['Đã chốt', 'vang'];
}
/** Câu lịch sử cũ chỉ ghi tên: trong bảng có đúng một người tên đó thì mở được hồ sơ, có hai người trùng tên thì để nguyên chữ. */
function TrongBang({ ds, ten, ma }: { ds: LuongThang[]; ten: string; ma: string | null }) {
  const trung = ds.filter((n) => (ma && n.ma === ma) || n.ten === ten);
  return <NoiDoiTac loai="nhan_vien" ma={trung.length === 1 ? trung[0]!.ma : null} ten={<b>{ten}</b>} />;
}
/** Mã, tên, kỳ, tình trạng của bảng lương, và những lần chốt, bỏ chốt. */
function DauBang({ ky, ds }: { ky: KyLuong; ds: LuongThang[] }) {
  return (
    <>
      <div className="tieu-de-luong">
        <h2>{ky.ten}</h2>
        {ds.length > 0 && the(tinhTrangBang(ds, ky))}
        <span className="mo">
          Mã bảng lương {ky.ma}, tính từ {ngayGon(ky.tu)} đến {ngayGon(ky.den)}
        </span>
      </div>
      {ky.lich_su.length > 0 && (
        <details className="o-nhom">
          <summary>Lịch sử chốt, bỏ chốt ({ky.lich_su.length} lần)</summary>
          <ul className="xep">
            {ky.lich_su.map((d, i) => (
              <li key={i}>
                <span>
                  {the(d.viec === 'chot' ? ['Đã chốt', 'xanh'] : ['Đã hủy chốt', 'do'])} <TrongBang ds={ds} ten={d.ten} ma={d.ma} /> {d.thuc_nhan}
                </span>
                <span className="mo">
                  {gio(d.thoi_gian)}, <NoiNguoi ten={d.nguoi} />
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
type Viec = 'ung' | 'chot' | 'tra' | 'bo' | 'xem';
export function Luong({ thang, oThang }: { thang: string; oThang: ReactNode }) {
  const { data, loi, lai } = useTai<LuongThang[]>(`/api/nhan-vien/luong?thang=${thang}`);
  const ky = useTai<KyLuong>(`/api/nhan-vien/luong/ky?thang=${thang}`);
  const kyNay = ky.cu ? undefined : ky.data;
  const [hop, datHop] = useState<{ viec: Viec; n: LuongHien } | { viec: 'het' } | null>(null);
  const [boQua, datBoQua] = useState<{ ma: string; ten: string; ly_do: string }[]>([]);
  const [q, datQ] = useState('');
  const l = useLenh();
  const xemCong = useCo()('cham_cong.sua');
  const xong = () => (datHop(null), lai(), ky.lai());
  const dong = () => datHop(null);
  const ds = data?.map(
    (n): LuongHien => ({ ...n, thuong_tong: n.thuong_muc + n.thuong, tru_tong: n.giam_tru + n.phat, con_tra: n.thuc_nhan - n.da_tra }),
  );
  const hien = locTen(ds, q);
  const thangNay = thang === ngayVN().slice(0, 7);
  const ungDuoc = (n: LuongHien) => n.hoat_dong && n.trang_thai === 'tam_tinh';
  const tong = (k: CotLuong) => ds?.reduce((a, n) => a + Number(n[k]), 0) ?? 0;
  const oCong = (n: LuongHien) =>
    xemCong && Number(n.cong) ? <LinkNoi toi={`/nhan-vien/cham-cong?${thamSo({ thang, q: n.ten })}`}>{soLe(n.cong)}</LinkNoi> : soLe(n.cong);
  const nut = (viec: Viec, chu: string, n: LuongHien, lop = '') => (
    <button type="button" className={`nut ${lop}`} onClick={() => datHop({ viec, n })}>
      {chu}
    </button>
  );
  return (
    <LamMoiCtx.Provider value={() => (lai(), ky.lai())}>
      <section className="khoi cot">
        <div className="hang-nut">
          {oThang}
          <OTim gt={q} doi={datQ} goiY="Tìm nhân viên" />
          <span className="hang-nut day">
            <button
              type="button"
              className="nut"
              disabled={l.dang || !ds?.length}
              onClick={() =>
                l.chay(() =>
                  taiExcel(
                    `bang-luong-${kyNay?.ma ?? thang}`,
                    ['Mã', 'Nhân viên', ...COT.map(([, t]) => t), 'Tình trạng'],
                    ds!.map((n) => [n.ma, n.ten, ...COT.map(([k]) => Number(n[k])), TT[n.trang_thai]![0]]),
                  ),
                )
              }
            >
              Xuất file
            </button>
            {ds?.some((n) => n.trang_thai === 'tam_tinh') && (
              <button type="button" className="nut chinh" onClick={() => datHop({ viec: 'het' })}>
                Chốt lương cả bảng
              </button>
            )}
          </span>
        </div>
        {kyNay && ds && <DauBang ky={kyNay} ds={ds} />}
        <p className="mo" style={{ margin: 0 }}>
          Thực nhận = lương chính + làm thêm + hoa hồng + phụ cấp + thưởng − giảm trừ, phạt − tiền đã ứng. Chốt rồi thì số không đổi nữa.
          {!thangNay && ds?.some(ungDuoc) && ' Tiền ứng chỉ ghi cho tháng này, nên muốn ứng tiền thì chọn lại tháng này.'}
        </p>
        {loi && <p className="loi">{loi}</p>}
        <Cuon>
          <table className="the-dt nhan-2 luong">
            <thead>
              <tr>
                <th>Nhân viên</th>
                {COT.map(([k, t]) => (
                  <th key={k} className="so">
                    {t}
                  </th>
                ))}
                <th>Tình trạng</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {!!ds?.length && (
                <tr className="tong">
                  <td className="ca-dong">Tổng {ds.length} người</td>
                  {COT.map(([k, t]) => (
                    <td key={k} className="so" data-ten={t}>
                      {k === 'cong' ? soLe(tong(k)) : vnd(tong(k))}
                    </td>
                  ))}
                  <td />
                  <td />
                </tr>
              )}
              {hien?.map((n) => (
                <tr key={n.id}>
                  <td className="ca-dong ten">
                    <NoiDoiTac loai="nhan_vien" ma={n.ma} ten={<b>{n.ten}</b>} /> {!n.hoat_dong && the(['Đã nghỉ', 'do'])}
                    <div className="mo nho">{n.ma}</div>
                  </td>
                  {COT.map(([k, t]) => (
                    <td key={k} className="so" data-ten={t}>
                      {k === 'cong' ? oCong(n) : k === 'thuc_nhan' ? <b className={n[k] < 0 ? 'am' : ''}>{vnd(n[k])}</b> : vnd(n[k])}
                    </td>
                  ))}
                  <td data-ten="Tình trạng">
                    {the(TT[n.trang_thai]!)}
                    {!!n.phieu?.length && (
                      <div className="nho">
                        <CacPhieuChi ds={n.phieu} />
                      </div>
                    )}
                  </td>
                  <td className="ca-dong viec">
                    <span className="hang-nut">
                      {nut('xem', 'Phiếu lương', n)}
                      {n.trang_thai === 'tam_tinh' ? (
                        <>
                          {thangNay && ungDuoc(n) && nut('ung', 'Ứng tiền', n)}
                          {nut('chot', 'Chốt', n)}
                        </>
                      ) : (
                        <>
                          {n.con_tra > 0 && nut('tra', 'Trả lương', n, 'chinh')}
                          {!n.da_tra && nut('bo', 'Bỏ chốt', n)}
                        </>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {hien?.length === 0 && <div className="trong-rong">{ds?.length ? 'Không có nhân viên nào khớp' : 'Chi nhánh này chưa có nhân viên'}</div>}
        </Cuon>
        {hop?.viec === 'bo' && (
          <XacNhan
            cau={`Bỏ chốt lương của ${hop.n.ten}? Bảng lương quay về tạm tính, thưởng và phạt phải nhập lại.`}
            nut="Bỏ chốt"
            dong={dong}
            lam={async () => (await gui(`/api/nhan-vien/${hop.n.id}/bo-chot`, { thang }), bao(`Đã bỏ chốt lương của ${hop.n.ten}`), xong())}
          />
        )}
        {hop?.viec === 'het' && (
          <XacNhan
            cau={`Chốt lương tháng ${thang.slice(5)}/${thang.slice(0, 4)} cho mọi người còn tạm tính? Ai có thưởng, phạt riêng thì hãy chốt riêng trước. ${nhacChuaHet(thang)}`}
            nut="Chốt cả bảng"
            thuong
            dong={dong}
            lam={async () => {
              const r = await gui<{ chot: number; bo_qua: { ma: string; ten: string; ly_do: string }[] }>('/api/nhan-vien/chot-het', { thang });
              bao(`Đã chốt lương ${r.chot} người${r.bo_qua.length ? `, bỏ qua ${r.bo_qua.length} người` : ''}`);
              datBoQua(r.bo_qua);
              xong();
            }}
          />
        )}
        {boQua.length > 0 && (
          <Hop
            ten="Những người chưa chốt được"
            dong={() => datBoQua([])}
            duoi={
              <button type="button" className="nut chinh" onClick={() => datBoQua([])}>
                Đã hiểu
              </button>
            }
          >
            <ul className="xep">
              {boQua.map((n) => (
                <li key={n.ma}>
                  <NoiDoiTac loai="nhan_vien" ma={n.ma} ten={<b>{n.ten}</b>} />
                  <span>{n.ly_do}</span>
                </li>
              ))}
            </ul>
            <p className="mo" style={{ margin: 0 }}>
              Sửa giảm trừ ở nút Mức lương trong Hồ sơ nhân viên, hoặc bấm Chốt ở dòng người đó và ghi thưởng thêm cho đủ. Những người khác đã chốt
              xong.
            </p>
          </Hop>
        )}
        {hop?.viec === 'xem' && <PhieuLuong n={hop.n} thang={thang} dong={dong} />}
        {(hop?.viec === 'ung' || hop?.viec === 'chot' || hop?.viec === 'tra') && (
          <HopLuong viec={hop.viec} n={hop.n} thang={thang} dong={dong} xong={xong} />
        )}
      </section>
    </LamMoiCtx.Provider>
  );
}

const gioPhut = (phut: number) => [phut >= 60 && `${Math.floor(phut / 60)} giờ`, phut % 60 && `${phut % 60} phút`].filter(Boolean).join(' ');
/** Tiền làm thêm từ đâu ra, từng bước một để nhân viên tự bấm máy tính lại được. */
function cachLamThem(n: LuongThang): string[] {
  const c = n.cach_them;
  if (!c) return [];
  const chia = {
    gio: '',
    cong: ` : ${soLe(c.gio_chuan)} giờ`,
    ca: ` : ${soLe(c.gio_chuan)} giờ`,
    thang: ` : ${soLe(c.cong_chuan)} công : ${soLe(c.gio_chuan)} giờ`,
  }[n.loai_luong];
  const mot = `${soLe(c.mot_gio, 2)} đ`;
  return [
    `Một giờ thường: ${chia ? `${vnd(n.muc_luong)} đ${chia} = ` : ''}${mot}`,
    ...c.phut.map(
      ({ phut, he_so_le }) =>
        `${gioPhut(phut)} làm thêm ${he_so_le === 1 ? 'ngày thường' : `ngày lễ hệ số ${soLe(he_so_le)}`}: ${phut % 60 ? `${phut} phút : 60` : soLe(phut / 60)} × ${mot} × ${soLe(c.he_so_them)}%${he_so_le === 1 ? '' : ` × ${soLe(he_so_le)}`}`,
    ),
    'Cộng lại rồi làm tròn tới đồng.',
  ];
}
const dongLuong = (n: LuongThang): [string, string][] => [
  ['Số công', soLe(n.cong)],
  ['Số giờ làm', soLe(n.gio)],
  [`Lương chính (${vnd(n.muc_luong)} ${LOAI_LUONG[n.loai_luong]?.[1] ?? ''})`, vnd(n.luong_chinh)],
  ...(n.lam_them
    ? [[`Lương làm thêm${n.cach_them ? ` (${gioPhut(n.cach_them.phut.reduce((a, p) => a + p.phut, 0))})` : ''}`, vnd(n.lam_them)] as [string, string]]
    : []),
  ...(n.hoa_hong ? [[`Hoa hồng trên doanh thu ${vnd(n.doanh_thu)}`, vnd(n.hoa_hong)] as [string, string]] : []),
  ...n.chi_tiet.map((c): [string, string] => [c.ten, vnd(c.so)]),
  ...(n.thuong_muc ? [['Thưởng doanh thu', vnd(n.thuong_muc)] as [string, string]] : []),
  ...(n.thuong ? [['Thưởng thêm', vnd(n.thuong)] as [string, string]] : []),
  ...(n.phat ? [['Phạt', vnd(-n.phat)] as [string, string]] : []),
  ...(n.tam_ung ? [['Trừ tiền đã ứng', vnd(-n.tam_ung)] as [string, string]] : []),
];
function PhieuLuong({ n, thang, dong }: { n: LuongThang; thang: string; dong: () => void }) {
  const toi = useToi();
  const d = dongLuong(n);
  const cach = n.lam_them ? cachLamThem(n) : [];
  const noUng = n.no_ung ?? 0;
  const ky = `${thang.slice(5)}/${thang.slice(0, 4)}`;
  const co = useCo();
  const cuaNguoi = { tu: `${thang}-01`, den: cuoiThang(thang), nguoi_ban: n.nguoi_dung_id };
  const in1 = () =>
    void inPhieu(
      `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu lương ${an(n.ten)}</title><style>@page{size:A5;margin:12mm}body{font:13px/1.5 'Be Vietnam Pro',Arial,sans-serif;margin:0}h1{font-size:18px;text-align:center;margin:8px 0}table{width:100%;border-collapse:collapse}td{padding:5px 0;border-bottom:1px solid #ccc}td+td{text-align:right}.t td{font-weight:700;font-size:15px;border-top:2px solid #000}.k{display:flex;justify-content:space-around;margin-top:20px;text-align:center}</style></head><body><b>${an(toi.thiet_lap.ten_cua_hang)}</b><h1>PHIẾU LƯƠNG THÁNG ${ky}</h1><p>Nhân viên: <b>${an(n.ten)}</b> (${an(n.ma)})</p><table>${d.map(([t, v]) => `<tr><td>${an(t)}</td><td>${an(v)}</td></tr>`).join('')}<tr class="t"><td>Thực nhận</td><td>${vnd(n.thuc_nhan)} đ</td></tr></table>${cach.length ? `<p><b>Cách tính tiền làm thêm</b><br>${cach.map(an).join('<br>')}</p>` : ''}${n.trang_thai === 'tam_tinh' ? '<p>Số tạm tính, chưa chốt.</p>' : ''}<div class="k"><span>Người nhận</span><span>Người trả lương</span></div></body></html>`,
    );
  return (
    <Hop
      ten={`Phiếu lương ${n.ten}, tháng ${ky}`}
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" onClick={in1}>
          <Printer size={16} />
          In phiếu lương
        </button>
      }
    >
      <div className="cap">
        {d.flatMap(([t, v], i) => [<span key={`t${i}`}>{t}</span>, <span key={`v${i}`}>{v}</span>])}
        <b>Thực nhận</b>
        <b>{vnd(n.thuc_nhan)} đ</b>
        {n.da_tra > 0 && (
          <>
            <span>Đã trả</span>
            <span>{vnd(n.da_tra)}</span>
          </>
        )}
      </div>
      {n.doanh_thu !== 0 && !!(n.hoa_hong || n.thuong_muc) && n.nguoi_dung_id && co('bao_cao.xem') && (
        <p className="mo" style={{ margin: 0 }}>
          Doanh thu {vnd(n.doanh_thu)} đ là tiền của <MoPhieuBan loai="HD" chu="các hóa đơn" co loc={cuaNguoi} />, trừ{' '}
          <MoPhieuBan loai="TH" chu="các phiếu khách trả" co loc={cuaNguoi} /> trong tháng
          {n.trang_thai !== 'tam_tinh' && ', tính đến lúc chốt lương'}.
        </p>
      )}
      {cach.length > 0 && (
        <div>
          <b>Cách tính tiền làm thêm</b>
          {cach.map((c) => (
            <p key={c} className="mo" style={{ margin: 0 }}>
              {c}
            </p>
          ))}
        </div>
      )}
      {noUng > n.tam_ung && n.trang_thai === 'tam_tinh' && <p className="mo">Tiền ứng còn {vnd(noUng - n.tam_ung)} đ sẽ trừ vào tháng sau.</p>}
      {n.trang_thai === 'tam_tinh' && <p className="mo">Số này còn thay đổi cho đến khi chốt lương.</p>}
    </Hop>
  );
}

function HopLuong({ viec, n, thang, dong, xong }: { viec: 'ung' | 'chot' | 'tra'; n: LuongHien; thang: string; dong: () => void; xong: () => void }) {
  const [a, datA] = useState(viec === 'tra' ? n.con_tra : 0);
  const [b, datB] = useState(0);
  const tra = useTraBang('tien_mat');
  const [khoa] = useState(() => khoaNgau());
  const l = useLenh();
  const goc = `/api/nhan-vien/${n.id}`;
  const ten = { ung: 'Ứng tiền', chot: 'Chốt lương', tra: 'Trả lương' }[viec];
  const lam = {
    ung: (them: object) => gui(`${goc}/tam-ung`, { khoa_lap: khoa, so_tien: a, ...tra.gui, ...them }),
    chot: () => gui(`${goc}/chot-luong`, { thang, thuong: a, phat: b }),
    tra: (them: object) => gui(`${goc}/tra-luong`, { khoa_lap: khoa, thang, so_tien: a, ...tra.gui, ...them }),
  }[viec];
  const chi = useChi<unknown>(() => (bao(`${ten}: đã lưu`), xong()));
  const truoc = (n.gop ?? 0) + a - b;
  const nhan = truoc - Math.min(n.no_ung ?? 0, Math.max(0, truoc));
  const nhac = viec === 'chot' && nhacChuaHet(thang);
  if (chi.hoi) return chi.hoi;
  return (
    <Hop
      ten={`${ten}: ${n.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || (viec !== 'chot' && !a) || (viec === 'chot' && nhan < 0)}
          onClick={() => l.chay(() => chi.ghi(lam))}
        >
          {ten}
        </button>
      }
    >
      {viec === 'ung' && (
        <O ten="Số tiền ứng" bat>
          <OSo gt={a} toiDa={1e11} doi={datA} />
        </O>
      )}
      {viec === 'chot' && (
        <>
          {nhac && <p className="nhac">{nhac}</p>}
          {n.xem_lai && <p className="nhac">{n.xem_lai}. Muốn trả theo số ngày đã làm thì gõ phần bớt vào ô Phạt.</p>}
          <div className="luoi2">
            <O ten="Thưởng thêm">
              <OSo gt={a} toiDa={1e11} doi={datA} />
            </O>
            <O ten="Phạt">
              <OSo gt={b} toiDa={1e11} doi={datB} />
            </O>
          </div>
          <div className="cap">
            <span>Trừ tiền đã ứng</span>
            <span>{vnd(truoc - nhan)}</span>
            <b>Thực nhận</b>
            <b className={nhan < 0 ? 'am' : ''}>{vnd(nhan)} đ</b>
          </div>
          {nhan < 0 && <p className="loi">Phạt và giảm trừ lớn hơn lương nên chưa chốt được.</p>}
        </>
      )}
      {viec === 'tra' && (
        <>
          <p style={{ margin: 0 }}>
            Còn phải trả {n.ten} <b>{vnd(n.con_tra)} đ</b>. Trả một phần cũng được. Sổ quỹ tự có phiếu chi.
          </p>
          {n.so_tai_khoan && (
            <p style={{ margin: 0 }}>
              Tài khoản nhận lương: <b>{n.so_tai_khoan}</b> {[n.ngan_hang, n.chu_tai_khoan].filter(Boolean).join(', ')}
            </p>
          )}
          <O ten="Trả lần này" bat>
            <OSo gt={a} toiDa={n.con_tra} doi={datA} />
          </O>
        </>
      )}
      {viec !== 'chot' && tra.o('Trả bằng')}
    </Hop>
  );
}
