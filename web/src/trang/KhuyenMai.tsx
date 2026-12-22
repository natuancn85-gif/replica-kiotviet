import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { MaTen } from '../../../shared/kieu.ts';
import { gui, ngayVN, soLe, sua, thamSo, useTai, vnd } from '../api.ts';
import { taiExcel } from '../excel.ts';
import { Bang, bao, Cuon, GoiY, type HangTim, Hop, O, OSo, OTim, Tich, the, useCho, useLenh, useToi, veHang, XacNhan } from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';

interface ChuongTrinh {
  id: string;
  ten: string;
  pham_vi: string;
  nhom_id: string | null;
  nhom: string | null;
  hang_hoa_id: string | null;
  hang: string | null;
  tien_tu: number;
  sl_tu: string;
  kieu: string;
  muc: string;
  tu_ngay: string;
  den_ngay: string;
  chi_nhanh_id: string | null;
  chi_nhanh: string | null;
  hoat_dong: boolean;
  het_han: boolean;
  chua_toi: boolean;
}
interface DongVoucher {
  id: string;
  ma: string;
  dot: string;
  kieu: string;
  giam: number;
  giam_toi_da: number;
  don_tu: number;
  den_ngay: string;
  so_lan: number;
  da_dung: number;
  chung_tu_id: string | null;
  ma_hoa_don: string | null;
  hoat_dong: boolean;
  het_han: boolean;
}

const ngay = (s: string) => s.split('-').reverse().join('/');
const tinhTrang = (k: ChuongTrinh): [string, string] =>
  !k.hoat_dong ? ['Đã dừng', 'do'] : k.het_han ? ['Hết hạn', ''] : k.chua_toi ? ['Chưa tới ngày', 'vang'] : ['Đang chạy', 'xanh'];
const dieuKien = (k: ChuongTrinh) =>
  k.pham_vi === 'hoa_don'
    ? `Hóa đơn${k.tien_tu ? ` từ ${vnd(k.tien_tu)} đ` : ''}`
    : `${k.pham_vi === 'nhom' ? (/^nhóm\s/i.test(k.nhom ?? '') ? k.nhom : `Nhóm ${k.nhom}`) : k.hang}${Number(k.sl_tu) ? `, mua từ ${soLe(k.sl_tu)}` : ''}`;
const mucGiam = (k: ChuongTrinh) =>
  k.kieu === 'phan_tram' ? `${soLe(k.muc)}%` : `${vnd(k.muc)} đ${k.pham_vi === 'hoa_don' ? '' : ' mỗi đơn vị cơ bản'}`;

