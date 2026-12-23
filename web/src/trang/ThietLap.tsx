import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useContext, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { ThietLap as Tl } from '../../../server/ngu-canh.ts';
import type { MaTen } from '../../../shared/kieu.ts';
import { phanTramCua } from '../../../shared/tinh.ts';
import { NGAN_HANG } from '../../../shared/viet-qr.ts';
import { bo, gio, goi, gui, KY, ngayVN, soLe, sua, useTai, vnd } from '../api.ts';
import type { TaiKhoanQuy } from '../qr.ts';
import { Bang, bao, ChonKy, Cuon, Hop, MucCon, O, OSo, OTim, Tich, ToiCtx, the, useCho, useLenh, useToi, XacNhan } from '../ui.tsx';
import { AnNinh, MayChu } from './AnNinh.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { KhachBatBuoc } from './KhachBatBuoc.tsx';
import { KhoanChi, KhoanThu } from './KhoanPhu.tsx';
import { LoaiThuChiTrang } from './LoaiThuChi.tsx';
import { MauInTrang } from './MauIn.tsx';
import { NguoiDung, VaiTro } from './NguoiDung.tsx';
import { OPhamVi, tenPhamVi } from './OChung.tsx';
import { Zalo } from './Zalo.tsx';

/** Biểu mẫu thêm thì chưa có mã. */
type Them<T extends { id: string }> = Omit<T, 'id'> & { id?: string };
interface DongChiNhanh {
  id: string;
  ten: string;
  dia_chi: string;
  sdt: string;
  hoat_dong: boolean;
  khoa_so: string | null;
}
/** Nhóm hàng có mã; thương hiệu, vị trí chỉ là chữ ghi trên hàng. */
interface NhanHang {
  id?: string;
  ten: string;
  so_hang: number;
}
interface DongNhatKy {
  stt: number;
  viec: string;
  mo_ta: string;
  thoi_gian: string;
  chung_tu_id: string | null;
  nguoi: string | null;
  chi_nhanh: string | null;
}

const MUC: [string, [string, string, () => ReactNode][]][] = [
  [
    'Cửa hàng',
    [
      ['cua-hang', 'Thông tin cửa hàng', CuaHang],
      ['chi-nhanh', 'Chi nhánh', ChiNhanh],
      ['khoa-so', 'Khóa sổ', KhoaSo],
      ['tinh-nang', 'Bật, tắt tính năng', TinhNang],
    ],
  ],
  [
    'Người dùng',
    [
      ['nguoi-dung', 'Người dùng', NguoiDung],
      ['vai-tro', 'Phân quyền', VaiTro],
      ['nhat-ky', 'Lịch sử thao tác', NhatKy],
      ['an-ninh', 'An ninh', AnNinh],
    ],
  ],
  [
    'Bán hàng',
    [
      ['ban-hang', 'Cách bán hàng', CachBan],
      ['kenh-ban', 'Kênh bán', KenhBan],
      ['thu-khac', 'Danh mục thu khác', KhoanThu],
      ['khach-bat-buoc', 'Trường bắt buộc của khách', KhachBatBuoc],
      ['tai-khoan', 'Tài khoản ngân hàng', TaiKhoan],
      ['loai-thu-chi', 'Danh mục loại thu chi', LoaiThuChiTrang],
      ['mau-in', 'Mẫu in', MauInTrang],
      ['zalo', 'Nhắn Zalo cho khách', Zalo],
    ],
  ],
  [
    'Hàng hóa',
    [
      ['nhom-hang', 'Nhóm, thương hiệu, vị trí', NhomHang],
      ['bang-gia', 'Bảng giá', BangGiaDs],
      ['chi-phi-nhap', 'Danh mục chi phí nhập', KhoanChi],
    ],
  ],
  ['Nhân viên', [['cham-cong', 'Chấm công, ngày lễ', ChamCong]]],
  ['Máy chủ', [['may-chu', 'Phiên bản, tốc độ', MayChu]]],
];

export default function ThietLap() {
  const tab = useParams().tab ?? 'cua-hang';
  const Trang = MUC.flatMap(([, m]) => m).find(([k]) => k === tab)?.[2];
  return (
    <main className="trang">
      <h1>Thiết lập</h1>
      <MucCon goc="/thiet-lap" dang={tab} ds={MUC.map(([n, m]) => [n, m.map(([k, t]) => [k, t])])}>
        {Trang ? <Trang key={tab} /> : <p className="loi">Không có trang này.</p>}
      </MucCon>
    </main>
  );
}

