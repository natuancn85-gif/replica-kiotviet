import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import type { MaTen } from '../../../shared/kieu.ts';
import { KY, PHUONG_THUC, TRANG_THAI, useDanhMuc } from '../api.ts';
import { Bang, BoLoc, ChonKy, O, OTim, useCho, useCo, useToi } from '../ui.tsx';
import { ChiTietPhieu, LA_KHO, LOAI } from './ChiTietPhieu.tsx';
import { cotPhieu, type DongDs } from './CotPhieu.tsx';
import { ONguoi, OSao, useTimTheoO } from './OChung.tsx';
import { TraNhanh } from './TraNhanh.tsx';
import { TIM_PHIEU, ViecNhieuPhieu, XuatChiTiet } from './ViecPhieu.tsx';

export default function DanhSachPhieu() {
  const loai = useParams().loai ?? 'HD';
  // Bấm một đường dẫn khác cũng tới danh sách này thì lọc lại từ đầu theo đường dẫn đó.
  const { key } = useLocation();
  return Object.hasOwn(LOAI, loai) ? (
    <DanhSach key={`${loai}${key}`} loai={loai} />
  ) : (
    <main className="trang">
      <p className="loi">Không có trang này.</p>
    </main>
  );
}

const TT_LOC: Record<string, string[]> = {
  DH: ['tam', 'cho', 'mot_phan', 'hoan_thanh', 'huy'],
  DN: ['tam', 'cho', 'mot_phan', 'hoan_thanh', 'huy'],
  CH: ['tam', 'dang_chuyen', 'da_nhan', 'huy'],
  HD: ['hoan_thanh', 'huy'],
  TH: ['hoan_thanh', 'huy'],
  TN: ['hoan_thanh', 'huy'],
};
type Loc = Record<string, string>;

