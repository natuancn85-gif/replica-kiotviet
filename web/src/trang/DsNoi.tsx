// Danh sách con hiện trong chi tiết của một khách, nhà cung cấp, bên giao, hàng hóa, nhân viên. Đọc đúng dữ liệu của trang riêng, chỉ lọc theo
// người hay hàng đang xem, nên số ở đây và ở trang kia luôn bằng nhau.
import { useState } from 'react';
import type { DoiTacTrongDanhSach, GiaoCuaPhieu, PhieuQuyXem, PhieuTrongDanhSach } from '../../../shared/kieu.ts';
import type { DongMuaBan, PhieuSua, SoLo } from '../../../shared/kieu-noi.ts';
import { gio, ngayVN, soLe, TRANG_THAI, TT_GIAO, TT_SUA, vnd } from '../api.ts';
import { Bang, type Cot, OTim, the, useCho, useCo } from '../ui.tsx';
import { NoiPhieu } from './ChiTietPhieu.tsx';
import { cotQuy } from './ChiTietQuy.tsx';
import { FormSua, ngaySua } from './ChiTietSua.tsx';
import { cachPhay, NoiDoiTac, NoiHang, NoiLo, NoiNguoi, NoiNhomKhach, NoiQuy, NoiSua, NutHop } from './Noi.tsx';

type Loc = Record<string, string | undefined>;
const ngay = (s: string | null) => s?.split('-').reverse().join('/') ?? '';
const LA_DON = ['DH', 'DN'];
const CUA_NCC = ['PN', 'TN', 'DN', 'DV'];

/** Người không được xem hết phiếu thì máy chủ chỉ tính phiếu của họ. Không nói ra thì họ tưởng khách chưa mua gì. */
const useChiPhieuMinh = () => !useCo()('chung_tu.xem_het');
const DAN_PHIEU_MINH = <p className="mo">Chỉ tính phiếu của bạn, vì tài khoản của bạn không xem được phiếu người khác lập.</p>;
const RONG_PHIEU_MINH = 'Không có phiếu nào của bạn';

/** Phiếu của một loại. `nguoi`: hiện thêm cột khách, nhà cung cấp, dùng khi không đứng ở hồ sơ của họ. */
export function DsPhieu({ loai, loc, nguoi, rong }: { loai: string; loc: Loc; nguoi?: boolean; rong?: string }) {
  const chiMinh = useChiPhieuMinh();
  const don = LA_DON.includes(loai);
  const tre = (r: PhieuTrongDanhSach) => !!r.hen_ngay && ['cho', 'mot_phan'].includes(r.trang_thai) && r.hen_ngay < ngayVN();
  const cot: Cot<PhieuTrongDanhSach>[] = [
    { ten: 'Mã', sap: 'ma', ve: (r) => <NoiPhieu id={r.id} ma={r.ma} />, csv: (r) => r.ma },
    { ten: 'Thời gian', sap: 'thoi_gian', ve: (r) => gio(r.thoi_gian) },
  ];
  if (nguoi) {
    const ncc = CUA_NCC.includes(loai);
    cot.push({
      ten: ncc ? 'Nhà cung cấp' : 'Khách hàng',
      ve: (r) => (r.doi_tac ? <NoiDoiTac loai={ncc ? 'ncc' : 'khach'} ma={r.doi_tac_ma} ten={r.doi_tac} /> : ncc ? '' : 'Khách lẻ'),
      csv: (r) => r.doi_tac,
    });
  }
  if (don)
    cot.push({
      ten: 'Hẹn giao',
      ve: (r) => (
        <span className={tre(r) ? 'am' : ''}>
          {ngay(r.hen_ngay)}
          {tre(r) && ', trễ hẹn'}
        </span>
      ),
      csv: (r) => ngay(r.hen_ngay),
    });
  cot.push(
    { ten: 'Trạng thái', ve: (r) => the(TRANG_THAI[r.trang_thai]!), csv: (r) => TRANG_THAI[r.trang_thai]![0] },
    { ten: 'Tổng tiền', so: true, sap: 'tong', ve: (r) => vnd(r.tong), csv: (r) => r.tong, tong: (t) => vnd(t.tong) },
  );
  if (loai === 'DH') cot.push({ ten: 'Cọc chưa dùng', so: true, ve: (r) => (r.coc_con ? vnd(r.coc_con) : ''), csv: (r) => r.coc_con });
  return (
    <>
      {chiMinh && DAN_PHIEU_MINH}
      <Bang<PhieuTrongDanhSach>
        url="/api/chung-tu"
        tenCot={`noi-${loai}`}
        loc={{ loai, ...loc }}
        cot={cot}
        rong={chiMinh ? RONG_PHIEU_MINH : (rong ?? 'Chưa có phiếu nào')}
      />
    </>
  );
}

