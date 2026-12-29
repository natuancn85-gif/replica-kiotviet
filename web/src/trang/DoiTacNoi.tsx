// Từ hồ sơ một khách, nhà cung cấp, bên giao mở sang mọi thứ liên quan tới họ: đơn đặt, hàng đã mua, phiếu thu chi, giao hàng, sửa chữa, voucher.
import { ClipboardList, PackagePlus, ShoppingCart, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DangCo, VoucherCuaKhach } from '../../../shared/kieu-noi.ts';
import { giamVoucher, useTai, vnd } from '../api.ts';
import { Cuon, Hop, LamMoiCtx, Tab, the, useCo, useToi } from '../ui.tsx';
import { LOAI, NoiPhieu } from './ChiTietPhieu.tsx';
import { FormSua } from './ChiTietSua.tsx';
import { BaoHanhCuaKhach, DsGiao, DsMuaBan, DsPhieu, DsQuy } from './DsNoi.tsx';
import type { LoaiDoiTac } from './FormDoiTac.tsx';
import { type LoaiNguoi, NoiDot, NoiQuy, NoiVoucher, NutNoi, useDungSua } from './Noi.tsx';

type Muc = [string, string][];
/** Mục nào hiện: cửa hàng có dùng và người xem mở được. `truoc`, `sau`: đứng trước hay sau mục công nợ. */
export function useMucNoi(loai: LoaiDoiTac): { truoc: Muc; sau: Muc } {
  const co = useCo();
  const tl = useToi().thiet_lap;
  const neu = (duoc: boolean, k: string, ten: string): Muc => (duoc ? [[k, ten]] : []);
  const phieu = (k: string, ten: string, dung = true) => neu(dung && co(...LOAI[k]!.quyen), k, ten);
  const quy = neu(co('quy.xem'), 'quy', 'Phiếu thu chi');
  const giao = tl.dung_giao_hang && co('giao_hang.sua');
  if (loai === 'giao_hang') return { truoc: neu(giao, 'giao', 'Đơn giao'), sau: quy };
  if (loai === 'ncc')
    return {
      truoc: [
        ...phieu('DN', 'Đặt hàng nhập'),
        ...phieu('PN', 'Nhập hàng'),
        ...phieu('TN', 'Trả hàng nhập'),
        ...neu(co(...LOAI.PN!.quyen), 'hang', 'Hàng đã nhập'),
        ...phieu('DV', 'Mua dịch vụ'),
      ],
      sau: quy,
    };
  return {
    truoc: [
      ...phieu('HD', 'Hóa đơn'),
      ...phieu('DH', 'Đặt hàng', tl.dung_dat_hang),
      ...phieu('TH', 'Trả hàng'),
      ...neu(co(...LOAI.HD!.quyen), 'hang', 'Hàng đã mua'),
    ],
    sau: [
      ...quy,
      ...neu(giao, 'giao', 'Giao hàng'),
      ...neu(tl.dung_bao_hanh && co('bao_hanh.sua'), 'bh', 'Bảo hành, sửa chữa'),
      ...neu(tl.dung_khuyen_mai, 'voucher', 'Voucher'),
    ],
  };
}

export function NoiDungNoi({ tab, r }: { tab: string; r: { id: string; loai: LoaiNguoi } }) {
  if (Object.hasOwn(LOAI, tab)) return <DsPhieu loai={tab} loc={{ doi_tac: r.id }} />;
  switch (tab) {
    case 'hang':
      return <DsMuaBan o="nguoi" id={r.id} ban={r.loai === 'khach'} />;
    case 'quy':
      return <DsQuy loc={{ doi_tac: r.id }} />;
    case 'giao':
      return r.loai === 'khach' ? <DsGiao loc={{ khach: r.id }} an="khach" /> : <DsGiao loc={{ doi_tac: r.id }} an="ben_giao" />;
    case 'bh':
      return <BaoHanhCuaKhach khach={r.id} />;
    case 'voucher':
      return <VoucherCua khach={r.id} />;
    default:
      return null;
  }
}

/** Đang đứng ở hồ sơ một người thì làm luôn việc tiếp theo với họ, khỏi vào màn kia rồi tìm lại tên. */
export function ViecTiep({ r, xong }: { r: { id: string; ten: string; loai: LoaiNguoi; hoat_dong: boolean }; xong: () => void }) {
  const co = useCo();
  const sua = useDungSua();
  const [nhan, datNhan] = useState(false);
  if (!r.hoat_dong || r.loai === 'giao_hang') return null;
  if (r.loai === 'ncc')
    return (
      co('nhap.tao') && (
        <>
          <Link className="nut" to={`/phieu/PN/lap?ncc=${r.id}`}>
            <PackagePlus size={16} />
            Nhập hàng
          </Link>
          <Link className="nut" to={`/phieu/DN/lap?ncc=${r.id}`}>
            <ClipboardList size={16} />
            Đặt hàng nhập
          </Link>
        </>
      )
    );
  return (
    <>
      {co('ban.tao') && (
        <Link className="nut" to={`/ban-hang?khach=${r.id}`}>
          <ShoppingCart size={16} />
          Bán hàng
        </Link>
      )}
      {sua && (
        <button type="button" className="nut" onClick={() => datNhan(true)}>
          <Wrench size={16} />
          Nhận sửa chữa
        </button>
      )}
      {nhan && <FormSua mon={{ khach_id: r.id, khach: r.ten }} dong={() => datNhan(false)} xong={() => (datNhan(false), xong())} />}
    </>
  );
}

