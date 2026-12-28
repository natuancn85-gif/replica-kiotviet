import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { KhachNoLau, NhomKhachMua } from '../../../shared/kieu.ts';
import { phanTramCua, trungBinh } from '../../../shared/tinh.ts';
import { gio, KY, LOAI_QUY, soLe, thamSo, useTai, vnd } from '../api.ts';
import { ChonKy, Cuon, LamMoiCtx, Tab, the, useCo } from '../ui.tsx';
import { CotDung, lapMoc } from './bao-cao/chung.tsx';
import { MoChiPhi, MoKhachMua, MoLuotLe, MoPhieuBan } from './bao-cao/nguon.tsx';
import { LinkNoi, NoiDoiTac, NoiHang, NoiLoaiQuy, NoiNguoi, NoiNhomHang } from './Noi.tsx';

interface SoKy {
  doanh_thu: number;
  gia_von: number;
  tien_tra: number;
  so_hoa_don: number;
}
/** Số bán của một ngày, giờ, thứ, nhóm... Tên của giờ và thứ là số. */
interface SoTheo<T = string> extends SoKy {
  ten: T;
}
interface SoKinhDoanh {
  nay: SoKy;
  truoc: SoKy;
  theo_ngay: SoTheo[];
  theo_thu: SoTheo<number>[];
  theo_gio: SoTheo<number>[];
  kenh: SoTheo[];
  /** `id` trống là hàng chưa có nhóm. */
  nhom: (SoTheo & { id: string | null })[];
  nhan_vien: SoTheo[];
  /** `khoa` viết như ô lọc loại thu chi của Sổ quỹ; trống là dòng gộp các khoản nhỏ. */
  chi_phi: { ten: string; khoa: string; so_tien: number }[];
}
/** `con_ngay` trống khi 30 ngày nay không bán. */
interface HangTon {
  id: string;
  ma: string;
  ten: string;
  don_vi: string;
  ton: string;
  gia_tri: number;
  con_ngay: number | null;
  nam_yen: number;
}
type HangConBan = HangTon & { con_ngay: number };
interface SoHangHoa {
  /** Đếm đủ, vì các danh sách dưới đây có hạn. Theo tên danh sách và theo loại hàng. */
  so: Record<string, number>;
  so_mat_hang: number;
  gia_tri: number;
  sap_het: HangConBan[];
  nam_yen: HangTon[];
  ton_nhieu: HangConBan[];
  phan_loai: { id: string; ma: string; ten: string; so_luong: number; doanh_thu: number; lai: number; loai: string }[];
}
type SoTien = { so: number; tien: number };
interface SoKhachHang {
  so: Record<string, number>;
  moi: SoTien;
  cu: SoTien;
  le: SoTien;
  quay_lai: number;
  tuoi: NhomKhachMua[];
  gioi_tinh: NhomKhachMua[];
  tinh_thanh: NhomKhachMua[];
  /** Trống khi người xem không có quyền xem nợ của khách. */
  no_lau: KhachNoLau[] | null;
  khach: { id: string; ma: string; ten: string; sdt: string; mua: number; lan: number; cuoi: string; loai: string }[];
  no: {
    tong: number;
    so: number;
    /** `den` trống là nợ lâu hơn `tu` ngày, không có mức trên. */
    tuoi: (SoTien & { ten: string; tu: number; den: number | null })[];
    khach: { id: string; ma: string; ten: string; no: number; tuoi: number }[];
  };
}

const TRANG: [string, string][] = [
  ['kinh-doanh', 'Kinh doanh'],
  ['hang-hoa', 'Hàng hóa'],
  ['khach-hang', 'Khách hàng'],
];
const THU = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

