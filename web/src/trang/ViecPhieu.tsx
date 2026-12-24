// Việc làm một lần cho nhiều phiếu ở trang danh sách: in, đổi người bán, gộp đơn đặt; và xuất file từng dòng hàng.
import { Combine, ListPlus, Printer } from 'lucide-react';
import { useState } from 'react';
import type { DongXuatChiTiet } from '../../../shared/kieu.ts';
import { gio, gui, lay, TRANG_THAI, vnd } from '../api.ts';
import { inNhieuPhieu, type PhieuIn } from '../in.ts';
import { khoaNgau } from '../khoa.ts';
import { bao, type Cot, Hop, layHet, taiBang, useCo, useLenh, useToi, XacNhan } from '../ui.tsx';
import { LA_KHO } from './ChiTietPhieu.tsx';
import type { DongDs } from './CotPhieu.tsx';
import { type BoQua, HopBoQua, ONguoi } from './OChung.tsx';

const NCC = ['PN', 'TN', 'DN'];
/** Các ô của Tìm theo từng ô. */
export const TIM_PHIEU = (loai: string): [string, string][] => [
  ['tim_ma', 'Mã phiếu'],
  ['tim_hang', 'Mã, tên hàng'],
  ...(LA_KHO.includes(loai)
    ? []
    : ([
        ['tim_doi_tac', NCC.includes(loai) ? 'Mã, tên, điện thoại nhà cung cấp' : 'Mã, tên, điện thoại khách'],
        ['tim_phieu_lien_quan', 'Mã phiếu liên quan'],
      ] as [string, string][])),
  ...(['DH', 'DN'].includes(loai) ? [] : ([['tim_lo', 'Số lô, serial']] as [string, string][])),
  ...(loai === 'HD' ? ([['tim_van_don', 'Mã vận đơn']] as [string, string][]) : []),
  ['tim_ghi_chu', 'Ghi chú của phiếu'],
  ['tim_ghi_chu_hang', 'Ghi chú của từng món'],
];

const COT = (loai: string, von: boolean): Cot<DongXuatChiTiet>[] => {
  const c = (ten: string, ve: Cot<DongXuatChiTiet>['csv']): Cot<DongXuatChiTiet> => ({ ten, ve: () => null, csv: ve });
  const so = (n: string | null | undefined) => (n === null || n === undefined ? null : Number(n));
  const kho = LA_KHO.includes(loai);
  return [
    c('Mã phiếu', (r) => r.ma),
    c('Thời gian', (r) => gio(r.thoi_gian)),
    c('Trạng thái', (r) => TRANG_THAI[r.trang_thai]?.[0] ?? r.trang_thai),
    c('Chi nhánh', (r) => r.chi_nhanh),
    ...(loai === 'CH' ? [c('Đến chi nhánh', (r) => r.chi_nhanh_den)] : []),
    ...(kho
      ? []
      : [
          c('Theo phiếu', (r) => r.ma_goc),
          c(NCC.includes(loai) ? 'Mã nhà cung cấp' : 'Mã khách', (r) => r.doi_tac_ma),
          c(NCC.includes(loai) ? 'Nhà cung cấp' : 'Khách hàng', (r) => r.doi_tac),
          c('Điện thoại', (r) => r.doi_tac_sdt),
        ]),
    c('Người tạo', (r) => r.nguoi_lap),
    ...(kho || NCC.includes(loai) ? [] : [c('Người bán', (r) => r.nguoi_ban)]),
    c('Ghi chú phiếu', (r) => r.ghi_chu),
    c('Mã hàng', (r) => r.ma_hang),
    c('Tên hàng', (r) => r.ten_hang),
    c('Nhóm hàng', (r) => r.nhom),
    c('Thương hiệu', (r) => r.thuong_hieu),
    c('Số lô, serial', (r) => r.so_lo),
    c('Đơn vị', (r) => r.ten_don_vi),
    ...(loai === 'KK' ? [c('Tồn trên sổ', (r) => so(r.ton_luc_dem))] : []),
    c(loai === 'KK' ? 'Số đếm được' : 'Số lượng', (r) => so(r.so_luong)),
    ...(loai === 'CH' ? [c('Số nhận', (r) => so(r.sl_nhan))] : []),
    ...(kho
      ? []
      : [
          c('Đơn giá', (r) => r.don_gia),
          c('Giảm giá dòng', (r) => r.giam_gia),
          c('Thành tiền', (r) => r.thanh_tien),
          c('Phần giảm chung của phiếu', (r) => r.giam_phan_bo),
          c('Thuế', (r) => r.tien_thue),
        ]),
    ...(von && !['DH', 'DN'].includes(loai) ? [c('Giá trị vốn', (r) => so(r.gia_tri_von))] : []),
    c('Ghi chú hàng', (r) => r.ghi_chu_hang),
  ];
};
/** Xuất file mỗi dòng là một món hàng, theo đúng các ô lọc đang chọn. */
export function XuatChiTiet({ loai, loc, von, ten }: { loai: string; loc: string; von: boolean; ten: string }) {
  const l = useLenh();
  return (
    <button
      type="button"
      className="nut"
      title="Mỗi dòng trong file là một món hàng của phiếu"
      disabled={l.dang}
      onClick={() =>
        l.chay(async () =>
          taiBang(`${ten.toLowerCase().replaceAll(' ', '-')}-chi-tiet`, COT(loai, von), await layHet<DongXuatChiTiet>(`/api/chung-tu-dong?${loc}`)),
        )
      }
    >
      <ListPlus size={16} />
      Xuất chi tiết
    </button>
  );
}

