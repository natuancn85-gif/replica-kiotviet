// Báo cáo thuế đầu ra và đối soát sổ sách.
import { Download } from 'lucide-react';
import { useState } from 'react';
import { gio, KY, ngayVN, soLe, sua, THUE_SUAT, thamSo, useTai, vnd } from '../api.ts';
import { bao, ChonKy, type Cot, Cuon, Hop, O, taiBang, the, useCo, useLenh } from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';

type TienThue = { tong: number; thue: number; chua_thue: number };
/** Ba ô của hóa đơn điện tử trống khi chưa ghi số. */
interface PhieuGhiSo {
  id: string;
  ma: string;
  ky_hieu: string | null;
  so: string | null;
  ngay_hd: string | null;
}
interface DongKe extends PhieuGhiSo, TienThue {
  loai: string;
  trang_thai: string;
  luc: string;
  la_huy: boolean | null;
  thue_suat: string;
  khach: string | null;
  ma_so_thue: string | null;
}
interface DongDieuChinh extends PhieuGhiSo {
  loai: string;
  trang_thai: string;
  thoi_gian: string;
  ma_goc: string;
  ky_hieu_goc: string;
  so_goc: string;
  ngay_goc: string;
  tong: number;
  thue: number;
}
interface SoDoiSoat {
  muc: { ma: string; ten: string; so_sach: number; chung_tu: number; lech: { ten: string; so_sach: string; chung_tu: string }[] }[];
  quy: { ten: string; thu: number; chi: number; ton: number }[];
  ca: { id: string; nguoi: string; ket_luc: string; tien_phai_co: number; tien_dem: number; lech: number; ly_do: string }[];
}

const tenThue = (m: string) => THUE_SUAT[m] ?? 'Chưa ghi thuế suất';
const ngay = (s: string | null) => s?.split('-').reverse().join('/') ?? '';

