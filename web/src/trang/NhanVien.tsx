import { ChevronLeft, ChevronRight, FileUp, Plus, Printer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { bo, goi, ngayVN, gui, PHUONG_THUC, soLe, sua, useTai, vnd, type Dong } from '../api.ts';
import { docExcel, taiExcel } from '../excel.ts';
import { an, inPhieu } from '../in.ts';
import { bao, baoLoi, GoiY, Hop, MucCon, O, OSo, OTim, the, Tich, useCo, useLenh, useToi, XacNhan, type HangTim } from '../ui.tsx';

const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const cong = (d: string, n: number) => new Date(Date.parse(d) + n * 86400_000).toISOString().slice(0, 10);
const vn = (d: string) => d.split('-').reverse().join('/');
const LOAI_LUONG: Record<string, [string, string]> = {
  cong: ['Theo ngày công', 'một công'],
  gio: ['Theo giờ làm', 'một giờ'],
  ca: ['Theo ca', 'một ca'],
  thang: ['Cố định theo tháng', 'một tháng'],
};

export function NhanVien() {
  const tab = useParams().tab!;
  const co = useCo();
  const luong = co('luong.xem');
  const [thang, datThang] = useState(ngayVN().slice(0, 7));
  const oThang = (
    <input type="month" aria-label="Tháng" style={{ width: 'auto' }} value={thang} onChange={(e) => e.target.value && datThang(e.target.value)} />
  );
  return (
    <main className="trang">
      <h1>Nhân viên</h1>
      <MucCon
        goc="/nhan-vien"
        dang={tab}
        ds={[
          ['Nhân viên', [['ho-so', 'Hồ sơ nhân viên']]],
          [
            'Thời gian làm việc',
            [
              ['lich', 'Lịch làm và chấm theo ca'],
              ['cham-cong', 'Bảng công tháng'],
              ['ca', 'Ca làm việc'],
            ],
          ],
          ...(luong
            ? [
                [
                  'Lương',
                  [
                    ['hoa-hong', 'Bảng hoa hồng'],
                    ['luong', 'Bảng lương'],
                  ],
                ] as [string, [string, string][]],
              ]
            : []),
        ]}
      >
        {tab === 'ho-so' ? (
          <HoSo />
        ) : tab === 'lich' ? (
          <Lich />
        ) : tab === 'ca' ? (
          <Ca />
        ) : tab === 'cham-cong' ? (
          <ChamCong key={thang} thang={thang} oThang={oThang} />
        ) : tab === 'hoa-hong' && luong ? (
          <HoaHong />
        ) : tab === 'luong' && luong ? (
          <Luong thang={thang} oThang={oThang} />
        ) : (
          <p className="loi">Không có trang này.</p>
        )}
      </MucCon>
    </main>
  );
}

// ---------------------------------------------------------------- hồ sơ
const COT_FILE: [string, string][] = [
  ['ma', 'Mã nhân viên'],
  ['ten', 'Tên nhân viên'],
  ['sdt', 'Điện thoại'],
  ['phong_ban', 'Phòng ban'],
  ['chuc_danh', 'Chức danh'],
  ['email', 'Email'],
];
function HoSo() {
  const co = useCo();
  const toi = useToi();
  const { data, loi, lai } = useTai<Dong[]>('/api/nhan-vien');
  const [q, datQ] = useState('');
  const [tt, datTt] = useState('lam');
  const [b, dat] = useState<Dong | null>(null);
  const [muc, datMuc] = useState<Dong | null>(null);
  const [xoa, datXoa] = useState<Dong | null>(null);
  const l = useLenh();
  const suaDuoc = co('cham_cong.sua');
  const luong = co('luong.xem');
  const ds = data?.filter(
    (n) =>
      (tt === 'tat_ca' || n.hoat_dong === (tt === 'lam')) &&
      (!q || `${n.ma} ${n.ten} ${n.sdt} ${n.phong_ban} ${n.chuc_danh}`.toLowerCase().includes(q.toLowerCase())),
  );
  const doc = (f?: File) =>
    f &&
    l.chay(async () => {
      const o = await docExcel(f);
      const gon = (s: unknown) =>
        String(s ?? '')
          .normalize('NFC')
          .trim()
          .toLowerCase();
      const dau = (o[0] ?? []).map(gon);
      const vt = COT_FILE.map(([k, t]) => [k, dau.indexOf(gon(t))] as const);
      if (vt[1]![1] < 0) throw new Error('Dòng đầu của file phải có cột "Tên nhân viên". Hãy tải file mẫu về rồi điền vào');
      const dong = o
        .slice(1)
        .map((r) => Object.fromEntries(vt.map(([k, i]) => [k, i < 0 ? '' : String(r[i] ?? '').trim()])))
        .filter((r) => Object.values(r).some(Boolean));
      const r = await gui('/api/nhan-vien/nhap-file', { dong });
      bao(`Đã thêm ${r.them} nhân viên`);
      lai();
    });
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        <OTim gt={q} doi={datQ} goiY="Tìm theo tên, mã, điện thoại" />
        <select aria-label="Trạng thái" style={{ width: 'auto' }} value={tt} onChange={(e) => datTt(e.target.value)}>
          <option value="lam">Đang làm</option>
          <option value="nghi">Đã nghỉ</option>
          <option value="tat_ca">Tất cả</option>
        </select>
        {suaDuoc && (
          <span className="hang-nut day">
            <button
              className="nut"
              onClick={() =>
                l.chay(() =>
                  taiExcel(
                    'mau-nhan-vien',
                    COT_FILE.map(([, t]) => t),
                    [['', 'Nguyễn Văn Ví Dụ', '0900000000', 'Bán hàng', 'Nhân viên', '']],
                  ),
                )
              }
            >
              File mẫu
            </button>
            <label className="nut" style={{ position: 'relative' }}>
              <FileUp size={16} />
              Nhập từ Excel
              <input
                type="file"
                accept=".xlsx"
                aria-label="Nhập nhân viên từ Excel"
                style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
                onChange={(e) => (doc(e.target.files?.[0]), (e.target.value = ''))}
              />
            </label>
            <button
              className="nut chinh"
              onClick={() =>
                dat({
                  ma: '',
                  ten: '',
                  sdt: '',
                  email: '',
                  phong_ban: '',
                  chuc_danh: '',
                  ghi_chu: '',
                  ngay_vao: ngayVN(),
                  chi_nhanh_id: toi.chi_nhanh[0]!.id,
                  chi_nhanh: [],
                  nguoi_dung_id: null,
                  hoat_dong: true,
                })
              }
            >
              <Plus size={16} />
              Thêm nhân viên
            </button>
          </span>
        )}
      </div>
      {loi && <p className="loi">{loi}</p>}
      <div className="cuon">
        <table>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên</th>
              <th>Điện thoại</th>
              <th>Phòng ban, chức danh</th>
              <th>Đăng nhập</th>
              {luong && <th className="so">Lương chính</th>}
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {ds?.map((n) => (
              <tr key={n.id}>
                <td>{n.ma}</td>
                <td>
                  <b>{n.ten}</b>
                  {n.ngay_vao && <div className="mo nho">Vào làm {vn(n.ngay_vao)}</div>}
                </td>
                <td>{n.sdt}</td>
                <td>{[n.phong_ban, n.chuc_danh].filter(Boolean).join(', ')}</td>
                <td>{n.ten_dang_nhap ?? <span className="mo">Không có</span>}</td>
                {luong && (
                  <td className="so">
                    {n.muc_luong ? (
                      <>
                        {vnd(n.muc_luong)}
                        <div className="mo nho">{LOAI_LUONG[n.loai_luong]![1]}</div>
                      </>
                    ) : (
                      <span className="mo">Chưa đặt</span>
                    )}
                  </td>
                )}
                <td>{the(n.hoat_dong ? ['Đang làm', 'xanh'] : ['Đã nghỉ', 'do'])}</td>
                <td>
                  <span className="hang-nut" style={{ flexWrap: 'nowrap' }}>
                    {suaDuoc && (
                      <button className="nut" onClick={() => dat(n)}>
                        Sửa
                      </button>
                    )}
                    {luong && (
                      <button className="nut" onClick={() => datMuc(n)}>
                        Mức lương
                      </button>
                    )}
                    {suaDuoc && (
                      <button className="nut nguy" onClick={() => datXoa(n)}>
                        Xóa
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {ds?.length === 0 && <div className="trong-rong">Không có nhân viên nào khớp</div>}
      </div>
      {b && <FormHoSo cu={b} dong={() => dat(null)} xong={() => (dat(null), lai())} />}
      {muc && <FormMuc n={muc} dong={() => datMuc(null)} xong={() => (datMuc(null), lai())} />}
      {xoa && (
        <XacNhan
          cau={`Xóa hồ sơ ${xoa.ten}? Người đã có chấm công hoặc lương thì không xóa được, hãy chuyển sang đã nghỉ.`}
          nut="Xóa hồ sơ"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/nhan-vien/${xoa.id}`), bao('Đã xóa hồ sơ'), lai())}
        />
      )}
    </section>
  );
}

function FormHoSo({ cu, dong, xong }: { cu: Dong; dong: () => void; xong: () => void }) {
  const toi = useToi();
  const nd = useTai<Dong[]>('/api/nguoi-dung/ten').data;
  const [b, dat] = useState<Dong>({ ...cu, chi_nhanh: cu.chi_nhanh.length ? cu.chi_nhanh : [cu.chi_nhanh_id] });
  const l = useLenh();
  const chu = (k: string, ten: string, bat = false) => (
    <O ten={ten} bat={bat}>
      <input value={b[k] ?? ''} placeholder={k === 'ma' ? 'Để trống thì tự sinh' : ''} onChange={(e) => dat({ ...b, [k]: e.target.value })} />
    </O>
  );
  return (
    <Hop
      rong
      ten={cu.id ? `Sửa ${cu.ten}` : 'Thêm nhân viên'}
      dong={dong}
      duoi={
        <button
          className="nut chinh"
          disabled={l.dang || !b.ten.trim()}
          onClick={() =>
            l.chay(async () => {
              const { ma, ten, sdt, email, phong_ban, chuc_danh, ghi_chu, ngay_vao, chi_nhanh_id, chi_nhanh, nguoi_dung_id, hoat_dong } = b;
              await goi(cu.id ? 'PUT' : 'POST', `/api/nhan-vien${cu.id ? `/${cu.id}` : ''}`, {
                ma,
                ten,
                sdt,
                email,
                phong_ban,
                chuc_danh,
                ghi_chu,
                ngay_vao: ngay_vao || null,
                chi_nhanh_id,
                chi_nhanh,
                nguoi_dung_id: nguoi_dung_id || null,
                hoat_dong,
              });
              bao('Đã lưu hồ sơ');
              xong();
            })
          }
        >
          Lưu
        </button>
      }
    >
      <div className="luoi2">
        {chu('ten', 'Tên nhân viên', true)}
        {chu('ma', 'Mã nhân viên')}
        {chu('sdt', 'Điện thoại')}
        {chu('email', 'Email')}
        {chu('phong_ban', 'Phòng ban')}
        {chu('chuc_danh', 'Chức danh')}
        <O ten="Ngày vào làm">
          <input type="date" value={b.ngay_vao ?? ''} onChange={(e) => dat({ ...b, ngay_vao: e.target.value })} />
        </O>
        <O ten="Tài khoản đăng nhập, để tính hoa hồng bán hàng">
          <select value={b.nguoi_dung_id ?? ''} onChange={(e) => dat({ ...b, nguoi_dung_id: e.target.value })}>
            <option value="">Không có</option>
            {b.nguoi_dung_id && !nd?.some((n) => n.id === b.nguoi_dung_id) && (
              <option value={b.nguoi_dung_id}>{b.ten_dang_nhap ?? 'Tài khoản đang gắn'}</option>
            )}
            {nd?.map((n) => (
              <option key={n.id} value={n.id}>
                {n.ten}
              </option>
            ))}
          </select>
        </O>
        <O ten="Chi nhánh trả lương">
          <select
            value={b.chi_nhanh_id}
            onChange={(e) => dat({ ...b, chi_nhanh_id: e.target.value, chi_nhanh: [...new Set([...b.chi_nhanh, e.target.value])] })}
          >
            {toi.chi_nhanh.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ten}
              </option>
            ))}
          </select>
        </O>
      </div>
      {toi.chi_nhanh.length > 1 && (
        <fieldset className="o-nhom">
          <legend>Làm việc ở chi nhánh</legend>
          {toi.chi_nhanh.map((c) => (
            <Tich
              key={c.id}
              ten={c.ten}
              khoa={c.id === b.chi_nhanh_id}
              co={b.chi_nhanh.includes(c.id)}
              doi={(v) => dat({ ...b, chi_nhanh: v ? [...b.chi_nhanh, c.id] : b.chi_nhanh.filter((x: string) => x !== c.id) })}
            />
          ))}
        </fieldset>
      )}
      <O ten="Ghi chú">
        <textarea value={b.ghi_chu} onChange={(e) => dat({ ...b, ghi_chu: e.target.value })} />
      </O>
      {cu.id && <Tich ten="Đang làm việc" co={b.hoat_dong} doi={(v) => dat({ ...b, hoat_dong: v })} />}
    </Hop>
  );
}

type Khoan = { ten: string; kieu: string; so: number };
function DsKhoan({ ten, ds, doi, kieu, mau }: { ten: string; ds: Khoan[]; doi: (d: Khoan[]) => void; kieu: [string, string][]; mau: string }) {
  const s = (i: number, o: Partial<Khoan>) => doi(ds.map((d, j) => (j === i ? { ...d, ...o } : d)));
  return (
    <fieldset className="o-nhom">
      <legend>{ten}</legend>
      <div className="cot" style={{ gap: 8 }}>
        {ds.map((d, i) => (
          <div key={i} className="hang-nut">
            <input
              style={{ flex: '2 1 130px', width: 'auto' }}
              aria-label={`Tên khoản ${ten.toLowerCase()}`}
              placeholder={mau}
              value={d.ten}
              onChange={(e) => s(i, { ten: e.target.value })}
            />
            <select
              style={{ flex: '1 1 140px', width: 'auto' }}
              aria-label={`Cách tính ${d.ten}`}
              value={d.kieu}
              onChange={(e) => s(i, { kieu: e.target.value })}
            >
              {kieu.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
            <OSo style={{ flex: '1 1 100px', width: 'auto' }} aria-label={`Số tiền ${d.ten}`} gt={d.so} toiDa={1e10} doi={(so) => s(i, { so })} />
            <button className="nut nguy" aria-label={`Bỏ khoản ${d.ten}`} onClick={() => doi(ds.filter((_, j) => j !== i))}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <div>
          <button className="nut" onClick={() => doi([...ds, { ten: '', kieu: kieu[0]![0], so: 0 }])}>
            <Plus size={16} />
            Thêm khoản
          </button>
        </div>
      </div>
    </fieldset>
  );
}
function FormMuc({ n, dong, xong }: { n: Dong; dong: () => void; xong: () => void }) {
  const bang = useTai<Dong[]>('/api/hoa-hong').data;
  const [b, dat] = useState({
    loai_luong: n.loai_luong as string,
    muc_luong: n.muc_luong as number,
    he_so_them: Number(n.he_so_them),
    hoa_hong: Number(n.pt_hoa_hong ?? n.hoa_hong),
    bang_hoa_hong_id: (n.bang_hoa_hong_id ?? '') as string,
    phu_cap: (n.muc_phu_cap ?? n.phu_cap) as Khoan[],
    giam_tru: (n.muc_giam_tru ?? n.giam_tru) as Khoan[],
    thuong_muc: (n.muc_thuong ?? n.thuong_muc) as { tu: number; thuong: number }[],
  });
  const l = useLenh();
  const du = [...b.phu_cap, ...b.giam_tru].every((k) => k.ten.trim()) && b.thuong_muc.every((t) => t.tu > 0);
  return (
    <Hop
      rong
      ten={`Mức lương: ${n.ten}`}
      dong={dong}
      duoi={
        <button
          className="nut chinh"
          disabled={l.dang || !du}
          onClick={() =>
            l.chay(
              async () => (
                await sua(`/api/nhan-vien/${n.id}/muc`, { ...b, bang_hoa_hong_id: b.bang_hoa_hong_id || null }), bao('Đã lưu mức lương'), xong()
              ),
            )
          }
        >
          Lưu mức lương
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Cách tính lương chính">
          <select value={b.loai_luong} onChange={(e) => dat({ ...b, loai_luong: e.target.value })}>
            {Object.entries(LOAI_LUONG).map(([k, [t]]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
        <O ten={`Tiền lương ${LOAI_LUONG[b.loai_luong]![1]}`}>
          <OSo gt={b.muc_luong} toiDa={1e10} doi={(v) => dat({ ...b, muc_luong: v })} />
        </O>
        <O ten="Lương giờ làm thêm (% lương giờ thường)">
          <OSo gt={b.he_so_them} toiDa={500} doi={(v) => dat({ ...b, he_so_them: v })} />
        </O>
        <O ten="Hoa hồng bán hàng">
          <select value={b.bang_hoa_hong_id} onChange={(e) => dat({ ...b, bang_hoa_hong_id: e.target.value })}>
            <option value="">Một mức phần trăm cho mọi hàng</option>
            {bang?.map((h) => (
              <option key={h.id} value={h.id}>
                Theo bảng: {h.ten}
              </option>
            ))}
          </select>
        </O>
        {!b.bang_hoa_hong_id && (
          <O ten="Hoa hồng (% doanh thu)">
            <OSo gt={b.hoa_hong} le={2} toiDa={100} doi={(v) => dat({ ...b, hoa_hong: v })} />
          </O>
        )}
      </div>
      <DsKhoan
        ten="Phụ cấp"
        mau="Ăn trưa"
        ds={b.phu_cap}
        doi={(phu_cap) => dat({ ...b, phu_cap })}
        kieu={[
          ['thang', 'Mỗi tháng'],
          ['cong', 'Mỗi ngày công'],
        ]}
      />
      <DsKhoan
        ten="Giảm trừ"
        mau="Đi muộn"
        ds={b.giam_tru}
        doi={(giam_tru) => dat({ ...b, giam_tru })}
        kieu={[
          ['lan_muon', 'Mỗi lần đi muộn, về sớm'],
          ['phut_muon', 'Mỗi phút muộn, sớm'],
          ['thang', 'Mỗi tháng'],
        ]}
      />
      <fieldset className="o-nhom">
        <legend>Thưởng theo doanh thu bán trong tháng</legend>
        <div className="cot" style={{ gap: 8 }}>
          {b.thuong_muc.map((t, i) => {
            const s = (o: Partial<typeof t>) => dat({ ...b, thuong_muc: b.thuong_muc.map((x, j) => (j === i ? { ...x, ...o } : x)) });
            return (
              <div key={i} className="hang-nut">
                Bán từ
                <OSo style={{ width: 130 }} aria-label="Doanh thu từ" gt={t.tu} toiDa={1e12} doi={(tu) => s({ tu })} />
                thưởng
                <OSo style={{ width: 120 }} aria-label="Tiền thưởng" gt={t.thuong} toiDa={1e10} doi={(thuong) => s({ thuong })} />
                <button
                  className="nut nguy"
                  aria-label="Bỏ mức thưởng"
                  onClick={() => dat({ ...b, thuong_muc: b.thuong_muc.filter((_, j) => j !== i) })}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })}
          <div>
            <button className="nut" onClick={() => dat({ ...b, thuong_muc: [...b.thuong_muc, { tu: 0, thuong: 0 }] })}>
              <Plus size={16} />
              Thêm mức thưởng
            </button>
          </div>
          {b.thuong_muc.length > 1 && (
            <p className="mo" style={{ margin: 0 }}>
              Chỉ nhận một mức cao nhất đạt được, không cộng dồn.
            </p>
          )}
        </div>
      </fieldset>
    </Hop>
  );
}

// ---------------------------------------------------------------- ca làm
function Ca() {
  const co = useCo()('cham_cong.sua');
  const { data, loi, lai } = useTai<Dong[]>('/api/ca-truc');
  const [b, dat] = useState<Dong | null>(null);
  const [xoa, datXoa] = useState<Dong | null>(null);
  const l = useLenh();
  const g = (s: string) => s.slice(0, 5);
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        <p className="mo" style={{ margin: 0, flex: '1 1 260px' }}>
          Ca là khung giờ làm để xếp lịch, tính đi muộn, về sớm và làm thêm. Giờ kết thúc nhỏ hơn giờ bắt đầu là ca qua đêm.
        </p>
        {co && (
          <button
            className="nut chinh day"
            onClick={() => dat({ ten: '', bat_dau: '07:00', ket_thuc: '17:00', cong: 1, moi_chi_nhanh: true, hoat_dong: true })}
          >
            <Plus size={16} />
            Thêm ca
          </button>
        )}
      </div>
      {loi && <p className="loi">{loi}</p>}
      <div className="cuon">
        <table>
          <thead>
            <tr>
              <th>Tên ca</th>
              <th>Giờ làm</th>
              <th className="so">Số công</th>
              <th>Áp dụng</th>
              <th>Trạng thái</th>
              {co && <th>Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {data?.map((c) => (
              <tr key={c.id}>
                <td>
                  <b>{c.ten}</b>
                </td>
                <td>
                  {g(c.bat_dau)} đến {g(c.ket_thuc)}
                  {c.ket_thuc < c.bat_dau && ' hôm sau'}
                </td>
                <td className="so">{soLe(c.cong)}</td>
                <td>{c.chi_nhanh_id ? 'Chi nhánh này' : 'Mọi chi nhánh'}</td>
                <td>{the(c.hoat_dong ? ['Đang dùng', 'xanh'] : ['Đã ngừng', 'do'])}</td>
                {co && (
                  <td>
                    <span className="hang-nut" style={{ flexWrap: 'nowrap' }}>
                      <button
                        className="nut"
                        onClick={() =>
                          dat({ ...c, bat_dau: g(c.bat_dau), ket_thuc: g(c.ket_thuc), cong: Number(c.cong), moi_chi_nhanh: !c.chi_nhanh_id })
                        }
                      >
                        Sửa
                      </button>
                      <button className="nut nguy" onClick={() => datXoa(c)}>
                        Xóa
                      </button>
                    </span>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <div className="trong-rong">Chưa có ca nào. Thêm ca rồi mới xếp được lịch làm.</div>}
      </div>
      {b && (
        <Hop
          ten={b.id ? `Sửa ca ${b.ten}` : 'Thêm ca'}
          dong={() => dat(null)}
          duoi={
            <button
              className="nut chinh"
              disabled={l.dang || !b.ten.trim() || !b.cong}
              onClick={() =>
                l.chay(
                  async () => (
                    await goi(b.id ? 'PUT' : 'POST', `/api/ca-truc${b.id ? `/${b.id}` : ''}`, {
                      ten: b.ten,
                      bat_dau: b.bat_dau,
                      ket_thuc: b.ket_thuc,
                      cong: b.cong,
                      moi_chi_nhanh: b.moi_chi_nhanh,
                      hoat_dong: b.hoat_dong,
                    }),
                    dat(null),
                    lai(),
                    bao('Đã lưu ca')
                  ),
                )
              }
            >
              Lưu
            </button>
          }
        >
          <O ten="Tên ca" bat>
            <input value={b.ten} placeholder="Ca sáng" onChange={(e) => dat({ ...b, ten: e.target.value })} />
          </O>
          <div className="luoi2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <O ten="Bắt đầu">
              <input type="time" value={b.bat_dau} onChange={(e) => dat({ ...b, bat_dau: e.target.value })} />
            </O>
            <O ten="Kết thúc">
              <input type="time" value={b.ket_thuc} onChange={(e) => dat({ ...b, ket_thuc: e.target.value })} />
            </O>
          </div>
          <O ten="Tính mấy công">
            <OSo gt={b.cong} le={2} toiDa={3} doi={(cong) => dat({ ...b, cong })} />
          </O>
          <Tich ten="Dùng cho mọi chi nhánh" co={b.moi_chi_nhanh} doi={(v) => dat({ ...b, moi_chi_nhanh: v })} />
          {b.id && <Tich ten="Đang dùng" co={b.hoat_dong} doi={(v) => dat({ ...b, hoat_dong: v })} />}
        </Hop>
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa ca ${xoa.ten}? Ca đã xếp lịch thì không xóa được, hãy chọn ngừng dùng.`}
          nut="Xóa ca"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/ca-truc/${xoa.id}`), bao('Đã xóa ca'), lai())}
        />
      )}
    </section>
  );
}

// ---------------------------------------------------------------- lịch tuần
type Buoi = { n: Dong; ngay: string; ca: Dong | null; cham?: Dong };
const chuCham = (k: Dong | undefined, ngay: string): [string, string] =>
  !k
    ? ngay <= ngayVN()
      ? ['Chưa chấm', '']
      : ['Đã xếp', '']
    : k.loai === 'phep'
      ? ['Nghỉ có lương', 'vang']
      : k.loai === 'nghi'
        ? ['Nghỉ', 'do']
        : k.phut_muon || k.phut_som
          ? [[k.phut_muon && `Muộn ${k.phut_muon}p`, k.phut_som && `Sớm ${k.phut_som}p`].filter(Boolean).join(', '), 'vang']
          : [k.phut_them ? `Thêm ${k.phut_them}p` : 'Đủ công', 'xanh'];
function Lich() {
  const co = useCo()('cham_cong.sua');
  const homNay = ngayVN();
  const [dau, datDau] = useState(() => cong(homNay, -((new Date(homNay).getUTCDay() + 6) % 7)));
  const cuoi = cong(dau, 6);
  const { data, loi, lai } = useTai<{ nguoi: Dong[]; lich: Dong[]; cham: Dong[] }>(`/api/lich-lam?tu=${dau}&den=${cuoi}`);
  const ca = useTai<Dong[]>('/api/ca-truc').data;
  const [xep, datXep] = useState<{ nguoi: string[]; ngay: string[] } | null>(null);
  const [buoi, datBuoi] = useState<Buoi | null>(null);
  const l = useLenh();
  const ngay = Array.from({ length: 7 }, (_, i) => cong(dau, i));
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        <button className="nut" aria-label="Tuần trước" onClick={() => datDau(cong(dau, -7))}>
          <ChevronLeft size={16} />
        </button>
        <b>
          {vn(dau)} đến {vn(cuoi)}
        </b>
        <button className="nut" aria-label="Tuần sau" onClick={() => datDau(cong(dau, 7))}>
          <ChevronRight size={16} />
        </button>
        {co && (
          <span className="hang-nut day">
            <button
              className="nut"
              disabled={l.dang || dau > homNay}
              onClick={() =>
                l.chay(async () => {
                  const r = await gui('/api/nhan-vien/cham-hang-loat', { tu: dau, den: cuoi });
                  bao(r.cham ? `Đã chấm đủ công ${r.cham} buổi` : 'Không còn buổi nào chưa chấm');
                  lai();
                })
              }
            >
              Chấm đủ công cả tuần
            </button>
            <button
              className="nut chinh"
              disabled={!ca?.length}
              onClick={() => datXep({ nguoi: [], ngay: [homNay >= dau && homNay <= cuoi ? homNay : dau] })}
            >
              <Plus size={16} />
              Xếp lịch
            </button>
          </span>
        )}
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Bấm vào một buổi để chấm công: giờ vào, giờ ra, nghỉ có lương hay nghỉ không lương.
        {ca?.length === 0 && ' Chưa có ca nào, hãy vào mục Ca làm việc để thêm.'}
      </p>
      {loi && <p className="loi">{loi}</p>}
      <div className="cuon">
        <table className="lich">
          <thead>
            <tr>
              <th>Nhân viên</th>
              {ngay.map((d) => (
                <th key={d} className={d === homNay ? 'hom-nay' : ''}>
                  {THU[new Date(d).getUTCDay()]} {Number(d.slice(8))}/{Number(d.slice(5, 7))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.nguoi.map((n) => (
              <tr key={n.id}>
                <td>
                  <b>{n.ten}</b>
                  <div className="mo nho">{n.chuc_danh}</div>
                </td>
                {ngay.map((d) => {
                  const id = [
                    ...new Set(
                      [...data.lich, ...data.cham].filter((x) => x.nhan_vien_id === n.id && x.ngay === d).map((x) => x.ca_id as string | null),
                    ),
                  ];
                  return (
                    <td key={d}>
                      {id.map((i) => {
                        const c = ca?.find((x) => x.id === i) ?? null;
                        const k = data.cham.find((x) => x.nhan_vien_id === n.id && x.ngay === d && x.ca_id === i);
                        const [chu, mau] = chuCham(k, d);
                        return (
                          <button key={i ?? 'ngay'} className={`buoi ${mau}`} disabled={!co} onClick={() => datBuoi({ n, ngay: d, ca: c, cham: k })}>
                            <b>{c?.ten ?? (i ? 'Ca khác' : 'Cả ngày')}</b>
                            <span>{chu}</span>
                          </button>
                        );
                      })}
                      {co && !!ca?.length && (
                        <button
                          className="buoi them"
                          aria-label={`Xếp ca cho ${n.ten} ngày ${vn(d)}`}
                          onClick={() => datXep({ nguoi: [n.id], ngay: [d] })}
                        >
                          <Plus size={14} />
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {data?.nguoi.length === 0 && <div className="trong-rong">Chi nhánh này chưa có nhân viên</div>}
      </div>
      {xep && data && ca && (
        <XepLich
          san={xep}
          nguoi={data.nguoi}
          ca={ca.filter((c) => c.hoat_dong)}
          tuan={ngay}
          dong={() => datXep(null)}
          xong={() => (datXep(null), lai())}
        />
      )}
      {buoi && <ChamBuoi b={buoi} dong={() => datBuoi(null)} xong={() => (datBuoi(null), lai())} />}
    </section>
  );
}
function XepLich({
  san,
  nguoi,
  ca,
  tuan,
  dong,
  xong,
}: {
  san: { nguoi: string[]; ngay: string[] };
  nguoi: Dong[];
  ca: Dong[];
  tuan: string[];
  dong: () => void;
  xong: () => void;
}) {
  const [ng, datNg] = useState(san.nguoi);
  const [ngay, datNgay] = useState(san.ngay);
  const [caId, datCa] = useState(ca[0]?.id ?? '');
  const [lap, datLap] = useState('');
  const l = useLenh();
  const doi = (ds: string[], k: string, v: boolean) => (v ? [...ds, k] : ds.filter((x) => x !== k));
  return (
    <Hop
      ten="Xếp lịch làm"
      dong={dong}
      duoi={
        <button
          className="nut chinh"
          disabled={l.dang || !ng.length || !ngay.length || !caId}
          onClick={() =>
            l.chay(async () => {
              const r = await gui('/api/lich-lam', { nhan_vien: ng, ca_id: caId, ngay, lap_den: lap || null });
              bao(r.them ? `Đã xếp ${r.them} buổi` : 'Các buổi này đã có trong lịch');
              xong();
            })
          }
        >
          Xếp lịch
        </button>
      }
    >
      <O ten="Ca">
        <select value={caId} onChange={(e) => datCa(e.target.value)}>
          {ca.map((c) => (
            <option key={c.id} value={c.id}>
              {c.ten} ({c.bat_dau.slice(0, 5)} đến {c.ket_thuc.slice(0, 5)})
            </option>
          ))}
        </select>
      </O>
      <fieldset className="o-nhom">
        <legend>Nhân viên</legend>
        <div className="hang-nut" style={{ marginBottom: 6 }}>
          <button className="nut" onClick={() => datNg(ng.length === nguoi.length ? [] : nguoi.map((n) => n.id))}>
            {ng.length === nguoi.length ? 'Bỏ chọn hết' : 'Chọn hết'}
          </button>
        </div>
        {nguoi.map((n) => (
          <Tich key={n.id} ten={n.ten} co={ng.includes(n.id)} doi={(v) => datNg(doi(ng, n.id, v))} />
        ))}
      </fieldset>
      <fieldset className="o-nhom">
        <legend>Ngày trong tuần này</legend>
        <div className="hang-nut">
          {tuan.map((d) => (
            <Tich key={d} ten={`${THU[new Date(d).getUTCDay()]} ${Number(d.slice(8))}`} co={ngay.includes(d)} doi={(v) => datNgay(doi(ngay, d, v))} />
          ))}
        </div>
      </fieldset>
      <O ten="Lặp lại hằng tuần đến hết ngày, để trống nếu chỉ xếp tuần này">
        <input type="date" min={tuan[6]} value={lap} onChange={(e) => datLap(e.target.value)} />
      </O>
    </Hop>
  );
}
function ChamBuoi({ b, dong, xong }: { b: Buoi; dong: () => void; xong: () => void }) {
  const [loai, datLoai] = useState(b.cham?.loai ?? 'lam');
  const [vao, datVao] = useState<string>(b.cham?.vao?.slice(0, 5) ?? b.ca?.bat_dau.slice(0, 5) ?? '');
  const [ra, datRa] = useState<string>(b.cham?.ra?.slice(0, 5) ?? b.ca?.ket_thuc.slice(0, 5) ?? '');
  const [gc, datGc] = useState(b.cham?.ghi_chu ?? '');
  const l = useLenh();
  const goc = { nhan_vien_id: b.n.id, ngay: b.ngay, ca_id: b.ca?.id ?? null };
  const boLich = (ca_sau: boolean) =>
    l.chay(async () => {
      const r = await gui('/api/lich-lam/xoa', { ...goc, ca_sau });
      bao(`Đã bỏ ${r.bo} buổi khỏi lịch`);
      xong();
    });
  const tuongLai = b.ngay > ngayVN();
  return (
    <Hop
      ten={`${b.n.ten}, ${THU[new Date(b.ngay).getUTCDay()]} ${vn(b.ngay)}`}
      dong={dong}
      duoi={
        !tuongLai && (
          <button
            className="nut chinh"
            disabled={l.dang}
            onClick={() =>
              l.chay(
                async () => (
                  await sua('/api/nhan-vien/cham-cong', {
                    ...goc,
                    loai,
                    vao: loai === 'lam' ? vao || null : null,
                    ra: loai === 'lam' ? ra || null : null,
                    ghi_chu: gc,
                  }),
                  bao('Đã chấm công'),
                  xong()
                ),
              )
            }
          >
            Lưu chấm công
          </button>
        )
      }
    >
      {b.ca && (
        <p style={{ margin: 0 }}>
          Ca <b>{b.ca.ten}</b>, {b.ca.bat_dau.slice(0, 5)} đến {b.ca.ket_thuc.slice(0, 5)}
        </p>
      )}
      {tuongLai ? (
        <p className="mo">Chưa đến ngày này nên chưa chấm công được.</p>
      ) : (
        <>
          <O ten="Tình trạng">
            <select value={loai} onChange={(e) => datLoai(e.target.value)}>
              <option value="lam">Đi làm</option>
              <option value="phep">Nghỉ có lương</option>
              <option value="nghi">Nghỉ không lương</option>
            </select>
          </O>
          {loai === 'lam' && (
            <div className="luoi2" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <O ten="Giờ vào">
                <input type="time" value={vao} onChange={(e) => datVao(e.target.value)} />
              </O>
              <O ten="Giờ ra">
                <input type="time" value={ra} onChange={(e) => datRa(e.target.value)} />
              </O>
            </div>
          )}
          <O ten="Ghi chú">
            <input value={gc} onChange={(e) => datGc(e.target.value)} />
          </O>
        </>
      )}
      <div className="hang-nut">
        {b.cham && (
          <button
            className="nut"
            disabled={l.dang}
            onClick={() => l.chay(async () => (await sua('/api/nhan-vien/cham-cong', { ...goc, xoa: true }), bao('Đã xóa chấm công'), xong()))}
          >
            Xóa chấm công
          </button>
        )}
        {b.ca && !b.cham && (
          <>
            <button className="nut" disabled={l.dang} onClick={() => boLich(false)}>
              Bỏ buổi này
            </button>
            <button className="nut" disabled={l.dang} onClick={() => boLich(true)}>
              Bỏ buổi này và các tuần sau
            </button>
          </>
        )}
      </div>
    </Hop>
  );
}

// ---------------------------------------------------------------- bảng công tháng
const MUC = [0, 1, 0.5]; // bấm ô để đổi lần lượt: nghỉ, đủ công, nửa công
function ChamCong({ thang, oThang }: { thang: string; oThang: React.ReactNode }) {
  const co = useCo()('cham_cong.sua');
  const { data, loi } = useTai<{ nguoi: Dong[]; cong: Dong[] }>(`/api/nhan-vien/cham-cong?thang=${thang}`);
  const [sua1, datSua] = useState<Record<string, number>>({});
  const l = useLenh();
  const [y, m] = thang.split('-').map(Number) as [number, number];
  const ngay = Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${thang}-${String(i + 1).padStart(2, '0')}`);
  const goc = new Map(data?.cong.map((c) => [`${c.nhan_vien_id}|${c.ngay}`, c]));
  const soCong = (k: string) => sua1[k] ?? goc.get(k)?.cong ?? 0;
  const tong = (n: Dong, f: 'cong' | 'phut_muon' | 'phut_them') =>
    ngay.reduce((a, d) => a + (f === 'cong' ? soCong(`${n.id}|${d}`) : (goc.get(`${n.id}|${d}`)?.[f] ?? 0)), 0);
  const bam = async (n: string, d: string) => {
    const k = `${n}|${d}`;
    const cu = soCong(k);
    const moi = MUC[(MUC.indexOf(cu) + 1) % MUC.length]!;
    datSua((x) => ({ ...x, [k]: moi }));
    await sua('/api/nhan-vien/cham-cong', { nhan_vien_id: n, ngay: d, cong: moi }).catch((e) => (datSua((x) => ({ ...x, [k]: cu })), baoLoi(e)));
  };
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        {oThang}
        <button
          className="nut day"
          disabled={l.dang || !data?.nguoi.length}
          onClick={() =>
            l.chay(() =>
              taiExcel(
                `cham-cong-${thang}`,
                ['Nhân viên', 'Tổng công', 'Phút muộn, sớm', 'Phút làm thêm', ...ngay.map((d) => String(Number(d.slice(8))))],
                data!.nguoi.map((n) => [
                  n.ten,
                  tong(n, 'cong'),
                  tong(n, 'phut_muon'),
                  tong(n, 'phut_them'),
                  ...ngay.map((d) => soCong(`${n.id}|${d}`) || null),
                ]),
              ),
            )
          }
        >
          Xuất file
        </button>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Bấm vào ô để đổi: trống là nghỉ, 1 là đủ công, 0,5 là nửa công. Bấm xong là lưu ngay. Ô viền đậm là ngày đã chấm theo ca, sửa ở mục Lịch làm.
      </p>
      {loi && <p className="loi">{loi}</p>}
      <div className="cuon">
        <table className="cham">
          <thead>
            <tr>
              <th>Nhân viên</th>
              <th className="so">Công</th>
              <th className="so">Muộn, sớm</th>
              <th className="so">Làm thêm</th>
              {ngay.map((d) => (
                <th key={d} className={[0, 6].includes(new Date(d).getUTCDay()) ? 'cuoi-tuan' : ''}>
                  {Number(d.slice(8))}
                  <br />
                  <span className="mo nho">{THU[new Date(d).getUTCDay()]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.nguoi.map((n) => (
              <tr key={n.id}>
                <td>
                  <b>{n.ten}</b>
                </td>
                <td className="so">
                  <b>{soLe(tong(n, 'cong'))}</b>
                </td>
                <td className="so">{tong(n, 'phut_muon') ? `${tong(n, 'phut_muon')}p` : ''}</td>
                <td className="so">{tong(n, 'phut_them') ? `${tong(n, 'phut_them')}p` : ''}</td>
                {ngay.map((d) => {
                  const k = `${n.id}|${d}`;
                  const c = soCong(k);
                  const ca = !!goc.get(k)?.theo_ca;
                  return (
                    <td key={d}>
                      <button
                        className={`${c >= 1 ? 'du' : c ? 'nua' : ''} ${ca ? 'theo-ca' : ''}`}
                        disabled={!co || ca || d > ngayVN()}
                        aria-label={`${n.ten}, ngày ${Number(d.slice(8))}, ${goc.get(k)?.phep ? 'nghỉ có lương' : c ? `${soLe(c)} công` : 'nghỉ'}`}
                        onClick={() => void bam(n.id, d)}
                      >
                        {goc.get(k)?.phep ? 'P' : c ? soLe(c) : ''}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {data?.nguoi.length === 0 && <div className="trong-rong">Chi nhánh này chưa có nhân viên</div>}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- bảng hoa hồng
type DongHH = { nhom_id: string | null; hang_hoa_id: string | null; kieu: 'phan_tram' | 'tien'; muc: number; ten: string };
function HoaHong() {
  const { data, loi, lai } = useTai<Dong[]>('/api/hoa-hong');
  const [b, dat] = useState<Dong | null>(null);
  const [xoa, datXoa] = useState<Dong | null>(null);
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        <p className="mo" style={{ margin: 0, flex: '1 1 260px' }}>
          Mức hoa hồng khác nhau theo nhóm hàng hoặc từng mặt hàng. Gắn bảng cho người bán ở nút Mức lương trong hồ sơ.
        </p>
        <button className="nut chinh day" onClick={() => dat({ ten: '', muc_chung: 0, dong: [] })}>
          <Plus size={16} />
          Thêm bảng hoa hồng
        </button>
      </div>
      {loi && <p className="loi">{loi}</p>}
      <div className="cuon">
        <table>
          <thead>
            <tr>
              <th>Tên bảng</th>
              <th className="so">Mức chung</th>
              <th className="so">Mức riêng</th>
              <th className="so">Người áp dụng</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((h) => (
              <tr key={h.id}>
                <td>
                  <b>{h.ten}</b>
                </td>
                <td className="so">{soLe(h.muc_chung)}%</td>
                <td className="so">{h.dong.length}</td>
                <td className="so">{h.so_nguoi}</td>
                <td>
                  <span className="hang-nut" style={{ flexWrap: 'nowrap' }}>
                    <button className="nut" onClick={() => dat(h)}>
                      Sửa
                    </button>
                    <button className="nut nguy" onClick={() => datXoa(h)}>
                      Xóa
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <div className="trong-rong">Chưa có bảng hoa hồng nào</div>}
      </div>
      {b && <FormHoaHong cu={b} dong={() => dat(null)} xong={() => (dat(null), lai())} />}
      {xoa && (
        <XacNhan
          cau={`Xóa bảng hoa hồng ${xoa.ten}?`}
          nut="Xóa bảng"
          dong={() => datXoa(null)}
          lam={async () => (await bo(`/api/hoa-hong/${xoa.id}`), bao('Đã xóa bảng hoa hồng'), lai())}
        />
      )}
    </section>
  );
}
function FormHoaHong({ cu, dong, xong }: { cu: Dong; dong: () => void; xong: () => void }) {
  const nhom = useTai<Dong[]>('/api/nhom-hang').data;
  const [ten, datTen] = useState<string>(cu.ten);
  const [chung, datChung] = useState(Number(cu.muc_chung));
  const [ds, datDs] = useState<DongHH[]>(() => cu.dong.map((d: Dong) => ({ ...d, muc: Number(d.muc) }) as DongHH));
  const l = useLenh();
  const them = (d: DongHH) =>
    ds.some((x) => (x.nhom_id ?? x.hang_hoa_id) === (d.nhom_id ?? d.hang_hoa_id)) ? bao(`${d.ten} đã có trong bảng`) : datDs([...ds, d]);
  const s = (i: number, o: Partial<DongHH>) => datDs(ds.map((d, j) => (j === i ? { ...d, ...o } : d)));
  return (
    <Hop
      rong
      ten={cu.id ? `Sửa ${cu.ten}` : 'Thêm bảng hoa hồng'}
      dong={dong}
      duoi={
        <button
          className="nut chinh"
          disabled={l.dang || !ten.trim()}
          onClick={() =>
            l.chay(
              async () => (
                await goi(cu.id ? 'PUT' : 'POST', `/api/hoa-hong${cu.id ? `/${cu.id}` : ''}`, {
                  ten,
                  muc_chung: chung,
                  dong: ds.map(({ ten: _t, ...d }) => d),
                }),
                bao('Đã lưu bảng hoa hồng'),
                xong()
              ),
            )
          }
        >
          Lưu
        </button>
      }
    >
      <div className="luoi2">
        <O ten="Tên bảng" bat>
          <input value={ten} onChange={(e) => datTen(e.target.value)} />
        </O>
        <O ten="Mức chung cho hàng không có mức riêng (% doanh thu)">
          <OSo gt={chung} le={2} toiDa={100} doi={datChung} />
        </O>
      </div>
      <div className="luoi2" style={{ alignItems: 'end' }}>
        <O ten="Thêm mức cho nhóm hàng">
          <select
            value=""
            onChange={(e) => {
              const n = nhom?.find((x) => x.id === e.target.value);
              if (n) them({ nhom_id: n.id, hang_hoa_id: null, kieu: 'phan_tram', muc: chung, ten: n.ten });
            }}
          >
            <option value="">Chọn nhóm</option>
            {nhom?.map((n) => (
              <option key={n.id} value={n.id}>
                {n.ten}
              </option>
            ))}
          </select>
        </O>
        <GoiY<HangTim>
          goiY="Thêm mức cho một mặt hàng"
          url={(q) => `/api/hang-hoa/tim?q=${encodeURIComponent(q)}`}
          ve={(h) => `${h.ma} ${h.ten}`}
          chon={(h) => them({ nhom_id: null, hang_hoa_id: h.hang_hoa_id, kieu: 'phan_tram', muc: chung, ten: h.ten })}
        />
      </div>
      <div className="cuon">
        <table>
          <thead>
            <tr>
              <th>Áp dụng cho</th>
              <th>Cách tính</th>
              <th>Mức</th>
              <th>Bỏ</th>
            </tr>
          </thead>
          <tbody>
            {ds.map((d, i) => (
              <tr key={d.nhom_id ?? d.hang_hoa_id}>
                <td>
                  {d.nhom_id ? 'Nhóm ' : ''}
                  <b>{d.ten}</b>
                </td>
                <td>
                  <select
                    aria-label={`Cách tính cho ${d.ten}`}
                    value={d.kieu}
                    onChange={(e) => s(i, { kieu: e.target.value as DongHH['kieu'], muc: 0 })}
                  >
                    <option value="phan_tram">% doanh thu</option>
                    <option value="tien">Đồng mỗi đơn vị bán</option>
                  </select>
                </td>
                <td>
                  <OSo
                    aria-label={`Mức cho ${d.ten}`}
                    gt={d.muc}
                    le={d.kieu === 'tien' ? 0 : 2}
                    toiDa={d.kieu === 'tien' ? 1e9 : 100}
                    doi={(muc) => s(i, { muc })}
                    style={{ minWidth: 90 }}
                  />
                </td>
                <td>
                  <button className="nut nguy" aria-label={`Bỏ ${d.ten}`} onClick={() => datDs(ds.filter((_, j) => j !== i))}>
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!ds.length && <div className="trong-rong">Chưa có mức riêng, mọi hàng tính theo mức chung</div>}
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Hàng có mức riêng thì tính theo mức riêng, không có thì theo nhóm, không có nữa thì theo mức chung.
      </p>
    </Hop>
  );
}

// ---------------------------------------------------------------- bảng lương
const TT: Record<string, [string, string]> = {
  tam_tinh: ['Tạm tính', ''],
  da_chot: ['Đã chốt, chưa trả', 'vang'],
  tra_mot_phan: ['Đã trả một phần', 'vang'],
  da_tra: ['Đã trả đủ', 'xanh'],
};
const COT: [string, string][] = [
  ['cong', 'Công'],
  ['luong_chinh', 'Lương chính'],
  ['lam_them', 'Làm thêm'],
  ['hoa_hong', 'Hoa hồng'],
  ['phu_cap', 'Phụ cấp'],
  ['thuong_tong', 'Thưởng'],
  ['tru_tong', 'Giảm trừ, phạt'],
  ['tam_ung', 'Đã ứng'],
  ['thuc_nhan', 'Thực nhận'],
  ['con_tra', 'Còn phải trả'],
];
type Viec = 'muc' | 'ung' | 'chot' | 'tra' | 'bo' | 'xem' | 'het';
function Luong({ thang, oThang }: { thang: string; oThang: React.ReactNode }) {
  const { data, loi, lai } = useTai<Dong[]>(`/api/nhan-vien/luong?thang=${thang}`);
  const [hop, datHop] = useState<{ viec: Viec; n: Dong } | null>(null);
  const l = useLenh();
  const xong = () => (datHop(null), lai());
  const dong = () => datHop(null);
  const ds = data?.map((n): Dong => ({ ...n, thuong_tong: n.thuong_muc + n.thuong, tru_tong: n.giam_tru + n.phat, con_tra: n.thuc_nhan - n.da_tra }));
  const tong = (k: string) => ds?.reduce((a, n) => a + Number(n[k]), 0) ?? 0;
  const nut = (viec: Viec, chu: string, n: Dong, lop = '') => (
    <button className={`nut ${lop}`} onClick={() => datHop({ viec, n })}>
      {chu}
    </button>
  );
  return (
    <section className="khoi cot">
      <div className="hang-nut">
        {oThang}
        <span className="hang-nut day">
          <button
            className="nut"
            disabled={l.dang || !ds?.length}
            onClick={() =>
              l.chay(() =>
                taiExcel(
                  `bang-luong-${thang}`,
                  ['Mã', 'Nhân viên', ...COT.map(([, t]) => t), 'Tình trạng'],
                  ds!.map((n) => [n.ma, n.ten, ...COT.map(([k]) => Number(n[k])), TT[n.trang_thai]![0]]),
                ),
              )
            }
          >
            Xuất file
          </button>
          {ds?.some((n) => n.trang_thai === 'tam_tinh') && (
            <button className="nut chinh" onClick={() => datHop({ viec: 'het', n: {} })}>
              Chốt lương cả bảng
            </button>
          )}
        </span>
      </div>
      <p className="mo" style={{ margin: 0 }}>
        Thực nhận = lương chính + làm thêm + hoa hồng + phụ cấp + thưởng − giảm trừ, phạt − tiền đã ứng. Chốt rồi thì số không đổi nữa.
      </p>
      {loi && <p className="loi">{loi}</p>}
      <div className="cuon">
        <table>
          <thead>
            <tr>
              <th>Nhân viên</th>
              {COT.map(([k, t]) => (
                <th key={k} className="so">
                  {t}
                </th>
              ))}
              <th>Tình trạng</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {!!ds?.length && (
              <tr className="tong">
                <td>Tổng</td>
                {COT.map(([k]) => (
                  <td key={k} className="so">
                    {k === 'cong' ? soLe(tong(k)) : vnd(tong(k))}
                  </td>
                ))}
                <td />
                <td />
              </tr>
            )}
            {ds?.map((n) => (
              <tr key={n.id}>
                <td>
                  <b>{n.ten}</b>
                  <div className="mo nho">{n.ma}</div>
                </td>
                {COT.map(([k]) => (
                  <td key={k} className="so">
                    {k === 'cong' ? soLe(n[k]) : k === 'thuc_nhan' ? <b className={n[k] < 0 ? 'am' : ''}>{vnd(n[k])}</b> : vnd(n[k])}
                  </td>
                ))}
                <td>
                  {the(TT[n.trang_thai]!)}
                  {n.ma_phieu && <div className="mo nho">{n.ma_phieu}</div>}
                </td>
                <td>
                  <span className="hang-nut" style={{ minWidth: 110 }}>
                    {nut('xem', 'Phiếu lương', n)}
                    {n.trang_thai === 'tam_tinh' ? (
                      <>
                        {thang === ngayVN().slice(0, 7) && nut('ung', 'Ứng tiền', n)}
                        {nut('chot', 'Chốt', n)}
                      </>
                    ) : (
                      <>
                        {n.con_tra > 0 && nut('tra', 'Trả lương', n, 'chinh')}
                        {!n.da_tra && nut('bo', 'Bỏ chốt', n)}
                      </>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {ds?.length === 0 && <div className="trong-rong">Chi nhánh này chưa có nhân viên</div>}
      </div>
      {hop?.viec === 'bo' && (
        <XacNhan
          cau={`Bỏ chốt lương của ${hop.n.ten}? Bảng lương quay về tạm tính, thưởng và phạt phải nhập lại.`}
          nut="Bỏ chốt"
          dong={dong}
          lam={async () => (await gui(`/api/nhan-vien/${hop.n.id}/bo-chot`, { thang }), xong())}
        />
      )}
      {hop?.viec === 'het' && (
        <XacNhan
          cau={`Chốt lương tháng ${thang.slice(5)}/${thang.slice(0, 4)} cho mọi người còn tạm tính? Ai có thưởng, phạt riêng thì hãy chốt riêng trước.`}
          nut="Chốt cả bảng"
          dong={dong}
          lam={async () => {
            const r = await gui('/api/nhan-vien/chot-het', { thang });
            bao(`Đã chốt lương ${r.chot} người`);
            xong();
          }}
        />
      )}
      {hop?.viec === 'xem' && <PhieuLuong n={hop.n} thang={thang} dong={dong} />}
      {hop && ['ung', 'chot', 'tra'].includes(hop.viec) && <HopLuong viec={hop.viec as 'ung'} n={hop.n} thang={thang} dong={dong} xong={xong} />}
    </section>
  );
}

const dongLuong = (n: Dong): [string, string][] => [
  ['Số công', soLe(n.cong)],
  ['Số giờ làm', soLe(n.gio)],
  [`Lương chính (${vnd(n.muc_luong)} ${LOAI_LUONG[n.loai_luong]?.[1] ?? ''})`, vnd(n.luong_chinh)],
  ...(n.lam_them ? [['Lương làm thêm', vnd(n.lam_them)] as [string, string]] : []),
  ...(n.hoa_hong ? [[`Hoa hồng trên doanh thu ${vnd(n.doanh_thu)}`, vnd(n.hoa_hong)] as [string, string]] : []),
  ...(n.chi_tiet as { ten: string; so: number }[]).map((c): [string, string] => [c.ten, vnd(c.so)]),
  ...(n.thuong_muc ? [['Thưởng doanh thu', vnd(n.thuong_muc)] as [string, string]] : []),
  ...(n.thuong ? [['Thưởng thêm', vnd(n.thuong)] as [string, string]] : []),
  ...(n.phat ? [['Phạt', vnd(-n.phat)] as [string, string]] : []),
  ...(n.tam_ung ? [['Trừ tiền đã ứng', vnd(-n.tam_ung)] as [string, string]] : []),
];
function PhieuLuong({ n, thang, dong }: { n: Dong; thang: string; dong: () => void }) {
  const toi = useToi();
  const d = dongLuong(n);
  const ky = `${thang.slice(5)}/${thang.slice(0, 4)}`;
  const in1 = () =>
    void inPhieu(
      `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu lương ${an(n.ten)}</title><style>@page{size:A5;margin:12mm}body{font:13px/1.5 'Be Vietnam Pro',Arial,sans-serif;margin:0}h1{font-size:18px;text-align:center;margin:8px 0}table{width:100%;border-collapse:collapse}td{padding:5px 0;border-bottom:1px solid #ccc}td+td{text-align:right}.t td{font-weight:700;font-size:15px;border-top:2px solid #000}.k{display:flex;justify-content:space-around;margin-top:20px;text-align:center}</style></head><body><b>${an(toi.thiet_lap.ten_cua_hang)}</b><h1>PHIẾU LƯƠNG THÁNG ${ky}</h1><p>Nhân viên: <b>${an(n.ten)}</b> (${an(n.ma)})</p><table>${d.map(([t, v]) => `<tr><td>${an(t)}</td><td>${an(v)}</td></tr>`).join('')}<tr class="t"><td>Thực nhận</td><td>${vnd(n.thuc_nhan)} đ</td></tr></table>${n.trang_thai === 'tam_tinh' ? '<p>Số tạm tính, chưa chốt.</p>' : ''}<div class="k"><span>Người nhận</span><span>Người trả lương</span></div></body></html>`,
    );
  return (
    <Hop
      ten={`Phiếu lương ${n.ten}, tháng ${ky}`}
      dong={dong}
      duoi={
        <button className="nut chinh" onClick={in1}>
          <Printer size={16} />
          In phiếu lương
        </button>
      }
    >
      <div className="cap">
        {d.flatMap(([t, v], i) => [<span key={`t${i}`}>{t}</span>, <span key={`v${i}`}>{v}</span>])}
        <b>Thực nhận</b>
        <b>{vnd(n.thuc_nhan)} đ</b>
        {n.da_tra > 0 && (
          <>
            <span>Đã trả</span>
            <span>{vnd(n.da_tra)}</span>
          </>
        )}
      </div>
      {n.no_ung > n.tam_ung && n.trang_thai === 'tam_tinh' && <p className="mo">Tiền ứng còn {vnd(n.no_ung - n.tam_ung)} đ sẽ trừ vào tháng sau.</p>}
      {n.trang_thai === 'tam_tinh' && <p className="mo">Số này còn thay đổi cho đến khi chốt lương.</p>}
    </Hop>
  );
}

function HopLuong({ viec, n, thang, dong, xong }: { viec: 'ung' | 'chot' | 'tra'; n: Dong; thang: string; dong: () => void; xong: () => void }) {
  const [a, datA] = useState(viec === 'tra' ? n.con_tra : 0);
  const [b, datB] = useState(0);
  const [pt, datPt] = useState('tien_mat');
  const [khoa] = useState(() => crypto.randomUUID());
  const l = useLenh();
  const goc = `/api/nhan-vien/${n.id}`;
  const ten = { ung: 'Ứng tiền', chot: 'Chốt lương', tra: 'Trả lương' }[viec];
  const lam = {
    ung: () => gui(`${goc}/tam-ung`, { khoa_lap: khoa, so_tien: a, phuong_thuc: pt }),
    chot: () => gui(`${goc}/chot-luong`, { thang, thuong: a, phat: b }),
    tra: () => gui(`${goc}/tra-luong`, { khoa_lap: khoa, thang, so_tien: a, phuong_thuc: pt }),
  }[viec];
  const truoc = (n.gop ?? 0) + a - b;
  const nhan = truoc - Math.min(n.no_ung ?? 0, Math.max(0, truoc));
  return (
    <Hop
      ten={`${ten}: ${n.ten}`}
      dong={dong}
      duoi={
        <button
          className="nut chinh"
          disabled={l.dang || (viec !== 'chot' && !a) || (viec === 'chot' && nhan < 0)}
          onClick={() => l.chay(async () => (await lam(), bao(`${ten}: đã lưu`), xong()))}
        >
          {ten}
        </button>
      }
    >
      {viec === 'ung' && (
        <O ten="Số tiền ứng" bat>
          <OSo gt={a} toiDa={1e11} doi={datA} />
        </O>
      )}
      {viec === 'chot' && (
        <>
          <div className="luoi2">
            <O ten="Thưởng thêm">
              <OSo gt={a} toiDa={1e11} doi={datA} />
            </O>
            <O ten="Phạt">
              <OSo gt={b} toiDa={1e11} doi={datB} />
            </O>
          </div>
          <div className="cap">
            <span>Trừ tiền đã ứng</span>
            <span>{vnd(truoc - nhan)}</span>
            <b>Thực nhận</b>
            <b className={nhan < 0 ? 'am' : ''}>{vnd(nhan)} đ</b>
          </div>
          {nhan < 0 && <p className="loi">Phạt và giảm trừ lớn hơn lương nên chưa chốt được.</p>}
        </>
      )}
      {viec === 'tra' && (
        <>
          <p style={{ margin: 0 }}>
            Còn phải trả {n.ten} <b>{vnd(n.con_tra)} đ</b>. Trả một phần cũng được. Sổ quỹ tự có phiếu chi.
          </p>
          <O ten="Trả lần này" bat>
            <OSo gt={a} toiDa={n.con_tra} doi={datA} />
          </O>
        </>
      )}
      {viec !== 'chot' && (
        <O ten="Trả bằng">
          <select value={pt} onChange={(e) => datPt(e.target.value)}>
            {Object.entries(PHUONG_THUC).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </O>
      )}
    </Hop>
  );
}
