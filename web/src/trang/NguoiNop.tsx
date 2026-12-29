// Người nộp, nhận tiền trên phiếu thu, phiếu chi, phiếu mua dịch vụ: ô chọn và danh bạ người khác.
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { LoaiThuChi, NguoiNop, NguoiTim } from '../../../shared/kieu.ts';
import type { Quyen } from '../../../shared/quyen.ts';
import { DOI_TUONG, gui, sua, thamSo, useTai } from '../api.ts';
import { Bang, BoLoc, bao, CauLoi, GoiY, Hop, O, OTim, Tich, the, useCho, useCo, useLenh } from '../ui.tsx';
import { DsQuy } from './DsNoi.tsx';
import { HopLoai } from './LoaiThuChi.tsx';

/** Thêm hoặc sửa một người trong danh bạ. */
export function HopNguoiNop({ cu, tenSan = '', dong, xong }: { cu?: NguoiNop; tenSan?: string; dong: () => void; xong: (n: NguoiNop) => void }) {
  const [b, dat] = useState({
    ten: cu?.ten ?? tenSan,
    sdt: cu?.sdt ?? '',
    dia_chi: cu?.dia_chi ?? '',
    ghi_chu: cu?.ghi_chu ?? '',
    hoat_dong: cu?.hoat_dong ?? true,
  });
  const l = useLenh(true);
  const luu = async () => {
    const { hoat_dong: _, ...moi } = b;
    const r = cu ? await sua(`/api/nguoi-nop-nhan/${cu.id}`, b).then(() => ({ ...cu, ...b })) : await gui<NguoiNop>('/api/nguoi-nop-nhan', moi);
    bao(cu ? 'Đã lưu' : `Đã thêm ${r.ten}, mã ${r.ma}`);
    xong(r);
  };
  return (
    <Hop
      ten={cu ? `Sửa ${cu.ten}` : 'Thêm người nộp, nhận'}
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={l.dang || !b.ten.trim()} onClick={() => l.chay(luu)}>
          Lưu người này
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Tên" bat>
          <input value={b.ten} maxLength={200} onChange={(e) => dat({ ...b, ten: e.target.value })} />
        </O>
        <O ten="Điện thoại">
          <input value={b.sdt} maxLength={20} inputMode="tel" onChange={(e) => dat({ ...b, sdt: e.target.value })} />
        </O>
        <O ten="Địa chỉ">
          <input value={b.dia_chi} maxLength={300} onChange={(e) => dat({ ...b, dia_chi: e.target.value })} />
        </O>
        <O ten="Ghi chú">
          <input value={b.ghi_chu} maxLength={300} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
        </O>
      </div>
      {cu && <Tich ten="Đang dùng" co={b.hoat_dong} doi={(hoat_dong) => dat({ ...b, hoat_dong })} />}
      <CauLoi cau={l.loi} />
    </Hop>
  );
}

/** Một người trong danh bạ kèm mọi phiếu thu chi với họ. `lai`: gọi sau khi sửa. */
function ChiTietNop({ r, lai }: { r: NguoiNop; lai: () => void }) {
  const co = useCo();
  const [hop, datHop] = useState(false);
  return (
    <div className="cot">
      {co('quy.lap') && (
        <div>
          <button type="button" className="nut" onClick={() => datHop(true)}>
            Sửa
          </button>
        </div>
      )}
      <DsQuy loc={{ nguoi_nop: r.id }} rong="Chưa có phiếu thu chi nào với người này" />
      {hop && <HopNguoiNop cu={r} dong={() => datHop(false)} xong={() => (datHop(false), lai())} />}
    </div>
  );
}
/** Mở từ tên người nộp, nhận trên phiếu thu chi, phiếu mua dịch vụ. */
export function HopNop({ id, ma: ten, dong, daDoi }: { id: string; ma: string; dong: () => void; daDoi: () => void }) {
  const { data: r, loi, lai } = useTai<NguoiNop>(`/api/nguoi-nop-nhan/${id}`);
  return (
    <Hop rong ten={`${ten}, người nộp, nhận`} dong={dong}>
      {loi && <p className="loi">{loi}</p>}
      {!r && !loi && <p className="mo">Đang tải</p>}
      {r && (
        <>
          <p style={{ margin: 0 }}>
            {[r.ma, r.sdt, r.dia_chi, r.ghi_chu].filter(Boolean).join(', ')} {!r.hoat_dong && the(['Đã ngừng', 'do'])}
          </p>
          <ChiTietNop r={r} lai={() => (lai(), daDoi())} />
        </>
      )}
    </Hop>
  );
}

