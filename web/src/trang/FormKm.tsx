// Form thêm, sửa một chương trình khuyến mại.
import { Plus, Trash2 } from 'lucide-react';
import { type Dispatch, type SetStateAction, useState } from 'react';
import { type BacKM, HINH_THUC, type HinhThuc } from '../../../shared/khuyen-mai.ts';
import type { DotVoucher, MaTen, MonKm } from '../../../shared/kieu.ts';
import { gui, ngayVN, sua, thamSo, useDanhMuc, useTai } from '../api.ts';
import { khoaNgau } from '../khoa.ts';
import { bao, GoiY, type HangTim, Hop, O, OSo, Tich, useLenh, useToi, veHang, viSaoMo } from '../ui.tsx';
import { ChonMon, ChonNhieu, ChonSo } from './ChonNhieu.tsx';

export interface ChuongTrinh {
  id: string;
  ma: string | null;
  ten: string;
  hinh_thuc: HinhThuc;
  bac: BacKM[];
  mon: MonKm[];
  dot: (MaTen & { ma: string })[];
  pham_vi: 'hoa_don' | 'nhom' | 'hang';
  nhom_id: string | null;
  nhom: string | null;
  hang_hoa_id: string | null;
  hang: string | null;
  hang_ma: string | null;
  tien_tu: number;
  sl_tu: string;
  kem_tien_tu: number;
  kieu: 'phan_tram' | 'tien';
  muc: string;
  tu_ngay: string;
  den_ngay: string;
  thang: number[];
  ngay: number[];
  thu: number[];
  gio_tu: string | null;
  gio_den: string | null;
  sinh_nhat: string;
  so_lan_khach: number;
  nhom_khach: string[];
  nguoi_ban_ids: string[];
  nguoi_ban: MaTen[];
  chi_nhanh_id: string | null;
  chi_nhanh: string | null;
  hoat_dong: boolean;
  het_han: boolean;
  chua_toi: boolean;
  nguoi_tao: string | null;
  ghi_chu: string;
  /** Hóa đơn còn hiệu lực đã được chương trình này giảm, tặng, và tổng tiền đã giảm. */
  so_hoa_don: number;
  da_giam: number;
}
export const THU: [number, string][] = [[1, 'Thứ hai'], [2, 'Thứ ba'], [3, 'Thứ tư'], [4, 'Thứ năm'], [5, 'Thứ sáu'], [6, 'Thứ bảy'], [0, 'Chủ nhật']]; // biome-ignore format: gọn
export const SINH_NHAT: Record<string, string> = { ngay: 'Đúng ngày sinh nhật', tuan: 'Trong tuần sinh nhật', thang: 'Trong tháng sinh nhật' };
const so = (n: number): [number, string][] => Array.from({ length: n }, (_, i) => [i + 1, String(i + 1)]);

interface Muc {
  k: string;
  nguong: number;
  kieu: 'phan_tram' | 'tien';
  muc: number;
  qua: { id: string; ten: string }[];
  so_luong: number;
  lap: boolean;
  dot_id: string;
}
const mucMoi = (): Muc => ({ k: khoaNgau(), nguong: 0, kieu: 'phan_tram', muc: 0, qua: [], so_luong: 1, lap: false, dot_id: '' });
const mucCua = (k: ChuongTrinh | null): Muc[] => {
  if (!k) return [mucMoi()];
  const ds: BacKM[] = k.bac.length ? k.bac : [{ tien_tu: k.tien_tu, sl_tu: Number(k.sl_tu), kieu: k.kieu, muc: Number(k.muc) }];
  return ds.map((b) => ({
    ...mucMoi(),
    nguong: k.pham_vi === 'hoa_don' ? b.tien_tu : b.sl_tu,
    kieu: b.kieu ?? 'phan_tram',
    muc: b.muc ?? 0,
    qua: (b.qua ?? []).map((id) => {
      const m = k.mon.find((x) => x.don_vi_id === id);
      return { id, ten: m ? `${m.ten} (${m.don_vi})` : 'Hàng đã xóa' };
    }),
    so_luong: b.so_luong ?? 1,
    lap: b.lap ?? false,
    dot_id: b.dot_id ?? '',
  }));
};
const coGiam = (h: HinhThuc) => h === 'giam' || h === 'giam_hang';
const coMon = (h: HinhThuc) => h === 'tang_hang' || h === 'giam_hang';
const duMuc = (h: HinhThuc, m: Muc) => (!coGiam(h) || m.muc > 0) && (!coMon(h) || (m.qua.length > 0 && m.so_luong > 0)) && (h !== 'tang_voucher' || !!m.dot_id); // biome-ignore format: gọn

