import { ChevronLeft, ChevronRight, FileUp, Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { LoaiCong, MucLuong } from '../../../shared/cong.ts';
import type { MaTen } from '../../../shared/kieu.ts';
import { boDau, locTen } from '../../../shared/tinh.ts';
import { bo, goi, gui, LoiApi, ngayVN, soLe, sua, useTai, vnd } from '../api.ts';
import { docExcel, taiExcel } from '../excel.ts';
import { bao, baoLoi, Cuon, Hop, MucCon, O, OSo, OTim, Tich, the, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { HoaHong, LOAI_LUONG, Luong } from './Luong.tsx';

/** Các ô của hồ sơ sửa được trên màn hình. Hồ sơ đang thêm thì chưa có mã dòng. */
interface HoSoNhap {
  id?: string;
  ma: string;
  ten: string;
  sdt: string;
  email: string;
  phong_ban: string;
  chuc_danh: string;
  ghi_chu: string;
  ngay_vao: string | null;
  chi_nhanh_id: string;
  chi_nhanh: string[];
  nguoi_dung_id: string | null;
  hoat_dong: boolean;
  ten_dang_nhap?: string | null;
}
interface MucCuaNguoi extends MucLuong {
  bang_hoa_hong_id: string | null;
}
type CoMuc = MaTen & MucCuaNguoi;
/** Các ô tiền lương, trừ cách tính, bị giấu với người không có quyền xem lương. */
type HoSoNv = HoSoNhap & { id: string; loai_luong: MucLuong['loai_luong'] } & Partial<Omit<MucCuaNguoi, 'loai_luong'>>;
const coMuc = (n: HoSoNv): n is HoSoNv & CoMuc => n.muc_luong !== undefined;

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
type NguoiLich = MaTen & { chuc_danh: string };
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

/** Máy chủ từ chối kèm cờ `co` thì hỏi lại; đồng ý thì gửi lại đúng lệnh đó kèm lời xác nhận. */
function useHoiLai(co: string, nut: string, xong: () => void) {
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

const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const cong = (d: string, n: number) => new Date(Date.parse(d) + n * 86400_000).toISOString().slice(0, 10);
const vn = (d: string) => d.split('-').reverse().join('/');

export function NhanVien() {
  const tab = useParams().tab!;
  const co = useCo();
  const luong = co('luong.xem');
  const [thang, datThang] = useState(ngayVN().slice(0, 7));
  const oThang = (
    <input type="month" aria-label="Tháng" style={{ width: 'auto' }} value={thang} onChange={(e) => e.target.value && datThang(e.target.value)} />
  );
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
                    ['luong', 'Bảng lương'],
                  ],
                ] as [string, [string, string][]],
              ]
            : []),
        ]}
      >
        {tab === 'ho-so' ? (
          <HoSo />
        ) : tab === 'lich' ? (
          <Lich />
        ) : tab === 'ca' ? (
          <Ca />
        ) : tab === 'cham-cong' ? (
          <ChamCong key={thang} thang={thang} oThang={oThang} />
        ) : tab === 'hoa-hong' && luong ? (
          <HoaHong />
        ) : tab === 'luong' && luong ? (
          <Luong thang={thang} oThang={oThang} />
        ) : (
          <p className="loi">Không có trang này.</p>
        )}
      </MucCon>
    </main>
  );
}

