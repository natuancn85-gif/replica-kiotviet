import { ArrowLeftRight, Copy, PackageCheck, Pencil, Printer, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AnTien, DongPhieu, PhieuDayDu } from '../../../shared/kieu.ts';
import type { Quyen } from '../../../shared/quyen.ts';
import { tienTraDong } from '../../../shared/tinh.ts';
import { gio, gui, layChiNhanh, soLe, TRANG_THAI, TT_GIAO, useTai, vnd } from '../api.ts';
import { inChungTu, type MauCo } from '../in.ts';
import { khoaNgau } from '../khoa.ts';
import { bao, baoLoi, Cuon, Hop, O, OSo, the, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { ChiTietDichVu } from './ChiTietDichVu.tsx';
import { guiChon, type LoDong, NutLo, ngayLo } from './Lo.tsx';
import { useTraBang } from './TraBang.tsx';

type PhieuXem = AnTien<PhieuDayDu>;

export const LOAI: Record<string, { ten: string; quyen: Quyen[]; lap?: Quyen; rong: string }> = {
  HD: {
    ten: 'Hóa đơn',
    quyen: ['ban.tao', 'bao_cao.xem'],
    rong: 'Chưa có hóa đơn nào ở đây. Bấm Bán hàng ở góc trên để bán. Đang tìm hay lọc thì bỏ bớt điều kiện',
  },
  DH: {
    ten: 'Đặt hàng',
    quyen: ['ban.tao', 'bao_cao.xem'],
    rong: 'Chưa có đơn đặt hàng nào khớp. Lập đơn ở màn hình bán hàng, nút Đặt hàng, nhận cọc',
  },
  DN: {
    ten: 'Đặt hàng nhập',
    quyen: ['nhap.tao'],
    lap: 'nhap.tao',
    rong: 'Chưa có đơn đặt hàng nhập nào ở đây. Bấm Lập phiếu để đặt hàng nhà cung cấp',
  },
  TH: {
    ten: 'Trả hàng',
    quyen: ['ban.tao', 'tra_hang.tao'],
    lap: 'tra_hang.nhanh',
    rong: 'Chưa có phiếu trả hàng nào ở đây. Khách trả hàng thì mở hóa đơn đã bán rồi bấm Trả hàng',
  },
  PN: { ten: 'Nhập hàng', quyen: ['nhap.tao'], lap: 'nhap.tao', rong: 'Chưa có phiếu nhập nào ở đây. Bấm Lập phiếu để nhập hàng vào kho' },
  TN: { ten: 'Trả hàng nhập', quyen: ['nhap.tao'], rong: 'Chưa có phiếu trả hàng nhập. Mở một phiếu nhập rồi bấm Trả hàng nhập' },
  KK: { ten: 'Kiểm kho', quyen: ['kho.kiem'], lap: 'kho.kiem', rong: 'Chưa có phiếu kiểm nào ở đây. Bấm Lập phiếu để đếm và sửa tồn kho' },
  CH: {
    ten: 'Chuyển hàng',
    quyen: ['kho.chuyen'],
    lap: 'kho.chuyen',
    rong: 'Chưa có phiếu chuyển nào ở đây. Bấm Lập phiếu để gửi hàng sang chi nhánh khác',
  },
  XH: {
    ten: 'Xuất hủy',
    quyen: ['kho.xuat_huy'],
    lap: 'kho.xuat_huy',
    rong: 'Chưa có phiếu xuất hủy nào ở đây. Bấm Lập phiếu khi có hàng hỏng, hết hạn',
  },
  SX: {
    ten: 'Sản xuất',
    quyen: ['kho.san_xuat'],
    lap: 'kho.san_xuat',
    rong: 'Chưa có phiếu sản xuất nào ở đây. Bấm Lập phiếu để làm ra thành phẩm từ nguyên liệu',
  },
  DV: { ten: 'Mua dịch vụ', quyen: ['nhap.tao', 'quy.lap'], rong: 'Chưa có phiếu mua dịch vụ nào ở đây' },
};
/** Dòng bấm nằm cuối màn thì nút vừa mở ra bị khuất: kéo tới vừa đủ thấy. */
const hienRa = (e: HTMLElement | null) => e?.scrollIntoView({ block: 'nearest' });
export const LA_KHO = ['KK', 'CH', 'XH', 'SX'];
/** Mã phiếu bấm được, mở chi tiết ngay tại chỗ. */
/** Ngân hàng đã báo tiền về cho phiếu thu này chưa. */
const DaVe = ({ q }: { q: { so_tien: number; da_ve: number | null } }) =>
  the((q.da_ve ?? 0) >= q.so_tien ? ['Đã thấy tiền về', 'xanh'] : q.da_ve ? [`Mới về ${vnd(q.da_ve)} đ`, 'vang'] : ['Chưa thấy tiền về', 'vang']);
export function NoiPhieu({ id, ma }: { id: string; ma: string }) {
  const [mo, dat] = useState(false);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: khung chỉ bắt sự kiện nổi lên từ nút, đường dẫn bên trong; các nút đó đều dùng được bằng bàn phím
    // biome-ignore lint/a11y/useKeyWithClickEvents: như dòng trên
    <span onClick={(e) => e.stopPropagation()}>
      <button type="button" className="nut trong" style={{ minHeight: 0, padding: 0, color: 'var(--accent)' }} onClick={() => dat(true)}>
        {ma}
      </button>
      {mo && (
        <Hop rong ten={`Phiếu ${ma}`} dong={() => dat(false)}>
          <ChiTietPhieu id={id} lai={() => undefined} />
        </Hop>
      )}
    </span>
  );
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
export function ChiTietPhieu({ id, lai }: { id: string; lai: () => void }) {
  const co = useCo();
  const toi = useToi();
  const di = useNavigate();
  const { data: p, loi, lai: nap } = useTai<PhieuXem>(`/api/chung-tu/${id}`);
  const [hop, datHop] = useState<null | 'huy' | 'sua' | 'tra' | 'nhan' | 'ket'>(null);
  const [mau, datMau] = useState('');
  const mauCo = useTai<MauCo[]>('/api/mau-in').data?.filter((m) => m.loai === p?.loai) ?? [];
  const xong = () => (datHop(null), nap(), lai());
  if (loi) return <p className="loi">{loi}</p>;
  if (!p) return <p className="mo">Đang tải</p>;
  if (p.dich_vu) return <ChiTietDichVu p={p} d={p.dich_vu} xong={xong} />;
  const tien = !LA_KHO.includes(p.loai);
  const laDon = p.loai === 'DH' || p.loai === 'DN';
  const xong_ = p.trang_thai === 'hoan_thanh';
  const conGiao = laDon && ['cho', 'mot_phan'].includes(p.trang_thai);
  const cuaDay = p.chi_nhanh_id === layChiNhanh();
  const huyDuoc =
    cuaDay &&
    ['tam', 'cho', ...(laDon ? [] : ['hoan_thanh']), 'dang_chuyen'].includes(p.trang_thai) &&
    (co('chung_tu.huy') || (p.trang_thai === 'tam' && p.nguoi_tao_id === toi.id));
  const lap = LOAI[p.loai]!.lap;
  const con = laDon ? 0 : (p.tong ?? 0) - p.da_tra - p.tru_no;
  return (
    <>
      {p.trang_thai === 'tam' && cuaDay && lap && co(lap) && (
        <Link className="nut chinh to lam-tiep" ref={hienRa} to={`/phieu/${p.loai}/lap?id=${p.id}`} aria-label="Mở phiếu để làm tiếp">
          <Pencil size={16} />
          Làm tiếp
        </Link>
      )}
      <div className="luoi2" style={{ marginBottom: 12 }}>
        {[
          ['Trạng thái', the(TRANG_THAI[p.trang_thai]!)],
          ['Thời gian', gio(p.thoi_gian)],
          ['Người lập', p.nguoi_tao],
          ...(p.loai === 'HD' ? [['Người bán', p.nguoi_ban], ...(p.kenh ? [['Kênh bán', p.kenh]] : [])] : []),
          ...(p.doi_cung ? [['Đổi hàng cùng', <NoiPhieu key="d" id={p.doi_cung.id} ma={p.doi_cung.ma} />]] : []),
          ...(p.giao
            ? [
                ['Giao hàng', the(TT_GIAO[p.giao.trang_thai]!)],
                ['Người nhận', `${p.giao.nguoi_nhan} ${p.giao.sdt}`],
                ['Địa chỉ giao', p.giao.dia_chi],
                ...(p.giao.doi_tac ? [['Bên giao', p.giao.doi_tac]] : []),
                ...(p.giao.thu_ho ? [['Nhờ thu hộ', `${vnd(p.giao.thu_ho)} đ`]] : []),
                ...(p.giao.phi ? [['Phí trả bên giao', `${vnd(p.giao.phi)} đ`]] : []),
              ]
            : []),
          ...(p.hen_ngay ? [['Hẹn giao', p.hen_ngay.split('-').reverse().join('/')]] : []),
          ...(p.khuyen_mai ? [['Khuyến mại', p.khuyen_mai]] : []),
          ...(p.mat_mang_luc ? [['Bán lúc mất mạng', gio(p.mat_mang_luc)]] : []),
          ...(tien
            ? [
                [
                  ['PN', 'TN', 'DN'].includes(p.loai) ? 'Nhà cung cấp' : 'Khách hàng',
                  p.doi_tac ?? (p.loai === 'HD' || p.loai === 'TH' ? 'Khách lẻ' : 'Không có'),
                ],
              ]
            : []),
          ...(p.chi_nhanh_den
            ? [
                ['Từ', p.chi_nhanh],
                ['Đến', p.chi_nhanh_den],
              ]
            : []),
          ...(p.ma_goc && p.goc_id ? [['Theo phiếu', <NoiPhieu key="g" id={p.goc_id} ma={p.ma_goc} />]] : []),
          ...(p.so_ngoai ? [['Số hóa đơn của nhà cung cấp', p.so_ngoai]] : []),
          ...(p.ly_do ? [['Lý do', p.ly_do]] : []),
          ...(p.nhan_luc ? [['Nhận hàng', `${gio(p.nhan_luc)}, ${p.nhan_boi}`]] : []),
          ...(p.huy_luc ? [['Hủy', `${gio(p.huy_luc)}, ${p.huy_boi}`]] : []),
          ...(p.huy_ly_do ? [['Lý do hủy', p.huy_ly_do]] : []),
          ...(p.ghi_chu ? [['Ghi chú', p.ghi_chu]] : []),
        ].map(([t, v]) => (
          <div key={t as string}>
            <span className="mo nho">{t}</span>
            <br />
            {v}
          </div>
        ))}
      </div>
      <Cuon>
        <table style={{ background: 'var(--bg)' }}>
          <thead>
            <tr>
              <th>Mã hàng</th>
              <th>Tên hàng</th>
              <th>Đơn vị</th>
              {p.loai === 'KK' && <th className="so">Tồn trên sổ</th>}
              <th className="so">{p.loai === 'KK' ? 'Đếm được' : 'Số lượng'}</th>
              {p.loai === 'KK' && <th className="so">Lệch</th>}
              {tien && (
                <>
                  <th className="so">Đơn giá</th>
                  <th className="so">Giảm giá</th>
                  <th className="so">Thành tiền</th>
                </>
              )}
              {!tien && co('gia_von.xem') && <th className="so">Giá trị vốn</th>}
            </tr>
          </thead>
          <tbody>
            {p.dong.map((d) => (
              <tr key={d.id}>
                <td>{d.ma}</td>
                <td>
                  {d.ten}
                  {d.ghi_chu && <div className="mo nho">{d.ghi_chu}</div>}
                  {d.lo && (
                    <div className="nho">
                      {d.theo_doi === 'serial'
                        ? `Serial: ${d.lo.map((x) => x.so_lo).join(', ')}`
                        : d.lo.map((x) => `Lô ${x.so_lo}${x.han_dung ? `, hạn ${ngayLo(x.han_dung)}` : ''}: ${soLe(x.so_luong)}`).join('; ')}
                    </div>
                  )}
                  {d.thanh_phan && (
                    <div className="mo nho">
                      {p.loai === 'SX' ? 'Nguyên liệu: ' : 'Gồm: '}
                      {d.thanh_phan.map((x) => `${soLe(x.so_luong)} ${x.ten}`).join(', ')}
                    </div>
                  )}
                  {Number(d.so_da_tra) > 0 && (
                    <div className={laDon ? 'nho duong' : 'nho am'}>
                      {laDon ? 'Đã giao' : 'Đã trả lại'} {soLe(d.so_da_tra)}
                    </div>
                  )}
                </td>
                <td>{d.ten_don_vi}</td>
                {p.loai === 'KK' && <td className="so">{soLe(Number(d.ton_luc_dem) / Number(d.quy_doi))}</td>}
                <td className="so">{soLe(d.so_luong)}</td>
                {p.loai === 'KK' && (
                  <td className="so">
                    <Lech n={Number(d.so_luong) - Number(d.ton_luc_dem) / Number(d.quy_doi)} />
                  </td>
                )}
                {tien && (
                  <>
                    <td className="so">{vnd(d.don_gia)}</td>
                    <td className="so">{d.giam_gia ? vnd(d.giam_gia) : ''}</td>
                    <td className="so">{vnd(d.thanh_tien)}</td>
                  </>
                )}
                {!tien && co('gia_von.xem') && <td className="so">{vnd(d.gia_tri_von)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </Cuon>
      <div className="hang-nut" style={{ alignItems: 'start', marginTop: 12 }}>
        <div>
          {p.quy.map((q) => (
            <div key={q.id} className="mo">
              {q.ma}: {q.chieu === 'thu' ? 'thu' : 'chi'} {vnd(q.so_tien)} đ, {q.tai_khoan}
              {q.dao_cua_id ? ', phiếu hủy' : ''}
              {q.chieu === 'thu' && q.phuong_thuc === 'chuyen_khoan' && !q.da_huy && !q.dao_cua_id && q.da_ve !== null && <DaVe q={q} />}
            </div>
          ))}
          {p.tra.map((t) => (
            <div key={t.id}>
              {{ TH: 'Phiếu trả ', TN: 'Phiếu trả ', HD: 'Hóa đơn giao ', PN: 'Phiếu nhập ' }[t.loai as string]}
              <NoiPhieu id={t.id} ma={t.ma} />, {vnd(t.tong)} đ{t.trang_thai === 'huy' ? ', đã hủy' : ''}
            </div>
          ))}
        </div>
        {tien && (
          <div className="cap day" style={{ minWidth: 260 }}>
            <span>Tiền hàng</span>
            <b>{vnd(p.tien_hang)}</b>
            {!!p.giam_gia && (
              <>
                <span>Giảm giá</span>
                <b>−{vnd(p.giam_gia)}</b>
              </>
            )}
            {!!p.phu_phi && (
              <>
                <span>{p.loai === 'TH' ? 'Phí trả hàng' : p.loai === 'PN' ? 'Phí trả cho nhà cung cấp' : 'Thu khác'}</span>
                <b>
                  {p.loai === 'TH' && '−'}
                  {vnd(p.phu_phi)}
                </b>
              </>
            )}
            {!!p.diem_dung && (
              <>
                <span>Trong đó trả bằng điểm</span>
                <b>{vnd(p.diem_dung)} điểm</b>
              </>
            )}
            {!!p.chi_phi_khac && (
              <>
                <span>Tiền xe, bốc vác trả người khác</span>
                <b>{vnd(p.chi_phi_khac)}</b>
              </>
            )}
            <span>Tổng cộng</span>
            <b style={{ fontSize: 18 }} data-tong-phieu>
              {vnd(p.tong)}
            </b>
            {!!p.tien_thue && (
              <>
                <span>Trong đó thuế GTGT</span>
                <b>{vnd(p.tien_thue)}</b>
              </>
            )}
            {p.loai !== 'DN' && (
              <>
                <span>
                  {p.loai === 'DH'
                    ? 'Đã đặt cọc'
                    : p.loai === 'HD'
                      ? 'Khách đã trả'
                      : p.loai === 'TH'
                        ? 'Đã trả khách'
                        : p.loai === 'TN'
                          ? 'Nhà cung cấp đã trả'
                          : 'Đã trả nhà cung cấp'}
                </span>
                <b>{vnd(p.da_tra)}</b>
              </>
            )}
            {p.loai === 'DH' && (
              <>
                <span>Cọc chưa dùng</span>
                <b>{vnd(p.coc_con)}</b>
              </>
            )}
            {!!p.tru_coc && (
              <>
                <span>Trong đó trừ cọc</span>
                <b>{vnd(p.tru_coc)}</b>
              </>
            )}
            {!!p.tru_no && (
              <>
                <span>Trừ vào nợ</span>
                <b>{vnd(p.tru_no)}</b>
              </>
            )}
            {con > 0 && (
              <>
                <span>Ghi nợ</span>
                <b className="am">{vnd(con)}</b>
              </>
            )}
          </div>
        )}
        {!tien && p.tong !== null && (
          <div className="cap day">
            <span>{p.loai === 'KK' ? 'Giá trị lệch' : 'Giá trị vốn'}</span>
            <b>{vnd(p.tong)}</b>
          </div>
        )}
      </div>
      <div className="hang-nut" style={{ marginTop: 12 }}>
        {p.trang_thai === 'dang_chuyen' && p.chi_nhanh_den_id === layChiNhanh() && co('kho.chuyen') && (
          <button type="button" className="nut chinh" onClick={() => datHop('nhan')}>
            <PackageCheck size={16} />
            Nhận hàng
          </button>
        )}
        {xong_ && cuaDay && ((p.loai === 'HD' && co('tra_hang.tao')) || p.loai === 'PN') && (
          <button type="button" className="nut chinh" onClick={() => datHop('tra')}>
            <Undo2 size={16} />
            {p.loai === 'HD' ? 'Trả hàng' : 'Trả hàng nhập'}
          </button>
        )}
        {xong_ && cuaDay && p.loai === 'HD' && co('tra_hang.tao') && co('ban.tao') && (
          <Link className="nut" to={`/ban-hang?doi=${p.id}`}>
            <ArrowLeftRight size={16} />
            Đổi hàng
          </Link>
        )}
        {conGiao && cuaDay && (p.loai === 'DH' ? co('ban.tao') : co('nhap.tao')) && (
          <>
            <Link className="nut chinh" to={p.loai === 'DH' ? `/ban-hang?don=${p.id}` : `/phieu/PN/lap?dat=${p.id}`}>
              <PackageCheck size={16} />
              {p.loai === 'DH' ? 'Giao hàng' : 'Nhập hàng về'}
            </Link>
            <button type="button" className="nut" onClick={() => datHop('ket')}>
              Kết thúc đơn
            </button>
          </>
        )}
        {p.trang_thai !== 'tam' && (
          <>
            <button type="button" className="nut" onClick={() => void inChungTu(p, toi.thiet_lap, mau || undefined).catch(baoLoi)}>
              <Printer size={16} />
              In
            </button>
            {mauCo.length > 1 && (
              <select
                aria-label="Mẫu in"
                style={{ width: 'auto' }}
                value={mau || mauCo.find((m) => m.mac_dinh)?.id || ''}
                onChange={(e) => datMau(e.target.value)}
              >
                {!mauCo.some((m) => m.mac_dinh) && <option value="">Mẫu có sẵn</option>}
                {mauCo.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.ten}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
        {p.loai === 'HD' && !p.goc_id && xong_ && cuaDay && co('ban.tao') && co('chung_tu.huy') && (
          <button type="button" className="nut" onClick={() => datHop('sua')}>
            <Pencil size={16} />
            Sửa
          </button>
        )}
        {p.loai === 'HD' && co('ban.tao') && (
          <Link className="nut" to={`/ban-hang?chep=${p.id}`}>
            <Copy size={16} />
            Sao chép
          </Link>
        )}
        {['PN', 'XH', 'CH', 'DN', 'SX'].includes(p.loai) && cuaDay && p.trang_thai !== 'tam' && co(lap!) && (
          <Link className="nut" to={`/phieu/${p.loai}/lap?chep=${p.id}`}>
            <Copy size={16} />
            Sao chép
          </Link>
        )}
        {huyDuoc && (
          <button type="button" className="nut nguy" onClick={() => datHop('huy')}>
            Hủy phiếu
          </button>
        )}
      </div>
      {hop === 'huy' && (
        <XacNhan
          cau={`Hủy ${p.ma}? ${p.trang_thai === 'tam' ? 'Phiếu tạm chưa ghi sổ nên kho và tiền không đổi.' : 'Kho, tiền và công nợ được ghi ngược lại. Phiếu vẫn còn trong danh sách với chữ Đã hủy.'}`}
          nut="Hủy phiếu"
          canLyDo
          dong={() => datHop(null)}
          lam={async (ly_do) => (await gui(`/api/chung-tu/${p.id}/huy`, { ly_do }), bao(`Đã hủy ${p.ma}`), xong())}
        />
      )}
      {hop === 'ket' && <HopKetThuc p={p} dong={() => datHop(null)} xong={xong} />}
      {hop === 'nhan' && (
        <XacNhan
          cau={`Nhận ${p.dong.length} mặt hàng của ${p.ma} vào kho chi nhánh này?`}
          nut="Nhận hàng"
          thuong
          dong={() => datHop(null)}
          lam={async () => (await gui(`/api/chuyen-hang/${p.id}/nhan`), bao(`Đã nhận ${p.ma}`), xong())}
        />
      )}
      {hop === 'sua' && (
        <XacNhan
          cau={`Mở ${p.ma} ra màn hình bán hàng để sửa? Hóa đơn cũ chỉ bị thay khi bạn bấm Thanh toán lại.`}
          nut="Mở để sửa"
          thuong
          dong={() => datHop(null)}
          lam={async () => di(`/ban-hang?sua=${p.id}`)}
        />
      )}
      {hop === 'tra' && <HopTra p={p} dong={() => datHop(null)} xong={xong} />}
    </>
  );
}
export const Lech = ({ n }: { n: number }) => (
  <b className={n < 0 ? 'am' : n > 0 ? 'duong' : ''}>
    {n > 0 && '+'}
    {soLe(n)}
  </b>
);

/** Kết thúc đơn đặt: tiền cọc trả lại bằng đúng cách khách đã đặt, trừ khi người dùng chọn khác. */
function HopKetThuc({ p, dong, xong }: { p: PhieuXem; dong: () => void; xong: () => void }) {
  const coc = p.quy.find((q) => q.chieu === 'thu' && !q.da_huy);
  const tra = useTraBang(coc?.phuong_thuc ?? 'tien_mat', coc?.tai_khoan_id);
  const l = useLenh();
  return (
    <Hop
      ten={`Kết thúc ${p.ma}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut nguy"
          disabled={l.dang}
          onClick={() =>
            l.chay(async () => (await gui(`/api/chung-tu/${p.id}/ket-thuc`, p.coc_con ? tra.gui : {}), bao(`Đã kết thúc ${p.ma}`), xong()))
          }
        >
          Kết thúc đơn
        </button>
      }
    >
      <p>Đơn sẽ đóng lại, không giao phần còn thiếu.</p>
      {!!p.coc_con && (
        <>
          <p>
            Trả lại khách <b>{vnd(p.coc_con)} đ</b> tiền cọc. Hãy chọn đúng nơi tiền đi ra.
          </p>
          <div className="luoi2">{tra.o('Trả tiền cọc bằng')}</div>
        </>
      )}
    </Hop>
  );
}

/** Trả theo hóa đơn bán (HD) hoặc theo phiếu nhập (PN). */
function HopTra({ p, dong, xong }: { p: PhieuXem; dong: () => void; xong: () => void }) {
  const ban = p.loai === 'HD';
  const [khoa] = useState(() => khoaNgau());
  const [sl, datSl] = useState<Record<string, number>>({});
  const [lo, datLo] = useState<Record<string, LoDong[]>>({});
  const [phi, datPhi] = useState(0);
  const tra = useTraBang('tien_mat');
  const [ghi, datGhi] = useState('');
  const l = useLenh();
  const choAm = useToi().thiet_lap.cho_ban_am;
  const [kho, datKho] = useState<Record<string, number>>({});
  // Trả nhà cung cấp: hàng đã bán bớt thì chỉ trả được phần còn trong kho.
  // biome-ignore lint/correctness/useExhaustiveDependencies: tra tồn một lần lúc mở hộp
  useEffect(() => {
    if (!ban && !choAm)
      gui<{ don_vi_id: string; ton: string }[]>('/api/hang-hoa/don-vi', { hang: [...new Set(p.dong.map((d) => d.hang_hoa_id))] }).then(
        (r) => datKho(Object.fromEntries(r.map((v) => [v.don_vi_id, Number(v.ton)]))),
        baoLoi,
      );
  }, []);
  const chuaTra = (d: DongPhieu) => Number(d.so_luong) - Number(d.so_da_tra);
  const con = (d: DongPhieu) =>
    kho[d.don_vi_id] === undefined
      ? chuaTra(d)
      : Math.min(chuaTra(d), Math.max(0, Math.floor((kho[d.don_vi_id]! / Number(d.quy_doi)) * 1000 + 1e-6) / 1000));
  const tienTra = (d: DongPhieu) => {
    return tienTraDong({ thu: d.thanh_tien - d.giam_phan_bo, daTra: d.tien_da_tra, mua: d.so_luong, con: chuaTra(d) }, sl[d.id] ?? 0);
  };
  const hang = p.dong.filter((d) => chuaTra(d) > 0);
  const chon = hang.filter((d) => sl[d.id]);
  const tien = chon.reduce((a, d) => a + tienTra(d), 0);
  const tong = tien - phi;
  const truNo = p.doi_tac_id ? Math.min(Math.max(p.doi_tac_no ?? 0, 0), Math.max(tong, 0)) : 0;
  return (
    <Hop
      rong
      ten={`${ban ? 'Trả hàng' : 'Trả hàng nhập'} theo ${p.ma}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !chon.length || tong < 0}
          onClick={() =>
            l.chay(async () => {
              const chung = {
                khoa_lap: khoa,
                ...tra.gui,
                ghi_chu: ghi,
                dong: chon.map((d) => ({ dong_goc_id: d.id, so_luong: sl[d.id], lo: guiChon(lo[d.id]) })),
              };
              const r = await gui<{ ma: string }>(
                ban ? '/api/tra-hang' : '/api/tra-nhap',
                ban ? { ...chung, hoa_don_id: p.id, phi_tra: phi } : { ...chung, phieu_nhap_id: p.id },
              );
              bao(`Đã lập phiếu ${r.ma}`);
              xong();
            })
          }
        >
          {ban ? 'Nhận trả hàng' : 'Trả nhà cung cấp'}
        </button>
      }
    >
      {!hang.length ? (
        <p>Phiếu này đã trả hết hàng.</p>
      ) : (
        <>
          <div className="hang-nut">
            <p className="mo" style={{ margin: 0 }}>
              Gõ số lượng trả ở từng dòng.
            </p>
            <button type="button" className="nut day" onClick={() => datSl(Object.fromEntries(hang.map((d) => [d.id, con(d)])))}>
              Trả tất cả
            </button>
          </div>
          <Cuon>
            <table className="the-dt the-lap">
              <thead>
                <tr>
                  <th>Tên hàng</th>
                  <th>Đơn vị</th>
                  <th className="so">Còn trả được</th>
                  <th className="so">Số lượng trả</th>
                  <th className="so">Giá trả</th>
                  <th className="so">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {hang.map((d) => (
                  <tr key={d.id}>
                    <td className="ca-dong">
                      {d.ten}
                      {d.lo && !!sl[d.id] && (
                        <div>
                          <NutLo
                            h={{ id: d.hang_hoa_id, ten: d.ten, theo_doi: d.theo_doi }}
                            cach="chon"
                            tuyChon
                            can={sl[d.id]! * Number(d.quy_doi)}
                            donVi={d.don_vi_goc}
                            ds={lo[d.id]}
                            nguon={(d.lo_con ?? []).map((x) => ({ id: x.id, so_lo: x.so_lo, han_dung: x.han_dung, so_luong: Number(x.so_luong) }))}
                            doi={(x, t) => (
                              datLo({ ...lo, [d.id]: x }), x.length && datSl({ ...sl, [d.id]: Math.min(con(d), t / Number(d.quy_doi)) })
                            )}
                          />
                        </div>
                      )}
                    </td>
                    <td className="an-dt">{d.ten_don_vi}</td>
                    <td className="so" data-ten="Còn trả được">
                      {soLe(con(d))}
                      {con(d) < chuaTra(d) && <div className="mo nho">nhập {soLe(d.so_luong)}, kho chỉ còn vậy</div>}
                    </td>
                    <td className="so nhap-dt" data-ten={`Số lượng trả (${d.ten_don_vi})`}>
                      <OSo
                        gt={sl[d.id] ?? 0}
                        le={3}
                        toiDa={con(d)}
                        doi={(n) => datSl((x) => ({ ...x, [d.id]: n }))}
                        aria-label={`Số lượng trả ${d.ten}`}
                        className="o-hep"
                      />
                    </td>
                    <td className="so" data-ten="Giá trả">
                      {vnd((d.thanh_tien - d.giam_phan_bo) / Number(d.so_luong))}
                    </td>
                    <td className="so" data-ten="Thành tiền">
                      {vnd(sl[d.id] ? tienTra(d) : 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Cuon>
          <div className="luoi2">
            {ban && (
              <O ten="Phí trả hàng, trừ vào tiền trả khách">
                <OSo gt={phi} toiDa={tien} doi={datPhi} />
              </O>
            )}
            {tra.o(ban ? 'Trả tiền khách bằng' : 'Nhận tiền bằng')}
            <O ten="Ghi chú">
              <input value={ghi} onChange={(e) => datGhi(e.target.value)} />
            </O>
          </div>
          <div className="cap">
            <span>Tiền hàng trả</span>
            <b>{vnd(tien)}</b>
            {truNo > 0 && (
              <>
                <span>Trừ vào nợ</span>
                <b>{vnd(truNo)}</b>
              </>
            )}
            <span>{ban ? 'Tiền trả khách' : 'Nhà cung cấp trả lại'}</span>
            <b style={{ fontSize: 18 }}>{vnd(tong - truNo)}</b>
          </div>
        </>
      )}
    </Hop>
  );
}