/** Danh bạ người nộp nhận khác, mở từ màn Sổ quỹ. */
export function DanhBa({ dong }: { dong: () => void }) {
  const co = useCo();
  const [q, datQ] = useState('');
  const [tt, datTt] = useState('dang_dung');
  const [them, datThem] = useState(false);
  const [lan, datLan] = useState(0);
  const lai = () => datLan((n) => n + 1);
  return (
    <Hop rong ten="Danh bạ người nộp, nhận khác" dong={dong}>
      <p className="mo" style={{ margin: 0 }}>
        Chủ nhà, thợ sửa, người góp vốn. Khách hàng, nhà cung cấp, nhân viên đã có danh sách riêng nên không cần thêm vào đây.
      </p>
      <div className="hang-nut">
        <OTim gt={q} doi={datQ} goiY="Tìm tên, mã, điện thoại" />
        {co('quy.lap') && (
          <button type="button" className="nut chinh" onClick={() => datThem(true)}>
            <Plus size={16} />
            Thêm người
          </button>
        )}
      </div>
      <BoLoc>
        <O ten="Trạng thái">
          <select value={tt} onChange={(e) => datTt(e.target.value)}>
            <option value="dang_dung">Đang dùng</option>
            <option value="ngung">Đã ngừng</option>
            <option value="tat_ca">Tất cả</option>
          </select>
        </O>
      </BoLoc>
      <Bang<NguoiNop>
        url="/api/nguoi-nop-nhan"
        loc={{ q: useCho(q), trang_thai: tt }}
        lamMoi={lan}
        file="nguoi-nop-nhan"
        rong="Chưa có ai trong danh bạ"
        cot={[
          { ten: 'Mã', sap: 'ma', ve: (r) => r.ma },
          { ten: 'Tên', sap: 'ten', ve: (r) => <b>{r.ten}</b>, csv: (r) => r.ten },
          { ten: 'Điện thoại', ve: (r) => r.sdt },
          { ten: 'Địa chỉ', ve: (r) => r.dia_chi },
          { ten: 'Ghi chú', ve: (r) => r.ghi_chu },
          {
            ten: 'Trạng thái',
            ve: (r) => the(r.hoat_dong ? ['Đang dùng', 'xanh'] : ['Đã ngừng', 'do']),
            csv: (r) => (r.hoat_dong ? 'Đang dùng' : 'Đã ngừng'),
          },
        ]}
        chiTiet={(r) => <ChiTietNop r={r} lai={lai} />}
      />
      {them && <HopNguoiNop dong={() => datThem(false)} xong={() => (datThem(false), lai())} />}
    </Hop>
  );
}

/** Phần gửi lên máy chủ khi ghi người nộp, nhận. */
export interface NguoiGhi {
  doi_tuong: string;
  nguoi_id: string | null;
  nguoi: string;
}
export const CHUA_CHON: NguoiGhi = { doi_tuong: '', nguoi_id: null, nguoi: '' };
/** Ai tra được danh sách nào, cùng luật với máy chủ. Không tra được thì gõ tên. */
const TRA_DUOC: Record<string, Quyen[]> = {
  khach: ['khach.sua', 'khach.no', 'ban.tao'],
  ncc: ['ncc.sua', 'nhap.tao'],
  giao_hang: ['giao_hang.sua', 'ban.tao'],
  nhan_vien: ['quy.lap'],
  khac: ['quy.lap'],
};
const duongTim = (dt: string, q: string) =>
  dt === 'nhan_vien'
    ? `/api/nhan-vien-thu-chi?${thamSo({ q })}`
    : dt === 'khac'
      ? `/api/nguoi-nop-nhan?${thamSo({ q, co: 10 })}`
      : `/api/doi-tac?${thamSo({ loai: dt, q, co: 10 })}`;