/** Khách hàng, dùng khi đứng ở người phụ trách họ. */
export const DsKhach = ({ loc, rong }: { loc: Loc; rong: string }) => (
  <Bang<DoiTacTrongDanhSach>
    url="/api/doi-tac"
    tenCot="noi-khach"
    loc={{ loai: 'khach', ...loc }}
    rong={rong}
    cot={[
      { ten: 'Mã', ve: (r) => <NoiDoiTac loai="khach" ma={r.ma} ten={r.ma} />, csv: (r) => r.ma },
      { ten: 'Tên', sap: 'ten', ve: (r) => <NoiDoiTac loai="khach" ma={r.ma} ten={r.ten} />, csv: (r) => r.ten },
      { ten: 'Điện thoại', ve: (r) => r.sdt },
      { ten: 'Nhóm', ve: (r) => r.nhom && <NoiNhomKhach ten={r.nhom} />, csv: (r) => r.nhom },
      { ten: 'Đang nợ', so: true, sap: 'no', ve: (r) => vnd(r.no), csv: (r) => r.no },
    ]}
  />
);

/** Phiếu thu, phiếu chi ở mọi quỹ. */
export const DsQuy = ({ loc, rong = 'Chưa có phiếu thu chi nào' }: { loc: Loc; rong?: string }) => (
  <Bang<PhieuQuyXem> url="/api/so-quy" tenCot="noi-quy" loc={{ quy: 'tat_ca', ...loc }} cot={cotQuy(true)} rong={rong} />
);

/** Dòng nợ sinh ra từ đâu. Dòng sổ nợ nào cũng có mã, còn mở được phiếu nào thì tùy loại. */
export interface NguonNo {
  ma: string;
  /** Phiếu mua bán sinh ra dòng nợ này. Dòng thu hộ, phí giao thì là hóa đơn được giao. */
  mo_phieu_id: string | null;
  /** Phiếu thu, phiếu chi sinh ra dòng nợ này. */
  phieu_id: string | null;
  /** Phiếu sửa chữa mà khách lấy máy khi chưa trả đủ tiền. */
  sua_chua_id: string | null;
  da_huy: boolean | null;
}
export function NoiDongNo({ d }: { d: NguonNo }) {
  if (d.sua_chua_id) return <NoiSua id={d.sua_chua_id} ma={d.ma} />;
  if (d.mo_phieu_id) return <NoiPhieu id={d.mo_phieu_id} ma={d.ma} />;
  if (!d.phieu_id) return d.ma;
  return (
    <>
      <NoiQuy id={d.phieu_id} ma={d.ma} />
      {d.da_huy && ', đã hủy'}
    </>
  );
}

