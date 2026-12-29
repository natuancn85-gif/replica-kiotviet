import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { DongVoucher } from '../../../shared/kieu.ts';
import { giamVoucher, gio, gui, ngayVN, vnd } from '../api.ts';
import { taiExcel } from '../excel.ts';
import { Bang, bao, Hop, O, OSo, OTim, Tab, the, useCho, useLenh, XacNhan } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { DotVoucherTrang, type DotXem, HoaDonDung, ngay, PhatHanh, tinhTrangDot } from './DotVoucher.tsx';
import { NoiDoiTac, NoiDot, NoiNguoi, NoiQuy } from './Noi.tsx';

const TT_V = (v: DongVoucher): [string, string] => {
  if (v.da_het || (v.so_lan > 1 && v.da_dung >= v.so_lan)) return ['Đã dùng', ''];
  if (!v.hoat_dong) return ['Đã hủy', 'do'];
  if (v.het_han) return ['Hết hạn', 'do'];
  if (v.dot_id && !v.phat_hanh_luc) return ['Chưa phát hành', 'vang'];
  return ['Còn dùng được', 'xanh'];
};
const luot = (v: DongVoucher) => (v.so_lan === 1 ? (v.da_het ? '1/1' : '0/1') : `${v.da_dung}/${v.so_lan || 'không giới hạn'}`);
const han = (v: DongVoucher) => (v.den_ngay ? ngay(v.den_ngay) : `${v.hieu_luc_ngay} ngày từ ngày phát hành`);
const nguoiMua = (v: DongVoucher) => v.nguoi_mua ?? (v.co_khach ? 'Khách của chi nhánh khác' : v.da_ban ? 'Khách lẻ' : '');
const noiDung = (v: DongVoucher) => v.ma_hoa_don ?? (v.da_het ? 'Chi nhánh khác' : '');
const cauHuy = (v: DongVoucher) =>
  `Hủy voucher ${v.ma}? Khách cầm mã này sẽ không dùng được nữa.${
    v.da_ban ? ' Mã này đã bán, nên phiếu thu của lần bán đó bị hủy, tiền trả lại khách và các mã bán cùng lần cũng bị hủy.' : ''
  }`;

export function Voucher() {
  return <Trang key={useLocation().key} />;
}
function Trang() {
  // Mở từ tên một đợt, từ một mã ở nơi khác thì sang thẳng danh sách đó, đã tìm sẵn.
  const [ts] = useSearchParams();
  const dotSan = ts.get('dot') ?? '';
  const [tab, datTab] = useState(dotSan ? 'dot' : 'ma');
  // Bấm số mã của một đợt thì sang danh sách mã đã lọc đúng đợt đó.
  const [dot, datDot] = useState<DotXem | null>(null);
  return (
    <main className="trang">
      <div className="tua">
        <h1>Voucher, coupon</h1>
      </div>
      <Tab
        ds={[
          ['ma', 'Danh sách mã'],
          ['dot', 'Đợt phát hành'],
        ]}
        dang={tab}
        doi={(k) => (datTab(k), datDot(null))}
      />
      {tab === 'ma' ? (
        <DsMa qSan={ts.get('ma') ?? ''} dot={dot} boDot={() => datDot(null)} />
      ) : (
        <DotVoucherTrang qSan={dotSan} xemMa={(d) => (datDot(d), datTab('ma'))} />
      )}
    </main>
  );
}