export function PhanTich() {
  const ten = useParams().ten!;
  const di = useNavigate();
  const [ky, datKy] = useState<[string, string]>(() => KY.thang_nay![1]());
  const url = ky[0] && ky[1] ? `/api/phan-tich/${ten}?${thamSo({ tu: ky[0], den: ky[1] })}` : null;
  const { data: d, loi, url: cua, lai } = useTai<SoKinhDoanh | SoHangHoa | SoKhachHang>(TRANG.some(([k]) => k === ten) ? url : null);
  const moi = d && cua === url ? d : null;
  return (
    <main className="trang">
      <h1>Phân tích</h1>
      <div>
        <Tab ds={TRANG} dang={ten} doi={(k) => di(`/phan-tich/${k}`)} />
        <div className="luoi2">
          <ChonKy ky={ky} doi={datKy} macDinh={['bay_ngay', 'thang_nay', 'thang_truoc', 'nam_nay'].filter((k) => k in KY)} />
        </div>
      </div>
      {!TRANG.some(([k]) => k === ten) ? (
        <p className="loi">Không có trang này.</p>
      ) : loi ? (
        <p className="loi">{loi}</p>
      ) : !url ? (
        <p className="mo">Chọn đủ ngày bắt đầu và ngày kết thúc.</p>
      ) : !moi ? (
        <p className="mo">Đang tính</p>
      ) : 'theo_ngay' in moi ? (
        <LamMoiCtx.Provider value={lai}>
          <KinhDoanh d={moi} ky={ky} />
        </LamMoiCtx.Provider>
      ) : 'phan_loai' in moi ? (
        <HangHoa d={moi} />
      ) : (
        <Khach d={moi} ky={ky} />
      )}
    </main>
  );
}

