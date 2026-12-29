import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { gomLuot, type LoaiCong, type LuotCong, type TinhTrangCong } from '../../../shared/cong.ts';
import type { DuKienLuong, MaTen } from '../../../shared/kieu.ts';
import { locTen } from '../../../shared/tinh.ts';
import { bo, cuoiThang, goi, gui, LoiApi, ngayVN, soLe, sua, useTai, vnd } from '../api.ts';
import { taiExcel } from '../excel.ts';
import { bao, baoLoi, Cuon, Hop, MucCon, O, OSo, OTim, Tich, the, useCo, useLenh, viSaoMo, XacNhan } from '../ui.tsx';
import { DemCong } from './DemCong.tsx';
import { HoSo, useHoiLai } from './HoSoNhanVien.tsx';
import { HoaHong, Luong } from './Luong.tsx';
import { MauLuongs } from './MucLuong.tsx';
import { cachPhay, LinkNoi, NoiDoiTac } from './Noi.tsx';

/** Ca làm việc. Chi nhánh trống là ca dùng cho mọi chi nhánh. */
interface CaLam extends MaTen {
  chi_nhanh_id: string | null;
  bat_dau: string;
  ket_thuc: string;
  cong: string;
  hoat_dong: boolean;
}
interface CaNhap {
  id?: string;
  ten: string;
  bat_dau: string;
  ket_thuc: string;
  cong: number;
  moi_chi_nhanh: boolean;
  hoat_dong: boolean;
}
type NguoiLich = MaTen & { ma: string; chuc_danh: string };
/** Một lần chấm công. Ca trống là chấm theo ngày. */
interface LanCham {
  nhan_vien_id: string;
  ngay: string;
  ca_id: string | null;
  loai: LoaiCong;
  vao: string | null;
  ra: string | null;
  phut_muon: number;
  phut_som: number;
  phut_them: number;
  ghi_chu: string;
}
interface CongNgay {
  nhan_vien_id: string;
  ngay: string;
  cong: number;
  phut_muon: number;
  phut_them: number;
  theo_ca: boolean;
  phep: boolean;
}

const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const cong = (d: string, n: number) => new Date(Date.parse(d) + n * 86400_000).toISOString().slice(0, 10);
const vn = (d: string) => d.split('-').reverse().join('/');

export function NhanVien() {
  const tab = useParams().tab!;
  const co = useCo();
  const luong = co('luong.xem');
  const { key } = useLocation();
  const thangSan = useSearchParams()[0].get('thang');
  const [thang, datThang] = useState(thangSan ?? ngayVN().slice(0, 7));
  // biome-ignore lint/correctness/useExhaustiveDependencies: bấm lại đúng đường dẫn cũ thì chỉ key đổi, vẫn phải về tháng ghi trong đường dẫn
  useEffect(() => void (thangSan && datThang(thangSan)), [thangSan, key]);
  const oThang = (
    <input type="month" aria-label="Tháng" style={{ width: 'auto' }} value={thang} onChange={(e) => e.target.value && datThang(e.target.value)} />
  );
  const cuaLuong: Record<string, ReactNode> = luong
    ? { 'hoa-hong': <HoaHong />, 'mau-luong': <MauLuongs />, luong: <Luong thang={thang} oThang={oThang} /> }
    : {};
  return (
    <main className="trang">
      <h1>Nhân viên</h1>
      <MucCon
        goc="/nhan-vien"
        dang={tab}
        ds={[
          ['Nhân viên', [['ho-so', 'Hồ sơ nhân viên']]],
          [
            'Thời gian làm việc',
            [
              ['lich', 'Lịch làm và chấm theo ca'],
              ['cham-cong', 'Bảng công tháng'],
              ['ca', 'Ca làm việc'],
            ],
          ],
          ...(luong
            ? [
                [
                  'Lương',
                  [
                    ['hoa-hong', 'Bảng hoa hồng'],
                    ['mau-luong', 'Mẫu lương'],
                    ['luong', 'Bảng lương'],
                  ],
                ] as [string, [string, string][]],
              ]
            : []),
        ]}
      >
        {tab === 'ho-so' ? (
          <HoSo key={key} />
        ) : tab === 'lich' ? (
          <Lich />
        ) : tab === 'ca' ? (
          <Ca />
        ) : tab === 'cham-cong' ? (
          <ChamCong key={thang} thang={thang} oThang={oThang} />
        ) : (
          (Object.hasOwn(cuaLuong, tab) && cuaLuong[tab]) || <p className="loi">Không có trang này.</p>
        )}
      </MucCon>
    </main>
  );
}