const banDau = (k: ChuongTrinh | null) => ({
  ma: k?.ma ?? '',
  ten: k?.ten ?? '',
  hinh_thuc: k?.hinh_thuc ?? ('giam' as HinhThuc),
  pham_vi: k?.pham_vi ?? 'hoa_don',
  nhom_id: k?.nhom_id ?? '',
  hang_hoa_id: k?.hang_hoa_id ?? '',
  kem_tien_tu: k?.kem_tien_tu ?? 0,
  tu_ngay: k?.tu_ngay ?? ngayVN(),
  den_ngay: k?.den_ngay ?? ngayVN(-30),
  chi_nhanh_id: k?.chi_nhanh_id ?? '',
  hoat_dong: k?.hoat_dong ?? true,
  thang: k?.thang ?? [],
  ngay: k?.ngay ?? [],
  thu: k?.thu ?? [],
  gio_tu: k?.gio_tu ?? '',
  gio_den: k?.gio_den ?? '',
  sinh_nhat: k?.sinh_nhat ?? '',
  so_lan_khach: k?.so_lan_khach ?? 0,
  nhom_khach: (k?.nhom_khach ?? []).map((ten) => ({ id: ten, ten })),
  nguoi_ban: k?.nguoi_ban ?? [],
  ghi_chu: k?.ghi_chu ?? '',
});
type BanKm = ReturnType<typeof banDau>;
/** Phần khách được hưởng của một mức. `dotCu` là các đợt voucher chương trình đang ghi, có thể đã ngừng. */
function OHuong({ m, h, hd, dotCu, doi }: { m: Muc; h: HinhThuc; hd: boolean; dotCu: MaTen[]; doi: (o: Partial<Muc>) => void }) {
  const dot = useTai<{ dong: DotVoucher[] }>(h === 'tang_voucher' ? '/api/voucher/dot?trang_thai=chay&co=200' : null).data?.dong;
  const giamMoi = h === 'giam_hang' ? 'Giảm mỗi món (đ)' : hd ? 'Giảm (đ)' : 'Giảm mỗi đơn vị cơ bản (đ)';
  return (
    <>
      {coMon(h) && (
        <>
          <ChonMon
            ten={h === 'tang_hang' ? 'Hàng được tặng, khách chọn một món trong danh sách' : 'Hàng được giảm giá khi mua kèm'}
            goiY={h === 'tang_hang' ? 'Tìm món để tặng' : 'Tìm món được giảm'}
            theo="don_vi"
            gt={m.qua}
            doi={(qua) => doi({ qua })}
          />
          <div className="luoi2">
            <O ten={h === 'tang_hang' ? 'Tặng số lượng' : 'Giảm cho số lượng'} bat>
              <OSo gt={m.so_luong} le={3} toiDa={1e4} doi={(so_luong) => doi({ so_luong })} />
            </O>
          </div>
          <Tich
            ten={`Cứ đủ thêm một lần điều kiện thì được ${h === 'tang_hang' ? 'tặng' : 'giảm'} thêm một lần`}
            co={m.lap}
            doi={(lap) => doi({ lap })}
          />
        </>
      )}
      {coGiam(h) && (
        <div className="luoi2">
          <O ten="Kiểu giảm">
            <select value={m.kieu} onChange={(e) => doi({ kieu: e.target.value as Muc['kieu'], muc: 0 })}>
              <option value="phan_tram">Theo phần trăm</option>
              <option value="tien">Theo số tiền</option>
            </select>
          </O>
          <O ten={m.kieu === 'phan_tram' ? 'Giảm (%)' : giamMoi} bat>
            <OSo
              key={m.kieu}
              gt={m.muc}
              le={m.kieu === 'phan_tram' ? 2 : 0}
              toiDa={m.kieu === 'phan_tram' ? 100 : 1e11}
              doi={(muc) => doi({ muc })}
            />
          </O>
        </div>
      )}
      {h === 'tang_voucher' && (
        <O ten="Tặng một voucher của đợt" bat>
          <select value={m.dot_id} onChange={(e) => doi({ dot_id: e.target.value })}>
            <option value="">{dot && !dot.length ? 'Chưa có đợt nào, hãy tạo ở màn Voucher' : 'Chọn đợt voucher'}</option>
            {[...(dot ?? []), ...dotCu.filter((x) => !dot?.some((y) => y.id === x.id))].map((x) => (
              <option key={x.id} value={x.id}>
                {x.ten}
              </option>
            ))}
          </select>
        </O>
      )}
    </>
  );
}
const coThem = (b: BanKm) =>
  [b.thang.length, b.ngay.length, b.thu.length, b.gio_tu, b.sinh_nhat, b.so_lan_khach, b.nhom_khach.length, b.nguoi_ban.length, b.ghi_chu].some(
    Boolean,
  );