function DsMa({ qSan, dot, boDot }: { qSan: string; dot: DotXem | null; boDot: () => void }) {
  const [q, datQ] = useState(dot ? '' : qSan);
  const [tt, datTt] = useState(dot?.tt ?? '');
  const [tu, datTu] = useState('');
  const [den, datDen] = useState('');
  const [hop, datHop] = useState<{ v: DongVoucher | null; viec: 'tao' | 'huy' | 'phat' } | null>(null);
  const [lan, datLan] = useState(0);
  const xong = () => (datHop(null), datLan((n) => n + 1));
  return (
    <>
      <div className="tua">
        <OTim gt={q} doi={datQ} goiY="Tìm mã hoặc tên đợt" />
        <select aria-label="Tình trạng" style={{ width: 'auto' }} value={tt} onChange={(e) => datTt(e.target.value)}>
          <option value="">Mọi tình trạng</option>
          <option value="con">Còn dùng được</option>
          <option value="chua_phat">Chưa phát hành</option>
          <option value="da_phat">Đã phát hành, chưa dùng</option>
          <option value="da_dung">Đã dùng</option>
          <option value="het_han">Hết hạn</option>
          <option value="da_huy">Đã hủy</option>
        </select>
        <label className="hang-nut">
          Phát hành từ
          <input type="date" style={{ width: 'auto' }} value={tu} onChange={(e) => datTu(e.target.value)} />
        </label>
        <label className="hang-nut">
          đến
          <input type="date" style={{ width: 'auto' }} value={den} onChange={(e) => datDen(e.target.value)} />
        </label>
        {dot && (
          <button type="button" className="nut" onClick={boDot}>
            Bỏ lọc đợt {dot.ten}
          </button>
        )}
        <button type="button" className="nut chinh day" onClick={() => datHop({ v: null, viec: 'tao' })}>
          <Plus size={16} />
          Tạo voucher
        </button>
      </div>
      <Bang<DongVoucher>
        url="/api/voucher"
        loc={{ q: useCho(q), trang_thai: tt, tu, den, dot: dot?.id ?? '' }}
        lamMoi={lan}
        rong="Chưa có voucher nào"
        file="voucher"
        cot={[
          { ten: 'Mã', sap: 'ma', ve: (v) => <b>{v.ma}</b>, csv: (v) => v.ma },
          { ten: 'Đợt', ve: (v) => (v.dot_id ? <NoiDot ma={v.ma_dot} ten={v.dot} /> : v.dot), csv: (v) => v.dot },
          { ten: 'Giảm', so: true, sap: 'giam', ve: giamVoucher, csv: (v) => (v.kieu === 'tien' ? v.giam : giamVoucher(v)) },
          { ten: 'Hóa đơn từ', so: true, sap: 'don_tu', ve: (v) => vnd(v.don_tu), csv: (v) => v.don_tu },
          { ten: 'Hạn dùng', sap: 'den_ngay', ve: han },
          { ten: 'Tình trạng', ve: (v) => the(TT_V(v)), csv: (v) => TT_V(v)[0] },
          {
            ten: 'Đã dùng',
            so: true,
            ve: (v) => (v.da_dung || v.da_het ? <HoaDonDung chu={luot(v)} ten={`mã ${v.ma}`} loc={{ voucher: v.id }} /> : luot(v)),
            csv: luot,
          },
          {
            ten: 'Dùng ở',
            ve: (v) =>
              v.chung_tu_id ? (
                <NoiPhieu id={v.chung_tu_id} ma={v.ma_hoa_don ?? ''} />
              ) : v.da_het ? (
                noiDung(v)
              ) : (
                v.hoat_dong && (
                  <span className="hang-nut" style={{ gap: 4 }}>
                    {v.dot_id && !v.phat_hanh_luc && !v.het_han && (
                      <button type="button" className="nut trong" onClick={() => datHop({ v, viec: 'phat' })}>
                        Phát hành
                      </button>
                    )}
                    <button type="button" className="nut trong" onClick={() => datHop({ v, viec: 'huy' })}>
                      Hủy mã
                    </button>
                  </span>
                )
              ),
            csv: noiDung,
          },
          { ten: 'Mã đợt', an: true, ve: (v) => v.ma_dot && <NoiDot ma={v.ma_dot} ten={v.ma_dot} />, csv: (v) => v.ma_dot },
          { ten: 'Từ ngày', an: true, sap: 'tu_ngay', ve: (v) => v.tu_ngay && ngay(v.tu_ngay) },
          {
            ten: 'Người mua',
            an: true,
            ve: (v) => (v.nguoi_mua ? <NoiDoiTac loai="khach" ma={v.nguoi_mua_ma} ten={v.nguoi_mua} /> : nguoiMua(v)),
            csv: nguoiMua,
          },
          { ten: 'Phiếu thu tiền bán', an: true, ve: (v) => v.phieu_ban && <NoiQuy {...v.phieu_ban} />, csv: (v) => v.phieu_ban?.ma },
          { ten: 'Ngày phát hành', an: true, sap: 'phat_hanh_luc', ve: (v) => v.phat_hanh_luc && gio(v.phat_hanh_luc) },
          { ten: 'Ngày sử dụng', an: true, ve: (v) => v.dung_luc && gio(v.dung_luc) },
          {
            ten: 'Giá bán',
            an: true,
            so: true,
            sap: 'gia_ban',
            tong: (t) => vnd(Number(t.gia_ban)),
            ve: (v) => (v.da_ban ? vnd(v.gia_ban) : ''),
            csv: (v) => (v.da_ban ? v.gia_ban : null),
          },
          {
            ten: 'Tặng kèm hóa đơn',
            an: true,
            ve: (v) =>
              v.tang_kem && (
                <>
                  {v.tang_cho_id ? <NoiPhieu id={v.tang_cho_id} ma={v.tang_kem} loai="HD" /> : v.tang_kem}
                  {v.kem_da_tra && ', có trả hàng'}
                </>
              ),
            csv: (v) => (v.tang_kem && v.kem_da_tra ? `${v.tang_kem}, có trả hàng` : v.tang_kem),
          },
          {
            ten: 'Trạng thái của đợt',
            an: true,
            ve: (v) => v.dot_chay !== null && the(tinhTrangDot(v.dot_chay, false)),
            csv: (v) => (v.dot_chay === null ? '' : tinhTrangDot(v.dot_chay, false)[0]),
          },
          { ten: 'Người tạo', an: true, ve: (v) => <NoiNguoi ten={v.nguoi_tao} />, csv: (v) => v.nguoi_tao },
          { ten: 'Ghi chú', an: true, ve: (v) => <CauCoMa cau={v.ghi_chu} />, csv: (v) => v.ghi_chu },
        ]}
      />
      {hop?.viec === 'tao' && <TaoVoucher dong={() => datHop(null)} xong={xong} />}
      {hop?.v && hop.viec === 'phat' && (
        <PhatHanh dot={{ id: hop.v.dot_id!, ten: hop.v.dot, con: 1 }} ma={{ id: hop.v.id, ma: hop.v.ma }} dong={() => datHop(null)} xong={xong} />
      )}
      {hop?.v && hop.viec === 'huy' && (
        <XacNhan
          cau={cauHuy(hop.v)}
          nut="Hủy mã"
          dong={() => datHop(null)}
          lam={async () => (await gui(`/api/voucher/${hop.v!.id}/huy`), bao(`Đã hủy mã ${hop.v!.ma}`), datLan((n) => n + 1))}
        />
      )}
    </>
  );
}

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
          <O ten="Số lượng mã" bat>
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
        <O ten="Hạn dùng đến hết ngày" bat>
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