function BangTinh<T extends { khoa: string }>({ cot, dong, rong }: { cot: Cot<T>[]; dong: T[]; rong: string }) {
  if (!dong.length) return <div className="trong-rong">{rong}</div>;
  return (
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
          {dong.map((d) => (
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
  );
}

function GhiSo({ d, dong, xong }: { d: PhieuGhiSo; dong: () => void; xong: () => void }) {
  const [b, dat] = useState({ ky_hieu: d.ky_hieu ?? '', so: d.so ?? '', ngay: d.ngay_hd ?? ngayVN() });
  const l = useLenh();
  return (
    <Hop
      ten={`Số hóa đơn điện tử của ${d.ma}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.ky_hieu.trim() || !b.so.trim() || !b.ngay}
          onClick={() => l.chay(async () => (await sua(`/api/thue/hoa-don/${d.id}`, b), bao('Đã ghi số hóa đơn'), xong()))}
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
export function BaoCaoThue() {
  const co = useCo();
  const [ky, datKy] = useState<[string, string]>(() => KY.thang_nay?.[1]() ?? ['', '']);
  const du = !!(ky[0] && ky[1]);
  const t = useTai<{ dong: DongKe[]; con_nua: boolean; theo_thue_suat: (TienThue & { thue_suat: string })[]; tong: TienThue }>(
    du ? `/api/thue/bang-ke?${thamSo({ tu: ky[0], den: ky[1] })}` : null,
  );
  const { loi, dang, cu, lai } = t;
  const data = du ? t.data : undefined;
  const lop = `khoi cot ${cu ? 'so-cu' : ''}`;
  const rong = !du ? 'Chọn đủ ngày bắt đầu và ngày kết thúc' : data ? 'Chưa có hóa đơn nào trong kỳ này' : 'Đang tải';
  const dc = useTai<DongDieuChinh[]>('/api/thue/dieu-chinh');
  const [ghi, datGhi] = useState<PhieuGhiSo | null>(null);
  const nut = (r: PhieuGhiSo & { la_huy?: boolean | null; trang_thai?: string }) =>
    co('thue.sua') && !r.la_huy && r.trang_thai !== 'huy' ? (
      <button type="button" className="nut" onClick={() => datGhi(r)}>
        {r.so ? 'Sửa số' : 'Ghi số'}
      </button>
    ) : (
      ''
    );
  const cot: Cot<DongKe>[] = [
    { ten: 'Chứng từ', ve: (r) => <NoiPhieu id={r.id} ma={r.ma} />, csv: (r) => r.ma },
    { ten: 'Ngày', ve: (r) => gio(r.luc), csv: (r) => gio(r.luc) },
    { ten: 'Loại', ve: (r) => (r.la_huy ? 'Hủy hóa đơn' : r.loai === 'TH' ? 'Trả hàng' : 'Bán hàng') },
    { ten: 'Khách', ve: (r) => r.khach ?? 'Khách lẻ' },
    { ten: 'Mã số thuế', ve: (r) => r.ma_so_thue ?? '' },
    { ten: 'Thuế suất', ve: (r) => tenThue(r.thue_suat) },
    tien('Chưa thuế', 'chua_thue'),
    tien('Tiền thuế', 'thue'),
    tien('Tổng tiền', 'tong'),
    { ten: 'Hóa đơn điện tử', ve: (r) => (r.so ? `${r.ky_hieu} số ${r.so}` : ''), csv: (r) => (r.so ? `${r.ky_hieu} ${r.so}` : '') },
    { ten: 'Thao tác', ve: nut, csv: () => '' },
  ];
  const dong = data?.dong.map((d) => ({ ...d, khoa: `${d.id}${d.luc}${d.thue_suat}` })) ?? [];
  return (
    <>
      <section className={lop} aria-busy={dang}>
        <div className="loc-ngang">
          <ChonKy ky={ky} doi={datKy} macDinh={KY_THUE} />
          {co('du_lieu.xuat') && dong.length > 0 && (
            <button type="button" className="nut day" disabled={dang} onClick={() => void taiBang('bang-ke-thue-ban-ra', cot, dong)}>
              <Download size={16} />
              Xuất file
            </button>
          )}
        </div>
        {loi && <p className="loi">{loi}</p>}
        <BangTinh
          rong={rong}
          dong={[
            ...(data?.theo_thue_suat.map((d) => ({ ...d, khoa: d.thue_suat, ten: tenThue(d.thue_suat) })) ?? []),
            ...(data?.dong.length ? [{ ...data.tong, khoa: 'tong', ten: 'Tổng, bằng doanh thu trong báo cáo bán hàng' }] : []),
          ]}
          cot={[
            { ten: 'Thuế suất', ve: (r) => (r.khoa === 'tong' ? <b>{r.ten}</b> : r.ten) },
            tien('Chưa thuế', 'chua_thue'),
            tien('Tiền thuế', 'thue'),
            tien('Tổng tiền', 'tong'),
          ]}
        />
      </section>
      <section className={lop}>
        <h2>Từng hóa đơn</h2>
        {data?.con_nua && (
          <p className="loi" role="alert">
            Kỳ này nhiều hóa đơn quá, chỉ hiện và xuất được {soLe(dong.length)} dòng đầu. Bảng tổng ở trên vẫn tính đủ. Hãy chọn kỳ ngắn hơn để có đủ
            từng hóa đơn.
          </p>
        )}
        <BangTinh rong={rong} dong={dong} cot={cot} />
      </section>
      <section className="khoi cot">
        <h2>Phải lập hóa đơn điều chỉnh</h2>
        <p className="mo">Hóa đơn điện tử đã phát hành nhưng sau đó khách trả hàng hoặc hóa đơn bị hủy.</p>
        {(dc.data?.length ?? 0) >= 1000 && <p className="mo">Bảng này chỉ hiện 1.000 phiếu mới nhất.</p>}
        <BangTinh
          rong={dc.data ? 'Không có hóa đơn nào phải điều chỉnh' : 'Đang tải'}
          dong={dc.data?.map((d) => ({ ...d, khoa: d.id })) ?? []}
          cot={[
            { ten: 'Chứng từ', ve: (r) => <NoiPhieu id={r.id} ma={r.ma} /> },
            { ten: 'Ngày', ve: (r) => gio(r.thoi_gian) },
            { ten: 'Hóa đơn gốc', ve: (r) => `${r.ma_goc}, ${r.ky_hieu_goc} số ${r.so_goc} ngày ${ngay(r.ngay_goc)}` },
            tien('Tiền thuế', 'thue'),
            tien('Tổng tiền', 'tong'),
            {
              ten: 'Hóa đơn điều chỉnh',
              ve: (r) => (
                <>
                  {r.so ? `${r.ky_hieu} số ${r.so} ` : the(['Chưa lập', 'vang'])}
                  {r.so && r.trang_thai === 'huy' && the(['Phiếu trả đã hủy, phải lập lại', 'do'])}
                </>
              ),
            },
            { ten: 'Thao tác', ve: (r) => (r.loai === 'TH' ? nut(r) : '') },
          ]}
        />
      </section>
      {ghi && <GhiSo d={ghi} dong={() => datGhi(null)} xong={() => (datGhi(null), lai(), dc.lai())} />}
    </>
  );
}

export function DoiSoat() {
  const co = useCo();
  const [ky, datKy] = useState<[string, string]>(() => KY.thang_nay?.[1]() ?? ['', '']);
  const du = !!(ky[0] && ky[1]);
  const { data, loi, dang, cu } = useTai<SoDoiSoat>(du ? `/api/doi-soat?${thamSo({ tu: ky[0], den: ky[1] })}` : null);
  const cot: Cot<SoDoiSoat['muc'][number]>[] = [
    { ten: 'Đối chiếu', ve: (r) => r.ten },
    { ten: 'Trên sổ', so: true, ve: (r) => soLe(r.so_sach), csv: (r) => r.so_sach },
    { ten: 'Cộng từ chứng từ', so: true, ve: (r) => soLe(r.chung_tu), csv: (r) => r.chung_tu },
    {
      ten: 'Kết quả',
      ve: (r) => (r.lech.length ? the([`Lệch ${r.lech.length} chỗ`, 'do']) : the(['Khớp', 'xanh'])),
      csv: (r) => (r.lech.length ? `Lệch ${r.lech.length}` : 'Khớp'),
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
          .filter((m) => m.lech.length)
          .map((m) => (
            <div key={m.ma}>
              <b>{m.ten}</b>
              <ul>
                {m.lech.map((x) => (
                  <li key={x.ten}>
                    {x.ten}: sổ {soLe(x.so_sach)}, chứng từ {soLe(x.chung_tu)}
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
          dong={data?.quy.map((q) => ({ ...q, khoa: q.ten })) ?? []}
          cot={[{ ten: 'Quỹ', ve: (r) => r.ten }, tien('Tổng thu', 'thu'), tien('Tổng chi', 'chi'), tien('Còn lại', 'ton')]}
        />
      </section>
      <section className={`khoi cot ${cu ? 'so-cu' : ''}`}>
        <div className="loc-ngang">
          <h2>Ca đếm tiền bị lệch</h2>
          <ChonKy ky={ky} doi={datKy} macDinh={KY_THUE} />
        </div>
        <BangTinh
          rong={!du ? 'Chọn đủ ngày bắt đầu và ngày kết thúc' : data ? 'Không có ca nào lệch tiền' : 'Đang tính'}
          dong={(du && data?.ca.map((c) => ({ ...c, khoa: c.id }))) || []}
          cot={[
            { ten: 'Người giữ ca', ve: (r) => r.nguoi },
            { ten: 'Kết ca', ve: (r) => gio(r.ket_luc) },
            tien('Phải có', 'tien_phai_co'),
            tien('Đếm được', 'tien_dem'),
            tien('Lệch', 'lech'),
            { ten: 'Lý do', ve: (r) => r.ly_do },
          ]}
        />
      </section>
    </>
  );
}
