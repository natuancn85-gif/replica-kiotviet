// Đợt phát hành voucher: danh sách đợt, form đợt, tạo thêm mã, phát hành cho khách.
import { Plus } from 'lucide-react';
import { type Dispatch, type ReactNode, type SetStateAction, useState } from 'react';
import type { DotVoucher, MaTen } from '../../../shared/kieu.ts';
import { giamVoucher, gui, ngayVN, sua, thamSo, useDanhMuc, vnd } from '../api.ts';
import { taiExcel } from '../excel.ts';
import { Bang, bao, GoiY, Hop, O, OSo, OTim, Tich, the, useCho, useCo, useLenh, useToi, viSaoMo } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { LOAI } from './ChiTietPhieu.tsx';
import { ChonMon, ChonNhieu } from './ChonNhieu.tsx';
import { DsPhieu } from './DsNoi.tsx';
import { cachPhay, NoiHang, NoiNguoi, NoiNhomHang, NoiNhomKhach, NutHop, NutNoi } from './Noi.tsx';
import { OPhamVi, tenPhamVi } from './OChung.tsx';
import { useTraBang } from './TraBang.tsx';

export const ngay = (s: string) => s.split('-').reverse().join('/');
export const tinhTrangDot = (chay: boolean, hetHan: boolean): [string, string] =>
  !chay ? ['Đã ngừng', 'do'] : hetHan ? ['Hết hạn', ''] : ['Đang phát hành', 'xanh'];
const hanD = (d: DotVoucher) =>
  d.den_ngay ? `${d.tu_ngay ? `${ngay(d.tu_ngay)} đến ` : 'Đến hết '}${ngay(d.den_ngay)}` : `${d.hieu_luc_ngay} ngày từ ngày phát hành`;
const taiMa = (ds: string[], d: { ten: string; kieu: string; giam: number; giam_toi_da: number }, han: string) =>
  taiExcel(
    'voucher-moi',
    ['Mã', 'Đợt', 'Giảm', 'Hạn dùng'],
    ds.map((m) => [m, d.ten, giamVoucher(d), han]),
  );

/** Số lần đã dùng của một mã, một đợt. Bấm vào thì thấy những hóa đơn đã dùng. */
export function HoaDonDung({ chu, ten, loc }: { chu: ReactNode; ten: string; loc: Record<string, string> }) {
  const xem = useCo()(...LOAI.HD!.quyen);
  return xem ? (
    <NutHop chu={chu} ten={`Hóa đơn đã dùng ${ten}`}>
      {() => <DsPhieu loai="HD" nguoi loc={{ ...loc, trang_thai: 'hoan_thanh' }} />}
    </NutHop>
  ) : (
    chu
  );
}

