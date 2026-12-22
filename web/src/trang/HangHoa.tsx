import { Copy, FileUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { gio, goi, gui, lay, soLe, sua, useTai, vnd, type Dong } from '../api.ts';
import { Bang, bao, baoLoi, Hop, O, OSo, OTim, Tab, useCho, useCo, useLenh, XacNhan, type Cot } from '../ui.tsx';
import { NhapFile } from './NhapFile.tsx';
import { NoiPhieu } from './Phieu.tsx';

interface DvPhu { id?: string | null; ten: string; quy_doi: number; gia_ban: number; ma_vach: string }
const TRONG = { ma: '', ten: '', loai: 'hang', nhom_id: '', thuong_hieu: '', vi_tri: '', mo_ta: '', ton_min: 0, ton_max: 0, don_vi: 'cái', gia_ban: 0, ma_vach: '', don_vi_phu: [] as DvPhu[], ton_dau: 0, gia_von_dau: 0 };

export function FormHang({ id, chep, tenSan = '', dong, xong }: { id?: string; chep?: boolean; tenSan?: string; dong: () => void; xong: (id: string) => void }) {
  const [b, dat] = useState({ ...TRONG, ten: tenSan });
  const [san, datSan] = useState(!id);
  const nhom = useTai<Dong[]>('/api/nhom-hang');
  const [nhomMoi, datNhomMoi] = useState<string | null>(null);
  const l = useLenh();
  const moi = !id || chep;
  useEffect(() => {
    if (!id) return;
    lay(`/api/hang-hoa/${id}`).then((h) => {
      dat({ ma: chep ? '' : h.ma, ten: h.ten, loai: h.loai, nhom_id: h.nhom_id ?? '', thuong_hieu: h.thuong_hieu, vi_tri: h.vi_tri, mo_ta: h.mo_ta, ton_min: Number(h.ton_min), ton_max: Number(h.ton_max), don_vi: h.don_vi, gia_ban: h.gia_ban, ma_vach: chep ? '' : h.ma_vach ?? '',
        don_vi_phu: h.don_vi_phu.map((d: Dong) => ({ id: chep ? null : d.id, ten: d.ten, quy_doi: Number(d.quy_doi), gia_ban: d.gia_ban, ma_vach: chep ? '' : d.ma_vach ?? '' })), ton_dau: 0, gia_von_dau: 0 });
      datSan(true);
    }, (e) => (baoLoi(e), dong()));
  }, [id]);
  const chu = (k: 'ten' | 'ma' | 'ma_vach' | 'don_vi' | 'thuong_hieu' | 'vi_tri', ten: string, goiY = '') => <O ten={ten} bat={k === 'ten' || k === 'don_vi'}><input value={b[k]} placeholder={goiY} onChange={(e) => dat({ ...b, [k]: e.target.value })} /></O>;
  const so = (k: 'gia_ban' | 'ton_min' | 'ton_max' | 'ton_dau' | 'gia_von_dau', ten: string, le = 0) => <O ten={ten}><OSo gt={b[k]} le={le} toiDa={le ? 1e6 : 1e11} doi={(n) => dat((x) => ({ ...x, [k]: n }))} /></O>;
  const suaDv = (i: number, o: Partial<DvPhu>) => dat((x) => ({ ...x, don_vi_phu: x.don_vi_phu.map((d, j) => (j === i ? { ...d, ...o } : d)) }));
  const luu = (tiep: boolean) => l.chay(async () => {
    const gt = { ...b, nhom_id: b.nhom_id || null };
    const r = moi ? await gui('/api/hang-hoa', gt) : await sua(`/api/hang-hoa/${id}`, gt);
    bao(moi ? `Đã thêm ${b.ten}` : 'Đã lưu');
    xong(r.id);
    if (tiep) dat({ ...TRONG, nhom_id: b.nhom_id, don_vi: b.don_vi });
    else dong();
  });
  const du = b.ten.trim() && b.don_vi.trim() && b.don_vi_phu.every((d) => d.ten.trim() && d.quy_doi > 1);
  return (
    <Hop rong ten={moi ? 'Thêm hàng hóa' : 'Sửa hàng hóa'} dong={dong} duoi={<>{moi && <button className="nut" disabled={l.dang || !du} onClick={() => luu(true)}>Lưu và thêm tiếp</button>}<button className="nut chinh" disabled={l.dang || !du || !san} onClick={() => luu(false)}>Lưu</button></>}>
      <div className="luoi2">
        {chu('ten', 'Tên hàng')}
        <O ten="Nhóm hàng">{nhomMoi === null
          ? <select value={b.nhom_id} onChange={(e) => (e.target.value === '+' ? datNhomMoi('') : dat({ ...b, nhom_id: e.target.value }))}><option value="">Chưa có nhóm</option>{nhom.data?.map((n) => <option key={n.id} value={n.id}>{n.ten}</option>)}<option value="+">+ Tạo nhóm mới</option></select>
          : <span className="hang-nut" style={{ flexWrap: 'nowrap' }}><input autoFocus value={nhomMoi} placeholder="Tên nhóm mới" onChange={(e) => datNhomMoi(e.target.value)} /><button className="nut" type="button" disabled={l.dang || !nhomMoi.trim()} onClick={() => l.chay(async () => { const n = await gui('/api/nhom-hang', { ten: nhomMoi }); nhom.lai(); dat((x) => ({ ...x, nhom_id: n.id })); datNhomMoi(null); })}>Tạo</button></span>}</O>
        <O ten="Loại"><select value={b.loai} onChange={(e) => dat({ ...b, loai: e.target.value })}><option value="hang">Hàng hóa, có tồn kho</option><option value="dich_vu">Dịch vụ, không có tồn</option></select></O>
        {chu('ma', 'Mã hàng', 'Để trống thì tự sinh')}{chu('ma_vach', 'Mã vạch', 'Đặt con trỏ ở đây rồi quét')}{chu('don_vi', 'Đơn vị cơ bản', 'cái, kg, chai')}
        {so('gia_ban', 'Giá bán')}{moi && b.loai === 'hang' && <>{so('ton_dau', 'Tồn kho ban đầu', 3)}{so('gia_von_dau', 'Giá vốn ban đầu')}</>}
        {b.loai === 'hang' && <>{so('ton_min', 'Báo khi tồn dưới', 3)}{so('ton_max', 'Báo khi tồn trên', 3)}</>}{chu('thuong_hieu', 'Thương hiệu')}{chu('vi_tri', 'Vị trí để hàng')}
      </div>
      <O ten="Mô tả"><textarea value={b.mo_ta} onChange={(e) => dat({ ...b, mo_ta: e.target.value })} /></O>
      <div>
        <h2>Đơn vị quy đổi</h2><p className="mo">Ví dụ 1 bao = 50 kg. Bán theo bao, tồn kho tự trừ theo {b.don_vi || 'đơn vị cơ bản'}.</p>
        {b.don_vi_phu.map((d, i) => (
          <div key={i} className="luoi2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', marginBottom: 8, alignItems: 'end' }}>
            <O ten="Tên đơn vị"><input value={d.ten} onChange={(e) => suaDv(i, { ten: e.target.value })} /></O><O ten={`Bằng mấy ${b.don_vi}`}><OSo gt={d.quy_doi} le={3} toiDa={100000} doi={(n) => suaDv(i, { quy_doi: n })} /></O>
            <O ten="Giá bán"><OSo gt={d.gia_ban} doi={(n) => suaDv(i, { gia_ban: n })} /></O><O ten="Mã vạch"><input value={d.ma_vach} onChange={(e) => suaDv(i, { ma_vach: e.target.value })} /></O>
            <button type="button" className="nut trong" aria-label={`Bỏ đơn vị ${d.ten}`} onClick={() => dat({ ...b, don_vi_phu: b.don_vi_phu.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
          </div>
        ))}
        <button type="button" className="nut" onClick={() => dat({ ...b, don_vi_phu: [...b.don_vi_phu, { ten: '', quy_doi: 0, gia_ban: 0, ma_vach: '' }] })}><Plus size={16} />Thêm đơn vị</button>
      </div>
    </Hop>
  );
}

const LOAI_KHO: Record<string, string> = { dau_ky: 'Tồn đầu', ban: 'Bán hàng', tra_hang: 'Khách trả', nhap: 'Nhập hàng', tra_nhap: 'Trả hàng nhập', kiem_kho: 'Kiểm kho', chuyen_di: 'Chuyển đi', chuyen_den: 'Chuyển đến', xuat_huy: 'Xuất hủy', huy: 'Hủy phiếu' };

function ChiTiet({ r, lai, mo }: { r: Dong; lai: () => void; mo: (h: { id: string; chep?: boolean }) => void }) {
  const co = useCo();
  const [tab, datTab] = useState('tt');
  const [xoa, datXoa] = useState(false);
  const { data: h, loi } = useTai<Dong>(`/api/hang-hoa/${r.id}`);
  const l = useLenh();
  const von = co('gia_von.xem');
  return (
    <>
      <Tab ds={[['tt', 'Thông tin'], ['kho', 'Thẻ kho'], ['cn', 'Tồn theo chi nhánh']]} dang={tab} doi={datTab} />
      {loi && <p className="loi">{loi}</p>}
      {tab === 'tt' && h && <><div className="luoi2">{[['Nhóm', h.nhom], ['Mã vạch', h.ma_vach], ['Thương hiệu', h.thuong_hieu], ['Vị trí', h.vi_tri], ['Báo khi tồn dưới', soLe(h.ton_min)], ['Báo khi tồn trên', Number(h.ton_max) ? soLe(h.ton_max) : ''], ['Mô tả', h.mo_ta]].map(([t, v]) => <div key={t}><span className="mo nho">{t}</span><br />{v || 'Chưa có'}</div>)}</div>
        {!!h.don_vi_phu.length && <table style={{ marginTop: 12 }}><thead><tr><th>Đơn vị quy đổi</th><th className="so">Quy đổi</th><th className="so">Giá bán</th><th>Mã vạch</th></tr></thead><tbody>{h.don_vi_phu.map((d: Dong) => <tr key={d.id}><td>{d.ten}</td><td className="so">{soLe(d.quy_doi)} {h.don_vi}</td><td className="so">{vnd(d.gia_ban)}</td><td>{d.ma_vach}</td></tr>)}</tbody></table>}</>}
      {tab === 'kho' && <Bang khoa="stt" url={`/api/hang-hoa/${r.id}/the-kho`} loc={{}} file={`the-kho-${r.ma}`} rong="Chưa có giao dịch nào" cot={[
        { ten: 'Chứng từ', ve: (d) => (d.chung_tu_id ? <NoiPhieu id={d.chung_tu_id} ma={d.ma_chung_tu} /> : d.ma_chung_tu), csv: (d) => d.ma_chung_tu }, { ten: 'Thời gian', ve: (d) => gio(d.thoi_gian) }, { ten: 'Loại', ve: (d) => LOAI_KHO[d.loai] }, { ten: 'Đối tác', ve: (d) => d.doi_tac },
        { ten: 'Giá giao dịch', so: true, ve: (d) => vnd(d.gia_gd), csv: (d) => d.gia_gd }, ...(von ? [{ ten: 'Giá vốn', so: true, ve: (d: Dong) => vnd(d.gia_von), csv: (d: Dong) => Number(d.gia_von) }] : []),
        { ten: 'Số lượng', so: true, ve: (d) => <b className={Number(d.so_luong) < 0 ? 'am' : 'duong'}>{Number(d.so_luong) > 0 && '+'}{soLe(d.so_luong)}</b>, csv: (d) => Number(d.so_luong) }, { ten: 'Tồn cuối', so: true, ve: (d) => soLe(d.ton_cuoi), csv: (d) => Number(d.ton_cuoi) }]} />}
      {tab === 'cn' && h && <table><thead><tr><th>Chi nhánh</th><th className="so">Tồn kho</th>{von && <th className="so">Giá vốn</th>}</tr></thead><tbody><tr className="tong"><td>Tổng</td><td className="so">{soLe(h.theo_chi_nhanh.reduce((a: number, c: Dong) => a + Number(c.ton), 0))}</td>{von && <td />}</tr>{h.theo_chi_nhanh.map((c: Dong) => <tr key={c.ten}><td>{c.ten}</td><td className="so">{soLe(c.ton)}</td>{von && <td className="so">{vnd(c.gia_von)}</td>}</tr>)}</tbody></table>}
      {co('hang.sua') && <div className="hang-nut" style={{ marginTop: 12 }}>
        <button className="nut chinh" onClick={() => mo({ id: r.id })}>Sửa</button><button className="nut" onClick={() => mo({ id: r.id, chep: true })}><Copy size={16} />Sao chép</button><Link className="nut" to={`/in-tem?hang=${encodeURIComponent(r.ma)}`}>In tem</Link>
        <button className="nut" disabled={l.dang} onClick={() => l.chay(async () => (await gui(`/api/hang-hoa/${r.id}/trang-thai`, { hoat_dong: !r.hoat_dong }), bao(r.hoat_dong ? 'Đã ngừng bán' : 'Đã bán lại'), lai()))}>{r.hoat_dong ? 'Ngừng bán' : 'Bán lại'}</button><button className="nut nguy" onClick={() => datXoa(true)}>Xóa</button></div>}
      {xoa && <XacNhan cau={`Xóa hàng ${r.ten}? Chỉ xóa được hàng chưa có giao dịch.`} nut="Xóa" dong={() => datXoa(false)} lam={async () => (await goi('DELETE', `/api/hang-hoa/${r.id}`), bao('Đã xóa'), lai())} />}
    </>
  );
}

export default function HangHoa() {
  const co = useCo();
  const [q, datQ] = useState('');
  const [file, datFile] = useState(false);
  const [ts] = useSearchParams();
  const [loc, datLoc] = useState({ nhom: '', ton: ts.get('ton') ?? '', loai: '', trang_thai: 'dang_ban' });
  const [hop, datHop] = useState<null | { id?: string; chep?: boolean }>(null);
  const [lan, datLan] = useState(0);
  const { data: nhom } = useTai<Dong[]>('/api/nhom-hang');
  const chon = (k: keyof typeof loc, ten: string, ds: [string, string][]) => <O ten={ten}><select value={loc[k]} onChange={(e) => datLoc({ ...loc, [k]: e.target.value })}>{ds.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></O>;
  const von = co('gia_von.xem');
  const cot: Cot[] = [
    { ten: 'Mã hàng', sap: 'ma', ve: (r) => r.ma }, { ten: 'Tên hàng', sap: 'ten', ve: (r) => <>{r.ten} {!r.hoat_dong && <span className="the do">Ngừng bán</span>}</>, csv: (r) => r.ten }, { ten: 'Đơn vị', ve: (r) => r.don_vi }, { ten: 'Nhóm', ve: (r) => r.nhom },
    { ten: 'Giá bán', so: true, sap: 'gia_ban', ve: (r) => vnd(r.gia_ban), csv: (r) => r.gia_ban }, ...(von ? [{ ten: 'Giá vốn', so: true, ve: (r: Dong) => vnd(r.gia_von), csv: (r: Dong) => Number(r.gia_von) }] : []),
    { ten: 'Tồn kho', so: true, sap: 'ton', ve: (r) => (r.loai === 'dich_vu' ? 'Dịch vụ' : <span className={Number(r.ton) < Number(r.ton_min) || Number(r.ton) < 0 ? 'am dam' : ''}>{soLe(r.ton)}</span>), csv: (r) => Number(r.ton), tong: (t) => soLe(t.ton) },
    ...(von ? [{ ten: 'Giá trị tồn', so: true, ve: (r: Dong) => vnd(r.gia_tri), csv: (r: Dong) => Number(r.gia_tri), tong: (t: Dong) => vnd(t.gia_tri) }] : []), { ten: 'Ngày tạo', sap: 'tao_luc', ve: (r) => gio(r.tao_luc) },
  ];
  return (
    <main className="trang">
      <div className="tua"><h1>Hàng hóa</h1><OTim gt={q} doi={datQ} goiY="Tìm theo tên, mã, mã vạch" />{co('hang.sua') && <span className="day hang-nut"><button className="nut" onClick={() => datFile(true)}><FileUp size={16} />Nhập từ Excel</button><button className="nut chinh" onClick={() => datHop({})}><Plus size={16} />Thêm hàng</button></span>}</div>
      <div className="co-loc">
        <aside className="khoi loc">
          {chon('nhom', 'Nhóm hàng', [['', 'Tất cả'], ...(nhom ?? []).map((n) => [n.id, `${n.ten} (${n.so_hang})`] as [string, string])])}
          {chon('ton', 'Tồn kho', [['', 'Tất cả'], ['con', 'Còn hàng'], ['het', 'Hết hàng'], ['duoi_min', 'Dưới mức báo'], ['vuot_max', 'Trên mức báo']])}
          {chon('loai', 'Loại', [['', 'Tất cả'], ['hang', 'Hàng hóa'], ['dich_vu', 'Dịch vụ']])}{chon('trang_thai', 'Trạng thái', [['dang_ban', 'Đang bán'], ['ngung', 'Ngừng bán'], ['tat_ca', 'Tất cả']])}
        </aside>
        <Bang url="/api/hang-hoa" loc={{ ...loc, q: useCho(q) }} cot={cot} lamMoi={lan} file="hang-hoa" rong="Không có hàng nào khớp" chiTiet={(r, lai) => <ChiTiet key={lan} r={r} lai={lai} mo={datHop} />} />
      </div>
      {file && <NhapFile dong={() => datFile(false)} xong={() => (datFile(false), datLan((n) => n + 1))} />}
      {hop && <FormHang {...hop} dong={() => datHop(null)} xong={() => datLan((n) => n + 1)} />}
    </main>
  );
}

export function BangGia() {
  const { data: ds, lai } = useTai<Dong[]>('/api/bang-gia');
  const [id, datId] = useState('');
  const [q, datQ] = useState('');
  const [ten, datTen] = useState<string | null>(null);
  const [lan, datLan] = useState(0);
  const l = useLenh();
  const co = useCo();
  const dang = id || ds?.[0]?.id;
  const cho = useCho(q);
  return (
    <main className="trang">
      <div className="tua"><h1>Bảng giá</h1>
        {!!ds?.length && <select aria-label="Bảng giá" style={{ width: 'auto' }} value={dang} onChange={(e) => datId(e.target.value)}>{ds.map((b) => <option key={b.id} value={b.id}>{b.ten}</option>)}</select>}
        <OTim gt={q} doi={datQ} goiY="Tìm hàng" /><button className="nut chinh day" onClick={() => datTen('')}><Plus size={16} />Thêm bảng giá</button></div>
      {ds && !ds.length && <div className="khoi trong-rong">Chưa có bảng giá nào. Thêm bảng giá, ví dụ Giá sỉ, rồi nhập giá cho từng hàng.</div>}
      {dang && <><p className="mo">Để trống thì hàng đó bán theo giá chung. Gõ giá rồi bấm Enter để lưu.</p>
        <Bang key={dang} khoa="don_vi_id" url={`/api/bang-gia/${dang}/gia`} loc={{ q: cho }} lamMoi={lan} file="bang-gia" cot={[
          { ten: 'Mã hàng', ve: (r) => r.ma }, { ten: 'Tên hàng', ve: (r) => r.ten }, { ten: 'Đơn vị', ve: (r) => r.don_vi }, ...(co('gia_von.xem') ? [{ ten: 'Giá vốn', so: true, ve: (r: Dong) => vnd(r.gia_von), csv: (r: Dong) => Number(r.gia_von) }] : []), { ten: 'Giá chung', so: true, ve: (r) => vnd(r.gia_chung), csv: (r) => r.gia_chung },
          { ten: 'Giá bảng này', so: true, csv: (r) => r.gia, ve: (r) => <OGia key={`${r.gia}`} r={r} luu={(gia) => l.chay(async () => (await sua(`/api/bang-gia/${dang}/gia`, { don_vi_id: r.don_vi_id, gia }), bao(`Đã lưu giá ${r.ten}`), datLan((n) => n + 1)))} /> }]} /></>}
      {ten !== null && <Hop ten="Thêm bảng giá" dong={() => datTen(null)} duoi={<button className="nut chinh" disabled={l.dang || !ten.trim()} onClick={() => l.chay(async () => { const b = await gui('/api/bang-gia', { ten }); datTen(null); datId(b.id); lai(); })}>Lưu</button>}><O ten="Tên bảng giá"><input value={ten} onChange={(e) => datTen(e.target.value)} placeholder="Giá sỉ" /></O></Hop>}
    </main>
  );
}
function OGia({ r, luu }: { r: Dong; luu: (g: number | null) => void }) {
  const [g, dat] = useState<number | null>(r.gia);
  return <OSo gt={g} aria-label={`Giá ${r.ten} ${r.don_vi}`} style={{ width: 130 }} doi={dat} xong={() => g !== r.gia && luu(g || null)} onBlur={() => g !== r.gia && luu(g || null)} />;
}
