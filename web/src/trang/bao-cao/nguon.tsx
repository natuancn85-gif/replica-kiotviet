// Bấm một con số của báo cáo thì mở hộp có đúng những phiếu đã cộng thành số đó: cùng kỳ, cùng ô lọc, và máy chủ tính theo cùng một luật.
import type { ReactNode } from 'react';
import type { DongKhoKy, DongNoKy, DongTong, KhachDaMua, LOAI_NHAP, LOAI_XUAT, PhieuBaoCao, PhieuNguon } from '../../../../shared/kieu.ts';
import { gio, LOAI_KHO, LOAI_NO, soLe, vnd } from '../../api.ts';
import { Bang, type Cot, useCo } from '../../ui.tsx';
import { CauCoMa } from '../CauCoMa.tsx';
import { NoiPhieu } from '../ChiTietPhieu.tsx';
import { NoiDongNo } from '../DsNoi.tsx';
import { NoiDoiTac, NoiNguoi, NoiNguoiQuy, NutHop } from '../Noi.tsx';
import { cotMaHang, cotTenHang, tien as cotTien, luong, TheSo } from './chung.tsx';
import { CauPhanXem, cotPhieu, phanDangXem, tinhTrang, tongPhieu } from './phieu-ban.tsx';
import { BangThuChi } from './ThuChi.tsx';

type Loc = Record<string, unknown>;
interface SoBam {
  chu: ReactNode;
  /** Số bằng 0 thì không có phiếu nào để xem, chỉ hiện chữ. */
  co: boolean;
  /** Tên hộp, thêm sau tên là khoảng ngày của `loc`. */
  ten: string;
  loc: Loc;
}
const ngay = (n: unknown) => String(n).split('-').reverse().join('/');
const tuaKy = (ten: string, l: Loc) => `${ten}, ${l.tu === l.den ? `ngày ${ngay(l.den)}` : `${ngay(l.tu)} đến ${ngay(l.den)}`}`;
const Mo = ({ chu, co, ten, loc, children }: SoBam & { children: ReactNode }) =>
  co ? (
    <NutHop chu={chu} ten={tuaKy(ten, loc)}>
      {() => children}
    </NutHop>
  ) : (
    chu
  );

const TEN_BAN = { HD: 'Hóa đơn', TH: 'Phiếu trả hàng', DH: 'Đơn đặt hàng' };
const BangPhieuBan = ({ loai, loc }: { loai: keyof typeof TEN_BAN; loc: Loc }) => (
  <>
    <CauPhanXem phan={phanDangXem(loc)} />
    <Bang<PhieuBaoCao>
      url="/api/bao-cao/phieu-ban"
      tenCot={`nguon-${loai}`}
      loc={{ ...loc, loai, co_tinh: 1 }}
      cot={cotPhieu(loai, false, phanDangXem(loc))}
      file={`nguon-${loai.toLowerCase()}`}
      rong="Không có phiếu nào"
    />
  </>
);
/** Hóa đơn, phiếu trả, đơn đặt. `loc` nhận mọi ô lọc của báo cáo bán hàng, cùng `hang`, `nhom_dung`, `khach` của dòng vừa bấm. */
export const MoPhieuBan = ({ loai, them = '', ...o }: Omit<SoBam, 'ten'> & { loai: keyof typeof TEN_BAN; them?: string }) => (
  <Mo {...o} ten={[TEN_BAN[loai], them].filter(Boolean).join(' ')}>
    <BangPhieuBan loai={loai} loc={o.loc} />
  </Mo>
);
/** Lượt mua của khách lẻ ở trang Phân tích. Trang đó chỉ kể phiếu tới nay còn hiệu lực, và tiền mua đã trừ hàng trả lại. */
export function MoLuotLe(o: Omit<SoBam, 'ten'>) {
  const loc = { ...o.loc, khach: 'le', con_hieu_luc: 1 };
  return (
    <Mo {...o} ten="Lượt mua của khách lẻ">
      <h3>Hóa đơn</h3>
      <BangPhieuBan loai="HD" loc={loc} />
      <h3>Phiếu trả hàng, đã trừ vào tiền mua</h3>
      <BangPhieuBan loai="TH" loc={loc} />
    </Mo>
  );
}