export function KhuyenMai() {
  const { data, loi, lai } = useTai<ChuongTrinh[]>('/api/khuyen-mai');
  const [mo, datMo] = useState<ChuongTrinh | 'moi' | null>(null);
  return (
    <main className="trang">
      <div className="tua">
        <h1>Khuyến mại</h1>
        <button type="button" className="nut chinh day" onClick={() => datMo('moi')}>
          <Plus size={16} />
          Thêm chương trình
        </button>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Tới ngày thì quầy tự giảm, người bán không phải làm gì. Mỗi dòng hàng và mỗi hóa đơn nhận mức lợi nhất, không cộng dồn các chương trình. Dòng
        nào người bán đã giảm tay thì không áp thêm.
      </p>
      {loi && <p className="loi">{loi}</p>}
      <Cuon className="khoi" style={{ padding: 0 }}>
        <table className="the-dt">
          <thead>
            <tr>
              <th>Tên chương trình</th>
              <th>Áp dụng cho</th>
              <th>Mức giảm</th>
              <th>Thời gian</th>
              <th>Chi nhánh</th>
              <th>Tình trạng</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((k) => (
              <tr key={k.id}>
                <td className="ca-dong" data-ten="Tên chương trình">
                  <button
                    type="button"
                    className="nut trong dam"
                    style={{ padding: 0, minHeight: 24, color: 'var(--accent)' }}
                    onClick={() => datMo(k)}
                  >
                    {k.ten}
                  </button>
                </td>
                <td data-ten="Áp dụng cho">{dieuKien(k)}</td>
                <td data-ten="Mức giảm">{mucGiam(k)}</td>
                <td data-ten="Thời gian">
                  <span style={{ whiteSpace: 'nowrap' }}>{ngay(k.tu_ngay)} –</span> {ngay(k.den_ngay)}
                </td>
                <td data-ten="Chi nhánh">{k.chi_nhanh ?? 'Tất cả'}</td>
                <td data-ten="Tình trạng">{the(tinhTrang(k))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <div className="trong-rong">Chưa có chương trình nào</div>}
      </Cuon>
      {mo && <FormKm k={mo === 'moi' ? null : mo} dong={() => datMo(null)} xong={() => (datMo(null), lai())} />}
    </main>
  );
}

function FormKm({ k, dong, xong }: { k: ChuongTrinh | null; dong: () => void; xong: () => void }) {
  const toi = useToi();
  const nhom = useTai<MaTen[]>('/api/nhom-hang').data;
  const [b, dat] = useState({
    ten: k?.ten ?? '',
    pham_vi: k?.pham_vi ?? 'hoa_don',
    nhom_id: k?.nhom_id ?? '',
    hang_hoa_id: k?.hang_hoa_id ?? '',
    tien_tu: k?.tien_tu ?? 0,
    sl_tu: Number(k?.sl_tu ?? 0),
    kieu: k?.kieu ?? 'phan_tram',
    muc: Number(k?.muc ?? 0),
    tu_ngay: k?.tu_ngay ?? ngayVN(),
    den_ngay: k?.den_ngay ?? ngayVN(-30),
    chi_nhanh_id: k?.chi_nhanh_id ?? '',
    hoat_dong: k?.hoat_dong ?? true,
  });
  const [hang, datHang] = useState(k?.hang ?? '');
  const l = useLenh();
  const du =
    b.ten.trim() &&
    b.muc > 0 &&
    b.tu_ngay &&
    b.den_ngay >= b.tu_ngay &&
    (b.pham_vi !== 'nhom' || b.nhom_id) &&
    (b.pham_vi !== 'hang' || b.hang_hoa_id);
  return (
    <Hop
      ten={k ? 'Sửa chương trình' : 'Thêm chương trình khuyến mại'}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !du}
          onClick={() =>
            l.chay(async () => {
              const gt = { ...b, nhom_id: b.nhom_id || null, hang_hoa_id: b.hang_hoa_id || null, chi_nhanh_id: b.chi_nhanh_id || null };
              await (k ? sua(`/api/khuyen-mai/${k.id}`, gt) : gui('/api/khuyen-mai', gt));
              bao('Đã lưu chương trình khuyến mại');
              xong();
            })
          }
        >
          Lưu
        </button>
      }
    >
      <O ten="Tên chương trình" bat>
        <input value={b.ten} onChange={(e) => dat({ ...b, ten: e.target.value })} />
      </O>
      <div className="luoi2">
        <O ten="Áp dụng cho">
          <select value={b.pham_vi} onChange={(e) => dat({ ...b, pham_vi: e.target.value })}>
            <option value="hoa_don">Cả hóa đơn</option>
            <option value="nhom">Một nhóm hàng</option>
            <option value="hang">Một mặt hàng</option>
          </select>
        </O>
        {b.pham_vi === 'hoa_don' && (
          <O ten="Tiền hàng từ">
            <OSo gt={b.tien_tu} toiDa={1e11} doi={(tien_tu) => dat((x) => ({ ...x, tien_tu }))} />
          </O>
        )}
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
        {b.pham_vi !== 'hoa_don' && (
          <O ten="Mua từ số lượng (đơn vị cơ bản)">
            <OSo gt={b.sl_tu} le={3} toiDa={1e6} doi={(sl_tu) => dat((x) => ({ ...x, sl_tu }))} />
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
            chon={(h) => (datHang(h.ten), dat((x) => ({ ...x, hang_hoa_id: h.hang_hoa_id })))}
          />
        </div>
      )}
      <div className="luoi2">
        <O ten="Kiểu giảm">
          <select value={b.kieu} onChange={(e) => dat({ ...b, kieu: e.target.value, muc: 0 })}>
            <option value="phan_tram">Theo phần trăm</option>
            <option value="tien">Theo số tiền</option>
          </select>
        </O>
        <O ten={b.kieu === 'phan_tram' ? 'Giảm (%)' : b.pham_vi === 'hoa_don' ? 'Giảm (đ)' : 'Giảm mỗi đơn vị cơ bản (đ)'} bat>
          <OSo
            key={b.kieu}
            gt={b.muc}
            le={b.kieu === 'phan_tram' ? 2 : 0}
            toiDa={b.kieu === 'phan_tram' ? 100 : 1e11}
            doi={(muc) => dat((x) => ({ ...x, muc }))}
          />
        </O>
        <O ten="Từ ngày">
          <input type="date" value={b.tu_ngay} onChange={(e) => dat({ ...b, tu_ngay: e.target.value })} />
        </O>
        <O ten="Đến hết ngày">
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
    </Hop>
  );
}