function ThemKm({ b, dat }: { b: BanKm; dat: Dispatch<SetStateAction<BanKm>> }) {
  const nhomKhach = useDanhMuc<MaTen[]>('/api/nhom-khach');
  const nguoi = useDanhMuc<MaTen[]>('/api/nguoi-dung/ten');
  const [moSan] = useState(() => coThem(b));
  return (
    <details className="them-km" open={moSan}>
      <summary>Thông tin thêm: giờ chạy, khách được hưởng, người bán, ghi chú</summary>
      <div className="cot">
        <div className="luoi2">
          <O ten="Từ giờ">
            <input type="time" value={b.gio_tu} onChange={(e) => dat({ ...b, gio_tu: e.target.value })} />
          </O>
          <O ten="Đến giờ">
            <input type="time" value={b.gio_den} onChange={(e) => dat({ ...b, gio_den: e.target.value })} />
          </O>
        </div>
        {b.gio_tu > b.gio_den && b.gio_den && <p className="mo nho">Khung giờ này chạy qua nửa đêm, sang sáng hôm sau.</p>}
        {!!b.gio_tu !== !!b.gio_den && <p className="loi">Nhập đủ giờ bắt đầu và giờ kết thúc</p>}
        <ChonSo
          ten="Thứ trong tuần"
          ds={THU.map(([n, t]) => [n, t.replace('Thứ ', 'T. ').replace('Chủ nhật', 'CN')])}
          gt={b.thu}
          doi={(thu) => dat({ ...b, thu })}
        />
        <ChonSo ten="Ngày trong tháng" ds={so(31)} gt={b.ngay} doi={(ngay) => dat({ ...b, ngay })} />
        <ChonSo ten="Tháng" ds={so(12)} gt={b.thang} doi={(thang) => dat({ ...b, thang })} />
        <div className="luoi2">
          <O ten="Sinh nhật khách">
            <select value={b.sinh_nhat} onChange={(e) => dat({ ...b, sinh_nhat: e.target.value })}>
              <option value="">Không xét sinh nhật</option>
              {Object.entries(SINH_NHAT).map(([v, ten]) => (
                <option key={v} value={v}>
                  {ten}
                </option>
              ))}
            </select>
          </O>
          <O ten="Mỗi khách mấy lần, 0 là không giới hạn">
            <OSo gt={b.so_lan_khach} toiDa={1000} doi={(so_lan_khach) => dat((x) => ({ ...x, so_lan_khach }))} />
          </O>
        </div>
        <ChonNhieu
          ten="Nhóm khách được hưởng"
          trong="Mọi khách"
          ds={nhomKhach?.map((n) => ({ id: n.ten, ten: n.ten }))}
          gt={b.nhom_khach}
          doi={(nhom_khach) => dat({ ...b, nhom_khach })}
        />
        <ChonNhieu ten="Người bán được áp dụng" trong="Mọi người bán" ds={nguoi} gt={b.nguoi_ban} doi={(nguoi_ban) => dat({ ...b, nguoi_ban })} />
        {(b.sinh_nhat || b.so_lan_khach > 0 || b.nhom_khach.length > 0) && (
          <p className="mo nho">
            Chương trình này chỉ áp khi người bán đã chọn khách và máy có mạng.{b.sinh_nhat && ' Khách chưa ghi ngày sinh thì không được hưởng.'}
          </p>
        )}
        <div className="luoi2">
          <O ten="Mã chương trình, bỏ trống thì tự đặt">
            <input value={b.ma} maxLength={30} onChange={(e) => dat({ ...b, ma: e.target.value.toUpperCase() })} />
          </O>
          <O ten="Ghi chú">
            <input value={b.ghi_chu} maxLength={500} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
          </O>
        </div>
      </div>
    </details>
  );
}

