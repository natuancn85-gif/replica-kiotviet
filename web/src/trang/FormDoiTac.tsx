import { Plus, X } from 'lucide-react';
import { type ReactNode, useId, useRef, useState } from 'react';
import { cauThieu, oConThieu } from '../../../shared/ho-so.ts';
import type { DoiTac, MaTen, NoiNhan, XuatHd } from '../../../shared/kieu.ts';
import { gui, LoiApi, ngayVN, oVuaDoi, sua, useTai } from '../api.ts';
import { bao, baoLoi, Hop, O, OSo, Tich, useCo, useLenh, useToi } from '../ui.tsx';
import type { NhomKhachDong } from './NhomKhach.tsx';
import { OAnh } from './OAnh.tsx';
import { OKhuVuc, ONguoi } from './OChung.tsx';

export type LoaiDoiTac = 'khach' | 'ncc' | 'giao_hang';
export const TEN_DOI_TAC = { khach: 'khách hàng', ncc: 'nhà cung cấp', giao_hang: 'bên giao hàng' };
export const anhDoiTac = (d: Pick<DoiTac, 'id' | 'co_anh' | 'anh_ban'>) => (d.co_anh ? `/api/doi-tac/${d.id}/anh?v=${d.anh_ban}` : '');

/** Hồ sơ vừa thêm hoặc vừa sửa: chưa kèm mức giảm, bảng giá của nhóm và tổng mua. */
export type HoSoDoiTac = Omit<DoiTac, 'loai' | 'nhom_giam' | 'nhom_bang_gia' | 'tong_mua'> & { loai: LoaiDoiTac };
const O_CU = ['loai', 'ma', 'ten', 'sdt', 'dia_chi', 'email', 'ma_so_thue', 'nhom', 'ghi_chu', 'hoat_dong', 'no_toi_da'] as const;
const O_MOI = ['sdt2', 'ngay_sinh', 'gioi_tinh', 'facebook', 'khu_vuc', 'phuong_xa', 'loai_khach', 'ten_cong_ty', 'cccd', 'phu_trach_id', 'nhom_phu', 'xuat_hd', 'dia_chi_khac'] as const; // biome-ignore format: gọn
type FormDt = Pick<HoSoDoiTac, (typeof O_CU)[number] | (typeof O_MOI)[number]> & { anh?: string };
type OChu = 'ma' | 'ten' | 'sdt' | 'sdt2' | 'dia_chi' | 'email' | 'facebook' | 'ma_so_thue' | 'ten_cong_ty' | 'cccd' | 'nhom' | 'ghi_chu';
const TRONG: Omit<FormDt, 'loai'> = {
  ma: '', ten: '', sdt: '', dia_chi: '', email: '', ma_so_thue: '', nhom: '', ghi_chu: '', hoat_dong: true, no_toi_da: 0,
  sdt2: '', ngay_sinh: null, gioi_tinh: '', facebook: '', khu_vuc: '', phuong_xa: '', loai_khach: 'ca_nhan', ten_cong_ty: '', cccd: '',
  phu_trach_id: null, nhom_phu: [], xuat_hd: {}, dia_chi_khac: [],
}; // biome-ignore format: gọn
/** Những ô bắt buộc nằm trong phần gập. */
const TRONG_PHAN_GAP = ['khu_vuc', 'ngay_sinh', 'gioi_tinh', 'email'];
const NOI_MOI: NoiNhan = { ten: '', sdt: '', dia_chi: '', khu_vuc: '', phuong_xa: '' };

type Doi = (o: Partial<FormDt>) => void;
interface PhanForm {
  b: FormDt;
  doi: Doi;
  o: (k: OChu, ten: string, them?: object) => ReactNode;
  canCo: (k: string) => boolean;
}

function Gap({ ten, mo, datMo, children }: { ten: string; mo: boolean; datMo: (v: boolean) => void; children: ReactNode }) {
  return (
    <details className="o-nhom" open={mo} onToggle={(e) => datMo(e.currentTarget.open)}>
      <summary>{ten}</summary>
      <div className="cot">{children}</div>
    </details>
  );
}

