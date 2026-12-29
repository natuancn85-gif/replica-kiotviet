import { Plus } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { type BacKM, HINH_THUC } from '../../../shared/khuyen-mai.ts';
import { soLe, vnd } from '../api.ts';
import { Bang, OTim, the, useCho, useCo } from '../ui.tsx';
import { CauCoMa, CauCoTen } from './CauCoMa.tsx';
import { LOAI } from './ChiTietPhieu.tsx';
import { DsPhieu } from './DsNoi.tsx';
import { type ChuongTrinh, FormKm, SINH_NHAT, THU } from './FormKm.tsx';
import { cachPhay, NoiDot, NoiHang, NoiNguoi, NoiNhomHang, NoiNhomKhach, NutHop } from './Noi.tsx';

const ngay = (s: string) => s.split('-').reverse().join('/');
const tinhTrang = (k: ChuongTrinh): [string, string] =>
  !k.hoat_dong ? ['Đã dừng', 'do'] : k.het_han ? ['Hết hạn', ''] : k.chua_toi ? ['Chưa tới ngày', 'vang'] : ['Đang chạy', 'xanh'];
const cacBac = (k: ChuongTrinh): BacKM[] =>
  k.bac.length ? k.bac : [{ tien_tu: k.tien_tu, sl_tu: Number(k.sl_tu), kieu: k.kieu, muc: Number(k.muc) }];
const tu = (k: ChuongTrinh, b: BacKM) =>
  k.pham_vi === 'hoa_don' ? (b.tien_tu ? `từ ${vnd(b.tien_tu)} đ` : '') : b.sl_tu ? `mua từ ${soLe(b.sl_tu)}` : '';
/** Nơi được áp dụng và mức phải mua, tách đôi để tên hàng, tên nhóm bấm mở được. */
const dieuKien = (k: ChuongTrinh): [string, string] => {
  const [dau, ...con] = cacBac(k);
  const muc = con.length ? '' : tu(k, dau!);
  if (k.pham_vi === 'hoa_don') return ['Hóa đơn', muc && ` ${muc}`];
  const ten = k.pham_vi === 'nhom' ? (/^nhóm\s/i.test(k.nhom ?? '') ? k.nhom : `Nhóm ${k.nhom}`) : k.hang;
  return [ten ?? '', `${muc && `, ${muc}`}${k.kem_tien_tu ? `, hóa đơn từ ${vnd(k.kem_tien_tu)} đ` : ''}`];
};
function OApDung({ k }: { k: ChuongTrinh }) {
  const [ten, muc] = dieuKien(k);
  return (
    <>
      {k.pham_vi === 'nhom' ? <NoiNhomHang id={k.nhom_id} ten={ten} /> : <NoiHang ma={k.hang_ma} ten={ten} />}
      {muc}
    </>
  );
}
const giam = (k: ChuongTrinh, b: BacKM) =>
  b.kieu === 'phan_tram'
    ? `${soLe(b.muc)}%`
    : `${vnd(b.muc)} đ${k.hinh_thuc === 'giam_hang' ? ' mỗi món' : k.pham_vi === 'hoa_don' ? '' : ' mỗi đơn vị cơ bản'}`;
function huong(k: ChuongTrinh, b: BacKM) {
  if (k.hinh_thuc === 'giam') return giam(k, b);
  if (k.hinh_thuc === 'tang_voucher') return `Voucher ${k.dot.find((d) => d.id === b.dot_id)?.ten ?? ''}`;
  const mon = (b.qua ?? []).map((id) => k.mon.find((m) => m.don_vi_id === id)?.ten).filter(Boolean);
  const ten = mon.length > 2 ? `một trong ${mon.length} món` : mon.join(' hoặc ');
  return k.hinh_thuc === 'tang_hang' ? `Tặng ${soLe(b.so_luong)} ${ten}` : `${soLe(b.so_luong)} ${ten} giảm ${giam(k, b)}`;
}
const mucGiam = (k: ChuongTrinh) => {
  const ds = cacBac(k);
  return ds.map((b) => (ds.length > 1 ? `${tu(k, b)}: ${huong(k, b)}` : huong(k, b)));
};
/** Hàng được tặng, được giảm và đợt voucher được tặng thì bấm mở được. */
const noiHuong = (k: ChuongTrinh) =>
  new Map<string, ReactNode>([
    ...k.mon.map((m): [string, ReactNode] => [m.ten, <NoiHang key={m.don_vi_id} ma={m.ma} ten={m.ten} />]),
    ...k.dot.map((d): [string, ReactNode] => [d.ten, <NoiDot key={d.id} ma={d.ma} ten={d.ten} />]),
  ]);
const lich = (k: ChuongTrinh) =>
  [
    k.gio_tu && `${k.gio_tu} đến ${k.gio_den}`,
    k.thu.length && THU.filter(([n]) => k.thu.includes(n)).map(([, t]) => t.toLowerCase()).join(', '), // biome-ignore format: gọn
    k.ngay.length && `ngày ${k.ngay.join(', ')}`,
    k.thang.length && `tháng ${k.thang.join(', ')}`,
  ]
    .filter(Boolean)
    .join('; ');
const khachKhac = (k: ChuongTrinh) => [SINH_NHAT[k.sinh_nhat], k.so_lan_khach && `Mỗi khách ${k.so_lan_khach} lần`].filter(Boolean).join('; ');
const khach = (k: ChuongTrinh) => [k.nhom_khach.length && `Nhóm ${k.nhom_khach.join(', ')}`, khachKhac(k)].filter(Boolean).join('; ') || 'Mọi khách';
function OKhach({ k }: { k: ChuongTrinh }) {
  if (!k.nhom_khach.length) return khach(k);
  const sau = khachKhac(k);
  return (
    <>
      Nhóm {cachPhay(k.nhom_khach.map((t) => <NoiNhomKhach key={t} ten={t} />))}
      {sau && `; ${sau}`}
    </>
  );
}