const TT_V = (v: DongVoucher): [string, string] =>
  v.chung_tu_id
    ? ['Đã dùng', '']
    : !v.hoat_dong
      ? ['Đã hủy', 'do']
      : v.so_lan && v.da_dung >= v.so_lan
        ? ['Hết lượt', '']
        : v.het_han
          ? ['Hết hạn', '']
          : ['Còn dùng được', 'xanh'];
export function Voucher() {
  const [q, datQ] = useState('');
  const [tt, datTt] = useState('');
  const [hop, datHop] = useState<'tao' | DongVoucher | null>(null);
  const [lan, datLan] = useState(0);
  const loc = { q: useCho(q), trang_thai: tt };
  return (
    <main className="trang">
      <div className="tua">
        <h1>Voucher, coupon</h1>
        <OTim gt={q} doi={datQ} goiY="Tìm mã hoặc tên đợt" />
        <select aria-label="Tình trạng" style={{ width: 'auto' }} value={tt} onChange={(e) => datTt(e.target.value)}>
          <option value="">Tất cả</option>
          <option value="con">Còn dùng được</option>
          <option value="da_dung">Đã dùng</option>
        </select>
        <button type="button" className="nut chinh day" onClick={() => datHop('tao')}>
          <Plus size={16} />
          Tạo voucher
        </button>
      </div>
      <Bang<DongVoucher>
        url="/api/voucher"
        loc={loc}
        lamMoi={lan}
        rong="Chưa có voucher nào"
        file="voucher"
        cot={[
          { ten: 'Mã', ve: (v) => <b>{v.ma}</b>, csv: (v) => v.ma },
          { ten: 'Đợt', ve: (v) => v.dot },
          { ten: 'Giảm', so: true, ve: (v) => giamV(v), csv: (v) => (v.kieu === 'tien' ? v.giam : giamV(v)) },
          { ten: 'Hóa đơn từ', so: true, ve: (v) => vnd(v.don_tu), csv: (v) => v.don_tu },
          { ten: 'Hạn dùng', ve: (v) => ngay(v.den_ngay) },
          { ten: 'Tình trạng', ve: (v) => the(TT_V(v)), csv: (v) => TT_V(v)[0] },
          {
            ten: 'Đã dùng',
            so: true,
            ve: (v) => (v.so_lan === 1 ? (v.chung_tu_id ? '1/1' : '0/1') : `${v.da_dung}/${v.so_lan || 'không giới hạn'}`),
          },
          {
            ten: 'Dùng ở',
            ve: (v) =>
              v.chung_tu_id ? (
                <NoiPhieu id={v.chung_tu_id} ma={v.ma_hoa_don ?? ''} />
              ) : (
                v.hoat_dong && (
                  <button type="button" className="nut trong" onClick={() => datHop(v)}>
                    Hủy mã
                  </button>
                )
              ),
            csv: (v) => v.ma_hoa_don,
          },
        ]}
      />
      {hop === 'tao' ? (
        <TaoVoucher dong={() => datHop(null)} xong={() => (datHop(null), datLan((n) => n + 1))} />
      ) : (
        hop && (
          <XacNhan
            cau={`Hủy voucher ${hop.ma}? Khách cầm mã này sẽ không dùng được nữa.`}
            nut="Hủy mã"
            dong={() => datHop(null)}
            lam={async () => (await gui(`/api/voucher/${hop.id}/huy`), bao(`Đã hủy mã ${hop.ma}`), datLan((n) => n + 1))}
          />
        )
      )}
    </main>
  );
}

const giamV = (v: DongVoucher) => (v.kieu === 'tien' ? vnd(v.giam) : `${v.giam}%${v.giam_toi_da ? `, tối đa ${vnd(v.giam_toi_da)}` : ''}`);