// ---------------------------------------------------------------- ca làm
function Ca() {
  const co = useCo()('cham_cong.sua');
  const { data, loi, lai } = useTai<CaLam[]>('/api/ca-truc');
  const [b, dat] = useState<CaNhap | null>(null);
  const [xoa, datXoa] = useState<MaTen | null>(null);
  const l = useLenh();
  const g = (s: string) => s.slice(0, 5);
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        <p className="mo" style={{ margin: 0, flex: '1 1 260px' }}>
          Ca là khung giờ làm để xếp lịch, tính đi muộn, về sớm và làm thêm. Giờ kết thúc nhỏ hơn giờ bắt đầu là ca qua đêm.
        </p>
        {co && (
          <button
            type="button"
            className="nut chinh day"
            onClick={() => dat({ ten: '', bat_dau: '07:00', ket_thuc: '17:00', cong: 1, moi_chi_nhanh: true, hoat_dong: true })}
          >
            <Plus size={16} />
            Thêm ca
          </button>
        )}
      </div>
      {loi && <p className="loi">{loi}</p>}
      <Cuon>
        <table className="the-dt nhan-2">
          <thead>
            <tr>
              <th>Tên ca</th>
              <th>Giờ làm</th>
              <th className="so">Số công</th>
              <th>Áp dụng</th>
              <th>Trạng thái</th>
              <th>Lịch làm</th>
              {co && <th>Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {data?.map((c) => (
              <tr key={c.id}>
                <td data-ten="Tên ca" className="ca-dong">
                  <b>{c.ten}</b>
                </td>
                <td data-ten="Giờ làm">
                  {g(c.bat_dau)} đến {g(c.ket_thuc)}
                  {c.ket_thuc < c.bat_dau && ' hôm sau'}
                </td>
                <td className="so" data-ten="Số công">
                  {soLe(c.cong)}
                </td>
                <td data-ten="Áp dụng">{c.chi_nhanh_id ? 'Chi nhánh này' : 'Mọi chi nhánh'}</td>
                <td data-ten="Trạng thái">{the(c.hoat_dong ? ['Đang dùng', 'xanh'] : ['Đã ngừng', 'do'])}</td>
                <td data-ten="Lịch làm">
                  <LinkNoi toi={`/nhan-vien/lich?ca=${c.id}`}>Xem ai làm ca này</LinkNoi>
                </td>
                {co && (
                  <td className="ca-dong">
                    <span className="hang-nut mot-hang">
                      <button
                        type="button"
                        className="nut"
                        onClick={() =>
                          dat({ ...c, bat_dau: g(c.bat_dau), ket_thuc: g(c.ket_thuc), cong: Number(c.cong), moi_chi_nhanh: !c.chi_nhanh_id })
                        }
                      >
                        Sửa
                      </button>
                      <button type="button" className="nut nguy" onClick={() => datXoa(c)}>
                        Xóa
                      </button>
                    </span>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <div className="trong-rong">Chưa có ca nào. Thêm ca rồi mới xếp được lịch làm.</div>}
      </Cuon>
      {b && (
        <Hop
          ten={b.id ? `Sửa ca ${b.ten}` : 'Thêm ca'}
          dong={() => dat(null)}
          duoi={
            <button
              type="button"
              className="nut chinh"
              disabled={l.dang || !b.ten.trim() || !b.cong}
              onClick={() =>
                l.chay(
                  async () => (
                    await goi(b.id ? 'PUT' : 'POST', `/api/ca-truc${b.id ? `/${b.id}` : ''}`, {
                      ten: b.ten,
                      bat_dau: b.bat_dau,
                      ket_thuc: b.ket_thuc,
                      cong: b.cong,
                      moi_chi_nhanh: b.moi_chi_nhanh,
                      hoat_dong: b.hoat_dong,
                    }),
                    dat(null),
                    lai(),
                    bao('Đã lưu ca')
                  ),
                )
              }
            >
              Lưu
            </button>
          }
        >
          <O ten="Tên ca" bat>
            <input value={b.ten} placeholder="Ca sáng" onChange={(e) => dat({ ...b, ten: e.target.value })} />
          </O>
          <div className="luoi2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <O ten="Bắt đầu">
              <input type="time" value={b.bat_dau} onChange={(e) => dat({ ...b, bat_dau: e.target.value })} />
            </O>
            <O ten="Kết thúc">
              <input type="time" value={b.ket_thuc} onChange={(e) => dat({ ...b, ket_thuc: e.target.value })} />
            </O>
          </div>
          <O ten="Tính mấy công" bat>
            <OSo gt={b.cong} le={2} toiDa={3} doi={(cong) => dat({ ...b, cong })} />
          </O>
          <Tich ten="Dùng cho mọi chi nhánh" co={b.moi_chi_nhanh} doi={(v) => dat({ ...b, moi_chi_nhanh: v })} />
          {b.id && <Tich ten="Đang dùng" co={b.hoat_dong} doi={(v) => dat({ ...b, hoat_dong: v })} />}
        </Hop>
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa ca ${xoa.ten}? Ca đã xếp lịch thì không xóa được, hãy chọn ngừng dùng.`}
          nut="Xóa ca"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/ca-truc/${xoa.id}`), bao('Đã xóa ca'), lai())}
        />
      )}
    </section>
  );
}

/** Khi đang chọn một tình trạng hoặc một ca: buổi nào đúng như vậy, và người nào có buổi đó. */
const locLuot = (luot: LuotCong[], tt: TinhTrangCong | '', caXem = '', moiBuoi: Pick<LanCham, 'nhan_vien_id' | 'ngay' | 'ca_id'>[] = luot) => {
  const loc = tt || caXem;
  // Ca mới xếp, chưa tới ngày thì chưa có tình trạng nào, nên xem theo ca phải lấy từ mọi buổi chứ không từ các buổi đã đếm.
  const co = (tt ? luot.filter((k) => k.tt.includes(tt)) : moiBuoi).filter((k) => !caXem || k.ca_id === caXem);
  return {
    dung: (nv: string, ngay: string, ca?: string | null) =>
      !loc || co.some((k) => k.nhan_vien_id === nv && k.ngay === ngay && (ca === undefined || k.ca_id === ca)),
    coLuot: (nv: string) => !loc || co.some((k) => k.nhan_vien_id === nv),
  };
};

// ---------------------------------------------------------------- lịch tuần
type Buoi = { n: MaTen; ngay: string; ca: CaLam | null; cham?: LanCham };
const chuCham = (k: LanCham | undefined, ngay: string, caNgay: boolean): [string, string] =>
  !k
    ? caNgay
      ? ['Đã chấm cả ngày', '']
      : ngay <= ngayVN()
        ? ['Chưa chấm', '']
        : ['Đã xếp', '']
    : k.loai === 'phep'
      ? ['Nghỉ có lương', 'vang']
      : k.loai === 'nghi'
        ? ['Nghỉ', 'do']
        : [
            [k.phut_muon && `Muộn ${k.phut_muon}p`, k.phut_som && `Sớm ${k.phut_som}p`, k.phut_them && `Thêm ${k.phut_them}p`]
              .filter(Boolean)
              .join(', ') || 'Đủ công',
            k.phut_muon || k.phut_som ? 'vang' : 'xanh',
          ];
/** Tháng chứa ngày giữa tuần, để tuần vắt qua hai tháng tính cho tháng có nhiều ngày hơn. */
const thangCua = (dau: string) => {
  const t = cong(dau, 3).slice(0, 7);
  return { ten: `${t.slice(5)}/${t.slice(0, 4)}`, tu: `${t}-01`, den: cuoiThang(t) };
};
/** Lương dự kiến của tuần đang xem và của cả tháng. */
function useDuKien(dau: string, cuoi: string, lich: unknown) {
  const luong = useCo()('luong.xem');
  const thang = thangCua(dau);
  const lay = (tu: string, den: string) => (luong && lich ? `/api/lich-lam/du-kien?tu=${tu}&den=${den}` : null);
  const tuan = useTai<DuKienLuong[]>(lay(dau, cuoi));
  const ca = useTai<DuKienLuong[]>(lay(thang.tu, thang.den));
  return {
    luong,
    thang: thang.ten,
    cua: (id: string) => ({
      tuan: tuan.cu ? undefined : tuan.data?.find((d) => d.nhan_vien_id === id),
      thang: ca.cu ? undefined : ca.data?.find((d) => d.nhan_vien_id === id),
    }),
    lai: () => (tuan.lai(), ca.lai()),
  };
}
/** Số buổi máy không chấm, không xếp được của từng người. `chi_nhanh`: nơi đang giữ buổi đó. */
interface SoBuoi {
  ma: string;
  ten: string;
  so: number;
  chi_nhanh?: string;
}
const CacBuoi = ({ ds }: { ds: SoBuoi[] }) => (
  <b>
    {cachPhay(
      ds.map((n) => (
        <>
          <NoiDoiTac loai="nhan_vien" ma={n.ma} ten={n.ten} /> {n.so} buổi{n.chi_nhanh && ` ở ${n.chi_nhanh}`}
        </>
      )),
    )}
  </b>
);
function Lich() {
  const co = useCo()('cham_cong.sua');
  const homNay = ngayVN();
  const [dau, datDau] = useState(() => cong(homNay, -((new Date(homNay).getUTCDay() + 6) % 7)));
  const cuoi = cong(dau, 6);
  const { data, loi, lai } = useTai<{ nguoi: NguoiLich[]; lich: Pick<LanCham, 'nhan_vien_id' | 'ngay' | 'ca_id'>[]; cham: LanCham[] }>(
    `/api/lich-lam?tu=${dau}&den=${cuoi}`,
  );
  const ca = useTai<CaLam[]>('/api/ca-truc').data;
  const [xep, datXep] = useState<{ nguoi: string[]; ngay: string[] } | null>(null);
  const [buoi, datBuoi] = useState<Buoi | null>(null);
  const l = useLenh();
  const ngay = Array.from({ length: 7 }, (_, i) => cong(dau, i));
  const tenNgay = (d: string) => `${THU[new Date(d).getUTCDay()]} ${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
  const [boQua, datBoQua] = useState<SoBuoi[]>([]);
  const [trung, datTrung] = useState<SoBuoi[]>([]);
  const [ts] = useSearchParams();
  const [q, datQ] = useState(ts.get('q') ?? '');
  const [caXem, datCaXem] = useState(ts.get('ca') ?? '');
  const [tt, datTt] = useState<TinhTrangCong | ''>('');
  const timThay = locTen(data?.nguoi, q);
  const luot = gomLuot(data?.lich ?? [], data?.cham ?? [], homNay).filter(
    (k) => (!caXem || k.ca_id === caXem) && timThay?.some((n) => n.id === k.nhan_vien_id),
  );
  const { dung, coLuot } = locLuot(luot, tt, caXem, [...(data?.lich ?? []), ...(data?.cham ?? [])]);
  const nguoi = timThay?.filter((n) => coLuot(n.id));
  const duKien = useDuKien(dau, cuoi, data);
  const napLai = () => (lai(), duKien.lai());
  const sangTuan = (n: number) => (datDau(cong(dau, n)), datBoQua([]), datTrung([]));
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        <button type="button" className="nut" aria-label="Tuần trước" onClick={() => sangTuan(-7)}>
          <ChevronLeft size={16} />
        </button>
        <b>
          {vn(dau)} đến {vn(cuoi)}
        </b>
        <button type="button" className="nut" aria-label="Tuần sau" onClick={() => sangTuan(7)}>
          <ChevronRight size={16} />
        </button>
        <OTim gt={q} doi={datQ} goiY="Tìm nhân viên" />
        {!!ca?.length && (
          <select aria-label="Ca làm việc" style={{ width: 'auto' }} value={caXem} onChange={(e) => datCaXem(e.target.value)}>
            <option value="">Mọi ca</option>
            {ca.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ten}
              </option>
            ))}
          </select>
        )}
        {co && (
          <span className="hang-nut day">
            <button
              type="button"
              className="nut"
              disabled={l.dang || dau > homNay}
              onClick={() =>
                l.chay(async () => {
                  const r = await gui<{ cham: number; bo_qua: SoBuoi[] }>('/api/nhan-vien/cham-hang-loat', { tu: dau, den: cuoi });
                  bao(r.cham ? `Đã chấm đủ công ${r.cham} buổi` : r.bo_qua.length ? 'Không chấm thêm buổi nào' : 'Không còn buổi nào chưa chấm');
                  datBoQua(r.bo_qua);
                  napLai();
                })
              }
            >
              Chấm đủ công cả tuần
            </button>
            <button
              type="button"
              className="nut chinh"
              disabled={!ca?.length}
              data-thieu={viSaoMo(!ca?.length && 'Chưa có ca nào. Hãy vào mục Ca làm việc để thêm ca trước')}
              onClick={() => datXep({ nguoi: [], ngay: [homNay >= dau && homNay <= cuoi ? homNay : dau] })}
            >
              <Plus size={16} />
              Xếp lịch
            </button>
          </span>
        )}
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Bấm vào một buổi để chấm công: giờ vào, giờ ra, nghỉ có lương hay nghỉ không lương.
        {ca?.length === 0 && ' Chưa có ca nào, hãy vào mục Ca làm việc để thêm.'}
      </p>
      <DemCong luot={luot} loc={tt} doi={datTt} />
      {boQua.length > 0 && (
        <p role="status" style={{ margin: 0 }}>
          Đã bỏ qua vì ngày đó đã chấm công rồi: <CacBuoi ds={boQua} />. Muốn đổi sang chấm theo ca thì bấm vào từng buổi.
        </p>
      )}
      {trung.length > 0 && (
        <p role="status" style={{ margin: 0 }}>
          Chưa xếp vì đã có lịch cùng ca đó ở chi nhánh khác: <CacBuoi ds={trung} />.
        </p>
      )}
      {loi && <p className="loi">{loi}</p>}
      <Cuon>
        <table className="lich the-dt nhan-2">
          <thead>
            <tr>
              <th>Nhân viên</th>
              {ngay.map((d) => (
                <th key={d} className={d === homNay ? 'hom-nay' : ''}>
                  {tenNgay(d)}
                </th>
              ))}
              {duKien.luong && <th className="so">Lương dự kiến</th>}
            </tr>
          </thead>
          <tbody>
            {nguoi?.map((n) => (
              <tr key={n.id}>
                <td className="ca-dong">
                  <NoiDoiTac loai="nhan_vien" ma={n.ma} ten={<b>{n.ten}</b>} />
                  <div className="mo nho">{n.chuc_danh}</div>
                </td>
                {ngay.map((d) => {
                  const id = [...new Set([...data!.lich, ...data!.cham].filter((x) => x.nhan_vien_id === n.id && x.ngay === d).map((x) => x.ca_id))];
                  return (
                    <td key={d} data-ten={`${tenNgay(d)}${d === homNay ? ', hôm nay' : ''}`}>
                      {id.map((i) => {
                        const c = ca?.find((x) => x.id === i) ?? null;
                        const k = data!.cham.find((x) => x.nhan_vien_id === n.id && x.ngay === d && x.ca_id === i);
                        const [chu, mau] = chuCham(k, d, id.includes(null));
                        return (
                          <button
                            type="button"
                            key={i ?? 'ngay'}
                            className={`buoi ${mau} ${dung(n.id, d, i) ? '' : 'nhat'}`}
                            disabled={!co}
                            onClick={() => datBuoi({ n, ngay: d, ca: c, cham: k })}
                          >
                            <b>{c?.ten ?? (i ? 'Ca khác' : 'Cả ngày')}</b>
                            <span>{chu}</span>
                          </button>
                        );
                      })}
                      {co && !!ca?.length && (
                        <button
                          type="button"
                          className="buoi them"
                          aria-label={`Xếp ca cho ${n.ten} ngày ${vn(d)}`}
                          onClick={() => datXep({ nguoi: [n.id], ngay: [d] })}
                        >
                          <Plus size={14} />
                        </button>
                      )}
                    </td>
                  );
                })}
                {duKien.luong && (
                  <td className="so du-kien" data-ten="Lương dự kiến">
                    <ODuKien {...duKien.cua(n.id)} ten={duKien.thang} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {nguoi?.length === 0 && (
          <div className="trong-rong">
            {tt || caXem
              ? 'Tuần này không có buổi nào như vậy'
              : data?.nguoi.length
                ? 'Không có nhân viên nào khớp'
                : 'Chi nhánh này chưa có nhân viên'}
          </div>
        )}
      </Cuon>
      {duKien.luong && (
        <p className="mo sat">
          Lương dự kiến là số tính nếu làm đủ các ca đã xếp ở chi nhánh này. Chưa gồm hoa hồng, thưởng, làm thêm giờ và chưa trừ tiền ứng.
        </p>
      )}
      {xep && data && ca && (
        <XepLich
          san={xep}
          nguoi={data.nguoi}
          ca={ca.filter((c) => c.hoat_dong)}
          tuan={ngay}
          dong={() => datXep(null)}
          xong={(t) => (datXep(null), datTrung(t), napLai())}
        />
      )}
      {buoi && <ChamBuoi b={buoi} dong={() => datBuoi(null)} xong={() => (datBuoi(null), napLai())} />}
    </section>
  );
}
function ODuKien({ tuan, thang, ten }: { tuan?: DuKienLuong; thang?: DuKienLuong; ten: string }) {
  if (!tuan || !thang) return null;
  if (!tuan.tong && !thang.tong && !tuan.con_khoan_thang) return <span className="mo">Chưa có</span>;
  return (
    <>
      <div>
        Tuần <b>{vnd(tuan.tong)}</b>
      </div>
      {tuan.con_khoan_thang && <div className="mo nho">chưa gồm khoản tính theo tháng</div>}
      <div className="mo">
        Tháng {ten} {vnd(thang.tong)}
      </div>
    </>
  );
}
function XepLich({
  san,
  nguoi,
  ca,
  tuan,
  dong,
  xong,
}: {
  san: { nguoi: string[]; ngay: string[] };
  nguoi: MaTen[];
  ca: CaLam[];
  tuan: string[];
  dong: () => void;
  xong: (trung: SoBuoi[]) => void;
}) {
  const [ng, datNg] = useState(san.nguoi);
  const [ngay, datNgay] = useState(san.ngay);
  const [caId, datCa] = useState(ca[0]?.id ?? '');
  const [lap, datLap] = useState('');
  const [q, datQ] = useState('');
  // Đang gõ tìm thì nút Chọn hết chỉ tính những người đang hiện.
  const hien = locTen(nguoi, q) ?? [];
  const du = hien.length > 0 && hien.every((n) => ng.includes(n.id));
  const l = useLenh();
  const doi = (ds: string[], k: string, v: boolean) => (v ? [...ds, k] : ds.filter((x) => x !== k));
  return (
    <Hop
      ten="Xếp lịch làm"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !ng.length || !ngay.length || !caId}
          data-thieu={viSaoMo(!ng.length && 'Chọn nhân viên', !ngay.length && 'Chọn ngày')}
          onClick={() =>
            l.chay(async () => {
              const r = await gui<{ them: number; trung: SoBuoi[] }>('/api/lich-lam', {
                nhan_vien: ng,
                ca_id: caId,
                ngay,
                lap_den: lap || null,
              });
              bao(r.them ? `Đã xếp ${r.them} buổi` : r.trung.length ? 'Chưa xếp được buổi nào' : 'Các buổi này đã có trong lịch');
              xong(r.trung);
            })
          }
        >
          Xếp lịch
        </button>
      }
    >
      <O ten="Ca">
        <select value={caId} onChange={(e) => datCa(e.target.value)}>
          {ca.map((c) => (
            <option key={c.id} value={c.id}>
              {c.ten} ({c.bat_dau.slice(0, 5)} đến {c.ket_thuc.slice(0, 5)})
            </option>
          ))}
        </select>
      </O>
      <fieldset className="o-nhom">
        <legend>Nhân viên</legend>
        <div className="hang-nut" style={{ marginBottom: 6 }}>
          <button
            type="button"
            className="nut"
            onClick={() => datNg([...ng.filter((x) => !hien.some((n) => n.id === x)), ...(du ? [] : hien.map((n) => n.id))])}
          >
            {du ? 'Bỏ chọn hết' : 'Chọn hết'}
          </button>
          {nguoi.length > 10 && <OTim gt={q} doi={datQ} goiY="Tìm nhân viên" />}
          <span className="mo">Đã chọn {ng.length} người</span>
        </div>
        {hien.map((n) => (
          <Tich key={n.id} ten={n.ten} co={ng.includes(n.id)} doi={(v) => datNg(doi(ng, n.id, v))} />
        ))}
      </fieldset>
      <fieldset className="o-nhom">
        <legend>Ngày trong tuần này</legend>
        <div className="hang-nut">
          {tuan.map((d) => (
            <Tich key={d} ten={`${THU[new Date(d).getUTCDay()]} ${Number(d.slice(8))}`} co={ngay.includes(d)} doi={(v) => datNgay(doi(ngay, d, v))} />
          ))}
        </div>
      </fieldset>
      <O ten="Lặp lại hằng tuần đến hết ngày, để trống nếu chỉ xếp tuần này">
        <input type="date" min={tuan[6]} value={lap} onChange={(e) => datLap(e.target.value)} />
      </O>
    </Hop>
  );
}
function ChamBuoi({ b, dong, xong }: { b: Buoi; dong: () => void; xong: () => void }) {
  const [loai, datLoai] = useState<string>(b.cham?.loai ?? 'lam');
  const [vao, datVao] = useState<string>(b.cham?.vao?.slice(0, 5) ?? b.ca?.bat_dau.slice(0, 5) ?? '');
  const [ra, datRa] = useState<string>(b.cham?.ra?.slice(0, 5) ?? b.ca?.ket_thuc.slice(0, 5) ?? '');
  const [gc, datGc] = useState(b.cham?.ghi_chu ?? '');
  const l = useLenh();
  const goc = { nhan_vien_id: b.n.id, ngay: b.ngay, ca_id: b.ca?.id ?? null };
  const thay = useHoiLai('trung_cong', 'Thay bằng lần chấm này', () => (bao('Đã chấm công'), xong()));
  const boLich = (ca_sau: boolean) =>
    l.chay(async () => {
      const r = await gui<{ bo: number }>('/api/lich-lam/xoa', { ...goc, ca_sau });
      bao(`Đã bỏ ${r.bo} buổi khỏi lịch`);
      xong();
    });
  const tuongLai = b.ngay > ngayVN();
  if (thay.hoi) return thay.hoi;
  return (
    <Hop
      ten={`${b.n.ten}, ${THU[new Date(b.ngay).getUTCDay()]} ${vn(b.ngay)}`}
      dong={dong}
      duoi={
        !tuongLai && (
          <button
            type="button"
            className="nut chinh"
            disabled={l.dang}
            onClick={() =>
              l.chay(() =>
                thay.ghi((thay_the) =>
                  sua('/api/nhan-vien/cham-cong', {
                    ...goc,
                    loai,
                    vao: loai === 'lam' ? vao || null : null,
                    ra: loai === 'lam' ? ra || null : null,
                    ghi_chu: gc,
                    thay_the,
                  }),
                ),
              )
            }
          >
            Lưu chấm công
          </button>
        )
      }
    >
      {b.ca && (
        <p style={{ margin: 0 }}>
          Ca <b>{b.ca.ten}</b>, {b.ca.bat_dau.slice(0, 5)} đến {b.ca.ket_thuc.slice(0, 5)}
        </p>
      )}
      {tuongLai ? (
        <p className="mo">Chưa đến ngày này nên chưa chấm công được.</p>
      ) : (
        <>
          <O ten="Tình trạng">
            <select value={loai} onChange={(e) => datLoai(e.target.value)}>
              <option value="lam">Đi làm</option>
              <option value="phep">Nghỉ có lương</option>
              <option value="nghi">Nghỉ không lương</option>
            </select>
          </O>
          {loai === 'lam' && (
            <div className="luoi2" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <O ten="Giờ vào">
                <input type="time" value={vao} onChange={(e) => datVao(e.target.value)} />
              </O>
              <O ten="Giờ ra">
                <input type="time" value={ra} onChange={(e) => datRa(e.target.value)} />
              </O>
            </div>
          )}
          <O ten="Ghi chú">
            <input value={gc} onChange={(e) => datGc(e.target.value)} />
          </O>
        </>
      )}
      <div className="hang-nut">
        {b.cham && (
          <button
            type="button"
            className="nut"
            disabled={l.dang}
            onClick={() => l.chay(async () => (await sua('/api/nhan-vien/cham-cong', { ...goc, xoa: true }), bao('Đã xóa chấm công'), xong()))}
          >
            Xóa chấm công
          </button>
        )}
        {b.ca && !b.cham && (
          <>
            <button type="button" className="nut" disabled={l.dang} onClick={() => boLich(false)}>
              Bỏ buổi này
            </button>
            <button type="button" className="nut" disabled={l.dang} onClick={() => boLich(true)}>
              Bỏ buổi này và các tuần sau
            </button>
          </>
        )}
      </div>
    </Hop>
  );
}

// ---------------------------------------------------------------- bảng công tháng
const MUC = [0, 1, 0.5]; // bấm ô để đổi lần lượt: nghỉ, đủ công, nửa công
function ChamCong({ thang, oThang }: { thang: string; oThang: ReactNode }) {
  const co = useCo()('cham_cong.sua');
  const { data, loi, lai } = useTai<{ nguoi: (MaTen & { ma: string; hoat_dong: boolean })[]; cong: CongNgay[]; luot: LuotCong[] }>(
    `/api/nhan-vien/cham-cong?thang=${thang}`,
  );
  const [sua1, datSua] = useState<Record<string, number>>({});
  const l = useLenh();
  const [y, m] = thang.split('-').map(Number) as [number, number];
  const ngay = Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${thang}-${String(i + 1).padStart(2, '0')}`);
  const goc = new Map(data?.cong.map((c) => [`${c.nhan_vien_id}|${c.ngay}`, c]));
  const soCong = (k: string) => sua1[k] ?? goc.get(k)?.cong ?? 0;
  const tong = (n: MaTen, f: 'cong' | 'phut_muon' | 'phut_them') =>
    ngay.reduce((a, d) => a + (f === 'cong' ? soCong(`${n.id}|${d}`) : (goc.get(`${n.id}|${d}`)?.[f] ?? 0)), 0);
  const [q, datQ] = useState(useSearchParams()[0].get('q') ?? '');
  const [tt, datTt] = useState<TinhTrangCong | ''>('');
  const timThay = locTen(data?.nguoi, q);
  const luot = data?.luot.filter((k) => timThay?.some((n) => n.id === k.nhan_vien_id)) ?? [];
  const { dung, coLuot } = locLuot(luot, tt);
  const nguoi = timThay?.filter((n) => coLuot(n.id));
  const hangCho = useRef<Promise<void>>(Promise.resolve());
  const [dangLuu, datDangLuu] = useState(0);
  const [luuTot, datLuuTot] = useState<boolean | null>(null);
  const [hoi, datHoi] = useState<{ cau: string; nut: string; lam: () => Promise<unknown> } | null>(null);
  const bang = useRef<HTMLTableElement>(null);
  const coSo = !!data;
  // Bấm xong một loạt ô mới đọc lại, để hàng đếm ở trên khớp với công vừa chấm.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy khi vừa lưu xong; lai đổi theo địa chỉ thì useTai đã tự tải
  useEffect(() => void (luuTot && !dangLuu && lai()), [dangLuu]);
  // Tháng đang chạy: kéo tới hôm nay, vì ngày cần chấm là hôm nay chứ không phải ngày 1.
  useEffect(() => {
    const o = bang.current?.querySelector<HTMLElement>('th.hom-nay');
    const khung = bang.current?.closest('.cuon');
    if (!coSo || !o || !khung || o.offsetLeft + o.offsetWidth <= khung.clientWidth) return;
    khung.scrollLeft = o.offsetLeft - bang.current!.querySelector('th')!.offsetWidth - 2 * o.offsetWidth;
  }, [coSo]);
  const bam = async (n: string, d: string) => {
    const k = `${n}|${d}`;
    const cu = soCong(k);
    const moi = goc.get(k)?.theo_ca ? 1 : MUC[(MUC.indexOf(cu) + 1) % MUC.length]!;
    const gui1 = (thay_the: boolean, cong = moi) => sua('/api/nhan-vien/cham-cong', { nhan_vien_id: n, ngay: d, cong, thay_the });
    const quayLai = () => datSua(({ [k]: _, ...con }) => (sua1[k] === undefined ? con : { ...con, [k]: cu }));
    datSua((x) => ({ ...x, [k]: moi }));
    // Gửi lần lượt theo đúng thứ tự bấm, để lần bấm sau cùng là số được lưu.
    datDangLuu((x) => x + 1);
    hangCho.current = hangCho.current
      .then(() => gui1(false))
      .then(
        () => datLuuTot(true),
        (e) => {
          quayLai();
          const kem = e instanceof LoiApi ? e.kem : undefined;
          // Đã chấm nửa công ở chi nhánh khác thì ở đây chỉ còn chấm được nửa công.
          const con = moi === 1 && Number(kem?.con_cong) >= 0.5 ? 0.5 : 0;
          if (!kem?.trung_cong && !con) return (datLuuTot(false), baoLoi(e));
          datHoi({
            cau: e.message,
            nut: con ? 'Chấm 0,5 công ở đây' : `Thay bằng ${soLe(moi)} công cả ngày`,
            lam: async () => (await (con ? gui1(false, con) : gui1(true)), datLuuTot(true), datSua(({ [k]: _, ...x }) => x), lai()),
          });
        },
      )
      .finally(() => datDangLuu((x) => x - 1));
    await hangCho.current;
  };
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        {oThang}
        <OTim gt={q} doi={datQ} goiY="Tìm nhân viên" />
        <span role="status" className="mo">
          {dangLuu ? 'Đang lưu' : luuTot ? 'Đã lưu' : luuTot === false ? 'Lần bấm vừa rồi chưa lưu được' : ''}
        </span>
        <button
          type="button"
          className="nut day"
          disabled={l.dang || !data?.nguoi.length}
          onClick={() =>
            l.chay(() =>
              taiExcel(
                `cham-cong-${thang}`,
                ['Nhân viên', 'Tổng công', 'Phút muộn, sớm', 'Phút làm thêm', ...ngay.map((d) => String(Number(d.slice(8))))],
                data!.nguoi.map((n) => [
                  n.ten,
                  tong(n, 'cong'),
                  tong(n, 'phut_muon'),
                  tong(n, 'phut_them'),
                  ...ngay.map((d) => soCong(`${n.id}|${d}`) || null),
                ]),
              ),
            )
          }
        >
          Xuất file
        </button>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Bấm vào ô để đổi: trống là nghỉ, 1 là đủ công, 0,5 là nửa công. Bấm xong là lưu ngay. P là nghỉ có lương. Ô viền đậm là ngày đã chấm theo ca,
        nên sửa ở mục Lịch làm; bấm ở đây thì app hỏi trước khi thay bằng 1 công cả ngày.
      </p>
      <DemCong luot={luot} loc={tt} doi={datTt} />
      {loi && <p className="loi">{loi}</p>}
      <Cuon>
        <table className="cham" ref={bang}>
          <thead>
            <tr>
              <th>Nhân viên</th>
              <th className="so">Công</th>
              <th className="so">Muộn, sớm</th>
              <th className="so">Làm thêm</th>
              {ngay.map((d) => (
                <th key={d} className={`${[0, 6].includes(new Date(d).getUTCDay()) ? 'cuoi-tuan' : ''} ${d === ngayVN() ? 'hom-nay' : ''}`}>
                  {Number(d.slice(8))}
                  <br />
                  <span className="mo nho">{THU[new Date(d).getUTCDay()]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {nguoi?.map((n) => (
              <tr key={n.id}>
                <td>
                  <NoiDoiTac loai="nhan_vien" ma={n.ma} ten={<b>{n.ten}</b>} />
                  {!n.hoat_dong && <div>{the(['Đã nghỉ', 'do'])}</div>}
                </td>
                <td className="so">
                  <b>{soLe(tong(n, 'cong'))}</b>
                </td>
                <td className="so">{tong(n, 'phut_muon') ? `${tong(n, 'phut_muon')}p` : ''}</td>
                <td className="so">{tong(n, 'phut_them') ? `${tong(n, 'phut_them')}p` : ''}</td>
                {ngay.map((d) => {
                  const k = `${n.id}|${d}`;
                  const c = soCong(k);
                  const ca = !!goc.get(k)?.theo_ca && sua1[k] === undefined;
                  const phep = !!goc.get(k)?.phep && sua1[k] === undefined;
                  return (
                    <td key={d}>
                      <button
                        type="button"
                        className={`${c >= 1 ? 'du' : c ? 'nua' : ''} ${ca ? 'theo-ca' : ''} ${dung(n.id, d) ? '' : 'nhat'}`}
                        disabled={!co || d > ngayVN()}
                        aria-label={`${n.ten}, ngày ${Number(d.slice(8))}, ${phep ? 'nghỉ có lương' : c ? `${soLe(c)} công` : 'nghỉ'}`}
                        onClick={() => void bam(n.id, d)}
                      >
                        {phep ? 'P' : c ? soLe(c) : ''}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {nguoi?.length === 0 && (
          <div className="trong-rong">
            {tt ? 'Không có buổi nào như vậy' : data?.nguoi.length ? 'Không có nhân viên nào khớp' : 'Chi nhánh này chưa có nhân viên'}
          </div>
        )}
      </Cuon>
      {hoi && <XacNhan cau={`${hoi.cau}.`} nut={hoi.nut} dong={() => datHoi(null)} lam={hoi.lam} />}
    </section>
  );
}