function NhomThem({ ds, goiY, doi }: { ds: string[]; goiY: string[]; doi: (v: string[]) => void }) {
  const [moi, dat] = useState('');
  const danhSach = useId();
  const them = () => {
    const t = moi.trim();
    if (t && !ds.includes(t)) doi([...ds, t]);
    dat('');
  };
  return (
    <div className="cot" style={{ gap: 6 }}>
      <O ten="Nhóm thêm">
        <input
          value={moi}
          maxLength={100}
          list={danhSach}
          placeholder="Gõ tên nhóm rồi bấm Enter"
          onChange={(e) => dat(e.target.value)}
          onBlur={them}
          onKeyDown={(e) => e.key === 'Enter' && moi.trim() && (e.preventDefault(), them())}
        />
        <datalist id={danhSach}>
          {goiY
            .filter((n) => !ds.includes(n))
            .map((n) => (
              <option key={n} value={n} />
            ))}
        </datalist>
      </O>
      {ds.length > 0 && (
        <div className="hang-nut">
          {ds.map((n) => (
            <button key={n} type="button" className="nut" aria-label={`Bỏ nhóm ${n}`} onClick={() => doi(ds.filter((x) => x !== n))}>
              {n}
              <X size={14} />
            </button>
          ))}
        </div>
      )}
      <span className="mo nho">Nhóm thêm chỉ để lọc và xem. Giảm giá, bảng giá vẫn theo ô Nhóm ở trên.</span>
    </div>
  );
}

function ThongTinThem({ b, doi, o, canCo, anhCu, nhom, khoaNo }: PhanForm & { anhCu: string; nhom: string[]; khoaNo: boolean }) {
  const khach = b.loai === 'khach';
  if (b.loai === 'giao_hang')
    return (
      <div className="luoi2">
        {o('email', 'Email')}
        {o('ma_so_thue', 'Mã số thuế')}
        {o('ma', 'Mã', { placeholder: 'Để trống thì tự sinh' })}
        {o('ghi_chu', 'Ghi chú')}
      </div>
    );
  return (
    <>
      <div className="luoi2">
        {o('sdt2', 'Điện thoại 2', { inputMode: 'tel' })}
        {o('email', 'Email')}
        <OKhuVuc gt={b} doi={doi} bat={canCo('khu_vuc')} />
        {khach && (
          <>
            <O ten="Ngày sinh" bat={canCo('ngay_sinh')}>
              <input
                type="date"
                name="ngay_sinh"
                min="1900-01-01"
                max={ngayVN()}
                value={b.ngay_sinh ?? ''}
                onChange={(e) => doi({ ngay_sinh: e.target.value || null })}
              />
            </O>
            <O ten="Giới tính" bat={canCo('gioi_tinh')}>
              <select name="gioi_tinh" value={b.gioi_tinh} onChange={(e) => doi({ gioi_tinh: e.target.value })}>
                <option value="">Chưa ghi</option>
                <option value="nam">Nam</option>
                <option value="nu">Nữ</option>
              </select>
            </O>
            {o('facebook', 'Facebook')}
            <O ten="Loại khách">
              <select value={b.loai_khach} onChange={(e) => doi({ loai_khach: e.target.value })}>
                <option value="ca_nhan">Cá nhân</option>
                <option value="cong_ty">Công ty</option>
              </select>
            </O>
          </>
        )}
        {o('ten_cong_ty', 'Tên công ty')}
        {o('ma_so_thue', 'Mã số thuế')}
        {o('cccd', 'Số căn cước', { inputMode: 'numeric' })}
        {khach && <ONguoi ten="Người phụ trách" gt={b.phu_trach_id ?? ''} trong="Chưa giao cho ai" doi={(id) => doi({ phu_trach_id: id || null })} />}
        {o('ma', 'Mã', { placeholder: 'Để trống thì tự sinh' })}
        {o('ghi_chu', 'Ghi chú')}
        {khach && (
          <O ten="Nợ tối đa, để 0 nếu không giới hạn">
            <OSo
              gt={b.no_toi_da}
              toiDa={1e12}
              disabled={khoaNo}
              title={khoaNo ? 'Chỉ người được điều chỉnh công nợ mới đổi được hạn mức' : undefined}
              doi={(no_toi_da) => doi({ no_toi_da })}
            />
          </O>
        )}
      </div>
      {khach && <NhomThem ds={b.nhom_phu} goiY={nhom.filter((n) => n !== b.nhom)} doi={(nhom_phu) => doi({ nhom_phu })} />}
      <OAnh ten={khach ? 'Ảnh khách' : 'Ảnh nhà cung cấp'} cu={anhCu} gt={b.anh} doi={(anh) => doi({ anh })} />
    </>
  );
}

