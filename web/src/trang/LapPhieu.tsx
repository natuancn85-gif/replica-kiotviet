import { FileSpreadsheet, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { DoiTac, HangCuaPhieu, KhoanPhu, MaTen, PhieuDayDu, ThanhPhan } from '../../../shared/kieu.ts';
import { giaTriVon, themThue, tienDong, tinhHoaDon, veDong } from '../../../shared/tinh.ts';
import { DaGhi, gui, type LoiApi, lay, layChiNhanh, soLe, THUE_SUAT, thamSo, useDanhMuc, vnd } from '../api.ts';
import { useGiuTrang } from '../giu-trang.tsx';
import { khoaNgau } from '../khoa.ts';
import {
  bao,
  baoLoi,
  Cuon,
  chanBamDup,
  GoiY,
  type HangTim,
  Hop,
  O,
  OSo,
  Tab,
  Tich,
  useCo,
  useLenh,
  useToi,
  veHang,
  viSaoMo,
  XacNhan,
} from '../ui.tsx';
import { LOAI, NoiPhieu, TEN_NGUOI } from './ChiTietPhieu.tsx';
import { FormDoiTac } from './DoiTac.tsx';
import {
  congKhoan,
  coTheoDoi,
  type DongPhieu,
  doiDong,
  giamChia,
  type HangVao,
  type KhoanChon,
  lechDong,
  tinhKhoan,
  truocThue,
  tuDanhMuc,
  tuHang,
} from './dong-phieu.ts';
import { Lech } from './HopPhieu.tsx';
import { OKhoanPhu } from './KhoanPhu.tsx';
import { KiemExcel } from './KiemExcel.tsx';
import { DonCuaNcc, guiNoi, KhungNoi, NhacNhap, type NoiLap, napChoDon, napSua, noiCuaTam } from './LapNoi.tsx';
import { guiChon, guiNhap, NutLo } from './Lo.tsx';
import { ONguoi } from './OChung.tsx';
import { useChi, useTraBang } from './TraBang.tsx';

type DoiTacChon = Pick<DoiTac, 'id' | 'ten' | 'sdt' | 'no'>;
type NguyenLieu = Required<ThanhPhan>;
interface DaLap {
  id: string;
  ma: string;
}
/** Hàng có người mua bán sau lúc đếm. */
interface KhoDoi {
  don_vi_id: string;
  ten: string;
  truoc: number;
  nay: number;
}
/** Gợi ý của ô lý do; người dùng gõ khác vẫn được. */
const GOI_Y: Record<string, string[]> = {
  XH: ['Hàng hỏng', 'Hết hạn'],
  XN: ['Dùng cho cửa hàng', 'Làm mẫu', 'Tặng', 'Khác'],
};
/** Tên cột tiền theo giá vốn của từng loại phiếu kho. */
const TEN_GIA_TRI: Record<string, string> = { KK: 'Giá trị lệch', CH: 'Giá trị chuyển', XH: 'Giá trị hủy', XN: 'Giá trị xuất' };
const LOC_KIEM: [string, string, (d: DongPhieu) => boolean][] = [
  ['tat_ca', 'Tất cả', () => true],
  ['khop', 'Khớp', (d) => lechDong(d) === 0],
  ['lech', 'Lệch', (d) => !!lechDong(d)],
  ['chua', 'Chưa kiểm', (d) => d.sl === null],
];

/** Giá nhập điền sẵn: giá vốn đang có. */
const giaSan = (h: { gia_von?: string; quy_doi: string }) => veDong(Number(h.gia_von ?? 0) * Number(h.quy_doi));

/** Giá vốn, giá bán, thương hiệu, tồn nơi nhận, lần nhập trước của hàng trong phiếu. `den`: chi nhánh nhận. `ncc`: nhà cung cấp của phiếu mua. */
function useSoLieu(hang: string[], den: string, ncc: string) {
  const [m, dat] = useState<Record<string, HangCuaPhieu[]>>({});
  const theo = den || ncc;
  const thieu = [...new Set(hang)].filter((h) => !m[theo + h]).join();
  useEffect(() => {
    if (!thieu) return;
    const ds = thieu.split(',');
    gui<HangCuaPhieu[]>('/api/phieu/hang', { hang: ds, chi_nhanh_den_id: den || null, ncc_id: ncc || null }).then(
      (r) => dat((x) => ({ ...x, ...Object.fromEntries(ds.map((h) => [theo + h, r.filter((k) => k.hang_hoa_id === h)])) })),
      baoLoi,
    );
  }, [thieu, theo, den, ncc]);
  return (d: DongPhieu) => (m[theo + d.hang] ?? m[d.hang])?.find((k) => k.don_vi_id === d.dv);
}

/** Kho đổi trong lúc đang đếm: hỏi từng món đã đếm trước hay sau lúc đó, để phần đã bán không bị trừ hai lần. */
function HopKhoDoi({ ds, dong, xong }: { ds: KhoDoi[]; dong: () => void; xong: (chon: Record<string, 'truoc' | 'sau'>) => Promise<void> }) {
  const [chon, dat] = useState<Record<string, 'truoc' | 'sau'>>({});
  const l = useLenh();
  return (
    <Hop
      ten="Kho vừa thay đổi trong lúc kiểm"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || ds.some((d) => !chon[d.don_vi_id])}
          data-thieu={viSaoMo(ds.some((d) => !chon[d.don_vi_id]) && 'Chọn đếm trước hay đếm sau cho từng món')}
          onClick={() => l.chay(() => xong(chon))}
        >
          Tiếp tục cân bằng kho
        </button>
      }
    >
      <p>
        Có người bán, nhập hoặc trả hàng sau khi bạn đưa các món này vào phiếu. Hãy cho biết bạn đếm món đó trước hay sau lúc kho thay đổi. Nếu không
        nhớ, bấm dấu X để đóng, đếm lại món đó, rồi chọn Đếm sau.
      </p>
      {ds.map((d) => (
        <fieldset key={d.don_vi_id} style={{ border: 0, borderTop: '1px solid var(--border)', padding: '10px 0', margin: 0 }}>
          <legend>
            <b>{d.ten}</b>: sổ kho từ {soLe(d.truoc)} thành {soLe(d.nay)}
          </legend>
          {(['truoc', 'sau'] as const).map((k) => (
            <label key={k} className="dong-o">
              <input type="radio" name={`dem-${d.don_vi_id}`} checked={chon[d.don_vi_id] === k} onChange={() => dat({ ...chon, [d.don_vi_id]: k })} />
              <span>{k === 'truoc' ? 'Đếm trước khi kho thay đổi' : 'Đếm sau khi kho thay đổi'}</span>
            </label>
          ))}
        </fieldset>
      ))}
    </Hop>
  );
}