/** Một phần thiết lập: chỉ gửi các ô của phần đó. */
function useThietLap<K extends keyof Tl>(...k: K[]) {
  const { toi, lai } = useContext(ToiCtx);
  const [b, dat] = useState(() => Object.fromEntries(k.map((x) => [x, toi.thiet_lap[x]])) as Pick<Tl, K>);
  const l = useLenh();
  const nut = (duoc = true) => (
    <div>
      <button
        type="button"
        className="nut chinh"
        disabled={l.dang || !duoc}
        onClick={() => l.chay(async () => (await sua('/api/thiet-lap', b), await lai(), bao('Đã lưu thiết lập')))}
      >
        Lưu thiết lập
      </button>
    </div>
  );
  return { b, dat: (o: Partial<Pick<Tl, K>>) => dat((x) => ({ ...x, ...o })), nut };
}
const Khoi = ({ ten, mo, children }: { ten: string; mo?: string; children: ReactNode }) => (
  <section className="khoi cot" style={{ maxWidth: 860 }}>
    <div>
      <h2 style={{ margin: 0 }}>{ten}</h2>
      {mo && (
        <p className="mo" style={{ margin: '4px 0 0' }}>
          {mo}
        </p>
      )}
    </div>
    {children}
  </section>
);

function CuaHang() {
  const { b, dat, nut } = useThietLap('ten_cua_hang', 'dia_chi', 'sdt', 'loi_cam_on', 'kho_in', 'in_tu_dong', 'in_qr');
  const chu = (k: 'ten_cua_hang' | 'dia_chi' | 'sdt' | 'loi_cam_on', ten: string) => (
    <O ten={ten} bat={k === 'ten_cua_hang'}>
      <input value={b[k]} onChange={(e) => dat({ [k]: e.target.value })} />
    </O>
  );
  return (
    <Khoi ten="Thông tin cửa hàng" mo="Các dòng này in trên đầu và cuối hóa đơn.">
      <div className="luoi2">
        {chu('ten_cua_hang', 'Tên cửa hàng')}
        {chu('sdt', 'Số điện thoại')}
        {chu('dia_chi', 'Địa chỉ')}
        {chu('loi_cam_on', 'Lời cảm ơn cuối hóa đơn')}
        <O ten="Khổ giấy in">
          <select value={b.kho_in} onChange={(e) => dat({ kho_in: e.target.value as Tl['kho_in'] })}>
            <option value="K80">Giấy cuộn 80 mm</option>
            <option value="A5">Giấy A5</option>
          </select>
        </O>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Phiếu in lấy địa chỉ và số điện thoại của chi nhánh lập phiếu, sửa ở mục <Link to="/thiet-lap/chi-nhanh">Chi nhánh</Link>. Chi nhánh nào để
        trống thì phiếu mới lấy địa chỉ, số điện thoại ghi ở đây.
      </p>
      <Tich ten="Tự in hóa đơn sau khi bán" co={b.in_tu_dong} doi={(v) => dat({ in_tu_dong: v })} />
      <Tich ten="In mã QR chuyển khoản khi khách còn thiếu tiền (cần khai tài khoản ngân hàng)" co={b.in_qr} doi={(v) => dat({ in_qr: v })} />
      {nut(!!b.ten_cua_hang.trim())}
    </Khoi>
  );
}

function CachBan() {
  const { b, dat, nut } = useThietLap('cho_ban_am', 'xac_nhan_ban', 'bat_ca', 'han_tra_ngay', 'nhac_han_ngay', 'diem_muc', 'diem_gia');
  return (
    <Khoi ten="Cách bán hàng">
      <Tich ten="Cho bán khi hết hàng, tồn kho sẽ xuống dưới 0" co={b.cho_ban_am} doi={(v) => dat({ cho_ban_am: v })} />
      <Tich ten="Hỏi lại một lần trước khi thanh toán" co={b.xac_nhan_ban} doi={(v) => dat({ xac_nhan_ban: v })} />
      <Tich ten="Dùng ca làm việc: phải mở ca, đếm tiền trong két rồi mới bán được" co={b.bat_ca} doi={(v) => dat({ bat_ca: v })} />
      <div className="luoi2">
        <O ten="Nhận trả hàng trong bao nhiêu ngày, để 0 thì không giới hạn">
          <OSo gt={b.han_tra_ngay} toiDa={3650} doi={(n) => dat({ han_tra_ngay: n })} />
        </O>
        <O ten="Báo trước khi lô hàng hết hạn mấy ngày">
          <OSo gt={b.nhac_han_ngay} toiDa={3650} doi={(n) => dat({ nhac_han_ngay: n })} />
        </O>
        <O ten="Mỗi bao nhiêu đồng được 1 điểm, để 0 thì không tích">
          <OSo gt={b.diem_muc} toiDa={1e9} doi={(n) => dat({ diem_muc: n })} />
        </O>
        <O ten="Một điểm trả được bao nhiêu đồng, để 0 thì không trả bằng điểm">
          <OSo gt={b.diem_gia} toiDa={1e9} doi={(n) => dat({ diem_gia: n })} />
        </O>
      </div>
      {b.diem_muc > 0 && b.diem_gia > 0 && (
        <p className={b.diem_gia >= b.diem_muc ? 'loi' : 'mo'} style={{ margin: 0 }}>
          Khách mua {vnd(b.diem_muc)} đ được giảm {vnd(b.diem_gia)} đ lần sau, bằng {soLe(phanTramCua(b.diem_gia, b.diem_muc, 1))}% tiền hàng.
        </p>
      )}
      {nut()}
    </Khoi>
  );
}