// ---------------------------------------------------------------- hồ sơ
const COT_FILE: [string, string][] = [
  ['ma', 'Mã nhân viên'],
  ['ten', 'Tên nhân viên'],
  ['sdt', 'Điện thoại'],
  ['phong_ban', 'Phòng ban'],
  ['chuc_danh', 'Chức danh'],
  ['email', 'Email'],
];
function HoSo() {
  const co = useCo();
  const toi = useToi();
  const { data, loi, lai } = useTai<HoSoNv[]>('/api/nhan-vien');
  const [q, datQ] = useState('');
  const [tt, datTt] = useState('lam');
  const [b, dat] = useState<HoSoNhap | null>(null);
  const [muc, datMuc] = useState<CoMuc | null>(null);
  const [xoa, datXoa] = useState<MaTen | null>(null);
  const l = useLenh();
  const suaDuoc = co('cham_cong.sua');
  const luong = co('luong.xem');
  const ds = data?.filter(
    (n) => (tt === 'tat_ca' || n.hoat_dong === (tt === 'lam')) && boDau(`${n.ma} ${n.ten} ${n.sdt} ${n.phong_ban} ${n.chuc_danh}`).includes(boDau(q)),
  );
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
            <button
              type="button"
              className="nut chinh"
              onClick={() =>
                dat({
                  ma: '',
                  ten: '',
                  sdt: '',
                  email: '',
                  phong_ban: '',
                  chuc_danh: '',
                  ghi_chu: '',
                  ngay_vao: ngayVN(),
                  chi_nhanh_id: toi.chi_nhanh[0]!.id,
                  chi_nhanh: [],
                  nguoi_dung_id: null,
                  hoat_dong: true,
                })
              }
            >
              <Plus size={16} />
              Thêm nhân viên
            </button>
          </span>
        )}
      </div>
      {loi && <p className="loi">{loi}</p>}
      <Cuon>
        <table className="the-dt">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên</th>
              <th>Điện thoại</th>
              <th>Phòng ban, chức danh</th>
              <th>Đăng nhập</th>
              {luong && <th className="so">Lương chính</th>}
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {ds?.map((n) => (
              <tr key={n.id}>
                <td data-ten="Mã">{n.ma}</td>
                <td data-ten="Tên">
                  <b>{n.ten}</b>
                  {n.ngay_vao && <div className="mo nho">Vào làm {vn(n.ngay_vao)}</div>}
                </td>
                <td data-ten="Điện thoại">{n.sdt}</td>
                <td data-ten="Phòng ban, chức danh">{[n.phong_ban, n.chuc_danh].filter(Boolean).join(', ')}</td>
                <td data-ten="Đăng nhập">{n.ten_dang_nhap ?? <span className="mo">Không có</span>}</td>
                {luong && (
                  <td className="so" data-ten="Lương chính">
                    {n.muc_luong ? (
                      <>
                        {vnd(n.muc_luong)}
                        <div className="mo nho">{LOAI_LUONG[n.loai_luong]![1]}</div>
                      </>
                    ) : (
                      <span className="mo">Chưa đặt</span>
                    )}
                  </td>
                )}
                <td data-ten="Trạng thái">{the(n.hoat_dong ? ['Đang làm', 'xanh'] : ['Đã nghỉ', 'do'])}</td>
                <td className="ca-dong">
                  <span className="hang-nut mot-hang">
                    {suaDuoc && (
                      <button type="button" className="nut" onClick={() => dat(n)}>
                        Sửa
                      </button>
                    )}
                    {luong && coMuc(n) && (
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
            ))}
          </tbody>
        </table>
        {ds?.length === 0 && <div className="trong-rong">Không có nhân viên nào khớp</div>}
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

function FormHoSo({ cu, dong, xong }: { cu: HoSoNhap; dong: () => void; xong: () => void }) {
  const co = useCo();
  const toi = useToi();
  const nd = useTai<MaTen[]>('/api/nguoi-dung/ten').data;
  const [b, dat] = useState<HoSoNhap>({ ...cu, chi_nhanh: cu.chi_nhanh.length ? cu.chi_nhanh : [cu.chi_nhanh_id] });
  const l = useLenh();
  const nghi = useHoiLai('con_luong', 'Vẫn chuyển Đã nghỉ', () => (bao('Đã lưu hồ sơ'), xong()));
  const chu = (k: 'ma' | 'ten' | 'sdt' | 'email' | 'phong_ban' | 'chuc_danh', ten: string, bat = false) => (
    <O ten={ten} bat={bat}>
      <input value={b[k]} placeholder={k === 'ma' ? 'Để trống thì tự sinh' : ''} onChange={(e) => dat({ ...b, [k]: e.target.value })} />
    </O>
  );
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
              const { ma, ten, sdt, email, phong_ban, chuc_danh, ghi_chu, ngay_vao, chi_nhanh_id, chi_nhanh, nguoi_dung_id, hoat_dong } = b;
              const hs = {
                ma,
                ten,
                sdt,
                email,
                phong_ban,
                chuc_danh,
                ghi_chu,
                ngay_vao: ngay_vao || null,
                chi_nhanh_id,
                chi_nhanh,
                nguoi_dung_id: nguoi_dung_id || null,
                hoat_dong,
              };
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
        {chu('ten', 'Tên nhân viên', true)}
        {chu('ma', 'Mã nhân viên')}
        {chu('sdt', 'Điện thoại')}
        {chu('email', 'Email')}
        {chu('phong_ban', 'Phòng ban')}
        {chu('chuc_danh', 'Chức danh')}
        <O ten="Ngày vào làm">
          <input type="date" value={b.ngay_vao ?? ''} onChange={(e) => dat({ ...b, ngay_vao: e.target.value })} />
        </O>
        <O ten="Tài khoản đăng nhập, để tính hoa hồng bán hàng">
          <select
            value={b.nguoi_dung_id ?? ''}
            disabled={!!cu.id && !co('luong.xem')}
            title={cu.id && !co('luong.xem') ? 'Chỉ người được xem lương mới đổi được' : undefined}
            onChange={(e) => dat({ ...b, nguoi_dung_id: e.target.value })}
          >
            <option value="">Không có</option>
            {b.nguoi_dung_id && !nd?.some((n) => n.id === b.nguoi_dung_id) && (
              <option value={b.nguoi_dung_id}>{b.ten_dang_nhap ?? 'Tài khoản đang gắn'}</option>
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
            onChange={(e) => dat({ ...b, chi_nhanh_id: e.target.value, chi_nhanh: [...new Set([...b.chi_nhanh, e.target.value])] })}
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
              doi={(v) => dat({ ...b, chi_nhanh: v ? [...b.chi_nhanh, c.id] : b.chi_nhanh.filter((x) => x !== c.id) })}
            />
          ))}
        </fieldset>
      )}
      <O ten="Ghi chú">
        <textarea value={b.ghi_chu} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
      </O>
      {cu.id && <Tich ten="Đang làm việc" co={b.hoat_dong} doi={(v) => dat({ ...b, hoat_dong: v })} />}
    </Hop>
  );
}

