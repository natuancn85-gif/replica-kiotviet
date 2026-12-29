// Báo cáo thuế bán ra, thuế mua vào và đối soát sổ sách.
import { Download } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { CaBan } from '../../../shared/kieu-noi.ts';
import { gio, KY, kyTuDuong, ngayVN, soLe, sua, THUE_SUAT, thamSo, useTai, vnd } from '../api.ts';
import { bao, ChonKy, type Cot, Cuon, Hop, LamMoiCtx, O, Tab, Tich, taiBang, the, useCo, useLenh } from '../ui.tsx';
import { MoPhieuKy, MoTienSua } from './bao-cao/nguon.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { cotCa } from './KetCa.tsx';
import { NoiDoiTac, NoiTkQuy } from './Noi.tsx';

type TienThue = { tong: number; thue: number; chua_thue: number };
/** Ba ô của hóa đơn điện tử trống khi chưa ghi số. */
interface PhieuGhiSo {
  id: string;
  ma: string;
  ky_hieu: string | null;
  so: string | null;
  ngay_hd: string | null;
}
/** Một phiếu, một thuế suất. Phiếu bị hủy thì có thêm một dòng trừ lại ở ngày hủy. */
interface DongThue extends TienThue {
  id: string;
  ma: string;
  loai: string;
  luc: string;
  la_huy: boolean | null;
  thue_suat: string;
  ma_so_thue: string | null;
}
interface DongKe extends DongThue, PhieuGhiSo {
  trang_thai: string;
  khach: string | null;
  khach_ma: string | null;
  huy_ky_hieu: string | null;
  huy_so: string | null;
}
interface DongMua extends DongThue {
  ncc: string | null;
  ncc_ma: string | null;
  /** Số hóa đơn của nhà cung cấp, gõ lúc lập phiếu nhập. */
  so_ngoai: string;
}
interface SoBangKe<T> {
  dong: T[];
  con_nua: boolean;
  theo_thue_suat: (TienThue & { thue_suat: string })[];
  tong: TienThue;
  /** Tiền sửa chữa, hoặc tiền mua dịch vụ, của kỳ: phiếu không ghi thuế suất nên không có dòng nào trong bảng. */
  ngoai: number;
}
interface DongDieuChinh extends PhieuGhiSo {
  loai: string;
  trang_thai: string;
  thoi_gian: string;
  khach: string | null;
  khach_ma: string | null;
  goc_id: string;
  ma_goc: string;
  ky_hieu_goc: string;
  so_goc: string;
  ngay_goc: string;
  tong: number;
  thue: number;
  /** Số lập sau khi phiếu này bị hủy. */
  huy_ky_hieu: string | null;
  huy_so: string | null;
  huy_ngay: string | null;
  /** Hóa đơn thay cho hóa đơn đã hủy. */
  thay: (PhieuGhiSo & { trang_thai: string }) | null;
  chua: boolean;
}
interface SoDoiSoat {
  muc: { ma: string; ten: string; so_sach: number; chung_tu: number; so_lech: number; lech: { ten: string; so_sach: string; chung_tu: string }[] }[];
  quy: { id: string; ten: string; thu: number; chi: number; ton: number }[];
  ca: CaBan[];
}

const cotKhach: Cot<{ khach: string | null; khach_ma: string | null }> = {
  ten: 'Khách',
  ve: (r) => (r.khach ? <NoiDoiTac loai="khach" ma={r.khach_ma} ten={r.khach} /> : 'Khách lẻ'),
  csv: (r) => r.khach ?? 'Khách lẻ',
};
const tenThue = (m: string) => THUE_SUAT[m] ?? 'Chưa ghi thuế suất';
const ngay = (s: string | null) => s?.split('-').reverse().join('/') ?? '';