const TINH_NANG = [
  ['dung_dat_hang', 'Đặt hàng', 'Khách đặt trước, đặt cọc, giao sau'],
  ['dung_giao_hang', 'Giao hàng', 'Phiếu giao, thu hộ, đối tác giao hàng'],
  ['dung_khuyen_mai', 'Khuyến mại, voucher', 'Chương trình khuyến mại, voucher, coupon'],
  ['dung_lo', 'Lô, hạn dùng', 'Theo dõi hàng theo số lô và ngày hết hạn'],
  ['dung_serial', 'Serial, IMEI', 'Theo dõi từng chiếc theo số máy'],
  ['dung_san_xuat', 'Sản xuất', 'Ghép nguyên liệu thành hàng bán'],
  ['dung_bao_hanh', 'Bảo hành, sửa chữa', 'Tra hạn bảo hành, phiếu nhận sửa'],
  ['dung_nhan_vien', 'Nhân viên', 'Lịch làm, chấm công, hoa hồng, lương'],
  ['dung_thue', 'Thuế GTGT', 'Ghi thuế suất từng mặt hàng, bảng kê bán ra. Giá bán được hiểu là đã gồm thuế'],
] as const;
function TinhNang() {
  const { b, dat, nut } = useThietLap(...TINH_NANG.map(([k]) => k));
  return (
    <Khoi ten="Bật, tắt tính năng" mo="Tắt phần không dùng để màn hình gọn hơn. Số liệu cũ vẫn còn nguyên, bật lại là thấy.">
      {TINH_NANG.map(([k, ten, mo]) => (
        <Tich
          key={k}
          ten={
            <>
              <b>{ten}</b>
              <br />
              <span className="mo nho">{mo}</span>
            </>
          }
          co={b[k]}
          doi={(v) => dat({ [k]: v })}
        />
      ))}
      {nut()}
    </Khoi>
  );
}