function TaoVoucher({ dong, xong }: { dong: () => void; xong: () => void }) {
  const [b, dat] = useState({
    ma: '',
    nhieuLan: false,
    so_lan: 100,
    kieu: 'tien',
    giam_toi_da: 0,
    dot: '',
    so_luong: 10,
    dau: '',
    giam: 0,
    don_tu: 0,
    den_ngay: ngayVN(-30),
  });
  const l = useLenh();
  return (
    <Hop
      ten="Tạo voucher"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || (b.nhieuLan ? !b.ma : !b.so_luong) || !b.giam || !b.den_ngay}
          onClick={() =>
            l.chay(async () => {
              const r = await gui<{ ma: string[] }>('/api/voucher', {
                ...b,
                nhieuLan: undefined,
                so_lan: b.nhieuLan ? b.so_lan : 1,
                ma: b.nhieuLan ? b.ma : '',
                so_luong: b.nhieuLan ? 1 : b.so_luong,
                giam_toi_da: b.kieu === 'phan_tram' ? b.giam_toi_da : 0,
              });
              if (b.nhieuLan) return (bao(`Đã tạo mã ${r.ma[0]}`), xong());
              bao(`Đã tạo ${r.ma.length} voucher, danh sách mã nằm trong file vừa tải về`);
              await taiExcel(
                'voucher-moi',
                ['Mã', 'Giảm', 'Hóa đơn từ', 'Hạn dùng'],
                r.ma.map((m) => [m, b.kieu === 'tien' ? b.giam : `${b.giam}%`, b.don_tu, ngay(b.den_ngay)]),
              );
              xong();
            })
          }
        >
          {b.nhieuLan ? 'Tạo mã' : 'Tạo và tải danh sách mã'}
        </button>
      }
    >
      <O ten="Kiểu mã">
        <select value={b.nhieuLan ? '1' : ''} onChange={(e) => dat({ ...b, nhieuLan: !!e.target.value })}>
          <option value="">Voucher: nhiều mã, mỗi mã dùng một lần</option>
          <option value="1">Coupon: một mã, nhiều khách cùng dùng</option>
        </select>
      </O>
      <div className="luoi2">
        <O ten="Tên đợt phát">
          <input value={b.dot} onChange={(e) => dat({ ...b, dot: e.target.value })} />
        </O>
        {b.nhieuLan ? (
          <>
            <O ten="Mã, chữ không dấu và số" bat>
              <input
                value={b.ma}
                maxLength={30}
                placeholder="Ví dụ: TET2027"
                onChange={(e) => dat({ ...b, ma: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
              />
            </O>
            <O ten="Dùng được mấy lần, 0 là không giới hạn">
              <OSo gt={b.so_lan} toiDa={1e6} doi={(so_lan) => dat((x) => ({ ...x, so_lan }))} />
            </O>
          </>
        ) : (
          <O ten="Số lượng mã">
            <OSo gt={b.so_luong} toiDa={500} doi={(so_luong) => dat((x) => ({ ...x, so_luong }))} />
          </O>
        )}
        {!b.nhieuLan && (
          <O ten="Chữ đứng đầu mã">
            <input value={b.dau} maxLength={10} onChange={(e) => dat({ ...b, dau: e.target.value.toUpperCase() })} />
          </O>
        )}
        <O ten="Giảm theo">
          <select value={b.kieu} onChange={(e) => dat({ ...b, kieu: e.target.value, giam: 0 })}>
            <option value="tien">Số tiền</option>
            <option value="phan_tram">Phần trăm</option>
          </select>
        </O>
        {b.kieu === 'phan_tram' && (
          <O ten="Giảm tối đa, 0 là không giới hạn">
            <OSo gt={b.giam_toi_da} toiDa={1e11} doi={(giam_toi_da) => dat((x) => ({ ...x, giam_toi_da }))} />
          </O>
        )}
        <O ten={b.kieu === 'tien' ? 'Giảm bao nhiêu tiền' : 'Giảm bao nhiêu phần trăm'} bat>
          <OSo gt={b.giam} toiDa={b.kieu === 'tien' ? 1e11 : 100} doi={(giam) => dat((x) => ({ ...x, giam }))} />
        </O>
        <O ten="Dùng cho hóa đơn từ">
          <OSo gt={b.don_tu} toiDa={1e11} doi={(don_tu) => dat((x) => ({ ...x, don_tu }))} />
        </O>
        <O ten="Hạn dùng đến hết ngày">
          <input type="date" value={b.den_ngay} min={ngayVN()} onChange={(e) => dat({ ...b, den_ngay: e.target.value })} />
        </O>
      </div>
      <p className="mo">
        {b.nhieuLan ? 'Khách nào biết mã cũng dùng được, cho tới khi hết lượt hoặc hết hạn.' : 'Mỗi mã chỉ dùng được một lần.'} Hủy hóa đơn thì mã
        dùng lại được.
      </p>
    </Hop>
  );
}