/** Thành phần của các hàng đang sản xuất. */
function useThanhPhan(hang: string[]) {
  const [tp, dat] = useState<Record<string, NguyenLieu[]>>({});
  const thieu = hang.filter((h) => !tp[h]).join();
  useEffect(() => {
    if (thieu)
      void Promise.all(thieu.split(',').map((h) => lay<{ id: string; thanh_phan: NguyenLieu[] }>(`/api/hang-hoa/${h}`))).then(
        (r) => dat((x) => ({ ...x, ...Object.fromEntries(r.map((h) => [h.id, h.thanh_phan])) })),
        baoLoi,
      );
  }, [thieu]);
  return tp;
}
function congTp(ds: DongPhieu[], tp: Record<string, NguyenLieu[]>) {
  const m = new Map<string, { ten: string; don_vi: string; can: number; ton: number }>();
  for (const d of ds)
    for (const t of tp[d.hang] ?? []) {
      const k = m.get(t.hang_hoa_id) ?? { ten: t.ten, don_vi: t.don_vi, can: 0, ton: Number(t.ton) };
      k.can += (d.sl ?? 0) * d.quyDoi * Number(t.so_luong);
      m.set(t.hang_hoa_id, k);
    }
  return [...m.values()];
}

const AnhDong = ({ h }: { h: HangCuaPhieu | undefined }) =>
  h?.co_anh && <img className="anh-dong" src={`/api/hang-hoa/${h.hang_hoa_id}/anh?v=${h.anh_ban}`} alt="" loading="lazy" />;

/** Các món vừa đếm, món mới nhất ở trên, để người đếm nhìn lại mình vừa gõ gì. */
function KiemGanDay({ ds, gan }: { ds: DongPhieu[]; gan: string[] }) {
  const co = gan.flatMap((dv) => ds.find((d) => d.dv === dv && d.sl !== null) ?? []);
  return (
    <div>
      <b>Kiểm gần đây</b>
      {co.map((d) => (
        <div key={d.dv} className="hang-nut" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <span>{d.ten}</span>
          <span style={{ whiteSpace: 'nowrap' }}>
            {soLe(d.sl)} {d.donVi}
          </span>
        </div>
      ))}
      {!co.length && <div className="mo nho">Món nào vừa đếm sẽ hiện ở đây</div>}
    </div>
  );
}

/** Dòng chữ nhỏ dưới tên hàng. Phiếu mua, có `doiGia`, hiện thêm giá vốn, giá bán, hàng đang chờ và lần nhập trước để so với giá đang nhập. */
function PhuHang({ d, h, doiGia }: { d: DongPhieu; h?: HangCuaPhieu; doiGia?: (gia: number) => void }) {
  const phu =
    doiGia && h ? [h.thuong_hieu, h.gia_von !== undefined && `Giá vốn ${vnd(giaTriVon(1, d.quyDoi, h.gia_von))}`, `Giá bán ${vnd(h.gia_ban)}`] : [];
  return (
    <>
      <div className="mo nho">{[d.ma, ...phu].filter(Boolean).join(' · ')}</div>
      {doiGia && <NhacNhap d={d} h={h} dung={doiGia} />}
    </>
  );
}

const GiaTri = ({ ten, d, h, tri }: { ten: string; d: DongPhieu; h?: HangCuaPhieu; tri: number | null }) => (
  <>
    <td className="so" data-ten="Giá vốn">
      {vnd(giaTriVon(1, d.quyDoi, h?.gia_von ?? 0))}
    </td>
    <td className="so" data-ten={ten}>
      {vnd(tri)}
    </td>
  </>
);

