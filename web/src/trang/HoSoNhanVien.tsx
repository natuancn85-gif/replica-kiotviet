// Danh sách và form hồ sơ nhân viên.
import { FileUp, Plus } from 'lucide-react';
import { Fragment, type ReactNode, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { MaTen, NhanVien } from '../../../shared/kieu.ts';
import { boDau } from '../../../shared/tinh.ts';
import { NGAN_HANG } from '../../../shared/viet-qr.ts';
import { bo, goi, gui, LoiApi, layChiNhanh, ngayVN, useDanhMuc, useTai, vnd } from '../api.ts';
import { docExcel, taiExcel } from '../excel.ts';
import { bao, type Cot, Cuon, Hop, O, OTim, Tich, the, useChonCot, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { LOAI_LUONG } from './Luong.tsx';
import { coMuc, FormMuc, type NguoiCoMuc } from './MucLuong.tsx';
import { ChiTietNv } from './NhanVienNoi.tsx';
import { OAnh } from './OAnh.tsx';
import { OKhuVuc } from './OChung.tsx';

/** Máy chủ từ chối kèm cờ `co` thì hỏi lại; đồng ý thì gửi lại đúng lệnh đó kèm lời xác nhận. */
export function useHoiLai(co: string, nut: string, xong: () => void) {
  const [hoi, dat] = useState<{ cau: string; ghi: (dongY: boolean) => Promise<unknown> } | null>(null);
  return {
    ghi: async (ghi: (dongY: boolean) => Promise<unknown>) => {
      try {
        await ghi(false);
        xong();
      } catch (e) {
        if (!(e instanceof LoiApi) || !e.kem?.[co]) throw e;
        dat({ cau: e.message, ghi });
      }
    },
    hoi: hoi && <XacNhan cau={`${hoi.cau}.`} nut={nut} dong={() => dat(null)} lam={async () => (await hoi.ghi(true), xong())} />,
  };
}

const vn = (d: string | null) => d?.split('-').reverse().join('/') ?? '';
const GIOI_TINH: Record<string, string> = { nam: 'Nam', nu: 'Nữ' };
const anhNv = (n: Pick<NhanVien, 'id' | 'co_anh' | 'anh_ban'>) => (n.co_anh ? `/api/nhan-vien/${n.id}/anh?v=${n.anh_ban}` : '');

const COT_FILE: [string, string][] = [
  ['ma', 'Mã nhân viên'],
  ['ten', 'Tên nhân viên'],
  ['sdt', 'Điện thoại'],
  ['phong_ban', 'Phòng ban'],
  ['chuc_danh', 'Chức danh'],
  ['email', 'Email'],
];
const cotChu = (ten: string, ve: (n: NhanVien) => ReactNode): Cot<NhanVien> => ({ ten, ve, an: true });
const cotHoSo = (luong: boolean): Cot<NhanVien>[] => [
  { ten: 'Mã', ve: (n) => n.ma },
  {
    ten: 'Tên',
    ve: (n) => (
      <span className="ten-nv">
        {n.co_anh && <img src={anhNv(n)} alt="" loading="lazy" />}
        <span>
          <b>{n.ten}</b>
          {n.ngay_vao && <span className="mo nho khoi-dong">Vào làm {vn(n.ngay_vao)}</span>}
        </span>
      </span>
    ),
  },
  { ten: 'Điện thoại', ve: (n) => n.sdt },
  { ten: 'Phòng ban, chức danh', ve: (n) => [n.phong_ban, n.chuc_danh].filter(Boolean).join(', ') },
  { ten: 'Đăng nhập', ve: (n) => n.ten_dang_nhap || <span className="mo">Không có</span> },
  cotChu('Mã chấm công', (n) => n.ma_cham_cong),
  cotChu('Email', (n) => n.email),
  cotChu('Ngày sinh', (n) => vn(n.ngay_sinh)),
  cotChu('Giới tính', (n) => GIOI_TINH[n.gioi_tinh] ?? ''),
  cotChu('Địa chỉ', (n) => [n.dia_chi, n.phuong_xa, n.khu_vuc].filter(Boolean).join(', ')),
  cotChu('Facebook', (n) => n.facebook),
  cotChu('Ghi chú', (n) => n.ghi_chu),
  cotChu('Chi nhánh trả lương', (n) => n.noi_tra),
  ...(luong
    ? [
        cotChu('Số căn cước', (n) => n.cccd),
        cotChu('Tài khoản nhận lương', (n) => [n.so_tai_khoan, n.ngan_hang, n.chu_tai_khoan].filter(Boolean).join(', ')),
        cotChu('Mẫu lương', (n) => n.mau_luong),
        cotChu('Bảng hoa hồng', (n) => n.bang_hoa_hong),
        {
          ten: 'Lương chính',
          so: true,
          ve: (n: NhanVien) =>
            n.muc_luong ? (
              <>
                {vnd(n.muc_luong)}
                <div className="mo nho">{LOAI_LUONG[n.loai_luong]![1]}</div>
              </>
            ) : (
              <span className="mo">Chưa đặt</span>
            ),
        },
        { ten: 'Nợ và tạm ứng', so: true, an: true, ve: (n: NhanVien) => (n.no_ung ? vnd(n.no_ung) : '') },
      ]
    : []),
  { ten: 'Trạng thái', ve: (n) => the(n.hoat_dong ? ['Đang làm', 'xanh'] : ['Đã nghỉ', 'do']) },
];

const LOC_TRONG = { phong_ban: '', chuc_danh: '', noi_lam: '', noi_tra: '' };
type LocNv = typeof LOC_TRONG;
const cacGiaTri = (ds: NhanVien[] | null | undefined, k: 'phong_ban' | 'chuc_danh') =>
  [...new Set(ds?.map((n) => n[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')).map((t) => ({ id: t, ten: t }));
function OLoc({ ten, moi, gt, ds, doi }: { ten: string; moi: string; gt: string; ds: MaTen[]; doi: (v: string) => void }) {
  return (
    <select aria-label={ten} value={gt} onChange={(e) => doi(e.target.value)}>
      <option value="">{moi}</option>
      {ds.map((d) => (
        <option key={d.id} value={d.id}>
          {d.ten}
        </option>
      ))}
    </select>
  );
}
function BoLocNv({ ds, loc, doi }: { ds: NhanVien[] | null | undefined; loc: LocNv; doi: (o: Partial<LocNv>) => void }) {
  const cn = useToi().chi_nhanh;
  return (
    <div className="loc-nv">
      <OLoc ten="Phòng ban" moi="Mọi phòng ban" gt={loc.phong_ban} ds={cacGiaTri(ds, 'phong_ban')} doi={(phong_ban) => doi({ phong_ban })} />
      <OLoc ten="Chức danh" moi="Mọi chức danh" gt={loc.chuc_danh} ds={cacGiaTri(ds, 'chuc_danh')} doi={(chuc_danh) => doi({ chuc_danh })} />
      {cn.length > 1 && (
        <>
          <OLoc
            ten="Chi nhánh làm việc"
            moi="Làm ở mọi chi nhánh"
            gt={loc.noi_lam}
            ds={cn.map((c) => ({ id: c.id, ten: `Có làm ở ${c.ten}` }))}
            doi={(noi_lam) => doi({ noi_lam })}
          />
          <OLoc
            ten="Chi nhánh trả lương"
            moi="Mọi nơi trả lương"
            gt={loc.noi_tra}
            ds={cn.map((c) => ({ id: c.id, ten: `${c.ten} trả lương` }))}
            doi={(noi_tra) => doi({ noi_tra })}
          />
        </>
      )}
    </div>
  );
}
const khop = (n: NhanVien, l: LocNv) =>
  (!l.phong_ban || n.phong_ban === l.phong_ban) &&
  (!l.chuc_danh || n.chuc_danh === l.chuc_danh) &&
  (!l.noi_lam || n.chi_nhanh.includes(l.noi_lam)) &&
  (!l.noi_tra || n.chi_nhanh_id === l.noi_tra);

function NutFile({ lai }: { lai: () => void }) {
  const l = useLenh();
  const doc = (f?: File) =>
    f &&
    l.chay(async () => {
      const o = await docExcel(f);
      const gon = (s: unknown) =>
        String(s ?? '')
          .normalize('NFC')
          .trim()
          .toLowerCase();
      const dau = (o[0] ?? []).map(gon);
      const vt = COT_FILE.map(([k, t]) => [k, dau.indexOf(gon(t))] as const);
      if (vt[1]![1] < 0) throw new Error('Dòng đầu của file phải có cột "Tên nhân viên". Hãy tải file mẫu về rồi điền vào');
      const dong = o
        .slice(1)
        .map((r) => Object.fromEntries(vt.map(([k, i]) => [k, i < 0 ? '' : String(r[i] ?? '').trim()])))
        .filter((r) => Object.values(r).some(Boolean));
      const r = await gui<{ them: number }>('/api/nhan-vien/nhap-file', { dong });
      bao(`Đã thêm ${r.them} nhân viên`);
      lai();
    });
  return (
    <>
      <button
        type="button"
        className="nut"
        onClick={() =>
          l.chay(() =>
            taiExcel(
              'mau-nhan-vien',
              COT_FILE.map(([, t]) => t),
              [['', 'Nguyễn Văn Ví Dụ', '0900000000', 'Bán hàng', 'Nhân viên', '']],
            ),
          )
        }
      >
        File mẫu
      </button>
      <label className="nut" style={{ position: 'relative' }}>
        <FileUp size={16} />
        Nhập từ Excel
        <input
          type="file"
          accept=".xlsx"
          aria-label="Nhập nhân viên từ Excel"
          style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
          onChange={(e) => {
            doc(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>
    </>
  );
}

export function HoSo() {
  const co = useCo();
  const { data, loi, lai } = useTai<NhanVien[]>('/api/nhan-vien');
  // Mở từ tên một người ở nơi khác thì mở sẵn hồ sơ đó, kể cả khi người ấy đã nghỉ.
  const [ts] = useSearchParams();
  const qSan = ts.get('q') ?? '';
  const [q, datQ] = useState(qSan);
  const [tt, datTt] = useState(qSan ? 'tat_ca' : 'lam');
  const [bamMo, datMo] = useState<string | null | undefined>(undefined);
  const mo = bamMo === undefined ? data?.find((n) => n.ma === qSan)?.id : bamMo;
  const [loc, datLoc] = useState({ ...LOC_TRONG, phong_ban: ts.get('phong_ban') ?? '', chuc_danh: ts.get('chuc_danh') ?? '' });
  const [b, dat] = useState<HoSoNhap | null>(null);
  const [muc, datMuc] = useState<NguoiCoMuc | null>(null);
  const [xoa, datXoa] = useState<MaTen | null>(null);
  const suaDuoc = co('cham_cong.sua');
  const luong = co('luong.xem');
  const { cot, chon } = useChonCot('nhan-vien', cotHoSo(luong));
  const ds = data?.filter(
    (n) =>
      (tt === 'tat_ca' || n.hoat_dong === (tt === 'lam')) &&
      khop(n, loc) &&
      boDau(`${n.ma} ${n.ten} ${n.sdt} ${n.phong_ban} ${n.chuc_danh} ${n.ma_cham_cong}`).includes(boDau(q)),
  );
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        <OTim gt={q} doi={datQ} goiY="Tìm theo tên, mã, điện thoại" />
        <select aria-label="Trạng thái" style={{ width: 'auto' }} value={tt} onChange={(e) => datTt(e.target.value)}>
          <option value="lam">Đang làm</option>
          <option value="nghi">Đã nghỉ</option>
          <option value="tat_ca">Tất cả</option>
        </select>
        {suaDuoc && (
          <span className="hang-nut day">
            <NutFile lai={lai} />
            <button type="button" className="nut chinh" onClick={() => dat({ ...HO_SO_MOI, ngay_vao: ngayVN(), chi_nhanh_id: layChiNhanh() })}>
              <Plus size={16} />
              Thêm nhân viên
            </button>
          </span>
        )}
      </div>
      <BoLocNv ds={data} loc={loc} doi={(o) => datLoc({ ...loc, ...o })} />
      <div className="hang-nut">
        <span className="mo">{ds && `${vnd(ds.length)} nhân viên. Bấm vào một người để xem hóa đơn, ca, lương, phiếu thu chi của họ.`}</span>
        <span className="day">{chon}</span>
      </div>
      {loi && <p className="loi">{loi}</p>}
      <Cuon>
        {/* biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: dòng bấm để mở chi tiết như mọi danh sách khác, aria-expanded ở dòng chỉ đúng trong treegrid */}
        <table className="the-dt" role="treegrid">
          <thead>
            <tr>
              {cot.map((c) => (
                <th key={c.ten} className={c.so ? 'so' : ''}>
                  {c.ten}
                </th>
              ))}
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {ds?.map((n) => (
              <Fragment key={n.id}>
                <tr
                  className={`bam ${mo === n.id ? 'mo-ra' : ''}`}
                  tabIndex={0}
                  aria-expanded={mo === n.id}
                  onClick={(e) => !(e.target as Element).closest('button') && datMo(mo === n.id ? null : n.id)}
                  onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && datMo(mo === n.id ? null : n.id)}
                >
                  {cot.map((c) => (
                    <td key={c.ten} className={c.so ? 'so' : ''} data-ten={c.ten}>
                      {c.ve(n)}
                    </td>
                  ))}
                  <td className="ca-dong">
                    <span className="hang-nut mot-hang">
                      {suaDuoc && (
                        <button type="button" className="nut" onClick={() => dat(n)}>
                          Sửa
                        </button>
                      )}
                      {coMuc(n) && (
                        <button type="button" className="nut" onClick={() => datMuc(n)}>
                          Mức lương
                        </button>
                      )}
                      {suaDuoc && (
                        <button type="button" className="nut nguy" onClick={() => datXoa(n)}>
                          Xóa
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
                {mo === n.id && (
                  <tr>
                    <td className="chi-tiet" colSpan={cot.length + 1}>
                      <div className="chi-tiet-gon">
                        <ChiTietNv n={n} />
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {ds?.length === 0 && (
          <div className="trong-rong">
            Không có nhân viên nào khớp
            {tt === 'lam' && q.trim() && (
              <p style={{ marginTop: 12 }}>
                <button type="button" className="nut" onClick={() => datTt('tat_ca')}>
                  Tìm cả người đã nghỉ
                </button>
              </p>
            )}
          </div>
        )}
      </Cuon>
      {b && <FormHoSo cu={b} dong={() => dat(null)} xong={() => (dat(null), lai())} />}
      {muc && <FormMuc n={muc} dong={() => datMuc(null)} xong={() => (datMuc(null), lai())} />}
      {xoa && (
        <XacNhan
          cau={`Xóa hồ sơ ${xoa.ten}? Người đã có chấm công hoặc lương thì không xóa được, hãy chuyển sang đã nghỉ.`}
          nut="Xóa hồ sơ"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/nhan-vien/${xoa.id}`), bao('Đã xóa hồ sơ'), lai())}
        />
      )}
    </section>
  );
}

const O_CU = [
  'ma',
  'ten',
  'sdt',
  'email',
  'phong_ban',
  'chuc_danh',
  'ghi_chu',
  'ngay_vao',
  'chi_nhanh_id',
  'chi_nhanh',
  'nguoi_dung_id',
  'hoat_dong',
] as const;
const O_MOI = [
  'ma_cham_cong',
  'cccd',
  'ngay_sinh',
  'gioi_tinh',
  'dia_chi',
  'khu_vuc',
  'phuong_xa',
  'facebook',
  'so_tai_khoan',
  'ngan_hang',
  'chu_tai_khoan',
] as const;
/** Hồ sơ đang nhập. Hồ sơ đang thêm thì chưa có mã dòng. */
type HoSoNhap = Pick<NhanVien, (typeof O_CU)[number] | (typeof O_MOI)[number] | 'co_anh' | 'anh_ban'> & {
  id?: string;
  ten_dang_nhap?: string | null;
};
type FormNv = Omit<Required<HoSoNhap>, 'id' | 'ten_dang_nhap'> & { anh?: string };
const HO_SO_MOI: Omit<HoSoNhap, 'chi_nhanh_id'> = {
  ma: '',
  ten: '',
  sdt: '',
  email: '',
  phong_ban: '',
  chuc_danh: '',
  ghi_chu: '',
  ngay_vao: null,
  chi_nhanh: [],
  nguoi_dung_id: null,
  hoat_dong: true,
  ma_cham_cong: '',
  ngay_sinh: null,
  gioi_tinh: '',
  dia_chi: '',
  khu_vuc: '',
  phuong_xa: '',
  facebook: '',
  co_anh: false,
  anh_ban: '',
};
/** Ô thêm sau chỉ gửi khi vừa đổi, để người không được xem căn cước, tài khoản không vô tình xóa mất. */
const noiDungGui = (b: FormNv, dau: FormNv) => ({
  ...Object.fromEntries(O_CU.map((k) => [k, b[k]])),
  ngay_vao: b.ngay_vao || null,
  nguoi_dung_id: b.nguoi_dung_id || null,
  ...Object.fromEntries(O_MOI.filter((k) => b[k] !== dau[k]).map((k) => [k, b[k]])),
  ...(b.anh === undefined ? {} : { anh: b.anh }),
});

type OChu = 'ma' | 'ten' | 'sdt' | 'email' | 'phong_ban' | 'chuc_danh' | 'ma_cham_cong' | 'cccd' | 'dia_chi' | 'facebook' | 'so_tai_khoan' | 'chu_tai_khoan'; // biome-ignore format: gọn
type VeO = (k: OChu, ten: string, them?: object) => ReactNode;
function ThongTinThem({ b, doi, o, anhCu }: { b: FormNv; doi: (v: Partial<FormNv>) => void; o: VeO; anhCu: string }) {
  const luong = useCo()('luong.xem');
  const nganHang = useId();
  return (
    <>
      <div className="luoi2">
        {o('ma_cham_cong', 'Mã chấm công', { placeholder: 'Mã trên máy chấm công' })}
        <O ten="Ngày sinh">
          <input type="date" min="1900-01-01" max={ngayVN()} value={b.ngay_sinh ?? ''} onChange={(e) => doi({ ngay_sinh: e.target.value || null })} />
        </O>
        <O ten="Giới tính">
          <select value={b.gioi_tinh} onChange={(e) => doi({ gioi_tinh: e.target.value })}>
            <option value="">Chưa ghi</option>
            <option value="nam">Nam</option>
            <option value="nu">Nữ</option>
          </select>
        </O>
        {o('dia_chi', 'Địa chỉ')}
        <OKhuVuc gt={b} doi={doi} />
        {o('facebook', 'Facebook')}
        {luong && (
          <>
            {o('cccd', 'Số căn cước', { inputMode: 'numeric' })}
            {o('so_tai_khoan', 'Số tài khoản nhận lương')}
            <O ten="Ngân hàng">
              <input value={b.ngan_hang} maxLength={100} list={nganHang} onChange={(e) => doi({ ngan_hang: e.target.value })} />
              <datalist id={nganHang}>
                {[...new Set(Object.values(NGAN_HANG))].map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </O>
            {o('chu_tai_khoan', 'Chủ tài khoản')}
          </>
        )}
      </div>
      {!luong && <p className="mo sat">Số căn cước và tài khoản nhận lương chỉ người được xem lương mới thấy và sửa được.</p>}
      <OAnh ten="Ảnh nhân viên" cu={anhCu} gt={b.anh} doi={(anh) => doi({ anh })} />
    </>
  );
}

function FormHoSo({ cu, dong, xong }: { cu: HoSoNhap; dong: () => void; xong: () => void }) {
  const co = useCo();
  const toi = useToi();
  const nd = useDanhMuc<MaTen[]>('/api/nguoi-dung/ten');
  const [dau] = useState<FormNv>({
    ...cu,
    cccd: cu.cccd ?? '',
    so_tai_khoan: cu.so_tai_khoan ?? '',
    ngan_hang: cu.ngan_hang ?? '',
    chu_tai_khoan: cu.chu_tai_khoan ?? '',
    chi_nhanh: cu.chi_nhanh.length ? cu.chi_nhanh : [cu.chi_nhanh_id],
  });
  const [b, dat] = useState(dau);
  const doi = (o: Partial<FormNv>) => dat((x) => ({ ...x, ...o }));
  const l = useLenh();
  const nghi = useHoiLai('con_luong', 'Vẫn chuyển Đã nghỉ', () => (bao('Đã lưu hồ sơ'), xong()));
  const o: VeO = (k, ten, them) => (
    <O ten={ten} bat={k === 'ten'}>
      <input value={b[k]} onChange={(e) => doi({ [k]: e.target.value })} {...them} />
    </O>
  );
  const khoaTk = !!cu.id && !co('luong.xem');
  if (nghi.hoi) return nghi.hoi;
  return (
    <Hop
      rong
      ten={cu.id ? `Sửa ${cu.ten}` : 'Thêm nhân viên'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.ten.trim()}
          onClick={() =>
            l.chay(async () => {
              const hs = noiDungGui(b, dau);
              await nghi.ghi((dongY) =>
                goi(cu.id ? 'PUT' : 'POST', `/api/nhan-vien${cu.id ? `/${cu.id}` : ''}`, { ...hs, ...(dongY ? { van_nghi: true } : {}) }),
              );
            })
          }
        >
          Lưu
        </button>
      }
    >
      <div className="luoi2">
        {o('ten', 'Tên nhân viên')}
        {o('ma', 'Mã nhân viên', { placeholder: 'Để trống thì tự sinh' })}
        {o('sdt', 'Điện thoại')}
        {o('email', 'Email')}
        {o('phong_ban', 'Phòng ban')}
        {o('chuc_danh', 'Chức danh')}
        <O ten="Ngày vào làm">
          <input type="date" value={b.ngay_vao ?? ''} onChange={(e) => doi({ ngay_vao: e.target.value })} />
        </O>
        <O ten="Tài khoản đăng nhập, để tính hoa hồng bán hàng">
          <select
            value={b.nguoi_dung_id ?? ''}
            disabled={khoaTk}
            title={khoaTk ? 'Chỉ người được xem lương mới đổi được' : undefined}
            onChange={(e) => doi({ nguoi_dung_id: e.target.value })}
          >
            <option value="">Không có</option>
            {b.nguoi_dung_id && !nd?.some((n) => n.id === b.nguoi_dung_id) && (
              <option value={b.nguoi_dung_id}>{cu.ten_dang_nhap ?? 'Tài khoản đang gắn'}</option>
            )}
            {nd?.map((n) => (
              <option key={n.id} value={n.id}>
                {n.ten}
              </option>
            ))}
          </select>
        </O>
        <O ten="Chi nhánh trả lương">
          <select
            value={b.chi_nhanh_id}
            onChange={(e) => doi({ chi_nhanh_id: e.target.value, chi_nhanh: [...new Set([...b.chi_nhanh, e.target.value])] })}
          >
            {toi.chi_nhanh.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ten}
              </option>
            ))}
          </select>
        </O>
      </div>
      {toi.chi_nhanh.length > 1 && (
        <fieldset className="o-nhom">
          <legend>Làm việc ở chi nhánh</legend>
          {toi.chi_nhanh.map((c) => (
            <Tich
              key={c.id}
              ten={c.ten}
              khoa={c.id === b.chi_nhanh_id}
              co={b.chi_nhanh.includes(c.id)}
              doi={(v) => doi({ chi_nhanh: v ? [...b.chi_nhanh, c.id] : b.chi_nhanh.filter((x) => x !== c.id) })}
            />
          ))}
        </fieldset>
      )}
      <O ten="Ghi chú">
        <textarea value={b.ghi_chu} onChange={(e) => doi({ ghi_chu: e.target.value })} />
      </O>
      <details className="o-nhom">
        <summary>Thông tin thêm</summary>
        <div className="cot">
          <ThongTinThem b={b} doi={doi} o={o} anhCu={anhNv(cu as NhanVien)} />
        </div>
      </details>
      {cu.id && <Tich ten="Đang làm việc" co={b.hoat_dong} doi={(v) => doi({ hoat_dong: v })} />}
    </Hop>
  );
}