const NHOM_KHACH = {
  moi: 'Khách mới',
  cu: 'Khách cũ',
  quay_lai: 'Khách mua từ hai lần',
  tuoi: 'Khách theo độ tuổi',
  gioi_tinh: 'Khách theo giới tính',
  tinh_thanh: 'Khách theo tỉnh thành',
};
/** Khách đứng sau một con số của trang Phân tích. `dong` là dòng vừa bấm khi chia theo tuổi, giới tính, tỉnh thành: mở ra là biết thông tin riêng của từng người nên cần quyền. */
export function MoKhachMua({ nhom, dong, ...o }: Omit<SoBam, 'ten'> & { nhom: keyof typeof NHOM_KHACH; dong?: string }) {
  const xem = useCo()('khach.sua', 'du_lieu.xuat');
  return (
    <Mo {...o} co={o.co && (xem || !dong)} ten={dong ? `${NHOM_KHACH[nhom]} (${dong})` : NHOM_KHACH[nhom]}>
      <Bang<KhachDaMua>
        url="/api/phan-tich/khach-da-mua"
        tenCot="nguon-khach-mua"
        loc={{ ...o.loc, nhom, ten: dong }}
        file="khach-da-mua"
        rong="Không có khách nào"
        cot={[
          {
            ten: 'Khách',
            sap: 'ten',
            ve: (r) => <NoiDoiTac loai="khach" ma={r.ma} ten={r.ten} />,
            csv: (r) => r.ten,
            tong: (t) => `Tổng ${vnd(t.so)} khách`,
          },
          { ten: 'Mã', ve: (r) => r.ma },
          { ten: 'Số lần mua', so: true, sap: 'lan', ve: (r) => vnd(r.lan), csv: (r) => r.lan, tong: (t) => vnd(t.lan) },
          { ten: 'Đã mua', so: true, sap: 'mua', ve: (r) => vnd(r.mua), csv: (r) => r.mua, tong: (t) => vnd(t.mua) },
          { ten: 'Mua gần nhất', sap: 'cuoi', ve: (r) => gio(r.cuoi) },
        ]}
      />
    </Mo>
  );
}

type LoaiNguon = 'PN' | 'TN' | 'DV' | 'XH' | 'XN' | 'KK' | 'chenh';
/** Tên hộp và tên cột tiền. Bốn loại sau tính theo thẻ kho nên có số lượng, và tiền là giá vốn. */
const NGUON: Record<LoaiNguon, [ten: string, tien: string, kho?: true]> = {
  PN: ['Phiếu nhập hàng', 'Tổng tiền'],
  TN: ['Phiếu trả hàng nhập', 'Tổng tiền'],
  DV: ['Phiếu mua dịch vụ', 'Tổng tiền'],
  XH: ['Phiếu xuất hủy', 'Giá vốn hàng hủy', true],
  XN: ['Phiếu xuất dùng nội bộ', 'Giá vốn hàng dùng', true],
  KK: ['Phiếu kiểm kho làm đổi giá trị kho', 'Giá trị hàng thiếu', true],
  chenh: ['Phiếu làm chênh giá vốn vì đã bán lúc kho âm', 'Giá vốn tăng thêm', true],
};
function BangNguon({ loai, loc }: { loai: LoaiNguon; loc: Loc }) {
  const von = useCo()('gia_von.xem');
  const [, tien, kho] = NGUON[loai];
  // Loại tính theo thẻ kho thì mọi số đã là của riêng hàng đang xem.
  const phan = kho ? '' : phanDangXem(loc);
  const cot: Cot<PhieuNguon>[] = [
    {
      ten: 'Mã phiếu',
      sap: 'ma',
      ve: (r) => (
        <>
          <NoiPhieu id={r.id} ma={r.ma} loai={r.loai} /> {tinhTrang(r) && <span className="the do">{tinhTrang(r)}</span>}
        </>
      ),
      csv: (r) => r.ma,
      tong: tongPhieu,
    },
    { ten: 'Thời gian', sap: 'thoi_gian', ve: (r) => gio(r.thoi_gian) },
    ...(kho
      ? []
      : [
          {
            ten: loai === 'DV' ? 'Người nhận' : 'Nhà cung cấp',
            ve: (r: PhieuNguon) => r.doi_tac && <NoiNguoiQuy loai={r.doi_tac_loai ?? ''} ma={r.doi_tac_ma} nop={r.nguoi_nop_id} ten={r.doi_tac} />,
            csv: (r: PhieuNguon) => r.doi_tac,
          },
        ]),
    { ten: 'Người lập', ve: (r) => <NoiNguoi ten={r.nguoi_tao} />, csv: (r) => r.nguoi_tao },
    { ten: 'Ghi chú', ve: (r) => <CauCoMa cau={r.ghi_chu} />, csv: (r) => r.ghi_chu },
    ...(kho && loai !== 'chenh' ? [luong(loai === 'KK' ? 'Số lượng thiếu' : 'Số lượng', 'so_luong')] : []),
    ...(phan
      ? [
          { ...luong(`Số lượng ${phan}`, 'so_luong'), sap: 'so_luong' },
          { ...cotTien(`Tiền ${phan}`, 'tien_rieng'), sap: 'tien_rieng' },
        ]
      : []),
    ...(kho && !von ? [] : [{ ...cotTien(phan ? `${tien} cả phiếu` : tien, 'so_tien'), sap: 'so_tien' }]),
  ];
  return (
    <>
      <CauPhanXem phan={phan} />
      {loai === 'KK' && (
        <p className="mo" style={{ margin: 0 }}>
          Số âm là đếm ra thừa.
        </p>
      )}
      <Bang<PhieuNguon>
        url="/api/bao-cao/phieu-ky"
        tenCot={`nguon-${loai}`}
        loc={{ ...loc, loai }}
        cot={cot}
        file={`nguon-${loai.toLowerCase()}`}
        rong="Không có phiếu nào"
      />
    </>
  );
}
/** Phiếu nhập, trả nhập, mua dịch vụ, xuất hủy, xuất dùng, kiểm kho. */
export const MoPhieuKy = ({ loai, them = '', ...o }: Omit<SoBam, 'ten'> & { loai: LoaiNguon; them?: string }) => (
  <Mo {...o} ten={[NGUON[loai][0], them].filter(Boolean).join(' ')}>
    <BangNguon loai={loai} loc={o.loc} />
  </Mo>
);