interface DonGiaoNoi extends GiaoCuaPhieu {
  id: string;
  ma: string;
  thoi_gian: string;
  khach: string | null;
  khach_ma: string | null;
}
/** Đơn giao. `an`: cột đã rõ vì đang đứng ở người đó. */
export function DsGiao({ loc, an }: { loc: Loc; an?: 'khach' | 'ben_giao' }) {
  const cot: Cot<DonGiaoNoi>[] = [
    { ten: 'Hóa đơn', ve: (r) => <NoiPhieu id={r.id} ma={r.ma} loai="HD" />, csv: (r) => r.ma },
    { ten: 'Thời gian', ve: (r) => gio(r.thoi_gian) },
    ...(an === 'khach'
      ? []
      : [
          {
            ten: 'Khách hàng',
            ve: (r: DonGiaoNoi) => (r.khach ? <NoiDoiTac loai="khach" ma={r.khach_ma} ten={r.khach} /> : 'Khách lẻ'),
            csv: (r: DonGiaoNoi) => r.khach,
          },
        ]),
    { ten: 'Người nhận', ve: (r) => r.nguoi_nhan },
    ...(an === 'ben_giao'
      ? []
      : [
          {
            ten: 'Bên giao',
            ve: (r: DonGiaoNoi) => (r.doi_tac ? <NoiDoiTac loai="giao_hang" ma={r.doi_tac_ma} ten={r.doi_tac} /> : 'Tự giao'),
            csv: (r: DonGiaoNoi) => r.doi_tac ?? 'Tự giao',
          },
        ]),
    { ten: 'Tình trạng', ve: (r) => the(TT_GIAO[r.trang_thai]!), csv: (r) => TT_GIAO[r.trang_thai]![0] },
    { ten: 'Thu hộ', so: true, ve: (r) => vnd(r.thu_ho), csv: (r) => r.thu_ho, tong: (t) => vnd(t.thu_ho) },
    { ten: 'Phí', so: true, ve: (r) => vnd(r.phi), csv: (r) => r.phi, tong: (t) => vnd(t.phi) },
  ];
  return <Bang<DonGiaoNoi> url="/api/giao-hang" tenCot={`noi-giao-${an ?? ''}`} loc={loc} cot={cot} rong="Chưa có đơn giao nào" />;
}

/** Cột của bảng phiếu sửa chữa. `noi`: bảng con, mã và khách là chỗ bấm; ở trang Bảo hành thì bấm vào đâu trên dòng cũng là mở phiếu. */
export const cotSua = (noi: boolean, coKhach = true): Cot<PhieuSua>[] => [
  { ten: 'Mã phiếu', ve: (r) => (noi ? <NoiSua id={r.id} ma={r.ma} /> : <b>{r.ma}</b>), csv: (r) => r.ma },
  {
    ten: 'Hàng',
    ve: (r) => (
      <>
        {noi ? <NoiHang ma={r.ma_hang} ten={r.ten_hang} /> : r.ten_hang}
        {r.serial && <div className="mo nho">Serial {r.serial}</div>}
      </>
    ),
    csv: (r) => r.ten_hang,
  },
  ...(coKhach
    ? [
        {
          ten: 'Khách',
          ve: (r: PhieuSua) => (
            <>
              {noi && r.khach ? <NoiDoiTac loai="khach" ma={r.khach_ma} ten={r.khach} /> : (r.khach ?? 'Khách lẻ')}
              <div className="mo nho">{r.sdt}</div>
            </>
          ),
          csv: (r: PhieuSua) => r.khach ?? '',
        },
      ]
    : []),
  { ten: 'Lỗi', ve: (r) => r.tinh_trang },
  { ten: 'Nhận lúc', an: !noi, ve: (r) => gio(r.tao_luc) },
  { ten: 'Thợ', an: true, ve: (r) => (noi ? <NoiNguoi ten={r.ky_thuat} /> : r.ky_thuat), csv: (r) => r.ky_thuat },
  {
    ten: 'Hẹn trả',
    ve: (r) => (
      <span className={r.qua_hen ? 'am' : ''}>
        {ngaySua(r.hen_tra)}
        {r.qua_hen && ', quá hẹn'}
      </span>
    ),
    csv: (r) => ngaySua(r.hen_tra),
  },
  { ten: 'Tình trạng', ve: (r) => the(TT_SUA[r.trang_thai]!), csv: (r) => TT_SUA[r.trang_thai]![0] },
  { ten: 'Tiền sửa', so: true, ve: (r) => vnd(r.phi), csv: (r) => r.phi },
];
export const DsSua = ({ loc, coKhach, lan, rong }: { loc: Loc; coKhach?: boolean; lan?: number; rong?: string }) => (
  <Bang<PhieuSua>
    url="/api/sua-chua"
    tenCot={`noi-sua${coKhach === false ? '-khach' : ''}`}
    loc={loc}
    lamMoi={lan}
    cot={cotSua(true, coKhach)}
    rong={rong ?? 'Chưa có phiếu sửa chữa nào'}
  />
);