function InNhieu({ ds }: { ds: DongDs[] }) {
  const tl = useToi().thiet_lap;
  const l = useLenh();
  const in1 = ds.filter((p) => p.trang_thai !== 'tam');
  return (
    <button
      type="button"
      className="nut"
      disabled={l.dang || !in1.length || in1.length > 50}
      title={in1.length > 50 ? 'Mỗi lần in tối đa 50 phiếu' : undefined}
      onClick={() =>
        l.chay(async () => {
          const day: PhieuIn[] = [];
          for (const p of in1) day.push(await lay<PhieuIn>(`/api/chung-tu/${p.id}`));
          await inNhieuPhieu(day, tl);
        })
      }
    >
      <Printer size={16} />
      In {vnd(in1.length)} phiếu
    </button>
  );
}

function DoiNguoiBan({ ds, xong }: { ds: DongDs[]; xong: () => void }) {
  const [mo, datMo] = useState(false);
  const [ai, datAi] = useState('');
  const [sot, datSot] = useState<BoQua[] | null>(null);
  const l = useLenh(true);
  if (sot) return <HopBoQua ten={`${vnd(sot.length)} hóa đơn chưa đổi được`} ds={sot} dong={xong} />;
  return (
    <>
      <button type="button" className="nut" onClick={() => datMo(true)}>
        Đổi người bán
      </button>
      {mo && (
        <Hop
          ten={`Đổi người bán ${vnd(ds.length)} hóa đơn`}
          dong={() => datMo(false)}
          duoi={
            <>
              <button type="button" className="nut" onClick={() => datMo(false)}>
                Quay lại
              </button>
              <button
                type="button"
                className="nut chinh"
                disabled={l.dang || !ai}
                onClick={() =>
                  l.chay(async () => {
                    const r = await gui<{ so_phieu: number; bo_qua: BoQua[] }>('/api/hoa-don/nguoi-ban', {
                      hoa_don: ds.map((p) => p.id),
                      nguoi_ban_id: ai,
                    });
                    bao(`Đã đổi người bán của ${vnd(r.so_phieu)} hóa đơn`);
                    if (r.bo_qua.length) datSot(r.bo_qua);
                    else xong();
                  })
                }
              >
                Lưu
              </button>
            </>
          }
        >
          <ONguoi ten="Người bán mới" gt={ai} doi={datAi} trong="Chọn người bán" />
          <p className="mo">Hoa hồng của các hóa đơn này sẽ tính cho người bán mới. Tháng đã chốt lương thì không đổi được.</p>
          {l.loi && (
            <p className="loi" role="alert">
              {l.loi}
            </p>
          )}
        </Hop>
      )}
    </>
  );
}

function GopDon({ ds, xong }: { ds: DongDs[]; xong: () => void }) {
  const [khoa, datKhoa] = useState('');
  const coc = ds.reduce((a, d) => a + d.coc_con, 0);
  // Phần không giữ nguyên được thì nói trước, để người bấm biết mà quyết.
  const luuY = [
    new Set(ds.map((d) => d.co_giao)).size > 1 && 'Có đơn chưa ghi nơi giao, sẽ giao cùng địa chỉ với đơn đã ghi.',
    new Set(ds.map((d) => d.nguoi_ban)).size > 1 && 'Người nhận đặt lấy theo đơn sớm nhất.',
    ds.reduce((a, d) => a + d.ghi_chu.length + d.ma.length + 2, 10) > 500 && 'Ghi chú cộng lại quá 500 chữ nên phần cuối chỉ còn ở đơn cũ.',
  ].filter(Boolean);
  return (
    <>
      <button type="button" className="nut" disabled={ds.length < 2} onClick={() => datKhoa(khoaNgau())}>
        <Combine size={16} />
        Gộp đơn
      </button>
      {khoa && (
        <XacNhan
          thuong
          cau={`Gộp ${vnd(ds.length)} đơn ${ds.map((d) => d.ma).join(', ')} thành một đơn mới? Hàng, giá, giảm giá${coc ? `, tiền cọc ${vnd(coc)} đ` : ''} giữ nguyên. Các đơn cũ chuyển sang Đã hủy và ghi rõ đã gộp vào đâu.${luuY.map((s) => ` ${s}`).join('')}`}
          nut="Gộp đơn"
          dong={() => datKhoa('')}
          lam={async () => {
            const r = await gui<{ ma: string }>('/api/dat-hang/gop', { khoa_lap: khoa, don: ds.map((d) => d.id) });
            bao(`Đã gộp thành đơn ${r.ma}`);
            xong();
          }}
        />
      )}
    </>
  );
}

/** Các nút hiện ra khi đã đánh dấu vài phiếu. */
export function ViecNhieuPhieu({ loai, ds, xong }: { loai: string; ds: DongDs[]; xong: () => void }) {
  const co = useCo();
  return (
    <>
      <InNhieu ds={ds} />
      {loai === 'HD' && co('chung_tu.huy') && <DoiNguoiBan ds={ds} xong={xong} />}
      {loai === 'DH' && co('ban.tao') && <GopDon ds={ds} xong={xong} />}
    </>
  );
}
