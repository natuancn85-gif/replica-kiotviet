import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { AnTien, DoiTac, Hang, MaTen, PhieuDayDu, PhieuTrongDanhSach, ThanhPhan } from '../../../shared/kieu.ts';
import { giamLanNhan, tienDong, tinhHoaDon, veDong } from '../../../shared/tinh.ts';
import { gio, gui, KY, type LoiApi, lay, layChiNhanh, PHUONG_THUC, soLe, TRANG_THAI, thamSo, useTai, vnd } from '../api.ts';
import { khoaNgau } from '../khoa.ts';
import {
  Bang,
  BoLoc,
  bao,
  baoLoi,
  ChonKy,
  type Cot,
  Cuon,
  GoiY,
  type HangTim,
  Hop,
  O,
  OSo,
  OTim,
  the,
  useCho,
  useCo,
  useLenh,
  useToi,
  veHang,
  XacNhan,
} from '../ui.tsx';
import { ChiTietPhieu, LA_KHO, Lech, LOAI } from './ChiTietPhieu.tsx';
import { FormDoiTac } from './DoiTac.tsx';
import { guiChon, guiNhap, type LoDong, NutLo } from './Lo.tsx';
import { useTraBang } from './TraBang.tsx';

type DongDs = AnTien<PhieuTrongDanhSach>;
type DoiTacChon = Pick<DoiTac, 'id' | 'ten' | 'sdt' | 'no'>;
type NguyenLieu = Required<ThanhPhan>;
interface DaLap {
  id: string;
  ma: string;
}