/** Đợt đang xem mã, và tình trạng mã cần xem; không ghi là mọi mã của đợt. */
export type DotXem = { id: string; ten: string; tt?: string };
export function DotVoucherTrang({ qSan, xemMa }: { qSan: string; xemMa: (d: DotXem) => void }) {
  const toi = useToi();
  const [q, datQ] = useState(qSan);
  const [tt, datTt] = useState('');
  const [hop, datHop] = useState<{ d: DotVoucher | null; viec: 'sua' | 'them' | 'phat' } | null>(null);
  const [lan, datLan] = useState(0);
  const dong = () => datHop(null);
  const xong = () => (dong(), datLan((n) => n + 1));
  return (
    <>
      <div className="tua">
        <OTim gt={q} doi={datQ} goiY="Tìm đợt theo mã hoặc tên" />
        <select aria-label="Trạng thái của đợt" style={{ width: 'auto' }} value={tt} onChange={(e) => datTt(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          <option value="chay">Đang phát hành</option>
          <option value="het_han">Hết hạn</option>
          <option value="ngung">Đã ngừng</option>
        </select>
        <button type="button" className="nut chinh day" onClick={() => datHop({ d: null, viec: 'sua' })}>
          <Plus size={16} />
          Thêm đợt
        </button>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Mỗi đợt có nhiều mã, mỗi mã dùng một lần. Mã phải được phát hành, tức là tặng hoặc bán cho khách, thì mới dùng được.
      </p>
      <Bang<DotVoucher>
        url="/api/voucher/dot"
        loc={{ q: useCho(q), trang_thai: tt }}
        lamMoi={lan}
        rong="Chưa có đợt voucher nào"
        file="dot-voucher"
        cot={[
          {
            ten: 'Tên đợt',
            sap: 'ten',
            ve: (d) => (
              <button
                type="button"
                className="nut trong dam"
                style={{ padding: 0, minHeight: 24, color: 'var(--accent)', textAlign: 'left', whiteSpace: 'normal' }}
                onClick={() => datHop({ d, viec: 'sua' })}
              >
                {d.ten}
              </button>
            ),
            csv: (d) => d.ten,
          },
          { ten: 'Mã đợt', sap: 'ma', ve: (d) => d.ma },
          { ten: 'Giảm', so: true, sap: 'giam', ve: giamVoucher, csv: (d) => (d.kieu === 'tien' ? d.giam : giamVoucher(d)) },
          { ten: 'Hạn dùng', sap: 'den_ngay', ve: hanD },
          {
            ten: 'Số lượng của đợt',
            so: true,
            ve: (d) => (
              <button type="button" className="nut trong" title="Xem các mã của đợt" onClick={() => xemMa({ id: d.id, ten: d.ten })}>
                {vnd(d.so_luong)}
              </button>
            ),
            csv: (d) => d.so_luong,
          },
          { ten: 'Đã phát hành', so: true, ve: (d) => vnd(d.da_phat), csv: (d) => d.da_phat },
          {
            ten: 'Đã dùng',
            so: true,
            ve: (d) => (d.da_dung ? <HoaDonDung chu={vnd(d.da_dung)} ten={`voucher đợt ${d.ten}`} loc={{ dot_voucher: d.id }} /> : 0),
            csv: (d) => d.da_dung,
          },
          {
            ten: 'Còn phát được',
            so: true,
            ve: (d) => (d.con_lai ? <NutNoi bam={() => xemMa({ id: d.id, ten: d.ten, tt: 'chua_phat' })}>{vnd(d.con_lai)}</NutNoi> : 0),
            csv: (d) => d.con_lai,
          },
          { ten: 'Trạng thái', ve: (d) => the(tinhTrangDot(d.hoat_dong, d.het_han)), csv: (d) => tinhTrangDot(d.hoat_dong, d.het_han)[0] },
          {
            ten: 'Việc',
            ve: (d) =>
              d.hoat_dong &&
              !d.het_han && (
                <span className="hang-nut" style={{ gap: 4 }}>
                  {d.con_lai > 0 && (
                    <button type="button" className="nut trong" onClick={() => datHop({ d, viec: 'phat' })}>
                      Phát hành
                    </button>
                  )}
                  <button type="button" className="nut trong" onClick={() => datHop({ d, viec: 'them' })}>
                    Tạo thêm mã
                  </button>
                </span>
              ),
            csv: () => null,
          },
          { ten: 'Hóa đơn từ', an: true, so: true, ve: (d) => vnd(d.don_tu), csv: (d) => d.don_tu },
          {
            ten: 'Hàng phải có',
            an: true,
            ve: (d) =>
              cachPhay([...d.hang.map((h) => <NoiHang key={h.id} ma={h.ma} ten={h.ten} />), ...d.nhom.map((n) => <NoiNhomHang key={n.id} {...n} />)]),
            csv: (d) => [...d.hang, ...d.nhom].map((h) => h.ten).join(', '),
          },
          {
            ten: 'Nhóm khách',
            an: true,
            ve: (d) => (d.nhom_khach.length ? cachPhay(d.nhom_khach.map((t) => <NoiNhomKhach key={t} ten={t} />)) : 'Mọi khách'),
            csv: (d) => d.nhom_khach.join(', ') || 'Mọi khách',
          },
          { ten: 'Chi nhánh', an: true, ve: (d) => tenPhamVi(d.chi_nhanh_ids, toi.chi_nhanh) },
          { ten: 'Cho gộp', an: true, ve: (d) => (d.gop ? 'Có' : 'Không') },
          { ten: 'Người tạo', an: true, ve: (d) => <NoiNguoi ten={d.nguoi_tao} />, csv: (d) => d.nguoi_tao },
          { ten: 'Ghi chú', an: true, ve: (d) => <CauCoMa cau={d.ghi_chu} />, csv: (d) => d.ghi_chu },
        ]}
      />
      {hop?.viec === 'sua' && <FormDot d={hop.d} dong={dong} xong={xong} />}
      {hop?.d && hop.viec === 'them' && <ThemMa d={hop.d} dong={dong} xong={xong} />}
      {hop?.d && hop.viec === 'phat' && <PhatHanh dot={{ id: hop.d.id, ten: hop.d.ten, con: hop.d.con_lai }} dong={dong} xong={xong} />}
    </>
  );
}

const banDau = (d: DotVoucher | null) => ({
  ma: d?.ma ?? '',
  ten: d?.ten ?? '',
  kieu: d?.kieu ?? ('tien' as DotVoucher['kieu']),
  giam: d?.giam ?? 0,
  giam_toi_da: d?.giam_toi_da ?? 0,
  don_tu: d?.don_tu ?? 0,
  theoNgay: !!d?.hieu_luc_ngay,
  tu_ngay: d?.tu_ngay ?? (d ? '' : ngayVN()),
  den_ngay: d?.den_ngay ?? ngayVN(-30),
  hieu_luc_ngay: d?.hieu_luc_ngay || 30,
  hang: (d?.hang ?? []) as MaTen[],
  nhom: (d?.nhom ?? []) as MaTen[],
  nhom_khach: (d?.nhom_khach ?? []).map((ten) => ({ id: ten, ten })),
  /** Rỗng khác với mọi chi nhánh: nơi duy nhất được dùng đã bị xóa, phải chọn lại rồi mới lưu được. */
  chi_nhanh_ids: d?.chi_nhanh_ids ?? null,
  gop: d?.gop ?? false,
  ghi_chu: d?.ghi_chu ?? '',
  hoat_dong: d?.hoat_dong ?? true,
  so_luong: 10,
  dau: '',
});
type BanDot = ReturnType<typeof banDau>;
const guiDot = (b: BanDot) => ({
  ma: b.ma,
  ten: b.ten,
  kieu: b.kieu,
  giam: b.giam,
  giam_toi_da: b.kieu === 'phan_tram' ? b.giam_toi_da : 0,
  don_tu: b.don_tu,
  tu_ngay: b.theoNgay ? null : b.tu_ngay || null,
  den_ngay: b.theoNgay ? null : b.den_ngay,
  hieu_luc_ngay: b.theoNgay ? b.hieu_luc_ngay : 0,
  hang_ids: b.hang.map((h) => h.id),
  nhom_ids: b.nhom.map((n) => n.id),
  nhom_khach: b.nhom_khach.map((n) => n.ten),
  chi_nhanh_ids: b.chi_nhanh_ids,
  gop: b.gop,
  ghi_chu: b.ghi_chu,
  hoat_dong: b.hoat_dong,
});
function ThemDot({ b, dat }: { b: BanDot; dat: Dispatch<SetStateAction<BanDot>> }) {
  const nhomHang = useDanhMuc<MaTen[]>('/api/nhom-hang');
  const nhomKhach = useDanhMuc<MaTen[]>('/api/nhom-khach');
  const [moSan] = useState(() => b.gop || !!b.chi_nhanh_ids || [b.hang, b.nhom, b.nhom_khach, b.ghi_chu].some((x) => x.length));
  return (
    <details className="them-km" open={moSan}>
      <summary>Thông tin thêm: hàng phải mua, khách, chi nhánh, dùng nhiều voucher</summary>
      <div className="cot">
        <ChonMon
          ten="Trong đơn phải có một trong các hàng này"
          goiY="Tìm hàng, bỏ trống là hàng nào cũng được"
          theo="hang"
          gt={b.hang}
          doi={(hang) => dat({ ...b, hang })}
        />
        <ChonNhieu ten="Hoặc hàng thuộc nhóm" trong="Không cần nhóm nào" ds={nhomHang ?? undefined} gt={b.nhom} doi={(nhom) => dat({ ...b, nhom })} />
        <ChonNhieu
          ten="Nhóm khách được dùng"
          trong="Mọi khách"
          ds={nhomKhach?.map((n) => ({ id: n.ten, ten: n.ten }))}
          gt={b.nhom_khach}
          doi={(nhom_khach) => dat({ ...b, nhom_khach })}
        />
        <OPhamVi
          gt={b.chi_nhanh_ids}
          doi={(chi_nhanh_ids) => dat({ ...b, chi_nhanh_ids })}
          dan="Chi nhánh không chọn sẽ không nhận voucher của đợt này."
        />
        <Tich ten="Cho dùng nhiều voucher trên một hóa đơn" co={b.gop} doi={(gop) => dat({ ...b, gop })} />
        {b.gop && <p className="mo nho">Các voucher dùng chung một hóa đơn đều phải thuộc đợt cho gộp.</p>}
        <O ten="Ghi chú">
          <input value={b.ghi_chu} maxLength={500} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
        </O>
      </div>
    </details>
  );
}

function FormDot({ d, dong, xong }: { d: DotVoucher | null; dong: () => void; xong: () => void }) {
  const [b, dat] = useState(() => banDau(d));
  const l = useLenh();
  const du =
    b.ten.trim() &&
    b.giam > 0 &&
    (b.theoNgay ? b.hieu_luc_ngay > 0 : b.den_ngay && b.den_ngay >= b.tu_ngay) &&
    (d || b.so_luong > 0) &&
    b.chi_nhanh_ids?.length !== 0;
  const luu = () =>
    l.chay(async () => {
      const gt = guiDot(b);
      if (d) return (await sua(`/api/voucher/dot/${d.id}`, gt), bao('Đã lưu đợt voucher'), xong());
      const r = await gui<{ ma: string[]; ma_dot: string }>('/api/voucher/dot', { ...gt, so_luong: b.so_luong, dau: b.dau });
      bao(`Đã tạo đợt ${r.ma_dot} có ${r.ma.length} mã, danh sách mã nằm trong file vừa tải về`);
      await taiMa(r.ma, b, b.theoNgay ? `${b.hieu_luc_ngay} ngày từ ngày phát hành` : ngay(b.den_ngay));
      xong();
    });
  return (
    <Hop
      ten={d ? 'Sửa đợt voucher' : 'Thêm đợt voucher'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !du}
          data-thieu={viSaoMo(!b.theoNgay && !!b.den_ngay && b.den_ngay < b.tu_ngay && 'Ngày kết thúc phải từ ngày bắt đầu trở đi')}
          onClick={luu}
        >
          {d ? 'Lưu' : 'Tạo đợt và tải danh sách mã'}
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Tên đợt" bat>
          <input value={b.ten} maxLength={100} onChange={(e) => dat({ ...b, ten: e.target.value })} />
        </O>
        <O ten="Mã đợt, bỏ trống thì tự đặt">
          <input value={b.ma} maxLength={30} onChange={(e) => dat({ ...b, ma: e.target.value.toUpperCase() })} />
        </O>
        {!d && (
          <>
            <O ten="Số lượng mã của đợt" bat>
              <OSo gt={b.so_luong} toiDa={2000} doi={(so_luong) => dat((x) => ({ ...x, so_luong }))} />
            </O>
            <O ten="Chữ đứng đầu mã">
              <input value={b.dau} maxLength={10} onChange={(e) => dat({ ...b, dau: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} />
            </O>
          </>
        )}
        <O ten="Giảm theo">
          <select value={b.kieu} onChange={(e) => dat({ ...b, kieu: e.target.value as DotVoucher['kieu'], giam: 0 })}>
            <option value="tien">Số tiền</option>
            <option value="phan_tram">Phần trăm</option>
          </select>
        </O>
        <O ten={b.kieu === 'tien' ? 'Giảm bao nhiêu tiền' : 'Giảm bao nhiêu phần trăm'} bat>
          <OSo key={b.kieu} gt={b.giam} toiDa={b.kieu === 'tien' ? 1e11 : 100} doi={(giam) => dat((x) => ({ ...x, giam }))} />
        </O>
        {b.kieu === 'phan_tram' && (
          <O ten="Giảm tối đa, 0 là không giới hạn">
            <OSo gt={b.giam_toi_da} toiDa={1e11} doi={(giam_toi_da) => dat((x) => ({ ...x, giam_toi_da }))} />
          </O>
        )}
        <O ten="Dùng cho hóa đơn từ">
          <OSo gt={b.don_tu} toiDa={1e11} doi={(don_tu) => dat((x) => ({ ...x, don_tu }))} />
        </O>
        <O ten="Hạn dùng tính theo">
          <select value={b.theoNgay ? '1' : ''} onChange={(e) => dat({ ...b, theoNgay: !!e.target.value })}>
            <option value="">Từ ngày đến ngày</option>
            <option value="1">Số ngày kể từ ngày phát hành</option>
          </select>
        </O>
        {b.theoNgay ? (
          <O ten="Hiệu lực mấy ngày kể từ ngày phát hành" bat>
            <OSo gt={b.hieu_luc_ngay} toiDa={3650} doi={(hieu_luc_ngay) => dat((x) => ({ ...x, hieu_luc_ngay }))} />
          </O>
        ) : (
          <>
            <O ten="Dùng từ ngày">
              <input type="date" value={b.tu_ngay} onChange={(e) => dat({ ...b, tu_ngay: e.target.value })} />
            </O>
            <O ten="Đến hết ngày" bat>
              <input type="date" value={b.den_ngay} min={b.tu_ngay} onChange={(e) => dat({ ...b, den_ngay: e.target.value })} />
            </O>
          </>
        )}
      </div>
      <Tich ten="Đang phát hành" co={b.hoat_dong} doi={(hoat_dong) => dat({ ...b, hoat_dong })} />
      <ThemDot b={b} dat={dat} />
      {d && <p className="mo nho">Mức giảm và hạn dùng mới chỉ áp cho mã chưa phát hành. Mã đã đưa cho khách giữ nguyên như lúc phát.</p>}
    </Hop>
  );
}

function ThemMa({ d, dong, xong }: { d: DotVoucher; dong: () => void; xong: () => void }) {
  const [b, dat] = useState({ so_luong: 10, dau: '' });
  const l = useLenh();
  return (
    <Hop
      ten={`Tạo thêm mã cho đợt ${d.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.so_luong}
          onClick={() =>
            l.chay(async () => {
              const r = await gui<{ ma: string[] }>(`/api/voucher/dot/${d.id}/them-ma`, b);
              bao(`Đã tạo thêm ${r.ma.length} mã, danh sách mã nằm trong file vừa tải về`);
              await taiMa(r.ma, d, hanD(d));
              xong();
            })
          }
        >
          Tạo và tải danh sách mã
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Số lượng mã" bat>
          <OSo gt={b.so_luong} toiDa={2000} doi={(so_luong) => dat((x) => ({ ...x, so_luong }))} />
        </O>
        <O ten="Chữ đứng đầu mã">
          <input value={b.dau} maxLength={10} onChange={(e) => dat({ ...b, dau: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} />
        </O>
      </div>
    </Hop>
  );
}

interface KhachTim {
  id: string;
  ma: string;
  ten: string;
  dien_thoai?: string | null;
}
/** Tặng hoặc bán voucher cho khách. Có `ma` thì phát đúng mã đó, không thì lấy lần lượt các mã còn lại. */
export function PhatHanh({
  dot,
  ma,
  dong,
  xong,
}: {
  dot: { id: string; ten: string; con: number };
  ma?: { id: string; ma: string };
  dong: () => void;
  xong: () => void;
}) {
  const [ban, datBan] = useState(false);
  const [b, dat] = useState({ so_luong: 1, gia_ban: 0 });
  const [khach, datKhach] = useState<KhachTim | null>(null);
  const [ra, datRa] = useState<{ ma: string; den_ngay: string }[] | null>(null);
  const tra = useTraBang('tien_mat');
  const l = useLenh();
  const tong = ban ? b.gia_ban * b.so_luong : 0;
  if (ra)
    return (
      <Hop
        ten={ban ? 'Đã bán voucher' : 'Đã tặng voucher'}
        dong={xong}
        duoi={
          <button type="button" className="nut chinh" onClick={xong}>
            Xong
          </button>
        }
      >
        <p>Đọc hoặc nhắn mã cho khách{khach ? ` ${khach.ten}` : ''}:</p>
        <ul className="ds-voucher">
          {ra.map((v) => (
            <li key={v.ma}>
              <b>{v.ma}</b> <span className="mo">dùng đến hết {ngay(v.den_ngay)}</span>
            </li>
          ))}
        </ul>
      </Hop>
    );
  return (
    <Hop
      ten={ma ? `Phát hành mã ${ma.ma}` : `Phát hành voucher đợt ${dot.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !b.so_luong || (ban ? !b.gia_ban : !khach)}
          data-thieu={viSaoMo(!ban && !khach && 'Chọn khách được tặng')}
          onClick={() =>
            l.chay(async () => {
              const r = await gui<{ dong: { ma: string; den_ngay: string }[] }>('/api/voucher/phat-hanh', {
                dot_id: dot.id,
                voucher_id: ma?.id ?? null,
                so_luong: b.so_luong,
                khach_id: khach?.id ?? null,
                gia_ban: ban ? b.gia_ban : 0,
                ...(ban ? tra.gui : {}),
              });
              datRa(r.dong);
            })
          }
        >
          {ban ? `Bán, thu ${vnd(tong)} đ` : 'Tặng cho khách'}
        </button>
      }
    >
      <O ten="Phát hành bằng cách">
        <select value={ban ? '1' : ''} onChange={(e) => datBan(!!e.target.value)}>
          <option value="">Tặng cho khách</option>
          <option value="1">Bán cho khách, thu tiền ngay</option>
        </select>
      </O>
      <div className="o">
        <span>{ban ? 'Khách mua, không chọn là khách lẻ' : 'Khách được tặng'}</span>
        {khach && (
          <b>
            {khach.ten} <span className="mo">{khach.ma}</span>
          </b>
        )}
        <GoiY<KhachTim>
          goiY={khach ? 'Đổi khách khác' : 'Tìm tên, số điện thoại hoặc mã khách'}
          url={(q) => `/api/doi-tac?${thamSo({ loai: 'khach', q, co: 10 })}`}
          ve={(k) => (
            <>
              <b>{k.ten}</b> <span className="mo">{[k.ma, k.dien_thoai].filter(Boolean).join(', ')}</span>
            </>
          )}
          chon={datKhach}
        />
      </div>
      <div className="luoi2">
        {!ma && (
          <O ten={`Số lượng, còn ${vnd(dot.con)} mã`} bat>
            <OSo gt={b.so_luong} toiDa={Math.min(200, dot.con)} doi={(so_luong) => dat((x) => ({ ...x, so_luong }))} />
          </O>
        )}
        {ban && (
          <>
            <O ten="Giá bán một voucher" bat>
              <OSo gt={b.gia_ban} toiDa={1e9} doi={(gia_ban) => dat((x) => ({ ...x, gia_ban }))} />
            </O>
            {tra.o('Khách trả bằng')}
          </>
        )}
      </div>
      {ban && (
        <p className="mo nho">
          Tiền bán voucher vào sổ quỹ và tính là thu nhập ngay hôm nay. Khi khách dùng, hóa đơn được giảm đúng mức của voucher.
        </p>
      )}
    </Hop>
  );
}