export function FormKm({ k, dong, xong }: { k: ChuongTrinh | null; dong: () => void; xong: () => void }) {
  const toi = useToi();
  const nhom = useDanhMuc<MaTen[]>('/api/nhom-hang');
  const [b, dat] = useState(() => banDau(k));
  const [bac, datBac] = useState(() => mucCua(k));
  const [hang, datHang] = useState(k?.hang ?? '');
  const l = useLenh();
  const hd = b.pham_vi === 'hoa_don';
  const h = b.hinh_thuc;
  const doiMuc = (kMuc: string, o: Partial<Muc>) => datBac((x) => x.map((m) => (m.k === kMuc ? { ...m, ...o } : m)));
  const tangDan = bac.every((m, i) => !i || m.nguong > bac[i - 1]!.nguong);
  const du =
    b.ten.trim() &&
    b.tu_ngay &&
    b.den_ngay >= b.tu_ngay &&
    (b.pham_vi !== 'nhom' || b.nhom_id) &&
    (b.pham_vi !== 'hang' || b.hang_hoa_id) &&
    !!b.gio_tu === !!b.gio_den &&
    tangDan &&
    bac.every((m) => duMuc(h, m));
  const luu = () =>
    l.chay(async () => {
      const { nguoi_ban, nhom_khach, ...con } = b;
      const gt = {
        ...con,
        nhom_id: b.nhom_id || null,
        hang_hoa_id: b.hang_hoa_id || null,
        chi_nhanh_id: b.chi_nhanh_id || null,
        gio_tu: b.gio_tu || null,
        gio_den: b.gio_den || null,
        nhom_khach: nhom_khach.map((n) => n.ten),
        nguoi_ban_ids: nguoi_ban.map((n) => n.id),
        bac: bac.map((m) => ({
          ...(hd ? { tien_tu: m.nguong } : { sl_tu: m.nguong }),
          kieu: m.kieu,
          muc: m.muc,
          qua: m.qua.map((x) => x.id),
          so_luong: m.so_luong,
          lap: m.lap,
          dot_id: m.dot_id || null,
        })),
      };
      await (k ? sua(`/api/khuyen-mai/${k.id}`, gt) : gui('/api/khuyen-mai', gt));
      bao('Đã lưu chương trình khuyến mại');
      xong();
    });
  const nguong = (m: Muc) =>
    hd ? (
      <O ten="Tiền hàng từ">
        <OSo gt={m.nguong} toiDa={1e11} doi={(v) => doiMuc(m.k, { nguong: v })} />
      </O>
    ) : (
      <O ten="Mua từ số lượng (đơn vị cơ bản)">
        <OSo gt={m.nguong} le={3} toiDa={1e6} doi={(v) => doiMuc(m.k, { nguong: v })} />
      </O>
    );
  return (
    <Hop
      ten={k ? 'Sửa chương trình' : 'Thêm chương trình khuyến mại'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !du}
          data-thieu={viSaoMo(
            b.pham_vi === 'hang' && !b.hang_hoa_id && 'Chọn mặt hàng áp dụng',
            coMon(h) && bac.some((m) => !m.qua.length) && (h === 'tang_hang' ? 'Chọn hàng được tặng' : 'Chọn hàng được giảm giá'),
            b.den_ngay < b.tu_ngay && 'Ngày kết thúc phải từ ngày bắt đầu trở đi',
            !!b.gio_tu !== !!b.gio_den && 'Giờ chạy phải có cả giờ bắt đầu và giờ kết thúc',
          )}
          onClick={luu}
        >
          Lưu
        </button>
      }
    >
      <O ten="Tên chương trình" bat>
        <input value={b.ten} maxLength={200} onChange={(e) => dat({ ...b, ten: e.target.value })} />
      </O>
      <div className="luoi2">
        <O ten="Hình thức">
          <select value={h} onChange={(e) => dat({ ...b, hinh_thuc: e.target.value as HinhThuc })}>
            {Object.entries(HINH_THUC).map(([v, ten]) => (
              <option key={v} value={v}>
                {ten}
              </option>
            ))}
          </select>
        </O>
        <O ten="Áp dụng cho">
          <select
            value={b.pham_vi}
            onChange={(e) => (
              dat({ ...b, pham_vi: e.target.value as typeof b.pham_vi }), datBac((x) => (x.length > 1 ? x : x.map((m) => ({ ...m, nguong: 0 }))))
            )}
          >
            <option value="hoa_don">Cả hóa đơn</option>
            <option value="nhom">Một nhóm hàng</option>
            <option value="hang">Một mặt hàng</option>
          </select>
        </O>
        {b.pham_vi === 'nhom' && (
          <O ten="Nhóm hàng" bat>
            <select value={b.nhom_id} onChange={(e) => dat({ ...b, nhom_id: e.target.value })}>
              <option value="">Chọn nhóm</option>
              {nhom?.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.ten}
                </option>
              ))}
            </select>
          </O>
        )}
        {!hd && (
          <O ten="Hóa đơn cũng phải từ (đ), 0 là không cần">
            <OSo gt={b.kem_tien_tu} toiDa={1e11} doi={(kem_tien_tu) => dat((x) => ({ ...x, kem_tien_tu }))} />
          </O>
        )}
      </div>
      {b.pham_vi === 'hang' && (
        <div className="o">
          <span>Mặt hàng</span>
          {hang && <b>{hang}</b>}
          <GoiY<HangTim>
            goiY={hang ? 'Đổi mặt hàng khác' : 'Tìm hàng'}
            url={(q) => `/api/hang-hoa/tim?${thamSo({ q })}`}
            ve={veHang}
            chon={(r) => (datHang(r.ten), dat((x) => ({ ...x, hang_hoa_id: r.hang_hoa_id })))}
          />
        </div>
      )}
      {bac.length === 1 ? (
        <>
          <div className="luoi2">{nguong(bac[0]!)}</div>
          <OHuong m={bac[0]!} h={h} hd={hd} dotCu={k?.dot ?? []} doi={(o) => doiMuc(bac[0]!.k, o)} />
        </>
      ) : (
        bac.map((m, i) => (
          <fieldset key={m.k} className="muc-km">
            <legend>
              Mức {i + 1}
              <button type="button" className="nut trong" aria-label={`Bỏ mức ${i + 1}`} onClick={() => datBac(bac.filter((x) => x.k !== m.k))}>
                <Trash2 size={14} />
              </button>
            </legend>
            <div className="luoi2">{nguong(m)}</div>
            <OHuong m={m} h={h} hd={hd} dotCu={k?.dot ?? []} doi={(o) => doiMuc(m.k, o)} />
          </fieldset>
        ))
      )}
      {!tangDan && <p className="loi">Điều kiện của mức sau phải cao hơn mức trước</p>}
      <button
        type="button"
        className="nut"
        style={{ justifySelf: 'start' }}
        disabled={bac.length >= 10}
        onClick={() => datBac([...bac, { ...bac.at(-1)!, k: khoaNgau(), muc: 0 }])}
      >
        <Plus size={16} />
        Thêm mức điều kiện
      </button>
      {bac.length > 1 && <p className="mo nho">Khách đạt nhiều mức thì chỉ được mức cao nhất.</p>}
      <div className="luoi2">
        <O ten="Từ ngày" bat>
          <input type="date" value={b.tu_ngay} onChange={(e) => dat({ ...b, tu_ngay: e.target.value })} />
        </O>
        <O ten="Đến hết ngày" bat>
          <input type="date" value={b.den_ngay} min={b.tu_ngay} onChange={(e) => dat({ ...b, den_ngay: e.target.value })} />
        </O>
        <O ten="Chi nhánh">
          <select value={b.chi_nhanh_id} onChange={(e) => dat({ ...b, chi_nhanh_id: e.target.value })}>
            <option value="">Tất cả chi nhánh</option>
            {toi.chi_nhanh.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ten}
              </option>
            ))}
          </select>
        </O>
      </div>
      <Tich ten="Đang bật" co={b.hoat_dong} doi={(hoat_dong) => dat({ ...b, hoat_dong })} />
      <ThemKm b={b} dat={dat} />
    </Hop>
  );
}