/** Ô lọc riêng của từng loại phiếu. */
function LocRieng({ loai, loc, doi }: { loai: string; loc: Loc; doi: (o: Loc) => void }) {
  const kenh = useToi().thiet_lap.kenh_ban;
  const bangGia = useDanhMuc<MaTen[]>(loai === 'HD' ? '/api/bang-gia' : null);
  const chon = (k: string, ten: string, ds: [string, string][]) => (
    <O ten={ten}>
      <select value={loc[k] ?? ''} onChange={(e) => doi({ [k]: e.target.value })}>
        <option value="">Tất cả</option>
        {ds.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </O>
  );
  const nguoi = (k: string, ten: string) => <ONguoi ten={ten} gt={loc[k] ?? ''} doi={(v) => doi({ [k]: v })} />;
  const phuongThuc = chon('phuong_thuc', 'Phương thức thanh toán', Object.entries(PHUONG_THUC));
  const kenhBan = chon(
    'kenh',
    'Kênh bán',
    kenh.map((k) => [k, k]),
  );
  const treHen = chon('tre', 'Hẹn giao', [['1', 'Đã quá hẹn, chưa giao đủ']]);
  const nguoiLap = nguoi('nguoi_lap', 'Người tạo');
  switch (loai) {
    case 'HD':
      return (
        <>
          {nguoi('nguoi_ban', 'Người bán')}
          {nguoiLap}
          {phuongThuc}
          {chon('con_no', 'Công nợ', [['1', 'Hóa đơn chưa trả đủ']])}
          {kenhBan}
          {
            chon('tra_hang', 'Trạng thái trả hàng', [['chua', 'Chưa trả'], ['mot_phan', 'Trả một phần'], ['het', 'Trả hết']]) /* biome-ignore format: gọn */
          }
          {chon('bang_gia', 'Bảng giá', (bangGia ?? []).map((b) => [b.id, b.ten])) /* biome-ignore format: gọn */}
          {chon('giao', 'Giao hàng', [['co', 'Có giao hàng'], ['khong', 'Không giao hàng']]) /* biome-ignore format: gọn */}
        </>
      );
    case 'TH':
      return (
        <>
          {nguoiLap}
          {nguoi('nguoi_lam', 'Người nhận trả')}
          {chon('loai_tra', 'Loại trả', [['theo_hd', 'Theo hóa đơn'], ['nhanh', 'Trả nhanh']]) /* biome-ignore format: gọn */}
          {kenhBan}
        </>
      );
    case 'DH':
      return (
        <>
          {treHen}
          {nguoiLap}
          {nguoi('nguoi_ban', 'Người nhận đặt')}
          {phuongThuc}
          {kenhBan}
        </>
      );
    case 'PN':
      return (
        <>
          {nguoiLap}
          {nguoi('nguoi_lam', 'Người nhập')}
          <O ten="Số hóa đơn đầu vào">
            <input value={loc.so_ngoai ?? ''} onChange={(e) => doi({ so_ngoai: e.target.value })} />
          </O>
        </>
      );
    case 'CH':
      return (
        <>
          {nguoiLap}
          {chon('chieu', 'Chuyển đi hay nhận về', [['di', 'Chuyển đi'], ['den', 'Nhận về']]) /* biome-ignore format: gọn */}
          {chon('khop', 'Tình trạng nhận', [['khop', 'Nhận khớp'], ['lech', 'Nhận lệch']]) /* biome-ignore format: gọn */}
        </>
      );
    default:
      return (
        <>
          {loai === 'DN' && treHen}
          {nguoiLap}
          {loai !== 'SX' && nguoi('nguoi_lam', { DN: 'Người đặt', TN: 'Người trả', KK: 'Người kiểm', XH: 'Người xuất hủy', XN: 'Người xuất' }[loai]!)}
        </>
      );
  }
}

function DanhSach({ loai }: { loai: string }) {
  const co = useCo();
  const c = LOAI[loai]!;
  const [ts] = useSearchParams();
  const nhap = ['PN', 'TN', 'DN'].includes(loai);
  // Mở từ một con số ở Tổng quan thì xem mọi ngày, để số dòng bằng đúng con số vừa bấm.
  const [ky, datKy] = useState<[string, string]>(() => (ts.get('tt') || ts.get('tre') ? ['', ''] : KY.thang_nay![1]()));
  const [q, datQ] = useState('');
  const qCho = useCho(q);
  const [loc, datLoc] = useState<Loc>({ trang_thai: ts.get('tt') ?? '', tre: ts.get('tre') ?? '', chieu: ts.get('chieu') ?? '' });
  const [nhanh, datNhanh] = useState(false);
  const [lan, datLan] = useState(0);
  const tim = useTimTheoO(TIM_PHIEU(loai));
  const doi = (o: Loc) => datLoc((x) => ({ ...x, ...o }));
  return (
    <main className="trang">
      <div className="tua">
        <h1>{c.ten}</h1>
        <OTim
          gt={q}
          doi={datQ}
          goiY={LA_KHO.includes(loai) ? 'Tìm mã phiếu, tên hàng' : nhap ? 'Tìm mã phiếu, nhà cung cấp, tên hàng' : 'Tìm mã phiếu, khách, tên hàng'}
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
        <BoLoc>
          {tim.o}
          <ChonKy ky={ky} doi={datKy} />
          {loai === 'CH' && (
            <O ten="Tính ngày theo">
              <select value={loc.theo_ngay ?? ''} onChange={(e) => doi({ theo_ngay: e.target.value })}>
                <option value="">Ngày chuyển</option>
                <option value="nhan">Ngày nhận</option>
              </select>
            </O>
          )}
          <O ten="Trạng thái">
            <select value={loc.trang_thai} onChange={(e) => doi({ trang_thai: e.target.value })}>
              <option value="">Tất cả</option>
              {(TT_LOC[loai] ?? ['tam', 'hoan_thanh', 'huy']).map((k) => (
                <option key={k} value={k}>
                  {TRANG_THAI[k]![0]}
                </option>
              ))}
            </select>
          </O>
          <LocRieng loai={loai} loc={loc} doi={doi} />
          <OSao gt={loc.sao ?? ''} doi={(sao) => doi({ sao })} />
        </BoLoc>
        <Bang<DongDs>
          url="/api/chung-tu"
          loc={{ loai, tu: ky[0], den: ky[1], q: qCho, ...loc, ...tim.loc, so_ngoai: useCho(loc.so_ngoai) }}
          cot={cotPhieu(loai, co('gia_von.xem'))}
          lamMoi={lan}
          file={c.ten.toLowerCase().replaceAll(' ', '-')}
          rong={c.rong}
          sao={{ loai: 'phieu', nhan: (r) => r.ma }}
          nutThem={(l) => co('du_lieu.xuat') && <XuatChiTiet loai={loai} loc={l} von={co('gia_von.xem')} ten={c.ten} />}
          chonDong={{ nhan: (r) => r.ma, lam: (ds, bo) => <ViecNhieuPhieu loai={loai} ds={ds} xong={() => (bo(), datLan((n) => n + 1))} /> }}
          toanThoiGian={() => datKy(['', ''])}
          moSan={qCho || undefined}
          chiTiet={(r, lai) => <ChiTietPhieu id={r.id} lai={lai} />}
        />
      </div>
      {nhanh && <TraNhanh dong={() => datNhanh(false)} xong={() => (datNhanh(false), datLan(lan + 1))} />}
    </main>
  );
}