/** `mo` nhận chữ của con số, trả về chỗ bấm để xem số đó từ đâu ra. */
interface OThe {
  ten: string;
  so: number;
  cu?: number;
  dv?: string;
  phu?: string;
  mo?: (chu: string) => ReactNode;
}
const The = ({ ten, so, cu, dv = 'đ', phu, mo }: OThe) => {
  const pt = cu ? Math.round(((so - cu) / Math.abs(cu)) * 100) : null;
  return (
    <div className="khoi">
      <span className="mo">{ten}</span>
      <b>{so && mo ? mo(`${vnd(so)} ${dv}`.trim()) : `${vnd(so)} ${dv}`}</b>
      {cu !== undefined &&
        (pt === null ? (
          <span className="mo nho">Kỳ trước chưa có</span>
        ) : (
          <span className={`nho ${pt < 0 ? 'am' : 'duong'}`}>
            {pt < 0 ? 'Giảm' : 'Tăng'} {Math.abs(pt)}% so với kỳ trước
          </span>
        ))}
      {phu && <span className="mo nho">{phu}</span>}
    </div>
  );
};
/** Thanh ngang kèm số: đọc được cả khi không phân biệt màu. */
interface DongThanh {
  /** Khóa của dòng khi hai dòng có thể trùng tên. */
  id?: string;
  ten: string;
  gt: number;
  phu?: string;
  /** Tên, con số ở dạng bấm được. Không có thì hiện chữ. */
  noi?: ReactNode;
  so?: ReactNode;
}
function Thanh({ ten, ds }: { ten: string; ds: DongThanh[] }) {
  const max = Math.max(...ds.map((x) => Math.abs(x.gt)), 1);
  const tong = ds.reduce((a, x) => a + x.gt, 0);
  return (
    <section className="khoi">
      <h2>{ten}</h2>
      {!ds.length && <p className="mo">Chưa có số liệu trong kỳ</p>}
      <div className="cot" style={{ gap: 10 }}>
        {ds.map((x) => (
          <div key={x.id ?? x.ten}>
            <div style={{ display: 'flex', gap: 12 }}>
              <span>
                {x.noi ?? x.ten}
                {x.phu && <span className="mo nho"> · {x.phu}</span>}
              </span>
              <b className="day" style={{ whiteSpace: 'nowrap' }}>
                {x.so ?? vnd(x.gt)}
                {tong > 0 && <span className="mo nho"> {phanTramCua(x.gt, tong)}%</span>}
              </b>
            </div>
            <div aria-hidden style={{ height: 8, borderRadius: 4, background: 'var(--surface-2)' }}>
              <div
                style={{
                  height: 8,
                  borderRadius: 4,
                  width: x.gt ? `${Math.max(1, (Math.abs(x.gt) / max) * 100)}%` : 0,
                  background: x.gt < 0 ? 'var(--danger)' : 'var(--accent)',
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
type CotBang<T> = [string, (r: T) => React.ReactNode, boolean?];
const Bang = <T extends { id: string }>({
  ten,
  neo,
  mo,
  cot,
  ds,
  tong = 0,
  rong,
}: {
  ten: string;
  /** Tên để con số ở đầu trang nhảy xuống bảng này. */
  neo?: string;
  mo?: string;
  cot: CotBang<T>[];
  ds: T[];
  /** Số dòng thật, khi danh sách bị cắt bớt. */
  tong?: number;
  rong: string;
}) => (
  <section className="khoi" id={neo}>
    <h2>{ten}</h2>
    {mo && <p className="mo">{mo}</p>}
    {tong > ds.length && (
      <p className="mo">
        Đang hiện {vnd(ds.length)} trong {vnd(tong)}
      </p>
    )}
    {!ds.length ? (
      <p className="mo">{rong}</p>
    ) : (
      <Cuon style={{ maxHeight: 420, overflow: 'auto' }} ten={ten}>
        <table className={cot.length > 3 ? 'the-dt du-ten' : ''}>
          <thead>
            <tr>
              {cot.map(([t, , s]) => (
                <th key={t} className={s ? 'so' : ''}>
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ds.map((r) => (
              <tr key={r.id}>
                {cot.map(([t, ve, s], i) => (
                  <td key={t} className={`${s ? 'so' : ''} ${i ? '' : 'ca-dong'}`} data-ten={t}>
                    {ve(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
    )}
  </section>
);

/** Máy chủ ghi chữ này cho hóa đơn chưa chọn kênh bán. */
const CHUA_KENH = 'Chưa ghi kênh';
/** Bấm tên thì sang sổ quỹ xem mọi phiếu ghi loại đó; bấm số tiền thì thấy đúng các phiếu cộng thành số đó. Phiếu chưa ghi loại chia theo nội dung nên chỉ bấm được tên. */
const chiPhi = (x: SoKinhDoanh['chi_phi'][number], loc: { tu: string; den: string }): DongThanh => {
  const ten = LOAI_QUY[x.ten] ?? x.ten;
  return {
    id: `${x.khoa}${x.ten}`,
    ten,
    gt: x.so_tien,
    noi: x.khoa && <NoiLoaiQuy loai={x.khoa} ten={ten} ky={loc} />,
    so: x.khoa && x.khoa !== 'khac' && <MoChiPhi loai={x.khoa} ten={ten} chu={vnd(x.so_tien)} co loc={loc} />,
  };
};
function KinhDoanh({ d, ky }: { d: SoKinhDoanh; ky: [string, string] }) {
  const lai = (x: SoKy) => x.doanh_thu - x.gia_von;
  const tb = (x: SoKy) => trungBinh(x.doanh_thu + x.tien_tra, x.so_hoa_don);
  const thanh = <T extends SoTheo>(ds: T[], noi: (x: T) => ReactNode) =>
    ds.map((x) => ({ ten: x.ten, gt: x.doanh_thu, phu: `lãi gộp ${vnd(lai(x))}`, noi: noi(x) }));
  const loc = { tu: ky[0], den: ky[1] };
  const phieu = (loai: 'HD' | 'TH') => (chu: string) => <MoPhieuBan loai={loai} chu={chu} co loc={loc} />;
  const banHang = (chu: string) => <LinkNoi toi={`/bao-cao/ban-hang?${thamSo(loc)}`}>{chu}</LinkNoi>;
  const gioB = d.theo_gio;
  const cao = [...gioB].sort((a, b) => b.doanh_thu - a.doanh_thu)[0];
  const thu = [...d.theo_thu].sort((a, b) => b.doanh_thu - a.doanh_thu)[0];
  const chi = d.chi_phi.reduce((a, x) => a + x.so_tien, 0);
  return (
    <>
      <div className="the-so">
        <The ten="Doanh thu" so={d.nay.doanh_thu} cu={d.truoc.doanh_thu} mo={banHang} />
        <The ten="Lãi gộp" so={lai(d.nay)} cu={lai(d.truoc)} mo={banHang} />
        <The ten="Số hóa đơn" so={d.nay.so_hoa_don} cu={d.truoc.so_hoa_don} dv="" mo={phieu('HD')} />
        <The ten="Trung bình một hóa đơn" so={tb(d.nay)} cu={tb(d.truoc)} />
        <The ten="Tiền hàng trả lại" so={d.nay.tien_tra} cu={d.truoc.tien_tra} mo={phieu('TH')} />
      </div>
      {cao && thu && (
        <p className="khoi" style={{ margin: 0 }}>
          Giờ bán chạy nhất là{' '}
          <b>
            {cao.ten} giờ đến {cao.ten + 1} giờ
          </b>
          , ngày bán chạy nhất là <b>{THU[thu.ten]!.toLowerCase()}</b>.
          {d.nay.doanh_thu > 0 && (
            <>
              {' '}
              Cứ 100 đồng bán được thì lãi gộp <b>{phanTramCua(lai(d.nay), d.nay.doanh_thu)} đồng</b>.
            </>
          )}
        </p>
      )}
      {ky[0] !== ky[1] && (
        <section className="khoi">
          <h2>Doanh thu theo ngày</h2>
          <CotDung
            ds={lapMoc(
              d.theo_ngay.map((x) => ({ moc: x.ten, doanh_thu: x.doanh_thu })),
              ky[0],
              ky[1],
            )}
          />
        </section>
      )}
      <div className="luoi2">
        <section className="khoi">
          <h2>Theo giờ trong ngày</h2>
          <CotDung
            ds={
              gioB.length
                ? Array.from({ length: gioB.at(-1)!.ten - gioB[0]!.ten + 1 }, (_, i) => gioB[0]!.ten + i).map((h) => ({
                    nhan: `${h}h`,
                    gt: gioB.find((x) => x.ten === h)?.doanh_thu ?? 0,
                  }))
                : []
            }
          />
        </section>
        <section className="khoi">
          <h2>Theo thứ trong tuần</h2>
          <CotDung
            ds={
              d.theo_thu.length
                ? [1, 2, 3, 4, 5, 6, 0].map((t) => ({ nhan: t ? `T${t + 1}` : 'CN', gt: d.theo_thu.find((x) => x.ten === t)?.doanh_thu ?? 0 }))
                : []
            }
          />
        </section>
      </div>
      <div className="luoi2">
        <Thanh ten="Nhóm hàng" ds={thanh(d.nhom, (x) => <NoiNhomHang id={x.id} ten={x.ten} />)} />
        <Thanh
          ten="Kênh bán"
          ds={thanh(d.kenh, (x) => (
            <MoPhieuBan
              loai="HD"
              them={`kênh ${x.ten}`}
              chu={x.ten}
              co={x.so_hoa_don > 0}
              loc={{ ...loc, kenh: x.ten === CHUA_KENH ? ':trong' : x.ten }}
            />
          ))}
        />
        <Thanh ten="Nhân viên bán" ds={thanh(d.nhan_vien, (x) => <NoiNguoi ten={x.ten} />)} />
        <Thanh ten={`Chi phí, tổng ${vnd(chi)} đ`} ds={d.chi_phi.map((x) => chiPhi(x, loc))} />
      </div>
    </>
  );
}

const LOAI_HANG: Record<string, [string, string, string]> = {
  ngoi_sao: ['Bán nhiều, lãi nhiều', 'xanh', 'Luôn giữ đủ hàng'],
  ban_chay: ['Bán nhiều, lãi ít', 'vang', 'Xem lại giá bán hoặc giá nhập'],
  tiem_nang: ['Bán ít, lãi nhiều', '', 'Nên giới thiệu thêm cho khách'],
  can_xem: ['Bán ít, lãi ít', 'do', 'Cân nhắc nhập ít lại'],
};
function HangHoa({ d }: { d: SoHangHoa }) {
  const xemHang = useCo()('hang.xem');
  /** Danh sách hàng lọc sẵn, có đúng số mặt hàng vừa bấm. */
  const hangHoa = (loc: string) => (chu: string) => (xemHang ? <LinkNoi toi={`/hang-hoa?${loc}`}>{chu}</LinkNoi> : chu);
  const [loai, dat] = useState('');
  const dem = (k: string) => d.phan_loai.filter((x) => x.loai === k);
  const hang: CotBang<{ ten: string; ma: string }> = [
    'Hàng',
    (r) => (
      <>
        <b>
          <NoiHang ma={r.ma} ten={r.ten} />
        </b>
        <div className="mo nho">{r.ma}</div>
      </>
    ),
  ];
  const ton: CotBang<HangTon> = ['Tồn', (r) => `${soLe(r.ton)} ${r.don_vi}`, true];
  return (
    <>
      <div className="the-so">
        <The ten="Mặt hàng còn tồn" so={d.so_mat_hang} dv="" mo={hangHoa('ton=con&loai=hang')} />
        <The ten="Tiền nằm trong kho" so={d.gia_tri} mo={hangHoa('ton=con&loai=hang')} />
        <The ten="Sắp hết trong 30 ngày" so={d.so.sap_het!} dv="mặt hàng" mo={hangHoa('du_kien=30')} />
        <The ten="Không bán được từ 30 ngày" so={d.so.nam_yen!} dv="mặt hàng" mo={(chu) => <a href="#hang-nam-yen">{chu}</a>} />
      </div>
      <div className="luoi2">
        <Bang
          ten="Sắp hết hàng"
          mo="Tính theo tốc độ bán 30 ngày gần nhất."
          rong="Không có hàng nào sắp hết"
          ds={d.sap_het}
          tong={d.so.sap_het}
          cot={[hang, ton, ['Còn bán được', (r) => <span className={r.con_ngay <= 7 ? 'am dam' : ''}>{r.con_ngay} ngày</span>, true]]}
        />
        <Bang
          ten="Hàng nằm yên"
          neo="hang-nam-yen"
          mo="Còn trong kho nhưng 30 ngày nay không bán được."
          rong="Không có hàng nằm yên"
          ds={d.nam_yen}
          tong={d.so.nam_yen}
          cot={[hang, ton, ['Tiền đang nằm', (r) => vnd(r.gia_tri), true], ['Số ngày', (r) => r.nam_yen, true]]}
        />
        <Bang
          ten="Tồn nhiều quá"
          mo="Đủ bán hơn 90 ngày."
          rong="Không có hàng tồn quá nhiều"
          ds={d.ton_nhieu}
          tong={d.so.ton_nhieu}
          cot={[hang, ton, ['Đủ bán', (r) => `${vnd(r.con_ngay)} ngày`, true]]}
        />
      </div>
      <section className="khoi">
        <h2>Xếp loại hàng đã bán trong kỳ</h2>
        <p className="mo">So với mức giữa của cửa hàng về số lượng bán và lãi gộp. Bấm một loại để xem.</p>
        <div className="the-so">
          {Object.entries(LOAI_HANG).map(([k, [t, , v]]) => (
            <button
              type="button"
              key={k}
              className={`nut ${loai === k ? 'chon' : ''}`}
              aria-pressed={loai === k}
              style={{ display: 'block', whiteSpace: 'normal', textAlign: 'left', padding: 12 }}
              onClick={() => dat(loai === k ? '' : k)}
            >
              <b>{t}</b>
              <br />
              {vnd(d.so[k] ?? 0)} mặt hàng
              <br />
              <span className="nho mo">{v}</span>
            </button>
          ))}
        </div>
      </section>
      <Bang
        ten={loai ? LOAI_HANG[loai]![0] : 'Tất cả hàng đã bán'}
        rong="Chưa bán hàng nào trong kỳ"
        ds={loai ? dem(loai) : d.phan_loai}
        tong={d.so[loai || 'phan_loai']}
        cot={[
          hang,
          ['Loại', (r) => the([LOAI_HANG[r.loai]![0], LOAI_HANG[r.loai]![1]])],
          ['Số lượng', (r) => soLe(r.so_luong), true],
          ['Doanh thu', (r) => vnd(r.doanh_thu), true],
          ['Lãi gộp', (r) => vnd(r.lai), true],
        ]}
      />
    </>
  );
}

const LOAI_KHACH: Record<string, [string, string, string]> = {
  trung_thanh: ['Khách ruột', 'xanh', 'Mua từ 5 lần, thuộc nhóm mua nhiều nhất'],
  than_thiet: ['Khách quen', 'xanh', 'Mua từ 2 lần'],
  tiem_nang: ['Mới mua 1 lần', '', 'Nên hỏi thăm để khách quay lại'],
  can_goi: ['Lâu chưa quay lại', 'vang', 'Trên 45 ngày chưa mua, nên gọi'],
  sap_mat: ['Sắp mất', 'do', 'Trên 90 ngày chưa mua'],
};
function Khach({ d, ky }: { d: SoKhachHang; ky: [string, string] }) {
  const loc = { tu: ky[0], den: ky[1] };
  const khach = (nhom: 'moi' | 'cu' | 'quay_lai') => (chu: string) => <MoKhachMua nhom={nhom} chu={chu} co loc={loc} />;
  const chia = (nhom: 'tuoi' | 'gioi_tinh' | 'tinh_thanh') =>
    d[nhom].map((x) => ({
      ten: x.ten,
      gt: x.tien,
      phu: `${vnd(x.so)} khách`,
      so: <MoKhachMua nhom={nhom} dong={x.ten} chu={vnd(x.tien)} co={x.so > 0} loc={loc} />,
    }));
  const xemNo = useCo()('khach.no');
  /** Danh sách khách nợ lọc sẵn theo số ngày nợ; hai nơi tính tuổi nợ theo cùng một cách nên cùng số khách. */
  const noiNo = (x: SoKhachHang['no']['tuoi'][number]) =>
    xemNo ? <LinkNoi toi={`/doi-tac/khach?${thamSo({ no: 'co', ngay_no_tu: x.tu || '', ngay_no_den: x.den })}`}>{x.ten}</LinkNoi> : x.ten;
  const [loai, dat] = useState('');
  const cua = (k: string) => d.khach.filter((x) => x.loai === k);
  return (
    <>
      <div className="the-so">
        <The ten="Khách mới" so={d.moi.so} dv="" phu={`mua ${vnd(d.moi.tien)} đ`} mo={khach('moi')} />
        <The ten="Khách cũ" so={d.cu.so} dv="" phu={`mua ${vnd(d.cu.tien)} đ`} mo={khach('cu')} />
        <The ten="Lượt khách lẻ" so={d.le.so} dv="" phu={`mua ${vnd(d.le.tien)} đ`} mo={(chu) => <MoLuotLe chu={chu} co loc={loc} />} />
        <The ten="Khách mua lại lần nữa" so={d.quay_lai} dv="%" mo={khach('quay_lai')} />
      </div>
      <section className="khoi">
        <h2>Nhóm khách theo cách mua</h2>
        <p className="mo">Chỉ tính các lần mua trong kỳ đang chọn. Chọn kỳ dài, như cả năm, để thấy khách lâu chưa quay lại.</p>
        <div className="the-so">
          {Object.entries(LOAI_KHACH).map(([k, [t, , v]]) => (
            <button
              type="button"
              key={k}
              className={`nut ${loai === k ? 'chon' : ''}`}
              aria-pressed={loai === k}
              style={{ display: 'block', whiteSpace: 'normal', textAlign: 'left', padding: 12 }}
              onClick={() => dat(loai === k ? '' : k)}
            >
              <b>{t}</b>
              <br />
              {vnd(d.so[k] ?? 0)} khách
              <br />
              <span className="nho mo">{v}</span>
            </button>
          ))}
        </div>
      </section>
      <Bang
        ten={loai ? LOAI_KHACH[loai]![0] : 'Tất cả khách đã mua'}
        rong="Chưa có khách nào"
        ds={loai ? cua(loai) : d.khach}
        tong={d.so[loai || 'khach']}
        cot={[
          [
            'Khách',
            (r) => (
              <>
                <b>
                  <NoiDoiTac loai="khach" ma={r.ma} ten={r.ten} />
                </b>
                <div className="mo nho">{r.sdt || r.ma}</div>
              </>
            ),
          ],
          ['Nhóm', (r) => the([LOAI_KHACH[r.loai]![0], LOAI_KHACH[r.loai]![1]])],
          ['Số lần mua', (r) => r.lan, true],
          ['Đã mua', (r) => vnd(r.mua), true],
          ['Mua gần nhất', (r) => gio(r.cuoi)],
        ]}
      />
      <h2>Khách đã mua trong kỳ là ai</h2>
      <p className="mo">Không tính khách lẻ. Khách chưa ghi ngày sinh, giới tính hoặc địa chỉ thì nằm ở dòng Chưa rõ. Phần trăm là phần tiền mua.</p>
      <div className="luoi2">
        <Thanh ten="Khách theo độ tuổi" ds={chia('tuoi')} />
        <Thanh ten="Khách theo giới tính" ds={chia('gioi_tinh')} />
        <Thanh ten="Khách theo tỉnh thành" ds={chia('tinh_thanh')} />
      </div>
      <div className="luoi2">
        <Thanh
          ten={`Tuổi nợ, tổng ${vnd(d.no.tong)} đ của ${d.no.so} khách`}
          ds={d.no.tuoi.filter((x) => x.so).map((x) => ({ ten: x.ten, gt: x.tien, phu: `${x.so} khách`, noi: noiNo(x) }))}
        />
        <Bang
          ten="Khách nợ nhiều"
          rong="Không khách nào đang nợ"
          ds={d.no.khach}
          tong={d.no.so}
          cot={[
            ['Khách', (r) => <NoiDoiTac key={r.id} loai="khach" ma={r.ma} ten={r.ten} />],
            ['Đang nợ', (r) => vnd(r.no), true],
            ['Nợ lâu nhất', (r) => `${r.tuoi} ngày`, true],
          ]}
        />
      </div>
      {d.no_lau && (
        <Bang
          ten="Khách nợ lâu nhất"
          mo="Mười khách có khoản nợ cũ nhất tính tới hôm nay, coi khách trả khoản cũ trước."
          rong="Không khách nào đang nợ"
          ds={d.no_lau}
          cot={[
            ['Khách', (r) => <NoiDoiTac key={r.ma} loai="khach" ma={r.ma} ten={r.ten} />],
            ['Mã', (r) => r.ma],
            ['Đang nợ', (r) => vnd(r.no), true],
            ['Số ngày nợ', (r) => `${r.so_ngay_no} ngày`, true],
            ['Mua, trả hàng gần nhất', (r) => gio(r.gd_cuoi)],
          ]}
        />
      )}
    </>
  );
}