/** Bảng kê của kỳ dài có cả chục nghìn dòng, vẽ hết một lượt thì màn đứng mấy giây. Xuất file vẫn đủ mọi dòng. */
const MOI_TRANG = 1000;
function BangTinh<T extends { khoa: string }>({ cot, dong, rong }: { cot: Cot<T>[]; dong: T[]; rong: string }) {
  const dau = dong[0]?.khoa;
  // Đổi kỳ thì dòng đầu đổi theo, xem lại từ trang 1.
  const [xem, datXem] = useState({ dau, trang: 1 });
  if (!dong.length) return <div className="trong-rong">{rong}</div>;
  const cuoi = Math.ceil(dong.length / MOI_TRANG);
  const trang = xem.dau === dau ? Math.min(xem.trang, cuoi) : 1;
  const tu = (trang - 1) * MOI_TRANG;
  const hien = dong.slice(tu, tu + MOI_TRANG);
  return (
    <>
      <Cuon>
        <table className="the-dt du-ten">
          <thead>
            <tr>
              {cot.map((c) => (
                <th key={c.ten} className={c.so ? 'so' : ''}>
                  {c.ten}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hien.map((d) => (
              <tr key={d.khoa}>
                {cot.map((c, i) => (
                  <td key={c.ten} className={`${c.so ? 'so' : ''} ${i ? '' : 'ca-dong'}`} data-ten={c.ten}>
                    {c.ve(d)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      {cuoi > 1 && (
        <div className="phan-trang">
          <button type="button" className="nut" disabled={trang <= 1} onClick={() => datXem({ dau, trang: trang - 1 })}>
            Trước
          </button>
          <button type="button" className="nut" disabled={trang >= cuoi} onClick={() => datXem({ dau, trang: trang + 1 })}>
            Sau
          </button>
          <span className="mo">
            {soLe(tu + 1)} – {soLe(tu + hien.length)} trong {soLe(dong.length)}
          </span>
        </div>
      )}
    </>
  );
}

/** Số đang ghi thuộc về phiếu này, hoặc là hóa đơn điều chỉnh lập sau khi nó bị hủy. */
type DangGhi = PhieuGhiSo & { sau_huy?: boolean };
function GhiSo({ d, dong, xong }: { d: DangGhi; dong: () => void; xong: () => void }) {
  const [b, dat] = useState({ ky_hieu: d.ky_hieu ?? '', so: d.so ?? '', ngay: d.ngay_hd ?? ngayVN() });
  const l = useLenh();
  return (
    <Hop
      ten={d.sau_huy ? `Số hóa đơn điều chỉnh sau khi hủy ${d.ma}` : `Số hóa đơn điện tử của ${d.ma}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.ky_hieu.trim() || !b.so.trim() || !b.ngay}
          onClick={() =>
            l.chay(async () => (await sua(`/api/thue/hoa-don/${d.id}`, { ...b, sau_huy: !!d.sau_huy }), bao('Đã ghi số hóa đơn'), xong()))
          }
        >
          Lưu
        </button>
      }
    >
      <p className="mo">Phát hành hóa đơn trên phần mềm của nhà cung cấp hóa đơn điện tử trước, rồi chép ba ô này vào đây để đối chiếu.</p>
      <O ten="Ký hiệu, ví dụ 1C26TAA" bat>
        <input value={b.ky_hieu} maxLength={12} onChange={(e) => dat({ ...b, ky_hieu: e.target.value })} />
      </O>
      <O ten="Số hóa đơn" bat>
        <input value={b.so} inputMode="numeric" maxLength={8} onChange={(e) => dat({ ...b, so: e.target.value })} />
      </O>
      <O ten="Ngày hóa đơn" bat>
        <input type="date" value={b.ngay} onChange={(e) => dat({ ...b, ngay: e.target.value })} />
      </O>
    </Hop>
  );
}

const tien = <K extends string>(ten: string, k: K): Cot<Record<K, number>> => ({ ten, so: true, ve: (r) => vnd(r[k]), csv: (r) => r[k] });

const KY_THUE = ['hom_nay', 'hom_qua', 'bay_ngay', 'thang_nay', 'thang_truoc'];
const soHd = (r: Pick<PhieuGhiSo, 'ky_hieu' | 'so'>, giua = ' số ') => (r.so ? `${r.ky_hieu}${giua}${r.so}` : '');
/** Dòng trừ lại của hóa đơn đã hủy ứng với hóa đơn điều chỉnh lập sau khi hủy, nếu đã ghi. */
const hdCuaDong = (r: DongKe) => (r.la_huy && r.huy_so ? { ky_hieu: r.huy_ky_hieu, so: r.huy_so } : r);
/** Ô Hóa đơn điều chỉnh: hóa đơn thay thế nếu có, rồi số của nó, hoặc số lập sau khi hủy. */
function DaDieuChinh({ r }: { r: DongDieuChinh }) {
  const sauHuy = soHd({ ky_hieu: r.huy_ky_hieu, so: r.huy_so });
  if (r.loai === 'TH')
    return (
      <>
        {soHd(r)}
        {sauHuy && `, hủy phiếu trả nên lập lại ${sauHuy}`} {r.chua && the(r.so ? ['Phiếu trả đã hủy, phải lập lại', 'do'] : ['Chưa lập', 'vang'])}
      </>
    );
  return (
    <>
      {r.thay && (
        <>
          Thay bằng <NoiPhieu id={r.thay.id} ma={r.thay.ma} />{' '}
        </>
      )}
      {sauHuy || (r.thay && soHd(r.thay))} {r.chua && the([r.thay?.trang_thai === 'hoan_thanh' ? 'Hóa đơn thay chưa có số' : 'Chưa lập', 'vang'])}
    </>
  );
}
/** Dòng này thì ghi số vào phiếu nào: phiếu trả, hóa đơn thay thế, hoặc chính phiếu đã hủy khi không còn gì thay cho nó. */
function phieuGhiSo(r: DongDieuChinh): DangGhi | null {
  if (r.trang_thai !== 'huy') return r;
  if (r.thay && !r.huy_so) {
    if (r.thay.trang_thai === 'hoan_thanh') return r.thay;
    if (r.thay.so) return null;
  }
  return { id: r.id, ma: r.ma, ky_hieu: r.huy_ky_hieu, so: r.huy_so, ngay_hd: r.huy_ngay, sau_huy: true };
}

/** Ba cột tiền, giống nhau ở bảng tổng và bảng từng phiếu, ở bán ra và mua vào. */
const COT_TIEN = [tien('Chưa thuế', 'chua_thue'), tien('Tiền thuế', 'thue'), tien('Tổng tiền', 'tong')];

/** Bảng tổng theo thuế suất rồi từng phiếu, dùng cho cả bán ra lẫn mua vào. */
function BangKe<T extends DongThue>({
  t,
  chonKy,
  cot,
  file,
  chu,
  ngoai,
}: {
  /** Chưa chọn đủ ngày thì không có gì để hiện. */
  t: ReturnType<typeof useTai<SoBangKe<T>>> | null;
  chonKy: ReactNode;
  cot: Cot<T>[];
  file: string;
  chu: { tong: string; tung: string; rong: string; loai: string; ngoai: string };
  /** Bấm vào số tiền chưa có trong bảng thì thấy các phiếu của nó. */
  ngoai: (so: string) => ReactNode;
}) {
  const co = useCo();
  const data = t?.data;
  const dang = !!t?.dang;
  const lop = `khoi cot ${t?.cu ? 'so-cu' : ''}`;
  const rong = !t ? 'Chọn đủ ngày bắt đầu và ngày kết thúc' : data ? chu.rong : 'Đang tải';
  const dong = data?.dong.map((d) => ({ ...d, khoa: `${d.id}${d.luc}${d.thue_suat}` })) ?? [];
  return (
    <>
      <section className={lop} aria-busy={dang}>
        <div className="loc-ngang">
          {chonKy}
          {co('du_lieu.xuat') && dong.length > 0 && (
            <button type="button" className="nut day" disabled={dang} onClick={() => void taiBang(file, cot, dong)}>
              <Download size={16} />
              Xuất file
            </button>
          )}
        </div>
        {t?.loi && <p className="loi">{t.loi}</p>}
        <BangTinh
          rong={rong}
          dong={[
            ...(data?.theo_thue_suat.map((d) => ({ ...d, khoa: d.thue_suat, ten: tenThue(d.thue_suat) })) ?? []),
            ...(data?.dong.length ? [{ ...data.tong, khoa: 'tong', ten: chu.tong }] : []),
          ]}
          cot={[{ ten: 'Thuế suất', ve: (r) => (r.khoa === 'tong' ? <b>{r.ten}</b> : r.ten) }, ...COT_TIEN]}
        />
        {!!data?.ngoai && (
          <p className="mo">
            Bảng này chưa có {ngoai(vnd(data.ngoai))} đ {chu.ngoai} không ghi thuế suất. Khoản nào có hóa đơn thuế thì phải kê thêm bằng tay.
          </p>
        )}
      </section>
      <section className={lop}>
        <h2>{chu.tung}</h2>
        {data?.con_nua && (
          <p className="loi" role="alert">
            Kỳ này nhiều {chu.loai} quá, chỉ hiện và xuất được {soLe(dong.length)} dòng đầu. Bảng tổng ở trên vẫn tính đủ. Hãy chọn kỳ ngắn hơn để có
            đủ từng {chu.loai}.
          </p>
        )}
        <BangTinh rong={rong} dong={dong} cot={cot} />
      </section>
    </>
  );
}
const cotDau = (loai: (r: DongThue) => string): Cot<DongThue>[] => [
  { ten: 'Chứng từ', ve: (r) => <NoiPhieu id={r.id} ma={r.ma} loai={r.loai} />, csv: (r) => r.ma },
  { ten: 'Ngày', ve: (r) => gio(r.luc), csv: (r) => gio(r.luc) },
  { ten: 'Loại', ve: loai },
];

const COT_MUA: Cot<DongMua>[] = [
  ...cotDau((r) => (r.loai === 'TN' ? (r.la_huy ? 'Hủy phiếu trả' : 'Trả nhà cung cấp') : r.la_huy ? 'Hủy phiếu nhập' : 'Nhập hàng')),
  {
    ten: 'Nhà cung cấp',
    ve: (r) => (r.ncc ? <NoiDoiTac loai="ncc" ma={r.ncc_ma} ten={r.ncc} /> : 'Không ghi'),
    csv: (r) => r.ncc ?? '',
  },
  { ten: 'Mã số thuế', ve: (r) => r.ma_so_thue ?? '' },
  { ten: 'Số hóa đơn đầu vào', ve: (r) => r.so_ngoai },
  { ten: 'Thuế suất', ve: (r) => tenThue(r.thue_suat) },
  ...COT_TIEN,
];
const CHU_MUA = {
  tong: 'Tổng thuế mua vào, đã trừ hàng trả nhà cung cấp',
  tung: 'Từng phiếu nhập, phiếu trả',
  rong: 'Kỳ này chưa có phiếu nhập nào ghi thuế suất',
  loai: 'phiếu',
  ngoai: 'mua dịch vụ trong kỳ, vì phiếu mua dịch vụ',
};
const CHU_BAN = {
  tong: 'Tổng, bằng doanh thu trong báo cáo bán hàng',
  tung: 'Từng hóa đơn',
  rong: 'Chưa có hóa đơn nào trong kỳ này',
  loai: 'hóa đơn',
  ngoai: 'tiền sửa chữa trong kỳ, vì phiếu sửa',
};

export function BaoCaoThue() {
  const co = useCo();
  const [ts] = useSearchParams();
  const [ky, datKy] = useState(() => kyTuDuong(ts, 'thang_nay'));
  const xemMua = co('gia_von.xem', 'nhap.tao');
  const [mua, datMua] = useState(xemMua && ts.get('xem') === 'mua');
  const du = !!(ky[0] && ky[1]);
  const kyLoc = { tu: ky[0], den: ky[1] };
  const loc = thamSo(kyLoc);
  const banRa = useTai<SoBangKe<DongKe>>(du && !mua ? `/api/thue/bang-ke?${loc}` : null);
  const muaVao = useTai<SoBangKe<DongMua>>(du && mua ? `/api/thue/mua-vao?${loc}` : null);
  // Bấm ở Tổng quan sang thì chỉ hiện phần còn phải làm, và đặt lên đầu.
  const tuNhac = ts.get('chua') === '1';
  const [chua, datChua] = useState(tuNhac);
  const dc = useTai<DongDieuChinh[]>(mua ? null : `/api/thue/dieu-chinh${chua ? '?chua=1' : ''}`);
  const [ghi, datGhi] = useState<DangGhi | null>(null);
  const nut = (r: DangGhi | null) =>
    r && co('thue.sua') ? (
      <button type="button" className="nut" onClick={() => datGhi(r)}>
        {r.so ? 'Sửa số' : 'Ghi số'}
      </button>
    ) : (
      ''
    );
  const cotBan: Cot<DongKe>[] = [
    ...cotDau((r) => (r.la_huy ? 'Hủy hóa đơn' : r.loai === 'TH' ? 'Trả hàng' : 'Bán hàng')),
    cotKhach,
    { ten: 'Mã số thuế', ve: (r) => r.ma_so_thue ?? '' },
    { ten: 'Thuế suất', ve: (r) => tenThue(r.thue_suat) },
    ...COT_TIEN,
    { ten: 'Hóa đơn điện tử', ve: (r) => soHd(hdCuaDong(r)), csv: (r) => soHd(hdCuaDong(r), ' ') },
    { ten: 'Thao tác', ve: (r) => (r.la_huy || r.trang_thai === 'huy' ? '' : nut(r)), csv: () => '' },
  ];
  const dieuChinh = (
    <section className="khoi cot">
      <div className="hang-nut">
        <h2>Phải lập hóa đơn điều chỉnh</h2>
        <Tich ten="Chỉ hiện dòng chưa ghi số" co={chua} doi={datChua} />
      </div>
      <p className="mo">Hóa đơn điện tử đã phát hành nhưng sau đó khách trả hàng, hóa đơn bị hủy hoặc được sửa thành hóa đơn khác.</p>
      {(dc.data?.length ?? 0) >= 1000 && <p className="mo">Bảng này chỉ hiện 1.000 phiếu mới nhất.</p>}
      <BangTinh
        rong={dc.data ? `Không có hóa đơn nào phải điều chỉnh${chua ? ' mà chưa ghi số' : ''}` : 'Đang tải'}
        dong={dc.data?.map((d) => ({ ...d, khoa: d.id })) ?? []}
        cot={[
          { ten: 'Chứng từ', ve: (r) => <NoiPhieu id={r.id} ma={r.ma} /> },
          { ten: 'Ngày', ve: (r) => gio(r.thoi_gian) },
          cotKhach,
          {
            ten: 'Hóa đơn gốc',
            ve: (r) => (
              <>
                <NoiPhieu id={r.goc_id} ma={r.ma_goc} />, {r.ky_hieu_goc} số {r.so_goc} ngày {ngay(r.ngay_goc)}
              </>
            ),
          },
          tien('Tiền thuế', 'thue'),
          tien('Tổng tiền', 'tong'),
          { ten: 'Hóa đơn điều chỉnh', ve: (r) => <DaDieuChinh r={r} /> },
          { ten: 'Thao tác', ve: (r) => nut(phieuGhiSo(r)) },
        ]}
      />
    </section>
  );
  const chonKy = <ChonKy ky={ky} doi={datKy} macDinh={KY_THUE} />;
  return (
    <>
      {tuNhac && !mua && dieuChinh}
      {xemMua && (
        <Tab
          ds={[
            ['ban', 'Bán ra'],
            ['mua', 'Mua vào'],
          ]}
          dang={mua ? 'mua' : 'ban'}
          doi={(k) => datMua(k === 'mua')}
        />
      )}
      {mua ? (
        <>
          <p className="mo" style={{ margin: 0 }}>
            Chỉ có hàng ghi thuế suất trên phiếu nhập. Muốn ghi thì lúc lập phiếu nhập mở Thông tin thêm, đánh dấu Ghi thuế GTGT của nhà cung cấp trên
            từng dòng.
          </p>
          <BangKe
            t={du ? muaVao : null}
            chonKy={chonKy}
            cot={COT_MUA}
            file="bang-ke-thue-mua-vao"
            chu={CHU_MUA}
            ngoai={(so) => <MoPhieuKy loai="DV" chu={so} co loc={kyLoc} />}
          />
        </>
      ) : (
        <BangKe
          t={du ? banRa : null}
          chonKy={chonKy}
          cot={cotBan}
          file="bang-ke-thue-ban-ra"
          chu={CHU_BAN}
          ngoai={(so) => <MoTienSua chu={so} co loc={kyLoc} />}
        />
      )}
      {!tuNhac && !mua && dieuChinh}
      {ghi && <GhiSo d={ghi} dong={() => datGhi(null)} xong={() => (datGhi(null), banRa.lai(), dc.lai())} />}
    </>
  );
}

export function DoiSoat() {
  const co = useCo();
  const [ky, datKy] = useState<[string, string]>(() => KY.thang_nay?.[1]() ?? ['', '']);
  const du = !!(ky[0] && ky[1]);
  const { data, loi, dang, cu, lai } = useTai<SoDoiSoat>(du ? `/api/doi-soat?${thamSo({ tu: ky[0], den: ky[1] })}` : null);
  const cot: Cot<SoDoiSoat['muc'][number]>[] = [
    { ten: 'Đối chiếu', ve: (r) => r.ten },
    { ten: 'Trên sổ', so: true, ve: (r) => soLe(r.so_sach), csv: (r) => r.so_sach },
    { ten: 'Cộng từ chứng từ', so: true, ve: (r) => soLe(r.chung_tu), csv: (r) => r.chung_tu },
    {
      ten: 'Kết quả',
      ve: (r) => (r.so_lech ? the([`Lệch ${soLe(r.so_lech)} chỗ`, 'do']) : the(['Khớp', 'xanh'])),
      csv: (r) => (r.so_lech ? `Lệch ${r.so_lech}` : 'Khớp'),
    },
  ];
  const muc = data?.muc.map((m) => ({ ...m, khoa: m.ma })) ?? [];
  return (
    <>
      {loi && <p className="loi">{loi}</p>}
      <section className="khoi cot" aria-busy={dang}>
        <div className="hang-nut">
          <h2>Sổ sách có khớp chứng từ không</h2>
          {co('du_lieu.xuat') && muc.length > 0 && (
            <button type="button" className="nut day" onClick={() => void taiBang('doi-soat', cot, muc)}>
              <Download size={16} />
              Xuất file
            </button>
          )}
        </div>
        <p className="mo">
          Máy cộng lại toàn bộ chứng từ của chi nhánh rồi so với số đang ghi trên sổ. Mỗi ngày máy chủ tự làm việc này và báo chủ cửa hàng nếu lệch.
        </p>
        <BangTinh rong="Đang tính" dong={muc} cot={cot} />
        {muc
          .filter((m) => m.so_lech)
          .map((m) => (
            <div key={m.ma}>
              <b>{m.ten}</b>
              {m.so_lech > m.lech.length && ` (hiện ${m.lech.length} chỗ lệch nhiều nhất)`}
              <ul>
                {m.lech.map((x) => (
                  <li key={x.ten}>
                    <CauCoMa cau={x.ten} />: sổ {soLe(x.so_sach)}, chứng từ {soLe(x.chung_tu)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </section>
      <section className="khoi cot">
        <h2>Tiền phải có trong từng quỹ</h2>
        <p className="mo">Hãy so cột Còn lại với tiền thật trong két và số dư tài khoản ngân hàng.</p>
        <BangTinh
          rong={data ? 'Chưa có quỹ nào' : 'Đang tính'}
          dong={data?.quy.map((q) => ({ ...q, khoa: q.id })) ?? []}
          cot={[
            { ten: 'Quỹ', ve: (r) => <NoiTkQuy id={r.id} ten={r.ten} ky={{ ky: 'tat_ca' }} /> },
            tien('Tổng thu', 'thu'),
            tien('Tổng chi', 'chi'),
            tien('Còn lại', 'ton'),
          ]}
        />
      </section>
      <section className={`khoi cot ${cu ? 'so-cu' : ''}`}>
        <div className="loc-ngang">
          <h2>Ca đếm tiền bị lệch</h2>
          <ChonKy ky={ky} doi={datKy} macDinh={KY_THUE} />
        </div>
        <p className="mo">Ca lệch mà chưa có phiếu trên sổ quỹ thì tiền mặt trên sổ đang khác tiền trong két.</p>
        <LamMoiCtx.Provider value={lai}>
          <BangTinh
            rong={!du ? 'Chọn đủ ngày bắt đầu và ngày kết thúc' : data ? 'Không có ca nào lệch tiền' : 'Đang tính'}
            dong={(du && data?.ca.map((c) => ({ ...c, khoa: c.id }))) || []}
            cot={cotCa({ noi: true }).filter((c) => !c.an)}
          />
        </LamMoiCtx.Provider>
      </section>
    </>
  );
}