/** Dòng sổ nợ. `dau` đổi dấu cho hợp với con số vừa bấm: chiết khấu làm giảm nợ nên trong sổ là số âm. `mot`: chỉ của một người, thêm cột còn nợ. */
function BangNo({ loc, dau, mot }: { loc: Loc; dau: 1 | -1; mot?: boolean }) {
  return (
    <Bang<DongNoKy>
      url="/api/bao-cao/no-ky"
      tenCot="nguon-no"
      loc={loc}
      file="nguon-so-no"
      rong="Không có dòng nào"
      cot={[
        { ten: 'Phiếu', ve: (r) => <NoiDongNo d={r} />, csv: (r) => r.ma },
        { ten: 'Thời gian', sap: 'thoi_gian', ve: (r) => gio(r.thoi_gian) },
        { ten: 'Việc', ve: (r) => LOAI_NO[r.loai] },
        { ten: 'Của ai', an: mot, ve: (r) => <NoiDoiTac loai={r.doi_tuong} ma={r.doi_tac_ma} ten={r.doi_tac} />, csv: (r) => r.doi_tac },
        { ten: 'Ghi chú', ve: (r) => <CauCoMa cau={r.ghi_chu} />, csv: (r) => r.ghi_chu },
        {
          ten: 'Số tiền',
          so: true,
          sap: 'so_tien',
          ve: (r) => vnd(dau * r.so_tien),
          csv: (r) => dau * r.so_tien,
          tong: (t) => vnd(dau * Number(t.so_tien)),
        },
        ...(mot ? [{ ten: 'Còn nợ sau đó', so: true, ve: (r: DongNoKy) => vnd(r.du_cuoi), csv: (r: DongNoKy) => r.du_cuoi }] : []),
      ]}
    />
  );
}
const PHIA_NO = { tang: 'Nợ tăng', giam: 'Nợ giảm', '': 'Mọi lần nợ thay đổi' };
/** Nợ tăng, nợ giảm trong kỳ ở báo cáo Công nợ. Có `cua` là của riêng người đó, không thì của mọi người đang lọc. */
export function MoNo({ phia, cua, tren, ...o }: Omit<SoBam, 'ten'> & { phia: keyof typeof PHIA_NO; cua?: string; tren?: [string, ReactNode][] }) {
  // Sổ nợ nhà cung cấp có tiền của từng phiếu nhập, nên cần quyền như lúc xem phiếu nhập.
  const xem = useCo()('gia_von.xem', 'nhap.tao') || o.loc.doi_tuong !== 'ncc';
  return (
    <Mo {...o} co={o.co && xem} ten={cua ? `${PHIA_NO[phia]} của ${cua}` : PHIA_NO[phia]}>
      {tren && <TheSo ds={tren} />}
      <BangNo dau={phia === 'giam' ? -1 : 1} mot={!!cua} loc={{ ...o.loc, phia }} />
    </Mo>
  );
}