/** Số hóa đơn đã được hưởng. Bấm vào thì thấy từng hóa đơn. */
function OHoaDon({ k }: { k: ChuongTrinh }) {
  const xem = useCo()(...LOAI.HD!.quyen);
  return k.so_hoa_don && xem ? (
    <NutHop chu={vnd(k.so_hoa_don)} ten={`Hóa đơn hưởng ${k.ten}`}>
      {() => <DsPhieu loai="HD" nguoi loc={{ khuyen_mai: k.id, trang_thai: 'hoan_thanh' }} />}
    </NutHop>
  ) : (
    vnd(k.so_hoa_don)
  );
}

export function KhuyenMai() {
  return <Trang key={useLocation().key} />;
}
function Trang() {
  const [mo, datMo] = useState<ChuongTrinh | 'moi' | null>(null);
  const [q, datQ] = useState(useSearchParams()[0].get('q') ?? '');
  const [tt, datTt] = useState('');
  const [ht, datHt] = useState('');
  const [lan, datLan] = useState(0);
  return (
    <main className="trang">
      <div className="tua">
        <h1>Khuyến mại</h1>
        <OTim gt={q} doi={datQ} goiY="Tìm theo mã hoặc tên" />
        <select aria-label="Lọc tình trạng" style={{ width: 'auto' }} value={tt} onChange={(e) => datTt(e.target.value)}>
          <option value="">Mọi tình trạng</option>
          <option value="chay">Còn trong hạn</option>
          <option value="chua_toi">Chưa tới ngày</option>
          <option value="het_han">Hết hạn</option>
          <option value="dung">Đã dừng</option>
        </select>
        <select aria-label="Lọc hình thức" style={{ width: 'auto' }} value={ht} onChange={(e) => datHt(e.target.value)}>
          <option value="">Mọi hình thức</option>
          {Object.entries(HINH_THUC).map(([v, ten]) => (
            <option key={v} value={v}>
              {ten}
            </option>
          ))}
        </select>
        <button type="button" className="nut chinh day" onClick={() => datMo('moi')}>
          <Plus size={16} />
          Thêm chương trình
        </button>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Tới ngày thì quầy tự giảm, người bán không phải làm gì. Mỗi dòng hàng và mỗi hóa đơn nhận mức lợi nhất, không cộng dồn các chương trình. Dòng
        nào người bán đã giảm tay thì không áp thêm. Hàng tặng thì người bán bấm để lấy.
      </p>
      <Bang<ChuongTrinh>
        url="/api/khuyen-mai"
        loc={{ q: useCho(q), trang_thai: tt, hinh_thuc: ht }}
        lamMoi={lan}
        rong="Chưa có chương trình nào"
        file="khuyen-mai"
        cot={[
          {
            ten: 'Tên chương trình',
            sap: 'ten',
            ve: (k) => (
              <button
                type="button"
                className="nut trong dam"
                style={{ padding: 0, minHeight: 24, color: 'var(--accent)', textAlign: 'left', whiteSpace: 'normal' }}
                onClick={() => datMo(k)}
              >
                {k.ten}
              </button>
            ),
            csv: (k) => k.ten,
          },
          { ten: 'Mã', sap: 'ma', ve: (k) => k.ma },
          { ten: 'Hình thức', ve: (k) => HINH_THUC[k.hinh_thuc] },
          { ten: 'Áp dụng cho', ve: (k) => <OApDung k={k} />, csv: (k) => dieuKien(k).join('') },
          { ten: 'Được hưởng', ve: (k) => mucGiam(k).map((m) => <div key={m}><CauCoTen cau={m} noi={noiHuong(k)} /></div>), csv: (k) => mucGiam(k).join('; ') }, // biome-ignore format: gọn
          { ten: 'Thời gian', sap: 'tu_ngay', ve: (k) => `${ngay(k.tu_ngay)} đến ${ngay(k.den_ngay)}` },
          { ten: 'Chi nhánh', ve: (k) => k.chi_nhanh ?? 'Tất cả' },
          { ten: 'Tình trạng', ve: (k) => the(tinhTrang(k)), csv: (k) => tinhTrang(k)[0] },
          { ten: 'Hóa đơn đã hưởng', so: true, ve: (k) => <OHoaDon k={k} />, csv: (k) => k.so_hoa_don },
          { ten: 'Tiền đã giảm', so: true, ve: (k) => vnd(k.da_giam), csv: (k) => k.da_giam },
          { ten: 'Giờ, thứ, ngày chạy', an: true, ve: (k) => lich(k) || 'Mọi lúc' },
          { ten: 'Khách được hưởng', an: true, ve: (k) => <OKhach k={k} />, csv: khach },
          {
            ten: 'Người bán',
            an: true,
            ve: (k) => (k.nguoi_ban.length ? cachPhay(k.nguoi_ban.map((n) => <NoiNguoi key={n.id} ten={n.ten} />)) : 'Mọi người bán'),
            csv: (k) => k.nguoi_ban.map((n) => n.ten).join(', ') || 'Mọi người bán',
          },
          { ten: 'Người tạo', an: true, ve: (k) => <NoiNguoi ten={k.nguoi_tao} />, csv: (k) => k.nguoi_tao },
          { ten: 'Ghi chú', an: true, ve: (k) => <CauCoMa cau={k.ghi_chu} />, csv: (k) => k.ghi_chu },
        ]}
      />
      {mo && <FormKm k={mo === 'moi' ? null : mo} dong={() => datMo(null)} xong={() => (datMo(null), datLan((n) => n + 1))} />}
    </main>
  );
}
