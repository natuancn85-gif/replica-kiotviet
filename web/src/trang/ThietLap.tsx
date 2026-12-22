import { Pencil, Plus } from 'lucide-react';
import { useContext, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { QUYEN } from '../../../shared/quyen.ts';
import { gio, goi, gui, KY, sua, useTai, type Dong, type Toi } from '../api.ts';
import { Bang, bao, ChonKy, Hop, O, OSo, OTim, Tab, the, Tich, ToiCtx, useCho, useLenh } from '../ui.tsx';
import { MauInTrang } from './MauIn.tsx';
import { NoiPhieu } from './Phieu.tsx';

export default function ThietLap() {
  const tab = useParams().tab ?? 'cua-hang';
  const di = useNavigate();
  return (
    <main className="trang">
      <h1>Thiết lập</h1>
      <Tab ds={[['cua-hang', 'Cửa hàng'], ['nguoi-dung', 'Người dùng'], ['vai-tro', 'Phân quyền'], ['chi-nhanh', 'Chi nhánh'], ['mau-in', 'Mẫu in'], ['nhat-ky', 'Lịch sử thao tác']]} dang={tab} doi={(k) => di(`/thiet-lap/${k}`)} />
      {tab === 'cua-hang' ? <CuaHang /> : tab === 'nguoi-dung' ? <NguoiDung /> : tab === 'vai-tro' ? <VaiTro /> : tab === 'chi-nhanh' ? <ChiNhanh /> : tab === 'mau-in' ? <MauInTrang /> : tab === 'nhat-ky' ? <NhatKy /> : <p className="loi">Không có trang này.</p>}
    </main>
  );
}

function CuaHang() {
  const { toi, lai } = useContext(ToiCtx);
  const [b, dat] = useState<Toi['thiet_lap']>(toi.thiet_lap);
  const l = useLenh();
  const chu = (k: 'ten_cua_hang' | 'dia_chi' | 'sdt' | 'loi_cam_on', ten: string) => <O ten={ten} bat={k === 'ten_cua_hang'}><input value={b[k]} onChange={(e) => dat({ ...b, [k]: e.target.value })} /></O>;
  return (
    <section className="khoi cot" style={{ maxWidth: 760 }}>
      <h2>Thông tin in trên hóa đơn</h2>
      <div className="luoi2">{chu('ten_cua_hang', 'Tên cửa hàng')}{chu('sdt', 'Số điện thoại')}{chu('dia_chi', 'Địa chỉ')}{chu('loi_cam_on', 'Lời cảm ơn cuối hóa đơn')}
        <O ten="Khổ giấy in"><select value={b.kho_in} onChange={(e) => dat({ ...b, kho_in: e.target.value as 'K80' | 'A5' })}><option value="K80">Giấy cuộn 80 mm</option><option value="A5">Giấy A5</option></select></O></div>
      <h2>Cách bán hàng</h2>
      <Tich ten="Tự in hóa đơn sau khi bán" co={b.in_tu_dong} doi={(v) => dat({ ...b, in_tu_dong: v })} />
      <Tich ten="Cho bán khi hết hàng, tồn kho sẽ xuống dưới 0" co={b.cho_ban_am} doi={(v) => dat({ ...b, cho_ban_am: v })} />
      <Tich ten="Dùng ca làm việc, đếm tiền đầu ca và cuối ca" co={b.bat_ca} doi={(v) => dat({ ...b, bat_ca: v })} />
      <h2>Tích điểm</h2>
      <div style={{ maxWidth: 320 }}><O ten="Mỗi bao nhiêu đồng được 1 điểm, để 0 thì không tích"><OSo gt={b.diem_muc} toiDa={1e9} doi={(diem_muc) => dat({ ...b, diem_muc })} /></O></div>
      <div><button className="nut chinh" disabled={l.dang || !b.ten_cua_hang.trim()} onClick={() => l.chay(async () => (await sua('/api/thiet-lap', b), await lai(), bao('Đã lưu thiết lập')))}>Lưu thiết lập</button></div>
    </section>
  );
}

function NguoiDung() {
  const { data, loi, lai } = useTai<Dong[]>('/api/nguoi-dung');
  const vt = useTai<Dong[]>('/api/vai-tro').data;
  const cn = useTai<Dong[]>('/api/chi-nhanh').data;
  const [sua1, dat] = useState<Dong | null>(null);
  if (loi) return <p className="loi">{loi}</p>;
  return (
    <section className="khoi cot">
      <div className="hang-nut"><p className="mo" style={{ margin: 0 }}>Mỗi nhân viên nên có tài khoản riêng để biết ai đã làm gì.</p><button className="nut chinh day" onClick={() => dat({ ten: '', ten_dang_nhap: '', vai_tro: 'thu_ngan', chi_nhanh: cn?.[0] ? [cn[0].id] : [], hoat_dong: true })}><Plus size={16} />Thêm người dùng</button></div>
      <div className="cuon"><table><thead><tr><th>Tên</th><th>Tên đăng nhập</th><th>Vai trò</th><th>Chi nhánh</th><th>Trạng thái</th><th /></tr></thead>
        <tbody>{data?.map((n) => <tr key={n.id}><td><b>{n.ten}</b></td><td>{n.ten_dang_nhap}</td><td>{n.ten_vai_tro}</td><td>{n.vai_tro === 'chu' ? 'Tất cả' : cn?.filter((c) => n.chi_nhanh.includes(c.id)).map((c) => c.ten).join(', ')}</td><td>{the(n.hoat_dong ? ['Đang làm', 'xanh'] : ['Đã khóa', 'do'])}</td><td className="so"><button className="nut" onClick={() => dat(n)}><Pencil size={16} />Sửa</button></td></tr>)}</tbody></table></div>
      {sua1 && vt && cn && <FormNguoi cu={sua1} vt={vt} cn={cn} dong={() => dat(null)} xong={() => (dat(null), lai())} />}
    </section>
  );
}
function FormNguoi({ cu, vt, cn, dong, xong }: { cu: Dong; vt: Dong[]; cn: Dong[]; dong: () => void; xong: () => void }) {
  const [b, dat] = useState({ ten: cu.ten, ten_dang_nhap: cu.ten_dang_nhap, vai_tro: cu.vai_tro, chi_nhanh: cu.chi_nhanh as string[], hoat_dong: cu.hoat_dong, mat_khau: '' });
  const l = useLenh();
  return (
    <Hop ten={cu.id ? `Sửa ${cu.ten}` : 'Thêm người dùng'} dong={dong} duoi={<button className="nut chinh" disabled={l.dang || !b.ten.trim() || !b.ten_dang_nhap.trim() || (!cu.id && !b.mat_khau)} onClick={() => l.chay(async () => (await goi(cu.id ? 'PUT' : 'POST', `/api/nguoi-dung${cu.id ? `/${cu.id}` : ''}`, { ...b, mat_khau: b.mat_khau || null }), bao('Đã lưu người dùng'), xong()))}>Lưu</button>}>
      <div className="luoi2">
        <O ten="Tên nhân viên" bat><input value={b.ten} onChange={(e) => dat({ ...b, ten: e.target.value })} /></O><O ten="Tên đăng nhập" bat><input value={b.ten_dang_nhap} autoComplete="off" onChange={(e) => dat({ ...b, ten_dang_nhap: e.target.value })} /></O>
        <O ten={cu.id ? 'Mật khẩu mới, để trống nếu giữ nguyên' : 'Mật khẩu, từ 8 ký tự'} bat={!cu.id}><input type="password" autoComplete="new-password" value={b.mat_khau} onChange={(e) => dat({ ...b, mat_khau: e.target.value })} /></O>
        <O ten="Vai trò"><select value={b.vai_tro} onChange={(e) => dat({ ...b, vai_tro: e.target.value })}>{vt.map((v) => <option key={v.ma} value={v.ma}>{v.ten}</option>)}</select></O>
      </div>
      {b.vai_tro !== 'chu' && <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="cot"><legend style={{ padding: 0, marginBottom: 6 }}>Làm ở chi nhánh</legend>{cn.map((c) => <Tich key={c.id} ten={c.ten} co={b.chi_nhanh.includes(c.id)} doi={(v) => dat({ ...b, chi_nhanh: v ? [...b.chi_nhanh, c.id] : b.chi_nhanh.filter((x) => x !== c.id) })} />)}</fieldset>}
      {cu.id && <Tich ten="Được đăng nhập" co={b.hoat_dong} doi={(v) => dat({ ...b, hoat_dong: v })} />}
    </Hop>
  );
}

function VaiTro() {
  const { toi } = useContext(ToiCtx);
  const { data, loi, lai } = useTai<Dong[]>('/api/vai-tro');
  const [doi, datDoi] = useState<Record<string, string[]>>({});
  const l = useLenh();
  if (loi) return <p className="loi">{loi}</p>;
  const q = (v: Dong) => doi[v.ma] ?? v.quyen;
  const khoa = toi.vai_tro !== 'chu';
  let nhom = '';
  return (
    <section className="khoi cot">
      <p className="mo" style={{ margin: 0 }}>{khoa ? 'Chỉ chủ cửa hàng sửa được phần này.' : 'Đánh dấu việc mỗi vai trò được làm, rồi bấm Lưu quyền.'}</p>
      <div className="cuon"><table><thead><tr><th>Việc được làm</th>{data?.map((v) => <th key={v.ma} style={{ textAlign: 'center' }}>{v.ten}</th>)}</tr></thead>
        <tbody>{Object.entries(QUYEN).flatMap(([k, [n, ten]]) => {
          const dau = n !== nhom;
          nhom = n;
          return [dau && <tr key={n} className="tong"><td colSpan={9}>{n}</td></tr>, <tr key={k}><td>{ten}</td>{data?.map((v) => <td key={v.ma} style={{ textAlign: 'center' }}><input type="checkbox" aria-label={`${v.ten}: ${ten}`} disabled={khoa || v.ma === 'chu'} checked={v.ma === 'chu' || q(v).includes(k)} onChange={(e) => datDoi({ ...doi, [v.ma]: e.target.checked ? [...q(v), k] : q(v).filter((x: string) => x !== k) })} /></td>)}</tr>];
        })}</tbody></table></div>
      {!khoa && <div><button className="nut chinh" disabled={l.dang || !Object.keys(doi).length} onClick={() => l.chay(async () => { for (const [ma, quyen] of Object.entries(doi)) await sua(`/api/vai-tro/${ma}`, { quyen }); datDoi({}); lai(); bao('Đã lưu quyền'); })}>Lưu quyền</button></div>}
    </section>
  );
}

function ChiNhanh() {
  const { lai: napToi } = useContext(ToiCtx);
  const { data, loi, lai } = useTai<Dong[]>('/api/chi-nhanh');
  const [b, dat] = useState<Dong | null>(null);
  const l = useLenh();
  if (loi) return <p className="loi">{loi}</p>;
  return (
    <section className="khoi cot">
      <div className="hang-nut"><p className="mo" style={{ margin: 0 }}>Mỗi chi nhánh có kho, quỹ và công nợ riêng.</p><button className="nut chinh day" onClick={() => dat({ ten: '', dia_chi: '', sdt: '', hoat_dong: true })}><Plus size={16} />Thêm chi nhánh</button></div>
      <div className="cuon"><table><thead><tr><th>Tên chi nhánh</th><th>Địa chỉ</th><th>Số điện thoại</th><th>Trạng thái</th><th /></tr></thead><tbody>{data?.map((c) => <tr key={c.id}><td><b>{c.ten}</b></td><td>{c.dia_chi}</td><td>{c.sdt}</td><td>{the(c.hoat_dong ? ['Đang hoạt động', 'xanh'] : ['Đã ngừng', 'do'])}</td><td className="so"><button className="nut" onClick={() => dat(c)}><Pencil size={16} />Sửa</button></td></tr>)}</tbody></table></div>
      {b && <Hop ten={b.id ? `Sửa ${b.ten}` : 'Thêm chi nhánh'} dong={() => dat(null)} duoi={<button className="nut chinh" disabled={l.dang || !b.ten.trim()} onClick={() => l.chay(async () => { await goi(b.id ? 'PUT' : 'POST', `/api/chi-nhanh${b.id ? `/${b.id}` : ''}`, b); dat(null); lai(); await napToi(); bao('Đã lưu chi nhánh'); })}>Lưu</button>}>
        {([['ten', 'Tên chi nhánh'], ['dia_chi', 'Địa chỉ'], ['sdt', 'Số điện thoại']] as const).map(([k, t]) => <O key={k} ten={t} bat={k === 'ten'}><input value={b[k]} onChange={(e) => dat({ ...b, [k]: e.target.value })} /></O>)}
        {b.id && <Tich ten="Đang hoạt động" co={b.hoat_dong} doi={(v) => dat({ ...b, hoat_dong: v })} />}</Hop>}
    </section>
  );
}

function NhatKy() {
  const [ky, datKy] = useState<[string, string]>(KY.bay_ngay![1]);
  const [q, datQ] = useState('');
  const [nguoi, datNguoi] = useState('');
  const ds = useTai<Dong[]>('/api/nguoi-dung/ten').data;
  return (
    <div className="co-loc">
      <aside className="khoi loc"><OTim gt={q} doi={datQ} goiY="Tìm trong nội dung" /><ChonKy ky={ky} doi={datKy} /><O ten="Người làm"><select value={nguoi} onChange={(e) => datNguoi(e.target.value)}><option value="">Tất cả</option>{ds?.map((n) => <option key={n.id} value={n.id}>{n.ten}</option>)}</select></O></aside>
      <Bang khoa="stt" url="/api/nhat-ky" loc={{ tu: ky[0], den: ky[1], q: useCho(q), nguoi }} file="lich-su-thao-tac" rong="Không có thao tác nào khớp" cot={[{ ten: 'Thời gian', ve: (r) => gio(r.thoi_gian) }, { ten: 'Người làm', ve: (r) => r.nguoi }, { ten: 'Nội dung', ve: (r) => r.mo_ta }, { ten: 'Phiếu', ve: (r) => (r.chung_tu_id ? <NoiPhieu id={r.chung_tu_id} ma="Xem phiếu" /> : ''), csv: () => '' }]} />
    </div>
  );
}

export function DoiMatKhau({ dong }: { dong: () => void }) {
  const [cu, datCu] = useState('');
  const [moi, datMoi] = useState('');
  const [lai, datLai] = useState('');
  const l = useLenh();
  const o = (ten: string, v: string, d: (s: string) => void, ac: string) => <O ten={ten}><input type="password" autoComplete={ac} value={v} onChange={(e) => d(e.target.value)} /></O>;
  return <Hop ten="Đổi mật khẩu" dong={dong} duoi={<button className="nut chinh" disabled={l.dang || !cu || moi.length < 8 || moi !== lai} onClick={() => l.chay(async () => (await gui('/api/doi-mat-khau', { cu, moi }), bao('Đã đổi mật khẩu'), dong()))}>Đổi mật khẩu</button>}>{o('Mật khẩu đang dùng', cu, datCu, 'current-password')}{o('Mật khẩu mới, từ 8 ký tự', moi, datMoi, 'new-password')}{o('Gõ lại mật khẩu mới', lai, datLai, 'new-password')}{lai && moi !== lai && <p className="loi">Hai lần gõ chưa giống nhau</p>}</Hop>;
}
