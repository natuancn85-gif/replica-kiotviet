import { Copy, FileUp, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { DanhMucHang, DongTong, Hang, NhomHang } from '../../../shared/kieu.ts';
import { gio, goi, gui, LOAI_KHO, soLe, THUE_SUAT, thamSo, useTai, vnd } from '../api.ts';
import {
  Bang,
  BoLoc,
  bao,
  CauLoi,
  ChonKy,
  type Cot,
  Cuon,
  GoiY,
  Hop,
  LamMoiCtx,
  O,
  OTim,
  quaBamDup,
  Tab,
  useCho,
  useCo,
  useLenh,
  XacNhan,
} from '../ui.tsx';
import { CauCoMa } from './CauCoMa.tsx';
import { LOAI, NoiPhieu } from './ChiTietPhieu.tsx';
import { FormHang, type HangDayDu } from './FormHang.tsx';
import { cauNgungBan, NoiDungHang, SoDonCho, useMucHang } from './HangNoi.tsx';
import { choTem } from './InTem.tsx';
import { NhapFile } from './NhapFile.tsx';
import { LinkNoi, NoiDoiTac, NoiHang, NoiNguoi, NoiNhomHang } from './Noi.tsx';
import { type BoQua, HopBoQua, ONguoi, OSao, useTimTheoO } from './OChung.tsx';
import { DsLo } from './TrangLo.tsx';

interface DongTheKho {
  stt: number;
  loai: string;
  chung_tu_id: string | null;
  ma_chung_tu: string;
  so_luong: string;
  gia_gd: number | null;
  gia_von?: string;
  ton_cuoi: string;
  thoi_gian: string;
  doi_tac: string | null;
  doi_tac_ma: string | null;
  doi_tac_loai: string | null;
}
/** Tên loại như trong file Excel: xuất ra rồi nhập lại vẫn hiểu. */
const LOAI_HANG: Record<string, string> = { hang: 'Hàng hóa', dich_vu: 'Dịch vụ', combo: 'Combo' };
const conNgay = (n: number) => `còn khoảng ${vnd(n)} ngày`;

/** Kiểm kho, chuyển hàng, xuất hủy, sản xuất không mua bán với ai nên không có giá giao dịch. */
const giaGd = (d: DongTheKho) => (/^(KK|CH|XH|SX)/.test(d.ma_chung_tu) ? null : d.gia_gd);

/** Tồn, khách đặt và đặt nhà cung cấp ở từng chi nhánh. */
function TheoChiNhanh({ h, von }: { h: HangDayDu; von: boolean }) {
  return (
    <Cuon>
      <table>
        <thead>
          <tr>
            <th>Chi nhánh</th>
            <th className="so">Tồn kho</th>
            <th className="so">Khách đặt</th>
            <th className="so">Đặt nhà cung cấp</th>
            {von && <th className="so">Giá vốn</th>}
          </tr>
        </thead>
        <tbody>
          <tr className="tong">
            <td>Tổng</td>
            {(['ton', 'dat_khach', 'dat_ncc'] as const).map((k) => (
              <td key={k} className="so">
                {soLe(h.theo_chi_nhanh.reduce((a, c) => a + Number(c[k]), 0))}
              </td>
            ))}
            {von && <td />}
          </tr>
          {h.theo_chi_nhanh.map((c) => (
            <tr key={c.id}>
              <td>
                {c.ten} {h.chi_nhanh_ids && !h.chi_nhanh_ids.includes(c.id) && <span className="the">Không bán ở đây</span>}
              </td>
              <td className="so">{soLe(c.ton)}</td>
              <td className="so">{soLe(c.dat_khach)}</td>
              <td className="so">{soLe(c.dat_ncc)}</td>
              {von && <td className="so">{vnd(c.gia_von)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </Cuon>
  );
}

/** Các phiếu mua, phiếu kho lập được từ một hay nhiều mặt hàng đang xem, theo quyền của người xem. */
function usePhieuTuHang() {
  const co = useCo();
  return ['PN', 'DN', 'KK', 'CH', 'XH', 'XN'].filter((k) => co(LOAI[k]!.lap!));
}
/** Từ một mặt hàng mở thẳng màn lập phiếu, hàng đó nằm sẵn trong phiếu. */
function LapPhieuTuHang({ r }: { r: Hang }) {
  const lam = usePhieuTuHang();
  const co = useCo();
  const ds = [...(r.loai === 'hang' && r.hoat_dong ? lam : []), ...(r.san_xuat && co('kho.san_xuat') ? ['SX'] : [])];
  return (
    <div className="hang-nut" style={{ marginTop: 12 }}>
      {ds.length > 0 && <span className="mo">Lập phiếu cho hàng này:</span>}
      {ds.map((loai) => (
        <Link key={loai} className="nut" to={`/phieu/${loai}/lap?hang=${r.id}`}>
          {LOAI[loai]!.ten}
        </Link>
      ))}
      <Link className="nut" to={`/in-tem?hang=${encodeURIComponent(r.ma)}`}>
        In tem
      </Link>
    </div>
  );
}

/** Thương hiệu, vị trí, thuộc tính của một món: bấm vào thấy mọi hàng giống nó ở điểm đó. */
const noiLoc = (loc: Record<string, string>, gt: string) => gt && <LinkNoi toi={`/hang-hoa?${thamSo(loc)}`}>{gt}</LinkNoi>;
function ThongTin({ h }: { h: HangDayDu }) {
  return (
    <>
      <div className="luoi2">
        {h.anh && (
          <div>
            <img src={h.anh} alt={`Ảnh ${h.ten}`} style={{ maxWidth: 160, maxHeight: 160, borderRadius: 8 }} />
            {h.anh_phu.length > 0 && (
              <div className="hang-nut anh-nho">
                {h.anh_phu.map((a, i) => (
                  <img key={i} src={a} alt={`Ảnh thứ ${i + 2} của ${h.ten}`} />
                ))}
              </div>
            )}
          </div>
        )}
        {[
          ['Nhóm', h.nhom_id && <NoiNhomHang id={h.nhom_id} ten={h.nhom} />],
          ['Mã vạch', h.ma_vach],
          ['Thương hiệu', noiLoc({ thuong_hieu: h.thuong_hieu }, h.thuong_hieu)],
          ['Vị trí', noiLoc({ vi_tri: h.vi_tri }, h.vi_tri)],
          ['Báo khi tồn dưới', soLe(h.ton_min)],
          ['Báo khi tồn trên', Number(h.ton_max) ? soLe(h.ton_max) : ''],
          ...(h.thue ? [['Thuế suất', THUE_SUAT[h.thue]]] : []),
          ...(h.bao_hanh ? [['Bảo hành', `${h.bao_hanh} tháng`]] : []),
          ...(h.bao_tri ? [['Bảo trì', `Mỗi ${h.bao_tri} tháng`]] : []),
          ...(h.hang_cung_loai.length
            ? [
                [
                  'Cùng mẫu',
                  h.hang_cung_loai.map((x, i) => (
                    <span key={x.id}>
                      {i > 0 && ', '}
                      <NoiHang ma={x.ma} ten={x.ten} />
                    </span>
                  )),
                ],
              ]
            : []),
          ...(Number(h.trong_luong) ? [['Trọng lượng', `${soLe(h.trong_luong)} gam`]] : []),
          ...h.thuoc_tinh.map((t) => [t.ten, noiLoc({ thuoc_tinh: t.ten, gia_tri: t.gia_tri }, t.gia_tri)]),
          ...(h.ban_truc_tiep ? [] : [['Bán trực tiếp', 'Không, chỉ bán trong combo hoặc dùng nội bộ']]),
          ['Tích điểm', h.tich_diem ? 'Có' : 'Không'],
          ...(h.chi_nhanh ? [['Chi nhánh kinh doanh', h.chi_nhanh]] : []),
          ...(h.mau_ghi_chu ? [['Mẫu ghi chú', h.mau_ghi_chu]] : []),
          ['Dự kiến hết hàng', h.con_ngay === null ? '30 ngày qua không bán' : conNgay(h.con_ngay)],
          ['Mô tả', h.mo_ta && <CauCoMa cau={h.mo_ta} />],
          ['Người tạo', h.nguoi_tao && <NoiNguoi ten={h.nguoi_tao} />],
          ['Ngày tạo', gio(h.tao_luc)],
        ].map(([t, v], i) => (
          <div key={i}>
            <span className="mo nho">{t}</span>
            <br />
            {v || 'Chưa có'}
          </div>
        ))}
      </div>
      {!!h.thanh_phan.length && (
        <table style={{ marginTop: 12 }}>
          <thead>
            <tr>
              <th>{h.loai === 'combo' ? 'Hàng trong combo' : 'Nguyên liệu'}</th>
              <th className="so">Số lượng</th>
              <th className="so">Tồn</th>
            </tr>
          </thead>
          <tbody>
            {h.thanh_phan.map((t) => (
              <tr key={t.hang_hoa_id}>
                <td>
                  <NoiHang ma={t.ma} ten={t.ten} /> <span className="mo nho">{t.ma}</span>
                </td>
                <td className="so">
                  {soLe(t.so_luong)} {t.don_vi}
                </td>
                <td className="so">{soLe(t.ton)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!!h.don_vi_phu.length && (
        <table style={{ marginTop: 12 }}>
          <thead>
            <tr>
              <th>Đơn vị quy đổi</th>
              <th className="so">Quy đổi</th>
              <th className="so">Giá bán</th>
              <th>Mã vạch</th>
            </tr>
          </thead>
          <tbody>
            {h.don_vi_phu.map((d) => (
              <tr key={d.id}>
                <td>
                  {d.ten} {h.ban_truc_tiep && !d.ban_truc_tiep && <span className="the">Không bán trực tiếp</span>}
                </td>
                <td className="so">
                  {soLe(d.quy_doi)} {h.don_vi}
                </td>
                <td className="so">{vnd(d.gia_ban)}</td>
                <td>{d.ma_vach}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
function ChiTiet({ r, lai, mo }: { r: Hang; lai: () => void; mo: (h: { id: string; chep?: boolean }) => void }) {
  const co = useCo();
  const [tab, datTab] = useState('tt');
  const [xoa, datXoa] = useState(false);
  const { data: h, loi, lai: nap } = useTai<HangDayDu>(`/api/hang-hoa/${r.id}`);
  const l = useLenh();
  const von = co('gia_von.xem');
  const noi = useMucHang(r);
  return (
    <LamMoiCtx.Provider value={() => (nap(), lai())}>
      <Tab
        ds={[
          ['tt', 'Thông tin'],
          ...((r.loai === 'hang' ? [['kho', 'Thẻ kho']] : []) as [string, string][]),
          ...((r.theo_doi !== 'khong' ? [['lo', r.theo_doi === 'lo' ? 'Lô, hạn dùng' : 'Serial']] : []) as [string, string][]),
          ['cn', 'Tồn theo chi nhánh'],
          ...noi,
        ]}
        dang={tab}
        doi={datTab}
      />
      {loi && <p className="loi">{loi}</p>}
      {tab === 'lo' && <DsLo hang={r.id} />}
      <NoiDungHang key={tab} tab={tab} r={r} />
      {tab === 'tt' && h && <ThongTin h={h} />}
      {tab === 'kho' && (
        <Bang<DongTheKho>
          khoa="stt"
          url={`/api/hang-hoa/${r.id}/the-kho`}
          loc={{}}
          file={`the-kho-${r.ma}`}
          tenCot="the-kho"
          rong="Chưa có giao dịch nào"
          cot={[
            {
              ten: 'Chứng từ',
              ve: (d) => (d.chung_tu_id ? <NoiPhieu id={d.chung_tu_id} ma={d.ma_chung_tu} /> : d.ma_chung_tu),
              csv: (d) => d.ma_chung_tu,
            },
            { ten: 'Thời gian', ve: (d) => gio(d.thoi_gian) },
            { ten: 'Loại', ve: (d) => LOAI_KHO[d.loai] },
            {
              ten: 'Đối tác',
              ve: (d) => d.doi_tac && <NoiDoiTac loai={d.doi_tac_loai ?? ''} ma={d.doi_tac_ma} ten={d.doi_tac} />,
              csv: (d) => d.doi_tac,
            },
            { ten: 'Giá giao dịch', so: true, ve: (d) => giaGd(d) !== null && vnd(giaGd(d)), csv: giaGd },
            ...(von ? [{ ten: 'Giá vốn', so: true, ve: (d: DongTheKho) => vnd(d.gia_von), csv: (d: DongTheKho) => Number(d.gia_von) }] : []),
            {
              ten: 'Số lượng',
              so: true,
              ve: (d) => (
                <b className={Number(d.so_luong) < 0 ? 'am' : 'duong'}>
                  {Number(d.so_luong) > 0 && '+'}
                  {soLe(d.so_luong)}
                </b>
              ),
              csv: (d) => Number(d.so_luong),
            },
            { ten: 'Tồn cuối', so: true, ve: (d) => soLe(d.ton_cuoi), csv: (d) => Number(d.ton_cuoi) },
          ]}
        />
      )}
      {tab === 'cn' && h && <TheoChiNhanh h={h} von={von} />}
      <LapPhieuTuHang r={r} />
      {co('hang.sua') && (
        <div className="hang-nut" style={{ marginTop: 12 }}>
          <button type="button" className="nut chinh" onClick={() => mo({ id: r.id })}>
            Sửa
          </button>
          <button type="button" className="nut" onClick={() => mo({ id: r.id, chep: true })}>
            <Copy size={16} />
            Sao chép
          </button>
          <button
            type="button"
            className="nut"
            disabled={l.dang}
            onClick={() =>
              l.chay(async () => {
                await gui(`/api/hang-hoa/${r.id}/trang-thai`, { hoat_dong: !r.hoat_dong });
                bao(r.hoat_dong ? await cauNgungBan(r.id) : 'Đã bán lại');
                lai();
                await quaBamDup();
              })
            }
          >
            {r.hoat_dong ? 'Ngừng bán' : 'Bán lại'}
          </button>
          <button type="button" className="nut nguy" onClick={() => datXoa(true)}>
            Xóa
          </button>
        </div>
      )}
      {xoa && (
        <XacNhan
          cau={`Xóa hàng ${r.ten}? Chỉ xóa được hàng chưa có giao dịch.`}
          nut="Xóa"
          dong={() => datXoa(false)}
          lam={async () => (await goi('DELETE', `/api/hang-hoa/${r.id}`), bao('Đã xóa'), lai())}
        />
      )}
    </LamMoiCtx.Provider>
  );
}

type NhomTuyChon = [string, string][];
const NHIEU: Record<string, [string, string]> = {
  nhom: ['Đổi nhóm', 'Đã đổi nhóm'],
  ngung: ['Ngừng bán', 'Đã ngừng bán'],
  mo: ['Bán lại', 'Đã bán lại'],
  bat_truc_tiep: ['Bật bán trực tiếp', 'Đã bật bán trực tiếp'],
  tat_truc_tiep: ['Tắt bán trực tiếp', 'Đã tắt bán trực tiếp'],
  bat_diem: ['Bật tích điểm', 'Đã bật tích điểm'],
  tat_diem: ['Tắt tích điểm', 'Đã tắt tích điểm'],
  xoa: ['Xóa', 'Đã xóa'],
};
/** Mang các hàng đang chọn sang màn in tem, lập phiếu nhập, đặt hàng nhà cung cấp. */
function ChuyenHang({ ds }: { ds: Hang[] }) {
  const lam = usePhieuTuHang();
  const di = useNavigate();
  const kho = ds.filter((h) => h.loai === 'hang' && h.hoat_dong);
  const sang = (loai: string) => di(`/phieu/${loai}/lap`, { state: { hang: kho.slice(0, 200).map((h) => h.id) } });
  return (
    <>
      <button type="button" className="nut" onClick={() => di('/in-tem', { state: { hang: ds.map(choTem) } })}>
        In tem mã
      </button>
      {kho.length > 0 &&
        lam.map((loai) => (
          <button type="button" className="nut" key={loai} onClick={() => sang(loai)}>
            {LOAI[loai]!.ten}
          </button>
        ))}
    </>
  );
}
/** Làm một việc cho mọi hàng đang chọn. Hàng nào không làm được thì để nguyên và nói rõ vì sao. */
function LamNhieu({ ds, nhom, xong, duocSua }: { ds: Hang[]; nhom: NhomTuyChon; xong: () => void; duocSua: boolean }) {
  const [viec, datViec] = useState('');
  const [nhomMoi, datNhomMoi] = useState('');
  const [sot, datSot] = useState<BoQua[] | null>(null);
  const l = useLenh(true);
  const lam = () =>
    l.chay(async () => {
      const r = await gui<{ so_hang: number; bo_qua: BoQua[] }>('/api/hang-hoa/nhieu', {
        hang: ds.map((h) => h.id),
        viec,
        nhom_id: viec === 'nhom' ? nhomMoi || null : undefined,
      });
      bao(`${NHIEU[viec]![1]} ${vnd(r.so_hang)} hàng`);
      datViec('');
      if (r.bo_qua.length) datSot(r.bo_qua);
      else xong();
    });
  if (sot) return <HopBoQua ten={`${vnd(sot.length)} hàng chưa làm được`} ds={sot} dong={xong} />;
  if (!duocSua) return <ChuyenHang ds={ds} />;
  return (
    <>
      <ChuyenHang ds={ds} />
      {['nhom', 'ngung', 'mo'].map((k) => (
        <button type="button" className="nut" key={k} onClick={() => datViec(k)}>
          {NHIEU[k]![0]}
        </button>
      ))}
      <select aria-label="Việc khác với hàng đã chọn" value="" onChange={(e) => datViec(e.target.value)}>
        <option value="">Việc khác</option>
        {['bat_truc_tiep', 'tat_truc_tiep', 'bat_diem', 'tat_diem', 'xoa'].map((k) => (
          <option key={k} value={k}>
            {NHIEU[k]![0]}
          </option>
        ))}
      </select>
      {viec && (
        <Hop
          ten={`${NHIEU[viec]![0]} ${vnd(ds.length)} hàng`}
          dong={() => datViec('')}
          duoi={
            <>
              <button type="button" className="nut" onClick={() => datViec('')}>
                Quay lại
              </button>
              <button type="button" className={`nut ${viec === 'xoa' ? 'nguy' : 'chinh'}`} disabled={l.dang} onClick={() => void lam()}>
                {NHIEU[viec]![0]}
              </button>
            </>
          }
        >
          {viec === 'nhom' && (
            <O ten="Chuyển sang nhóm">
              <select value={nhomMoi} onChange={(e) => datNhomMoi(e.target.value)}>
                <option value="">Bỏ khỏi nhóm</option>
                {nhom.map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </O>
          )}
          {viec === 'xoa' && <p>Chỉ xóa được hàng chưa có giao dịch. Hàng đã có giao dịch thì giữ nguyên và được liệt kê lại.</p>}
          <p className="mo">
            {ds
              .slice(0, 8)
              .map((h) => h.ten)
              .join(', ')}
            {ds.length > 8 && ` và ${vnd(ds.length - 8)} hàng khác`}
          </p>
          <CauLoi cau={l.loi} />
        </Hop>
      )}
    </>
  );
}

const LOC0 = {
  nhom: '',
  ton: '',
  du_kien: '',
  loai: '',
  thuong_hieu: '',
  vi_tri: '',
  trang_thai: 'dang_ban',
  thuoc_tinh: '',
  gia_tri: '',
  don_vi: '',
  truc_tiep: '',
  ncc: '',
  tu: '',
  den: '',
  nguoi_tao: '',
  sao: '',
};
const TIM_O: [string, string][] = [
  ['tim_ten', 'Mã, tên hàng'],
  ['tim_lo', 'Số lô, serial'],
  ['tim_ghi_chu', 'Mô tả, mẫu ghi chú'],
];
/** Bấm tên một hàng, một nhóm ở nơi khác thì mở lại từ đầu, kể cả khi đang đứng sẵn ở trang này. */
export default function HangHoa() {
  return <DanhSach key={useLocation().key} />;
}
function DanhSach() {
  const co = useCo();
  const [ts] = useSearchParams();
  const qSan = ts.get('q') ?? '';
  const [q, datQ] = useState(qSan);
  const qCho = useCho(q);
  const [file, datFile] = useState(false);
  // Mở từ nơi khác thì lọc đúng điều kiện ghi trong đường dẫn. Mở từ tên hàng thì hàng đã ngừng bán cũng phải thấy.
  const [loc, datLoc] = useState(() => {
    const san = Object.keys(LOC0).flatMap((k) => (ts.get(k) ? [[k, ts.get(k)!]] : []));
    return { ...LOC0, ...(qSan && { trang_thai: 'tat_ca' }), ...(Object.fromEntries(san) as Partial<typeof LOC0>) };
  });
  const [hop, datHop] = useState<null | { id?: string; chep?: boolean }>(null);
  const [lan, datLan] = useState(0);
  const { data: nhom, lai: laiNhom } = useTai<NhomHang[]>('/api/nhom-hang');
  const [ncc, datNcc] = useState('');
  const { data: nhan, lai: laiNhan } = useTai<DanhMucHang>('/api/nhan-hang');
  /** Hàng vừa đổi: tải lại danh sách và các ô lọc, vì có thể có nhóm, thuộc tính mới. */
  const taiLai = () => (datLan((n) => n + 1), laiNhom(), laiNhan());
  const giaTri = nhan?.thuoc_tinh.find((t) => t.ten === loc.thuoc_tinh)?.gia_tri ?? [];
  const chon = (k: keyof typeof loc, ten: string, ds: [string, string][]) => (
    <O ten={ten}>
      <select value={loc[k]} onChange={(e) => datLoc({ ...loc, [k]: e.target.value, ...(k === 'thuoc_tinh' && { gia_tri: '' }) })}>
        {ds.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </O>
  );
  const tim = useTimTheoO(TIM_O);
  const von = co('gia_von.xem');
  const cot: Cot<Hang>[] = [
    { ten: 'Mã hàng', sap: 'ma', ve: (r) => r.ma },
    {
      ten: 'Hình ảnh',
      ve: (r) => r.co_anh && <img className="anh-dong" src={`/api/hang-hoa/${r.id}/anh?v=${r.anh_ban}`} alt="" loading="lazy" />,
      csv: (r) => (r.co_anh ? 'Có' : ''),
    },
    {
      ten: 'Tên hàng',
      sap: 'ten',
      ve: (r) => (
        <div className="o-ten">
          {r.ten} {r.loai === 'combo' && <span className="the">Combo</span>}{' '}
          {r.theo_doi !== 'khong' && <span className="the">{r.theo_doi === 'lo' ? 'Lô' : 'Serial'}</span>}{' '}
          {!r.hoat_dong && <span className="the do">Ngừng bán</span>} {!r.ban_o_day && <span className="the vang">Không bán ở đây</span>}{' '}
          {!r.ban_truc_tiep && <span className="the">Không bán trực tiếp</span>}
        </div>
      ),
      csv: (r) => r.ten,
    },
    { ten: 'Đơn vị', ve: (r) => r.don_vi },
    { ten: 'Nhóm', ve: (r) => r.nhom },
    { ten: 'Giá bán', so: true, sap: 'gia_ban', ve: (r) => vnd(r.gia_ban), csv: (r) => r.gia_ban },
    ...(von ? [{ ten: 'Giá vốn', so: true, ve: (r: Hang) => vnd(r.gia_von), csv: (r: Hang) => Number(r.gia_von) }] : []),
    {
      ten: 'Tồn kho',
      so: true,
      sap: 'ton',
      ve: (r) =>
        r.loai === 'dich_vu' ? (
          'Dịch vụ'
        ) : (
          <span className={Number(r.ton) < Number(r.ton_min) || Number(r.ton) < 0 ? 'am dam' : ''}>{soLe(r.ton)}</span>
        ),
      csv: (r) => Number(r.ton),
      tong: (t) => soLe(t.ton),
    },
    ...(von
      ? [
          {
            ten: 'Giá trị tồn',
            so: true,
            ve: (r: Hang) => vnd(r.gia_tri),
            csv: (r: Hang) => Number(r.gia_tri),
            tong: (t: DongTong) => vnd(t.gia_tri),
          },
        ]
      : []),
    {
      ten: 'Khách đặt',
      so: true,
      sap: 'dat_khach',
      ve: (r) => <SoDonCho r={r} so={r.dat_khach} />,
      csv: (r) => Number(r.dat_khach),
      tong: (t) => soLe(t.dat_khach),
    },
    {
      ten: 'Đặt nhà cung cấp',
      so: true,
      an: true,
      sap: 'dat_ncc',
      ve: (r) => <SoDonCho r={r} so={r.dat_ncc} />,
      csv: (r) => Number(r.dat_ncc),
      tong: (t) => soLe(t.dat_ncc),
    },
    { ten: 'Dự kiến hết hàng', an: true, sap: 'con_ngay', ve: (r) => r.con_ngay !== null && conNgay(r.con_ngay), csv: (r) => r.con_ngay },
    { ten: 'Ngày tạo', sap: 'tao_luc', ve: (r) => gio(r.tao_luc) },
    { ten: 'Người tạo', sap: 'nguoi_tao', ve: (r) => r.nguoi_tao },
    { ten: 'Mã vạch', an: true, ve: (r) => r.ma_vach },
    { ten: 'Loại hàng', an: true, ve: (r) => LOAI_HANG[r.loai] },
    { ten: 'Thương hiệu', an: true, sap: 'thuong_hieu', ve: (r) => r.thuong_hieu },
    { ten: 'Vị trí', an: true, sap: 'vi_tri', ve: (r) => r.vi_tri },
    { ten: 'Định mức tồn ít nhất', an: true, so: true, sap: 'ton_min', ve: (r) => soLe(r.ton_min), csv: (r) => Number(r.ton_min) },
    { ten: 'Định mức tồn nhiều nhất', an: true, so: true, sap: 'ton_max', ve: (r) => soLe(r.ton_max), csv: (r) => Number(r.ton_max) },
    { ten: 'Trạng thái', an: true, ve: (r) => (r.hoat_dong ? 'Đang bán' : 'Ngừng bán') },
    { ten: 'Trọng lượng', an: true, so: true, ve: (r) => (Number(r.trong_luong) ? soLe(r.trong_luong) : ''), csv: (r) => Number(r.trong_luong) },
    { ten: 'Thuộc tính', an: true, ve: (r) => r.thuoc_tinh.map((t) => `${t.ten}: ${t.gia_tri}`).join('; ') },
    { ten: 'Bán trực tiếp', an: true, ve: (r) => (r.ban_truc_tiep ? 'Có' : 'Không') },
    { ten: 'Tích điểm', an: true, ve: (r) => (r.tich_diem ? 'Có' : 'Không') },
    { ten: 'Chi nhánh kinh doanh', an: true, ve: (r) => r.chi_nhanh ?? 'Tất cả' },
    { ten: 'Mẫu ghi chú', an: true, ve: (r) => r.mau_ghi_chu },
    { ten: 'Mô tả', an: true, ve: (r) => r.mo_ta },
  ];
  return (
    <main className="trang">
      <div className="tua">
        <h1>Hàng hóa</h1>
        <OTim gt={q} doi={datQ} goiY="Tìm theo tên, mã, mã vạch" />
        {co('hang.sua') && (
          <span className="day hang-nut">
            <button type="button" className="nut" onClick={() => datFile(true)}>
              <FileUp size={16} />
              Nhập từ Excel
            </button>
            <button type="button" className="nut chinh" onClick={() => datHop({})}>
              <Plus size={16} />
              Thêm hàng
            </button>
          </span>
        )}
      </div>
      <div className="co-loc">
        <BoLoc>
          {tim.o}
          <OSao gt={loc.sao} doi={(sao) => datLoc({ ...loc, sao })} />
          {chon('nhom', 'Nhóm hàng', [['', 'Tất cả'], ...(nhom ?? []).map((n) => [n.id, `${n.duong} (${n.so_hang_ca})`] as [string, string])])}
          {chon('ton', 'Tồn kho', [
            ['', 'Tất cả'],
            ['con', 'Còn hàng'],
            ['het', 'Hết hàng'],
            ['duoi_min', 'Dưới mức báo'],
            ['vuot_max', 'Trên mức báo'],
          ])}
          {chon('du_kien', 'Dự kiến hết hàng', [
            ['', 'Tất cả'],
            ['7', 'Trong 7 ngày tới'],
            ['30', 'Trong 30 ngày tới'],
            ['tren_30', 'Sau hơn 30 ngày'],
            ['khong_ban', '30 ngày qua không bán'],
          ])}
          {chon('loai', 'Loại', [
            ['', 'Tất cả'],
            ['hang', 'Hàng hóa'],
            ['dich_vu', 'Dịch vụ'],
            ['combo', 'Combo'],
            ['san_xuat', 'Hàng sản xuất'],
            ['lo', 'Theo dõi lô'],
            ['serial', 'Theo dõi serial'],
          ])}
          {!!nhan?.thuong_hieu.length &&
            chon('thuong_hieu', 'Thương hiệu', [['', 'Tất cả'], ...nhan.thuong_hieu.map((n) => [n.ten, n.ten] as [string, string])])}
          {!!nhan?.vi_tri.length && chon('vi_tri', 'Vị trí', [['', 'Tất cả'], ...nhan.vi_tri.map((n) => [n.ten, n.ten] as [string, string])])}
          {chon('trang_thai', 'Trạng thái', [
            ['dang_ban', 'Đang bán'],
            ['ngung', 'Ngừng bán'],
            ['tat_ca', 'Tất cả'],
          ])}
          <details className="loc-them">
            <summary>Lọc thêm</summary>
            <div>
              {!!nhan?.thuoc_tinh.length &&
                chon('thuoc_tinh', 'Thuộc tính', [['', 'Tất cả'], ...nhan.thuoc_tinh.map((n) => [n.ten, n.ten] as [string, string])])}
              {loc.thuoc_tinh && chon('gia_tri', loc.thuoc_tinh, [['', 'Mọi giá trị'], ...giaTri.map((n) => [n.ten, n.ten] as [string, string])])}
              {chon('don_vi', 'Đơn vị tính', [['', 'Tất cả'], ...(nhan?.don_vi ?? []).map((n) => [n.ten, n.ten] as [string, string])])}
              {chon('truc_tiep', 'Bán trực tiếp', [
                ['', 'Tất cả'],
                ['co', 'Có bán trực tiếp'],
                ['khong', 'Không bán trực tiếp'],
              ])}
              {co('ncc.sua', 'nhap.tao') && (
                <div className="o">
                  <span>Nhà cung cấp</span>
                  {loc.ncc ? (
                    <button type="button" className="nut" onClick={() => datLoc({ ...loc, ncc: '' })}>
                      {ncc}
                      <X size={14} />
                    </button>
                  ) : (
                    <GoiY<{ id: string; ten: string; ma: string }>
                      goiY="Từng nhập của ai"
                      url={(t) => `/api/doi-tac?loai=ncc&co=10&q=${encodeURIComponent(t)}`}
                      ve={(n) => (
                        <span>
                          <b>{n.ten}</b> <span className="mo nho">{n.ma}</span>
                        </span>
                      )}
                      chon={(n) => (datNcc(n.ten), datLoc({ ...loc, ncc: n.id }))}
                    />
                  )}
                </div>
              )}
              <ONguoi ten="Người tạo" gt={loc.nguoi_tao} doi={(nguoi_tao) => datLoc({ ...loc, nguoi_tao })} />
              <ChonKy
                ten="Thời gian tạo"
                ky={[loc.tu, loc.den]}
                doi={([tu, den]) => datLoc({ ...loc, tu, den })}
                macDinh={['tat_ca', 'hom_nay', 'bay_ngay', 'thang_nay', 'thang_truoc', 'nam_nay']}
              />
            </div>
          </details>
        </BoLoc>
        <Bang<Hang>
          url="/api/hang-hoa"
          loc={{ ...loc, ...tim.loc, q: qCho }}
          cot={cot}
          lamMoi={lan}
          moSan={qSan && qCho === qSan ? qSan : undefined}
          file="hang-hoa"
          sao={{ loai: 'hang', nhan: (r) => r.ma }}
          rong="Chưa có hàng nào ở đây. Bấm Thêm hàng, hoặc Nhập từ Excel để đưa cả danh sách vào. Đang tìm hay lọc thì bỏ bớt điều kiện"
          moRong={
            loc.trang_thai === 'dang_ban' &&
            [qCho, ...Object.values(tim.loc)].some((s) => s.trim()) && ['Tìm cả hàng đã ngừng bán', () => datLoc({ ...loc, trang_thai: 'tat_ca' })]
          }
          chonDong={
            co('hang.sua', 'nhap.tao')
              ? {
                  nhan: (r) => r.ma,
                  lam: (ds, bo) => (
                    <LamNhieu
                      ds={ds}
                      duocSua={co('hang.sua')}
                      nhom={(nhom ?? []).map((n) => [n.id, n.duong])}
                      xong={() => {
                        bo();
                        taiLai();
                      }}
                    />
                  ),
                }
              : undefined
          }
          chiTiet={(r, lai) => <ChiTiet key={lan} r={r} lai={lai} mo={datHop} />}
        />
      </div>
      {file && <NhapFile dong={() => datFile(false)} xong={() => (datFile(false), taiLai())} />}
      {hop && <FormHang {...hop} dong={() => datHop(null)} xong={taiLai} />}
    </main>
  );
}
