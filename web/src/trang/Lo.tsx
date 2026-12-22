import { Plus, ScanBarcode, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { type Dong, gio, lay, soLe, useTai, vnd } from '../api.ts';
import { Bang, bao, baoLoi, Hop, OSo, OTim, Tab, the, useCho, useCo } from '../ui.tsx';
import { NoiPhieu } from './Phieu.tsx';

/** Lô của một dòng phiếu; số lượng luôn tính theo đơn vị cơ bản. Serial là lô có đúng một cái. */
export interface LoDong {
  id?: string;
  so_lo: string;
  han_dung?: string | null;
  so_luong: number;
  ton?: number;
  het_han?: boolean;
}
export const ngayLo = (d?: string | null) => (d ? d.split('-').reverse().join('/') : '');
export const tongLo = (ds?: LoDong[] | null) => Math.round((ds ?? []).reduce((a, l) => a + l.so_luong, 0) * 1000) / 1000;
export const guiChon = (ds?: LoDong[] | null) => (ds?.length ? ds.map((l) => ({ id: l.id, so_luong: l.so_luong })) : null);
export const guiNhap = (ds?: LoDong[] | null) => ds?.map((l) => ({ so_lo: l.so_lo, han_dung: l.han_dung || null, so_luong: l.so_luong })) ?? null;

/**
 * Nút mở hộp lô ở một dòng hàng.
 * nhap: gõ lô mới (nhập hàng, kiểm kho, sản xuất). chon: lấy từ lô đang có, hoặc từ `nguon` khi trả theo phiếu.
 */
export function NutLo({
  h,
  cach,
  can,
  donVi,
  ds,
  nguon,
  doi,
  tuyChon,
  sanCo,
}: {
  h: { id: string; ten: string; theo_doi: string };
  cach: 'nhap' | 'chon';
  can: number;
  donVi: string;
  ds?: LoDong[] | null;
  nguon?: LoDong[];
  doi: (ds: LoDong[], tong: number) => void /** Không chọn thì máy chủ tự lấy. */;
  tuyChon?: boolean /** Kiểm kho: mở ra sẵn các lô trên sổ. */;
  sanCo?: boolean;
}) {
  const [mo, dat] = useState(false);
  if (h.theo_doi === 'khong') return null;
  const sr = h.theo_doi === 'serial';
  const co = tongLo(ds);
  const du = co === Math.round(can * 1000) / 1000;
  const ten = sr ? 'serial' : 'lô';
  return (
    <>
      <button
        type="button"
        className={`nut nho ${ds?.length ? (du ? 'chon' : 'nguy') : tuyChon ? '' : 'nguy'}`}
        style={{ minHeight: 28, padding: '2px 8px', whiteSpace: 'normal', textAlign: 'left' }}
        aria-label={`${sr ? 'Serial' : 'Lô'} của ${h.ten}`}
        onClick={() => dat(true)}
      >
        {ds?.length
          ? du
            ? ds.map((l) => (sr || ds.length === 1 ? l.so_lo : `${l.so_lo}: ${soLe(l.so_luong)}`)).join(', ')
            : `Đủ ${ten} ${soLe(co)}/${soLe(can)}`
          : tuyChon && !sr
            ? 'Tự lấy lô gần hết hạn'
            : cach === 'nhap'
              ? `Nhập ${ten}`
              : `Chọn ${ten}`}
      </button>
      {mo &&
        (cach === 'nhap' ? (
          <HopNhap h={h} ds={ds} can={can} donVi={donVi} sanCo={sanCo} dong={() => dat(false)} luu={(x) => (doi(x, tongLo(x)), dat(false))} />
        ) : (
          <HopChon
            h={h}
            ds={ds}
            can={can}
            donVi={donVi}
            nguon={nguon}
            tuyChon={tuyChon}
            dong={() => dat(false)}
            luu={(x) => (doi(x, tongLo(x)), dat(false))}
          />
        ))}
    </>
  );
}

function HopNhap({
  h,
  ds: cu,
  can,
  donVi,
  sanCo,
  dong,
  luu,
}: {
  h: { id: string; ten: string; theo_doi: string };
  ds?: LoDong[] | null;
  can: number;
  donVi: string;
  sanCo?: boolean;
  dong: () => void;
  luu: (ds: LoDong[]) => void;
}) {
  const sr = h.theo_doi === 'serial';
  const [ds, dat] = useState<LoDong[]>(cu?.length ? cu : sr ? [] : [{ so_lo: '', han_dung: '', so_luong: can }]);
  const [go, datGo] = useState('');
  const o = useRef<HTMLInputElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ nạp sẵn một lần lúc mở hộp, chạy lại sẽ mất số đang gõ
  useEffect(() => {
    if (sanCo && !cu?.length)
      lay<Dong[]>(`/api/hang-hoa/${h.id}/lo`).then(
        (r) => r.length && dat(r.map((l) => ({ so_lo: l.so_lo, han_dung: l.han_dung, so_luong: Number(l.ton) }))),
        baoLoi,
      );
  }, []);
  const s = (i: number, x: Partial<LoDong>) => dat(ds.map((d, j) => (j === i ? { ...d, ...x } : d)));
  const them = () => {
    const moi = go
      .split(/[\n,;\s]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const co = new Set(ds.map((d) => d.so_lo.toLowerCase()));
    const duoc = moi.filter((x) => !co.has(x.toLowerCase()) && co.add(x.toLowerCase()));
    if (duoc.length < moi.length) bao(`Bỏ qua ${moi.length - duoc.length} serial đã có trong danh sách`);
    dat([...ds, ...duoc.map((so_lo) => ({ so_lo, so_luong: 1 }))]);
    datGo('');
    o.current?.focus();
  };
  const du = sr ? !go.trim() : ds.every((d) => d.so_lo.trim() && (d.so_luong > 0 || sanCo));
  return (
    <Hop
      rong={!sr}
      ten={`${sr ? 'Serial' : 'Lô, hạn dùng'}: ${h.ten}`}
      dong={dong}
      duoi={
        <button
          type="button"
          className="nut chinh"
          disabled={!du || (!ds.length && !sanCo)}
          onClick={() => luu(ds.map((d) => ({ ...d, so_lo: d.so_lo.trim() })))}
        >
          Xong, tổng {soLe(tongLo(ds))} {donVi}
        </button>
      }
    >
      {sr ? (
        <>
          <div className="hang-nut" style={{ flexWrap: 'nowrap' }}>
            <input
              ref={o}
              value={go}
              aria-label="Quét hoặc gõ serial"
              placeholder="Quét hoặc gõ serial rồi Enter, dán nhiều serial cũng được"
              onChange={(e) => datGo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && go.trim() && (e.preventDefault(), them())}
            />
            <button type="button" className="nut" disabled={!go.trim()} onClick={them}>
              <Plus size={16} />
              Thêm
            </button>
          </div>
          <div className="menh">
            {ds.map((d, i) => (
              <span key={d.so_lo} className="the">
                {d.so_lo}{' '}
                <button
                  type="button"
                  className="nut trong"
                  style={{ minHeight: 20, padding: 0 }}
                  aria-label={`Bỏ ${d.so_lo}`}
                  onClick={() => dat(ds.filter((_, j) => j !== i))}
                >
                  <Trash2 size={12} />
                </button>
              </span>
            ))}
          </div>
          {!ds.length && <p className="mo">Chưa có serial nào.</p>}
        </>
      ) : (
        <>
          <div className="cuon">
            <table>
              <thead>
                <tr>
                  <th>Số lô</th>
                  <th>Hạn dùng</th>
                  <th className="so">Số lượng ({donVi})</th>
                  <th>Bỏ</th>
                </tr>
              </thead>
              <tbody>
                {ds.map((d, i) => (
                  <tr key={i}>
                    <td>
                      <input
                        value={d.so_lo}
                        aria-label={`Số lô ${i + 1}`}
                        style={{ minWidth: 110 }}
                        onChange={(e) => s(i, { so_lo: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        type="date"
                        value={d.han_dung ?? ''}
                        aria-label={`Hạn dùng lô ${i + 1}`}
                        onChange={(e) => s(i, { han_dung: e.target.value })}
                      />
                    </td>
                    <td className="so">
                      <OSo
                        gt={d.so_luong}
                        le={3}
                        toiDa={1e6}
                        aria-label={`Số lượng lô ${i + 1}`}
                        style={{ minWidth: 90 }}
                        doi={(so_luong) => s(i, { so_luong })}
                      />
                    </td>
                    <td>
                      <button type="button" className="nut trong" aria-label={`Bỏ lô ${i + 1}`} onClick={() => dat(ds.filter((_, j) => j !== i))}>
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <button type="button" className="nut" onClick={() => dat([...ds, { so_lo: '', han_dung: '', so_luong: Math.max(0, can - tongLo(ds)) }])}>
              <Plus size={16} />
              Thêm lô
            </button>
          </div>
        </>
      )}
      <p className="mo" style={{ margin: 0 }}>
        Bấm Xong thì số lượng của dòng hàng đổi theo tổng ở đây.
      </p>
    </Hop>
  );
}

function HopChon({
  h,
  ds: cu,
  can,
  donVi,
  nguon,
  tuyChon,
  dong,
  luu,
}: {
  h: { id: string; ten: string; theo_doi: string };
  ds?: LoDong[] | null;
  can: number;
  donVi: string;
  nguon?: LoDong[];
  tuyChon?: boolean;
  dong: () => void;
  luu: (ds: LoDong[]) => void;
}) {
  const sr = h.theo_doi === 'serial';
  const { data, loi } = useTai<Dong[]>(nguon ? null : `/api/hang-hoa/${h.id}/lo`);
  const [sl, dat] = useState<Record<string, number>>(() => Object.fromEntries((cu ?? []).map((l) => [l.id, l.so_luong])));
  const [q, datQ] = useState('');
  const ds: LoDong[] =
    nguon?.map((l) => ({ ...l, ton: l.so_luong })) ??
    data?.map((l) => ({ id: l.id, so_lo: l.so_lo, han_dung: l.han_dung, so_luong: 0, ton: Number(l.ton), het_han: l.het_han })) ??
    [];
  const chon = ds.filter((l) => sl[l.id!]).map((l) => ({ ...l, so_luong: sl[l.id!]! }));
  const hien = ds.filter((l) => !q || l.so_lo.toLowerCase().includes(q.toLowerCase()));
  const quet = () => {
    const l = ds.find((x) => x.so_lo.toLowerCase() === q.trim().toLowerCase()) ?? (hien.length === 1 ? hien[0] : undefined);
    if (!l) return baoLoi(new Error(`Không có serial ${q.trim()} trong kho này`));
    dat({ ...sl, [l.id!]: 1 });
    datQ('');
  };
  return (
    <Hop
      rong={!sr}
      ten={`Chọn ${sr ? 'serial' : 'lô'}: ${h.ten}`}
      dong={dong}
      duoi={
        <>
          {tuyChon && !sr && (
            <button type="button" className="nut" onClick={() => luu([])}>
              Tự lấy lô gần hết hạn
            </button>
          )}
          <button type="button" className="nut chinh" disabled={!chon.length} onClick={() => luu(chon)}>
            Xong, tổng {soLe(tongLo(chon))} {donVi}
          </button>
        </>
      }
    >
      {loi && <p className="loi">{loi}</p>}
      {(sr || ds.length > 8) && (
        <div className="tim">
          <ScanBarcode size={16} />
          <input
            value={q}
            aria-label="Quét hoặc tìm"
            placeholder={sr ? 'Quét serial, hoặc gõ để tìm' : 'Tìm số lô'}
            onChange={(e) => datQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && q.trim() && sr && (e.preventDefault(), quet())}
          />
        </div>
      )}
      {(data || nguon) && !ds.length && <p className="mo">Kho này chưa có {sr ? 'serial' : 'lô'} nào của hàng này.</p>}
      <div className="cuon" style={{ maxHeight: '46vh' }}>
        <table>
          <thead>
            <tr>
              {sr && <th>Chọn</th>}
              <th>{sr ? 'Serial' : 'Số lô'}</th>
              {!sr && (
                <>
                  <th>Hạn dùng</th>
                  <th className="so">Còn ({donVi})</th>
                  <th className="so">Lấy</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {hien.slice(0, 300).map((l) => (
              <tr key={l.id}>
                {sr && (
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Chọn ${l.so_lo}`}
                      checked={!!sl[l.id!]}
                      onChange={(e) => dat({ ...sl, [l.id!]: e.target.checked ? 1 : 0 })}
                    />
                  </td>
                )}
                <td>
                  <b>{l.so_lo}</b>
                </td>
                {!sr && (
                  <>
                    <td>
                      {ngayLo(l.han_dung) || 'Không có'}
                      {l.het_han && <span className="the do"> Hết hạn</span>}
                    </td>
                    <td className="so">{soLe(l.ton)}</td>
                    <td className="so">
                      <OSo
                        gt={sl[l.id!] ?? 0}
                        le={3}
                        toiDa={l.ton}
                        aria-label={`Lấy từ lô ${l.so_lo}`}
                        style={{ width: 90 }}
                        doi={(n) => dat({ ...sl, [l.id!]: n })}
                      />
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Dòng hàng đang cần {soLe(can)} {donVi}. Bấm Xong thì số lượng đổi theo tổng đã chọn.
      </p>
    </Hop>
  );
}

/** Danh sách lô còn hàng và serial. */
export function TrangLo() {
  const co = useCo();
  const [ts] = useSearchParams();
  const [tab, datTab] = useState('lo');
  const [q, datQ] = useState('');
  const [han, datHan] = useState(ts.get('han') ?? '');
  const [xuat, datXuat] = useState('');
  const von = co('gia_von.xem');
  const lo = tab === 'lo';
  return (
    <main className="trang">
      <div className="tua">
        <h1>Lô, hạn dùng, serial</h1>
        <OTim gt={q} doi={datQ} goiY={lo ? 'Tìm số lô, tên hàng' : 'Tìm serial, tên hàng'} />
        {lo ? (
          <select aria-label="Hạn dùng" style={{ width: 'auto' }} value={han} onChange={(e) => datHan(e.target.value)}>
            <option value="">Mọi hạn dùng</option>
            <option value="het">Đã hết hạn</option>
            <option value="sap">Sắp hết hạn</option>
            <option value="con">Còn hạn dài</option>
          </select>
        ) : (
          <select aria-label="Tình trạng" style={{ width: 'auto' }} value={xuat} onChange={(e) => datXuat(e.target.value)}>
            <option value="">Còn trong kho</option>
            <option value="1">Đã bán, đã xuất</option>
          </select>
        )}
      </div>
      <Tab
        ds={[
          ['lo', 'Lô, hạn dùng'],
          ['serial', 'Serial, IMEI'],
        ]}
        dang={tab}
        doi={datTab}
      />
      <Bang
        key={tab}
        url="/api/lo"
        loc={{ loai: tab, q: useCho(q), han: lo ? han : '', da_xuat: lo ? '' : xuat }}
        file={lo ? 'lo-han-dung' : 'serial'}
        rong={lo ? 'Chưa có lô nào khớp. Bật theo dõi lô trong phần sửa hàng hóa, rồi nhập số lô khi nhập hàng' : 'Chưa có serial nào khớp'}
        cot={[
          { ten: lo ? 'Số lô' : 'Serial', ve: (r) => <b>{r.so_lo}</b>, csv: (r) => r.so_lo },
          { ten: 'Mã hàng', ve: (r) => r.ma },
          { ten: 'Tên hàng', ve: (r) => r.ten },
          ...(lo
            ? [
                { ten: 'Hạn dùng', ve: (r: Dong) => ngayLo(r.han_dung) },
                { ten: 'Tình trạng', ve: (r: Dong) => the(tinhHan(r.con_ngay)), csv: (r: Dong) => tinhHan(r.con_ngay)[0] },
                { ten: 'Còn', so: true, ve: (r: Dong) => `${soLe(r.ton)} ${r.don_vi}`, csv: (r: Dong) => Number(r.ton) },
              ]
            : []),
          ...(von && lo ? [{ ten: 'Giá trị', so: true, ve: (r: Dong) => vnd(r.gia_tri), csv: (r: Dong) => Number(r.gia_tri) }] : []),
        ]}
        chiTiet={(r) => <LichSuLo id={r.id} />}
      />
    </main>
  );
}
const tinhHan = (n: number | null): [string, string] =>
  n === null ? ['Không có hạn', ''] : n < 0 ? [`Quá hạn ${-n} ngày`, 'do'] : n <= 30 ? [`Còn ${n} ngày`, 'vang'] : [`Còn ${n} ngày`, 'xanh'];
const LOAI: Record<string, string> = {
  HD: 'Bán hàng',
  TH: 'Khách trả',
  PN: 'Nhập hàng',
  TN: 'Trả nhà cung cấp',
  KK: 'Kiểm kho',
  CH: 'Chuyển hàng',
  XH: 'Xuất hủy',
  SX: 'Sản xuất',
};
export function LichSuLo({ id }: { id: string }) {
  const { data, loi } = useTai<Dong[]>(`/api/lo/${id}/lich-su`);
  if (loi) return <p className="loi">{loi}</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>Thời gian</th>
          <th>Việc</th>
          <th>Phiếu</th>
          <th>Đối tác</th>
          <th>Chi nhánh</th>
          <th className="so">Số lượng</th>
        </tr>
      </thead>
      <tbody>
        {data?.map((r) => (
          <tr key={r.stt}>
            <td>{gio(r.thoi_gian)}</td>
            <td>{LOAI[r.loai]}</td>
            <td>{r.chung_tu_id && <NoiPhieu id={r.chung_tu_id} ma={r.ma} />}</td>
            <td>{r.doi_tac}</td>
            <td>{r.chi_nhanh}</td>
            <td className="so">
              <b className={Number(r.so_luong) < 0 ? 'am' : 'duong'}>
                {Number(r.so_luong) > 0 && '+'}
                {soLe(r.so_luong)}
              </b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export const DsLo = ({ hang }: { hang: string }) => {
  const [het, dat] = useState('');
  const { data, loi } = useTai<Dong[]>(`/api/hang-hoa/${hang}/lo${het ? '?tat_ca=1' : ''}`);
  const [mo, datMo] = useState<string | null>(null);
  if (loi) return <p className="loi">{loi}</p>;
  return (
    <>
      <select aria-label="Lọc" style={{ width: 'auto', marginBottom: 8 }} value={het} onChange={(e) => dat(e.target.value)}>
        <option value="">Còn trong kho</option>
        <option value="1">Tất cả, gồm đã hết</option>
      </select>
      <table>
        <thead>
          <tr>
            <th>Số lô, serial</th>
            <th>Hạn dùng</th>
            <th className="so">Còn</th>
            <th>Lịch sử</th>
          </tr>
        </thead>
        <tbody>
          {data?.map((l) => (
            <tr key={l.id}>
              <td>
                <b>{l.so_lo}</b>
              </td>
              <td>
                {ngayLo(l.han_dung)}
                {l.het_han && <span className="the do"> Hết hạn</span>}
              </td>
              <td className="so">{soLe(l.ton)}</td>
              <td>
                <button type="button" className="nut" onClick={() => datMo(l.id)}>
                  Xem
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {data?.length === 0 && <p className="mo">Chưa có lô nào</p>}
      {mo && (
        <Hop rong ten="Lịch sử lô" dong={() => datMo(null)}>
          <LichSuLo id={mo} />
        </Hop>
      )}
    </>
  );
};