/** Các ô giá của một dòng phiếu mua. Đơn giá gửi lên máy chủ luôn là giá đã gồm thuế. */
function GiaNhap({ d, thue, doi }: { d: DongPhieu; thue: boolean; doi: (x: Partial<DongPhieu>) => void }) {
  return (
    <>
      {thue && (
        <>
          <td className="so nhap-dt" data-ten="Giá chưa thuế">
            <OSo
              gt={d.chuaThue}
              toiDa={1e10}
              doi={(chuaThue) => doi({ chuaThue, gia: themThue(chuaThue, d.thue) })}
              aria-label={`Giá chưa thuế ${d.ten}`}
            />
          </td>
          <td className="nhap-dt" data-ten="Thuế GTGT (%)">
            <select
              value={d.thue}
              aria-label={`Thuế GTGT ${d.ten}`}
              style={{ minWidth: 108 }}
              onChange={(e) => doi({ thue: e.target.value, gia: themThue(d.chuaThue, e.target.value) })}
            >
              <option value="">Không ghi</option>
              {Object.entries(THUE_SUAT).map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </td>
        </>
      )}
      <td className="so nhap-dt" data-ten={thue ? 'Giá nhập đã gồm thuế' : 'Giá nhập'}>
        <OSo
          gt={d.gia}
          toiDa={1e10}
          doi={(gia) => doi({ gia, chuaThue: truocThue(gia, d.thue) })}
          aria-label={`Giá nhập ${d.ten}`}
          style={{ minWidth: 110 }}
        />
      </td>
      <td className="so" data-ten="Giảm giá">
        <OSo gt={d.giam} toiDa={tienDong(d.sl ?? 0, d.gia)} doi={(giam) => doi({ giam, chia: undefined })} aria-label={`Giảm giá ${d.ten}`} />
      </td>
      <td className="so" data-ten="Thành tiền">
        {vnd(tienDong(d.sl ?? 0, d.gia) - d.giam)}
      </td>
    </>
  );
}

/** Lập phiếu nhập, kiểm kho, chuyển hàng, xuất hủy, xuất dùng nội bộ, sản xuất. */
export function LapPhieu() {
  const loai = useParams().loai ?? 'PN';
  const [ts] = useSearchParams();
  const mot = ts.get('hang');
  // Chọn nhiều hàng ở trang Hàng hóa rồi bấm Nhập hàng thì các mã đi kèm lần chuyển trang.
  const { state, key } = useLocation();
  const nhieu = (state as { hang?: string[] } | null)?.hang;
  // Ghi xong mà màn danh sách tải chậm thì phiếu cũ còn nằm trên màn. Vào lại Lập phiếu lúc đó phải ra phiếu trắng,
  // còn khi phiếu chưa ghi thì bấm lại đúng mục này không được làm mất những dòng đã gõ.
  const [daXong, datDaXong] = useState<string | null>(null);
  const [lan, datLan] = useState(0);
  if (daXong && daXong !== key) {
    datDaXong(null);
    datLan(lan + 1);
  }
  return (
    <Lap
      key={loai + ts.toString() + lan}
      daXong={!!daXong}
      khiXong={() => datDaXong(key)}
      loai={loai}
      mo={ts.get('id')}
      chep={ts.get('chep')}
      dat={ts.get('dat')}
      cho={loai === 'DN' ? ts.get('cho') : null}
      suaChua={loai === 'XN' ? ts.get('sua') : null}
      nccSan={loai === 'PN' || loai === 'DN' ? ts.get('ncc') : null}
      hang={mot ? [mot] : (nhieu ?? [])}
    />
  );
}
interface ThamSoLap {
  loai: string;
  mo: string | null;
  chep: string | null;
  dat: string | null;
  /** Đặt nhà cung cấp cho đơn này của khách. */
  cho: string | null;
  /** Lấy phụ tùng cho phiếu sửa chữa này. */
  suaChua: string | null;
  /** Mở từ hồ sơ nhà cung cấp này. */
  nccSan: string | null;
  hang: string[];
  daXong: boolean;
  khiXong: () => void;
}
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
function Lap({ loai, mo, chep, dat: tuDon, cho, suaChua, nccSan, hang, daXong, khiXong }: ThamSoLap) {
  const co = useCo();
  const toi = useToi();
  const di = useNavigate();
  const datNhap = loai === 'DN';
  const nhap = loai === 'PN' || datNhap;
  const [don, datDon] = useState<{ id: string; ma: string } | null>(null);
  const [noi, datNoi] = useState<NoiLap>({});
  const kiem = loai === 'KK';
  const sx = loai === 'SX';
  const xuat = loai === 'XH' || loai === 'XN';
  const chuyen = loai === 'CH';
  const layRa = xuat || chuyen;
  // Một phiếu một khóa, giữ nguyên cả sau khi ghi: gửi lại thì máy chủ trả về đúng phiếu cũ, không ghi thêm phiếu mới.
  const [khoa] = useState<string>(() => khoaNgau());
  const [san, datSan] = useState(!mo && !chep && !tuDon && !cho && !suaChua);
  const [dsNay, dat] = useState<DongPhieu[]>([]);
  const ds = dsNay;
  const [b, datB] = useState({
    ghi_chu: '',
    ly_do: '',
    chi_nhanh_den_id: '',
    so_ngoai: '',
    giam_gia: 0,
    chi_phi: 0,
    chi_phi_khac: 0,
    da_tra: 0,
    hen_ngay: '',
    nguoi_lam_id: '',
    nguoi_nhan: '',
    khoan: [] as KhoanChon[],
  });
  const [tinhThue, datTinhThue] = useState(toi.thiet_lap.dung_thue);
  const [loc, datLoc] = useState<{ k: string; dv: string[] | null }>({ k: 'tat_ca', dv: null });
  const [excel, datExcel] = useState(false);
  const [gan, datGan] = useState<string[]>([]);
  const tra = useTraBang('tien_mat');
  const [khoDoi, datKhoDoi] = useState<KhoDoi[] | null>(null);
  const [ncc, datNcc] = useState<DoiTacChon | null>(null);
  const [themNcc, datThemNcc] = useState<string | null>(null);
  const [hoi, datHoi] = useState(false);
  const cn = useDanhMuc<(MaTen & { hoat_dong: boolean })[]>(chuyen ? '/api/chi-nhanh' : null);
  const o = useRef<HTMLInputElement>(null);
  const l = useLenh();
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ nạp phiếu một lần lúc mở trang, chạy lại sẽ mất dòng đang sửa
  useEffect(() => {
    const id = mo ?? chep ?? tuDon;
    if (!id) return;
    lay<PhieuDayDu>(`/api/chung-tu/${id}`)
      // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
      .then(async (p) => {
        if (mo && p.trang_thai !== 'tam') throw new Error(`${p.ma} không còn là phiếu tạm nên không mở để sửa được`);
        const dv = await gui<{ don_vi_id: string; ton: string }[]>('/api/hang-hoa/don-vi', { hang: [...new Set(p.dong.map((d) => d.hang_hoa_id))] });
        // Phiếu tạm chỉ nhớ mã lô đã chọn, nên tra lại tên lô để hiện.
        const loTen = new Map<string, string>();
        if (mo)
          for (const d of p.dong)
            if (d.lo_tam?.some((x) => x.id))
              for (const x of await lay<{ id: string; so_lo: string }[]>(`/api/hang-hoa/${d.hang_hoa_id}/lo?tat_ca=1`)) loTen.set(x.id, x.so_lo);
        if (tuDon) datDon({ id: p.id, ma: p.ma });
        else if (mo && loai === 'PN' && p.goc_id) datDon({ id: p.goc_id, ma: p.ma_goc ?? '' });
        // Phiếu tạm nhập theo đơn: cần số của đơn để giảm giá vẫn đổi theo số lượng. Đơn của người khác không xem được thì giữ số đã lưu.
        const donGoc = tuDon ? p : mo && loai === 'PN' && p.goc_id ? await lay<PhieuDayDu>(`/api/chung-tu/${p.goc_id}`).catch(() => null) : null;
        const giamCua = (d: PhieuDayDu['dong'][number], sl: number) => {
          const g = donGoc?.dong.find((x) => x.id === (tuDon ? d.id : d.dong_goc_id));
          if (!g?.giam_gia) return { giam: d.giam_gia };
          const chia = { giam: g.giam_gia, da: Number(g.so_da_tra), mua: Number(g.so_luong) };
          const giam = giamChia(chia, sl, d.don_gia);
          // Số đã lưu khác số tự chia là do người dùng gõ tay, không đè lên.
          return tuDon || giam === d.giam_gia ? { giam, chia } : { giam: d.giam_gia };
        };
        dat(
          p.dong
            .filter((d) => !tuDon || Number(d.so_luong) > Number(d.so_da_tra))
            .map((d) => {
              const sl = Number(d.so_luong) - (tuDon ? Number(d.so_da_tra) : 0);
              return {
                dongDat: tuDon ? d.id : mo ? (d.dong_goc_id ?? undefined) : undefined,
                dv: d.don_vi_id,
                hang: d.hang_hoa_id,
                ma: d.ma,
                ten: d.ten,
                donVi: d.ten_don_vi,
                goc: d.don_vi_goc,
                quyDoi: Number(d.quy_doi),
                sl,
                gia: d.don_gia,
                thue: nhap ? d.thue : '',
                chuaThue: truocThue(d.don_gia, d.thue),
                ...giamCua(d, sl),
                ghiChu: d.ghi_chu,
                theoDoi: d.theo_doi,
                lo: mo ? d.lo_tam?.map((x) => ({ ...x, so_lo: x.so_lo ?? loTen.get(x.id ?? '') ?? 'Lô đã chọn' })) : null,
                ton: kiem ? Number(d.ton_luc_dem) : Number(dv.find((v) => v.don_vi_id === d.don_vi_id)?.ton ?? 0),
              };
            }),
        );
        if (nhap && p.dong.some((d) => d.thue)) datTinhThue(true);
        datB((x) => ({
          ...x,
          nguoi_lam_id: mo ? (p.nguoi_lam_id ?? '') : '',
          nguoi_nhan: p.nguoi_nhan,
          khoan: [...x.khoan, ...p.khoan_phu],
          ghi_chu: p.ghi_chu,
          ly_do: p.ly_do,
          chi_nhanh_den_id: p.chi_nhanh_den_id ?? '',
          so_ngoai: mo ? p.so_ngoai : '',
          giam_gia: tuDon ? Math.max(0, p.giam_gia - p.tra.filter((t) => t.trang_thai !== 'huy').reduce((a, t) => a + t.giam_gia, 0)) : p.giam_gia,
          chi_phi: p.phu_phi,
          chi_phi_khac: p.chi_phi_khac ?? 0,
          da_tra: mo ? p.da_tra : 0,
          hen_ngay: p.hen_ngay ?? '',
        }));
        if (mo && p.tra_tam) {
          // Tài khoản vừa bị ngừng dùng thì để app chọn lại, không trả vào tài khoản không còn hiện.
          const dang = await lay<{ id: string }[]>('/api/tai-khoan-quy');
          tra.dat({ ...p.tra_tam, tai_khoan_id: dang.find((k) => k.id === p.tra_tam!.tai_khoan_id)?.id ?? null });
        }
        if (p.doi_tac_id) datNcc({ id: p.doi_tac_id, ten: p.doi_tac ?? '', sdt: p.doi_tac_sdt ?? '', no: p.doi_tac_no ?? 0 });
        if (mo) datNoi(noiCuaTam(p));
        datSan(true);
      })
      .catch((e) => (baoLoi(e), di(`/phieu/${loai}`)));
  }, []);
  // Mở từ đơn của khách hay từ phiếu sửa chữa: đưa sẵn hàng còn thiếu, lý do xuất và người nhận.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ nạp một lần lúc mở trang, chạy lại sẽ mất dòng đang sửa
  useEffect(() => {
    if (!cho && !suaChua) return;
    const nap = async () => {
      if (cho) {
        const r = await napChoDon(cho, giaSan);
        datNoi(r.noi);
        dat(r.dong);
      } else {
        const { noi: n, ...o } = await napSua(suaChua!);
        datNoi(n);
        datB((x) => ({ ...x, ...o }));
      }
      datSan(true);
    };
    nap().catch((e) => (baoLoi(e), di(`/phieu/${loai}`)));
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chọn sẵn một lần lúc mở trang, chạy lại sẽ đè người vừa chọn
  useEffect(() => {
    if (nccSan)
      lay<{ dong: DoiTacChon[] }>(`/api/doi-tac?${thamSo({ loai: 'ncc', id: nccSan })}`).then((r) => r.dong[0] && datNcc(r.dong[0]), baoLoi);
  }, []);
  // Khoản chi phí khai là tự đưa vào phiếu mới. Phiếu tạm và phiếu chép giữ đúng các khoản đang có.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ lấy một lần lúc mở phiếu mới, chạy lại sẽ thêm trùng
  useEffect(() => {
    if (loai !== 'PN' || mo || chep) return;
    lay<KhoanPhu[]>('/api/khoan-phu?dang_dung=1').then((r) => {
      const tu = r.filter((k) => k.tu_dong && k.loai !== 'thu_khac').map(tuDanhMuc);
      if (tu.length) datB((x) => ({ ...x, khoan: [...tu, ...x.khoan] }));
    }, baoLoi);
  }, []);
  // Mở từ trang hàng hóa: đưa sẵn hàng đó vào phiếu.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ thêm hàng một lần lúc mở trang, chạy lại sẽ thêm trùng
  useEffect(() => {
    if (hang.length)
      gui<HangCuaPhieu[]>('/api/phieu/hang', { hang }).then((r) => {
        for (const h of r) if (h.la_goc) them({ ...h, trung_ma: false, lo: null });
      }, baoLoi);
  }, []);
  // Vào phiếu là quét, gõ được ngay. Điện thoại thì không, vì bàn phím bật lên che mất phiếu.
  useEffect(() => {
    if (san && matchMedia('(pointer: fine)').matches) o.current?.focus();
  }, [san]);
  const nhanh = cn?.filter((c) => c.hoat_dong && c.id !== layChiNhanh()) ?? [];
  const mot = nhanh.length === 1 ? nhanh[0]!.id : '';
  useEffect(() => {
    if (mot) datB((x) => (x.chi_nhanh_den_id ? x : { ...x, chi_nhanh_den_id: mot }));
  }, [mot]);
  const tp = useThanhPhan(sx ? ds.map((d) => d.hang) : []);
  const canTp = sx ? congTp(ds, tp) : [];
  const xemDen = chuyen && !!b.chi_nhanh_den_id && co('hang.xem');
  const soLieu = useSoLieu(
    ds.map((d) => d.hang),
    xemDen ? b.chi_nhanh_den_id : '',
    nhap ? (ncc?.id ?? '') : '',
  );
  const xemVon = co('gia_von.xem') && !nhap && !sx;
  const giaTri = (d: DongPhieu) => {
    const n = kiem ? lechDong(d) : d.sl;
    const von = soLieu(d)?.gia_von;
    return n === null || von === undefined ? null : giaTriVon(n, d.quyDoi, von);
  };
  // Phiếu tạm mở ra mà chưa sửa gì thì rời đi không mất gì, nên không hỏi.
  const dangGo = JSON.stringify([ds, b, ncc?.id, noi.cho?.id, noi.sua?.id]);
  const lucMo = useRef('');
  if (san && !lucMo.current) lucMo.current = dangGo;
  const giu = useGiuTrang(
    san && !daXong && ds.length > 0 && (!mo || dangGo !== lucMo.current),
    'Phiếu này chưa được ghi. Rời trang thì những gì vừa nhập sẽ mất. Muốn để làm tiếp sau thì bấm Quay lại, rồi bấm Lưu tạm.',
  );

  const vuaDem = (dv: string) => kiem && datGan((x) => [dv, ...x.filter((k) => k !== dv)].slice(0, 10));
  const them = (h: HangVao & Pick<HangTim, 'trung_ma' | 'lo' | 'gia_von'>) => {
    if (h.trung_ma) vuaDem(ds.find((d) => kiem && d.hang === h.hang_hoa_id)?.dv ?? h.don_vi_id);
    datLoc({ k: 'tat_ca', dv: null });
    dat((x) => {
      const i = x.findIndex((d) => (kiem ? d.hang === h.hang_hoa_id : d.dv === h.don_vi_id));
      // Quét đúng một lô, một serial đang có: ghi luôn lô đó vào dòng.
      if (h.lo && (kiem || layRa)) {
        const cu = x[i] ?? { ...tuHang(h, 0), lo: [] };
        const co = cu.lo ?? [];
        const k = co.findIndex((l) => l.so_lo.toLowerCase() === h.lo!.so_lo.toLowerCase());
        if (k >= 0 && h.theo_doi === 'serial') return x;
        const lo = k >= 0 ? co.map((l, j) => (j === k ? { ...l, so_luong: l.so_luong + 1 } : l)) : [...co, { ...h.lo, so_luong: 1 }];
        const dong = { ...cu, lo, sl: lo.reduce((a, l) => a + l.so_luong, 0) / cu.quyDoi };
        return i >= 0 ? x.map((d, j) => (j === i ? dong : d)) : [...x, dong];
      }
      if (i >= 0)
        return x.map((d, j) =>
          j === i ? doiDong(d, { sl: h.trung_ma || !kiem ? (d.sl ?? 0) + (kiem ? Number(h.quy_doi) / d.quyDoi : 1) : d.sl }) : d,
        );
      const gia = nhap ? giaSan(h) : 0;
      return [...x, { ...tuHang(h, kiem && !h.trung_ma ? null : 1), gia, chuaThue: gia }];
    });
    if (h.trung_ma || !kiem) o.current?.focus();
    else setTimeout(() => document.querySelector<HTMLInputElement>(`[data-dv="${h.don_vi_id}"]`)?.focus());
  };
  const sua = (i: number, x: Partial<DongPhieu>) => dat((a) => a.map((d, j) => (j === i ? doiDong(d, x) : d)));
  /** Lấy giá lần nhập trước làm giá nhập của dòng. Chỉ phiếu mua mới có. */
  const doiGia = (i: number) => (nhap ? (gia: number) => sua(i, { gia, chuaThue: truocThue(gia, ds[i]!.thue) }) : undefined);
  let kq = { tienHang: 0, tong: 0 };
  let loi = '';
  let khoan: ReturnType<typeof tinhKhoan> = [];
  let chiPhi = b.chi_phi;
  if (nhap) {
    try {
      const dong = ds.map((d) => ({ soLuong: d.sl ?? 0, donGia: d.gia, giamGia: d.giam }));
      khoan = tinhKhoan(b.khoan, tinhHoaDon(dong, b.giam_gia).tong);
      chiPhi = congKhoan(khoan, 'chi_phi_ncc', b.chi_phi);
      kq = tinhHoaDon(dong, b.giam_gia, chiPhi);
    } catch (e) {
      loi = (e as Error).message;
    }
  }
  const chiPhiKhac = congKhoan(khoan, 'chi_phi_khac', b.chi_phi_khac);
  const lech = ds.reduce((a, d) => a + Number(d.sl !== null && d.sl !== d.ton / d.quyDoi), 0);
  /** Trả tiền nhập hàng quá số có trong quỹ thì hỏi lại, như phiếu chi. */
  const chi = useChi<void>(() => undefined);
  const luu = (hoan_thanh: boolean, ds = dsNay, them = {}) =>
    ghi(hoan_thanh, ds, them).catch((e) => {
      // Phiếu đã nằm trong sổ: về danh sách để mở đúng phiếu đó, đừng giữ lại màn đang ghi số khác.
      if (!(e instanceof DaGhi)) throw e;
      baoLoi(e);
      khiXong();
      di(`/phieu/${loai}`);
    });
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
  const ghi = async (hoan_thanh: boolean, ds: typeof dsNay, them: object) => {
    if (ds.some((d) => (kiem ? d.sl === null : !d.sl))) throw new Error(kiem ? 'Còn dòng chưa nhập số đếm được' : 'Có dòng số lượng bằng 0');
    const chung = { khoa_lap: khoa, id: mo, hoan_thanh, ghi_chu: b.ghi_chu, nguoi_lam_id: b.nguoi_lam_id || null };
    const dong = ds.map((d) => ({
      dong_dat_id: d.dongDat ?? null,
      don_vi_id: d.dv,
      so_luong: d.sl,
      ghi_chu: d.ghiChu,
      ...(d.theoDoi === 'khong' || datNhap ? {} : { lo: layRa ? guiChon(d.lo) : kiem || d.lo?.length ? guiNhap(d.lo) : null }),
    }));
    const r = datNhap
      ? await gui<DaLap>('/api/dat-nhap', {
          ...chung,
          doi_tac_id: ncc?.id ?? null,
          ...guiNoi(noi),
          giam_gia: b.giam_gia,
          hen_ngay: b.hen_ngay || null,
          dong: ds.map((d, i) => ({ ...dong[i], dong_dat_id: null, don_gia: d.gia, giam_gia: d.giam, thue: d.thue })),
        })
      : nhap
        ? await gui<DaLap>('/api/nhap-hang', {
            ...chung,
            ncc_id: ncc?.id ?? null,
            don_dat_id: don?.id ?? null,
            giam_gia: b.giam_gia,
            chi_phi: chiPhi,
            chi_phi_khac: chiPhiKhac,
            khoan_phu: khoan,
            da_tra: b.da_tra,
            ...tra.gui,
            ...them,
            so_ngoai: b.so_ngoai,
            dong: ds.map((d, i) => ({ ...dong[i], don_gia: d.gia, giam_gia: d.giam, thue: d.thue })),
          })
        : kiem
          ? await gui<DaLap>('/api/kiem-kho', {
              ...chung,
              dong: ds.map((d, i) => ({ ...dong[i], ton_luc_dem: d.ton, ton_xac_nhan: d.xacNhan ?? null })),
            }).catch((e: LoiApi) => {
              if (!Array.isArray(e.kem?.kho_doi)) throw e;
              datKhoDoi(e.kem.kho_doi as KhoDoi[]);
              return null;
            })
          : sx
            ? await gui<DaLap>('/api/san-xuat', { ...chung, dong })
            : xuat
              ? await gui<DaLap>('/api/xuat-huy', {
                  ...chung,
                  ly_do: b.ly_do,
                  dong,
                  ...(loai === 'XN' ? { loai_xuat: 'noi_bo', nguoi_nhan: b.nguoi_nhan, ...guiNoi(noi) } : {}),
                })
              : await gui<DaLap>('/api/chuyen-hang', { ...chung, chi_nhanh_den_id: b.chi_nhanh_den_id, dong });
    if (!r) return;
    const xongRoi = datNhap ? `Đã gửi đơn đặt ${r.ma}, chờ giao` : chuyen ? `Đã gửi ${r.ma}, chờ bên kia bấm Nhận hàng` : `Đã hoàn thành ${r.ma}`;
    bao(hoan_thanh ? xongRoi : `Đã lưu tạm ${r.ma}`);
    khiXong();
    // Lấy phụ tùng xong thì về lại phiếu sửa đang làm dở.
    di(hoan_thanh && noi.sua ? `/bao-hanh/sua-chua?q=${noi.sua.ma}` : `/phieu/${loai}`);
  };
  if (!Object.hasOwn(LOAI, loai) || !LOAI[loai]!.lap || loai === 'TH')
    return (
      <main className="trang">
        <p className="loi">Không có trang này.</p>
      </main>
    );
  if (!san)
    return (
      <main className="trang">
        <p className="mo">Đang mở phiếu</p>
      </main>
    );
  const thieuTen = loai === 'PN' && b.khoan.some((k) => !k.ten.trim());
  const thieu =
    !ds.length ||
    (xuat && !b.ly_do.trim()) ||
    thieuTen ||
    (chuyen && !b.chi_nhanh_den_id) ||
    !!loi ||
    (nhap && b.da_tra > kq.tong) ||
    (datNhap && !ncc);
  // Nút mờ mà không nói vì sao thì người dùng không biết phải làm gì tiếp.
  const conThieu = [
    !ds.length && 'hàng hóa',
    xuat && !b.ly_do.trim() && (loai === 'XH' ? 'lý do xuất' : 'loại xuất'),
    thieuTen && 'tên khoản chi phí',
    chuyen && !b.chi_nhanh_den_id && 'chi nhánh nhận',
    datNhap && !ncc && 'nhà cung cấp',
    ...(!datNhap && (nhap || sx)
      ? ds.filter((d) => coTheoDoi(d) && !d.lo?.length).map((d) => `${d.theoDoi === 'serial' ? 'serial' : 'số lô'} của ${d.ten}`)
      : []),
  ].filter(Boolean);
  const thieuLo = !datNhap && (nhap || sx) && ds.some((d) => coTheoDoi(d) && !d.lo?.length);
  // Máy chủ cũng chặn, nhưng báo trước thì người nhập khỏi bấm qua hộp xác nhận rồi mới biết.
  const noChuaRoAi = loai === 'PN' && !ncc && ds.length > 0 && b.da_tra < kq.tong;
  const dongKhong = ds.filter((d) => !d.gia);
  const giaKhong = dongKhong.length > 3 ? `${dongKhong.length} mặt hàng` : dongKhong.map((d) => d.ten).join(', ');
  const oNguoi = (
    <ONguoi ten={TEN_NGUOI[loai]!} gt={b.nguoi_lam_id} doi={(nguoi_lam_id) => datB({ ...b, nguoi_lam_id })} trong={`Tôi (${toi.ten})`} />
  );
  const nutXong = {
    DN: 'Gửi đơn đặt',
    PN: 'Nhập hàng',
    KK: 'Cân bằng kho',
    XH: 'Xuất hủy',
    XN: 'Xuất dùng nội bộ',
    CH: 'Chuyển hàng',
    SX: 'Sản xuất',
  }[loai];
  return (
    <main className="trang">
      <div className="tua">
        <h1>
          {mo ? 'Phiếu tạm' : 'Lập phiếu'} {LOAI[loai]!.ten.toLowerCase()}
          {don && (
            <>
              {' '}
              theo đơn <NoiPhieu id={don.id} ma={don.ma} />
            </>
          )}
        </h1>
        <Link className="nut day" to={`/phieu/${loai}`}>
          Quay lại danh sách
        </Link>
      </div>
      <div className="phieu">
        <section className="khoi cot">
          {kiem && (
            <div className="hang-nut">
              <Tab
                ds={LOC_KIEM.map(([k, t, dung]) => [k, `${t} (${ds.filter(dung).length})`])}
                dang={loc.k}
                // Giữ danh sách lúc bấm: vừa gõ số mà dòng nhảy sang nhóm khác thì mất chỗ đang gõ.
                doi={(k) => datLoc({ k, dv: k === 'tat_ca' ? null : ds.filter(LOC_KIEM.find((x) => x[0] === k)![2]).map((d) => d.dv) })}
              />
              <button type="button" className="nut day" onClick={() => datExcel(true)}>
                <FileSpreadsheet size={16} />
                Thêm hàng từ Excel
              </button>
            </div>
          )}
          <GoiY<HangTim>
            goiY="Tìm hàng hoặc quét mã vạch"
            o={o}
            nhanh
            url={(q) => `/api/hang-hoa/tim?${thamSo({ q, kho: 1, san_xuat: sx ? 1 : '', co: 12 })}`}
            ve={veHang}
            chon={them}
          />
          {!ds.length ? (
            <div className="trong-rong">
              Tìm hàng ở ô trên, hoặc quét mã vạch. {kiem && 'Quét nhiều lần thì số đếm tự cộng.'}
              {sx && 'Chỉ hiện hàng đã khai nguyên liệu trong phần sửa hàng hóa.'}
            </div>
          ) : (
            <Cuon>
              <table className="the-dt the-lap">
                <thead>
                  <tr>
                    <th>Hàng hóa</th>
                    <th>Đơn vị</th>
                    <th className="so">{kiem ? 'Tồn trên sổ' : 'Tồn kho'}</th>
                    {xemDen && <th className="so">Tồn nơi nhận</th>}
                    <th className="so">{kiem ? 'Đếm được' : 'Số lượng'}</th>
                    {kiem && <th className="so">Lệch</th>}
                    {xemVon && (
                      <>
                        <th className="so">Giá vốn</th>
                        <th className="so">{TEN_GIA_TRI[loai]}</th>
                      </>
                    )}
                    {nhap && (
                      <>
                        {tinhThue && (
                          <>
                            <th className="so">Giá chưa thuế</th>
                            <th>Thuế GTGT (%)</th>
                          </>
                        )}
                        <th className="so">{tinhThue ? 'Giá nhập đã gồm thuế' : 'Giá nhập'}</th>
                        <th className="so">Giảm giá</th>
                        <th className="so">Thành tiền</th>
                      </>
                    )}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {ds.map((d, i) => (
                    <tr key={d.dv} hidden={!!loc.dv && !loc.dv.includes(d.dv)}>
                      <td className="ca-dong">
                        <AnhDong h={soLieu(d)} />
                        <b>{d.ten}</b>
                        <PhuHang d={d} h={soLieu(d)} doiGia={doiGia(i)} />
                        {!datNhap && (
                          <NutLo
                            h={{ id: d.hang, ten: d.ten, theo_doi: d.theoDoi }}
                            cach={nhap || kiem || sx ? 'nhap' : 'chon'}
                            sanCo={kiem}
                            tuyChon={!nhap && !sx}
                            can={(d.sl ?? 0) * d.quyDoi}
                            donVi={d.goc}
                            ds={d.lo}
                            doi={(lo, t) => (sua(i, { lo, ...(lo.length || kiem ? { sl: t / d.quyDoi } : {}) }), vuaDem(d.dv))}
                          />
                        )}
                      </td>
                      <td className="an-dt">{d.donVi}</td>
                      <td
                        className={`so ${nhap ? 'sau-dt' : ''} ${layRa && (d.sl ?? 0) * d.quyDoi > d.ton ? 'am' : ''}`}
                        data-ten={kiem ? 'Tồn trên sổ' : 'Tồn kho'}
                      >
                        {soLe(d.ton / d.quyDoi)}
                      </td>
                      {xemDen && (
                        <td className="so" data-ten="Tồn nơi nhận">
                          {soLe(Number(soLieu(d)?.ton_den ?? 0) / d.quyDoi)}
                        </td>
                      )}
                      <td className="so nhap-dt" data-ten={`${kiem ? 'Đếm được' : 'Số lượng'} (${d.donVi})`}>
                        <OSo
                          gt={d.sl}
                          le={3}
                          toiDa={1e6}
                          data-dv={d.dv}
                          doi={(sl) => (sua(i, { sl }), vuaDem(d.dv))}
                          xong={() => o.current?.focus()}
                          aria-label={`Số lượng ${d.ten}`}
                        />
                      </td>
                      {kiem && (
                        <td className="so" data-ten="Lệch">
                          {d.sl === null ? '' : <Lech n={d.sl - d.ton / d.quyDoi} />}
                        </td>
                      )}
                      {xemVon && <GiaTri ten={TEN_GIA_TRI[loai]!} d={d} h={soLieu(d)} tri={giaTri(d)} />}
                      {nhap && <GiaNhap d={d} thue={tinhThue} doi={(x) => sua(i, x)} />}
                      <td className="xoa-dt">
                        <button
                          type="button"
                          className="nut trong"
                          aria-label={`Bỏ ${d.ten}`}
                          onClick={() => (dat(ds.filter((_, j) => j !== i)), chanBamDup())}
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
          {sx && canTp.length > 0 && (
            <div>
              <h2>Nguyên liệu sẽ trừ</h2>
              <table>
                <thead>
                  <tr>
                    <th>Nguyên liệu</th>
                    <th className="so">Cần</th>
                    <th className="so">Tồn kho</th>
                  </tr>
                </thead>
                <tbody>
                  {canTp.map((t) => (
                    <tr key={t.ten}>
                      <td>{t.ten}</td>
                      <td className={`so ${t.can > t.ton ? 'am dam' : ''}`}>
                        {soLe(t.can)} {t.don_vi}
                      </td>
                      <td className="so">{soLe(t.ton)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <aside className="khoi cot">
          <KhungNoi noi={noi} doi={datNoi} />
          {nhap && (
            <>
              {ncc ? (
                <div className="hang-nut">
                  <div>
                    <b>{ncc.ten}</b>
                    <div className="mo nho">
                      {ncc.sdt} {ncc.no > 0 && `Đang nợ ${vnd(ncc.no)}`}
                    </div>
                  </div>
                  {!don && (
                    <button type="button" className="nut day" onClick={() => datNcc(null)}>
                      Đổi
                    </button>
                  )}
                </div>
              ) : (
                <GoiY<DoiTac>
                  goiY="Tìm nhà cung cấp"
                  url={(q) => `/api/doi-tac?${thamSo({ loai: 'ncc', q, co: 10 })}`}
                  ve={(k) => (
                    <span>
                      <b>{k.ten}</b> {k.sdt}
                    </span>
                  )}
                  chon={datNcc}
                  them={co('ncc.sua') ? datThemNcc : undefined}
                />
              )}
              {loai === 'PN' && ncc && !don && <DonCuaNcc ncc={ncc.id} />}
              {datNhap && (
                <O ten="Hẹn giao ngày">
                  <input type="date" value={b.hen_ngay} onChange={(e) => datB({ ...b, hen_ngay: e.target.value })} />
                </O>
              )}
              {!datNhap && (
                <O ten="Số hóa đơn của nhà cung cấp">
                  <input value={b.so_ngoai} onChange={(e) => datB({ ...b, so_ngoai: e.target.value })} />
                </O>
              )}
              <div className="cap">
                <span>Tiền hàng</span>
                <b>{vnd(kq.tienHang)}</b>
              </div>
              <O ten="Giảm giá cả phiếu">
                <OSo gt={b.giam_gia} toiDa={kq.tienHang || 1e12} doi={(giam_gia) => datB({ ...b, giam_gia })} />
              </O>
              {datNhap ? (
                <div className="cap">
                  <b>Giá trị đơn</b>
                  <b style={{ fontSize: 20 }}>{vnd(kq.tong)}</b>
                </div>
              ) : (
                <>
                  <OKhoanPhu
                    ten="Phí trả cho nhà cung cấp, cộng vào giá vốn"
                    loai="chi_phi_ncc"
                    tien={khoan}
                    so={b.chi_phi}
                    doiSo={(chi_phi) => datB({ ...b, chi_phi })}
                    ds={b.khoan}
                    doi={(khoan) => datB({ ...b, khoan })}
                  />
                  <div className="cap">
                    <b>Cần trả nhà cung cấp</b>
                    <b style={{ fontSize: 20 }}>{vnd(kq.tong)}</b>
                  </div>
                  <O ten="Trả ngay">
                    <OSo gt={b.da_tra} toiDa={1e12} doi={(da_tra) => datB({ ...b, da_tra })} />
                  </O>
                  <div className="hang-nut">
                    <button type="button" className="nut" onClick={() => datB({ ...b, da_tra: kq.tong })}>
                      Trả đủ
                    </button>
                  </div>
                  {b.da_tra > kq.tong ? (
                    <p className="loi">Tiền trả lớn hơn số cần trả</p>
                  ) : (
                    <div className="cap">
                      <span>Còn nợ nhà cung cấp</span>
                      <b className={kq.tong > b.da_tra ? 'am' : ''}>{vnd(kq.tong - b.da_tra)}</b>
                    </div>
                  )}
                  <OKhoanPhu
                    ten="Tiền xe, bốc vác trả người khác"
                    loai="chi_phi_khac"
                    tien={khoan}
                    so={b.chi_phi_khac}
                    doiSo={(chi_phi_khac) => datB({ ...b, chi_phi_khac })}
                    ds={b.khoan}
                    doi={(khoan) => datB({ ...b, khoan })}
                  />
                  {(b.da_tra > 0 || chiPhiKhac > 0) && tra.o('Trả bằng')}
                </>
              )}
            </>
          )}
          {chuyen && (
            <O ten="Chuyển đến chi nhánh" bat>
              <select value={b.chi_nhanh_den_id} onChange={(e) => datB({ ...b, chi_nhanh_den_id: e.target.value })}>
                <option value="">Chọn chi nhánh nhận</option>
                {nhanh.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.ten}
                  </option>
                ))}
              </select>
            </O>
          )}
          {chuyen && cn && !nhanh.length && (
            <p className="con-thieu">Cửa hàng mới có một chi nhánh nên chưa chuyển đi đâu được. Thêm chi nhánh ở Thiết lập, mục Chi nhánh.</p>
          )}
          {xuat && (
            <O ten={loai === 'XH' ? 'Lý do xuất' : 'Loại xuất'} bat>
              <input value={b.ly_do} maxLength={500} list="ly-do" onChange={(e) => datB({ ...b, ly_do: e.target.value })} />
              <datalist id="ly-do">
                {GOI_Y[loai]!.map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            </O>
          )}
          {loai === 'XN' && (
            <O ten="Người nhận">
              <input value={b.nguoi_nhan} maxLength={200} onChange={(e) => datB({ ...b, nguoi_nhan: e.target.value })} />
            </O>
          )}
          {!nhap && oNguoi}
          {!nhap && (
            <div className="cap">
              <span>Số mặt hàng</span>
              <b>{ds.length}</b>
              {kiem && (
                <>
                  <span>Số mặt hàng lệch</span>
                  <b className={lech ? 'am' : ''}>{lech}</b>
                </>
              )}
              {xemVon && (
                <>
                  <span>{kiem ? 'Giá trị lệch' : 'Tổng giá trị'}</span>
                  <b>{vnd(ds.reduce((a, d) => a + (giaTri(d) ?? 0), 0))}</b>
                </>
              )}
            </div>
          )}
          {kiem && <KiemGanDay ds={ds} gan={gan} />}
          <O ten="Ghi chú">
            <textarea value={b.ghi_chu} onChange={(e) => datB({ ...b, ghi_chu: e.target.value })} />
          </O>
          {nhap && (
            <details className="o-nhom">
              <summary>Thông tin thêm</summary>
              <div className="cot">
                {oNguoi}
                <Tich
                  ten="Ghi thuế GTGT của nhà cung cấp trên từng dòng"
                  co={tinhThue}
                  doi={(co) => {
                    datTinhThue(co);
                    if (!co) dat((x) => x.map((d) => ({ ...d, thue: '', chuaThue: d.gia })));
                  }}
                />
              </div>
            </details>
          )}
          {loi && ds.length > 0 && <p className="loi">{loi}</p>}
          <button
            type="button"
            className="nut chinh"
            style={{ minHeight: 44 }}
            disabled={thieu || thieuLo || noChuaRoAi || l.dang || daXong}
            onClick={() => datHoi(true)}
          >
            {nutXong}
          </button>
          <button
            type="button"
            className="nut"
            disabled={!ds.length || l.dang || daXong || !!loi || (thieu && !(datNhap && !ncc))}
            onClick={() => l.chay(() => luu(false))}
          >
            Lưu tạm
          </button>
          {/* Dưới hai nút: câu nhắc hiện hay mất thì nút không nhảy chỗ, không bấm trượt. */}
          {conThieu.length > 0 && (
            <p className="con-thieu">
              Còn thiếu: {conThieu.join(', ')}.{datNhap && !ncc && ds.length > 0 && ' Lưu tạm thì chưa cần nhà cung cấp.'}
            </p>
          )}
          {noChuaRoAi && <p className="con-thieu">Còn nợ tiền hàng thì phải chọn nhà cung cấp. Nếu đã trả hết, hãy bấm Trả đủ.</p>}
        </aside>
      </div>
      {khoDoi && (
        <HopKhoDoi
          ds={khoDoi}
          dong={() => datKhoDoi(null)}
          xong={async (chon) => {
            const moi = ds.map((d) => {
              const k = khoDoi.find((x) => x.don_vi_id === d.dv);
              if (!k) return d;
              return chon[d.dv] === 'sau' ? { ...d, ton: k.nay, xacNhan: undefined } : { ...d, xacNhan: k.nay };
            });
            dat(moi);
            datKhoDoi(null);
            await luu(true, moi);
          }}
        />
      )}
      {hoi && (
        <XacNhan
          nut={nutXong!}
          thuong={loai !== 'XH'}
          dong={() => datHoi(false)}
          lam={() => chi.ghi((them) => luu(true, dsNay, them))}
          cau={
            datNhap
              ? `Gửi đơn đặt ${ds.length} mặt hàng cho ${ncc?.ten}, tổng ${vnd(kq.tong)} đ? Đơn đặt chưa làm tăng tồn kho.`
              : nhap
                ? `Nhập ${ds.length} mặt hàng, tổng ${vnd(kq.tong)} đ, trả ngay ${vnd(b.da_tra)} đ?${giaKhong ? ` Lưu ý: ${giaKhong} đang có giá nhập 0 đồng.` : ''}`
                : kiem
                  ? `Sửa tồn kho theo số đếm được? ${lech} trong ${ds.length} mặt hàng bị lệch.`
                  : sx
                    ? `Sản xuất ${ds.length} mặt hàng? Kho trừ nguyên liệu và cộng thành phẩm.`
                    : loai === 'XH'
                      ? `Trừ ${ds.length} mặt hàng khỏi kho?`
                      : loai === 'XN'
                        ? `Trừ ${ds.length} mặt hàng khỏi kho để dùng nội bộ?`
                        : `Trừ ${ds.length} mặt hàng khỏi kho này và gửi đi? Chi nhánh nhận phải bấm Nhận hàng thì kho bên đó mới tăng.`
          }
        />
      )}
      {chi.hoi}
      {giu}
      {excel && (
        <KiemExcel
          dong={() => datExcel(false)}
          them={(moi) => {
            const co = new Set(moi.map((d) => d.hang));
            dat([...ds.filter((d) => !co.has(d.hang)), ...moi]);
            datLoc({ k: 'tat_ca', dv: null });
            datExcel(false);
            bao(`Đã đưa ${moi.length} mặt hàng vào phiếu`);
          }}
        />
      )}
      {themNcc !== null && <FormDoiTac loai="ncc" tenSan={themNcc} dong={() => datThemNcc(null)} xong={(k) => (datNcc(k), datThemNcc(null))} />}
    </main>
  );
}