type Khoan = { ten: string; kieu: string; so: number };
function DsKhoan({ ten, ds, doi, kieu, mau }: { ten: string; ds: Khoan[]; doi: (d: Khoan[]) => void; kieu: [string, string][]; mau: string }) {
  const s = (i: number, o: Partial<Khoan>) => doi(ds.map((d, j) => (j === i ? { ...d, ...o } : d)));
  return (
    <fieldset className="o-nhom">
      <legend>{ten}</legend>
      <div className="cot" style={{ gap: 8 }}>
        {ds.map((d, i) => (
          <div key={i} className="hang-nut">
            <input
              style={{ flex: '2 1 130px', width: 'auto' }}
              aria-label={`Tên khoản ${ten.toLowerCase()}`}
              placeholder={mau}
              value={d.ten}
              onChange={(e) => s(i, { ten: e.target.value })}
            />
            <select
              style={{ flex: '1 1 140px', width: 'auto' }}
              aria-label={`Cách tính ${d.ten}`}
              value={d.kieu}
              onChange={(e) => s(i, { kieu: e.target.value })}
            >
              {kieu.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
            <OSo style={{ flex: '1 1 100px', width: 'auto' }} aria-label={`Số tiền ${d.ten}`} gt={d.so} toiDa={1e10} doi={(so) => s(i, { so })} />
            <button type="button" className="nut nguy" aria-label={`Bỏ khoản ${d.ten}`} onClick={() => doi(ds.filter((_, j) => j !== i))}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <div>
          <button type="button" className="nut" onClick={() => doi([...ds, { ten: '', kieu: kieu[0]![0], so: 0 }])}>
            <Plus size={16} />
            Thêm khoản
          </button>
        </div>
      </div>
    </fieldset>
  );
}
interface MucNhap {
  loai_luong: string;
  muc_luong: number;
  he_so_them: number;
  hoa_hong: number;
  bang_hoa_hong_id: string;
  phu_cap: Khoan[];
  giam_tru: Khoan[];
  thuong_muc: MucLuong['thuong_muc'];
}
function FormMuc({ n, dong, xong }: { n: CoMuc; dong: () => void; xong: () => void }) {
  const bang = useTai<MaTen[]>('/api/hoa-hong').data;
  const [b, dat] = useState<MucNhap>({
    loai_luong: n.loai_luong,
    muc_luong: n.muc_luong,
    he_so_them: n.he_so_them,
    hoa_hong: Number(n.hoa_hong),
    bang_hoa_hong_id: n.bang_hoa_hong_id ?? '',
    phu_cap: n.phu_cap,
    giam_tru: n.giam_tru,
    thuong_muc: n.thuong_muc,
  });
  const l = useLenh();
  const du = [...b.phu_cap, ...b.giam_tru].every((k) => k.ten.trim()) && b.thuong_muc.every((t) => t.tu > 0);
  return (
    <Hop
      rong
      ten={`Mức lương: ${n.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !du}
          onClick={() =>
            l.chay(
              async () => (
                await sua(`/api/nhan-vien/${n.id}/muc`, { ...b, bang_hoa_hong_id: b.bang_hoa_hong_id || null }), bao('Đã lưu mức lương'), xong()
              ),
            )
          }
        >
          Lưu mức lương
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Cách tính lương chính">
          <select value={b.loai_luong} onChange={(e) => dat({ ...b, loai_luong: e.target.value })}>
            {Object.entries(LOAI_LUONG).map(([k, [t]]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
        <O ten={`Tiền lương ${LOAI_LUONG[b.loai_luong]![1]}`}>
          <OSo gt={b.muc_luong} toiDa={1e10} doi={(v) => dat({ ...b, muc_luong: v })} />
        </O>
        <O ten="Lương giờ làm thêm (% lương giờ thường)">
          <OSo gt={b.he_so_them} toiDa={500} doi={(v) => dat({ ...b, he_so_them: v })} />
        </O>
        <O ten="Hoa hồng bán hàng">
          <select value={b.bang_hoa_hong_id} onChange={(e) => dat({ ...b, bang_hoa_hong_id: e.target.value })}>
            <option value="">Một mức phần trăm cho mọi hàng</option>
            {bang?.map((h) => (
              <option key={h.id} value={h.id}>
                Theo bảng: {h.ten}
              </option>
            ))}
          </select>
        </O>
        {!b.bang_hoa_hong_id && (
          <O ten="Hoa hồng (% doanh thu)">
            <OSo gt={b.hoa_hong} le={2} toiDa={100} doi={(v) => dat({ ...b, hoa_hong: v })} />
          </O>
        )}
      </div>
      {b.loai_luong === 'ca' && (
        <p className="mo">Chấm đủ công của ca là một ca. Chấm một nửa thì trả nửa ca. Chấm nhiều hơn công của ca vẫn là một ca.</p>
      )}
      <DsKhoan
        ten="Phụ cấp"
        mau="Ăn trưa"
        ds={b.phu_cap}
        doi={(phu_cap) => dat({ ...b, phu_cap })}
        kieu={[
          ['thang', 'Mỗi tháng'],
          ['cong', 'Mỗi ngày công'],
        ]}
      />
      <DsKhoan
        ten="Giảm trừ"
        mau="Đi muộn"
        ds={b.giam_tru}
        doi={(giam_tru) => dat({ ...b, giam_tru })}
        kieu={[
          ['lan_muon', 'Mỗi lần đi muộn, về sớm'],
          ['phut_muon', 'Mỗi phút muộn, sớm'],
          ['thang', 'Mỗi tháng'],
        ]}
      />
      <fieldset className="o-nhom">
        <legend>Thưởng theo doanh thu bán trong tháng</legend>
        <div className="cot" style={{ gap: 8 }}>
          {b.thuong_muc.map((t, i) => {
            const s = (o: Partial<typeof t>) => dat({ ...b, thuong_muc: b.thuong_muc.map((x, j) => (j === i ? { ...x, ...o } : x)) });
            return (
              <div key={i} className="hang-nut">
                Bán từ
                <OSo style={{ width: 130 }} aria-label="Doanh thu từ" gt={t.tu} toiDa={1e12} doi={(tu) => s({ tu })} />
                thưởng
                <OSo style={{ width: 120 }} aria-label="Tiền thưởng" gt={t.thuong} toiDa={1e10} doi={(thuong) => s({ thuong })} />
                <button
                  type="button"
                  className="nut nguy"
                  aria-label="Bỏ mức thưởng"
                  onClick={() => dat({ ...b, thuong_muc: b.thuong_muc.filter((_, j) => j !== i) })}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })}
          <div>
            <button type="button" className="nut" onClick={() => dat({ ...b, thuong_muc: [...b.thuong_muc, { tu: 0, thuong: 0 }] })}>
              <Plus size={16} />
              Thêm mức thưởng
            </button>
          </div>
          {b.thuong_muc.length > 1 && (
            <p className="mo" style={{ margin: 0 }}>
              Chỉ nhận một mức cao nhất đạt được, không cộng dồn.
            </p>
          )}
        </div>
      </fieldset>
    </Hop>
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
          <O ten="Tính mấy công">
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
  const [boQua, datBoQua] = useState('');
  const [trung, datTrung] = useState('');
  const [q, datQ] = useState('');
  const nguoi = locTen(data?.nguoi, q);
  const sangTuan = (n: number) => (datDau(cong(dau, n)), datBoQua(''), datTrung(''));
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
        {co && (
          <span className="hang-nut day">
            <button
              type="button"
              className="nut"
              disabled={l.dang || dau > homNay}
              onClick={() =>
                l.chay(async () => {
                  const r = await gui<{ cham: number; bo_qua: { ten: string; so: number }[] }>('/api/nhan-vien/cham-hang-loat', {
                    tu: dau,
                    den: cuoi,
                  });
                  bao(r.cham ? `Đã chấm đủ công ${r.cham} buổi` : r.bo_qua.length ? 'Không chấm thêm buổi nào' : 'Không còn buổi nào chưa chấm');
                  datBoQua(r.bo_qua.map((n) => `${n.ten} ${n.so} buổi`).join(', '));
                  lai();
                })
              }
            >
              Chấm đủ công cả tuần
            </button>
            <button
              type="button"
              className="nut chinh"
              disabled={!ca?.length}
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
      {boQua && (
        <p role="status" style={{ margin: 0 }}>
          Đã bỏ qua vì ngày đó đã chấm công rồi: <b>{boQua}</b>. Muốn đổi sang chấm theo ca thì bấm vào từng buổi.
        </p>
      )}
      {trung && (
        <p role="status" style={{ margin: 0 }}>
          Chưa xếp vì đã có lịch cùng ca đó ở chi nhánh khác: <b>{trung}</b>.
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
            </tr>
          </thead>
          <tbody>
            {nguoi?.map((n) => (
              <tr key={n.id}>
                <td className="ca-dong">
                  <b>{n.ten}</b>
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
                            className={`buoi ${mau}`}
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
              </tr>
            ))}
          </tbody>
        </table>
        {nguoi?.length === 0 && (
          <div className="trong-rong">{data?.nguoi.length ? 'Không có nhân viên nào khớp' : 'Chi nhánh này chưa có nhân viên'}</div>
        )}
      </Cuon>
      {xep && data && ca && (
        <XepLich
          san={xep}
          nguoi={data.nguoi}
          ca={ca.filter((c) => c.hoat_dong)}
          tuan={ngay}
          dong={() => datXep(null)}
          xong={(t) => (datXep(null), datTrung(t), lai())}
        />
      )}
      {buoi && <ChamBuoi b={buoi} dong={() => datBuoi(null)} xong={() => (datBuoi(null), lai())} />}
    </section>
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
  xong: (trung: string) => void;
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
          onClick={() =>
            l.chay(async () => {
              const r = await gui<{ them: number; trung: { ten: string; chi_nhanh: string; so: number }[] }>('/api/lich-lam', {
                nhan_vien: ng,
                ca_id: caId,
                ngay,
                lap_den: lap || null,
              });
              bao(r.them ? `Đã xếp ${r.them} buổi` : r.trung.length ? 'Chưa xếp được buổi nào' : 'Các buổi này đã có trong lịch');
              xong(r.trung.map((t) => `${t.ten} ${t.so} buổi ở ${t.chi_nhanh}`).join(', '));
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
  const { data, loi, lai } = useTai<{ nguoi: (MaTen & { hoat_dong: boolean })[]; cong: CongNgay[] }>(`/api/nhan-vien/cham-cong?thang=${thang}`);
  const [sua1, datSua] = useState<Record<string, number>>({});
  const l = useLenh();
  const [y, m] = thang.split('-').map(Number) as [number, number];
  const ngay = Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${thang}-${String(i + 1).padStart(2, '0')}`);
  const goc = new Map(data?.cong.map((c) => [`${c.nhan_vien_id}|${c.ngay}`, c]));
  const soCong = (k: string) => sua1[k] ?? goc.get(k)?.cong ?? 0;
  const tong = (n: MaTen, f: 'cong' | 'phut_muon' | 'phut_them') =>
    ngay.reduce((a, d) => a + (f === 'cong' ? soCong(`${n.id}|${d}`) : (goc.get(`${n.id}|${d}`)?.[f] ?? 0)), 0);
  const [q, datQ] = useState('');
  const nguoi = locTen(data?.nguoi, q);
  const hangCho = useRef<Promise<void>>(Promise.resolve());
  const [dangLuu, datDangLuu] = useState(0);
  const [luuTot, datLuuTot] = useState<boolean | null>(null);
  const [hoi, datHoi] = useState<{ cau: string; nut: string; lam: () => Promise<unknown> } | null>(null);
  const bang = useRef<HTMLTableElement>(null);
  const coSo = !!data;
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
                  <b>{n.ten}</b>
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
                        className={`${c >= 1 ? 'du' : c ? 'nua' : ''} ${ca ? 'theo-ca' : ''}`}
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
          <div className="trong-rong">{data?.nguoi.length ? 'Không có nhân viên nào khớp' : 'Chi nhánh này chưa có nhân viên'}</div>
        )}
      </Cuon>
      {hoi && <XacNhan cau={`${hoi.cau}.`} nut={hoi.nut} dong={() => datHoi(null)} lam={hoi.lam} />}
    </section>
  );
}