/** Bấm tên khách ở quầy: xem ngay đơn còn dở, hàng đã mua, máy đang sửa của khách, không phải rời màn bán hàng. */
export function HopKhach({ id, ma: ten, dong, daDoi }: { id: string; ma: string; dong: () => void; daDoi: () => void }) {
  const noi = useMucNoi('khach');
  const muc = [...noi.truoc, ...noi.sau];
  const [tab, datTab] = useState(muc[0]?.[0] ?? '');
  const r = { id, loai: 'khach' as const };
  return (
    <Hop rong ten={`Khách ${ten}`} dong={dong}>
      <LamMoiCtx.Provider value={daDoi}>
        <DangCoCua r={r} muc={muc} sang={datTab} lan={0} />
        <Tab ds={muc} dang={tab} doi={datTab} />
        <NoiDungNoi key={tab} tab={tab} r={r} />
      </LamMoiCtx.Provider>
    </Hop>
  );
}

/** Việc còn dở với người này. Bấm vào thì sang đúng mục, để không phải mở từng mục ra tìm. */
export function DangCoCua({ r, muc, sang, lan }: { r: { id: string; loai: LoaiNguoi }; muc: Muc; sang: (k: string) => void; lan: number }) {
  const { data: d, lai } = useTai<DangCo>(`/api/doi-tac/${r.id}/dang-co`);
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ hỏi lại khi nơi gọi tăng lan; đổi người thì useTai đã tự hỏi
  useEffect(() => void (lan && lai()), [lan]);
  if (!d) return null;
  const ds: Muc = [];
  if (d.don_cho)
    ds.push([r.loai === 'khach' ? 'DH' : 'DN', `${vnd(d.don_cho)} đơn đặt chưa giao xong${d.coc_con ? `, cọc chưa dùng ${vnd(d.coc_con)} đ` : ''}`]);
  if (d.dang_giao) ds.push(['giao', `${vnd(d.dang_giao)} đơn đang giao`]);
  if (d.dang_sua) ds.push(['bh', `${vnd(d.dang_sua)} món đang sửa`]);
  if (d.voucher_con) ds.push(['voucher', `${vnd(d.voucher_con)} voucher còn dùng được`]);
  if (!ds.length) return null;
  return (
    <p style={{ margin: 0 }}>
      <b>Đang có:</b>{' '}
      {ds.map(([k, t], i) => (
        <span key={k}>
          {i > 0 && '; '}
          {muc.some(([m]) => m === k) ? <NutNoi bam={() => sang(k)}>{t}</NutNoi> : t}
        </span>
      ))}
    </p>
  );
}

const TT_VOUCHER: Record<VoucherCuaKhach['tinh_trang'], [string, string]> = {
  con: ['Còn dùng được', 'xanh'],
  da_dung: ['Đã dùng', ''],
  het_han: ['Hết hạn', 'do'],
  ngung: ['Đã hủy', 'do'],
  tra_hang: ['Mất hiệu lực vì khách trả hàng', 'do'],
};
/** Voucher khách được tặng, đã mua, hoặc đã đưa ra dùng. */
function VoucherCua({ khach }: { khach: string }) {
  const { data, loi } = useTai<VoucherCuaKhach[]>(`/api/doi-tac/${khach}/voucher`);
  if (loi) return <p className="loi">{loi}</p>;
  if (!data) return <p className="mo">Đang tải</p>;
  if (!data.length) return <p className="trong-rong">Khách này chưa có voucher nào</p>;
  return (
    <Cuon>
      <table className="the-dt">
        <thead>
          <tr>
            <th>Mã</th>
            <th>Đợt</th>
            <th className="so">Giảm</th>
            <th className="so">Hóa đơn từ</th>
            <th>Hạn dùng</th>
            <th>Tình trạng</th>
            <th>Có từ đâu</th>
            <th>Đã dùng ở</th>
          </tr>
        </thead>
        <tbody>
          {data.map((v) => (
            <tr key={v.id}>
              <td data-ten="Mã">
                <b>
                  <NoiVoucher ma={v.ma} />
                </b>
              </td>
              <td data-ten="Đợt">
                <NoiDot ten={v.dot} />
              </td>
              <td className="so" data-ten="Giảm">
                {giamVoucher(v)}
              </td>
              <td className="so" data-ten="Hóa đơn từ">
                {vnd(v.don_tu)}
              </td>
              <td data-ten="Hạn dùng">{v.den_ngay?.split('-').reverse().join('/')}</td>
              <td data-ten="Tình trạng">{the(TT_VOUCHER[v.tinh_trang])}</td>
              <td data-ten="Có từ đâu">
                {v.tang_kem ? (
                  <>
                    Tặng kèm <NoiPhieu id={v.tang_kem.id} ma={v.tang_kem.ma} loai="HD" />
                  </>
                ) : v.phieu_ban ? (
                  <>
                    Mua {vnd(v.gia_ban)} đ, phiếu <NoiQuy id={v.phieu_ban.id} ma={v.phieu_ban.ma} />
                  </>
                ) : (
                  'Cửa hàng phát'
                )}
              </td>
              <td data-ten="Đã dùng ở">
                {v.dung_o.map((h, i) => (
                  <span key={h.id}>
                    {i > 0 && ', '}
                    <NoiPhieu id={h.id} ma={h.ma} loai="HD" />
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Cuon>
  );
}