const O_HD: [keyof XuatHd, string, object?][] = [
  ['ten_nguoi_mua', 'Tên người mua'],
  ['ten_cong_ty', 'Tên công ty trên hóa đơn'],
  ['ma_so_thue', 'Mã số thuế trên hóa đơn'],
  ['dia_chi', 'Địa chỉ xuất hóa đơn'],
  ['cccd', 'Số căn cước người mua', { inputMode: 'numeric' }],
  ['ho_chieu', 'Số hộ chiếu'],
  ['email', 'Email nhận hóa đơn'],
  ['sdt', 'Số điện thoại xuất hóa đơn', { inputMode: 'tel' }],
  ['ngan_hang', 'Ngân hàng'],
  ['so_tai_khoan', 'Số tài khoản'],
];
function ThongTinHoaDon({ hd, doi }: { hd: XuatHd; doi: (v: XuatHd) => void }) {
  return (
    <>
      <span className="mo nho">Chỉ ghi khi hóa đơn cần thông tin khác với hồ sơ.</span>
      <div className="luoi2">
        {O_HD.map(([k, ten, them]) => (
          <O key={k} ten={ten}>
            <input value={hd[k] ?? ''} onChange={(e) => doi({ ...hd, [k]: e.target.value })} {...them} />
          </O>
        ))}
        <OKhuVuc gt={{ khu_vuc: hd.khu_vuc ?? '', phuong_xa: hd.phuong_xa ?? '' }} doi={(v) => doi({ ...hd, ...v })} />
      </div>
    </>
  );
}

function NoiNhanHang({ ds, doi }: { ds: NoiNhan[]; doi: (v: NoiNhan[]) => void }) {
  const o = (i: number, k: 'ten' | 'sdt' | 'dia_chi', ten: string, bat = false) => (
    <O ten={ten} bat={bat}>
      <input value={ds[i]![k]} onChange={(e) => doi(ds.map((n, j) => (j === i ? { ...n, [k]: e.target.value } : n)))} />
    </O>
  );
  return (
    <>
      {ds.map((n, i) => (
        <fieldset key={i} className="o-nhom">
          <legend>Nơi nhận {i + 1}</legend>
          <div className="luoi2">
            {o(i, 'dia_chi', 'Địa chỉ nhận hàng', true)}
            {o(i, 'ten', 'Người nhận')}
            {o(i, 'sdt', 'Điện thoại người nhận')}
            <OKhuVuc gt={n} doi={(v) => doi(ds.map((x, j) => (j === i ? v : x)))} />
          </div>
          <button type="button" className="nut nguy" style={{ marginTop: 10 }} onClick={() => doi(ds.filter((_, j) => j !== i))}>
            Bỏ nơi nhận {i + 1}
          </button>
        </fieldset>
      ))}
      <div>
        <button type="button" className="nut" disabled={ds.length >= 20} onClick={() => doi([...ds, NOI_MOI])}>
          <Plus size={16} />
          Thêm nơi nhận
        </button>
      </div>
    </>
  );
}

