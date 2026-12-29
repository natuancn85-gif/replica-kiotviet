import type { DieuKienKhach } from '../../../shared/kieu.ts';
import { thamSo } from '../api.ts';
import { O, OSo } from '../ui.tsx';
import { OKhuVuc, ONguoi } from './OChung.tsx';

type OSoTien = 'no_tu' | 'no_den' | 'mua_tu' | 'mua_den';
type OSoNgay = 'ngay_no_tu' | 'ngay_no_den' | 'mua_trong_ngay' | 'vang_ngay' | 'moi_trong_ngay';
type ONgay = 'mua_tu_ngay' | 'mua_den_ngay' | 'tao_tu' | 'tao_den' | 'gd_tu' | 'gd_den';
const O_SO: (OSoTien | OSoNgay)[] = ['no_tu', 'no_den', 'mua_tu', 'mua_den', 'ngay_no_tu', 'ngay_no_den', 'mua_trong_ngay', 'vang_ngay', 'moi_trong_ngay']; // biome-ignore format: gọn
const O_CHU: Exclude<keyof DieuKienKhach, OSoTien | OSoNgay>[] = ['nhom', 'mua_tu_ngay', 'mua_den_ngay', 'tao_tu', 'tao_den', 'gd_tu', 'gd_den', 'nguoi_tao', 'phu_trach', 'loai_khach', 'gioi_tinh', 'sinh_nhat', 'khu_vuc', 'zalo']; // biome-ignore format: gọn

/** Bộ lọc ghi sẵn trong địa chỉ trang, để nơi khác mở thẳng danh sách đã lọc. */
export function docDieuKien(ts: URLSearchParams): DieuKienKhach {
  const dk: DieuKienKhach = {};
  for (const k of O_SO) if (Number(ts.get(k))) dk[k] = Number(ts.get(k));
  for (const k of O_CHU) if (ts.get(k)) dk[k] = ts.get(k)!;
  if (ts.get('no') === 'co') dk.no_tu = 1;
  return dk;
}
/** Bỏ ô trống và xếp theo tên ô, nên hai bộ lọc giống nhau thì ra cùng một chuỗi. */
export const chuoiDieuKien = (dk: DieuKienKhach) => {
  const p = new URLSearchParams(thamSo({ ...dk }));
  p.sort();
  return p.toString();
};
export const gonDieuKien = (dk: DieuKienKhach) =>
  Object.fromEntries(Object.entries(dk).filter(([, v]) => v !== undefined && v !== '')) as DieuKienKhach;

/** Các ô lọc ít dùng của danh sách khách, nhà cung cấp. Form nhóm theo điều kiện dùng lại đúng các ô này. */
export function OLocThem({
  khach,
  dk,
  doi,
  xemDu,
  trongForm,
}: {
  khach: boolean;
  dk: DieuKienKhach;
  doi: (o: DieuKienKhach) => void;
  /** Được xem đủ hồ sơ thì mới lọc theo thông tin cá nhân được. */ xemDu: boolean;
  trongForm?: boolean;
}) {
  const so = (k: OSoTien | OSoNgay, ten: string, toiDa: number) => (
    <O ten={ten}>
      <OSo gt={dk[k] ?? null} toiDa={toiDa} doi={(n) => doi({ [k]: n || undefined })} />
    </O>
  );
  const ngay = (k: ONgay, ten: string) => (
    <O ten={ten}>
      <input type="date" value={dk[k] ?? ''} onChange={(e) => doi({ [k]: e.target.value || undefined })} />
    </O>
  );
  const chon = (k: 'loai_khach' | 'gioi_tinh' | 'sinh_nhat' | 'zalo', ten: string, ds: [string, string][]) => (
    <O ten={ten}>
      <select value={dk[k] ?? ''} onChange={(e) => doi({ [k]: e.target.value || undefined })}>
        <option value="">Tất cả</option>
        {ds.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </O>
  );
  const mua = khach ? 'Tổng bán' : 'Tổng mua';
  return (
    <>
      <div className="cap-ngay">
        {so('no_tu', 'Nợ từ', 1e12)}
        {so('no_den', 'Nợ đến', 1e12)}
        {so('ngay_no_tu', 'Số ngày nợ từ', 36500)}
        {so('ngay_no_den', 'Số ngày nợ đến', 36500)}
      </div>
      <fieldset className="nhom-loc">
        <legend>{mua}, chưa trừ trả hàng</legend>
        <div className="cap-ngay">
          {so('mua_tu', `${mua} từ`, 1e12)}
          {so('mua_den', `${mua} đến`, 1e12)}
          {ngay('mua_tu_ngay', 'Tính từ ngày')}
          {ngay('mua_den_ngay', 'Tính đến ngày')}
        </div>
      </fieldset>
      <fieldset className="nhom-loc">
        <legend>Ngày giao dịch cuối</legend>
        <div className="cap-ngay">
          {ngay('gd_tu', 'Từ ngày')}
          {ngay('gd_den', 'Đến ngày')}
        </div>
      </fieldset>
      <fieldset className="nhom-loc">
        <legend>Ngày tạo</legend>
        <div className="cap-ngay">
          {ngay('tao_tu', 'Từ ngày')}
          {ngay('tao_den', 'Đến ngày')}
        </div>
      </fieldset>
      {(trongForm || dk.mua_trong_ngay || dk.vang_ngay || dk.moi_trong_ngay) && (
        <fieldset className="nhom-loc">
          <legend>Tính theo số ngày gần đây, tự đổi mỗi ngày</legend>
          <div className="luoi2">
            {so('mua_trong_ngay', 'Có mua trong mấy ngày qua', 3650)}
            {so('vang_ngay', 'Từng mua, nhưng không mua mấy ngày qua', 3650)}
            {so('moi_trong_ngay', 'Mới thêm trong mấy ngày qua', 3650)}
          </div>
        </fieldset>
      )}
      <ONguoi ten="Người tạo" gt={dk.nguoi_tao ?? ''} doi={(id) => doi({ nguoi_tao: id || undefined })} />
      {khach && (
        <>
          <ONguoi ten="Người phụ trách" gt={dk.phu_trach ?? ''} doi={(id) => doi({ phu_trach: id || undefined })} />
          {chon('loai_khach', 'Loại khách', [
            ['ca_nhan', 'Cá nhân'],
            ['cong_ty', 'Công ty'],
          ])}
        </>
      )}
      {khach && xemDu && (
        <>
          {chon('gioi_tinh', 'Giới tính', [
            ['nam', 'Nam'],
            ['nu', 'Nữ'],
            ['chua', 'Chưa ghi'],
          ])}
          {chon('sinh_nhat', 'Sinh nhật', [
            ['hom_nay', 'Hôm nay'],
            ['bay_ngay', '7 ngày tới'],
            ['thang', 'Tháng này'],
            ['thang_sau', 'Tháng sau'],
          ])}
          {(trongForm || dk.zalo) &&
            chon('zalo', 'Tin Zalo cảm ơn', [
              ['co', 'Đã đồng ý nhận'],
              ['khong', 'Chưa đồng ý'],
            ])}
        </>
      )}
      {xemDu && <OKhuVuc chiTinh gt={{ khu_vuc: dk.khu_vuc ?? '', phuong_xa: '' }} doi={(v) => doi({ khu_vuc: v.khu_vuc || undefined })} />}
    </>
  );
}