export default function DanhSachPhieu() {
  const loai = useParams().loai ?? 'HD';
  return LOAI[loai] ? (
    <DanhSach key={loai} loai={loai} />
  ) : (
    <main className="trang">
      <p className="loi">Không có trang này.</p>
    </main>
  );
}
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
function DanhSach({ loai }: { loai: string }) {
  const co = useCo();
  const c = LOAI[loai]!;
  const [ts] = useSearchParams();
  const kho = LA_KHO.includes(loai);
  const nhap = ['PN', 'TN', 'DN'].includes(loai);
  const don = loai === 'DH' || loai === 'DN';
  const [ky, datKy] = useState<[string, string]>(() => (ts.get('tt') ? ['', ''] : KY.thang_nay![1]()));
  const [q, datQ] = useState('');
  const [loc, datLoc] = useState({ trang_thai: ts.get('tt') ?? '', nguoi: '', phuong_thuc: '', con_no: '', kenh: '' });
  const kenh = useToi().thiet_lap.kenh_ban;
  const [nhanh, datNhanh] = useState(false);
  const [lan, datLan] = useState(0);
  const { data: nguoi } = useTai<MaTen[]>('/api/nguoi-dung/ten');
  const chon = (k: keyof typeof loc, ten: string, ds: [string, string][]) => (
    <O ten={ten}>
      <select value={loc[k]} onChange={(e) => datLoc({ ...loc, [k]: e.target.value })}>
        <option value="">Tất cả</option>
        {ds.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </O>
  );
  const tt = (
    don
      ? ['tam', 'cho', 'mot_phan', 'hoan_thanh', 'huy']
      : loai === 'CH'
        ? ['tam', 'dang_chuyen', 'da_nhan', 'huy']
        : loai === 'HD' || loai === 'TH' || loai === 'TN'
          ? ['hoan_thanh', 'huy']
          : ['tam', 'hoan_thanh', 'huy']
  ).map((k) => [k, TRANG_THAI[k]![0]] as [string, string]);
  const tienCot = (ten: string, k: 'tien_hang' | 'giam_gia' | 'tong' | 'da_tra', sap?: string): Cot<DongDs> => ({
    ten,
    so: true,
    sap,
    ve: (r) => vnd(r[k]),
    csv: (r) => r[k],
    tong: (t) => vnd(t[k]),
  });
  const cot: Cot<DongDs>[] = [
    { ten: 'Mã phiếu', sap: 'ma', ve: (r) => <b>{r.ma}</b>, csv: (r) => r.ma },
    { ten: 'Thời gian', sap: 'thoi_gian', ve: (r) => gio(r.thoi_gian) },
    ...(loai === 'CH'
      ? [
          { ten: 'Từ chi nhánh', ve: (r: DongDs) => r.chi_nhanh },
          { ten: 'Đến chi nhánh', ve: (r: DongDs) => r.chi_nhanh_den },
        ]
      : []),
    ...(!kho ? [{ ten: nhap ? 'Nhà cung cấp' : 'Khách hàng', ve: (r: DongDs) => r.doi_tac ?? (nhap ? '' : 'Khách lẻ') }] : []),
    ...(loai === 'TH' || loai === 'TN' ? [{ ten: 'Theo phiếu', ve: (r: DongDs) => r.ma_goc ?? 'Trả nhanh' }] : []),
    ...(loai === 'XH' ? [{ ten: 'Lý do', ve: (r: DongDs) => r.ly_do }] : []),
    ...(kho ? [{ ten: 'Số mặt hàng', so: true, ve: (r: DongDs) => r.so_mat_hang }] : []),
    ...(don ? [{ ten: 'Hẹn giao', ve: (r: DongDs) => r.hen_ngay?.split('-').reverse().join('/') ?? '' }] : []),
    ...(loai === 'HD' || loai === 'PN' ? [tienCot('Tiền hàng', 'tien_hang'), tienCot('Giảm giá', 'giam_gia')] : []),
    ...(!kho
      ? [
          tienCot(nhap || don || loai === 'TH' ? 'Tổng cộng' : 'Khách phải trả', 'tong', 'tong'),
          ...(loai === 'DN' ? [] : [tienCot(loai === 'DH' ? 'Đã đặt cọc' : loai === 'HD' ? 'Khách đã trả' : 'Đã thanh toán', 'da_tra', 'da_tra')]),
        ]
      : co('gia_von.xem')
        ? [tienCot('Giá trị vốn', 'tong', 'tong')]
        : []),
    { ten: 'Người lập', ve: (r) => r.nguoi_tao },
    {
      ten: 'Trạng thái',
      ve: (r) => (
        <>
          {the(TRANG_THAI[r.trang_thai]!)}
          {r.ma_tra && !don && (
            <span className="the" style={{ marginLeft: 4 }}>
              Có trả hàng
            </span>
          )}
        </>
      ),
      csv: (r) => TRANG_THAI[r.trang_thai]![0],
    },
  ];
  return (
    <main className="trang">
      <div className="tua">
        <h1>{c.ten}</h1>
        <OTim
          gt={q}
          doi={datQ}
          goiY={kho ? 'Tìm mã phiếu, tên hàng' : nhap ? 'Tìm mã phiếu, nhà cung cấp, tên hàng' : 'Tìm mã phiếu, khách, tên hàng'}
        />
        {(loai === 'HD' || loai === 'DH') && co('ban.tao') && (
          <Link className="nut chinh day" to="/ban-hang">
            <Plus size={16} />
            Bán hàng
          </Link>
        )}
        {loai === 'TH' && co('tra_hang.nhanh') && (
          <button type="button" className="nut chinh day" onClick={() => datNhanh(true)}>
            <Plus size={16} />
            Trả hàng không cần hóa đơn
          </button>
        )}
        {c.lap && loai !== 'TH' && co(c.lap) && (
          <Link className="nut chinh day" to={`/phieu/${loai}/lap`}>
            <Plus size={16} />
            Lập phiếu
          </Link>
        )}
      </div>
      {loai === 'TH' && <p className="mo">Khách còn hóa đơn thì mở hóa đơn đó ở mục Hóa đơn rồi bấm Trả hàng, tiền hoàn sẽ tính đúng giá đã bán.</p>}
      <div className="co-loc">
        <BoLoc>
          <ChonKy ky={ky} doi={datKy} />
          {chon('trang_thai', 'Trạng thái', tt)}
          {chon(
            'nguoi',
            loai === 'HD' ? 'Người bán, người lập' : 'Người lập',
            (nguoi ?? []).map((n) => [n.id, n.ten]),
          )}
          {loai === 'HD' && (
            <>
              {chon('phuong_thuc', 'Phương thức', Object.entries(PHUONG_THUC))}
              {chon('con_no', 'Công nợ', [['1', 'Hóa đơn chưa trả đủ']])}
              {chon(
                'kenh',
                'Kênh bán',
                kenh.map((k) => [k, k]),
              )}
            </>
          )}
        </BoLoc>
        <Bang<DongDs>
          url="/api/chung-tu"
          loc={{ loai, tu: ky[0], den: ky[1], q: useCho(q), ...loc }}
          cot={cot}
          lamMoi={lan}
          file={c.ten.toLowerCase().replaceAll(' ', '-')}
          rong={c.rong}
          toanThoiGian={() => datKy(['', ''])}
          moSan={q || undefined}
          chiTiet={(r, lai) => <ChiTietPhieu id={r.id} lai={lai} />}
        />
      </div>
      {nhanh && <TraNhanh dong={() => datNhanh(false)} xong={() => (datNhanh(false), datLan(lan + 1))} />}
    </main>
  );
}

interface DongPhieu {
  dongDat?: string;
  dv: string;
  hang: string;
  ma: string;
  ten: string;
  donVi: string;
  /** Tên đơn vị cơ bản, đơn vị của số lượng lô. */
  goc: string;
  quyDoi: number;
  sl: number | null;
  gia: number;
  giam: number;
  /** Dòng lấy từ đơn đặt: giảm giá tự chia theo số lượng nhận. Người dùng gõ giảm giá thì bỏ. */
  chia?: { giam: number; da: number; mua: number };
  ton: number;
  ghiChu: string;
  theoDoi: string;
  lo?: LoDong[] | null;
  /** Kho đổi trong lúc kiểm: tồn lúc người đếm xác nhận mình đếm trước khi đổi. */
  xacNhan?: number;
}
interface KhoDoi {
  don_vi_id: string;
  ten: string;
  truoc: number;
  nay: number;
}
const coTheoDoi = (d: DongPhieu) => !!d.theoDoi && d.theoDoi !== 'khong';
const tuHang = (h: HangTim, sl: number | null = 1): DongPhieu => ({
  dv: h.don_vi_id,
  hang: h.hang_hoa_id,
  ma: h.ma,
  ten: h.ten,
  donVi: h.don_vi,
  goc: h.don_vi_goc,
  quyDoi: Number(h.quy_doi),
  sl,
  gia: 0,
  giam: 0,
  ton: Number(h.ton),
  ghiChu: '',
  theoDoi: h.theo_doi,
  lo: null,
});

/** Giảm giá theo số lượng nhận, không quá tiền của dòng. */
const giamChia = (chia: NonNullable<DongPhieu['chia']>, sl: number, gia: number) => Math.min(giamLanNhan(chia, sl), tienDong(sl, gia));
const doiDong = (d: DongPhieu, x: Partial<DongPhieu>): DongPhieu => {
  const moi = { ...d, ...x };
  return moi.chia && 'sl' in x ? { ...moi, giam: giamChia(moi.chia, moi.sl ?? 0, moi.gia) } : moi;
};

/** Kho đổi trong lúc đang đếm: hỏi từng món đã đếm trước hay sau lúc đó, để phần đã bán không bị trừ hai lần. */
function HopKhoDoi({ ds, dong, xong }: { ds: KhoDoi[]; dong: () => void; xong: (chon: Record<string, 'truoc' | 'sau'>) => Promise<void> }) {
  const [chon, dat] = useState<Record<string, 'truoc' | 'sau'>>({});
  const l = useLenh();
  return (
    <Hop
      ten="Kho vừa thay đổi trong lúc kiểm"
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={l.dang || ds.some((d) => !chon[d.don_vi_id])} onClick={() => l.chay(() => xong(chon))}>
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

function TraNhanh({ dong, xong }: { dong: () => void; xong: () => void }) {
  const [khoa] = useState(() => khoaNgau());
  const [ds, dat] = useState<DongPhieu[]>([]);
  const [khach, datKhach] = useState<DoiTacChon | null>(null);
  const [phi, datPhi] = useState(0);
  const tra = useTraBang('tien_mat');
  const l = useLenh();
  const tien = ds.reduce((a, d) => a + tienDong(d.sl ?? 0, d.gia), 0);
  const sua = (i: number, o: Partial<DongPhieu>) => dat((x) => x.map((d, j) => (j === i ? { ...d, ...o } : d)));
  const truNo = khach ? Math.min(Math.max(khach.no, 0), Math.max(tien - phi, 0)) : 0;
  return (
    <Hop
      rong
      ten="Trả hàng không cần hóa đơn"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !ds.length || ds.some((d) => !d.sl) || phi > tien}
          onClick={() =>
            l.chay(
              async () => (
                bao(
                  `Đã lập phiếu ${(await gui<DaLap>('/api/tra-hang', { khoa_lap: khoa, khach_id: khach?.id ?? null, phi_tra: phi, ...tra.gui, dong: ds.map((d) => ({ don_vi_id: d.dv, so_luong: d.sl, don_gia: d.gia, lo_moi: d.lo?.length ? guiNhap(d.lo) : null })) })).ma}`,
                ),
                xong()
              ),
            )
          }
        >
          Nhận trả hàng
        </button>
      }
    >
      <GoiY<HangTim>
        goiY="Tìm hàng khách trả hoặc quét mã"
        nhanh
        url={(q) => `/api/hang-hoa/tim?${thamSo({ q, co: 12 })}`}
        ve={veHang}
        chon={(h) =>
          dat((x) =>
            x.some((d) => d.dv === h.don_vi_id)
              ? x.map((d) => (d.dv === h.don_vi_id ? { ...d, sl: (d.sl ?? 0) + 1 } : d))
              : [...x, { ...tuHang(h), gia: h.gia_ban }],
          )
        }
      />
      {!!ds.length && (
        <Cuon>
          <table className="the-dt the-lap">
            <thead>
              <tr>
                <th>Tên hàng</th>
                <th>Đơn vị</th>
                <th className="so">Số lượng</th>
                <th className="so">Giá trả</th>
                <th className="so">Thành tiền</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {ds.map((d, i) => (
                <tr key={d.dv}>
                  <td className="ca-dong">
                    <b>{d.ten}</b>
                    <NutLo
                      h={{ id: d.hang, ten: d.ten, theo_doi: d.theoDoi }}
                      cach="nhap"
                      can={(d.sl ?? 0) * d.quyDoi}
                      donVi={d.goc}
                      ds={d.lo}
                      doi={(lo, t) => sua(i, { lo, sl: t / d.quyDoi })}
                    />
                  </td>
                  <td className="an-dt">{d.donVi}</td>
                  <td className="so" data-ten={`Số lượng (${d.donVi})`}>
                    <OSo gt={d.sl} le={3} toiDa={1e6} doi={(sl) => sua(i, { sl })} aria-label={`Số lượng ${d.ten}`} className="o-hep" />
                  </td>
                  <td className="so" data-ten="Giá trả">
                    <OSo gt={d.gia} toiDa={1e10} doi={(gia) => sua(i, { gia })} aria-label={`Giá trả ${d.ten}`} className="o-hep" />
                  </td>
                  <td className="so" data-ten="Thành tiền">
                    {vnd(tienDong(d.sl ?? 0, d.gia))}
                  </td>
                  <td className="xoa-dt">
                    <button type="button" className="nut trong" aria-label={`Bỏ ${d.ten}`} onClick={() => dat(ds.filter((_, j) => j !== i))}>
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cuon>
      )}
      {khach ? (
        <div className="hang-nut">
          <span>
            Khách: <b>{khach.ten}</b>
          </span>
          <button type="button" className="nut" onClick={() => datKhach(null)}>
            Đổi khách
          </button>
        </div>
      ) : (
        <GoiY<DoiTac>
          goiY="Khách lẻ. Tìm khách để trừ nợ"
          url={(q) => `/api/doi-tac?${thamSo({ loai: 'khach', q, co: 10 })}`}
          ve={(k) => (
            <span>
              <b>{k.ten}</b> {k.sdt}
            </span>
          )}
          chon={datKhach}
        />
      )}
      <div className="luoi2">
        <O ten="Phí trả hàng">
          <OSo gt={phi} toiDa={tien} doi={datPhi} />
        </O>
        {tra.o('Trả tiền khách bằng')}
      </div>
      <div className="cap">
        {truNo > 0 && (
          <>
            <span>Trừ vào nợ</span>
            <b>{vnd(truNo)}</b>
          </>
        )}
        <span>Tiền trả khách</span>
        <b style={{ fontSize: 18 }}>{vnd(tien - phi - truNo)}</b>
      </div>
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

/** Lập phiếu nhập, kiểm kho, chuyển hàng, xuất hủy, sản xuất. */
export function LapPhieu() {
  const loai = useParams().loai ?? 'PN';
  const [ts] = useSearchParams();
  return <Lap key={loai + ts.toString()} loai={loai} mo={ts.get('id')} chep={ts.get('chep')} dat={ts.get('dat')} hang={ts.get('hang')} />;
}
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
function Lap({
  loai,
  mo,
  chep,
  dat: tuDon,
  hang,
}: {
  loai: string;
  mo: string | null;
  chep: string | null;
  dat: string | null;
  hang: string | null;
}) {
  const co = useCo();
  const di = useNavigate();
  const datNhap = loai === 'DN';
  const nhap = loai === 'PN' || datNhap;
  const [don, datDon] = useState<{ id: string; ma: string } | null>(null);
  const kiem = loai === 'KK';
  const sx = loai === 'SX';
  const [khoa, datKhoa] = useState<string>(() => khoaNgau());
  const [san, datSan] = useState(!mo && !chep && !tuDon);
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
  });
  const tra = useTraBang('tien_mat');
  const [khoDoi, datKhoDoi] = useState<KhoDoi[] | null>(null);
  const [ncc, datNcc] = useState<DoiTacChon | null>(null);
  const [themNcc, datThemNcc] = useState<string | null>(null);
  const [hoi, datHoi] = useState(false);
  const { data: cn } = useTai<(MaTen & { hoat_dong: boolean })[]>(loai === 'CH' ? '/api/chi-nhanh' : null);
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
                ...giamCua(d, sl),
                ghiChu: d.ghi_chu,
                theoDoi: d.theo_doi,
                lo: mo ? d.lo_tam?.map((x) => ({ ...x, so_lo: x.so_lo ?? loTen.get(x.id ?? '') ?? 'Lô đã chọn' })) : null,
                ton: kiem ? Number(d.ton_luc_dem) : Number(dv.find((v) => v.don_vi_id === d.don_vi_id)?.ton ?? 0),
              };
            }),
        );
        datB((x) => ({
          ...x,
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
        datSan(true);
      })
      .catch((e) => (baoLoi(e), di(`/phieu/${loai}`)));
  }, []);
  // Mở từ trang hàng hóa: đưa sẵn hàng đó vào phiếu.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ thêm hàng một lần lúc mở trang, chạy lại sẽ thêm trùng
  useEffect(() => {
    if (hang)
      lay<Hang>(`/api/hang-hoa/${hang}`).then(
        (h) => them({ ...h, hang_hoa_id: h.id, don_vi_goc: h.don_vi, quy_doi: '1', trung_ma: false, lo: null }),
        baoLoi,
      );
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ quan tâm phiếu trống hay không, không cần gắn lại mỗi lần thêm dòng
  useEffect(() => {
    if (!ds.length) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [ds.length > 0]);

  const them = (h: HangTim) => {
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
    dat((x) => {
      const i = x.findIndex((d) => (kiem ? d.hang === h.hang_hoa_id : d.dv === h.don_vi_id));
      // Quét đúng một lô, một serial đang có: ghi luôn lô đó vào dòng.
      if (h.lo && (kiem || loai === 'XH' || loai === 'CH')) {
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
      return [...x, { ...tuHang(h, kiem && !h.trung_ma ? null : 1), gia: nhap ? veDong(Number(h.gia_von ?? 0) * Number(h.quy_doi)) : 0 }];
    });
    if (h.trung_ma || !kiem) o.current?.focus();
    else setTimeout(() => document.querySelector<HTMLInputElement>(`[data-dv="${h.don_vi_id}"]`)?.focus());
  };
  const sua = (i: number, x: Partial<DongPhieu>) => dat((a) => a.map((d, j) => (j === i ? doiDong(d, x) : d)));
  let kq = { tienHang: 0, tong: 0 };
  let loi = '';
  if (nhap) {
    try {
      kq = tinhHoaDon(
        ds.map((d) => ({ soLuong: d.sl ?? 0, donGia: d.gia, giamGia: d.giam })),
        b.giam_gia,
        b.chi_phi,
      );
    } catch (e) {
      loi = (e as Error).message;
    }
  }
  const lech = ds.reduce((a, d) => a + Number(d.sl !== null && d.sl !== d.ton / d.quyDoi), 0);
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
  const luu = async (hoan_thanh: boolean, ds = dsNay) => {
    if (ds.some((d) => (kiem ? d.sl === null : !d.sl))) throw new Error(kiem ? 'Còn dòng chưa nhập số đếm được' : 'Có dòng số lượng bằng 0');
    const chung = { khoa_lap: khoa, id: mo, hoan_thanh, ghi_chu: b.ghi_chu };
    const chonLo = loai === 'XH' || loai === 'CH';
    const dong = ds.map((d) => ({
      dong_dat_id: d.dongDat ?? null,
      don_vi_id: d.dv,
      so_luong: d.sl,
      ghi_chu: d.ghiChu,
      ...(d.theoDoi === 'khong' || datNhap ? {} : { lo: chonLo ? guiChon(d.lo) : kiem || d.lo?.length ? guiNhap(d.lo) : null }),
    }));
    const r = datNhap
      ? await gui<DaLap>('/api/dat-nhap', {
          ...chung,
          doi_tac_id: ncc?.id ?? null,
          giam_gia: b.giam_gia,
          hen_ngay: b.hen_ngay || null,
          dong: ds.map((d, i) => ({ ...dong[i], dong_dat_id: null, don_gia: d.gia, giam_gia: d.giam })),
        })
      : nhap
        ? await gui<DaLap>('/api/nhap-hang', {
            ...chung,
            ncc_id: ncc?.id ?? null,
            don_dat_id: don?.id ?? null,
            giam_gia: b.giam_gia,
            chi_phi: b.chi_phi,
            chi_phi_khac: b.chi_phi_khac,
            da_tra: b.da_tra,
            ...tra.gui,
            so_ngoai: b.so_ngoai,
            dong: ds.map((d, i) => ({ ...dong[i], don_gia: d.gia, giam_gia: d.giam })),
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
            : loai === 'XH'
              ? await gui<DaLap>('/api/xuat-huy', { ...chung, ly_do: b.ly_do, dong })
              : await gui<DaLap>('/api/chuyen-hang', { ...chung, chi_nhanh_den_id: b.chi_nhanh_den_id, dong });
    if (!r) return;
    const xongRoi = datNhap
      ? `Đã gửi đơn đặt ${r.ma}, chờ giao`
      : loai === 'CH'
        ? `Đã gửi ${r.ma}, chờ bên kia bấm Nhận hàng`
        : `Đã hoàn thành ${r.ma}`;
    bao(hoan_thanh ? xongRoi : `Đã lưu tạm ${r.ma}`);
    datKhoa(khoaNgau());
    di(`/phieu/${loai}`);
  };
  if (!LOAI[loai]?.lap || loai === 'TH')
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
  const thieu =
    !ds.length ||
    (loai === 'XH' && !b.ly_do.trim()) ||
    (loai === 'CH' && !b.chi_nhanh_den_id) ||
    !!loi ||
    (nhap && b.da_tra > kq.tong) ||
    (datNhap && !ncc);
  // Nút mờ mà không nói vì sao thì người dùng không biết phải làm gì tiếp.
  const conThieu = [
    !ds.length && 'hàng hóa',
    loai === 'XH' && !b.ly_do.trim() && 'lý do xuất',
    loai === 'CH' && !b.chi_nhanh_den_id && 'chi nhánh nhận',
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
  const nutXong = { DN: 'Gửi đơn đặt', PN: 'Nhập hàng', KK: 'Cân bằng kho', XH: 'Xuất hủy', CH: 'Chuyển hàng', SX: 'Sản xuất' }[loai];
  return (
    <main className="trang">
      <div className="tua">
        <h1>
          {mo ? 'Phiếu tạm' : 'Lập phiếu'} {LOAI[loai]!.ten.toLowerCase()}
          {don && ` theo đơn ${don.ma}`}
        </h1>
        <Link className="nut day" to={`/phieu/${loai}`}>
          Quay lại danh sách
        </Link>
      </div>
      <div className="phieu">
        <section className="khoi cot">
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
                    <th className="so">{kiem ? 'Đếm được' : 'Số lượng'}</th>
                    {kiem && <th className="so">Lệch</th>}
                    {nhap && (
                      <>
                        <th className="so">Giá nhập</th>
                        <th className="so">Giảm giá</th>
                        <th className="so">Thành tiền</th>
                      </>
                    )}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {ds.map((d, i) => (
                    <tr key={d.dv}>
                      <td className="ca-dong">
                        <b>{d.ten}</b>
                        <div className="mo nho">{d.ma}</div>
                        {!datNhap && (
                          <NutLo
                            h={{ id: d.hang, ten: d.ten, theo_doi: d.theoDoi }}
                            cach={nhap || kiem || sx ? 'nhap' : 'chon'}
                            sanCo={kiem}
                            tuyChon={!nhap && !sx}
                            can={(d.sl ?? 0) * d.quyDoi}
                            donVi={d.goc}
                            ds={d.lo}
                            doi={(lo, t) => sua(i, { lo, ...(lo.length || kiem ? { sl: t / d.quyDoi } : {}) })}
                          />
                        )}
                      </td>
                      <td className="an-dt">{d.donVi}</td>
                      <td
                        className={`so ${nhap ? 'sau-dt' : ''} ${!nhap && !kiem && !sx && (d.sl ?? 0) * d.quyDoi > d.ton ? 'am' : ''}`}
                        data-ten={kiem ? 'Tồn trên sổ' : 'Tồn kho'}
                      >
                        {soLe(d.ton / d.quyDoi)}
                      </td>
                      <td className="so nhap-dt" data-ten={`${kiem ? 'Đếm được' : 'Số lượng'} (${d.donVi})`}>
                        <OSo
                          gt={d.sl}
                          le={3}
                          toiDa={1e6}
                          data-dv={d.dv}
                          doi={(sl) => sua(i, { sl })}
                          xong={() => o.current?.focus()}
                          aria-label={`Số lượng ${d.ten}`}
                        />
                      </td>
                      {kiem && (
                        <td className="so" data-ten="Lệch">
                          {d.sl === null ? '' : <Lech n={d.sl - d.ton / d.quyDoi} />}
                        </td>
                      )}
                      {nhap && (
                        <>
                          <td className="so nhap-dt" data-ten="Giá nhập">
                            <OSo gt={d.gia} toiDa={1e10} doi={(gia) => sua(i, { gia })} aria-label={`Giá nhập ${d.ten}`} style={{ minWidth: 110 }} />
                          </td>
                          <td className="so" data-ten="Giảm giá">
                            <OSo
                              gt={d.giam}
                              toiDa={tienDong(d.sl ?? 0, d.gia)}
                              doi={(giam) => sua(i, { giam, chia: undefined })}
                              aria-label={`Giảm giá ${d.ten}`}
                            />
                          </td>
                          <td className="so" data-ten="Thành tiền">
                            {vnd(tienDong(d.sl ?? 0, d.gia) - d.giam)}
                          </td>
                        </>
                      )}
                      <td className="xoa-dt">
                        <button type="button" className="nut trong" aria-label={`Bỏ ${d.ten}`} onClick={() => dat(ds.filter((_, j) => j !== i))}>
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
                  <O ten="Phí trả cho nhà cung cấp, cộng vào giá vốn">
                    <OSo gt={b.chi_phi} toiDa={1e11} doi={(chi_phi) => datB({ ...b, chi_phi })} />
                  </O>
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
                  <O ten="Tiền xe, bốc vác trả người khác">
                    <OSo gt={b.chi_phi_khac} toiDa={1e11} doi={(chi_phi_khac) => datB({ ...b, chi_phi_khac })} />
                  </O>
                  {(b.da_tra > 0 || b.chi_phi_khac > 0) && tra.o('Trả bằng')}
                </>
              )}
            </>
          )}
          {loai === 'CH' && (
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
          {loai === 'CH' && cn && !nhanh.length && (
            <p className="con-thieu">Cửa hàng mới có một chi nhánh nên chưa chuyển đi đâu được. Thêm chi nhánh ở Thiết lập, mục Chi nhánh.</p>
          )}
          {loai === 'XH' && (
            <O ten="Lý do xuất" bat>
              <input value={b.ly_do} list="ly-do" onChange={(e) => datB({ ...b, ly_do: e.target.value })} />
              <datalist id="ly-do">
                {['Hàng hỏng', 'Hết hạn', 'Dùng nội bộ', 'Hàng mẫu, cho tặng'].map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            </O>
          )}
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
            </div>
          )}
          <O ten="Ghi chú">
            <textarea value={b.ghi_chu} onChange={(e) => datB({ ...b, ghi_chu: e.target.value })} />
          </O>
          {loi && ds.length > 0 && <p className="loi">{loi}</p>}
          <button
            type="button"
            className="nut chinh"
            style={{ minHeight: 44 }}
            disabled={thieu || thieuLo || noChuaRoAi || l.dang}
            onClick={() => datHoi(true)}
          >
            {nutXong}
          </button>
          <button
            type="button"
            className="nut"
            disabled={!ds.length || l.dang || !!loi || (thieu && !(datNhap && !ncc))}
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
          lam={() => luu(true)}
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
                      : `Trừ ${ds.length} mặt hàng khỏi kho này và gửi đi? Chi nhánh nhận phải bấm Nhận hàng thì kho bên đó mới tăng.`
          }
        />
      )}
      {themNcc !== null && <FormDoiTac loai="ncc" tenSan={themNcc} dong={() => datThemNcc(null)} xong={(k) => (datNcc(k), datThemNcc(null))} />}
    </main>
  );
}
