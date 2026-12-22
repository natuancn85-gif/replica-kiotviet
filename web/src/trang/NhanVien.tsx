import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ngayVN, gui, PHUONG_THUC, soLe, sua, useTai, vnd, type Dong } from '../api.ts';
import { taiExcel } from '../excel.ts';
import { bao, baoLoi, Hop, O, OSo, the, useLenh, XacNhan } from '../ui.tsx';

const MUC = [0, 1, 0.5]; // bấm ô để đổi lần lượt: nghỉ, đủ công, nửa công
export function NhanVien() {
  const { tab } = useParams();
  const [thang, datThang] = useState(ngayVN().slice(0, 7));
  const luong = tab === 'luong';
  return (
    <main className="trang">
      <div className="tua"><h1>{luong ? 'Bảng lương' : 'Chấm công'}</h1><input type="month" aria-label="Tháng" style={{ width: 'auto' }} value={thang} onChange={(e) => e.target.value && datThang(e.target.value)} /></div>
      {luong ? <Luong thang={thang} /> : <ChamCong key={thang} thang={thang} />}
    </main>
  );
}

function ChamCong({ thang }: { thang: string }) {
  const { data, loi } = useTai<{ nguoi: Dong[]; cong: Dong[] }>(`/api/nhan-vien/cham-cong?thang=${thang}`);
  const [sua1, datSua] = useState<Record<string, number>>({});
  const [y, m] = thang.split('-').map(Number) as [number, number];
  const ngay = Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${thang}-${String(i + 1).padStart(2, '0')}`);
  const goc = new Map(data?.cong.map((c) => [`${c.nguoi_dung_id}|${c.ngay}`, Number(c.cong)]));
  const cong = (k: string) => sua1[k] ?? goc.get(k) ?? 0;
  const bam = async (n: string, d: string) => {
    const k = `${n}|${d}`;
    const cu = cong(k);
    const moi = MUC[(MUC.indexOf(cu) + 1) % MUC.length]!;
    datSua((x) => ({ ...x, [k]: moi }));
    await sua('/api/nhan-vien/cham-cong', { nguoi_dung_id: n, ngay: d, cong: moi }).catch((e) => (datSua((x) => ({ ...x, [k]: cu })), baoLoi(e)));
  };
  if (loi) return <p className="loi">{loi}</p>;
  return (
    <>
      <p className="mo" style={{ margin: 0 }}>Bấm vào ô để đổi: trống là nghỉ, 1 là đủ công, 0,5 là nửa công. Bấm xong là lưu ngay.</p>
      <div className="khoi cuon" style={{ padding: 0 }}><table className="cham"><thead><tr><th>Nhân viên</th><th className="so">Tổng</th>{ngay.map((d) => <th key={d} className={[0, 6].includes(new Date(d).getUTCDay()) ? 'cuoi-tuan' : ''}>{Number(d.slice(8))}<br /><span className="mo nho">{['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(d).getUTCDay()]}</span></th>)}</tr></thead>
        <tbody>{data?.nguoi.map((n) => <tr key={n.id}><td><b>{n.ten}</b></td><td className="so"><b>{soLe(ngay.reduce((a, d) => a + cong(`${n.id}|${d}`), 0))}</b></td>{ngay.map((d) => {
          const c = cong(`${n.id}|${d}`);
          return <td key={d}><button className={c === 1 ? 'du' : c ? 'nua' : ''} disabled={d > ngayVN()} aria-label={`${n.ten}, ngày ${Number(d.slice(8))}, ${c ? `${soLe(c)} công` : 'nghỉ'}`} onClick={() => void bam(n.id, d)}>{c ? soLe(c) : ''}</button></td>;
        })}</tr>)}</tbody></table></div>
    </>
  );
}

const TT: Record<string, [string, string]> = { tam_tinh: ['Tạm tính', 'vang'], da_chot: ['Đã chốt, chưa trả', 'vang'], da_tra: ['Đã trả', 'xanh'] };
function Luong({ thang }: { thang: string }) {
  const { data, loi, lai } = useTai<Dong[]>(`/api/nhan-vien/luong?thang=${thang}`);
  const [hop, datHop] = useState<{ viec: 'muc' | 'ung' | 'chot' | 'tra' | 'bo'; n: Dong } | null>(null);
  const l = useLenh();
  const xong = () => (datHop(null), lai());
  const COT: [string, string][] = [['cong', 'Công'], ['luong_cong', 'Lương một công'], ['doanh_thu', 'Doanh thu bán'], ['hoa_hong', 'Hoa hồng'], ['thuong', 'Thưởng'], ['phat', 'Phạt'], ['tam_ung', 'Đã ứng'], ['thuc_nhan', 'Thực nhận']];
  const dong = hop && (() => datHop(null));
  return (
    <>
      <p className="mo" style={{ margin: 0 }}>Thực nhận = công × lương một công + hoa hồng + thưởng − phạt − đã ứng. Chốt rồi thì số không đổi theo doanh thu nữa.</p>
      {loi && <p className="loi">{loi}</p>}
      <div className="khoi cuon" style={{ padding: 0 }}><table><thead><tr><th>Nhân viên</th>{COT.map(([k, t]) => <th key={k} className="so">{t}</th>)}<th>Tình trạng</th><th /></tr></thead>
        <tbody>{data?.map((n) => <tr key={n.id}><td><b>{n.ten}</b></td>{COT.map(([k]) => <td key={k} className="so">{k === 'cong' ? soLe(n[k]) : k === 'thuc_nhan' ? <b className={n[k] < 0 ? 'am' : ''}>{vnd(n[k])}</b> : vnd(n[k])}</td>)}<td>{the(TT[n.trang_thai]!)}{n.ma_phieu && n.trang_thai === 'da_tra' && <div className="mo nho">{n.ma_phieu}</div>}</td>
          <td><span className="hang-nut" style={{ flexWrap: 'nowrap' }}>{n.trang_thai === 'tam_tinh' ? <><button className="nut" onClick={() => datHop({ viec: 'muc', n })}>Mức lương</button>{thang === ngayVN().slice(0, 7) && <button className="nut" onClick={() => datHop({ viec: 'ung', n })}>Ứng tiền</button>}<button className="nut" onClick={() => datHop({ viec: 'chot', n })}>Chốt</button></> : n.trang_thai === 'da_chot' && <><button className="nut chinh" disabled={!n.thuc_nhan} onClick={() => datHop({ viec: 'tra', n })}>Trả lương</button><button className="nut" onClick={() => datHop({ viec: 'bo', n })}>Bỏ chốt</button></>}</span></td></tr>)}</tbody></table>
        {data?.length === 0 && <div className="trong-rong">Chi nhánh này chưa có nhân viên</div>}</div>
      <div><button className="nut" disabled={l.dang || !data?.length} onClick={() => l.chay(() => taiExcel(`bang-luong-${thang}`, ['Nhân viên', ...COT.map(([, t]) => t), 'Tình trạng'], data!.map((n) => [n.ten, ...COT.map(([k]) => Number(n[k])), TT[n.trang_thai]![0]])))}>Xuất file</button></div>
      {hop?.viec === 'bo' && <XacNhan cau={`Bỏ chốt lương của ${hop.n.ten}? Bảng lương quay về tạm tính, thưởng và phạt phải nhập lại.`} nut="Bỏ chốt" dong={dong!} lam={async () => (await gui(`/api/nhan-vien/${hop.n.id}/bo-chot`, { thang }), xong())} />}
      {hop && hop.viec !== 'bo' && <HopLuong viec={hop.viec} n={hop.n} thang={thang} dong={dong!} xong={xong} />}
    </>
  );
}

function HopLuong({ viec, n, thang, dong, xong }: { viec: 'muc' | 'ung' | 'chot' | 'tra'; n: Dong; thang: string; dong: () => void; xong: () => void }) {
  const [a, datA] = useState(viec === 'muc' ? n.luong_cong : 0);
  const [b, datB] = useState(viec === 'muc' ? Number(n.pt_hoa_hong) : 0);
  const [pt, datPt] = useState('tien_mat');
  const [khoa] = useState(() => crypto.randomUUID());
  const l = useLenh();
  const goc = `/api/nhan-vien/${n.id}`;
  const ten = { muc: 'Mức lương', ung: 'Ứng tiền', chot: 'Chốt lương', tra: 'Trả lương' }[viec];
  const lam = { muc: () => sua(`${goc}/muc`, { luong_cong: a, hoa_hong: b }), ung: () => gui(`${goc}/tam-ung`, { khoa_lap: khoa, so_tien: a, phuong_thuc: pt }), chot: () => gui(`${goc}/chot-luong`, { thang, thuong: a, phat: b }), tra: () => gui(`${goc}/tra-luong`, { thang, phuong_thuc: pt }) }[viec];
  const nhan = n.thuc_nhan + a - b;
  return (
    <Hop ten={`${ten}: ${n.ten}`} dong={dong} duoi={<button className="nut chinh" disabled={l.dang || (viec === 'ung' && !a) || (viec === 'chot' && nhan < 0)} onClick={() => l.chay(async () => (await lam(), bao(`${ten}: đã lưu`), xong()))}>{ten}</button>}>
      {viec === 'muc' && <div className="luoi2"><O ten="Lương một công"><OSo gt={a} toiDa={1e9} doi={datA} /></O><O ten="Hoa hồng (% doanh thu)"><OSo gt={b} le={2} toiDa={100} doi={datB} /></O></div>}
      {viec === 'ung' && <O ten="Số tiền ứng" bat><OSo gt={a} toiDa={1e11} doi={datA} /></O>}
      {viec === 'chot' && <><div className="luoi2"><O ten="Thưởng"><OSo gt={a} toiDa={1e11} doi={datA} /></O><O ten="Phạt"><OSo gt={b} toiDa={1e11} doi={datB} /></O></div><div className="cap"><b>Thực nhận</b><b className={nhan < 0 ? 'am' : ''}>{vnd(nhan)} đ</b></div>{nhan < 0 && <p className="loi">Tiền đã ứng và phạt lớn hơn lương nên chưa chốt được.</p>}</>}
      {viec === 'tra' && <p>Trả {n.ten} <b>{vnd(n.thuc_nhan)} đ</b>. Sổ quỹ tự có phiếu chi.</p>}
      {(viec === 'ung' || viec === 'tra') && <O ten="Trả bằng"><select value={pt} onChange={(e) => datPt(e.target.value)}>{Object.entries(PHUONG_THUC).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></O>}
    </Hop>
  );
}