function KenhBan() {
  const { b, dat, nut } = useThietLap('kenh_ban');
  const ds = b.kenh_ban;
  const dat1 = (kenh_ban: string[]) => dat({ kenh_ban });
  const doiCho = (i: number, j: number) => dat1(ds.map((x, k) => (k === i ? ds[j]! : k === j ? ds[i]! : x)));
  return (
    <Khoi ten="Kênh bán" mo="Khách mua qua đâu. Kênh đầu tiên được chọn sẵn khi bán. Báo cáo bán hàng xem được theo kênh.">
      {ds.map((k, i) => (
        <div key={i} className="hang-nut" style={{ flexWrap: 'nowrap' }}>
          <input value={k} maxLength={40} aria-label={`Kênh bán ${i + 1}`} onChange={(e) => dat1(ds.map((x, j) => (j === i ? e.target.value : x)))} />
          <button type="button" className="nut" aria-label={`Đưa ${k} lên`} disabled={!i} onClick={() => doiCho(i, i - 1)}>
            <ArrowUp size={16} />
          </button>
          <button type="button" className="nut" aria-label={`Đưa ${k} xuống`} disabled={i === ds.length - 1} onClick={() => doiCho(i, i + 1)}>
            <ArrowDown size={16} />
          </button>
          <button
            type="button"
            className="nut nguy"
            aria-label={`Bỏ ${k}`}
            disabled={ds.length < 2}
            onClick={() => dat1(ds.filter((_, j) => j !== i))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <div>
        <button type="button" className="nut" onClick={() => dat1([...ds, ''])}>
          <Plus size={16} />
          Thêm kênh
        </button>
      </div>
      {nut(ds.every((k) => k.trim()))}
    </Khoi>
  );
}

function TaiKhoan() {
  const { data, loi, lai } = useTai<TaiKhoanQuy[]>('/api/tai-khoan-quy?tat_ca=1');
  const [b, dat] = useState<Them<TaiKhoanQuy> | null>(null);
  const [xoa, datXoa] = useState<TaiKhoanQuy | null>(null);
  const l = useLenh();
  const nh = b?.loai === 'ngan_hang';
  const toi = useToi();
  return (
    <Khoi ten="Tài khoản ngân hàng, ví" mo="Khai đúng ngân hàng và số tài khoản thì màn hình bán hiện mã QR có sẵn số tiền cho khách quét.">
      <div>
        <button
          type="button"
          className="nut chinh"
          onClick={() =>
            dat({
              loai: 'ngan_hang',
              ten: '',
              so_tai_khoan: '',
              ngan_hang: '970436',
              chu_tai_khoan: '',
              hoat_dong: true,
              chi_nhanh_ids: null,
              ghi_chu: '',
            })
          }
        >
          <Plus size={16} />
          Thêm tài khoản
        </button>
      </div>
      {loi && <p className="loi">{loi}</p>}
      <Cuon>
        <table>
          <thead>
            <tr>
              <th>Tên</th>
              <th>Loại</th>
              <th>Số tài khoản</th>
              <th>Chủ tài khoản</th>
              <th>Phạm vi áp dụng</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data
              ?.filter((t) => t.loai !== 'tien_mat')
              .map((t) => (
                <tr key={t.id}>
                  <td>
                    <b>{t.ten}</b>
                    {t.ghi_chu && <div className="mo nho">{t.ghi_chu}</div>}
                  </td>
                  <td>{t.loai === 'vi' ? 'Ví điện tử' : (NGAN_HANG[t.ngan_hang] ?? 'Ngân hàng')}</td>
                  <td>{t.so_tai_khoan}</td>
                  <td>{t.chu_tai_khoan}</td>
                  <td>{tenPhamVi(t.chi_nhanh_ids, toi.chi_nhanh)}</td>
                  <td>{the(t.hoat_dong ? ['Đang dùng', 'xanh'] : ['Đã ngừng', 'do'])}</td>
                  <td>
                    <span className="hang-nut" style={{ flexWrap: 'nowrap' }}>
                      <button type="button" className="nut" onClick={() => dat(t)}>
                        Sửa
                      </button>
                      <button type="button" className="nut nguy" onClick={() => datXoa(t)}>
                        Xóa
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {data?.every((t) => t.loai === 'tien_mat') && <div className="trong-rong">Chưa khai tài khoản nào</div>}
      </Cuon>
      {b && (
        <Hop
          ten={b.id ? `Sửa ${b.ten}` : 'Thêm tài khoản'}
          dong={() => dat(null)}
          duoi={
            <button
              type="button"
              className="nut chinh"
              disabled={l.dang || !b.ten.trim() || (nh && !b.so_tai_khoan) || b.chi_nhanh_ids?.length === 0}
              onClick={() =>
                l.chay(
                  async () => (
                    await goi(b.id ? 'PUT' : 'POST', `/api/tai-khoan-quy${b.id ? `/${b.id}` : ''}`, { ...b, ngan_hang: nh ? b.ngan_hang : '' }),
                    dat(null),
                    lai(),
                    bao('Đã lưu tài khoản')
                  ),
                )
              }
            >
              Lưu
            </button>
          }
        >
          <O ten="Loại">
            <select value={b.loai} disabled={!!b.id} onChange={(e) => dat({ ...b, loai: e.target.value })}>
              <option value="ngan_hang">Tài khoản ngân hàng</option>
              <option value="vi">Ví điện tử</option>
            </select>
          </O>
          <O ten="Tên hiển thị" bat>
            <input value={b.ten} placeholder={nh ? 'Vietcombank cửa hàng' : 'Ví cửa hàng'} onChange={(e) => dat({ ...b, ten: e.target.value })} />
          </O>
          {nh && (
            <O ten="Ngân hàng" bat>
              <select value={b.ngan_hang} onChange={(e) => dat({ ...b, ngan_hang: e.target.value })}>
                <option value="">Ngân hàng khác, không có mã QR</option>
                {Object.entries(NGAN_HANG)
                  .sort((x, y) => x[1].localeCompare(y[1]))
                  .map(([k, t]) => (
                    <option key={k} value={k}>
                      {t}
                    </option>
                  ))}
              </select>
            </O>
          )}
          <O ten={nh ? 'Số tài khoản' : 'Số ví'} bat={nh}>
            <input inputMode="numeric" value={b.so_tai_khoan} onChange={(e) => dat({ ...b, so_tai_khoan: e.target.value.replace(/\s/g, '') })} />
          </O>
          <O ten="Tên chủ tài khoản">
            <input value={b.chu_tai_khoan} onChange={(e) => dat({ ...b, chu_tai_khoan: e.target.value })} />
          </O>
          <OPhamVi gt={b.chi_nhanh_ids} doi={(chi_nhanh_ids) => dat({ ...b, chi_nhanh_ids })} />
          <O ten="Ghi chú">
            <input value={b.ghi_chu} maxLength={300} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
          </O>
          {nh && (
            <p className="mo" style={{ margin: 0 }}>
              Lưu xong, hãy tự quét thử mã QR bằng điện thoại với số tiền nhỏ để chắc tiền vào đúng tài khoản.
            </p>
          )}
          {b.id && <Tich ten="Đang dùng" co={b.hoat_dong} doi={(v) => dat({ ...b, hoat_dong: v })} />}
        </Hop>
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa tài khoản ${xoa.ten}? Tài khoản đã có thu chi thì chỉ ngừng dùng được.`}
          nut="Xóa tài khoản"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/tai-khoan-quy/${xoa.id}`), bao('Đã xóa tài khoản'), lai())}
        />
      )}
    </Khoi>
  );
}

function ChiNhanh() {
  const { toi, lai: napToi } = useContext(ToiCtx);
  const { data, loi, lai } = useTai<DongChiNhanh[]>('/api/chi-nhanh');
  const [b, dat] = useState<Omit<Them<DongChiNhanh>, 'khoa_so'> | null>(null);
  const [xoa, datXoa] = useState<DongChiNhanh | null>(null);
  const l = useLenh();
  if (loi) return <p className="loi">{loi}</p>;
  return (
    <section className="khoi cot">
      <h2 style={{ margin: 0 }}>Chi nhánh</h2>
      <div className="hang-nut">
        <p className="mo" style={{ margin: 0 }}>
          Mỗi chi nhánh có kho, quỹ và công nợ riêng.
        </p>
        <button type="button" className="nut chinh day" onClick={() => dat({ ten: '', dia_chi: '', sdt: '', hoat_dong: true })}>
          <Plus size={16} />
          Thêm chi nhánh
        </button>
      </div>
      <Cuon>
        <table className="the-dt nhan-2">
          <thead>
            <tr>
              <th>Tên chi nhánh</th>
              <th>Địa chỉ</th>
              <th>Số điện thoại</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((c) => (
              <tr key={c.id}>
                <td className="ca-dong">
                  <b>{c.ten}</b>
                </td>
                <td data-ten="Địa chỉ">{c.dia_chi}</td>
                <td data-ten="Số điện thoại">{c.sdt}</td>
                <td data-ten="Trạng thái">{the(c.hoat_dong ? ['Đang hoạt động', 'xanh'] : ['Đã ngừng', 'do'])}</td>
                <td className="ca-dong">
                  <span className="hang-nut mot-hang">
                    <button type="button" className="nut" onClick={() => dat(c)}>
                      <Pencil size={16} />
                      Sửa
                    </button>
                    {toi.vai_tro === 'chu' && (
                      <button type="button" className="nut nguy" onClick={() => datXoa(c)}>
                        Xóa
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      {b && (
        <Hop
          ten={b.id ? `Sửa ${b.ten}` : 'Thêm chi nhánh'}
          dong={() => dat(null)}
          duoi={
            <button type="submit" form="sua-chi-nhanh" className="nut chinh" disabled={l.dang || !b.ten.trim()}>
              Lưu
            </button>
          }
        >
          <form
            id="sua-chi-nhanh"
            className="cot"
            onSubmit={(e) => {
              e.preventDefault();
              if (b.ten.trim())
                void l.chay(async () => {
                  await goi(b.id ? 'PUT' : 'POST', `/api/chi-nhanh${b.id ? `/${b.id}` : ''}`, b);
                  dat(null);
                  lai();
                  await napToi();
                  bao('Đã lưu chi nhánh');
                });
            }}
          >
            {(
              [
                ['ten', 'Tên chi nhánh'],
                ['dia_chi', 'Địa chỉ'],
                ['sdt', 'Số điện thoại'],
              ] as const
            ).map(([k, t]) => (
              <O key={k} ten={t} bat={k === 'ten'}>
                <input value={b[k]} onChange={(e) => dat({ ...b, [k]: e.target.value })} />
              </O>
            ))}
            {b.id && <Tich ten="Đang hoạt động" co={b.hoat_dong} doi={(v) => dat({ ...b, hoat_dong: v })} />}
          </form>
        </Hop>
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa chi nhánh ${xoa.ten}? Chỉ xóa được chi nhánh chưa có dữ liệu, đã dùng rồi thì chọn ngừng hoạt động.`}
          nut="Xóa chi nhánh"
          dong={() => datXoa(null)}
          lam={async () => {
            await bo(`/api/chi-nhanh/${xoa.id}`);
            lai();
            await napToi();
            bao('Đã xóa chi nhánh');
          }}
        />
      )}
    </section>
  );
}

function KhoaSo() {
  const toi = useToi();
  const { data, loi, lai } = useTai<DongChiNhanh[]>('/api/chi-nhanh');
  const [ngay, datNgay] = useState<Record<string, string>>({});
  const [mo, datMo] = useState<DongChiNhanh | null>(null);
  const l = useLenh();
  const chu = toi.vai_tro === 'chu';
  const vn = (d: string) => d.split('-').reverse().join('/');
  const luu = async (c: DongChiNhanh, den_ngay: string | null) => (
    await sua(`/api/chi-nhanh/${c.id}/khoa-so`, { den_ngay }),
    bao(den_ngay ? `Đã khóa sổ ${c.ten} đến hết ${vn(den_ngay)}` : `Đã mở sổ ${c.ten}`),
    datNgay({}),
    lai()
  );
  return (
    <Khoi
      ten="Khóa sổ"
      mo="Khóa sổ khi đã đối chiếu xong một kỳ. Từ ngày khóa trở về trước, không ai hủy hoặc sửa được chứng từ, phiếu thu chi và chấm công."
    >
      {loi && <p className="loi">{loi}</p>}
      {!chu && <p className="mo">Chỉ chủ cửa hàng khóa và mở sổ được.</p>}
      <Cuon>
        <table className="the-dt nhan-2">
          <thead>
            <tr>
              <th>Chi nhánh</th>
              <th>Đang khóa đến hết ngày</th>
              <th>Khóa đến hết ngày mới</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((c) => (
              <tr key={c.id}>
                <td className="ca-dong">
                  <b>{c.ten}</b>
                </td>
                <td className="ca-dong" data-ten="Đang khóa đến hết ngày">
                  {c.khoa_so ? the([vn(c.khoa_so), 'vang']) : <span className="mo">Chưa khóa</span>}
                </td>
                <td className="ca-dong" data-ten={chu ? 'Khóa đến hết ngày mới' : undefined}>
                  {chu && (
                    <span className="hang-nut mot-hang">
                      <input
                        type="date"
                        style={{ width: 'auto' }}
                        aria-label={`Khóa sổ ${c.ten} đến hết ngày`}
                        max={ngayVN(1)}
                        value={ngay[c.id] ?? ''}
                        onChange={(e) => datNgay({ ...ngay, [c.id]: e.target.value })}
                      />
                      <button type="button" className="nut chinh" disabled={l.dang || !ngay[c.id]} onClick={() => l.chay(() => luu(c, ngay[c.id]!))}>
                        Khóa
                      </button>
                      {c.khoa_so && (
                        <button type="button" className="nut" onClick={() => datMo(c)}>
                          Mở sổ
                        </button>
                      )}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      {mo && (
        <XacNhan
          cau={`Mở lại sổ của ${mo.ten}? Mọi chứng từ cũ lại hủy và sửa được. Việc mở sổ được ghi vào lịch sử thao tác.`}
          nut="Mở sổ"
          dong={() => datMo(null)}
          lam={() => luu(mo, null)}
        />
      )}
    </Khoi>
  );
}

function NhomHang() {
  const nhom = useTai<NhanHang[]>('/api/nhom-hang');
  const nhan = useTai<Record<'thuong_hieu' | 'vi_tri', NhanHang[]>>('/api/nhan-hang');
  const [hop, datHop] = useState<{ loai: 'nhom' | 'thuong_hieu' | 'vi_tri'; id?: string; cu?: string; ten: string } | null>(null);
  const [xoa, datXoa] = useState<{ cau: string; lam: () => Promise<unknown> } | null>(null);
  const l = useLenh();
  const lai = () => (nhom.lai(), nhan.lai());
  const TEN = { nhom: 'nhóm hàng', thuong_hieu: 'thương hiệu', vi_tri: 'vị trí' };
  const bang = (loai: 'nhom' | 'thuong_hieu' | 'vi_tri', ds?: NhanHang[]) => (
    <Cuon>
      <table>
        <thead>
          <tr>
            <th>Tên</th>
            <th className="so">Số hàng</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {ds?.map((n) => (
            <tr key={n.id ?? n.ten}>
              <td>
                <b>{n.ten}</b>
              </td>
              <td className="so">{n.so_hang}</td>
              <td>
                <span className="hang-nut" style={{ flexWrap: 'nowrap' }}>
                  <button type="button" className="nut" onClick={() => datHop({ loai, id: n.id, cu: n.ten, ten: n.ten })}>
                    Đổi tên
                  </button>
                  <button
                    type="button"
                    className="nut nguy"
                    onClick={() =>
                      datXoa(
                        loai === 'nhom'
                          ? { cau: `Xóa nhóm ${n.ten}? Chỉ xóa được nhóm không còn hàng.`, lam: () => bo(`/api/nhom-hang/${n.id}`) }
                          : {
                              cau: `Bỏ ${TEN[loai]} ${n.ten} khỏi ${n.so_hang} hàng?`,
                              lam: () => sua('/api/nhan-hang', { loai, cu: n.ten, moi: '' }),
                            },
                      )
                    }
                  >
                    Xóa
                  </button>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {ds?.length === 0 && <div className="trong-rong">Chưa có {TEN[loai]} nào</div>}
    </Cuon>
  );
  return (
    <>
      <Khoi ten="Nhóm hàng">
        <div>
          <button type="button" className="nut chinh" onClick={() => datHop({ loai: 'nhom', ten: '' })}>
            <Plus size={16} />
            Thêm nhóm hàng
          </button>
        </div>
        {bang('nhom', nhom.data)}
      </Khoi>
      <Khoi ten="Thương hiệu" mo="Thương hiệu và vị trí tạo ngay khi nhập hàng hóa. Ở đây để đổi tên hàng loạt.">
        {bang('thuong_hieu', nhan.data?.thuong_hieu)}
      </Khoi>
      <Khoi ten="Vị trí để hàng">{bang('vi_tri', nhan.data?.vi_tri)}</Khoi>
      {hop && (
        <Hop
          ten={hop.cu ? `Đổi tên ${TEN[hop.loai]}` : 'Thêm nhóm hàng'}
          dong={() => datHop(null)}
          duoi={
            <button
              type="button"
              className="nut chinh"
              disabled={l.dang || !hop.ten.trim()}
              onClick={() =>
                l.chay(
                  async () => (
                    await (hop.loai !== 'nhom'
                      ? sua('/api/nhan-hang', { loai: hop.loai, cu: hop.cu, moi: hop.ten })
                      : hop.id
                        ? sua(`/api/nhom-hang/${hop.id}`, { ten: hop.ten })
                        : gui('/api/nhom-hang', { ten: hop.ten })),
                    datHop(null),
                    lai(),
                    bao('Đã lưu')
                  ),
                )
              }
            >
              Lưu
            </button>
          }
        >
          <O ten="Tên" bat>
            <input value={hop.ten} onChange={(e) => datHop({ ...hop, ten: e.target.value })} />
          </O>
        </Hop>
      )}
      {xoa && <XacNhan cau={xoa.cau} nut="Xóa" dong={() => datXoa(null)} lam={async () => (await xoa.lam(), lai(), bao('Đã xóa'))} />}
    </>
  );
}

function BangGiaDs() {
  const { data, lai } = useTai<MaTen[]>('/api/bang-gia');
  const di = useNavigate();
  const [hop, datHop] = useState<Them<MaTen> | null>(null);
  const [xoa, datXoa] = useState<MaTen | null>(null);
  const l = useLenh();
  return (
    <Khoi ten="Bảng giá" mo="Mỗi bảng giá là một mức bán riêng, ví dụ giá sỉ. Gắn được vào nhóm khách để tự áp khi bán.">
      <div className="hang-nut">
        <button type="button" className="nut chinh" onClick={() => datHop({ ten: '' })}>
          <Plus size={16} />
          Thêm bảng giá
        </button>
        <button type="button" className="nut" onClick={() => di('/bang-gia')}>
          Nhập giá từng hàng
        </button>
      </div>
      <Cuon>
        <table>
          <thead>
            <tr>
              <th>Tên bảng giá</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((b) => (
              <tr key={b.id}>
                <td>
                  <b>{b.ten}</b>
                </td>
                <td>
                  <span className="hang-nut">
                    <button type="button" className="nut" onClick={() => datHop(b)}>
                      Đổi tên
                    </button>
                    <button type="button" className="nut nguy" onClick={() => datXoa(b)}>
                      Ngừng dùng
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <div className="trong-rong">Chưa có bảng giá nào</div>}
      </Cuon>
      {hop && (
        <Hop
          ten={hop.id ? 'Đổi tên bảng giá' : 'Thêm bảng giá'}
          dong={() => datHop(null)}
          duoi={
            <button type="submit" form="sua-bang-gia" className="nut chinh" disabled={l.dang || !hop.ten.trim()}>
              Lưu
            </button>
          }
        >
          <form
            id="sua-bang-gia"
            onSubmit={(e) => {
              e.preventDefault();
              if (hop.ten.trim())
                void l.chay(
                  async () => (
                    await goi(hop.id ? 'PUT' : 'POST', `/api/bang-gia${hop.id ? `/${hop.id}` : ''}`, { ten: hop.ten }),
                    datHop(null),
                    lai(),
                    bao('Đã lưu bảng giá')
                  ),
                );
            }}
          >
            <O ten="Tên bảng giá" bat>
              <input value={hop.ten} onChange={(e) => datHop({ ...hop, ten: e.target.value })} />
            </O>
          </form>
        </Hop>
      )}
      {xoa && (
        <XacNhan
          cau={`Ngừng dùng bảng giá ${xoa.ten}? Hóa đơn cũ không đổi.`}
          nut="Ngừng dùng"
          dong={() => datXoa(null)}
          lam={async () => (await sua(`/api/bang-gia/${xoa.id}`, { ten: xoa.ten, hoat_dong: false }), lai(), bao('Đã ngừng dùng bảng giá'))}
        />
      )}
    </Khoi>
  );
}

function ChamCong() {
  const { b, dat, nut } = useThietLap('muon_tu', 'som_tu', 'them_tu', 'gio_chuan', 'cong_chuan', 'ngay_le');
  const so = (k: 'muon_tu' | 'som_tu' | 'them_tu' | 'gio_chuan' | 'cong_chuan', ten: string, toiDa: number, le = 0) => (
    <O ten={ten}>
      <OSo gt={b[k]} le={le} toiDa={toiDa} doi={(n) => dat({ [k]: n })} />
    </O>
  );
  const suaLe = (i: number, o: Partial<Tl['ngay_le'][number]>) => dat({ ngay_le: b.ngay_le.map((n, j) => (j === i ? { ...n, ...o } : n)) });
  return (
    <Khoi
      ten="Chấm công và ngày lễ"
      mo="Các mốc phút đi muộn, về sớm, làm thêm chỉ áp dụng cho lần chấm công từ lúc lưu trở đi. Lần đã chấm giữ nguyên số phút, muốn tính lại thì mở buổi đó ở Lịch làm rồi lưu lại. Giờ một công dùng để tính tiền làm thêm, công chuẩn và ngày lễ áp dụng cho mọi bảng lương chưa chốt."
    >
      <div className="luoi2">
        {so('muon_tu', 'Tính đi muộn khi trễ quá mấy phút', 240)}
        {so('som_tu', 'Tính về sớm khi về trước quá mấy phút', 240)}
        {so('them_tu', 'Tính làm thêm khi quá ca mấy phút', 240)}
        {so('gio_chuan', 'Một công là mấy giờ', 24, 2)}
        {so('cong_chuan', 'Số công chuẩn của tháng cho lương tháng, để 0 thì trả đủ lương tháng', 31, 1)}
      </div>
      <h2 style={{ margin: 0 }}>Ngày lễ</h2>
      <p className="mo" style={{ margin: 0 }}>
        Người đi làm ngày lễ được nhân lương theo hệ số. Ví dụ hệ số 3 là hưởng 300% lương ngày đó. Giờ làm thêm trong ngày lễ cũng nhân hệ số này.
      </p>
      {b.ngay_le.map((n, i) => (
        <div key={i} className="hang-nut">
          <input type="date" style={{ width: 'auto' }} aria-label="Ngày lễ" value={n.ngay} onChange={(e) => suaLe(i, { ngay: e.target.value })} />
          <input
            style={{ flex: '1 1 160px', width: 'auto' }}
            aria-label="Tên ngày lễ"
            placeholder="Tên ngày lễ"
            value={n.ten}
            onChange={(e) => suaLe(i, { ten: e.target.value })}
          />
          <span className="hang-nut" style={{ flexWrap: 'nowrap' }}>
            Hệ số
            <OSo gt={n.he_so} le={1} toiDa={5} aria-label="Hệ số lương" style={{ width: 70 }} doi={(h) => suaLe(i, { he_so: h })} />
            <button
              type="button"
              className="nut nguy"
              aria-label={`Bỏ ${n.ten}`}
              onClick={() => dat({ ngay_le: b.ngay_le.filter((_, j) => j !== i) })}
            >
              <Trash2 size={16} />
            </button>
          </span>
        </div>
      ))}
      <div>
        <button type="button" className="nut" onClick={() => dat({ ngay_le: [...b.ngay_le, { ngay: ngayVN(), ten: '', he_so: 3 }] })}>
          <Plus size={16} />
          Thêm ngày lễ
        </button>
      </div>
      {nut(b.gio_chuan >= 1 && b.ngay_le.every((n) => n.ngay && n.ten.trim() && n.he_so >= 1))}
    </Khoi>
  );
}

const VIEC: [string, string][] = [
  ['HD,DH,TH,ban_hang,tra_hang,dat_hang,doi_hang,mat_mang', 'Bán hàng, trả hàng'],
  ['giao_hang,bao_hanh', 'Giao hàng, bảo hành'],
  ['PN,TN,DN,DV,nhap_hang,tra_nhap,dat_nhap,mua_dich_vu', 'Mua hàng'],
  ['KK,CH,XH,nhan_hang,san_xuat', 'Kho'],
  ['huy', 'Hủy phiếu'],
  ['hang_hoa,bang_gia', 'Hàng hóa, giá'],
  ['doi_tac,cong_no,diem,khuyen_mai', 'Khách, nhà cung cấp, công nợ'],
  ['zalo', 'Nhắn Zalo cho khách'],
  ['tien_ve', 'Tiền chuyển khoản về'],
  ['so_quy,ca', 'Sổ quỹ, ca'],
  ['nhan_vien,cham_cong,luong', 'Nhân viên, chấm công, lương'],
  ['nguoi_dung', 'Người dùng, phân quyền'],
  ['thiet_lap,mau_in,khoa_so', 'Thiết lập, khóa sổ'],
  ['dang_nhap', 'Đăng nhập'],
];
function NhatKy() {
  const toi = useToi();
  const [ky, datKy] = useState<[string, string]>(KY.bay_ngay![1]);
  const [q, datQ] = useState('');
  const [nguoi, datNguoi] = useState('');
  const [viec, datViec] = useState('');
  const [tatCa, datTatCa] = useState(false);
  const ds = useTai<MaTen[]>('/api/nguoi-dung/ten').data;
  return (
    <>
      <section className="khoi">
        <h2>Lịch sử thao tác</h2>
        <div className="luoi2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', alignItems: 'end' }}>
          <OTim gt={q} doi={datQ} goiY="Tìm trong nội dung" />
          <O ten="Loại việc">
            <select value={viec} onChange={(e) => datViec(e.target.value)}>
              <option value="">Tất cả</option>
              {VIEC.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </O>
          <O ten="Người làm">
            <select value={nguoi} onChange={(e) => datNguoi(e.target.value)}>
              <option value="">Tất cả</option>
              {ds?.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.ten}
                </option>
              ))}
            </select>
          </O>
          <ChonKy ky={ky} doi={datKy} />
          {toi.chi_nhanh.length > 1 && <Tich ten="Mọi chi nhánh" co={tatCa} doi={datTatCa} />}
        </div>
      </section>
      <Bang<DongNhatKy>
        khoa="stt"
        url="/api/nhat-ky"
        loc={{ tu: ky[0], den: ky[1], q: useCho(q), nguoi, viec, tat_ca: tatCa ? 1 : '' }}
        file="lich-su-thao-tac"
        rong="Không có thao tác nào khớp"
        cot={[
          { ten: 'Thời gian', ve: (r) => gio(r.thoi_gian) },
          { ten: 'Người làm', ve: (r) => r.nguoi },
          ...(tatCa ? [{ ten: 'Chi nhánh', ve: (r: DongNhatKy) => r.chi_nhanh }] : []),
          { ten: 'Nội dung', ve: (r) => r.mo_ta },
          { ten: 'Phiếu', ve: (r) => (r.chung_tu_id ? <NoiPhieu id={r.chung_tu_id} ma="Xem phiếu" /> : ''), csv: () => '' },
        ]}
      />
    </>
  );
}