type OKho = 'vao' | 'ra' | (typeof LOAI_NHAP | typeof LOAI_XUAT)[number];
/** Dòng thẻ kho đã cộng thành một ô của báo cáo xuất nhập tồn. `o` trống là mọi dòng của kỳ, khi đó `tren` là các số đầu kỳ, cuối kỳ. Phần xuất ghi số dương như trong báo cáo. */
export function MoKho({ o, ra, mon, ten, tren, ...r }: SoBam & { o: OKho | ''; ra?: boolean; mon?: boolean; tren?: [string, ReactNode][] }) {
  const von = useCo()('gia_von.xem');
  const dau = ra ? -1 : 1;
  const so = (tenCot: string, k: 'so_luong' | 'gt_kho', viet: (n: number) => string): Cot<DongKhoKy> => ({
    ten: tenCot,
    so: true,
    ...(k === 'so_luong' && { sap: k }),
    ve: (d) => viet(dau * Number(d[k])),
    csv: (d) => dau * Number(d[k]),
    tong: (t: DongTong) => viet(dau * Number(t[k])),
  });
  return (
    <Mo {...r} ten={ten}>
      {tren && <TheSo ds={tren} />}
      <Bang<DongKhoKy>
        url="/api/bao-cao/dong-kho"
        tenCot={mon ? 'nguon-kho-mot-hang' : 'nguon-kho'}
        loc={{ ...r.loc, o }}
        file="nguon-the-kho"
        rong="Không có dòng nào"
        cot={[
          {
            ten: 'Chứng từ',
            ve: (d) => (d.chung_tu_id ? <NoiPhieu id={d.chung_tu_id} ma={d.ma_chung_tu} /> : d.ma_chung_tu),
            csv: (d) => d.ma_chung_tu,
          },
          { ten: 'Thời gian', sap: 'thoi_gian', ve: (d) => gio(d.thoi_gian) },
          { ten: 'Việc', ve: (d) => LOAI_KHO[d.loai] },
          ...(mon ? [] : [cotMaHang(), cotTenHang()]),
          {
            ten: 'Đối tác',
            ve: (d) => d.doi_tac && <NoiDoiTac loai={d.doi_tac_loai ?? ''} ma={d.doi_tac_ma} ten={d.doi_tac} />,
            csv: (d) => d.doi_tac,
          },
          so('Số lượng', 'so_luong', soLe),
          ...(von ? [so('Giá trị', 'gt_kho', vnd)] : []),
          ...(mon ? [{ ten: 'Tồn sau đó', so: true, ve: (d: DongKhoKy) => soLe(d.ton_cuoi), csv: (d: DongKhoKy) => Number(d.ton_cuoi) }] : []),
        ]}
      />
    </Mo>
  );
}
export const MoChietKhau = ({ cua, ...o }: Omit<SoBam, 'ten'> & { cua: 'khach' | 'ncc' }) => (
  <Mo {...o} ten={cua === 'khach' ? 'Chiết khấu cho khách trả nợ' : 'Chiết khấu nhà cung cấp cho'}>
    <BangNo dau={-1} loc={{ ...o.loc, loai: 'chiet_khau', doi_tuong: cua }} />
  </Mo>
);
export const MoPhiGiao = (o: Omit<SoBam, 'ten'>) => (
  <Mo {...o} ten="Phí trả bên giao hàng">
    <BangNo dau={1} loc={{ ...o.loc, loai: 'phi_giao' }} />
  </Mo>
);

/** Phiếu thu chi. Người không xem được sổ quỹ thì máy chủ chỉ đưa phiếu của họ, danh sách sẽ không khớp với con số của cả cửa hàng, nên chỉ hiện chữ. */
export function MoThuChi(o: SoBam) {
  const co = useCo();
  return (
    <Mo {...o} co={o.co && (co('quy.xem') || !co('bao_cao.xem'))}>
      <BangThuChi loc={o.loc} file="nguon-thu-chi" />
    </Mo>
  );
}
/** Tiền sửa chữa gồm phần đã thu và phần khách lấy máy mà còn nợ. */
export function MoTienSua(o: Omit<SoBam, 'ten'>) {
  const co = useCo()('quy.xem');
  return (
    <Mo {...o} co={o.co && co} ten="Tiền sửa chữa">
      <p className="mo">Hai phần dưới đây cộng lại là {o.chu} đ.</p>
      <h3>Đã thu của khách</h3>
      <BangThuChi loc={{ ...o.loc, loai: 'sua_chua', phia: 'thu', hach_toan: 1 }} file="nguon-tien-sua" />
      <h3>Khách lấy máy còn nợ lại</h3>
      <BangNo dau={1} loc={{ ...o.loc, loai: 'sua_chua' }} />
    </Mo>
  );
}
/** Một loại chi phí gồm phiếu chi trong sổ quỹ và phiếu mua dịch vụ ghi cùng loại đó. `loai` viết như ô lọc của Sổ quỹ. */
export function MoChiPhi({ loai, ...o }: SoBam & { loai: string }) {
  const co = useCo()('quy.xem');
  return (
    <Mo {...o} co={o.co && co}>
      {loai.startsWith('tu:') && <p className="mo">Hai phần dưới đây cộng lại là {o.chu} đ.</p>}
      <h3>Phiếu chi trong sổ quỹ</h3>
      <BangThuChi loc={{ ...o.loc, loai, phia: 'chi', hach_toan: 1 }} file="nguon-chi-phi" />
      {loai.startsWith('tu:') && (
        <>
          <h3>Phiếu mua dịch vụ</h3>
          <BangNguon loai="DV" loc={{ ...o.loc, loai_phi: loai.slice(3) }} />
        </>
      )}
    </Mo>
  );
}
