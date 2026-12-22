import { ArrowLeftRight, Copy, PackageCheck, Pencil, Plus, Printer, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { Quyen } from '../../../shared/quyen.ts';
import { tienDong, tinhHoaDon } from '../../../shared/tinh.ts';
import { gio, gui, KY, lay, layChiNhanh, PHUONG_THUC, soLe, thamSo, TRANG_THAI, TT_GIAO, useTai, vnd, type Dong } from '../api.ts';
import { khoaNgau } from '../khoa.ts';
import { inChungTu, type MauCo } from '../in.ts';
import {
  Bang,
  bao,
  baoLoi,
  ChonKy,
  GoiY,
  Hop,
  O,
  OSo,
  OTim,
  the,
  useCho,
  useCo,
  useLenh,
  useToi,
  veHang,
  XacNhan,
  type Cot,
  type HangTim,
} from '../ui.tsx';
import { FormDoiTac } from './DoiTac.tsx';
import { guiChon, guiNhap, NutLo, ngayLo, type LoDong } from './Lo.tsx';

export const LOAI: Record<string, { ten: string; quyen: Quyen[]; lap?: Quyen; rong: string }> = {
  HD: { ten: 'Hóa đơn', quyen: ['ban.tao', 'bao_cao.xem'], rong: 'Không có hóa đơn nào khớp' },
  DH: {
    ten: 'Đặt hàng',
    quyen: ['ban.tao', 'bao_cao.xem'],
    rong: 'Chưa có đơn đặt hàng nào khớp. Lập đơn ở màn hình bán hàng, nút Đặt hàng, nhận cọc',
  },
  DN: { ten: 'Đặt hàng nhập', quyen: ['nhap.tao'], lap: 'nhap.tao', rong: 'Chưa có đơn đặt hàng nhập nào khớp' },
  TH: { ten: 'Trả hàng', quyen: ['ban.tao', 'tra_hang.tao'], lap: 'tra_hang.nhanh', rong: 'Không có phiếu trả hàng nào khớp' },
  PN: { ten: 'Nhập hàng', quyen: ['nhap.tao'], lap: 'nhap.tao', rong: 'Chưa có phiếu nhập nào khớp' },
  TN: { ten: 'Trả hàng nhập', quyen: ['nhap.tao'], rong: 'Chưa có phiếu trả hàng nhập. Mở một phiếu nhập rồi bấm Trả hàng nhập' },
  KK: { ten: 'Kiểm kho', quyen: ['kho.kiem'], lap: 'kho.kiem', rong: 'Chưa có phiếu kiểm nào khớp' },
  CH: { ten: 'Chuyển hàng', quyen: ['kho.chuyen'], lap: 'kho.chuyen', rong: 'Chưa có phiếu chuyển nào khớp' },
  XH: { ten: 'Xuất hủy', quyen: ['kho.xuat_huy'], lap: 'kho.xuat_huy', rong: 'Chưa có phiếu xuất hủy nào khớp' },
  SX: { ten: 'Sản xuất', quyen: ['kho.san_xuat'], lap: 'kho.san_xuat', rong: 'Chưa có phiếu sản xuất nào khớp' },
};
const LA_KHO = ['KK', 'CH', 'XH', 'SX'];
const ChonPT = ({ gt, doi }: { gt: string; doi: (s: string) => void }) => (
  <select aria-label="Trả bằng" value={gt} onChange={(e) => doi(e.target.value)}>
    {Object.entries(PHUONG_THUC).map(([k, t]) => (
      <option key={k} value={k}>
        {t}
      </option>
    ))}
  </select>
);

/** Mã phiếu bấm được, mở chi tiết ngay tại chỗ. */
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
function ChiTietPhieu({ id, lai }: { id: string; lai: () => void }) {
  const co = useCo();
  const toi = useToi();
  const di = useNavigate();
  const { data: p, loi, lai: nap } = useTai<Dong>(`/api/chung-tu/${id}`);
  const [hop, datHop] = useState<null | 'huy' | 'sua' | 'tra' | 'nhan' | 'ket'>(null);
  const [mau, datMau] = useState('');
  const mauCo = useTai<MauCo[]>('/api/mau-in').data?.filter((m) => m.loai === p?.loai) ?? [];
  const xong = () => (datHop(null), nap(), lai());
  if (loi) return <p className="loi">{loi}</p>;
  if (!p) return <p className="mo">Đang tải</p>;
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
  const con = laDon ? 0 : p.tong - p.da_tra - p.tru_no;
  return (
    <>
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
          ...(p.ma_goc ? [['Theo phiếu', <NoiPhieu key="g" id={p.goc_id} ma={p.ma_goc} />]] : []),
          ...(p.so_ngoai ? [['Số hóa đơn của nhà cung cấp', p.so_ngoai]] : []),
          ...(p.ly_do ? [['Lý do', p.ly_do]] : []),
          ...(p.nhan_luc ? [['Nhận hàng', `${gio(p.nhan_luc)}, ${p.nhan_boi}`]] : []),
          ...(p.huy_luc ? [['Hủy', `${gio(p.huy_luc)}, ${p.huy_boi}`]] : []),
          ...(p.ghi_chu ? [['Ghi chú', p.ghi_chu]] : []),
        ].map(([t, v]) => (
          <div key={t as string}>
            <span className="mo nho">{t}</span>
            <br />
            {v}
          </div>
        ))}
      </div>
      <div className="cuon">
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
            {p.dong.map((d: Dong) => (
              <tr key={d.id}>
                <td>{d.ma}</td>
                <td>
                  {d.ten}
                  {d.ghi_chu && <div className="mo nho">{d.ghi_chu}</div>}
                  {d.lo && (
                    <div className="nho">
                      {d.theo_doi === 'serial'
                        ? `Serial: ${d.lo.map((x: Dong) => x.so_lo).join(', ')}`
                        : d.lo.map((x: Dong) => `Lô ${x.so_lo}${x.han_dung ? `, hạn ${ngayLo(x.han_dung)}` : ''}: ${soLe(x.so_luong)}`).join('; ')}
                    </div>
                  )}
                  {d.thanh_phan && (
                    <div className="mo nho">
                      {p.loai === 'SX' ? 'Nguyên liệu: ' : 'Gồm: '}
                      {d.thanh_phan.map((x: Dong) => `${soLe(x.so_luong)} ${x.ten}`).join(', ')}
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
      </div>
      <div className="hang-nut" style={{ alignItems: 'start', marginTop: 12 }}>
        <div>
          {p.quy.map((q: Dong) => (
            <div key={q.id} className="mo">
              {q.ma}: {q.chieu === 'thu' ? 'thu' : 'chi'} {vnd(q.so_tien)} đ, {q.tai_khoan}
              {q.dao_cua_id ? ', phiếu hủy' : ''}
            </div>
          ))}
          {p.tra.map((t: Dong) => (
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
                <span>{p.loai === 'TH' ? 'Phí trả hàng' : p.loai === 'PN' ? 'Chi phí nhập' : 'Thu khác'}</span>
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
                <span>Chi phí trả bên khác</span>
                <b>{vnd(p.chi_phi_khac)}</b>
              </>
            )}
            <span>Tổng cộng</span>
            <b style={{ fontSize: 18 }}>{vnd(p.tong)}</b>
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
        {p.trang_thai === 'tam' && cuaDay && lap && co(lap) && (
          <Link className="nut chinh" to={`/phieu/${p.loai}/lap?id=${p.id}`}>
            <Pencil size={16} />
            Mở phiếu để làm tiếp
          </Link>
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
      {hop === 'ket' && (
        <XacNhan
          cau={`Kết thúc ${p.ma}, không giao phần còn lại?${p.coc_con ? ` Trả lại khách ${vnd(p.coc_con)} đ tiền cọc bằng tiền mặt.` : ''}`}
          nut="Kết thúc đơn"
          dong={() => datHop(null)}
          lam={async () => (await gui(`/api/chung-tu/${p.id}/ket-thuc`), bao(`Đã kết thúc ${p.ma}`), xong())}
        />
      )}
      {hop === 'nhan' && (
        <XacNhan
          cau={`Nhận ${p.dong.length} mặt hàng của ${p.ma} vào kho chi nhánh này?`}
          nut="Nhận hàng"
          dong={() => datHop(null)}
          lam={async () => (await gui(`/api/chuyen-hang/${p.id}/nhan`), bao(`Đã nhận ${p.ma}`), xong())}
        />
      )}
      {hop === 'sua' && (
        <XacNhan
          cau={`Mở ${p.ma} ra màn hình bán hàng để sửa? Hóa đơn cũ chỉ bị thay khi bạn bấm Thanh toán lại.`}
          nut="Mở để sửa"
          dong={() => datHop(null)}
          lam={async () => di(`/ban-hang?sua=${p.id}`)}
        />
      )}
      {hop === 'tra' && <HopTra p={p} dong={() => datHop(null)} xong={xong} />}
    </>
  );
}
const Lech = ({ n }: { n: number }) => (
  <b className={n < 0 ? 'am' : n > 0 ? 'duong' : ''}>
    {n > 0 && '+'}
    {soLe(n)}
  </b>
);

/** Trả theo hóa đơn bán (HD) hoặc theo phiếu nhập (PN). */
function HopTra({ p, dong, xong }: { p: Dong; dong: () => void; xong: () => void }) {
  const ban = p.loai === 'HD';
  const [khoa] = useState(() => khoaNgau());
  const [sl, datSl] = useState<Record<string, number>>({});
  const [lo, datLo] = useState<Record<string, LoDong[]>>({});
  const [phi, datPhi] = useState(0);
  const [pt, datPt] = useState('tien_mat');
  const [ghi, datGhi] = useState('');
  const l = useLenh();
  const con = (d: Dong) => Number(d.so_luong) - Number(d.so_da_tra);
  const tienTra = (d: Dong) => {
    const n = sl[d.id] ?? 0;
    const thu = d.thanh_tien - d.giam_phan_bo;
    return n === con(d) ? thu - d.tien_da_tra : Math.min(Math.round((thu * n) / Number(d.so_luong)), thu - d.tien_da_tra);
  };
  const hang = p.dong.filter((d: Dong) => con(d) > 0);
  const chon = hang.filter((d: Dong) => sl[d.id]);
  const tien = chon.reduce((a: number, d: Dong) => a + tienTra(d), 0);
  const tong = tien - phi;
  const truNo = p.doi_tac_id ? Math.min(Math.max(p.doi_tac_no, 0), Math.max(tong, 0)) : 0;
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
                phuong_thuc: pt,
                ghi_chu: ghi,
                dong: chon.map((d: Dong) => ({ dong_goc_id: d.id, so_luong: sl[d.id], lo: guiChon(lo[d.id]) })),
              };
              const r = await gui(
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
            <button type="button" className="nut day" onClick={() => datSl(Object.fromEntries(hang.map((d: Dong) => [d.id, con(d)])))}>
              Trả tất cả
            </button>
          </div>
          <div className="cuon">
            <table>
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
                {hang.map((d: Dong) => (
                  <tr key={d.id}>
                    <td>
                      {d.ten}
                      {d.lo && !!sl[d.id] && (
                        <div>
                          <NutLo
                            h={{ id: d.hang_hoa_id, ten: d.ten, theo_doi: d.theo_doi }}
                            cach="chon"
                            tuyChon
                            can={sl[d.id]! * Number(d.quy_doi)}
                            donVi={d.ten_don_vi}
                            ds={lo[d.id]}
                            nguon={d.lo.map((x: Dong) => ({ id: x.id, so_lo: x.so_lo, han_dung: x.han_dung, so_luong: Number(x.so_luong) }))}
                            doi={(x, t) => (
                              datLo({ ...lo, [d.id]: x }), x.length && datSl({ ...sl, [d.id]: Math.min(con(d), t / Number(d.quy_doi)) })
                            )}
                          />
                        </div>
                      )}
                    </td>
                    <td>{d.ten_don_vi}</td>
                    <td className="so">{soLe(con(d))}</td>
                    <td className="so">
                      <OSo
                        gt={sl[d.id] ?? 0}
                        le={3}
                        toiDa={con(d)}
                        doi={(n) => datSl((x) => ({ ...x, [d.id]: n }))}
                        aria-label={`Số lượng trả ${d.ten}`}
                        style={{ width: 90 }}
                      />
                    </td>
                    <td className="so">{vnd((d.thanh_tien - d.giam_phan_bo) / Number(d.so_luong))}</td>
                    <td className="so">{vnd(sl[d.id] ? tienTra(d) : 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="luoi2">
            {ban && (
              <O ten="Phí trả hàng, trừ vào tiền trả khách">
                <OSo gt={phi} toiDa={tien} doi={datPhi} />
              </O>
            )}
            <O ten={ban ? 'Trả tiền khách bằng' : 'Nhận tiền bằng'}>
              <ChonPT gt={pt} doi={datPt} />
            </O>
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

export default function DanhSachPhieu() {
  const loai = useParams().loai ?? 'HD';
  return LOAI[loai] ? (
    <DanhSach key={loai} loai={loai} />
  ) : (
    <main className="trang">
      <p className="loi">Không có trang này.</p>
    </main>
  );
}
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
function DanhSach({ loai }: { loai: string }) {
  const co = useCo();
  const c = LOAI[loai]!;
  const [ts] = useSearchParams();
  const kho = LA_KHO.includes(loai);
  const nhap = ['PN', 'TN', 'DN'].includes(loai);
  const don = loai === 'DH' || loai === 'DN';
  const [ky, datKy] = useState<[string, string]>(() => (ts.get('tt') ? ['', ''] : KY.thang_nay![1]()));
  const [q, datQ] = useState('');
  const [loc, datLoc] = useState({ trang_thai: ts.get('tt') ?? '', nguoi: '', phuong_thuc: '', con_no: '', kenh: '' });
  const kenh = useToi().thiet_lap.kenh_ban;
  const [nhanh, datNhanh] = useState(false);
  const [lan, datLan] = useState(0);
  const { data: nguoi } = useTai<Dong[]>('/api/nguoi-dung/ten');
  const chon = (k: keyof typeof loc, ten: string, ds: [string, string][]) => (
    <O ten={ten}>
      <select value={loc[k]} onChange={(e) => datLoc({ ...loc, [k]: e.target.value })}>
        <option value="">Tất cả</option>
        {ds.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </O>
  );
  const tt = (
    don
      ? ['tam', 'cho', 'mot_phan', 'hoan_thanh', 'huy']
      : loai === 'CH'
        ? ['tam', 'dang_chuyen', 'da_nhan', 'huy']
        : loai === 'HD' || loai === 'TH' || loai === 'TN'
          ? ['hoan_thanh', 'huy']
          : ['tam', 'hoan_thanh', 'huy']
  ).map((k) => [k, TRANG_THAI[k]![0]] as [string, string]);
  const tienCot = (ten: string, k: string, sap?: string): Cot => ({
    ten,
    so: true,
    sap,
    ve: (r) => vnd(r[k]),
    csv: (r) => r[k],
    tong: (t) => vnd(t[k]),
  });
  const cot: Cot[] = [
    { ten: 'Mã phiếu', sap: 'ma', ve: (r) => <b>{r.ma}</b>, csv: (r) => r.ma },
    { ten: 'Thời gian', sap: 'thoi_gian', ve: (r) => gio(r.thoi_gian) },
    ...(loai === 'CH'
      ? [
          { ten: 'Từ chi nhánh', ve: (r: Dong) => r.chi_nhanh },
          { ten: 'Đến chi nhánh', ve: (r: Dong) => r.chi_nhanh_den },
        ]
      : []),
    ...(!kho ? [{ ten: nhap ? 'Nhà cung cấp' : 'Khách hàng', ve: (r: Dong) => r.doi_tac ?? (nhap ? '' : 'Khách lẻ') }] : []),
    ...(loai === 'TH' || loai === 'TN' ? [{ ten: 'Theo phiếu', ve: (r: Dong) => r.ma_goc ?? 'Trả nhanh' }] : []),
    ...(loai === 'XH' ? [{ ten: 'Lý do', ve: (r: Dong) => r.ly_do }] : []),
    ...(kho ? [{ ten: 'Số mặt hàng', so: true, ve: (r: Dong) => r.so_mat_hang }] : []),
    ...(don ? [{ ten: 'Hẹn giao', ve: (r: Dong) => r.hen_ngay?.split('-').reverse().join('/') ?? '' }] : []),
    ...(loai === 'HD' || loai === 'PN' ? [tienCot('Tiền hàng', 'tien_hang'), tienCot('Giảm giá', 'giam_gia')] : []),
    ...(!kho
      ? [
          tienCot(nhap || don || loai === 'TH' ? 'Tổng cộng' : 'Khách phải trả', 'tong', 'tong'),
          ...(loai === 'DN' ? [] : [tienCot(loai === 'DH' ? 'Đã đặt cọc' : loai === 'HD' ? 'Khách đã trả' : 'Đã thanh toán', 'da_tra', 'da_tra')]),
        ]
      : co('gia_von.xem')
        ? [tienCot('Giá trị vốn', 'tong', 'tong')]
        : []),
    { ten: 'Người lập', ve: (r) => r.nguoi_tao },
    {
      ten: 'Trạng thái',
      ve: (r) => (
        <>
          {the(TRANG_THAI[r.trang_thai]!)}
          {r.ma_tra && !don && (
            <span className="the" style={{ marginLeft: 4 }}>
              Có trả hàng
            </span>
          )}
        </>
      ),
      csv: (r) => TRANG_THAI[r.trang_thai]![0],
    },
  ];
  return (
    <main className="trang">
      <div className="tua">
        <h1>{c.ten}</h1>
        <OTim
          gt={q}
          doi={datQ}
          goiY={kho ? 'Tìm mã phiếu, tên hàng' : nhap ? 'Tìm mã phiếu, nhà cung cấp, tên hàng' : 'Tìm mã phiếu, khách, tên hàng'}
        />
        {(loai === 'HD' || loai === 'DH') && co('ban.tao') && (
          <Link className="nut chinh day" to="/ban-hang">
            <Plus size={16} />
            Bán hàng
          </Link>
        )}
        {loai === 'TH' && co('tra_hang.nhanh') && (
          <button type="button" className="nut chinh day" onClick={() => datNhanh(true)}>
            <Plus size={16} />
            Trả hàng không cần hóa đơn
          </button>
        )}
        {c.lap && loai !== 'TH' && co(c.lap) && (
          <Link className="nut chinh day" to={`/phieu/${loai}/lap`}>
            <Plus size={16} />
            Lập phiếu
          </Link>
        )}
      </div>
      {loai === 'TH' && <p className="mo">Khách còn hóa đơn thì mở hóa đơn đó ở mục Hóa đơn rồi bấm Trả hàng, tiền hoàn sẽ tính đúng giá đã bán.</p>}
      <div className="co-loc">
        <aside className="khoi loc">
          <ChonKy ky={ky} doi={datKy} />
          {chon('trang_thai', 'Trạng thái', tt)}
          {chon(
            'nguoi',
            loai === 'HD' ? 'Người bán, người lập' : 'Người lập',
            (nguoi ?? []).map((n) => [n.id, n.ten]),
          )}
          {loai === 'HD' && (
            <>
              {chon('phuong_thuc', 'Phương thức', Object.entries(PHUONG_THUC))}
              {chon('con_no', 'Công nợ', [['1', 'Hóa đơn chưa trả đủ']])}
              {chon(
                'kenh',
                'Kênh bán',
                kenh.map((k) => [k, k]),
              )}
            </>
          )}
        </aside>
        <Bang
          url="/api/chung-tu"
          loc={{ loai, tu: ky[0], den: ky[1], q: useCho(q), ...loc }}
          cot={cot}
          lamMoi={lan}
          file={c.ten.toLowerCase().replaceAll(' ', '-')}
          rong={c.rong}
          toanThoiGian={() => datKy(['', ''])}
          moSan={q || undefined}
          chiTiet={(r, lai) => <ChiTietPhieu id={r.id} lai={lai} />}
        />
      </div>
      {nhanh && <TraNhanh dong={() => datNhanh(false)} xong={() => (datNhanh(false), datLan(lan + 1))} />}
    </main>
  );
}

interface DongPhieu {
  dongDat?: string;
  dv: string;
  hang: string;
  ma: string;
  ten: string;
  donVi: string;
  quyDoi: number;
  sl: number | null;
  gia: number;
  giam: number;
  ton: number;
  ghiChu: string;
  theoDoi: string;
  lo?: LoDong[] | null;
}
const tuHang = (h: HangTim, sl: number | null = 1): DongPhieu => ({
  dv: h.don_vi_id,
  hang: h.hang_hoa_id,
  ma: h.ma,
  ten: h.ten,
  donVi: h.don_vi,
  quyDoi: Number(h.quy_doi),
  sl,
  gia: 0,
  giam: 0,
  ton: Number(h.ton),
  ghiChu: '',
  theoDoi: h.theo_doi,
  lo: null,
});

function TraNhanh({ dong, xong }: { dong: () => void; xong: () => void }) {
  const [khoa] = useState(() => khoaNgau());
  const [ds, dat] = useState<DongPhieu[]>([]);
  const [khach, datKhach] = useState<Dong | null>(null);
  const [phi, datPhi] = useState(0);
  const [pt, datPt] = useState('tien_mat');
  const l = useLenh();
  const tien = ds.reduce((a, d) => a + tienDong(d.sl ?? 0, d.gia), 0);
  const sua = (i: number, o: Partial<DongPhieu>) => dat((x) => x.map((d, j) => (j === i ? { ...d, ...o } : d)));
  const truNo = khach ? Math.min(Math.max(khach.no, 0), Math.max(tien - phi, 0)) : 0;
  return (
    <Hop
      rong
      ten="Trả hàng không cần hóa đơn"
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={l.dang || !ds.length || ds.some((d) => !d.sl) || phi > tien}
          onClick={() =>
            l.chay(
              async () => (
                bao(
                  `Đã lập phiếu ${(await gui('/api/tra-hang', { khoa_lap: khoa, khach_id: khach?.id ?? null, phi_tra: phi, phuong_thuc: pt, dong: ds.map((d) => ({ don_vi_id: d.dv, so_luong: d.sl, don_gia: d.gia, lo_moi: d.lo?.length ? guiNhap(d.lo) : null })) })).ma}`,
                ),
                xong()
              ),
            )
          }
        >
          Nhận trả hàng
        </button>
      }
    >
      <GoiY<HangTim>
        goiY="Tìm hàng khách trả hoặc quét mã"
        nhanh
        url={(q) => `/api/hang-hoa/tim?${thamSo({ q, co: 12 })}`}
        ve={veHang}
        chon={(h) =>
          dat((x) =>
            x.some((d) => d.dv === h.don_vi_id)
              ? x.map((d) => (d.dv === h.don_vi_id ? { ...d, sl: (d.sl ?? 0) + 1 } : d))
              : [...x, { ...tuHang(h), gia: h.gia_ban }],
          )
        }
      />
      {!!ds.length && (
        <div className="cuon">
          <table>
            <thead>
              <tr>
                <th>Tên hàng</th>
                <th>Đơn vị</th>
                <th className="so">Số lượng</th>
                <th className="so">Giá trả</th>
                <th className="so">Thành tiền</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {ds.map((d, i) => (
                <tr key={d.dv}>
                  <td>
                    {d.ten}
                    <NutLo
                      h={{ id: d.hang, ten: d.ten, theo_doi: d.theoDoi }}
                      cach="nhap"
                      can={(d.sl ?? 0) * d.quyDoi}
                      donVi={d.donVi}
                      ds={d.lo}
                      doi={(lo, t) => sua(i, { lo, sl: t / d.quyDoi })}
                    />
                  </td>
                  <td>{d.donVi}</td>
                  <td className="so">
                    <OSo gt={d.sl} le={3} toiDa={1e6} doi={(sl) => sua(i, { sl })} aria-label={`Số lượng ${d.ten}`} style={{ width: 80 }} />
                  </td>
                  <td className="so">
                    <OSo gt={d.gia} toiDa={1e10} doi={(gia) => sua(i, { gia })} aria-label={`Giá trả ${d.ten}`} style={{ width: 120 }} />
                  </td>
                  <td className="so">{vnd(tienDong(d.sl ?? 0, d.gia))}</td>
                  <td>
                    <button type="button" className="nut trong" aria-label={`Bỏ ${d.ten}`} onClick={() => dat(ds.filter((_, j) => j !== i))}>
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {khach ? (
        <div className="hang-nut">
          <span>
            Khách: <b>{khach.ten}</b>
          </span>
          <button type="button" className="nut" onClick={() => datKhach(null)}>
            Đổi khách
          </button>
        </div>
      ) : (
        <GoiY<Dong>
          goiY="Khách lẻ. Tìm khách để trừ nợ"
          url={(q) => `/api/doi-tac?${thamSo({ loai: 'khach', q, co: 10 })}`}
          ve={(k) => (
            <span>
              <b>{k.ten}</b> {k.sdt}
            </span>
          )}
          chon={datKhach}
        />
      )}
      <div className="luoi2">
        <O ten="Phí trả hàng">
          <OSo gt={phi} toiDa={tien} doi={datPhi} />
        </O>
        <O ten="Trả tiền khách bằng">
          <ChonPT gt={pt} doi={datPt} />
        </O>
      </div>
      <div className="cap">
        {truNo > 0 && (
          <>
            <span>Trừ vào nợ</span>
            <b>{vnd(truNo)}</b>
          </>
        )}
        <span>Tiền trả khách</span>
        <b style={{ fontSize: 18 }}>{vnd(tien - phi - truNo)}</b>
      </div>
    </Hop>
  );
}

/** Thành phần của các hàng đang sản xuất. */
function useThanhPhan(hang: string[]) {
  const [tp, dat] = useState<Record<string, Dong[]>>({});
  const thieu = hang.filter((h) => !tp[h]).join();
  useEffect(() => {
    if (thieu)
      void Promise.all(thieu.split(',').map((h) => lay<Dong>(`/api/hang-hoa/${h}`))).then(
        (r) => dat((x) => ({ ...x, ...Object.fromEntries(r.map((h) => [h.id, h.thanh_phan])) })),
        baoLoi,
      );
  }, [thieu]);
  return tp;
}
function congTp(ds: DongPhieu[], tp: Record<string, Dong[]>) {
  const m = new Map<string, { ten: string; don_vi: string; can: number; ton: number }>();
  for (const d of ds)
    for (const t of tp[d.hang] ?? []) {
      const k = m.get(t.hang_hoa_id) ?? { ten: t.ten, don_vi: t.don_vi, can: 0, ton: Number(t.ton) };
      k.can += (d.sl ?? 0) * d.quyDoi * Number(t.so_luong);
      m.set(t.hang_hoa_id, k);
    }
  return [...m.values()];
}

/** Lập phiếu nhập, kiểm kho, chuyển hàng, xuất hủy, sản xuất. */
export function LapPhieu() {
  const loai = useParams().loai ?? 'PN';
  const [ts] = useSearchParams();
  return <Lap key={loai + ts.toString()} loai={loai} mo={ts.get('id')} chep={ts.get('chep')} dat={ts.get('dat')} hang={ts.get('hang')} />;
}
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
function Lap({
  loai,
  mo,
  chep,
  dat: tuDon,
  hang,
}: {
  loai: string;
  mo: string | null;
  chep: string | null;
  dat: string | null;
  hang: string | null;
}) {
  const co = useCo();
  const di = useNavigate();
  const datNhap = loai === 'DN';
  const nhap = loai === 'PN' || datNhap;
  const [don, datDon] = useState<{ id: string; ma: string } | null>(null);
  const kiem = loai === 'KK';
  const sx = loai === 'SX';
  const [khoa, datKhoa] = useState<string>(() => khoaNgau());
  const [san, datSan] = useState(!mo && !chep && !tuDon);
  const [ds, dat] = useState<DongPhieu[]>([]);
  const [b, datB] = useState({
    ghi_chu: '',
    ly_do: '',
    chi_nhanh_den_id: '',
    so_ngoai: '',
    giam_gia: 0,
    chi_phi: 0,
    chi_phi_khac: 0,
    da_tra: 0,
    phuong_thuc: 'tien_mat',
    hen_ngay: '',
  });
  const [ncc, datNcc] = useState<Dong | null>(null);
  const [themNcc, datThemNcc] = useState<string | null>(null);
  const [hoi, datHoi] = useState(false);
  const { data: cn } = useTai<Dong[]>(loai === 'CH' ? '/api/chi-nhanh' : null);
  const o = useRef<HTMLInputElement>(null);
  const l = useLenh();
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ nạp phiếu một lần lúc mở trang, chạy lại sẽ mất dòng đang sửa
  useEffect(() => {
    const id = mo ?? chep ?? tuDon;
    if (!id) return;
    lay(`/api/chung-tu/${id}`)
      // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
      .then(async (p) => {
        if (mo && p.trang_thai !== 'tam') throw new Error(`${p.ma} không còn là phiếu tạm nên không mở để sửa được`);
        const dv = await gui<Dong[]>('/api/hang-hoa/don-vi', { hang: [...new Set(p.dong.map((d: Dong) => d.hang_hoa_id))] });
        // Phiếu tạm chỉ nhớ mã lô đã chọn, nên tra lại tên lô để hiện.
        const loTen = new Map<string, string>();
        if (mo)
          for (const d of p.dong as Dong[])
            if (d.lo_tam?.some((x: Dong) => x.id))
              for (const x of await lay<Dong[]>(`/api/hang-hoa/${d.hang_hoa_id}/lo?tat_ca=1`)) loTen.set(x.id, x.so_lo);
        if (tuDon) datDon({ id: p.id, ma: p.ma });
        else if (mo && loai === 'PN' && p.goc_id) datDon({ id: p.goc_id, ma: p.ma_goc });
        dat(
          p.dong
            .filter((d: Dong) => !tuDon || Number(d.so_luong) > Number(d.so_da_tra))
            .map((d: Dong) => ({
              dongDat: tuDon ? d.id : mo ? (d.dong_goc_id ?? undefined) : undefined,
              dv: d.don_vi_id,
              hang: d.hang_hoa_id,
              ma: d.ma,
              ten: d.ten,
              donVi: d.ten_don_vi,
              quyDoi: Number(d.quy_doi),
              sl: Number(d.so_luong) - (tuDon ? Number(d.so_da_tra) : 0),
              gia: d.don_gia,
              giam: tuDon ? Math.floor((d.giam_gia * (Number(d.so_luong) - Number(d.so_da_tra))) / Number(d.so_luong)) : d.giam_gia,
              ghiChu: d.ghi_chu,
              theoDoi: d.theo_doi,
              lo: mo ? (d.lo_tam as Dong[] | null)?.map((x) => ({ ...x, so_lo: x.so_lo ?? loTen.get(x.id) ?? 'Lô đã chọn' }) as LoDong) : null,
              ton: kiem ? Number(d.ton_luc_dem) : Number(dv.find((v) => v.don_vi_id === d.don_vi_id)?.ton ?? 0),
            })),
        );
        datB((x) => ({
          ...x,
          ghi_chu: p.ghi_chu,
          ly_do: p.ly_do,
          chi_nhanh_den_id: p.chi_nhanh_den_id ?? '',
          so_ngoai: mo ? p.so_ngoai : '',
          giam_gia: tuDon
            ? Math.max(0, p.giam_gia - p.tra.filter((t: Dong) => t.trang_thai !== 'huy').reduce((a: number, t: Dong) => a + t.giam_gia, 0))
            : p.giam_gia,
          chi_phi: p.phu_phi,
          chi_phi_khac: p.chi_phi_khac ?? 0,
          da_tra: mo ? p.da_tra : 0,
          hen_ngay: p.hen_ngay ?? '',
        }));
        if (p.doi_tac_id) datNcc({ id: p.doi_tac_id, ten: p.doi_tac, sdt: p.doi_tac_sdt, no: p.doi_tac_no });
        datSan(true);
      })
      .catch((e) => (baoLoi(e), di(`/phieu/${loai}`)));
  }, []);
  // Mở từ trang hàng hóa: đưa sẵn hàng đó vào phiếu.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ thêm hàng một lần lúc mở trang, chạy lại sẽ thêm trùng
  useEffect(() => {
    if (hang)
      lay<Dong>(`/api/hang-hoa/${hang}`).then(
        (h) => them({ ...(h as object), don_vi_id: h.don_vi_id, hang_hoa_id: h.id, quy_doi: '1' } as HangTim),
        baoLoi,
      );
  }, []);
  const tp = useThanhPhan(sx ? ds.map((d) => d.hang) : []);
  const canTp = sx ? congTp(ds, tp) : [];
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ quan tâm phiếu trống hay không, không cần gắn lại mỗi lần thêm dòng
  useEffect(() => {
    if (!ds.length) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [ds.length > 0]);

  const them = (h: HangTim) => {
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
    dat((x) => {
      const i = x.findIndex((d) => (kiem ? d.hang === h.hang_hoa_id : d.dv === h.don_vi_id));
      // Quét đúng một lô, một serial đang có: ghi luôn lô đó vào dòng.
      if (h.lo && (kiem || loai === 'XH' || loai === 'CH')) {
        const cu = x[i] ?? { ...tuHang(h, 0), lo: [] };
        const co = cu.lo ?? [];
        const k = co.findIndex((l) => l.so_lo.toLowerCase() === h.lo!.so_lo.toLowerCase());
        if (k >= 0 && h.theo_doi === 'serial') return x;
        const lo = k >= 0 ? co.map((l, j) => (j === k ? { ...l, so_luong: l.so_luong + 1 } : l)) : [...co, { ...h.lo, so_luong: 1 }];
        const dong = { ...cu, lo, sl: lo.reduce((a, l) => a + l.so_luong, 0) / cu.quyDoi };
        return i >= 0 ? x.map((d, j) => (j === i ? dong : d)) : [...x, dong];
      }
      if (i >= 0)
        return x.map((d, j) => (j === i ? { ...d, sl: h.trung_ma || !kiem ? (d.sl ?? 0) + (kiem ? Number(h.quy_doi) / d.quyDoi : 1) : d.sl } : d));
      return [...x, { ...tuHang(h, kiem && !h.trung_ma ? null : 1), gia: nhap ? Math.round(Number(h.gia_von ?? 0) * Number(h.quy_doi)) : 0 }];
    });
    if (h.trung_ma || !kiem) o.current?.focus();
    else setTimeout(() => document.querySelector<HTMLInputElement>(`[data-dv="${h.don_vi_id}"]`)?.focus());
  };
  const sua = (i: number, x: Partial<DongPhieu>) => dat((a) => a.map((d, j) => (j === i ? { ...d, ...x } : d)));
  let kq = { tienHang: 0, tong: 0 };
  let loi = '';
  if (nhap) {
    try {
      kq = tinhHoaDon(
        ds.map((d) => ({ soLuong: d.sl ?? 0, donGia: d.gia, giamGia: d.giam })),
        b.giam_gia,
        b.chi_phi,
      );
    } catch (e) {
      loi = (e as Error).message;
    }
  }
  const lech = ds.reduce((a, d) => a + Number(d.sl !== null && d.sl !== d.ton / d.quyDoi), 0);
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phần lớn nhánh là ẩn hiện từng ô trên màn hình
  const luu = async (hoan_thanh: boolean) => {
    if (ds.some((d) => (kiem ? d.sl === null : !d.sl))) throw new Error(kiem ? 'Còn dòng chưa nhập số đếm được' : 'Có dòng số lượng bằng 0');
    const chung = { khoa_lap: khoa, id: mo, hoan_thanh, ghi_chu: b.ghi_chu };
    const chonLo = loai === 'XH' || loai === 'CH';
    const dong = ds.map((d) => ({
      dong_dat_id: d.dongDat ?? null,
      don_vi_id: d.dv,
      so_luong: d.sl,
      ghi_chu: d.ghiChu,
      ...(d.theoDoi === 'khong' || datNhap ? {} : { lo: chonLo ? guiChon(d.lo) : kiem || d.lo?.length ? guiNhap(d.lo) : null }),
    }));
    const r = datNhap
      ? await gui('/api/dat-nhap', {
          ...chung,
          doi_tac_id: ncc?.id ?? null,
          giam_gia: b.giam_gia,
          hen_ngay: b.hen_ngay || null,
          dong: ds.map((d, i) => ({ ...dong[i], dong_dat_id: null, don_gia: d.gia, giam_gia: d.giam })),
        })
      : nhap
        ? await gui('/api/nhap-hang', {
            ...chung,
            ncc_id: ncc?.id ?? null,
            don_dat_id: don?.id ?? null,
            giam_gia: b.giam_gia,
            chi_phi: b.chi_phi,
            chi_phi_khac: b.chi_phi_khac,
            da_tra: b.da_tra,
            phuong_thuc: b.phuong_thuc,
            so_ngoai: b.so_ngoai,
            dong: ds.map((d, i) => ({ ...dong[i], don_gia: d.gia, giam_gia: d.giam })),
          })
        : kiem
          ? await gui('/api/kiem-kho', { ...chung, dong: ds.map((d, i) => ({ ...dong[i], ton_luc_dem: d.ton })) })
          : sx
            ? await gui('/api/san-xuat', { ...chung, dong })
            : loai === 'XH'
              ? await gui('/api/xuat-huy', { ...chung, ly_do: b.ly_do, dong })
              : await gui('/api/chuyen-hang', { ...chung, chi_nhanh_den_id: b.chi_nhanh_den_id, dong });
    bao(hoan_thanh ? `Đã hoàn thành ${r.ma}` : `Đã lưu tạm ${r.ma}`);
    datKhoa(khoaNgau());
    di(`/phieu/${loai}`);
  };
  if (!LOAI[loai]?.lap || loai === 'TH')
    return (
      <main className="trang">
        <p className="loi">Không có trang này.</p>
      </main>
    );
  if (!san)
    return (
      <main className="trang">
        <p className="mo">Đang mở phiếu</p>
      </main>
    );
  const thieu =
    !ds.length ||
    (loai === 'XH' && !b.ly_do.trim()) ||
    (loai === 'CH' && !b.chi_nhanh_den_id) ||
    !!loi ||
    (nhap && b.da_tra > kq.tong) ||
    (datNhap && !ncc);
  const nutXong = { DN: 'Gửi đơn đặt', PN: 'Nhập hàng', KK: 'Cân bằng kho', XH: 'Xuất hủy', CH: 'Chuyển hàng', SX: 'Sản xuất' }[loai];
  return (
    <main className="trang">
      <div className="tua">
        <h1>
          {mo ? 'Phiếu tạm' : 'Lập phiếu'} {LOAI[loai]!.ten.toLowerCase()}
          {don && ` theo đơn ${don.ma}`}
        </h1>
        <Link className="nut day" to={`/phieu/${loai}`}>
          Quay lại danh sách
        </Link>
      </div>
      <div className="phieu">
        <section className="khoi cot">
          <GoiY<HangTim>
            goiY="Tìm hàng hoặc quét mã vạch"
            o={o}
            nhanh
            url={(q) => `/api/hang-hoa/tim?${thamSo({ q, kho: 1, san_xuat: sx ? 1 : '', co: 12 })}`}
            ve={veHang}
            chon={them}
          />
          {!ds.length ? (
            <div className="trong-rong">
              Tìm hàng ở ô trên, hoặc quét mã vạch. {kiem && 'Quét nhiều lần thì số đếm tự cộng.'}
              {sx && 'Chỉ hiện hàng đã khai nguyên liệu trong phần sửa hàng hóa.'}
            </div>
          ) : (
            <div className="cuon">
              <table>
                <thead>
                  <tr>
                    <th>Hàng hóa</th>
                    <th>Đơn vị</th>
                    <th className="so">{kiem ? 'Tồn trên sổ' : 'Tồn kho'}</th>
                    <th className="so">{kiem ? 'Đếm được' : 'Số lượng'}</th>
                    {kiem && <th className="so">Lệch</th>}
                    {nhap && (
                      <>
                        <th className="so">Giá nhập</th>
                        <th className="so">Giảm giá</th>
                        <th className="so">Thành tiền</th>
                      </>
                    )}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {ds.map((d, i) => (
                    <tr key={d.dv}>
                      <td>
                        <b>{d.ten}</b>
                        <div className="mo nho">{d.ma}</div>
                        {!datNhap && (
                          <NutLo
                            h={{ id: d.hang, ten: d.ten, theo_doi: d.theoDoi }}
                            cach={nhap || kiem || sx ? 'nhap' : 'chon'}
                            sanCo={kiem}
                            tuyChon={!nhap && !sx}
                            can={(d.sl ?? 0) * d.quyDoi}
                            donVi={d.quyDoi === 1 ? d.donVi : 'đơn vị nhỏ nhất'}
                            ds={d.lo}
                            doi={(lo, t) => sua(i, { lo, ...(lo.length || kiem ? { sl: t / d.quyDoi } : {}) })}
                          />
                        )}
                      </td>
                      <td>{d.donVi}</td>
                      <td className={`so ${!nhap && !kiem && !sx && (d.sl ?? 0) * d.quyDoi > d.ton ? 'am' : ''}`}>{soLe(d.ton / d.quyDoi)}</td>
                      <td className="so">
                        <OSo
                          gt={d.sl}
                          le={3}
                          toiDa={1e6}
                          data-dv={d.dv}
                          doi={(sl) => sua(i, { sl })}
                          xong={() => o.current?.focus()}
                          aria-label={`Số lượng ${d.ten}`}
                        />
                      </td>
                      {kiem && <td className="so">{d.sl === null ? '' : <Lech n={d.sl - d.ton / d.quyDoi} />}</td>}
                      {nhap && (
                        <>
                          <td className="so">
                            <OSo gt={d.gia} toiDa={1e10} doi={(gia) => sua(i, { gia })} aria-label={`Giá nhập ${d.ten}`} style={{ minWidth: 110 }} />
                          </td>
                          <td className="so">
                            <OSo gt={d.giam} toiDa={tienDong(d.sl ?? 0, d.gia)} doi={(giam) => sua(i, { giam })} aria-label={`Giảm giá ${d.ten}`} />
                          </td>
                          <td className="so">{vnd(tienDong(d.sl ?? 0, d.gia) - d.giam)}</td>
                        </>
                      )}
                      <td>
                        <button type="button" className="nut trong" aria-label={`Bỏ ${d.ten}`} onClick={() => dat(ds.filter((_, j) => j !== i))}>
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {sx && canTp.length > 0 && (
            <div>
              <h2>Nguyên liệu sẽ trừ</h2>
              <table>
                <thead>
                  <tr>
                    <th>Nguyên liệu</th>
                    <th className="so">Cần</th>
                    <th className="so">Tồn kho</th>
                  </tr>
                </thead>
                <tbody>
                  {canTp.map((t) => (
                    <tr key={t.ten}>
                      <td>{t.ten}</td>
                      <td className={`so ${t.can > t.ton ? 'am dam' : ''}`}>
                        {soLe(t.can)} {t.don_vi}
                      </td>
                      <td className="so">{soLe(t.ton)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <aside className="khoi cot">
          {nhap && (
            <>
              {ncc ? (
                <div className="hang-nut">
                  <div>
                    <b>{ncc.ten}</b>
                    <div className="mo nho">
                      {ncc.sdt} {ncc.no > 0 && `Đang nợ ${vnd(ncc.no)}`}
                    </div>
                  </div>
                  {!don && (
                    <button type="button" className="nut day" onClick={() => datNcc(null)}>
                      Đổi
                    </button>
                  )}
                </div>
              ) : (
                <GoiY<Dong>
                  goiY="Tìm nhà cung cấp"
                  url={(q) => `/api/doi-tac?${thamSo({ loai: 'ncc', q, co: 10 })}`}
                  ve={(k) => (
                    <span>
                      <b>{k.ten}</b> {k.sdt}
                    </span>
                  )}
                  chon={datNcc}
                  them={co('ncc.sua') ? datThemNcc : undefined}
                />
              )}
              {datNhap && (
                <O ten="Hẹn giao ngày">
                  <input type="date" value={b.hen_ngay} onChange={(e) => datB({ ...b, hen_ngay: e.target.value })} />
                </O>
              )}
              {!datNhap && (
                <O ten="Số hóa đơn của nhà cung cấp">
                  <input value={b.so_ngoai} onChange={(e) => datB({ ...b, so_ngoai: e.target.value })} />
                </O>
              )}
              <div className="cap">
                <span>Tiền hàng</span>
                <b>{vnd(kq.tienHang)}</b>
              </div>
              <O ten="Giảm giá cả phiếu">
                <OSo gt={b.giam_gia} toiDa={kq.tienHang || 1e12} doi={(giam_gia) => datB({ ...b, giam_gia })} />
              </O>
              {datNhap ? (
                <div className="cap">
                  <b>Giá trị đơn</b>
                  <b style={{ fontSize: 20 }}>{vnd(kq.tong)}</b>
                </div>
              ) : (
                <>
                  <O ten="Chi phí nhập, chia vào giá vốn">
                    <OSo gt={b.chi_phi} toiDa={1e11} doi={(chi_phi) => datB({ ...b, chi_phi })} />
                  </O>
                  <O ten="Chi phí trả bên khác, như tiền xe">
                    <OSo gt={b.chi_phi_khac} toiDa={1e11} doi={(chi_phi_khac) => datB({ ...b, chi_phi_khac })} />
                  </O>
                  <div className="cap">
                    <b>Cần trả nhà cung cấp</b>
                    <b style={{ fontSize: 20 }}>{vnd(kq.tong)}</b>
                  </div>
                  <O ten="Trả ngay">
                    <OSo gt={b.da_tra} toiDa={1e12} doi={(da_tra) => datB({ ...b, da_tra })} />
                  </O>
                  <div className="hang-nut">
                    <button type="button" className="nut" onClick={() => datB({ ...b, da_tra: kq.tong })}>
                      Trả đủ
                    </button>
                    <ChonPT gt={b.phuong_thuc} doi={(phuong_thuc) => datB({ ...b, phuong_thuc })} />
                  </div>
                  {b.da_tra > kq.tong ? (
                    <p className="loi">Tiền trả lớn hơn số cần trả</p>
                  ) : (
                    <div className="cap">
                      <span>Còn nợ nhà cung cấp</span>
                      <b className={kq.tong > b.da_tra ? 'am' : ''}>{vnd(kq.tong - b.da_tra)}</b>
                    </div>
                  )}
                </>
              )}
            </>
          )}
          {loai === 'CH' && (
            <O ten="Chuyển đến chi nhánh" bat>
              <select value={b.chi_nhanh_den_id} onChange={(e) => datB({ ...b, chi_nhanh_den_id: e.target.value })}>
                <option value="">Chọn chi nhánh nhận</option>
                {cn
                  ?.filter((c) => c.hoat_dong && c.id !== layChiNhanh())
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.ten}
                    </option>
                  ))}
              </select>
            </O>
          )}
          {loai === 'XH' && (
            <O ten="Lý do xuất" bat>
              <input value={b.ly_do} list="ly-do" onChange={(e) => datB({ ...b, ly_do: e.target.value })} />
              <datalist id="ly-do">
                {['Hàng hỏng', 'Hết hạn', 'Dùng nội bộ', 'Hàng mẫu, cho tặng'].map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            </O>
          )}
          {!nhap && (
            <div className="cap">
              <span>Số mặt hàng</span>
              <b>{ds.length}</b>
              {kiem && (
                <>
                  <span>Số mặt hàng lệch</span>
                  <b className={lech ? 'am' : ''}>{lech}</b>
                </>
              )}
            </div>
          )}
          <O ten="Ghi chú">
            <textarea value={b.ghi_chu} onChange={(e) => datB({ ...b, ghi_chu: e.target.value })} />
          </O>
          {loi && ds.length > 0 && <p className="loi">{loi}</p>}
          <button type="button" className="nut chinh" style={{ minHeight: 44 }} disabled={thieu || l.dang} onClick={() => datHoi(true)}>
            {nutXong}
          </button>
          <button
            type="button"
            className="nut"
            disabled={!ds.length || l.dang || !!loi || (thieu && !(datNhap && !ncc))}
            onClick={() => l.chay(() => luu(false))}
          >
            Lưu tạm
          </button>
        </aside>
      </div>
      {hoi && (
        <XacNhan
          nut={nutXong!}
          dong={() => datHoi(false)}
          lam={() => luu(true)}
          cau={
            datNhap
              ? `Gửi đơn đặt ${ds.length} mặt hàng cho ${ncc?.ten}, tổng ${vnd(kq.tong)} đ? Đơn đặt chưa làm tăng tồn kho.`
              : nhap
                ? `Nhập ${ds.length} mặt hàng, tổng ${vnd(kq.tong)} đ, trả ngay ${vnd(b.da_tra)} đ?`
                : kiem
                  ? `Sửa tồn kho theo số đếm được? ${lech} trong ${ds.length} mặt hàng bị lệch.`
                  : sx
                    ? `Sản xuất ${ds.length} mặt hàng? Kho trừ nguyên liệu và cộng thành phẩm.`
                    : loai === 'XH'
                      ? `Trừ ${ds.length} mặt hàng khỏi kho?`
                      : `Trừ ${ds.length} mặt hàng khỏi kho này và gửi đi? Chi nhánh nhận phải bấm Nhận hàng thì kho bên đó mới tăng.`
          }
        />
      )}
      {themNcc !== null && <FormDoiTac loai="ncc" tenSan={themNcc} dong={() => datThemNcc(null)} xong={(k) => (datNcc(k), datThemNcc(null))} />}
    </main>
  );
}