/** Ô thêm sau chỉ gửi khi người dùng vừa đổi: máy khác vừa sửa ô khác thì không bị đè mất. */
function noiDungGui(b: FormDt, dau: FormDt) {
  const noi = b.dia_chi_khac.filter((n) => Object.values(n).some((v) => v.trim()));
  const s = { ...b, dia_chi_khac: noi };
  const cu: readonly string[] = O_CU;
  return Object.fromEntries(
    Object.entries(s).filter(([k, v]) => cu.includes(k) || (v !== undefined && JSON.stringify(v) !== JSON.stringify(dau[k as keyof FormDt]))),
  );
}

export function FormDoiTac({
  loai,
  cu,
  tenSan = '',
  dong,
  xong,
}: {
  loai: LoaiDoiTac;
  cu?: HoSoDoiTac;
  tenSan?: string;
  dong: () => void;
  xong: (d: HoSoDoiTac) => void;
}) {
  // Ở quầy, chữ đang tìm được chuyển thẳng vào đây: toàn số thì là số điện thoại.
  const laSo = /^[\d .+-]*\d[\d .+-]*$/.test(tenSan);
  const [dau] = useState<FormDt>(() => {
    const goc: FormDt = { ...TRONG, loai, ...(laSo ? { sdt: tenSan } : { ten: tenSan }) };
    return cu ? { ...goc, ...(Object.fromEntries([...O_CU, ...O_MOI].map((k) => [k, cu[k] ?? goc[k]])) as unknown as FormDt) } : goc;
  });
  const [b, dat] = useState(dau);
  const doi: Doi = (o) => dat((x) => ({ ...x, ...o }));
  const khach = loai === 'khach';
  const { data: nhom } = useTai<NhomKhachDong[]>(khach ? '/api/nhom-khach' : null);
  const { data: nhomNcc } = useTai<MaTen[]>(loai === 'ncc' ? '/api/nhom-ncc' : null);
  const co = useCo();
  const batBuoc: string[] = useToi().thiet_lap.khach_bat_buoc;
  const canCo = (k: string) => khach && b.hoat_dong && batBuoc.includes(k);
  const duocGiam = co('ban.giam_gia');
  const coGiam = (n: NhomKhachDong) => Number(n.giam) > 0 || !!n.bang_gia_id;
  const [zalo, datZalo] = useState(false);
  const coThem = !!(dau.email || dau.ma_so_thue || dau.ghi_chu || dau.no_toi_da);
  const [mo, datMo] = useState({ them: coThem || (khach && oConThieu(batBuoc, dau).some((k) => TRONG_PHAN_GAP.includes(k))), hd: false, noi: false });
  const form = useId();
  const khung = useRef<HTMLFormElement>(null);
  const l = useLenh();
  const o: PhanForm['o'] = (k, ten, them = {}) => (
    <O ten={ten} bat={k === 'ten' || canCo(k)}>
      <input name={k} value={b[k]} onChange={(e) => doi({ [k]: e.target.value })} {...them} />
    </O>
  );
  /** Ô còn thiếu có thể đang nằm trong phần gập: mở ra và đưa con trỏ tới đó. */
  const chiOThieu = (thieu: string[]) => {
    if (thieu.some((k) => TRONG_PHAN_GAP.includes(k))) datMo((m) => ({ ...m, them: true }));
    setTimeout(() => {
      const oDau = khung.current?.querySelector<HTMLElement>(`[name="${thieu[0]}"]`);
      oDau?.focus();
      oDau?.scrollIntoView({ block: 'center' });
    });
  };
  const ghi = async () => {
    const thieu = khach && b.hoat_dong ? oConThieu(batBuoc, b) : [];
    if (thieu.length) throw new LoiApi(400, cauThieu(thieu), { thieu });
    const goi = noiDungGui(b, dau);
    if (!cu) {
      const r = await gui<HoSoDoiTac>('/api/doi-tac', goi);
      bao(`Đã thêm ${b.ten}`);
      // Khách đã thêm xong; ghi đồng ý mà hỏng thì chỉ báo, không để người dùng bấm Lưu lần nữa thành hai khách.
      if (zalo && b.sdt.trim()) await sua(`/api/zalo/khach/${r.id}/dong-y`, { dong_y: true }).catch(baoLoi);
      return xong(r);
    }
    const { hoi_lai_zalo } = await sua<{ hoi_lai_zalo: boolean }>(`/api/doi-tac/${cu.id}`, { ...goi, vua_doi: oVuaDoi(dau, b) });
    bao(hoi_lai_zalo ? 'Đã lưu. Số điện thoại đã đổi, hãy hỏi lại khách có nhận tin Zalo không' : 'Đã lưu');
    const { anh: _, ...moi } = b;
    xong({ ...cu, ...moi });
  };
  const luu = () =>
    l.chay(() =>
      ghi().catch((e: unknown) => {
        const thieu = e instanceof LoiApi ? e.kem?.thieu : undefined;
        if (Array.isArray(thieu)) chiOThieu(thieu.map(String));
        throw e;
      }),
    );
  const phan = { b, doi, o, canCo };
  const tenNhom = (khach ? nhom?.filter((n) => duocGiam || !coGiam(n)) : nhomNcc)?.map((n) => n.ten) ?? [];
  return (
    <Hop
      ten={`${cu ? 'Sửa' : 'Thêm'} ${TEN_DOI_TAC[loai]}`}
      dong={dong}
      duoi={
        <button type="submit" form={form} className="nut chinh" disabled={l.dang || !b.ten.trim()}>
          Lưu
        </button>
      }
    >
      <form id={form} ref={khung} className="cot" onSubmit={(e) => (e.preventDefault(), void luu())}>
        <div className="luoi2">
          {o('ten', 'Tên')}
          {o('sdt', 'Số điện thoại', { inputMode: 'tel' })}
          {o('dia_chi', 'Địa chỉ')}
          {o('nhom', loai === 'ncc' ? 'Nhóm nhà cung cấp' : 'Nhóm', { list: 'ds-nhom' })}
        </div>
        {khach && !cu && (
          <Tich
            ten={`Khách đồng ý nhận tin Zalo${b.sdt.trim() ? '' : ', cần có số điện thoại'}`}
            co={zalo && !!b.sdt.trim()}
            khoa={!b.sdt.trim()}
            doi={datZalo}
          />
        )}
        <Gap ten="Thông tin thêm" mo={mo.them} datMo={(them) => datMo((m) => ({ ...m, them }))}>
          <ThongTinThem {...phan} anhCu={cu ? anhDoiTac(cu) : ''} nhom={nhom?.map((n) => n.ten) ?? []} khoaNo={!!cu && !co('no.dieu_chinh')} />
        </Gap>
        {khach && (
          <>
            <Gap ten="Thông tin xuất hóa đơn" mo={mo.hd} datMo={(hd) => datMo((m) => ({ ...m, hd }))}>
              <ThongTinHoaDon hd={b.xuat_hd} doi={(xuat_hd) => doi({ xuat_hd })} />
            </Gap>
            <Gap
              ten={`Nơi nhận hàng khác${b.dia_chi_khac.length ? `, đã ghi ${b.dia_chi_khac.length} nơi` : ''}`}
              mo={mo.noi}
              datMo={(noi) => datMo((m) => ({ ...m, noi }))}
            >
              <NoiNhanHang ds={b.dia_chi_khac} doi={(dia_chi_khac) => doi({ dia_chi_khac })} />
            </Gap>
          </>
        )}
        <datalist id="ds-nhom">
          {tenNhom.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </form>
      {khach && !duocGiam && nhom?.some(coGiam) && (
        <p className="mo">Nhóm được giảm giá không có trong gợi ý. Muốn xếp khách vào nhóm đó hãy nhờ người có quyền giảm giá.</p>
      )}
      {cu && <Tich ten="Đang giao dịch" co={b.hoat_dong} doi={(v) => doi({ hoat_dong: v })} />}
    </Hop>
  );
}