/** Một dòng hóa đơn đang được theo dõi bảo hành hoặc bảo trì. */
export interface HangBaoHanh {
  id: string;
  chung_tu_id: string;
  ma: string;
  thoi_gian: string;
  ma_hang: string;
  ten: string;
  so_luong: string;
  ten_don_vi: string;
  bao_hanh: number;
  bao_tri: number;
  khach_id: string | null;
  khach_ma: string | null;
  khach: string | null;
  sdt: string | null;
  het_bao_hanh: string | null;
  con_ngay: number | null;
  bao_tri_toi: string | null;
  theo_doi: string;
  /** Số máy điền sẵn vào phiếu sửa. */
  serial: string | null;
  lo: SoLo[] | null;
  so_lan_sua: number;
}
const hanBaoHanh = (r: HangBaoHanh): [string, string] =>
  r.con_ngay === null
    ? ['Không bảo hành', '']
    : r.con_ngay < 0
      ? [`Hết hạn ${-r.con_ngay} ngày`, 'do']
      : [`Còn ${r.con_ngay} ngày`, r.con_ngay <= 30 ? 'vang' : 'xanh'];
export const cotBaoHanh = (nhan: (r: HangBaoHanh) => void, coKhach = true): Cot<HangBaoHanh>[] => [
  { ten: 'Hóa đơn', ve: (r) => <NoiPhieu id={r.chung_tu_id} ma={r.ma} loai="HD" />, csv: (r) => r.ma },
  { ten: 'Ngày bán', ve: (r) => gio(r.thoi_gian) },
  {
    ten: 'Hàng',
    ve: (r) => (
      <>
        <NoiHang ma={r.ma_hang} ten={r.ten} />
        {r.lo && (
          <div className="mo nho">
            {r.theo_doi === 'serial' ? 'Serial' : 'Lô'} {cachPhay(r.lo.map((o) => <NoiLo key={o.id} id={o.id} ma={o.so_lo} />))}
          </div>
        )}
      </>
    ),
    csv: (r) => r.ten,
  },
  ...(coKhach
    ? [
        {
          ten: 'Khách',
          ve: (r: HangBaoHanh) => (
            <>
              <NoiDoiTac loai="khach" ma={r.khach_ma} ten={r.khach ?? 'Khách lẻ'} />
              <div className="mo nho">{r.sdt}</div>
            </>
          ),
          csv: (r: HangBaoHanh) => `${r.khach ?? ''} ${r.sdt ?? ''}`,
        },
      ]
    : []),
  { ten: 'Bảo hành đến', ve: (r) => ngaySua(r.het_bao_hanh) },
  { ten: 'Tình trạng', ve: (r) => the(hanBaoHanh(r)), csv: (r) => hanBaoHanh(r)[0] },
  { ten: 'Bảo trì lần tới', ve: (r) => ngaySua(r.bao_tri_toi) },
  {
    ten: 'Đã sửa',
    ve: (r) =>
      r.so_lan_sua > 0 && (
        <NutHop chu={`${r.so_lan_sua} lần`} ten={`Các lần sửa ${r.ten}`}>
          {() => <DsSua loc={{ dong: r.id }} />}
        </NutHop>
      ),
    csv: (r) => r.so_lan_sua || '',
  },
  {
    ten: 'Việc',
    ve: (r) => (
      <button type="button" className="nut" onClick={() => nhan(r)}>
        Nhận sửa
      </button>
    ),
    csv: () => '',
  },
];
/** Hàng khách này đã mua còn theo dõi bảo hành, và các phiếu sửa của khách, kể cả món mua ở nơi khác. */
export function BaoHanhCuaKhach({ khach }: { khach: string }) {
  const [nhan, datNhan] = useState<HangBaoHanh | null>(null);
  const [lan, datLan] = useState(0);
  return (
    <>
      <h3>Phiếu sửa chữa</h3>
      <DsSua loc={{ khach }} coKhach={false} lan={lan} />
      <h3>Hàng đã mua có bảo hành, bảo trì</h3>
      <Bang<HangBaoHanh>
        url="/api/bao-hanh"
        tenCot="noi-bao-hanh"
        loc={{ khach }}
        lamMoi={lan}
        cot={cotBaoHanh(datNhan, false)}
        rong="Khách này chưa mua hàng nào có bảo hành"
      />
      {nhan && <FormSua mon={nhan} dong={() => datNhan(null)} xong={() => (datNhan(null), datLan((n) => n + 1))} />}
    </>
  );
}

/**
 * Hàng nào với người nào: số lượng, tiền sau khi trừ hàng trả, giá lần gần nhất. `o`: đang đứng ở người hay ở hàng; `ban`: bán cho khách hay nhập của nhà cung cấp.
 * Bấm số lần để xem đúng các phiếu tạo nên dòng đó.
 */
