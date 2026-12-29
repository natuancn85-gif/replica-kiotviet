// Chi tiết một phiếu sửa chữa, hiện ở trang Bảo hành và ở hộp mở từ khách, hóa đơn, hàng hóa, phiếu thu.
import { PackageMinus, Printer } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DoiTac, MaTen } from '../../../shared/kieu.ts';
import type { PhieuSuaDayDu } from '../../../shared/kieu-noi.ts';
import { gio, gui, LoiApi, soLe, sua, TT_SUA, thamSo, useDanhMuc, useTai, vnd } from '../api.ts';
import { an, CUON, inPhieu } from '../in.ts';
import { bao, Cuon, GoiY, Hop, LamMoiCtx, O, OSo, quaBamDup, Tich, the, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { NutNo } from './HopNo.tsx';
import { cachPhay, NoiDoiTac, NoiHang, NoiLo, NoiNguoi, NoiQuy, NoiSua } from './Noi.tsx';
import { useTraBang } from './TraBang.tsx';

const KE: Record<string, [string, string][]> = {
  tiep_nhan: [
    ['dang_sua', 'Bắt đầu sửa'],
    ['xong', 'Sửa xong'],
  ],
  dang_sua: [
    ['xong', 'Sửa xong'],
    ['tiep_nhan', 'Về mới nhận'],
  ],
  xong: [['dang_sua', 'Sửa tiếp']],
  da_tra: [['xong', 'Mở lại phiếu']],
  huy: [['tiep_nhan', 'Mở lại phiếu']],
};
export const ngaySua = (s: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');

/** Món đang được nhận sửa, lấy từ dòng hóa đơn đã bán. Nhận máy của khách lẻ mang tới thì trống hết. */
export interface MonNhanSua {
  id?: string;
  ma?: string;
  ten?: string;
  so_luong?: string;
  ten_don_vi?: string;
  khach_id?: string | null;
  khach?: string | null;
  con_ngay?: number | null;
  serial?: string | null;
}
/** Ô trống trên form là chuỗi rỗng, lúc gửi mới đổi thành null. */
interface OSua {
  dong_id: string | null;
  ten_hang: string;
  serial: string;
  tinh_trang: string;
  ket_qua: string;
  trong_bao_hanh: boolean;
  ky_thuat_id: string;
  hen_tra: string;
  phi: number;
}

export function HopSua({ id, ma, dong, daDoi }: { id: string; ma: string; dong: () => void; daDoi: () => void }) {
  return (
    <Hop rong ten={`Phiếu sửa chữa ${ma}`} dong={dong}>
      <ChiTietSua id={id} lai={daDoi} />
    </Hop>
  );
}

/** Phụ tùng đã lấy ở kho ra để sửa. Tiền tính theo giá bán hiện nay, để biết nên thu khách bao nhiêu. */
function PhuTungDaXuat({ r }: { r: PhieuSuaDayDu }) {
  const von = r.von_phu_tung !== undefined;
  if (!r.phu_tung.length) return null;
  return (
    <>
      <h3>Phụ tùng đã xuất kho</h3>
      <Cuon>
        <table>
          <thead>
            <tr>
              <th>Hàng</th>
              <th className="so">Số lượng</th>
              <th className="so">Tính theo giá bán</th>
              {von && <th className="so">Giá vốn</th>}
              <th>Phiếu xuất</th>
            </tr>
          </thead>
          <tbody>
            {r.phu_tung.map((d) => (
              <tr key={d.id}>
                <td>
                  <NoiHang ma={d.ma_hang} ten={d.ten} />
                </td>
                <td className="so">
                  {soLe(d.so_luong)} {d.don_vi}
                </td>
                <td className="so">{vnd(d.tien_ban)}</td>
                {von && <td className="so">{vnd(d.gia_von)}</td>}
                <td>
                  <NoiPhieu id={d.chung_tu_id} ma={d.ma} loai="XN" />
                </td>
              </tr>
            ))}
            <tr className="tong">
              <td>Tổng</td>
              <td />
              <td className="so">{vnd(r.tien_phu_tung)}</td>
              {von && <td className="so">{vnd(r.von_phu_tung)}</td>}
              <td />
            </tr>
          </tbody>
        </table>
      </Cuon>
    </>
  );
}

/** Số máy nào cửa hàng từng nhập, bán thì bấm mở được lịch sử của nó. */
const soMay = ({ serial, lo }: PhieuSuaDayDu) =>
  cachPhay(
    serial.split(', ').map((s) => {
      const o = lo.find((l) => l.so_lo.toLowerCase() === s.toLowerCase());
      return o ? <NoiLo key={o.id} id={o.id} ma={s} /> : s;
    }),
  );
const ThongTin = ({ r }: { r: PhieuSuaDayDu }) => {
  const o: [string, ReactNode][] = [
    ['Tình trạng', the(TT_SUA[r.trang_thai]!)],
    ['Khách', <NoiDoiTac key="k" loai="khach" ma={r.khach_ma} ten={r.khach ?? 'Khách lẻ'} />],
    ['Điện thoại', r.sdt],
    ['Hàng cần sửa', <NoiHang key="h" ma={r.ma_hang} ten={r.ten_hang} />],
    ['Serial, IMEI', r.serial && soMay(r)],
    ['Hóa đơn mua', r.hoa_don_id && r.ma_hoa_don && <NoiPhieu id={r.hoa_don_id} ma={r.ma_hoa_don} loai="HD" />],
    ['Hàng đã bán', r.ma_hang && <NoiHang ma={r.ma_hang} ten={r.ma_hang} />],
    ['Khách báo lỗi', <CauCoMa key="loi" cau={r.tinh_trang} />],
    ['Bảo hành', r.trong_bao_hanh ? 'Trong bảo hành' : 'Ngoài bảo hành'],
    ['Thợ', r.ky_thuat && <NoiNguoi ten={r.ky_thuat} />],
    ['Kết quả', r.ket_qua && <CauCoMa cau={r.ket_qua} />],
    ['Nhận lúc', gio(r.tao_luc)],
    ['Người nhận', r.nguoi_tao && <NoiNguoi ten={r.nguoi_tao} />],
    [
      'Hẹn trả',
      r.hen_tra && (
        <span className={r.qua_hen ? 'am' : ''}>
          {ngaySua(r.hen_tra)}
          {r.qua_hen && ', quá hẹn'}
        </span>
      ),
    ],
    ['Tiền sửa thu khách', `${vnd(r.phi)} đ`],
    ['Phiếu thu', r.phieu_id && r.ma_phieu && <NoiQuy id={r.phieu_id} ma={r.ma_phieu} />],
    ...((r.ghi_no ? [['Ghi vào công nợ của khách', `${vnd(r.ghi_no)} đ`]] : []) as [string, ReactNode][]),
  ];
  return (
    <div className="luoi2">
      {o.map(([t, v]) => (
        <div key={t}>
          <span className="mo nho">{t}</span>
          <br />
          {v || 'Chưa có'}
        </div>
      ))}
    </div>
  );
};

export function ChiTietSua({ id, lai }: { id: string; lai: () => void }) {
  const co = useCo();
  const tl = useToi().thiet_lap;
  const l = useLenh();
  const { data: r, loi, lai: nap } = useTai<PhieuSuaDayDu>(`/api/sua-chua/${id}`);
  const [hop, datHop] = useState<null | 'sua' | 'tra' | 'huy'>(null);
  if (loi) return <p className="loi">{loi}</p>;
  if (!r) return <p className="mo">Đang tải</p>;
  const xong = () => (datHop(null), nap(), lai());
  const doi = async (tt: string, tra = {}) => {
    const k = await gui<{ ma_phieu: string | null }>(`/api/sua-chua/${r.id}/trang-thai`, { trang_thai: tt, ...tra });
    bao(`${r.ma}: ${TT_SUA[tt]![0].toLowerCase()}${k.ma_phieu ? `, phiếu thu ${k.ma_phieu}` : ''}`);
    xong();
  };
  /** Gửi kèm tiền sửa đang thấy. Máy khác vừa ghi lại số khác thì máy chủ không thu, ở đây tải số mới lên hộp để xem lại. */
  const traMay = (tra: object) =>
    doi('da_tra', { phi: r.phi, ...tra }).catch((e) => {
      if (e instanceof LoiApi && e.kem?.phi_doi) nap();
      throw e;
    });
  const tienIn =
    r.trang_thai === 'da_tra'
      ? `<p>Tiền sửa: ${vnd(r.phi)} đ</p>${r.ghi_no ? `<p>Đã trả: ${vnd(r.phi - r.ghi_no)} đ</p><p>Còn nợ: <b>${vnd(r.ghi_no)} đ</b></p>` : ''}<p class="g c">Khách đã nhận lại hàng</p>`
      : `<p>Tiền sửa dự kiến: ${vnd(r.phi)} đ</p><p class="g c">Mang theo giấy này khi đến lấy</p>`;
  const inBn = () =>
    inPhieu(
      `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${an(r.ma)}</title><style>@page{size:${CUON.K80};margin:3mm}body{font:12px/1.5 'Be Vietnam Pro',Arial,sans-serif;margin:0}h1{font-size:16px;text-align:center;margin:8px 0}p{margin:3px 0}.g{text-align:center}.c{margin-top:12px}</style></head><body><p class="g"><b>${an(tl.ten_cua_hang)}</b><br>${an(tl.dia_chi)}<br>${an(tl.sdt)}</p><h1>BIÊN NHẬN SỬA CHỮA</h1><p class="g">${an(r.ma)}<br>${gio(r.tao_luc)}</p><p>Khách: ${an(r.khach ?? 'Khách lẻ')} ${an(r.sdt ?? '')}</p><p>Hàng: <b>${an(r.ten_hang)}</b>${r.serial ? `<br>Serial: ${an(r.serial)}` : ''}</p><p>Tình trạng: ${an(r.tinh_trang)}</p><p>${r.trong_bao_hanh ? 'Trong thời gian bảo hành' : 'Ngoài bảo hành'}</p>${r.hen_tra ? `<p>Hẹn trả: <b>${ngaySua(r.hen_tra)}</b></p>` : ''}${tienIn}</body></html>`,
    );
  const dangMo = !['da_tra', 'huy'].includes(r.trang_thai);
  return (
    <LamMoiCtx.Provider value={() => (nap(), lai())}>
      <ThongTin r={r} />
      <PhuTungDaXuat r={r} />
      {dangMo && !r.trong_bao_hanh && r.tien_phu_tung > r.phi && (
        <p className="the vang" style={{ whiteSpace: 'normal', marginTop: 10 }}>
          Phụ tùng tính theo giá bán là {vnd(r.tien_phu_tung)} đ, mà tiền sửa thu khách đang ghi {vnd(r.phi)} đ. Bấm Sửa phiếu nếu cần ghi lại.
        </p>
      )}
      {r.lan_khac.length > 0 && (
        <>
          <h3>Những lần sửa khác của món này</h3>
          <ul style={{ margin: 0 }}>
            {r.lan_khac.map((k) => (
              <li key={k.id}>
                <NoiSua id={k.id} ma={k.ma} />, {gio(k.tao_luc)}: {k.tinh_trang}
                {k.ket_qua && `, đã làm: ${k.ket_qua}`} ({TT_SUA[k.trang_thai]![0].toLowerCase()})
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="hang-nut" style={{ marginTop: 12 }}>
        {r.trang_thai === 'xong' && (
          <button type="button" className="nut chinh" onClick={() => datHop('tra')}>
            Trả khách{r.phi > 0 && `, thu ${vnd(r.phi)} đ`}
          </button>
        )}
        {KE[r.trang_thai]!.map(([k, t]) => (
          <button type="button" key={k} className="nut" disabled={l.dang} onClick={() => l.chay(() => doi(k).then(quaBamDup))}>
            {t}
          </button>
        ))}
        {r.ghi_no > 0 && r.doi_tac_id && <NutNo id={r.doi_tac_id} loai="khach" tu={{ ma: r.ma, so: r.ghi_no }} xong={xong} />}
        {r.trang_thai !== 'huy' && co('kho.xuat_huy') && (
          <Link className="nut" to={`/phieu/XN/lap?sua=${r.id}`}>
            <PackageMinus size={16} />
            Xuất phụ tùng
          </Link>
        )}
        {dangMo && (
          <>
            <button type="button" className="nut" onClick={() => datHop('sua')}>
              Sửa phiếu
            </button>
            <button type="button" className="nut nguy" onClick={() => datHop('huy')}>
              Hủy phiếu
            </button>
          </>
        )}
        <button type="button" className="nut" onClick={() => void inBn()}>
          <Printer size={16} />
          In biên nhận
        </button>
      </div>
      {hop === 'sua' && <FormSua cu={r} mon={{}} dong={() => datHop(null)} xong={xong} />}
      {hop === 'huy' && <XacNhan cau={`Hủy phiếu sửa chữa ${r.ma}?`} nut="Hủy phiếu" dong={() => datHop(null)} lam={() => doi('huy')} />}
      {hop === 'tra' && <HopTraMay r={r} dong={() => datHop(null)} lam={traMay} />}
    </LamMoiCtx.Provider>
  );
}

/** Khách tới lấy máy: thu đủ tiền sửa, thu một phần rồi ghi nợ phần còn lại, hoặc ghi nợ hết. */
function HopTraMay({ r, dong, lam }: { r: PhieuSuaDayDu; dong: () => void; lam: (tra: object) => Promise<void> }) {
  const tra = useTraBang('tien_mat');
  const [thu, datThu] = useState(r.phi);
  // Tiền sửa vừa đổi trong lúc hộp đang mở: ô tiền theo số mới. Không dựng lại hộp, vì hộp mới sẽ che mất câu báo.
  const [phi, datPhi] = useState(r.phi);
  if (phi !== r.phi) {
    datPhi(r.phi);
    datThu(r.phi);
  }
  const l = useLenh();
  const duocNo = useCo()('ban.no');
  const no = r.phi - thu;
  const nut = [thu && `thu ${vnd(thu)} đ`, no && `ghi nợ ${vnd(no)} đ`, 'trả hàng'].filter(Boolean).join(', ').replace(/, trả/, ' và trả');
  return (
    <Hop
      ten={`Trả hàng cho khách, ${r.ma}`}
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={l.dang} onClick={() => l.chay(() => lam({ khach_tra: thu, ...tra.gui }))}>
          {nut[0]!.toUpperCase() + nut.slice(1)}
        </button>
      }
    >
      {r.phi ? (
        <>
          <div className="luoi2">
            {r.doi_tac_id && duocNo && (
              <O ten="Khách trả ngay">
                <OSo gt={thu} toiDa={r.phi} doi={datThu} />
              </O>
            )}
            {thu > 0 && tra.o('Khách trả bằng')}
          </div>
          {no > 0 && (
            <p style={{ margin: 0 }}>
              Còn {vnd(no)} đ ghi vào công nợ của {r.khach}. Khi khách trả thì mở lại phiếu này, hoặc mở hồ sơ khách, rồi bấm Thu nợ.
            </p>
          )}
          {!r.doi_tac_id && duocNo && (
            <p className="mo" style={{ margin: 0 }}>
              Phiếu này của khách lẻ nên phải thu đủ. Muốn cho nợ thì bấm Sửa phiếu, chọn khách hàng trước.
            </p>
          )}
        </>
      ) : (
        <p>Phiếu này không thu tiền.</p>
      )}
    </Hop>
  );
}

/** Nhận sửa một món, hoặc sửa phiếu đang mở. `mon`: dòng hóa đơn đã bán, khi nhận từ trang tra bảo hành. */
export function FormSua({ cu, mon: g, dong, xong }: { cu?: PhieuSuaDayDu; mon: MonNhanSua; dong: () => void; xong: () => void }) {
  const [khach, datKhach] = useState<{ id: string; ten: string } | null>(
    cu?.doi_tac_id ? { id: cu.doi_tac_id, ten: cu.khach ?? '' } : g.khach_id ? { id: g.khach_id, ten: g.khach ?? '' } : null,
  );
  const [b, dat] = useState<OSua>(
    cu
      ? { ...cu, ky_thuat_id: cu.ky_thuat_id ?? '', hen_tra: cu.hen_tra ?? '' }
      : {
          dong_id: g.id ?? null,
          ten_hang: g.ten ?? '',
          serial: g.serial ?? '',
          tinh_trang: '',
          ket_qua: '',
          trong_bao_hanh: (g.con_ngay ?? -1) >= 0,
          ky_thuat_id: '',
          hen_tra: '',
          phi: 0,
        },
  );
  const tho = useDanhMuc<MaTen[]>('/api/nguoi-dung/ten');
  const l = useLenh();
  const o = (k: 'ten_hang' | 'serial' | 'tinh_trang' | 'ket_qua', ten: string, bat = false) => (
    <O ten={ten} bat={bat}>
      <input value={b[k]} onChange={(e) => dat({ ...b, [k]: e.target.value })} />
    </O>
  );
  const luu = () =>
    l.chay(async () => {
      const gt = {
        doi_tac_id: khach?.id ?? null,
        dong_id: b.dong_id,
        ten_hang: b.ten_hang,
        serial: b.serial,
        tinh_trang: b.tinh_trang,
        ket_qua: b.ket_qua,
        trong_bao_hanh: b.trong_bao_hanh,
        ky_thuat_id: b.ky_thuat_id || null,
        hen_tra: b.hen_tra || null,
        phi: b.phi,
      };
      if (cu) {
        await sua(`/api/sua-chua/${cu.id}`, gt);
        bao('Đã lưu');
      } else bao(`Đã nhận sửa, phiếu ${(await gui<{ ma: string }>('/api/sua-chua', gt)).ma}`);
      xong();
    });
  return (
    <Hop
      ten={cu ? `Sửa phiếu ${cu.ma}` : 'Nhận sửa chữa, bảo hành'}
      dong={dong}
      duoi={
        <button type="button" className="nut chinh" disabled={l.dang || !b.ten_hang.trim() || !b.tinh_trang.trim()} onClick={luu}>
          Lưu phiếu
        </button>
      }
    >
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
        <GoiY<DoiTac>
          goiY="Tìm khách, bỏ trống nếu khách lẻ"
          url={(q) => `/api/doi-tac?${thamSo({ loai: 'khach', q, co: 10 })}`}
          chon={(k) => datKhach({ id: k.id, ten: k.ten })}
          ve={(k) => (
            <span>
              <b>{k.ten}</b> <span className="mo nho">{k.sdt}</span>
            </span>
          )}
        />
      )}
      <div className="luoi2">
        {o('ten_hang', 'Hàng cần sửa', true)}
        {o('serial', 'Serial, IMEI')}
      </div>
      {o('tinh_trang', 'Khách báo lỗi gì', true)}
      {cu && o('ket_qua', 'Đã sửa những gì')}
      <Tich ten="Còn trong thời gian bảo hành" co={b.trong_bao_hanh} doi={(v) => dat({ ...b, trong_bao_hanh: v })} />
      <div className="luoi2">
        <O ten="Người sửa">
          <select value={b.ky_thuat_id} onChange={(e) => dat({ ...b, ky_thuat_id: e.target.value })}>
            <option value="">Chưa giao cho ai</option>
            {tho?.map((n) => (
              <option key={n.id} value={n.id}>
                {n.ten}
              </option>
            ))}
          </select>
        </O>
        <O ten="Hẹn trả ngày">
          <input type="date" value={b.hen_tra} onChange={(e) => dat({ ...b, hen_tra: e.target.value })} />
        </O>
        <O ten="Tiền sửa thu khách">
          <OSo gt={b.phi} toiDa={1e11} doi={(phi) => dat((x) => ({ ...x, phi }))} />
        </O>
      </div>
      {!!cu?.tien_phu_tung && cu.tien_phu_tung !== b.phi && (
        <p className="mo" style={{ margin: 0 }}>
          Phụ tùng đã xuất tính theo giá bán là {vnd(cu.tien_phu_tung)} đ, chưa gồm tiền công.{' '}
          <button type="button" className="nut" onClick={() => dat({ ...b, phi: cu.tien_phu_tung })}>
            Lấy số này
          </button>
        </p>
      )}
      {g.ma && (
        <p className="mo" style={{ margin: 0 }}>
          Theo hóa đơn {g.ma}, số lượng {soLe(g.so_luong)} {g.ten_don_vi}.
        </p>
      )}
    </Hop>
  );
}