/** Chọn người theo đối tượng, hoặc chỉ gõ tên. `ten` là nhãn của ô tên, `them`: nút thêm hồ sơ mới của đối tượng đang chọn. */
export function OChonNguoi({ ten, gt, doi, them }: { ten: string; gt: NguoiGhi; doi: (n: NguoiGhi) => void; them?: (q: string) => void }) {
  const co = useCo();
  const [moi, datMoi] = useState<string | null>(null);
  const dt = gt.doi_tuong;
  const chon = (n: NguoiTim) => doi({ ...gt, nguoi_id: n.id, nguoi: n.ten });
  if (gt.nguoi_id)
    return (
      <O ten={ten}>
        <span className="da-chon">
          <b>{gt.nguoi}</b>
          <button type="button" className="nut trong" aria-label="Chọn người khác" onClick={() => doi({ ...gt, nguoi_id: null, nguoi: '' })}>
            <X size={16} />
          </button>
        </span>
      </O>
    );
  return (
    <>
      {TRA_DUOC[dt] && co(...TRA_DUOC[dt]) && (
        <O ten={`Tìm ${(DOI_TUONG[dt] ?? '').toLowerCase()}`}>
          <GoiY<NguoiTim>
            key={dt}
            goiY={`Tìm ${(DOI_TUONG[dt] ?? '').toLowerCase()}`}
            url={(q) => duongTim(dt, q)}
            ve={(n) => (
              <span>
                <b>{n.ten}</b> <span className="mo">{[n.ma, n.sdt].filter(Boolean).join(', ')}</span>
              </span>
            )}
            chon={chon}
            them={dt === 'khac' ? datMoi : them}
          />
        </O>
      )}
      <O ten={ten}>
        <input value={gt.nguoi} maxLength={300} onChange={(e) => doi({ ...gt, nguoi: e.target.value })} />
      </O>
      {moi !== null && <HopNguoiNop tenSan={moi} dong={() => datMoi(null)} xong={(n) => (datMoi(null), chon(n))} />}
    </>
  );
}

/** Đối tượng nộp, nhận trên phiếu lập tay. Chỉ là thông tin, không đụng công nợ. */
export function ODoiTuong({ thu, gt, doi }: { thu: boolean; gt: NguoiGhi; doi: (n: NguoiGhi) => void }) {
  const no = gt.doi_tuong === 'khach' || gt.doi_tuong === 'ncc';
  return (
    <>
      <div className="luoi2">
        <O ten={thu ? 'Đối tượng nộp' : 'Đối tượng nhận'}>
          <select value={gt.doi_tuong} onChange={(e) => doi({ ...CHUA_CHON, doi_tuong: e.target.value })}>
            <option value="">Không ghi</option>
            {Object.entries(DOI_TUONG).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
        <OChonNguoi ten={thu ? 'Người nộp' : 'Người nhận'} gt={gt} doi={doi} />
      </div>
      {no && (
        <p className="mo" style={{ margin: 0 }}>
          Phiếu này chỉ ghi tên để tra lại, không làm đổi công nợ.{' '}
          {gt.doi_tuong === 'khach' ? (
            <>
              Khách trả nợ thì mở <Link to="/doi-tac/khach">Khách hàng</Link>, bấm Thu nợ.
            </>
          ) : (
            <>
              Trả nợ thì mở <Link to="/doi-tac/nha-cung-cap">Nhà cung cấp</Link>, bấm Trả nợ.
            </>
          )}
        </p>
      )}
    </>
  );
}

/** Ô chọn loại thu chi, có nút thêm loại mới tại chỗ. */
export function OLoaiThuChi({ chieu, gt, doi, bat }: { chieu: 'thu' | 'chi'; gt: string; doi: (l: LoaiThuChi | undefined) => void; bat?: boolean }) {
  const co = useCo();
  const { data, lai } = useTai<LoaiThuChi[]>('/api/loai-thu-chi');
  const [them, datThem] = useState(false);
  // Loại vừa thêm chưa kịp có trong danh sách tải về thì vẫn phải hiện là đang chọn.
  const [moi, datMoi] = useState<LoaiThuChi | null>(null);
  const cua = (data ?? []).filter((l) => l.chieu === chieu);
  const ds = moi && !cua.some((l) => l.id === moi.id) ? [...cua, moi] : cua;
  return (
    <div className="o-kem-nut">
      <O ten={chieu === 'thu' ? 'Loại thu' : 'Loại chi'} bat={bat}>
        <select value={gt} onChange={(e) => doi(ds.find((l) => l.id === e.target.value))}>
          <option value="">{bat ? 'Chọn loại chi' : 'Chưa ghi loại'}</option>
          {ds.map((l) => (
            <option key={l.id} value={l.id}>
              {l.ten}
            </option>
          ))}
        </select>
      </O>
      {co('quy.lap', 'thiet_lap.sua') && (
        <button type="button" className="nut" aria-label={`Thêm loại ${chieu}`} title={`Thêm loại ${chieu}`} onClick={() => datThem(true)}>
          <Plus size={16} />
        </button>
      )}
      {them && <HopLoai chieu={chieu} dong={() => datThem(false)} xong={(l) => (datMoi(l), datThem(false), lai(), doi(l))} />}
    </div>
  );
}