export function DsMuaBan({ o, id, ban }: { o: 'nguoi' | 'hang'; id: string; ban: boolean }) {
  const chiMinh = useChiPhieuMinh();
  const [q, datQ] = useState('');
  const nguoi = o === 'nguoi';
  const loai = ban ? 'HD' : 'PN';
  const cap = (r: DongMuaBan): Loc => (nguoi ? { doi_tac: id, hang: r.id! } : { hang: id, doi_tac: r.id ?? undefined });
  const lan = (r: DongMuaBan) => `${vnd(r.so_lan)} lần`;
  const cot: Cot<DongMuaBan>[] = [
    { ten: 'Mã', ve: (r) => r.ma ?? '' },
    {
      ten: nguoi ? 'Tên hàng' : ban ? 'Khách hàng' : 'Nhà cung cấp',
      sap: 'ten',
      ve: (r) => (nguoi ? <NoiHang ma={r.ma} ten={r.ten} /> : <NoiDoiTac loai={ban ? 'khach' : 'ncc'} ma={r.ma} ten={r.ten} />),
      csv: (r) => r.ten,
    },
    {
      ten: ban ? 'Số lần mua' : 'Số lần nhập',
      so: true,
      sap: 'so_lan',
      // Khách lẻ gồm nhiều người nên không mở được danh sách của riêng ai.
      ve: (r) =>
        r.id ? (
          <NutHop chu={lan(r)} ten={`${ban ? 'Các lần mua' : 'Các lần nhập'}: ${r.ten}`}>
            {() => <DsPhieu loai={loai} loc={{ ...cap(r), trang_thai: 'hoan_thanh' }} />}
          </NutHop>
        ) : (
          lan(r)
        ),
      csv: (r) => r.so_lan,
    },
    { ten: 'Số lượng đã trừ trả', so: true, sap: 'so_luong', ve: (r) => `${soLe(r.so_luong)} ${r.don_vi}`, csv: (r) => Number(r.so_luong) },
    { ten: 'Tiền đã trừ trả', so: true, sap: 'tien', ve: (r) => vnd(r.tien), csv: (r) => r.tien, tong: (t) => vnd(t.tien) },
    {
      ten: ban ? 'Giá bán gần nhất' : 'Giá nhập gần nhất',
      so: true,
      sap: 'gia_cuoi',
      ve: (r) => (r.gia_cuoi === null ? 'Hàng tặng' : `${vnd(r.gia_cuoi)}/${r.don_vi}`),
      csv: (r) => r.gia_cuoi,
    },
    {
      ten: 'Lần gần nhất',
      sap: 'lan_cuoi',
      ve: (r) => (
        <>
          {gio(r.lan_cuoi)} <NoiPhieu id={r.phieu_id} ma={r.ma_phieu} />
        </>
      ),
      csv: (r) => `${gio(r.lan_cuoi)} ${r.ma_phieu}`,
    },
  ];
  const chuaCo = nguoi
    ? ban
      ? 'Khách này chưa mua hàng nào'
      : 'Chưa nhập hàng nào của nhà cung cấp này'
    : ban
      ? 'Chưa bán hàng này cho ai'
      : 'Chưa nhập hàng này của ai';
  return (
    <div className="cot">
      {chiMinh && DAN_PHIEU_MINH}
      <OTim gt={q} doi={datQ} goiY={nguoi ? 'Tìm hàng theo tên, mã' : ban ? 'Tìm khách theo tên, mã' : 'Tìm nhà cung cấp theo tên, mã'} />
      <Bang<DongMuaBan>
        url={nguoi ? `/api/doi-tac/${id}/hang-hoa` : `/api/hang-hoa/${id}/doi-tac`}
        tenCot={`noi-mua-ban-${o}-${loai}`}
        loc={{ ...(nguoi ? {} : { loai: ban ? 'khach' : 'ncc' }), q: useCho(q) }}
        cot={cot}
        file={nguoi ? 'hang-da-mua-ban' : 'nguoi-mua-ban'}
        rong={q ? 'Không thấy' : chiMinh ? RONG_PHIEU_MINH : chuaCo}
      />
    </div>
  );
}
